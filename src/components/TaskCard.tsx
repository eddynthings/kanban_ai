import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useBoardStore } from '../store/useBoardStore';
import { Task } from '../types';
import { useState } from 'react';
import './TaskCard.css';

interface TaskCardProps {
  task: Task;
  isDragging?: boolean;
}

export default function TaskCard({ task, isDragging }: TaskCardProps) {
  const { selectTask, users, loadUsers, updateTask, columns } = useBoardStore();
  const [showAssignMenu, setShowAssignMenu] = useState(false);

  // Get the board_id for this task
  const taskColumn = columns.find(col => col.id === task.column_id);
  const boardId = taskColumn?.board_id;

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: 'task',
      task: task,
      boardId: boardId // Add board context to prevent cross-board dragging
    }
  });

  // Important for Electron: ensure consistent sizing during drag
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging || isSortableDragging ? 0.3 : 1,
    cursor: isSortableDragging ? 'grabbing' : 'grab',
    width: isDragging ? '300px' : 'auto', // Fixed width for drag overlay
  };

  const priorityColors = {
    low: '#4CAF50',
    medium: '#FF9800',
    high: '#FF5722',
    urgent: '#F44336',
  };

  const handleClick = (e: React.MouseEvent) => {
    // Don't open detail if clicking on drag handle
    if ((e.target as HTMLElement).closest('.drag-handle')) {
      return;
    }
    selectTask(task);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      className="task-card"
      onClick={handleClick}
    >
      <div className="task-header">
        <div className="drag-handle" {...listeners} title="Drag to move">
          ⋮⋮
        </div>
        <span
          className="task-priority"
          style={{ backgroundColor: priorityColors[task.priority] }}
        >
          {task.priority}
        </span>
      </div>
      <h4 className="task-title">{task.title}</h4>
      {task.description && (
        <p className="task-description">{task.description.substring(0, 100)}...</p>
      )}
      {task.tags && task.tags.length > 0 && (
        <div className="task-tags">
          {task.tags.map((tag, i) => (
            <span key={i} className="task-tag">{tag}</span>
          ))}
        </div>
      )}
      <div className="task-footer">
        <span className="task-date">
          {new Date(task.created_at).toLocaleDateString()}
        </span>
      </div>
    </div>
  );
}
