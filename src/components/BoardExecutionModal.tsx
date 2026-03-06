import { useState, useEffect } from 'react';
import './BoardExecutionModal.css';

interface BoardExecutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  boardId: number;
  boardName: string;
}

export default function BoardExecutionModal({ isOpen, onClose, boardId, boardName }: BoardExecutionModalProps) {
  const [isExecuting, setIsExecuting] = useState(false);
  const [queue, setQueue] = useState<any[]>([]);
  const [currentTaskIndex, setCurrentTaskIndex] = useState(0);
  const [output, setOutput] = useState<string[]>([]);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    if (!isOpen) return;

    // Check if there's an active execution when opening
    const checkActiveExecution = async () => {
      try {
        const status = await window.electronAPI.getBoardExecutionStatus();
        if (status.active && status.queue) {
          setQueue(status.queue);
          setCurrentTaskIndex(status.currentTaskIndex);
          setIsExecuting(true);
          setOutput(prev => [...prev, `📋 Resuming view of active execution: ${status.totalTasks} task(s)\n`]);
        }
      } catch (error) {
        console.error('Failed to check execution status:', error);
      }
    };

    checkActiveExecution();

    // Set up event listeners
    const queueHandler = (data: any) => {
      setQueue(data.queue);
      setOutput(prev => [...prev, `📋 Queue prepared: ${data.total} task(s) assigned to AI Agent\n`]);
    };

    const progressHandler = (data: any) => {
      if (data.status === 'starting') {
        setCurrentTaskIndex(data.currentTask - 1);
        setOutput(prev => [...prev, `\n🚀 Starting task ${data.currentTask}/${data.totalTasks}: ${data.task.title}\n`]);
      } else if (data.status === 'executing' && data.output) {
        setOutput(prev => [...prev, data.output.message]);
      }
    };

    window.electronAPI.onBoardExecutionQueue(queueHandler);
    window.electronAPI.onBoardExecutionProgress(progressHandler);

    // Note: Electron IPC doesn't support removeListener easily
    // The handlers will be overwritten on next open
  }, [isOpen]);

  const handleExecute = async () => {
    setIsExecuting(true);
    setOutput(['🔄 Initializing AI execution...\n']);
    setResult(null);

    try {
      const execResult = await window.electronAPI.executeBoardWithAI(boardId);
      setResult(execResult);
      setOutput(prev => [
        ...prev,
        `\n✅ Board execution completed!`,
        `\n📊 Results:`,
        `   • Completed: ${execResult.completed}/${execResult.total}`,
        `   • Failed: ${execResult.failed}/${execResult.total}\n`
      ]);
    } catch (error: any) {
      console.error('Board execution failed:', error);
      setOutput(prev => [...prev, `\n❌ Error: ${error.message}\n`]);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleCancel = async () => {
    try {
      await window.electronAPI.cancelBoardExecution();
      setOutput(prev => [...prev, '\n⚠️ Execution cancelled by user\n']);
      setIsExecuting(false);
    } catch (error) {
      console.error('Failed to cancel:', error);
    }
  };

  const handleClose = () => {
    if (!isExecuting) {
      setQueue([]);
      setCurrentTaskIndex(0);
      setOutput([]);
      setResult(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="board-execution-modal-overlay" onClick={() => !isExecuting && handleClose()}>
      <div className="board-execution-modal" onClick={(e) => e.stopPropagation()}>
        <div className="board-execution-modal-header">
          <h2>🚀 Execute Board: {boardName}</h2>
          <button
            onClick={handleClose}
            className="btn-close"
            disabled={isExecuting}
          >
            ✕
          </button>
        </div>

        <div className="board-execution-modal-body">
          {!isExecuting && queue.length === 0 && !result && (
            <div className="execution-start">
              <p>Execute all tasks assigned to AI Agent in dependency order.</p>
              <button onClick={handleExecute} className="btn-start-execution">
                ▶️ Start Execution
              </button>
            </div>
          )}

          {queue.length > 0 && (
            <div className="execution-queue">
              <h3>Task Queue ({queue.length} tasks)</h3>
              <div className="queue-list">
                {queue.map((task, index) => (
                  <div
                    key={task.id}
                    className={`queue-item ${index === currentTaskIndex && isExecuting ? 'active' : ''} ${index < currentTaskIndex ? 'completed' : ''}`}
                  >
                    <span className="queue-item-number">{index + 1}</span>
                    <span className="queue-item-title">{task.title}</span>
                    {task.execution_order && (
                      <span className="queue-item-order">Order: {task.execution_order}</span>
                    )}
                    {index === currentTaskIndex && isExecuting && (
                      <span className="queue-item-status executing">⏳ Executing...</span>
                    )}
                    {index < currentTaskIndex && (
                      <span className="queue-item-status completed">✅ Done</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="execution-output-section">
            <h3>Execution Output</h3>
            <div className="execution-output-container">
              <pre className="execution-output">
                {output.length > 0 ? output.join('') : 'Waiting to start...'}
              </pre>
            </div>
          </div>

          {isExecuting && (
            <div className="execution-progress">
              <span className="executing-indicator">●</span>
              Executing task {currentTaskIndex + 1} of {queue.length}...
            </div>
          )}
        </div>

        <div className="board-execution-modal-footer">
          {isExecuting && (
            <button onClick={handleCancel} className="btn-danger">
              ⏹️ Cancel Execution
            </button>
          )}
          <button
            onClick={handleClose}
            className="btn-secondary"
            disabled={isExecuting}
          >
            {result ? 'Done' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
