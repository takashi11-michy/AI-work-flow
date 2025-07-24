import React, { useState, useEffect } from "react";
import "./App.css";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Workflow Status Colors
const getStatusColor = (status) => {
  switch(status) {
    case 'draft': return 'bg-gray-100 text-gray-800';
    case 'running': return 'bg-blue-100 text-blue-800';
    case 'completed': return 'bg-green-100 text-green-800';
    case 'failed': return 'bg-red-100 text-red-800';
    case 'paused': return 'bg-yellow-100 text-yellow-800';
    default: return 'bg-gray-100 text-gray-800';
  }
};

const getStepStatusColor = (status) => {
  switch(status) {
    case 'pending': return 'bg-gray-100 text-gray-600';
    case 'in_progress': return 'bg-blue-100 text-blue-600';
    case 'completed': return 'bg-green-100 text-green-600';
    case 'failed': return 'bg-red-100 text-red-600';
    case 'requires_human': return 'bg-orange-100 text-orange-600';
    default: return 'bg-gray-100 text-gray-600';
  }
};

// Components
const Header = () => (
  <header className="bg-white shadow-sm border-b">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex justify-between items-center py-6">
        <div className="flex items-center">
          <div className="flex-shrink-0">
            <h1 className="text-2xl font-bold text-gray-900">AI Workflow Orchestrator</h1>
          </div>
        </div>
        <div className="text-sm text-gray-500">
          Automate • Collaborate • Scale
        </div>
      </div>
    </div>
  </header>
);

const HeroSection = () => (
  <div className="relative bg-gradient-to-r from-blue-600 to-purple-600 text-white">
    <div className="absolute inset-0">
      <img 
        src="https://images.unsplash.com/photo-1542744094-24638eff58bb?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzh8MHwxfHNlYXJjaHwxfHx3b3JrZmxvdyUyMGF1dG9tYXRpb258ZW58MHx8fHwxNzUzMzQ5MjIwfDA&ixlib=rb-4.1.0&q=85" 
        alt="Workflow Automation"
        className="w-full h-full object-cover opacity-20"
      />
    </div>
    <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center">
        <h2 className="text-4xl font-extrabold sm:text-5xl">
          AI-Powered Workflow Orchestration
        </h2>
        <p className="mt-4 text-xl text-blue-100 max-w-3xl mx-auto">
          Define, automate, and monitor multi-step business workflows with real-time AI collaboration. 
          From content creation to social media campaigns - let AI handle the heavy lifting.
        </p>
        <div className="mt-8 flex justify-center space-x-4">
          <div className="bg-white bg-opacity-20 rounded-lg p-4 text-center">
            <div className="text-2xl font-bold">🤖</div>
            <div className="text-sm mt-1">AI-Powered</div>
          </div>
          <div className="bg-white bg-opacity-20 rounded-lg p-4 text-center">
            <div className="text-2xl font-bold">🔄</div>
            <div className="text-sm mt-1">Automated</div>
          </div>
          <div className="bg-white bg-opacity-20 rounded-lg p-4 text-center">
            <div className="text-2xl font-bold">👥</div>
            <div className="text-sm mt-1">Collaborative</div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const WorkflowCard = ({ workflow, onView, onExecute, onDelete }) => (
  <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 hover:shadow-lg transition-shadow">
    <div className="flex justify-between items-start mb-4">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">{workflow.name}</h3>
        <p className="text-sm text-gray-600 mt-1">{workflow.description}</p>
      </div>
      <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(workflow.status)}`}>
        {workflow.status}
      </span>
    </div>
    
    <div className="mb-4">
      <div className="text-sm text-gray-500 mb-2">{workflow.steps.length} steps</div>
      <div className="flex space-x-1">
        {workflow.steps.map((step, index) => (
          <div
            key={step.id}
            className={`w-4 h-2 rounded-full ${
              step.status === 'completed' ? 'bg-green-400' :
              step.status === 'in_progress' ? 'bg-blue-400' :
              step.status === 'failed' ? 'bg-red-400' :
              step.status === 'requires_human' ? 'bg-orange-400' :
              'bg-gray-200'
            }`}
            title={`${step.name}: ${step.status}`}
          />
        ))}
      </div>
    </div>
    
    <div className="flex space-x-2">
      <button
        onClick={() => onView(workflow)}
        className="flex-1 bg-blue-50 text-blue-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-100 transition-colors"
      >
        View Details
      </button>
      <button
        onClick={() => onExecute(workflow)}
        disabled={workflow.status === 'running'}
        className="flex-1 bg-green-50 text-green-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-green-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {workflow.status === 'running' ? 'Running...' : 'Execute'}
      </button>
      <button
        onClick={() => onDelete(workflow.id)}
        className="bg-red-50 text-red-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-red-100 transition-colors"
      >
        Delete
      </button>
    </div>
  </div>
);

const WorkflowDetails = ({ workflow, onClose, onCompleteStep }) => {
  const [humanInput, setHumanInput] = useState('');
  const [selectedStepId, setSelectedStepId] = useState('');

  const handleCompleteHumanStep = async (stepId) => {
    try {
      await axios.post(`${API}/workflows/${workflow.id}/steps/${stepId}/complete`, {
        content: humanInput
      });
      setHumanInput('');
      setSelectedStepId('');
      onCompleteStep();
    } catch (error) {
      console.error('Error completing step:', error);
    }
  };

  const getStepIcon = (type) => {
    switch(type) {
      case 'prompt': return '💭';
      case 'ai_generation': return '🤖';
      case 'human_review': return '👤';
      case 'formatting': return '📝';
      case 'webhook': return '🔗';
      default: return '⚙️';
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-hidden">
        <div className="bg-gray-50 px-6 py-4 border-b flex justify-between items-center">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{workflow.name}</h2>
            <p className="text-sm text-gray-600">{workflow.description}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          <div className="mb-6">
            <div className="flex items-center space-x-4 mb-4">
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(workflow.status)}`}>
                {workflow.status}
              </span>
              <span className="text-sm text-gray-500">
                Step {workflow.current_step_index + 1} of {workflow.steps.length}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {workflow.steps.map((step, index) => (
              <div
                key={step.id}
                className={`border rounded-lg p-4 ${
                  index === workflow.current_step_index ? 'border-blue-300 bg-blue-50' : 'border-gray-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center space-x-3">
                    <span className="text-lg">{getStepIcon(step.type)}</span>
                    <div>
                      <h3 className="font-medium text-gray-900">{step.name}</h3>
                      <p className="text-sm text-gray-600">{step.description}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${getStepStatusColor(step.status)}`}>
                    {step.status.replace('_', ' ')}
                  </span>
                </div>

                {step.output_data && step.output_data.content && (
                  <div className="mt-3 p-3 bg-gray-50 rounded border">
                    <div className="text-xs text-gray-500 mb-1">Output:</div>
                    <div className="text-sm text-gray-700 whitespace-pre-wrap">
                      {step.output_data.content}
                    </div>
                  </div>
                )}

                {step.error_message && (
                  <div className="mt-3 p-3 bg-red-50 rounded border border-red-200">
                    <div className="text-xs text-red-600 mb-1">Error:</div>
                    <div className="text-sm text-red-700">{step.error_message}</div>
                  </div>
                )}

                {step.status === 'requires_human' && (
                  <div className="mt-3 p-4 bg-orange-50 rounded border border-orange-200">
                    <div className="text-sm font-medium text-orange-800 mb-2">
                      Human input required
                    </div>
                    <textarea
                      value={selectedStepId === step.id ? humanInput : ''}
                      onChange={(e) => {
                        setHumanInput(e.target.value);
                        setSelectedStepId(step.id);
                      }}
                      placeholder="Enter your review or modifications..."
                      className="w-full p-2 border border-gray-300 rounded-md text-sm"
                      rows={3}
                    />
                    <button
                      onClick={() => handleCompleteHumanStep(step.id)}
                      disabled={!humanInput.trim() || selectedStepId !== step.id}
                      className="mt-2 bg-orange-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Complete Step
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const CreateWorkflowModal = ({ isOpen, onClose, onSubmit, templates }) => {
  const [formData, setFormData] = useState({ name: '', description: '', template: '' });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
    setFormData({ name: '', description: '', template: '' });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="bg-gray-50 px-6 py-4 border-b flex justify-between items-center">
          <h2 className="text-xl font-semibold text-gray-900">Create New Workflow</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6">
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Workflow Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({...formData, name: e.target.value})}
              className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Enter workflow name..."
              required
            />
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({...formData, description: e.target.value})}
              className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Describe your workflow..."
              rows={3}
              required
            />
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Template (Optional)
            </label>
            <select
              value={formData.template}
              onChange={(e) => setFormData({...formData, template: e.target.value})}
              className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">Start from scratch</option>
              {templates.map(template => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-100 text-gray-700 px-4 py-2 rounded-md font-medium hover:bg-gray-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-md font-medium hover:bg-blue-700 transition-colors"
            >
              Create Workflow
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

function App() {
  const [workflows, setWorkflows] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [selectedWorkflow, setSelectedWorkflow] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchWorkflows();
    fetchTemplates();
  }, []);

  const fetchWorkflows = async () => {
    try {
      const response = await axios.get(`${API}/workflows`);
      setWorkflows(response.data);
    } catch (error) {
      console.error('Error fetching workflows:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchTemplates = async () => {
    try {
      const response = await axios.get(`${API}/templates`);
      setTemplates(response.data);
    } catch (error) {
      console.error('Error fetching templates:', error);
    }
  };

  const handleCreateWorkflow = async (formData) => {
    try {
      if (formData.template) {
        // Create from template
        await axios.post(`${API}/templates/${formData.template}/create-workflow`, {
          name: formData.name,
          description: formData.description
        });
      } else {
        // Create empty workflow
        await axios.post(`${API}/workflows`, {
          name: formData.name,
          description: formData.description
        });
      }
      
      setShowCreateModal(false);
      fetchWorkflows();
    } catch (error) {
      console.error('Error creating workflow:', error);
    }
  };

  const handleExecuteWorkflow = async (workflow) => {
    try {
      await axios.post(`${API}/workflows/${workflow.id}/execute`, {
        workflow_id: workflow.id
      });
      
      // Refresh workflows to see updated status
      setTimeout(fetchWorkflows, 1000);
    } catch (error) {
      console.error('Error executing workflow:', error);
    }
  };

  const handleDeleteWorkflow = async (workflowId) => {
    if (!window.confirm('Are you sure you want to delete this workflow?')) return;
    
    try {
      await axios.delete(`${API}/workflows/${workflowId}`);
      fetchWorkflows();
    } catch (error) {
      console.error('Error deleting workflow:', error);
    }
  };

  const handleCompleteStep = () => {
    // Refresh workflow details and list
    fetchWorkflows();
    if (selectedWorkflow) {
      fetchWorkflowDetails(selectedWorkflow.id);
    }
  };

  const fetchWorkflowDetails = async (workflowId) => {
    try {
      const response = await axios.get(`${API}/workflows/${workflowId}`);
      setSelectedWorkflow(response.data);
    } catch (error) {
      console.error('Error fetching workflow details:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading workflows...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      
      {workflows.length === 0 ? (
        <>
          <HeroSection />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="text-center">
              <div className="bg-white rounded-lg shadow-lg p-8 max-w-2xl mx-auto">
                <img 
                  src="https://images.unsplash.com/photo-1694903089438-bf28d4697d9a?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzV8MHwxfHNlYXJjaHwxfHxBSSUyMGJ1c2luZXNzfGVufDB8fHx8MTc1MzM0OTIyN3ww&ixlib=rb-4.1.0&q=85"
                  alt="AI Business Collaboration"
                  className="w-24 h-24 mx-auto mb-6 rounded-full object-cover"
                />
                <h3 className="text-2xl font-bold text-gray-900 mb-4">
                  Ready to Automate Your Workflows?
                </h3>
                <p className="text-gray-600 mb-6">
                  Create your first AI-powered workflow in minutes. Choose from our templates or build from scratch.
                </p>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="bg-blue-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-blue-700 transition-colors"
                >
                  Create Your First Workflow
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Your Workflows</h2>
              <p className="text-gray-600">Manage and monitor your AI-powered workflows</p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
            >
              + New Workflow
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {workflows.map(workflow => (
              <WorkflowCard
                key={workflow.id}
                workflow={workflow}
                onView={setSelectedWorkflow}
                onExecute={handleExecuteWorkflow}
                onDelete={handleDeleteWorkflow}
              />
            ))}
          </div>
        </div>
      )}

      {selectedWorkflow && (
        <WorkflowDetails
          workflow={selectedWorkflow}
          onClose={() => setSelectedWorkflow(null)}
          onCompleteStep={handleCompleteStep}
        />
      )}

      <CreateWorkflowModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateWorkflow}
        templates={templates}
      />

      {/* Footer */}
      <footer className="bg-white border-t mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex items-center justify-center space-x-8">
            <img 
              src="https://images.unsplash.com/photo-1523961131990-5ea7c61b2107?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzV8MHwxfHNlYXJjaHwzfHxBSSUyMGJ1c2luZXNzfGVufDB8fHx8MTc1MzM0OTIyN3ww&ixlib=rb-4.1.0&q=85"
              alt="Network Visualization"
              className="w-16 h-16 rounded-lg object-cover opacity-60"
            />
            <div className="text-center">
              <p className="text-gray-600">AI-Assistive Task Flow Orchestrator</p>
              <p className="text-sm text-gray-500">Powered by OpenAI • Built for Teams</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;