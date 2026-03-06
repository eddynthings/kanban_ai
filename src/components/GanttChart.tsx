import { useState, useEffect, useRef } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import { Task, User } from '../types';
import './GanttChart.css';

interface QuickTaskModal {
  show: boolean;
  date: Date | null;
  rowIndex?: number;
}

export default function GanttChart() {
  const { tasks: allTasks, columns: allColumns, selectedBoard, users, createTask, updateTask, selectTask } = useBoardStore();
  const [viewMode, setViewMode] = useState<'week' | 'month' | 'quarter'>('month');
  const [draggedTask, setDraggedTask] = useState<{ task: Task; startX: number; initialLeft: number; currentLeft: number } | null>(null);
  const [resizingTask, setResizingTask] = useState<{ task: Task; startX: number; initialWidth: number; edge: 'left' | 'right'; currentWidth: number } | null>(null);
  const [mouseDownTask, setMouseDownTask] = useState<{ task: Task; startX: number; startY: number; time: number } | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const DRAG_THRESHOLD = 5; // pixels to move before starting drag
  const CLICK_TIME_THRESHOLD = 200; // ms to distinguish click from drag

  // Filter tasks for selected board
  const tasks = allTasks.filter(task => {
    const taskColumn = allColumns.find(col => col.id === task.column_id);
    return taskColumn?.board_id === selectedBoard?.id;
  });

  // Filter tasks that have dates
  const tasksWithDates = tasks.filter(t => t.start_date || t.due_date);

  // Helper: Get start of week (Sunday)
  const getStartOfWeek = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = day; // Sunday = 0, so diff is how many days since Sunday
    d.setDate(d.getDate() - diff);
    d.setHours(0, 0, 0, 0);
    return d;
  };

  // Helper: Get end of week (Saturday)
  const getEndOfWeek = (date: Date) => {
    const d = getStartOfWeek(date);
    d.setDate(d.getDate() + 6);
    d.setHours(23, 59, 59, 999);
    return d;
  };

  // Helper: Get start of month
  const getStartOfMonth = (date: Date) => {
    const d = new Date(date);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  };

  // Helper: Get end of month
  const getEndOfMonth = (date: Date) => {
    const d = new Date(date);
    d.setMonth(d.getMonth() + 1);
    d.setDate(0); // Last day of previous month
    d.setHours(23, 59, 59, 999);
    return d;
  };

  // Helper: Get start of quarter
  const getStartOfQuarter = (date: Date) => {
    const d = new Date(date);
    const quarter = Math.floor(d.getMonth() / 3);
    d.setMonth(quarter * 3);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  };

  // Helper: Get end of quarter
  const getEndOfQuarter = (date: Date) => {
    const d = getStartOfQuarter(date);
    d.setMonth(d.getMonth() + 3);
    d.setDate(0); // Last day of previous month
    d.setHours(23, 59, 59, 999);
    return d;
  };

  // Calculate date range based on view mode
  const getDateRange = () => {
    const today = new Date();

    if (tasksWithDates.length === 0) {
      // No tasks with dates - show current period
      if (viewMode === 'week') {
        return { start: getStartOfWeek(today), end: getEndOfWeek(today) };
      } else if (viewMode === 'month') {
        return { start: getStartOfMonth(today), end: getEndOfMonth(today) };
      } else {
        return { start: getStartOfQuarter(today), end: getEndOfQuarter(today) };
      }
    }

    // Get all task dates
    const dates = tasksWithDates.flatMap(t => [
      t.start_date ? new Date(t.start_date) : null,
      t.due_date ? new Date(t.due_date) : null
    ]).filter(Boolean) as Date[];

    const minDate = new Date(Math.min(...dates.map(d => d.getTime())));
    const maxDate = new Date(Math.max(...dates.map(d => d.getTime())));

    // Expand to proper calendar boundaries based on view mode
    if (viewMode === 'week') {
      // Show from start of earliest week to end of latest week
      return {
        start: getStartOfWeek(minDate),
        end: getEndOfWeek(maxDate)
      };
    } else if (viewMode === 'month') {
      // Show from start of earliest month to end of latest month
      return {
        start: getStartOfMonth(minDate),
        end: getEndOfMonth(maxDate)
      };
    } else {
      // Show from start of earliest quarter to end of latest quarter
      return {
        start: getStartOfQuarter(minDate),
        end: getEndOfQuarter(maxDate)
      };
    }
  };

  const { start: rangeStart, end: rangeEnd } = getDateRange();

  // Generate time columns based on view mode
  const generateTimeColumns = () => {
    const columns: Date[] = [];
    const current = new Date(rangeStart);

    if (viewMode === 'week') {
      // Week view: Show each day (Sunday to Saturday)
      while (current <= rangeEnd) {
        columns.push(new Date(current));
        current.setDate(current.getDate() + 1);
      }
    } else if (viewMode === 'month') {
      // Month view: Show each week
      while (current <= rangeEnd) {
        columns.push(new Date(current));
        current.setDate(current.getDate() + 7);
      }
    } else {
      // Quarter view: Show each month
      while (current <= rangeEnd) {
        columns.push(new Date(current));
        current.setMonth(current.getMonth() + 1);
      }
    }

    return columns;
  };

  const timeColumns = generateTimeColumns();

  // Calculate task bar position and width
  const getTaskBarStyle = (task: Task) => {
    if (!task.start_date && !task.due_date) return null;

    const start = task.start_date ? new Date(task.start_date) : new Date(rangeStart);
    const end = task.due_date ? new Date(task.due_date) : new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);

    const totalDuration = rangeEnd.getTime() - rangeStart.getTime();
    const taskStart = start.getTime() - rangeStart.getTime();
    const taskDuration = end.getTime() - start.getTime();

    const left = (taskStart / totalDuration) * 100;
    const width = (taskDuration / totalDuration) * 100;

    return {
      left: `${Math.max(0, left)}%`,
      width: `${Math.min(100 - left, width)}%`
    };
  };

  // Get user name
  const getUserName = (userId?: number) => {
    if (!userId) return 'Unassigned';
    const user = users.find(u => u.id === userId);
    return user ? user.name : 'Unknown';
  };

  // Get priority color
  const getPriorityColor = (priority: string) => {
    const colors = {
      urgent: '#f44336',
      high: '#ff9800',
      medium: '#2196f3',
      low: '#4caf50'
    };
    return colors[priority as keyof typeof colors] || colors.medium;
  };

  // Format date for display
  const formatDate = (date: Date) => {
    if (viewMode === 'week') {
      // Week view: Show day name and date (e.g., "Sun 5")
      const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
      const dayNum = date.getDate();
      return `${dayName} ${dayNum}`;
    } else if (viewMode === 'month') {
      // Month view: Show week range (e.g., "Nov 5-11")
      const weekEnd = new Date(date);
      weekEnd.setDate(weekEnd.getDate() + 6);
      const monthStart = date.toLocaleDateString('en-US', { month: 'short' });
      const monthEnd = weekEnd.toLocaleDateString('en-US', { month: 'short' });

      if (monthStart === monthEnd) {
        return `${monthStart} ${date.getDate()}-${weekEnd.getDate()}`;
      } else {
        return `${monthStart} ${date.getDate()}-${monthEnd} ${weekEnd.getDate()}`;
      }
    } else {
      // Quarter view: Show month and year (e.g., "Nov 2024")
      return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }
  };

  // Convert pixel position to date
  const pixelToDate = (pixelX: number, containerWidth: number) => {
    const totalDuration = rangeEnd.getTime() - rangeStart.getTime();
    const ratio = pixelX / containerWidth;
    const timestamp = rangeStart.getTime() + (totalDuration * ratio);
    const date = new Date(timestamp);

    // Snap to nearest day to prevent jumping
    date.setHours(12, 0, 0, 0); // Set to noon to avoid timezone issues
    return date;
  };

  // Handle task bar mouse down (might be click or drag)
  const handleTaskMouseDown = (e: React.MouseEvent, task: Task) => {
    e.stopPropagation();

    setMouseDownTask({
      task,
      startX: e.clientX,
      startY: e.clientY,
      time: Date.now()
    });
  };

  // Handle task bar resize start
  const handleResizeStart = (e: React.MouseEvent, task: Task, edge: 'left' | 'right') => {
    e.stopPropagation();
    const target = e.currentTarget.parentElement as HTMLElement;
    const rect = target.getBoundingClientRect();

    setResizingTask({
      task,
      startX: e.clientX,
      initialWidth: rect.width,
      edge
    });
  };

  // Handle mouse move for drag/resize
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // Check if we should start dragging from mouseDown
      if (mouseDownTask && !draggedTask && !resizingTask) {
        const deltaX = Math.abs(e.clientX - mouseDownTask.startX);
        const deltaY = Math.abs(e.clientY - mouseDownTask.startY);
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

        // Start drag if moved beyond threshold
        if (distance > DRAG_THRESHOLD) {
          const taskElement = document.querySelector(`[data-task-id="${mouseDownTask.task.id}"]`) as HTMLElement;
          if (taskElement) {
            const rect = taskElement.getBoundingClientRect();
            const parentRect = taskElement.parentElement!.getBoundingClientRect();

            setDraggedTask({
              task: mouseDownTask.task,
              startX: mouseDownTask.startX,
              initialLeft: rect.left - parentRect.left,
              currentLeft: rect.left - parentRect.left
            });
          }
          setMouseDownTask(null);
        }
      }

      if (draggedTask) {
        const deltaX = e.clientX - draggedTask.startX;
        const newLeft = draggedTask.initialLeft + deltaX;

        // Update visual position in real-time
        setDraggedTask({
          ...draggedTask,
          currentLeft: newLeft
        });
      } else if (resizingTask) {
        const deltaX = e.clientX - resizingTask.startX;
        const newWidth = Math.max(50, resizingTask.initialWidth + (resizingTask.edge === 'right' ? deltaX : -deltaX));

        // Update visual size in real-time
        setResizingTask({
          ...resizingTask,
          currentWidth: newWidth
        });
      }
    };

    const handleMouseUp = async (e: MouseEvent) => {
      // Handle click (no drag occurred)
      if (mouseDownTask && !draggedTask && !resizingTask) {
        const timeSinceDown = Date.now() - mouseDownTask.time;
        const deltaX = Math.abs(e.clientX - mouseDownTask.startX);
        const deltaY = Math.abs(e.clientY - mouseDownTask.startY);
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

        // If it was a quick click with minimal movement, open task detail
        if (timeSinceDown < CLICK_TIME_THRESHOLD && distance < DRAG_THRESHOLD) {
          selectTask(mouseDownTask.task);
        }

        setMouseDownTask(null);
      }

      if (draggedTask) {
        const timelineArea = chartRef.current?.querySelector('.gantt-timeline-area') as HTMLElement;
        if (timelineArea) {
          const rect = timelineArea.getBoundingClientRect();
          const newDate = pixelToDate(draggedTask.currentLeft, rect.width);

          // Calculate duration
          const start = draggedTask.task.start_date ? new Date(draggedTask.task.start_date) : new Date();
          const end = draggedTask.task.due_date ? new Date(draggedTask.task.due_date) : new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
          const duration = end.getTime() - start.getTime();

          // Update task
          const newStart = newDate;
          const newEnd = new Date(newStart.getTime() + duration);

          await updateTask(draggedTask.task.id, {
            start_date: newStart.toISOString().split('T')[0],
            due_date: newEnd.toISOString().split('T')[0]
          });
        }
        setDraggedTask(null);
      } else if (resizingTask) {
        const deltaX = window.event ? (window.event as MouseEvent).clientX - resizingTask.startX : 0;
        const timelineArea = chartRef.current?.querySelector('.gantt-timeline-area') as HTMLElement;
        if (timelineArea) {
          const rect = timelineArea.getBoundingClientRect();
          const pixelsPerDay = rect.width / ((rangeEnd.getTime() - rangeStart.getTime()) / (24 * 60 * 60 * 1000));
          const daysDelta = Math.round(deltaX / pixelsPerDay);

          const start = resizingTask.task.start_date ? new Date(resizingTask.task.start_date) : new Date();
          const end = resizingTask.task.due_date ? new Date(resizingTask.task.due_date) : new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);

          if (resizingTask.edge === 'left') {
            const newStart = new Date(start);
            newStart.setDate(newStart.getDate() + daysDelta);
            if (newStart < end) {
              await updateTask(resizingTask.task.id, {
                start_date: newStart.toISOString().split('T')[0]
              });
            }
          } else {
            const newEnd = new Date(end);
            newEnd.setDate(newEnd.getDate() + daysDelta);
            if (newEnd > start) {
              await updateTask(resizingTask.task.id, {
                due_date: newEnd.toISOString().split('T')[0]
              });
            }
          }
        }
        setResizingTask(null);
      }
    };

    if (draggedTask || resizingTask || mouseDownTask) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [draggedTask, resizingTask, mouseDownTask, rangeStart, rangeEnd, updateTask, selectTask]);

  if (!selectedBoard) {
    return (
      <div className="gantt-chart-empty">
        <p>Please select a board to view Gantt chart</p>
      </div>
    );
  }

  if (tasksWithDates.length === 0) {
    return (
      <div className="gantt-chart-empty">
        <h3>No Scheduled Tasks</h3>
        <p>Add start dates and due dates to tasks to see them in the Gantt chart.</p>
        <p>Click on a task card and set the "Start Date" and "Due Date" fields.</p>
      </div>
    );
  }

  return (
    <div className="gantt-chart-container">
      <div className="gantt-header">
        <h2>📊 Gantt Chart: {selectedBoard.name}</h2>
        <div className="gantt-controls">
          <div className="view-mode-selector">
            <button
              className={viewMode === 'week' ? 'active' : ''}
              onClick={() => setViewMode('week')}
            >
              Week
            </button>
            <button
              className={viewMode === 'month' ? 'active' : ''}
              onClick={() => setViewMode('month')}
            >
              Month
            </button>
            <button
              className={viewMode === 'quarter' ? 'active' : ''}
              onClick={() => setViewMode('quarter')}
            >
              Quarter
            </button>
          </div>
        </div>
      </div>

      <div className="gantt-chart" ref={chartRef}>
        {/* Timeline header */}
        <div className="gantt-timeline-header">
          <div className="gantt-task-column-header">Tasks ({tasksWithDates.length})</div>
          <div className="gantt-timeline-columns">
            {timeColumns.map((date, index) => (
              <div key={index} className="gantt-timeline-column">
                {formatDate(date)}
              </div>
            ))}
          </div>
        </div>

        {/* Task rows */}
        <div className="gantt-task-rows">
          {tasksWithDates.map(task => {
            let barStyle = getTaskBarStyle(task);
            if (!barStyle) return null;

            // Override position if this task is being dragged
            if (draggedTask?.task.id === task.id) {
              barStyle = { ...barStyle, left: `${(draggedTask.currentLeft / chartRef.current!.querySelector('.gantt-timeline-area')!.getBoundingClientRect().width) * 100}%` };
            }

            // Override width if this task is being resized
            if (resizingTask?.task.id === task.id) {
              const timelineWidth = chartRef.current?.querySelector('.gantt-timeline-area')?.getBoundingClientRect().width || 1;
              barStyle = { ...barStyle, width: `${(resizingTask.currentWidth / timelineWidth) * 100}%` };
            }

            return (
              <div key={task.id} className="gantt-task-row">
                <div className="gantt-task-info">
                  <div className="gantt-task-title">{task.title}</div>
                  <div className="gantt-task-meta">
                    <span className="gantt-task-assignee">
                      {task.assigned_to && users.find(u => u.id === task.assigned_to)?.type === 'ai' ? '🤖 ' : '👤 '}
                      {getUserName(task.assigned_to)}
                    </span>
                    {task.estimated_hours && (
                      <span className="gantt-task-hours">⏱️ {task.estimated_hours}h</span>
                    )}
                  </div>
                </div>
                <div className="gantt-timeline-area">
                  <div
                    className="gantt-task-bar"
                    data-task-id={task.id}
                    style={{
                      ...barStyle,
                      backgroundColor: getPriorityColor(task.priority),
                      opacity: task.status === 'completed' ? 0.5 : 1,
                      cursor: draggedTask?.task.id === task.id ? 'grabbing' : 'grab',
                      transition: draggedTask?.task.id === task.id || resizingTask?.task.id === task.id ? 'none' : 'all 0.2s'
                    }}
                    onMouseDown={(e) => handleTaskMouseDown(e, task)}
                    title={`${task.title}\n${task.start_date || 'No start'} → ${task.due_date || 'No end'}\n${getUserName(task.assigned_to)}\nClick to open • Drag to reschedule • Resize edges to adjust duration`}
                  >
                    <div
                      className="gantt-resize-handle gantt-resize-left"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        handleResizeStart(e, task, 'left');
                      }}
                    />
                    <span className="gantt-task-bar-label">{task.title}</span>
                    {task.status === 'completed' && <span className="gantt-task-completed">✓</span>}
                    <div
                      className="gantt-resize-handle gantt-resize-right"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        handleResizeStart(e, task, 'right');
                      }}
                    />
                  </div>
                  {/* Dependencies */}
                  {task.depends_on && task.depends_on.length > 0 && (
                    <div className="gantt-dependencies">
                      {task.depends_on.map(depId => {
                        const depTask = tasks.find(t => t.id === depId);
                        if (!depTask || !depTask.due_date) return null;
                        return (
                          <div key={depId} className="gantt-dependency-line" />
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Today marker */}
        <div
          className="gantt-today-marker"
          style={{
            left: `${((new Date().getTime() - rangeStart.getTime()) / (rangeEnd.getTime() - rangeStart.getTime())) * 100}%`
          }}
        >
          <div className="gantt-today-label">Today</div>
        </div>
      </div>

      {/* Legend */}
      <div className="gantt-legend">
        <div className="gantt-legend-item">
          <div className="gantt-legend-color" style={{ backgroundColor: '#f44336' }}></div>
          <span>Urgent</span>
        </div>
        <div className="gantt-legend-item">
          <div className="gantt-legend-color" style={{ backgroundColor: '#ff9800' }}></div>
          <span>High</span>
        </div>
        <div className="gantt-legend-item">
          <div className="gantt-legend-color" style={{ backgroundColor: '#2196f3' }}></div>
          <span>Medium</span>
        </div>
        <div className="gantt-legend-item">
          <div className="gantt-legend-color" style={{ backgroundColor: '#4caf50' }}></div>
          <span>Low</span>
        </div>
        <div className="gantt-legend-item">
          <span>🤖 = AI Agent</span>
        </div>
        <div className="gantt-legend-item">
          <span>👤 = Human</span>
        </div>
        <div className="gantt-legend-item">
          <span>💡 Click task to open • Drag to reschedule • Resize edges to adjust duration</span>
        </div>
      </div>
    </div>
  );
}

