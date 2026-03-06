import { useState, useEffect } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import { User } from '../types';
import Settings from './Settings';
import BoardSettings from './BoardSettings';
import BoardExecutionModal from './BoardExecutionModal';
import CodebaseScanModal from './CodebaseScanModal';
import ChangelogDrawer from './ChangelogDrawer';
import AIPlanningModal from './AIPlanningModal';
import './Header.css';

export default function Header() {
  const { selectedBoard, boards, loadTasks, updateBoard, deleteBoard, loadBoards, toggleSidebar } = useBoardStore();
  const [watchPath, setWatchPath] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showBoardSettings, setShowBoardSettings] = useState(false);
  const [showExecution, setShowExecution] = useState(false);
  const [showScan, setShowScan] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showAIPlanning, setShowAIPlanning] = useState(false);
  const [executionActive, setExecutionActive] = useState(false);

  useEffect(() => {
    window.electronAPI.getWatchPath().then(setWatchPath);

    // Load current user
    if (window.electronAPI) {
      window.electronAPI.getCurrentUser().then(setCurrentUser);
    }
  }, []);

  // Poll for execution status
  useEffect(() => {
    const checkExecutionStatus = async () => {
      try {
        const status = await window.electronAPI.getBoardExecutionStatus();
        setExecutionActive(status.active || false);
      } catch (error) {
        setExecutionActive(false);
      }
    };

    // Check immediately
    checkExecutionStatus();

    // Poll every 2 seconds
    const interval = setInterval(checkExecutionStatus, 2000);

    return () => clearInterval(interval);
  }, []);

  const copyWatchPath = () => {
    navigator.clipboard.writeText(watchPath);
    alert('Watch path copied to clipboard!');
  };

  const handleBoardUpdate = async (id: number, updates: any) => {
    await updateBoard(id, updates);
    await loadBoards();
  };

  const handleBoardDelete = async (id: number, deleteDirectory: boolean) => {
    await deleteBoard(id, deleteDirectory);
    await loadBoards();
  };

  return (
    <>
      <header className="header">
        <div className="header-left">
          <button className="hamburger-menu" onClick={toggleSidebar} title="Toggle sidebar">
            <div className="hamburger-icon">
              <span></span>
              <span></span>
              <span></span>
            </div>
          </button>
          <h1>📋 PM Desktop Tool</h1>
          {selectedBoard && <span className="board-name">{selectedBoard.name}</span>}
        </div>
        <div className="header-right">
          {selectedBoard && (
            <button
              onClick={() => setShowBoardSettings(true)}
              className="btn-board-settings"
              title="Board settings"
            >
              ⚙️ Board Settings
            </button>
          )}
          {selectedBoard && selectedBoard.project_path && (
            <>
              <button
                onClick={() => setShowChangelog(true)}
                className="btn-changelog"
                title="View project changelog and version control"
              >
                📋 Changelog
              </button>
              <button
                onClick={() => setShowScan(true)}
                className="btn-scan-codebase"
                title="Scan codebase and generate task recommendations"
              >
                🔍 Scan Codebase
              </button>
            </>
          )}
          {selectedBoard && executionActive && (
            <button
              onClick={() => setShowExecution(true)}
              className="btn-preview-queue"
              title="View current execution queue"
            >
              ⏳ Preview Queue
            </button>
          )}
          {selectedBoard && (
            <button
              onClick={() => setShowExecution(true)}
              className="btn-execute-board"
              title="Execute all tasks assigned to AI Agent"
            >
              🚀 Execute Board
            </button>
          )}
          {selectedBoard && (
            <button
              onClick={() => setShowAIPlanning(true)}
              className="btn-ai-planning"
              title="Use AI to plan and break down projects into tasks"
            >
              🤖 AI Planner
            </button>
          )}
          <button onClick={() => setShowSettings(true)} className="btn-secondary" title="Settings">
            ⚙️ Settings
          </button>
          <div className="stats">
            <span>{boards.length} Boards</span>
          </div>
        </div>
      </header>
      <Settings isOpen={showSettings} onClose={() => setShowSettings(false)} />
      {selectedBoard && currentUser && (
        <>
          <BoardSettings
            isOpen={showBoardSettings}
            board={selectedBoard}
            currentUser={currentUser}
            onClose={() => setShowBoardSettings(false)}
            onUpdate={handleBoardUpdate}
            onDelete={handleBoardDelete}
          />
          <BoardExecutionModal
            isOpen={showExecution}
            onClose={() => setShowExecution(false)}
            boardId={selectedBoard.id}
            boardName={selectedBoard.name}
          />
          <CodebaseScanModal
            isOpen={showScan}
            onClose={() => setShowScan(false)}
            boardId={selectedBoard.id}
            onTasksCreated={() => {
              loadTasks(selectedBoard.id);
              setShowScan(false);
            }}
          />
          <ChangelogDrawer
            isOpen={showChangelog}
            onClose={() => setShowChangelog(false)}
          />
          <AIPlanningModal
            isOpen={showAIPlanning}
            onClose={() => setShowAIPlanning(false)}
            boardId={selectedBoard.id}
          />
        </>
      )}
    </>
  );
}
