import { useState, useEffect } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import { Board, User } from '../types';
import {
  DndContext,
  DragEndEvent,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import './Sidebar.css';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  currentUser: User | null;
  onOpenSettings: () => void;
}

interface SortableBoardItemProps {
  board: Board;
  isSelected: boolean;
  onSelect: (board: Board) => void;
}

function SortableBoardItem({ board, isSelected, onSelect }: SortableBoardItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: board.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`board-item ${isSelected ? 'board-item-active' : ''}`}
      onClick={() => onSelect(board)}
    >
      <div className="board-item-drag-handle" {...attributes} {...listeners}>
        ⋮⋮
      </div>
      <div className="board-item-icon">📋</div>
      <div className="board-item-info">
        <div className="board-item-name">{board.name}</div>
        {board.description && (
          <div className="board-item-description">{board.description}</div>
        )}
      </div>
      {isSelected && (
        <div className="board-item-active-indicator">✓</div>
      )}
    </div>
  );
}

export default function Sidebar({ isOpen, onToggle, currentUser, onOpenSettings }: SidebarProps) {
  const { boards, selectedBoard, selectBoard, createBoard, loadBoards } = useBoardStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateBoard, setShowCreateBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardDescription, setNewBoardDescription] = useState('');
  const [newBoardVisibility, setNewBoardVisibility] = useState<'private' | 'public'>('private');
  const [boardCreationType, setBoardCreationType] = useState<'new' | 'existing'>('new');
  const [selectedPath, setSelectedPath] = useState<string>('');

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  useEffect(() => {
    loadBoards();
  }, [loadBoards]);

  const filteredBoards = boards
    .filter(board => {
      if (!searchQuery) return true;
      return board.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
             board.description?.toLowerCase().includes(searchQuery.toLowerCase());
    })
    .sort((a, b) => (a.position ?? 999) - (b.position ?? 999));

  const handleSelectDirectory = async () => {
    if (window.electronAPI) {
      const directory = await window.electronAPI.selectDirectory();
      if (directory) {
        setSelectedPath(directory);
      }
    }
  };

  const handleCreateBoard = async () => {
    if (!newBoardName.trim()) {
      alert('Please enter a board name');
      return;
    }

    if (boardCreationType === 'existing' && !selectedPath) {
      alert('Please select an existing directory');
      return;
    }

    try {
      const pathToUse = boardCreationType === 'existing' ? selectedPath : undefined;
      await createBoard(newBoardName, newBoardDescription, newBoardVisibility, pathToUse);
      setNewBoardName('');
      setNewBoardDescription('');
      setNewBoardVisibility('private');
      setBoardCreationType('new');
      setSelectedPath('');
      setShowCreateBoard(false);
      await loadBoards();
    } catch (error) {
      console.error('Failed to create board:', error);
      alert('Failed to create board');
    }
  };

  const handleBoardSelect = (board: Board) => {
    selectBoard(board);
    // Don't close sidebar on mobile/tablet - let user decide
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const oldIndex = filteredBoards.findIndex(b => b.id === active.id);
    const newIndex = filteredBoards.findIndex(b => b.id === over.id);

    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    // Reorder the boards array
    const reorderedBoards = [...filteredBoards];
    const [movedBoard] = reorderedBoards.splice(oldIndex, 1);
    reorderedBoards.splice(newIndex, 0, movedBoard);

    // Save the new order to the backend
    const boardIds = reorderedBoards.map(b => b.id);
    try {
      await window.electronAPI.reorderBoards(boardIds);
      await loadBoards();
    } catch (error) {
      console.error('Failed to reorder boards:', error);
    }
  };

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div className="sidebar-overlay" onClick={onToggle} />
      )}

      {/* Sidebar */}
      <aside className={`sidebar ${isOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
        {/* Sidebar Content */}
        <div className="sidebar-content">
          {/* User Profile Section */}
          <div className="sidebar-profile">
            <div className="profile-avatar">
              {currentUser?.type === 'ai' ? '🤖' : '👤'}
            </div>
            <div className="profile-info">
              <div className="profile-name">{currentUser?.name || 'Guest'}</div>
              <div className="profile-email">{currentUser?.email || 'Not logged in'}</div>
            </div>
            <button
              className="profile-settings-btn"
              onClick={onOpenSettings}
              title="Settings"
            >
              ⚙️
            </button>
          </div>

          {/* Search Bar */}
          <div className="sidebar-search">
            <input
              type="text"
              placeholder="🔍 Search boards..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
          </div>

          {/* Create Board Button */}
          <div className="sidebar-section">
            <button
              className="btn-create-board"
              onClick={() => setShowCreateBoard(!showCreateBoard)}
            >
              {showCreateBoard ? '❌ Cancel' : '➕ Create New Board'}
            </button>

            {showCreateBoard && (
              <div className="create-board-form">
                <input
                  type="text"
                  placeholder="Board name"
                  value={newBoardName}
                  onChange={(e) => setNewBoardName(e.target.value)}
                  className="input-full"
                  autoFocus
                />
                <textarea
                  placeholder="Description (optional)"
                  value={newBoardDescription}
                  onChange={(e) => setNewBoardDescription(e.target.value)}
                  className="input-full"
                  rows={2}
                />

                <div className="board-type-section">
                  <label className="board-type-label">Project Type:</label>
                  <div className="board-type-options">
                    <label className="board-type-option">
                      <input
                        type="radio"
                        name="boardType"
                        value="new"
                        checked={boardCreationType === 'new'}
                        onChange={() => setBoardCreationType('new')}
                      />
                      📁 Create New Directory
                    </label>
                    <label className="board-type-option">
                      <input
                        type="radio"
                        name="boardType"
                        value="existing"
                        checked={boardCreationType === 'existing'}
                        onChange={() => setBoardCreationType('existing')}
                      />
                      📂 Import Existing Directory
                    </label>
                  </div>
                </div>

                {boardCreationType === 'existing' && (
                  <div className="directory-selector">
                    <button
                      onClick={handleSelectDirectory}
                      className="btn-select-directory"
                      type="button"
                    >
                      {selectedPath ? '📂 Change Directory' : '📂 Select Directory'}
                    </button>
                    {selectedPath && (
                      <div className="selected-path" title={selectedPath}>
                        {selectedPath}
                      </div>
                    )}
                  </div>
                )}

                <div className="board-visibility">
                  <label>
                    <input
                      type="radio"
                      name="visibility"
                      value="private"
                      checked={newBoardVisibility === 'private'}
                      onChange={() => setNewBoardVisibility('private')}
                    />
                    🔒 Private
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="visibility"
                      value="public"
                      checked={newBoardVisibility === 'public'}
                      onChange={() => setNewBoardVisibility('public')}
                    />
                    🌐 Public
                  </label>
                </div>
                <button onClick={handleCreateBoard} className="btn-primary-small">
                  ✅ Create Board
                </button>
              </div>
            )}
          </div>

          {/* Boards List */}
          <div className="sidebar-section">
            <h3 className="sidebar-section-title">
              My Boards ({filteredBoards.length})
            </h3>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={filteredBoards.map(b => b.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="boards-list">
                  {filteredBoards.length === 0 ? (
                    <div className="empty-state">
                      {searchQuery ? 'No boards found' : 'No boards yet. Create one!'}
                    </div>
                  ) : (
                    filteredBoards.map(board => (
                      <SortableBoardItem
                        key={board.id}
                        board={board}
                        isSelected={selectedBoard?.id === board.id}
                        onSelect={handleBoardSelect}
                      />
                    ))
                  )}
                </div>
              </SortableContext>
            </DndContext>
          </div>

          {/* Footer Info */}
          <div className="sidebar-footer">
            <div className="sidebar-info">
              <small>PM Desktop Tool v1.0</small>
              <small>Boards: {boards.length} | Tasks: TBD</small>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
