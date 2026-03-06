import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useBoardStore } from '../store/useBoardStore';
import { Column as ColumnType } from '../types';
import TaskCard from './TaskCard';
import CreateTaskForm from './CreateTaskForm';
import { useState } from 'react';
import './Column.css';

interface ColumnProps {
  column: ColumnType;
}

export default function Column({ column }: ColumnProps) {
  const { tasks: allTasks, columns: allColumns, selectedBoard, updateColumn, deleteColumn } = useBoardStore();

  // Filter tasks to only include those from the current board
  const boardTasks = allTasks.filter(task => {
    const taskColumn = allColumns.find(col => col.id === task.column_id);
    return taskColumn?.board_id === selectedBoard?.id;
  });

  const columnTasks = boardTasks
    .filter(task => task.column_id === column.id)
    .sort((a, b) => a.position - b.position);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(column.name);
  const [showMenu, setShowMenu] = useState(false);

  // CRITICAL: The droppable ref must be on the OUTER column container
  // This ensures the entire column area is a valid drop target
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: {
      type: 'column',
      column: column,
      boardId: column.board_id // Add board context to prevent cross-board drops
    }
  });

  const handleSaveName = () => {
    if (editName.trim() && editName !== column.name) {
      updateColumn(column.id, editName.trim());
    }
    setIsEditing(false);
  };

  const handleDelete = () => {
    if (columnTasks.length > 0) {
      if (!confirm(`Delete column "${column.name}"? This will delete ${columnTasks.length} task(s).`)) {
        return;
      }
    } else {
      if (!confirm(`Delete column "${column.name}"?`)) {
        return;
      }
    }
    deleteColumn(column.id);
  };

  return (
    <div ref={setNodeRef} className={`column ${isOver ? 'column-over' : ''}`} data-column-id={column.id}>
      <div className="column-header">
        {isEditing ? (
          <input
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={handleSaveName}
            onKeyPress={(e) => e.key === 'Enter' && handleSaveName()}
            className="column-name-input"
            autoFocus
          />
        ) : (
          <h3 onDoubleClick={() => setIsEditing(true)}>{column.name}</h3>
        )}
        <div className="column-header-right">
          <span className="task-count">{columnTasks.length}</span>
          <button
            className="column-menu-btn"
            onClick={() => setShowMenu(!showMenu)}
            title="Column options"
          >
            ⋮
          </button>
          {showMenu && (
            <div className="column-menu">
              <button onClick={() => { setIsEditing(true); setShowMenu(false); }}>
                ✏️ Rename
              </button>
              <button onClick={() => { handleDelete(); setShowMenu(false); }} className="btn-delete">
                🗑️ Delete
              </button>
            </div>
          )}
        </div>
      </div>

      <SortableContext
        items={columnTasks.map(t => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="column-tasks">
          {columnTasks.map(task => (
            <TaskCard key={task.id} task={task} />
          ))}
        </div>
      </SortableContext>

      <CreateTaskForm columnId={column.id} />
    </div>
  );
}
