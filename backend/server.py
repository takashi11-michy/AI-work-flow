from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime
import openai
import asyncio
from enum import Enum


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# OpenAI configuration
openai_api_key = os.environ.get('OPENAI_API_KEY')
openai.api_key = openai_api_key

# Workflow Step Types
class StepType(str, Enum):
    PROMPT = "prompt"
    AI_GENERATION = "ai_generation"
    HUMAN_REVIEW = "human_review"
    FORMATTING = "formatting"
    WEBHOOK = "webhook"

class StepStatus(str, Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"  
    FAILED = "failed"
    REQUIRES_HUMAN = "requires_human"

class WorkflowStatus(str, Enum):
    DRAFT = "draft"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    PAUSED = "paused"

# Models
class WorkflowStep(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    type: StepType
    description: str
    configuration: Dict[str, Any] = Field(default_factory=dict)
    status: StepStatus = StepStatus.PENDING
    input_data: Optional[Dict[str, Any]] = None
    output_data: Optional[Dict[str, Any]] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    completed_at: Optional[datetime] = None
    error_message: Optional[str] = None

class Workflow(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: str
    steps: List[WorkflowStep] = Field(default_factory=list)
    status: WorkflowStatus = WorkflowStatus.DRAFT
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    current_step_index: int = 0
    created_by: str = "user"

class WorkflowCreate(BaseModel):
    name: str
    description: str

class WorkflowStepCreate(BaseModel):
    name: str
    type: StepType
    description: str
    configuration: Dict[str, Any] = Field(default_factory=dict)

class WorkflowExecution(BaseModel):
    workflow_id: str
    input_data: Optional[Dict[str, Any]] = None

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# AI Generation Service
async def generate_ai_content(prompt: str, system_message: str = None) -> str:
    """Generate content using OpenAI API"""
    try:
        messages = []
        if system_message:
            messages.append({"role": "system", "content": system_message})
        messages.append({"role": "user", "content": prompt})

        client = openai.AsyncOpenAI(api_key=openai_api_key)
        response = await client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=messages,
            max_tokens=1000,
            temperature=0.7
        )
        return response.choices[0].message.content
    except Exception as e:
        raise Exception(f"AI generation failed: {str(e)}")

# Workflow Execution Engine
class WorkflowExecutor:
    @staticmethod
    async def execute_step(workflow: Workflow, step: WorkflowStep) -> WorkflowStep:
        """Execute a single workflow step"""
        step.status = StepStatus.IN_PROGRESS
        
        try:
            if step.type == StepType.PROMPT:
                # For prompt steps, just mark as completed
                step.output_data = step.input_data
                step.status = StepStatus.COMPLETED
                
            elif step.type == StepType.AI_GENERATION:
                # AI content generation
                prompt = step.configuration.get("prompt", "")
                system_message = step.configuration.get("system_message", "")
                
                # Include input from previous step if available
                if step.input_data and "content" in step.input_data:
                    prompt = f"{prompt}\n\nContext: {step.input_data['content']}"
                
                generated_content = await generate_ai_content(prompt, system_message)
                step.output_data = {"content": generated_content}
                step.status = StepStatus.COMPLETED
                
            elif step.type == StepType.HUMAN_REVIEW:
                # Human review required - pause execution
                step.status = StepStatus.REQUIRES_HUMAN
                step.output_data = step.input_data
                
            elif step.type == StepType.FORMATTING:
                # Basic formatting step
                content = step.input_data.get("content", "") if step.input_data else ""
                format_type = step.configuration.get("format", "paragraph")
                
                if format_type == "bullet_points":
                    formatted_content = f"• {content.replace('. ', '.\n• ')}"
                elif format_type == "numbered_list":
                    sentences = content.split('. ')
                    formatted_content = '\n'.join([f"{i+1}. {sentence.strip()}" for i, sentence in enumerate(sentences) if sentence.strip()])
                else:
                    formatted_content = content
                    
                step.output_data = {"content": formatted_content}
                step.status = StepStatus.COMPLETED
                
            elif step.type == StepType.WEBHOOK:
                # Simulate webhook - just mark as completed for now
                step.output_data = {"webhook_sent": True, "content": step.input_data.get("content", "")}
                step.status = StepStatus.COMPLETED
                
            step.completed_at = datetime.utcnow()
            
        except Exception as e:
            step.status = StepStatus.FAILED
            step.error_message = str(e)
            
        return step

    @staticmethod
    async def execute_workflow(workflow_id: str) -> Workflow:
        """Execute a complete workflow"""
        workflow_doc = await db.workflows.find_one({"id": workflow_id})
        if not workflow_doc:
            raise HTTPException(status_code=404, detail="Workflow not found")
            
        workflow = Workflow(**workflow_doc)
        workflow.status = WorkflowStatus.RUNNING
        
        for i, step in enumerate(workflow.steps):
            if step.status == StepStatus.COMPLETED:
                continue
                
            # Set input data from previous step
            if i > 0 and workflow.steps[i-1].output_data:
                step.input_data = workflow.steps[i-1].output_data
                
            # Execute the step
            executed_step = await WorkflowExecutor.execute_step(workflow, step)
            workflow.steps[i] = executed_step
            workflow.current_step_index = i
            workflow.updated_at = datetime.utcnow()
            
            # Save progress
            await db.workflows.update_one(
                {"id": workflow_id},
                {"$set": workflow.dict()}
            )
            
            # If step requires human intervention, pause workflow
            if executed_step.status == StepStatus.REQUIRES_HUMAN:
                workflow.status = WorkflowStatus.PAUSED
                break
                
            # If step failed, fail the workflow
            if executed_step.status == StepStatus.FAILED:
                workflow.status = WorkflowStatus.FAILED
                break
        else:
            # All steps completed successfully
            workflow.status = WorkflowStatus.COMPLETED
            
        # Final save
        await db.workflows.update_one(
            {"id": workflow_id},
            {"$set": workflow.dict()}
        )
        
        return workflow

# API Endpoints
@api_router.get("/")
async def root():
    return {"message": "AI-Assistive Task Flow Orchestrator API"}

# Workflow CRUD
@api_router.post("/workflows", response_model=Workflow)
async def create_workflow(workflow_data: WorkflowCreate):
    workflow = Workflow(
        name=workflow_data.name,
        description=workflow_data.description
    )
    await db.workflows.insert_one(workflow.dict())
    return workflow

@api_router.get("/workflows", response_model=List[Workflow])
async def get_workflows():
    workflows = await db.workflows.find().to_list(100)
    return [Workflow(**workflow) for workflow in workflows]

@api_router.get("/workflows/{workflow_id}", response_model=Workflow)
async def get_workflow(workflow_id: str):
    workflow = await db.workflows.find_one({"id": workflow_id})
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return Workflow(**workflow)

@api_router.put("/workflows/{workflow_id}", response_model=Workflow)
async def update_workflow(workflow_id: str, workflow_data: WorkflowCreate):
    workflow = await db.workflows.find_one({"id": workflow_id})
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    
    await db.workflows.update_one(
        {"id": workflow_id},
        {"$set": {
            "name": workflow_data.name,
            "description": workflow_data.description,
            "updated_at": datetime.utcnow()
        }}
    )
    
    updated_workflow = await db.workflows.find_one({"id": workflow_id})
    return Workflow(**updated_workflow)

@api_router.delete("/workflows/{workflow_id}")
async def delete_workflow(workflow_id: str):
    result = await db.workflows.delete_one({"id": workflow_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return {"message": "Workflow deleted successfully"}

# Workflow Steps
@api_router.post("/workflows/{workflow_id}/steps", response_model=WorkflowStep)
async def add_workflow_step(workflow_id: str, step_data: WorkflowStepCreate):
    workflow = await db.workflows.find_one({"id": workflow_id})
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    
    new_step = WorkflowStep(
        name=step_data.name,
        type=step_data.type,
        description=step_data.description,
        configuration=step_data.configuration
    )
    
    await db.workflows.update_one(
        {"id": workflow_id},
        {"$push": {"steps": new_step.dict()}}
    )
    
    return new_step

@api_router.delete("/workflows/{workflow_id}/steps/{step_id}")
async def delete_workflow_step(workflow_id: str, step_id: str):
    result = await db.workflows.update_one(
        {"id": workflow_id},
        {"$pull": {"steps": {"id": step_id}}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Workflow or step not found")
    
    return {"message": "Step deleted successfully"}

# Workflow Execution
@api_router.post("/workflows/{workflow_id}/execute")
async def execute_workflow(workflow_id: str, execution_data: WorkflowExecution):
    try:
        # Execute workflow in background
        workflow = await WorkflowExecutor.execute_workflow(workflow_id)
        return {"message": "Workflow execution started", "workflow": workflow}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/workflows/{workflow_id}/steps/{step_id}/complete")
async def complete_human_step(workflow_id: str, step_id: str, completion_data: Dict[str, Any]):
    """Complete a human review step and continue workflow execution"""
    workflow_doc = await db.workflows.find_one({"id": workflow_id})
    if not workflow_doc:
        raise HTTPException(status_code=404, detail="Workflow not found")
    
    workflow = Workflow(**workflow_doc)
    
    # Find and update the step
    for i, step in enumerate(workflow.steps):
        if step.id == step_id and step.status == StepStatus.REQUIRES_HUMAN:
            step.output_data = completion_data
            step.status = StepStatus.COMPLETED
            step.completed_at = datetime.utcnow()
            workflow.steps[i] = step
            break
    else:
        raise HTTPException(status_code=404, detail="Step not found or not awaiting human input")
    
    # Save the updated workflow
    await db.workflows.update_one(
        {"id": workflow_id},
        {"$set": workflow.dict()}
    )
    
    # Continue execution if workflow was paused
    if workflow.status == WorkflowStatus.PAUSED:
        workflow = await WorkflowExecutor.execute_workflow(workflow_id)
    
    return {"message": "Step completed", "workflow": workflow}

# Templates
@api_router.get("/templates")
async def get_workflow_templates():
    """Get predefined workflow templates"""
    templates = [
        {
            "id": "content-creation",
            "name": "Content Creation Pipeline",
            "description": "AI-powered content creation: idea → draft → review → format → publish",
            "steps": [
                {
                    "name": "Initial Prompt",
                    "type": "prompt",
                    "description": "Provide the content topic or idea",
                    "configuration": {}
                },
                {
                    "name": "AI Content Generation",
                    "type": "ai_generation",
                    "description": "Generate initial content draft using AI",
                    "configuration": {
                        "prompt": "Create engaging, informative content about the given topic. Make it professional and well-structured.",
                        "system_message": "You are a professional content writer. Create high-quality, engaging content that is informative and well-structured."
                    }
                },
                {
                    "name": "Human Review",
                    "type": "human_review",
                    "description": "Review and edit the AI-generated content",
                    "configuration": {}
                },
                {
                    "name": "Format Content",
                    "type": "formatting",
                    "description": "Format the content for publication",
                    "configuration": {
                        "format": "paragraph"
                    }
                },
                {
                    "name": "Publish Content",
                    "type": "webhook",
                    "description": "Send content to publishing platform",
                    "configuration": {
                        "webhook_url": "https://example.com/publish"
                    }
                }
            ]
        },
        {
            "id": "social-media",
            "name": "Social Media Campaign",
            "description": "Create and schedule social media content",
            "steps": [
                {
                    "name": "Campaign Brief",
                    "type": "prompt", 
                    "description": "Define campaign goals and target audience",
                    "configuration": {}
                },
                {
                    "name": "Generate Social Posts",
                    "type": "ai_generation",
                    "description": "Create engaging social media posts",
                    "configuration": {
                        "prompt": "Create 3 engaging social media posts based on the campaign brief. Make them catchy and shareable.",
                        "system_message": "You are a social media expert. Create engaging, shareable content that drives engagement."
                    }
                },
                {
                    "name": "Review Posts",
                    "type": "human_review",
                    "description": "Review and approve social media posts",
                    "configuration": {}
                },
                {
                    "name": "Schedule Posts",
                    "type": "webhook",
                    "description": "Schedule posts on social media platforms",
                    "configuration": {}
                }
            ]
        }
    ]
    return templates

@api_router.post("/templates/{template_id}/create-workflow")
async def create_workflow_from_template(template_id: str, workflow_data: WorkflowCreate):
    """Create a new workflow from a template"""
    templates_response = await get_workflow_templates()
    templates = templates_response
    
    template = None
    for t in templates:
        if t["id"] == template_id:
            template = t
            break
    
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
    
    # Create workflow
    workflow = Workflow(
        name=workflow_data.name,
        description=workflow_data.description
    )
    
    # Add steps from template
    for step_data in template["steps"]:
        step = WorkflowStep(
            name=step_data["name"],
            type=StepType(step_data["type"]),
            description=step_data["description"],
            configuration=step_data["configuration"]
        )
        workflow.steps.append(step)
    
    await db.workflows.insert_one(workflow.dict())
    return workflow

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()