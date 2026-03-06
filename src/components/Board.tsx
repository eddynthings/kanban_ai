import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  useSensor,
  useSensors,
  closestCenter,
  DragOverEvent,
  MouseSensor,
  TouchSensor,
  CollisionDetection,
  rectIntersection,
  MeasuringStrategy,
} from '@dnd-kit/core';
import { snapCenterToCursor } from '@dnd-kit/modifiers';
import { useState } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import Column from './Column';
import TaskCard from './TaskCard';
import { Task } from '../types';
import './Board.css';

export default function Board() {
  const { columns: allColumns, tasks: allTasks, moveTask, selectedBoard, createColumn } = useBoardStore();
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');

  // Filter to only show columns and tasks for the selected board
  const columns = allColumns.filter(col => col.board_id === selectedBoard?.id);
  const tasks = allTasks.filter(task => {
    const taskColumn = allColumns.find(col => col.id === task.column_id);
    return taskColumn?.board_id === selectedBoard?.id;
  });

  // Configure sensors with better activation constraints
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 8, // Increased slightly for better distinction from clicks
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250,
        tolerance: 5,
      },
    })
  );

  // Custom collision detection that uses cursor position for columns
  const collisionDetectionStrategy: CollisionDetection = (args) => {
    const { active, pointerCoordinates } = args;

    // Get active task data
    const activeData = active.data.current;
    const isTask = activeData?.type === 'task';
    const activeBoardId = activeData?.boardId;

    if (!isTask || !pointerCoordinates) {
      return closestCenter(args);
    }

    const { x, y } = pointerCoordinates;
    const columnCollisions: Array<{ id: number | string; data?: any }> = [];

    // Manually get column rects from DOM to avoid dnd-kit measurement issues
    columns.forEach(column => {
      if (column.board_id !== activeBoardId) return;

      // Find the column element in the DOM by data attribute
      const columnElement = document.querySelector(`[data-column-id="${column.id}"]`) as HTMLElement;
      if (!columnElement) return;

      const rect = columnElement.getBoundingClientRect();

      // Check if cursor is within column bounds
      if (
        x >= rect.left &&
        x <= rect.right &&
        y >= rect.top &&
        y <= rect.bottom
      ) {
        columnCollisions.push({ id: column.id });
      }
    });

    // If we found a column, check if we're also over a task in that column
    if (columnCollisions.length > 0) {
      const targetColumnId = columnCollisions[0].id;

      // Check if pointer is over any tasks in this column (for reordering)
      const rectCollisions = rectIntersection(args);
      const taskCollisions = rectCollisions.filter(collision => {
        const task = tasks.find(t => t.id === collision.id);
        if (!task) return false;
        // Only consider tasks in the target column
        return task.column_id === targetColumnId;
      });

      // If over a task in the same column, return the task for reordering
      if (taskCollisions.length > 0) {
        return [taskCollisions[0]];
      }

      // Otherwise return the column
      return [columnCollisions[0]];
    }

    // Fallback to closestCenter for columns
    const centerCollisions = closestCenter(args);
    const validCenterCollisions = centerCollisions.filter(collision => {
      const column = columns.find(c => c.id === collision.id);
      return column?.board_id === activeBoardId;
    });

    return validCenterCollisions.length > 0 ? [validCenterCollisions[0]] : [];
  };

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find(t => t.id === event.active.id);
    setActiveTask(task || null);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;

    if (!over) return;

    const activeId = active.id as number;
    const overId = over.id;

    const activeTask = tasks.find(t => t.id === activeId);
    if (!activeTask) return;

    // Verify the active task belongs to the current board
    const activeTaskColumn = allColumns.find(col => col.id === activeTask.column_id);
    if (activeTaskColumn?.board_id !== selectedBoard?.id) {
      console.warn('Attempted to drag task from different board');
      return;
    }

    // Check if we're over a column
    const overColumn = columns.find(c => c.id === overId);
    if (overColumn) {
      // Verify the target column belongs to the current board
      if (overColumn.board_id !== selectedBoard?.id) {
        console.warn('Attempted to drop task on column from different board');
        return;
      }

      if (activeTask.column_id !== overColumn.id) {
        // Moving to a different column - move to end of that column
        const tasksInTargetColumn = tasks.filter(t => t.column_id === overColumn.id);
        moveTask(activeId, overColumn.id, tasksInTargetColumn.length);
      }
      return;
    }

    // Check if we're over another task
    const overTask = tasks.find(t => t.id === overId);
    if (overTask) {
      // Verify the target task belongs to the current board
      const overTaskColumn = allColumns.find(col => col.id === overTask.column_id);
      if (overTaskColumn?.board_id !== selectedBoard?.id) {
        console.warn('Attempted to drop task on task from different board');
        return;
      }

      if (activeTask.column_id !== overTask.column_id) {
        // Moving to a different column via task
        moveTask(activeId, overTask.column_id, overTask.position);
      } else if (activeTask.id !== overTask.id) {
        // Reordering within same column
        moveTask(activeId, overTask.column_id, overTask.position);
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null);

    // Final position adjustment if needed
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as number;
    const overId = over.id;

    const activeTask = tasks.find(t => t.id === activeId);
    if (!activeTask) return;

    // Verify the active task belongs to the current board
    const activeTaskColumn = allColumns.find(col => col.id === activeTask.column_id);
    if (activeTaskColumn?.board_id !== selectedBoard?.id) {
      console.warn('Attempted to drag task from different board');
      return;
    }

    const overTask = tasks.find(t => t.id === overId);
    if (overTask) {
      // Verify the target task belongs to the current board
      const overTaskColumn = allColumns.find(col => col.id === overTask.column_id);
      if (overTaskColumn?.board_id !== selectedBoard?.id) {
        console.warn('Attempted to drop task on task from different board');
        return;
      }

      if (activeTask.column_id === overTask.column_id && activeTask.id !== overTask.id) {
        moveTask(activeId, overTask.column_id, overTask.position);
      }
    }
  };

  const handleAddColumn = async () => {
    if (!selectedBoard) return;
    if (!newColumnName.trim()) {
      alert('Please enter a column name');
      return;
    }

    await createColumn(selectedBoard.id, newColumnName);
    setNewColumnName('');
    setShowAddColumn(false);
  };

  const canAddColumn = columns.length < 10;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetectionStrategy}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      measuring={{
        droppable: {
          strategy: MeasuringStrategy.Always,
        },
      }}
    >
      <div className="board">
        {columns.map(column => (
          <Column key={column.id} column={column} />
        ))}

        {/* Add Column Button/Form */}
        {canAddColumn && (
          <div className="add-column-container">
            {showAddColumn ? (
              <div className="add-column-form">
                <input
                  type="text"
                  value={newColumnName}
                  onChange={(e) => setNewColumnName(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleAddColumn()}
                  placeholder="Column name..."
                  className="add-column-input"
                  autoFocus
                />
                <div className="add-column-actions">
                  <button onClick={handleAddColumn} className="btn-add-column-confirm">
                    ✓ Add
                  </button>
                  <button onClick={() => {setShowAddColumn(false); setNewColumnName('');}} className="btn-add-column-cancel">
                    ✕
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setShowAddColumn(true)} className="btn-add-column">
                ➕ Add Column
              </button>
            )}
          </div>
        )}
      </div>
      
      <DragOverlay
        dropAnimation={{
          duration: 200,
          easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)',
        }}
        modifiers={[snapCenterToCursor]}
      >
        {activeTask ? (
          <div style={{ cursor: 'grabbing', width: '300px' }}>
            <TaskCard task={activeTask} isDragging />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
