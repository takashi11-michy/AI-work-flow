import requests
import sys
import json
from datetime import datetime
import time

class WorkflowAPITester:
    def __init__(self, base_url="https://33797583-e90a-45cc-a145-00f60e5b3b9e.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.created_workflow_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, params=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}" if endpoint else self.base_url
        headers = {'Content-Type': 'application/json'}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, params=params)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    if isinstance(response_data, dict) and len(str(response_data)) < 500:
                        print(f"   Response: {response_data}")
                    elif isinstance(response_data, list):
                        print(f"   Response: List with {len(response_data)} items")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Error: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_api_root(self):
        """Test API root endpoint"""
        return self.run_test("API Root", "GET", "", 200)

    def test_get_templates(self):
        """Test getting workflow templates"""
        success, response = self.run_test("Get Templates", "GET", "templates", 200)
        if success and isinstance(response, list) and len(response) > 0:
            print(f"   Found {len(response)} templates")
            for template in response:
                print(f"   - {template.get('name', 'Unknown')}: {len(template.get('steps', []))} steps")
        return success, response

    def test_get_workflows_empty(self):
        """Test getting workflows (should be empty initially)"""
        return self.run_test("Get Workflows (Empty)", "GET", "workflows", 200)

    def test_create_workflow_from_scratch(self):
        """Test creating a workflow from scratch"""
        workflow_data = {
            "name": f"Test Workflow {datetime.now().strftime('%H%M%S')}",
            "description": "A test workflow created by automated testing"
        }
        success, response = self.run_test("Create Workflow (Scratch)", "POST", "workflows", 200, workflow_data)
        if success and 'id' in response:
            self.created_workflow_id = response['id']
            print(f"   Created workflow ID: {self.created_workflow_id}")
        return success, response

    def test_create_workflow_from_template(self):
        """Test creating a workflow from content creation template"""
        workflow_data = {
            "name": f"Content Creation Test {datetime.now().strftime('%H%M%S')}",
            "description": "Test workflow from content creation template"
        }
        success, response = self.run_test(
            "Create Workflow (Template)", 
            "POST", 
            "templates/content-creation/create-workflow", 
            200, 
            workflow_data
        )
        if success and 'id' in response:
            self.template_workflow_id = response['id']
            print(f"   Created template workflow ID: {self.template_workflow_id}")
            print(f"   Workflow has {len(response.get('steps', []))} steps")
        return success, response

    def test_get_workflows_populated(self):
        """Test getting workflows after creation"""
        success, response = self.run_test("Get Workflows (Populated)", "GET", "workflows", 200)
        if success and isinstance(response, list):
            print(f"   Found {len(response)} workflows")
        return success, response

    def test_get_specific_workflow(self):
        """Test getting a specific workflow"""
        if not hasattr(self, 'template_workflow_id'):
            print("❌ Skipping - No template workflow ID available")
            return False, {}
        
        return self.run_test(
            "Get Specific Workflow", 
            "GET", 
            f"workflows/{self.template_workflow_id}", 
            200
        )

    def test_execute_workflow(self):
        """Test executing a workflow"""
        if not hasattr(self, 'template_workflow_id'):
            print("❌ Skipping - No template workflow ID available")
            return False, {}
        
        execution_data = {
            "workflow_id": self.template_workflow_id,
            "input_data": {"content": "Create a blog post about AI workflow automation"}
        }
        
        success, response = self.run_test(
            "Execute Workflow", 
            "POST", 
            f"workflows/{self.template_workflow_id}/execute", 
            200, 
            execution_data
        )
        
        if success:
            print("   Workflow execution started")
            # Wait a bit for AI processing
            print("   Waiting 5 seconds for AI processing...")
            time.sleep(5)
        
        return success, response

    def test_workflow_status_after_execution(self):
        """Test workflow status after execution"""
        if not hasattr(self, 'template_workflow_id'):
            print("❌ Skipping - No template workflow ID available")
            return False, {}
        
        success, response = self.run_test(
            "Check Workflow Status", 
            "GET", 
            f"workflows/{self.template_workflow_id}", 
            200
        )
        
        if success:
            status = response.get('status', 'unknown')
            current_step = response.get('current_step_index', 0)
            total_steps = len(response.get('steps', []))
            print(f"   Workflow Status: {status}")
            print(f"   Progress: Step {current_step + 1} of {total_steps}")
            
            # Check if any step has AI-generated content
            for i, step in enumerate(response.get('steps', [])):
                if step.get('output_data') and step.get('output_data', {}).get('content'):
                    print(f"   Step {i+1} ({step.get('name')}): Has output content")
                    content_preview = step['output_data']['content'][:100] + "..." if len(step['output_data']['content']) > 100 else step['output_data']['content']
                    print(f"   Content preview: {content_preview}")
                
                if step.get('status') == 'requires_human':
                    print(f"   Step {i+1} ({step.get('name')}): Requires human input")
                    self.human_step_id = step.get('id')
        
        return success, response

    def test_complete_human_step(self):
        """Test completing a human review step"""
        if not hasattr(self, 'human_step_id') or not hasattr(self, 'template_workflow_id'):
            print("❌ Skipping - No human step available or workflow ID missing")
            return False, {}
        
        completion_data = {
            "content": "This AI-generated content looks great! I approve it for publication."
        }
        
        success, response = self.run_test(
            "Complete Human Step", 
            "POST", 
            f"workflows/{self.template_workflow_id}/steps/{self.human_step_id}/complete", 
            200, 
            completion_data
        )
        
        if success:
            print("   Human step completed successfully")
            # Wait for workflow to continue
            print("   Waiting 3 seconds for workflow continuation...")
            time.sleep(3)
        
        return success, response

    def test_final_workflow_status(self):
        """Test final workflow status"""
        if not hasattr(self, 'template_workflow_id'):
            print("❌ Skipping - No template workflow ID available")
            return False, {}
        
        success, response = self.run_test(
            "Final Workflow Status", 
            "GET", 
            f"workflows/{self.template_workflow_id}", 
            200
        )
        
        if success:
            status = response.get('status', 'unknown')
            print(f"   Final Status: {status}")
            
            # Show all step statuses
            for i, step in enumerate(response.get('steps', [])):
                step_status = step.get('status', 'unknown')
                step_name = step.get('name', f'Step {i+1}')
                print(f"   {step_name}: {step_status}")
        
        return success, response

    def test_delete_workflow(self):
        """Test deleting a workflow"""
        if not self.created_workflow_id:
            print("❌ Skipping - No workflow ID to delete")
            return False, {}
        
        return self.run_test(
            "Delete Workflow", 
            "DELETE", 
            f"workflows/{self.created_workflow_id}", 
            200
        )

def main():
    print("🚀 Starting AI Workflow Orchestrator API Tests")
    print("=" * 60)
    
    tester = WorkflowAPITester()
    
    # Test sequence
    test_sequence = [
        ("API Root", tester.test_api_root),
        ("Get Templates", tester.test_get_templates),
        ("Get Workflows (Empty)", tester.test_get_workflows_empty),
        ("Create Workflow (Scratch)", tester.test_create_workflow_from_scratch),
        ("Create Workflow (Template)", tester.test_create_workflow_from_template),
        ("Get Workflows (Populated)", tester.test_get_workflows_populated),
        ("Get Specific Workflow", tester.test_get_specific_workflow),
        ("Execute Workflow", tester.test_execute_workflow),
        ("Check Status After Execution", tester.test_workflow_status_after_execution),
        ("Complete Human Step", tester.test_complete_human_step),
        ("Final Workflow Status", tester.test_final_workflow_status),
        ("Delete Workflow", tester.test_delete_workflow),
    ]
    
    for test_name, test_func in test_sequence:
        try:
            test_func()
        except Exception as e:
            print(f"❌ Test '{test_name}' failed with exception: {str(e)}")
        print("-" * 40)
    
    # Print final results
    print("\n📊 TEST RESULTS")
    print("=" * 60)
    print(f"Tests Run: {tester.tests_run}")
    print(f"Tests Passed: {tester.tests_passed}")
    print(f"Tests Failed: {tester.tests_run - tester.tests_passed}")
    print(f"Success Rate: {(tester.tests_passed/tester.tests_run)*100:.1f}%")
    
    if tester.tests_passed == tester.tests_run:
        print("\n🎉 All tests passed! Backend API is working correctly.")
        return 0
    else:
        print(f"\n⚠️  {tester.tests_run - tester.tests_passed} tests failed. Check the issues above.")
        return 1

if __name__ == "__main__":
    sys.exit(main())