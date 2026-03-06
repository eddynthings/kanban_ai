import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { useBoardStore } from '../store/useBoardStore';
import { TaskAttachment, DependencyGraph } from '../types';
import './TaskDetail.css';

export default function TaskDetail() {
  const { selectedTask, selectTask, updateTask, deleteTask, users, loadUsers, selectedBoard, tasks } = useBoardStore();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [tags, setTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [assignedTo, setAssignedTo] = useState<number | undefined>(undefined);
  const [dependsOn, setDependsOn] = useState<number[]>([]);
  const [dependencyGraph, setDependencyGraph] = useState<DependencyGraph | null>(null);
  const [executionOrder, setExecutionOrder] = useState<number | undefined>(undefined);
  const [startDate, setStartDate] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [estimatedHours, setEstimatedHours] = useState<number | undefined>(undefined);
  const [newDependency, setNewDependency] = useState<string>('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [isImproving, setIsImproving] = useState(false);
  const [showExecutionReport, setShowExecutionReport] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (selectedTask) {
      setTitle(selectedTask.title);
      setDescription(selectedTask.description || '');
      setPriority(selectedTask.priority);
      setTags(selectedTask.tags || []);
      setAttachments(selectedTask.attachments || []);
      setAssignedTo(selectedTask.assigned_to);
      setDependsOn(selectedTask.depends_on || []);
      setExecutionOrder(selectedTask.execution_order);
      setStartDate(selectedTask.start_date || '');
      setDueDate(selectedTask.due_date || '');
      setEstimatedHours(selectedTask.estimated_hours);

      // Set URL hash for direct linking
      window.location.hash = `task-${selectedTask.id}`;

      // Load dependency graph
      loadDependencyGraph();
    }
  }, [selectedTask]);

  const loadDependencyGraph = async () => {
    if (!selectedTask) return;

    try {
      const graph = await window.electronAPI.getTaskDependencyGraph(selectedTask.id);
      setDependencyGraph(graph);
    } catch (error) {
      console.error('Failed to load dependency graph:', error);
    }
  };

  if (!selectedTask) return null;

  const handleSave = async () => {
    await updateTask(selectedTask.id, {
      title,
      description,
      priority,
      tags,
      attachments,
      assigned_to: assignedTo,
      depends_on: dependsOn,
      execution_order: executionOrder,
      start_date: startDate || undefined,
      due_date: dueDate || undefined,
      estimated_hours: estimatedHours,
    });
  };

  const handleSearchChange = (value: string) => {
    setNewDependency(value);

    if (value.trim().length > 0) {
      const results = tasks.filter(t =>
        t.id !== selectedTask.id && // Don't include self
        !dependsOn.includes(t.id) && // Don't include already added
        t.title.toLowerCase().includes(value.toLowerCase())
      ).slice(0, 5); // Limit to 5 results

      setSearchResults(results);
      setShowSearchDropdown(results.length > 0);
    } else {
      setSearchResults([]);
      setShowSearchDropdown(false);
    }
  };

  const addDependency = async (taskId: number) => {
    if (taskId === selectedTask.id) {
      alert('A task cannot depend on itself');
      return;
    }

    try {
      let graph = dependencyGraph;

      if (!graph) {
        // Create new graph with current task and new dependency
        graph = await window.electronAPI.getOrCreateDependencyGraph([selectedTask.id, taskId]);
      } else {
        // Add to existing graph
        graph = await window.electronAPI.addTaskToGraph(graph.id, taskId);
      }

      setDependencyGraph(graph);
      setNewDependency('');
      setSearchResults([]);
      setShowSearchDropdown(false);
    } catch (error) {
      console.error('Failed to add dependency:', error);
      alert('Failed to add dependency');
    }
  };

  const removeDependency = async (taskId: number) => {
    if (!dependencyGraph) return;

    try {
      const updatedGraph = await window.electronAPI.removeTaskFromGraph(dependencyGraph.id, taskId);
      setDependencyGraph(updatedGraph);
    } catch (error) {
      console.error('Failed to remove dependency:', error);
      alert('Failed to remove dependency');
    }
  };

  const handleDragEnd = async (result: DropResult) => {
    if (!result.destination || !dependencyGraph) return;

    const items = Array.from(dependencyGraph.ordered_task_ids);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    try {
      const updatedGraph = await window.electronAPI.updateDependencyGraph(dependencyGraph.id, items);
      setDependencyGraph(updatedGraph);
    } catch (error) {
      console.error('Failed to reorder dependencies:', error);
      alert('Failed to reorder dependencies');
    }
  };

  const handleDelete = async () => {
    if (confirm('Are you sure you want to delete this task?')) {
      await deleteTask(selectedTask.id);
    }
  };

  const addTag = () => {
    if (newTag.trim() && !tags.includes(newTag.trim())) {
      setTags([...tags, newTag.trim()]);
      setNewTag('');
    }
  };

  const removeTag = (tag: string) => {
    setTags(tags.filter(t => t !== tag));
  };

  const handleFileSelect = async () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const attachment = await window.electronAPI.uploadFile(selectedTask.id, file.path);
        setAttachments([...attachments, attachment]);
      } catch (error) {
        console.error('Failed to upload file:', error);
        alert('Failed to upload file: ' + file.name);
      }
    }

    // Clear input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (confirm('Delete this attachment?')) {
      try {
        await window.electronAPI.deleteAttachment(selectedTask.id, attachmentId);
        setAttachments(attachments.filter(a => a.id !== attachmentId));
      } catch (error) {
        console.error('Failed to delete attachment:', error);
      }
    }
  };

  const handleMagicImprove = async () => {
    if (!description.trim()) {
      alert('Please enter some text first.');
      return;
    }

    setIsImproving(true);

    try {
      // Pass task context to generate implementation plan
      const taskContext = {
        title: title,
        priority: priority,
        tags: tags
      };

      // Call Claude API to generate implementation plan
      const plan = await window.electronAPI.improveTaskDescription(description, taskContext);

      if (plan && plan !== description) {
        setDescription(plan);
        alert('✨ Implementation plan generated successfully!\n\nYou can now assign this task to AI Agent and click "Execute Board" to implement it.');
      }
    } catch (error: any) {
      console.error('Magic improve error:', error);

      // If Claude is not configured, fall back to manual copy/paste
      if (error.message && error.message.includes('not available')) {
        const shouldContinue = confirm(
          'Claude AI is not configured yet.\n\n' +
          'Would you like to manually copy the text and get it improved?\n\n' +
          'Click OK to copy, then paste back the improved version.'
        );

        if (shouldContinue) {
          navigator.clipboard.writeText(description);
          const improved = prompt('Paste the AI-improved text here:', description);
          if (improved && improved !== description) {
            setDescription(improved);
          }
        }
      } else {
        alert('Error generating implementation plan: ' + error.message);
      }
    } finally {
      setIsImproving(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const copyShareLink = () => {
    const url = `${window.location.origin}${window.location.pathname}#task-${selectedTask.id}`;
    navigator.clipboard.writeText(url);
    alert('✅ Task link copied to clipboard!');
  };

  return (
    <div className="task-detail-overlay" onClick={() => selectTask(null)}>
      <div className="task-detail" onClick={(e) => e.stopPropagation()}>
        <div className="task-detail-header">
          <h2>Task Details</h2>
          <div className="task-detail-header-actions">
            <button onClick={copyShareLink} className="btn-share" title="Copy shareable link">
              🔗 Share
            </button>
            <button onClick={() => selectTask(null)} className="btn-close">
              ✕
            </button>
          </div>
        </div>

      <div className="task-detail-body">
        <div className="form-group">
          <label>Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input-full"
          />
        </div>

        <div className="form-group">
          <div className="description-header">
            <label>Description (Markdown supported)</label>
            <div className="description-actions">
              <button
                onClick={handleMagicImprove}
                disabled={isImproving}
                className="btn-magic"
                title="AI Magic: Generate implementation plan for this task"
              >
                {isImproving ? '✨ Generating Plan...' : '✨ Generate Plan'}
              </button>
              <button
                onClick={() => setIsPreview(!isPreview)}
                className="btn-secondary-small"
              >
                {isPreview ? '✏️ Edit' : '👁️ Preview'}
              </button>
            </div>
          </div>

          {isPreview ? (
            <div className="markdown-preview">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {description || '*No description*'}
              </ReactMarkdown>
            </div>
          ) : (
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={12}
              className="input-full markdown-editor"
              placeholder="Add a detailed description... (supports **bold**, *italic*, lists, etc.)"
            />
          )}
          <div className="markdown-help">
            💡 Supports: **bold**, *italic*, `code`, [links](url), lists, checkboxes
          </div>
        </div>

        <div className="form-group">
          <div className="attachments-header">
            <label>Attachments</label>
            <button onClick={handleFileSelect} className="btn-secondary-small">
              📎 Add Files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
          </div>

          {attachments.length > 0 ? (
            <div className="attachments-list">
              {attachments.map((attachment) => (
                <div key={attachment.id} className="attachment-item">
                  {attachment.type === 'image' ? (
                    <div className="attachment-preview">
                      <img
                        src={`file://${attachment.filepath}`}
                        alt={attachment.filename}
                        style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '4px' }}
                      />
                    </div>
                  ) : (
                    <div className="attachment-icon">📄</div>
                  )}
                  <div className="attachment-info">
                    <div className="attachment-filename">{attachment.filename}</div>
                    <div className="attachment-size">{formatBytes(attachment.size)}</div>
                  </div>
                  <button
                    onClick={() => handleDeleteAttachment(attachment.id)}
                    className="btn-delete-attachment"
                  >
                    🗑️
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="no-attachments">No attachments yet</div>
          )}
        </div>

        <div className="form-group">
          <label>Priority</label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as any)}
            className="input-full"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </div>

        <div className="form-group">
          <label>Execution Order</label>
          <p className="field-description">
            Set the execution order for Claude Code. Lower numbers execute first (1, 2, 3...).
          </p>
          <input
            type="number"
            value={executionOrder || ''}
            onChange={(e) => setExecutionOrder(e.target.value ? Number(e.target.value) : undefined)}
            placeholder="Leave empty for automatic ordering"
            className="input-full"
            min="1"
          />
        </div>

        <div className="form-group-row">
          <div className="form-group">
            <label>Start Date</label>
            <p className="field-description">When work on this task begins</p>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="input-full"
            />
          </div>
          <div className="form-group">
            <label>Due Date</label>
            <p className="field-description">When this task should be completed</p>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="input-full"
            />
          </div>
        </div>

        <div className="form-group">
          <label>Estimated Hours</label>
          <p className="field-description">
            Estimated time to complete this task (for Gantt chart visualization)
          </p>
          <input
            type="number"
            value={estimatedHours || ''}
            onChange={(e) => setEstimatedHours(e.target.value ? Number(e.target.value) : undefined)}
            placeholder="e.g., 8"
            className="input-full"
            min="0.5"
            step="0.5"
          />
        </div>

        <div className="form-group">
          <label>Assigned To</label>
          <select
            value={assignedTo || ''}
            onChange={(e) => setAssignedTo(e.target.value ? Number(e.target.value) : undefined)}
            className="input-full"
          >
            <option value="">Unassigned</option>
            {users.map(user => (
              <option key={user.id} value={user.id}>
                {user.type === 'ai' ? '🤖 ' : '👤 '}{user.name}
              </option>
            ))}
          </select>
          {assignedTo && users.find(u => u.id === assignedTo)?.type === 'ai' && (
            <div className="ai-assigned-notice" style={{
              marginTop: '8px',
              padding: '8px',
              background: '#e3f2fd',
              borderRadius: '4px',
              fontSize: '12px',
              color: '#1976d2'
            }}>
              🤖 This task will be executed by AI Agent when you run "Execute Board"
            </div>
          )}
        </div>

        <div className="form-group">
          <label>Tags</label>
          <div className="tags-container">
            {tags.map((tag, i) => (
              <span key={i} className="tag">
                {tag}
                <button onClick={() => removeTag(tag)} className="tag-remove">
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div className="tag-input-group">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
              placeholder="Add tag..."
              className="input-tag"
            />
            <button type="button" onClick={addTag} className="btn-add-tag">
              Add
            </button>
          </div>
        </div>

        <div className="form-group">
          <label>Task Dependencies (Shared)</label>
          <p className="field-description">
            {dependencyGraph
              ? `Linked with ${dependencyGraph.task_ids.length} task(s). Drag to reorder execution sequence.`
              : 'Link tasks to create a shared execution graph. All linked tasks will see the same dependencies.'}
          </p>

          {dependencyGraph && dependencyGraph.ordered_task_ids.length > 0 ? (
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable droppableId="dependencies">
                {(provided) => (
                  <div
                    className="dependencies-container"
                    {...provided.droppableProps}
                    ref={provided.innerRef}
                  >
                    {dependencyGraph.ordered_task_ids.map((taskId, index) => {
                      const depTask = tasks.find(t => t.id === taskId);
                      if (!depTask) return null;

                      return (
                        <Draggable
                          key={taskId}
                          draggableId={`task-${taskId}`}
                          index={index}
                        >
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              className={`dependency-item ${snapshot.isDragging ? 'dragging' : ''} ${taskId === selectedTask.id ? 'current-task' : ''}`}
                            >
                              <span className="drag-handle">⋮⋮</span>
                              <span className="dependency-position">{index + 1}</span>
                              <span className="dependency-info">
                                <span className="dependency-id">#{taskId}</span>
                                <span className="dependency-title">
                                  {depTask.title}
                                  {taskId === selectedTask.id && ' (You are here)'}
                                </span>
                                {depTask.status && (
                                  <span className={`dependency-status status-${depTask.status}`}>
                                    {depTask.status}
                                  </span>
                                )}
                              </span>
                              {taskId !== selectedTask.id && (
                                <button
                                  onClick={() => removeDependency(taskId)}
                                  className="btn-remove-dependency"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          )}
                        </Draggable>
                      );
                    })}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          ) : (
            <div className="no-dependencies">
              No linked tasks yet. Search below to link tasks together.
            </div>
          )}
          <div className="dependency-input-group">
            <div className="dependency-search-container">
              <input
                type="text"
                value={newDependency}
                onChange={(e) => handleSearchChange(e.target.value)}
                onFocus={() => newDependency && setShowSearchDropdown(searchResults.length > 0)}
                placeholder="Search task by title..."
                className="input-dependency"
              />
              {showSearchDropdown && (
                <div className="dependency-search-dropdown">
                  {searchResults.map(task => (
                    <div
                      key={task.id}
                      className="dependency-search-result"
                      onClick={() => addDependency(task.id)}
                    >
                      <span className="dependency-search-id">#{task.id}</span>
                      <span className="dependency-search-title">{task.title}</span>
                      {task.status && (
                        <span className={`dependency-search-status status-${task.status}`}>
                          {task.status}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="dependency-help">
            💡 Start typing to search for tasks by title. The task ID will be shown for verification.
          </div>
        </div>

        <div className="form-group">
          <label>Task Status</label>
          {selectedTask.status && (
            <div className={`task-status task-status-${selectedTask.status}`}>
              {selectedTask.status.replace('_', ' ').toUpperCase()}
            </div>
          )}
          {!selectedTask.status && (
            <div className="task-status task-status-pending">PENDING</div>
          )}
          <p className="field-description">
            Status is automatically updated during board execution.
          </p>
        </div>

        {/* Execution Report Section */}
        {selectedTask.status === 'completed' && (selectedTask as any).execution_report && (
          <div className="form-group execution-report-section">
            <div
              className="execution-report-header"
              onClick={() => setShowExecutionReport(!showExecutionReport)}
              style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <span style={{ fontSize: '18px' }}>
                {showExecutionReport ? '▼' : '▶'}
              </span>
              <label style={{ margin: 0, cursor: 'pointer' }}>
                Execution Report
              </label>
              <span style={{
                fontSize: '12px',
                color: '#666',
                marginLeft: 'auto'
              }}>
                {(selectedTask as any).execution_report.fileCount} file(s) changed
              </span>
            </div>

            {showExecutionReport && (
              <div className="execution-report-content" style={{
                marginTop: '12px',
                padding: '12px',
                background: '#f5f5f5',
                borderRadius: '4px',
                fontSize: '13px'
              }}>
                <div style={{ marginBottom: '12px' }}>
                  <strong>Completed:</strong>{' '}
                  {new Date((selectedTask as any).execution_report.completedAt).toLocaleString()}
                </div>

                {(selectedTask as any).execution_report.filesChanged &&
                 (selectedTask as any).execution_report.filesChanged.length > 0 && (
                  <div>
                    <strong>Files Changed:</strong>
                    <ul style={{
                      marginTop: '8px',
                      marginBottom: '0',
                      paddingLeft: '20px'
                    }}>
                      {(selectedTask as any).execution_report.filesChanged.map((file: any, idx: number) => (
                        <li key={idx} style={{ marginBottom: '6px' }}>
                          <span
                            className={`file-action-badge ${file.action.toLowerCase()}`}
                            style={{
                              display: 'inline-block',
                              padding: '2px 6px',
                              borderRadius: '3px',
                              fontSize: '11px',
                              fontWeight: 'bold',
                              marginRight: '8px',
                              background: file.action === 'CREATE' ? '#4caf50' : '#2196f3',
                              color: 'white'
                            }}
                          >
                            {file.action}
                          </span>
                          <a
                            href="#"
                            onClick={(e) => {
                              e.preventDefault();
                              window.electronAPI.openInVSCode(file.fullPath);
                            }}
                            style={{
                              color: '#0066cc',
                              textDecoration: 'none',
                              fontFamily: 'monospace'
                            }}
                            title="Open in VS Code"
                          >
                            {file.path}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(selectedTask as any).execution_report.usage && (
                  <div style={{
                    marginTop: '12px',
                    paddingTop: '12px',
                    borderTop: '1px solid #ddd',
                    fontSize: '12px',
                    color: '#666'
                  }}>
                    <strong>AI Usage:</strong>{' '}
                    {(selectedTask as any).execution_report.usage.input_tokens} input tokens, {' '}
                    {(selectedTask as any).execution_report.usage.output_tokens} output tokens
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="form-group">
          <label>Metadata</label>
          <div className="metadata">
            <p><strong>Created:</strong> {new Date(selectedTask.created_at).toLocaleString()}</p>
            <p><strong>Updated:</strong> {new Date(selectedTask.updated_at).toLocaleString()}</p>
            {selectedTask.completed_at && (
              <p><strong>Completed:</strong> {new Date(selectedTask.completed_at).toLocaleString()}</p>
            )}
            <p><strong>ID:</strong> {selectedTask.id}</p>
          </div>
        </div>
      </div>

      <div className="task-detail-footer">
        <button onClick={handleSave} className="btn-primary">
          💾 Save Changes
        </button>
        <button onClick={handleDelete} className="btn-danger">
          🗑️ Delete Task
        </button>
      </div>
      </div>
    </div>
  );
}
