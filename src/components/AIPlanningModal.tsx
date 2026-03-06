import { useState, useEffect } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import { AIPlan, AIGeneratedTask } from '../types';
import './AIPlanningModal.css';

interface AIPlanningModalProps {
  isOpen: boolean;
  onClose: () => void;
  boardId: number;
}

export default function AIPlanningModal({ isOpen, onClose, boardId }: AIPlanningModalProps) {
  const { columns, createTask, loadTasks, loadColumns } = useBoardStore();

  // State
  const [view, setView] = useState<'list' | 'create' | 'review'>('list');
  const [plans, setPlans] = useState<AIPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<AIPlan | null>(null);
  const [userInput, setUserInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedTasks, setSelectedTasks] = useState<Set<string>>(new Set());
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const boardColumns = columns.filter(c => c.board_id === boardId);

  // Load plans on mount
  useEffect(() => {
    if (isOpen) {
      loadPlans();
    }
  }, [isOpen, boardId]);

  const loadPlans = async () => {
    try {
      const loadedPlans = await window.electronAPI.getAIPlans(boardId);
      setPlans(loadedPlans);
    } catch (error) {
      console.error('Failed to load AI plans:', error);
    }
  };

  const handleGeneratePlan = async () => {
    if (!userInput.trim()) {
      alert('Please enter your project plan');
      return;
    }

    setIsProcessing(true);

    try {
      const response = await window.electronAPI.generateProjectPlan(userInput);

      // Parse JSON response
      let jsonText = response.trim();
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.replace(/^```json\n?/, '').replace(/\n?```$/, '');
      } else if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/^```\n?/, '').replace(/\n?```$/, '');
      }

      const objectMatch = jsonText.match(/\{[\s\S]*\}/);
      if (objectMatch) {
        jsonText = objectMatch[0];
      }

      const parsed = JSON.parse(jsonText);

      if (parsed.tasks && Array.isArray(parsed.tasks)) {
        // Add fingerprints to tasks
        const tasksWithFingerprints: AIGeneratedTask[] = parsed.tasks.map((task: any) => ({
          ...task,
          fingerprint: task.title.toLowerCase().trim().replace(/[^a-z0-9]/g, '')
        }));

        // Save the plan to database
        const savedPlan = await window.electronAPI.saveAIPlan({
          board_id: boardId,
          user_input: userInput,
          analysis: parsed.analysis || null,
          tasks: tasksWithFingerprints,
          created_task_ids: []
        });

        // Reload plans and switch to review view
        await loadPlans();
        setSelectedPlan(savedPlan);
        setView('review');
        setUserInput('');
      } else {
        alert('AI response format was invalid. Please try again.');
      }
    } catch (error) {
      console.error('Error generating tasks:', error);
      alert('Error generating tasks: ' + (error as Error).message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCreateSelectedTasks = async () => {
    if (!selectedPlan || selectedTasks.size === 0) {
      alert('No tasks selected');
      return;
    }

    if (!boardColumns || boardColumns.length === 0) {
      alert('No columns found on this board. Please create columns first.');
      return;
    }

    setIsProcessing(true);
    let createdCount = 0;
    const createdIds: number[] = [];

    try {
      const backlogColumn = boardColumns.find(c => c.name.toLowerCase() === 'backlog') || boardColumns[0];

      const tasksToCreate = selectedPlan.tasks.filter(task =>
        selectedTasks.has(task.fingerprint) &&
        !selectedPlan.created_task_ids.includes(task.fingerprint as any)
      );

      for (const task of tasksToCreate) {
        try {
          const targetColumn = boardColumns.find(c =>
            c.name.toLowerCase() === (task.column || '').toLowerCase()
          ) || backlogColumn;

          const taskData = {
            column_id: targetColumn.id,
            title: task.title,
            description: task.description || '',
            priority: task.priority || 'medium',
            tags: task.tags || [],
            execution_order: task.execution_order || 999,
            estimated_hours: task.estimated_hours || null,
          };

          const createdTask = await createTask(taskData);
          createdIds.push(createdTask.id);
          createdCount++;
        } catch (taskError) {
          console.error(`Failed to create task "${task.title}":`, taskError);
        }
      }

      if (createdCount > 0) {
        // Update the plan with created task IDs
        await window.electronAPI.updateAIPlan(selectedPlan.id, {
          created_task_ids: [...selectedPlan.created_task_ids, ...createdIds]
        });

        // Update board context with fingerprints
        const fingerprints = tasksToCreate.map(t => t.fingerprint);
        await window.electronAPI.updateBoardContext(boardId, {
          task_fingerprints: fingerprints
        });

        // Reload everything
        await loadColumns(boardId);
        await loadTasks(boardId);
        await loadPlans();

        alert(`Successfully created ${createdCount} tasks!`);
        setSelectedTasks(new Set());
      }
    } catch (error) {
      console.error('Error creating tasks:', error);
      alert('Error creating tasks: ' + (error as Error).message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeletePlan = async (planId: number) => {
    if (!confirm('Are you sure you want to delete this plan? This will not delete any tasks already created.')) {
      return;
    }

    try {
      await window.electronAPI.deleteAIPlan(planId);
      await loadPlans();
      if (selectedPlan?.id === planId) {
        setSelectedPlan(null);
        setView('list');
      }
    } catch (error) {
      console.error('Failed to delete plan:', error);
      alert('Failed to delete plan');
    }
  };

  const toggleTaskSelection = (fingerprint: string) => {
    const newSelection = new Set(selectedTasks);
    if (newSelection.has(fingerprint)) {
      newSelection.delete(fingerprint);
    } else {
      newSelection.add(fingerprint);
    }
    setSelectedTasks(newSelection);
  };

  const selectAllTasks = () => {
    if (!selectedPlan) return;
    const uncreatedTasks = selectedPlan.tasks.filter(t =>
      !selectedPlan.created_task_ids.includes(t.fingerprint as any)
    );
    setSelectedTasks(new Set(uncreatedTasks.map(t => t.fingerprint)));
  };

  const deselectAllTasks = () => {
    setSelectedTasks(new Set());
  };

  if (!isOpen) return null;

  // Get unique categories for filtering
  const categories = selectedPlan
    ? ['all', ...Array.from(new Set(selectedPlan.tasks.map(t => t.category).filter(Boolean)))]
    : [];

  const filteredTasks = selectedPlan
    ? selectedPlan.tasks.filter(t =>
        categoryFilter === 'all' || t.category === categoryFilter
      )
    : [];

  const uncreatedCount = selectedPlan
    ? selectedPlan.tasks.filter(t => !selectedPlan.created_task_ids.includes(t.fingerprint as any)).length
    : 0;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content ai-planning-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>🤖 AI Project Planner</h2>
          <button className="btn-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          {/* Navigation */}
          <div className="plan-nav">
            <button
              className={`nav-btn ${view === 'list' ? 'active' : ''}`}
              onClick={() => setView('list')}
            >
              📋 All Plans ({plans.length})
            </button>
            <button
              className={`nav-btn ${view === 'create' ? 'active' : ''}`}
              onClick={() => setView('create')}
            >
              ✨ Create New Plan
            </button>
          </div>

          {/* List View */}
          {view === 'list' && (
            <div className="plans-list-view">
              {plans.length === 0 ? (
                <div className="empty-state">
                  <h3>No Plans Yet</h3>
                  <p>Create your first AI-generated project plan to get started!</p>
                  <button className="btn-primary" onClick={() => setView('create')}>
                    ✨ Create Your First Plan
                  </button>
                </div>
              ) : (
                <div className="plans-list">
                  {plans.map(plan => (
                    <div key={plan.id} className="plan-card">
                      <div className="plan-card-header">
                        <div className="plan-info">
                          <h4>{plan.analysis?.project_type || 'Project Plan'}</h4>
                          <p className="plan-date">
                            Created {new Date(plan.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="plan-stats">
                          <span className="stat">
                            {plan.tasks.length} tasks
                          </span>
                          <span className="stat created">
                            {plan.created_task_ids.length} created
                          </span>
                          <span className="stat remaining">
                            {plan.tasks.length - plan.created_task_ids.length} remaining
                          </span>
                        </div>
                      </div>
                      <div className="plan-card-body">
                        <p className="plan-input-preview">{plan.user_input.substring(0, 150)}...</p>
                      </div>
                      <div className="plan-card-actions">
                        <button
                          className="btn-primary-small"
                          onClick={() => {
                            setSelectedPlan(plan);
                            setView('review');
                          }}
                        >
                          Review & Create Tasks
                        </button>
                        <button
                          className="btn-danger-small"
                          onClick={() => handleDeletePlan(plan.id)}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Create View */}
          {view === 'create' && (
            <div className="planning-input-section">
              <div className="input-instructions">
                <h3>🚀 Describe Your Project or Business Idea</h3>
                <p><strong>The AI will perform a COMPREHENSIVE analysis covering:</strong></p>
                <ul className="features-list">
                  <li>📈 Marketing Strategy & Brand Positioning</li>
                  <li>💰 Sales & Monetization Planning</li>
                  <li>🏗️ Technical Infrastructure & Architecture</li>
                  <li>💻 Codebase & Development Stack</li>
                  <li>✨ Core Features & User Experience</li>
                  <li>📊 Business Operations & Compliance</li>
                  <li>📱 Growth & Optimization Strategy</li>
                </ul>
                <p><strong>You'll get 40-100+ actionable tasks</strong> organized by category.</p>
              </div>

              <textarea
                value={userInput}
                onChange={(e) => setUserInput(e.target.value)}
                placeholder="Describe your project in detail...

Example: Build a SaaS platform that helps real estate investors automate cost segregation studies using AI to maximize tax deductions..."
                className="planning-input"
                rows={12}
                disabled={isProcessing}
              />

              <div className="planning-actions">
                <button
                  onClick={handleGeneratePlan}
                  disabled={isProcessing || !userInput.trim()}
                  className="btn-primary"
                >
                  {isProcessing ? '⏳ Generating...' : '🚀 Generate Plan'}
                </button>
                <button onClick={() => setView('list')} className="btn-secondary">
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Review View */}
          {view === 'review' && selectedPlan && (
            <div className="plan-review-section">
              {/* Analysis Summary */}
              {selectedPlan.analysis && (
                <div className="analysis-summary">
                  <h3>🎯 Project Analysis</h3>
                  <div className="analysis-grid">
                    <div className="analysis-item">
                      <strong>Type:</strong> {selectedPlan.analysis.project_type}
                    </div>
                    <div className="analysis-item">
                      <strong>Target Market:</strong> {selectedPlan.analysis.target_market}
                    </div>
                  </div>
                </div>
              )}

              {/* Task Selection Controls */}
              <div className="task-controls">
                <div className="task-stats">
                  <span>{selectedPlan.tasks.length} total tasks</span>
                  <span className="created-badge">{selectedPlan.created_task_ids.length} created</span>
                  <span className="remaining-badge">{uncreatedCount} remaining</span>
                  <span className="selected-badge">{selectedTasks.size} selected</span>
                </div>

                <div className="task-actions">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="category-select-small"
                  >
                    {categories.map(cat => (
                      <option key={cat} value={cat}>
                        {cat === 'all' ? 'All Categories' : cat}
                      </option>
                    ))}
                  </select>

                  <button onClick={selectAllTasks} className="btn-secondary-small">
                    Select All Uncreated
                  </button>
                  <button onClick={deselectAllTasks} className="btn-secondary-small">
                    Deselect All
                  </button>
                  <button
                    onClick={handleCreateSelectedTasks}
                    disabled={selectedTasks.size === 0 || isProcessing}
                    className="btn-primary-small"
                  >
                    {isProcessing ? '⏳ Creating...' : `✅ Create ${selectedTasks.size} Tasks`}
                  </button>
                </div>
              </div>

              {/* Tasks List */}
              <div className="tasks-checklist">
                {filteredTasks.map((task, idx) => {
                  const isCreated = selectedPlan.created_task_ids.includes(task.fingerprint as any);
                  const isSelected = selectedTasks.has(task.fingerprint);

                  return (
                    <div
                      key={idx}
                      className={`task-checkbox-item ${isCreated ? 'created' : ''} ${isSelected ? 'selected' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isCreated}
                        onChange={() => toggleTaskSelection(task.fingerprint)}
                      />
                      <div className="task-checkbox-content">
                        <div className="task-checkbox-header">
                          <span className="task-order">#{task.execution_order}</span>
                          {task.category && (
                            <span className="category-badge-small">{task.category}</span>
                          )}
                          <h4>{task.title}</h4>
                          {isCreated && <span className="created-checkmark">✓ Created</span>}
                        </div>
                        <p className="task-description-preview">
                          {task.description.substring(0, 200)}...
                        </p>
                        {task.estimated_hours && (
                          <span className="task-hours">⏱️ {task.estimated_hours}h</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="review-footer">
                <button onClick={() => setView('list')} className="btn-secondary">
                  ← Back to Plans
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
