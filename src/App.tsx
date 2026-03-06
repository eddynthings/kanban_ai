import { useEffect, useState } from 'react';
import { useBoardStore } from './store/useBoardStore';
import Board from './components/Board';
import GanttChart from './components/GanttChart';
import TaskDetail from './components/TaskDetail';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import Settings from './components/Settings';
import { User } from './types';
import './App.css';

function App() {
  const { loadBoards, selectedTask, selectTask, tasks, loadTasks, selectedBoard, isSidebarOpen, toggleSidebar } = useBoardStore();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [viewMode, setViewMode] = useState<'kanban' | 'gantt'>('kanban');

  useEffect(() => {
    loadBoards();

    // Load current user
    if (window.electronAPI) {
      window.electronAPI.getCurrentUser().then(setCurrentUser);
    }

    // Handle URL hash routing
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [loadBoards]);

  // Load tasks when board changes
  useEffect(() => {
    if (selectedBoard) {
      loadTasks(selectedBoard.id);
    }
  }, [selectedBoard, loadTasks]);

  const handleHashChange = () => {
    const hash = window.location.hash;

    if (hash.startsWith('#task-')) {
      const taskId = parseInt(hash.replace('#task-', ''));

      if (!isNaN(taskId)) {
        // Wait for tasks to load, then select the task
        setTimeout(() => {
          const task = tasks.find(t => t.id === taskId);
          if (task) {
            selectTask(task);
          } else {
            console.warn('Task not found:', taskId);
            // Clear invalid hash
            window.location.hash = '';
          }
        }, 500);
      }
    } else if (!hash && selectedTask) {
      // If hash is cleared, close task detail
      selectTask(null);
    }
  };

  return (
    <div className="app">
      <Sidebar
        isOpen={isSidebarOpen}
        onToggle={toggleSidebar}
        currentUser={currentUser}
        onOpenSettings={() => setShowSettings(true)}
      />
      <div className={`app-main ${isSidebarOpen ? 'sidebar-open' : ''}`}>
        <Header />
        {selectedBoard && (
          <div className="view-toggle-container">
            <div className="view-toggle">
              <button
                className={viewMode === 'kanban' ? 'active' : ''}
                onClick={() => setViewMode('kanban')}
              >
                📋 Kanban
              </button>
              <button
                className={viewMode === 'gantt' ? 'active' : ''}
                onClick={() => setViewMode('gantt')}
              >
                📊 Gantt
              </button>
            </div>
          </div>
        )}
        <div className="main-content">
          {viewMode === 'kanban' ? <Board /> : <GanttChart />}
        </div>
      </div>
      {selectedTask && <TaskDetail />}
      <Settings isOpen={showSettings} onClose={() => setShowSettings(false)} />
    </div>
  );
}

export default App;
