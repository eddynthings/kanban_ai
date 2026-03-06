import { useState } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import './CreateTaskForm.css';

interface CreateTaskFormProps {
  columnId: number;
}

export default function CreateTaskForm({ columnId }: CreateTaskFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState('');
  const { createTask } = useBoardStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    await createTask({
      columnId: columnId,  // Changed from column_id to columnId
      title: title.trim(),
      priority: 'medium',
      tags: [],
    });

    setTitle('');
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <button onClick={() => setIsOpen(true)} className="btn-add-task">
        + Add Task
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="create-task-form">
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Enter task title..."
        autoFocus
        className="task-input"
      />
      <div className="form-actions">
        <button type="submit" className="btn-primary">Add</button>
        <button type="button" onClick={() => setIsOpen(false)} className="btn-secondary">
          Cancel
        </button>
      </div>
    </form>
  );
}
