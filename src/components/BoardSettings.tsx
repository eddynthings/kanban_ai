import { useState, useEffect } from 'react';
import { Board, User, BoardPermission } from '../types';
import './BoardSettings.css';

interface BoardSettingsProps {
  board: Board;
  currentUser: User;
  onClose: () => void;
  onUpdate: (id: number, updates: Partial<Board>) => void;
  onDelete: (id: number, deleteDirectory: boolean) => void;
}

interface ExtendedBoardSettingsProps extends BoardSettingsProps {
  isOpen?: boolean;
}

export default function BoardSettings({
  board,
  currentUser,
  onClose,
  onUpdate,
  onDelete,
  isOpen = true
}: ExtendedBoardSettingsProps) {

  if (!isOpen) return null;
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description || '');
  const [projectPath, setProjectPath] = useState(board.project_path || '');
  const [visibility, setVisibility] = useState<'private' | 'public'>(board.visibility);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteDirectory, setDeleteDirectory] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [permissions, setPermissions] = useState<(BoardPermission & { user: User })[]>([]);
  const [isLoadingPermissions, setIsLoadingPermissions] = useState(true);

  useEffect(() => {
    const checkOwnership = async () => {
      console.log('=== Board Settings: Checking Ownership ===');
      console.log('Board ID:', board.id);
      console.log('Board name:', board.name);
      console.log('Board created_by:', board.created_by);
      console.log('Current user:', currentUser);
      console.log('Current user ID:', currentUser?.id);

      let ownerStatus = false;

      // Check if current user is the board creator or has owner role
      if (board.created_by === currentUser.id) {
        console.log('✅ User is board creator - will set isOwner to true');
        ownerStatus = true;
      } else {
        console.log('❌ User is NOT board creator');
      }

      // Load board permissions
      if (window.electronAPI.getBoardPermissions) {
        try {
          const perms = await window.electronAPI.getBoardPermissions(board.id);
          console.log('Board permissions loaded:', perms);
          setPermissions(perms);

          // Check if user has owner permission
          const userPerm = perms.find(p => p.user_id === currentUser.id);
          console.log('User permission entry:', userPerm);
          if (userPerm?.role === 'owner') {
            console.log('✅ User has owner permission - will set isOwner to true');
            ownerStatus = true;
          }
        } catch (error) {
          console.error('❌ Failed to load permissions:', error);
        }
      } else {
        console.log('⚠️ getBoardPermissions not available in electronAPI');
      }

      console.log('Final owner status to be set:', ownerStatus);
      setIsOwner(ownerStatus);
      setIsLoadingPermissions(false);
    };

    checkOwnership();
  }, [board, currentUser]);

  const handleSelectDirectory = async () => {
    if (window.electronAPI) {
      const directory = await window.electronAPI.selectDirectory();
      if (directory) {
        setProjectPath(directory);
      }
    }
  };

  const handleSave = () => {
    const updates: Partial<Board> = {
      name,
      description,
      visibility,
    };

    // Only update project_path if it changed
    if (projectPath !== board.project_path) {
      updates.project_path = projectPath;
    }

    onUpdate(board.id, updates);
    onClose();
  };

  const handleDelete = () => {
    if (!isOwner) {
      alert('Only the board owner can delete this board');
      return;
    }
    setShowDeleteConfirm(true);
  };

  const confirmDelete = () => {
    onDelete(board.id, deleteDirectory);
    onClose();
  };

  const handleRemoveUser = async (userId: number) => {
    if (!isOwner) {
      alert('Only the board owner can remove users');
      return;
    }

    if (userId === currentUser.id) {
      alert('You cannot remove yourself from the board');
      return;
    }

    if (confirm('Are you sure you want to remove this user from the board?')) {
      try {
        if (window.electronAPI.removeBoardPermission) {
          await window.electronAPI.removeBoardPermission(board.id, userId);
          setPermissions(permissions.filter(p => p.user_id !== userId));
        }
      } catch (error) {
        console.error('Failed to remove user:', error);
        alert('Failed to remove user from board');
      }
    }
  };

  const hasProjectPath = board.project_path && board.project_path.trim() !== '';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content board-settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Board Settings</h2>
          <button className="close-button" onClick={onClose}>✕</button>
        </div>

        {showDeleteConfirm ? (
          <div className="delete-confirm-section">
            <h3>⚠️ Confirm Board Deletion</h3>
            <p>Are you sure you want to delete <strong>{board.name}</strong>?</p>
            <p>This will permanently delete all columns, tasks, and history associated with this board.</p>

            {hasProjectPath && isOwner && (
              <div className="delete-directory-option">
                <label>
                  <input
                    type="checkbox"
                    checked={deleteDirectory}
                    onChange={(e) => setDeleteDirectory(e.target.checked)}
                  />
                  Also delete the project directory:
                  <div className="path-display">{board.project_path}</div>
                </label>
                <p className="warning-text">⚠️ Warning: This will permanently delete all files in the directory!</p>
              </div>
            )}

            <div className="delete-confirm-actions">
              <button className="btn-danger" onClick={confirmDelete}>
                🗑️ Delete Board{deleteDirectory ? ' and Directory' : ''}
              </button>
              <button className="btn-secondary" onClick={() => setShowDeleteConfirm(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="modal-body">
              <div className="form-group">
                <label>Board Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input-full"
                  placeholder="Board name"
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input-full"
                  placeholder="Board description (optional)"
                  rows={3}
                />
              </div>

              <div className="form-group">
                <label>Project Directory</label>
                <div className="directory-selector">
                  <button
                    onClick={handleSelectDirectory}
                    className="btn-select-directory"
                    type="button"
                  >
                    {projectPath ? '📂 Change Directory' : '📂 Select Directory'}
                  </button>
                  {projectPath && (
                    <div className="selected-path" title={projectPath}>
                      {projectPath}
                    </div>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label>Visibility</label>
                <div className="visibility-options">
                  <label>
                    <input
                      type="radio"
                      name="visibility"
                      value="private"
                      checked={visibility === 'private'}
                      onChange={() => setVisibility('private')}
                    />
                    🔒 Private
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="visibility"
                      value="public"
                      checked={visibility === 'public'}
                      onChange={() => setVisibility('public')}
                    />
                    🌐 Public
                  </label>
                </div>
              </div>

              {/* Board Members Section */}
              <div className="form-group">
                <label>Board Members</label>
                {isLoadingPermissions ? (
                  <div className="loading-text">Loading members...</div>
                ) : permissions.length > 0 ? (
                  <div className="members-list">
                    {permissions.map((perm) => (
                      <div key={perm.user_id} className="member-item">
                        <div className="member-info">
                          <span className="member-icon">
                            {perm.user.type === 'ai' ? '🤖' : '👤'}
                          </span>
                          <div className="member-details">
                            <span className="member-name">{perm.user.name}</span>
                            <span className="member-role">{perm.role}</span>
                          </div>
                        </div>
                        {isOwner && perm.user_id !== currentUser.id && perm.role !== 'owner' && (
                          <button
                            className="btn-remove-member"
                            onClick={() => handleRemoveUser(perm.user_id)}
                            title="Remove user"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">No members found</div>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <div className="footer-left">
                {isOwner ? (
                  <button className="btn-danger-outline" onClick={handleDelete}>
                    🗑️ Delete Board
                  </button>
                ) : (
                  <small style={{ color: '#6b7280', fontSize: '12px' }}>
                    (Only board owner can delete - isOwner: {isOwner.toString()})
                  </small>
                )}
              </div>
              <div className="footer-right">
                <button className="btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button className="btn-primary" onClick={handleSave}>
                  💾 Save Changes
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
