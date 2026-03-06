import { useState, useEffect } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import { AppSettings } from '../types';
import './Settings.css';

interface SettingsProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function Settings({ isOpen, onClose }: SettingsProps) {
  const { users, loadUsers, boards, loadBoards } = useBoardStore();
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserType, setNewUserType] = useState<'human' | 'ai'>('human');
  const [apiKey, setApiKey] = useState('');
  const [settings, setSettings] = useState<AppSettings>({});
  const [activeTab, setActiveTab] = useState<'users' | 'projects' | 'about'>('users');

  // Load settings on mount
  useEffect(() => {
    if (isOpen) {
      loadSettings();
      loadUsers();
      loadBoards();
    }
  }, [isOpen, loadUsers, loadBoards]);

  const loadSettings = async () => {
    try {
      const appSettings = await window.electronAPI.getSettings();
      setSettings(appSettings);
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  };

  const handleSelectRootDirectory = async () => {
    try {
      const selectedPath = await window.electronAPI.selectDirectory();
      if (selectedPath) {
        const updatedSettings = await window.electronAPI.updateSettings({
          projects_root_path: selectedPath
        });
        setSettings(updatedSettings);
      }
    } catch (error) {
      console.error('Failed to select directory:', error);
      alert('Error selecting directory');
    }
  };

  const handleToggleAutoCreate = async () => {
    try {
      const updatedSettings = await window.electronAPI.updateSettings({
        auto_create_project_dirs: !settings.auto_create_project_dirs
      });
      setSettings(updatedSettings);
    } catch (error) {
      console.error('Failed to update settings:', error);
      alert('Error updating settings');
    }
  };

  const handleSelectBoardPath = async (boardId: number) => {
    try {
      const selectedPath = await window.electronAPI.selectDirectory();
      if (selectedPath) {
        await window.electronAPI.updateBoardPath(boardId, selectedPath);
        // Reload boards to show updated path
        await loadBoards();
        alert('✅ Board path updated successfully!');
      }
    } catch (error: any) {
      console.error('Failed to update board path:', error);
      alert('Error updating board path: ' + error.message);
    }
  };

  if (!isOpen) return null;

  const handleAddUser = async () => {
    if (!newUserName || !newUserEmail) {
      alert('Please enter name and email');
      return;
    }

    if (newUserType === 'ai' && !apiKey) {
      alert('Please enter Anthropic API key for AI user');
      return;
    }

    try {
      await window.electronAPI.createUser({
        name: newUserName,
        email: newUserEmail,
        type: newUserType,
        api_key: newUserType === 'ai' ? apiKey : undefined
      });

      // Reload users
      await loadUsers();

      // Reset form
      setNewUserName('');
      setNewUserEmail('');
      setNewUserType('human');
      setApiKey('');
      setShowAddUser(false);

      alert('✅ User added successfully!');
    } catch (error: any) {
      console.error('Failed to add user:', error);
      alert('Error adding user: ' + error.message);
    }
  };

  return (
    <div className="settings-modal-overlay" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h2>⚙️ Settings</h2>
          <button onClick={onClose} className="btn-close">✕</button>
        </div>

        <div className="settings-tabs">
          <button
            className={`settings-tab ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            👥 Users & AI
          </button>
          <button
            className={`settings-tab ${activeTab === 'projects' ? 'active' : ''}`}
            onClick={() => setActiveTab('projects')}
          >
            📁 Projects
          </button>
          <button
            className={`settings-tab ${activeTab === 'about' ? 'active' : ''}`}
            onClick={() => setActiveTab('about')}
          >
            ℹ️ About
          </button>
        </div>

        <div className="settings-body">
          {activeTab === 'users' && (
          <section className="settings-section">
            <h3>Users & AI Assistants</h3>
            <p className="settings-description">
              Manage team members and AI assistants. AI users can be assigned tasks and will use Claude API.
            </p>

            <div className="users-list">
              {users.map(user => (
                <div key={user.id} className="user-item">
                  <div className="user-icon">
                    {user.type === 'ai' ? '🤖' : '👤'}
                  </div>
                  <div className="user-info">
                    <div className="user-name">{user.name}</div>
                    <div className="user-email">{user.email}</div>
                    <div className="user-type-badge">
                      {user.type === 'ai' ? 'AI Assistant' : 'Human'}
                    </div>
                  </div>
                  {user.type === 'ai' && user.api_key && (
                    <div className="api-key-status">🔑 API Key Configured</div>
                  )}
                </div>
              ))}
            </div>

            <button
              onClick={() => setShowAddUser(!showAddUser)}
              className="btn-secondary"
              style={{ marginTop: '16px' }}
            >
              {showAddUser ? '❌ Cancel' : '➕ Add User/AI'}
            </button>

            {showAddUser && (
              <div className="add-user-form">
                <div className="form-group">
                  <label>User Type</label>
                  <select
                    value={newUserType}
                    onChange={(e) => setNewUserType(e.target.value as 'human' | 'ai')}
                    className="input-full"
                  >
                    <option value="human">👤 Human</option>
                    <option value="ai">🤖 AI Assistant (Claude)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Name</label>
                  <input
                    type="text"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder={newUserType === 'ai' ? 'Claude AI' : 'John Doe'}
                    className="input-full"
                  />
                </div>

                <div className="form-group">
                  <label>Email</label>
                  <input
                    type="email"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder={newUserType === 'ai' ? 'claude@ai.local' : 'john@example.com'}
                    className="input-full"
                  />
                </div>

                {newUserType === 'ai' && (
                  <div className="form-group">
                    <label>Anthropic API Key</label>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="sk-ant-..."
                      className="input-full"
                    />
                    <p className="input-help">
                      Get your API key from{' '}
                      <a href="https://console.anthropic.com/" target="_blank" rel="noopener noreferrer">
                        console.anthropic.com
                      </a>
                    </p>
                  </div>
                )}

                <button onClick={handleAddUser} className="btn-primary">
                  ✅ Add {newUserType === 'ai' ? 'AI Assistant' : 'User'}
                </button>
              </div>
            )}
          </section>
          )}

          {activeTab === 'projects' && (
          <section className="settings-section">
            <h3>Project Configuration</h3>
            <p className="settings-description">
              Configure project directories and file system integration.
            </p>

            <div className="form-group">
              <label>Projects Root Directory</label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={settings.projects_root_path || 'No directory selected'}
                  readOnly
                  className="input-full"
                  style={{ flex: 1 }}
                />
                <button onClick={handleSelectRootDirectory} className="btn-secondary">
                  📁 Select Directory
                </button>
              </div>
              <p className="input-help">
                Root directory where all project boards will store their files.
              </p>
            </div>

            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={settings.auto_create_project_dirs || false}
                  onChange={handleToggleAutoCreate}
                />
                Auto-create project directories when creating new boards
              </label>
            </div>

            <div className="form-group">
              <h4>Board Project Paths</h4>
              <div className="board-paths-list">
                {boards.map(board => (
                  <div key={board.id} className="board-path-item">
                    <div className="board-path-info">
                      <div className="board-path-name">{board.name}</div>
                      <div className="board-path-value">
                        {board.project_path || 'No path assigned'}
                      </div>
                    </div>
                    <button
                      onClick={() => handleSelectBoardPath(board.id)}
                      className="btn-secondary"
                      style={{ fontSize: '12px', padding: '6px 12px' }}
                    >
                      Set Path
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
          )}

          {activeTab === 'about' && (
          <section className="settings-section">
            <h3>About Claude Integration</h3>
            <div className="info-box">
              <p><strong>🤖 AI Task Assignment</strong></p>
              <p>Assign tasks to Claude AI to collaborate on your projects. Claude can:</p>
              <ul>
                <li>Improve task descriptions with markdown formatting</li>
                <li>Organize and structure task information</li>
                <li>Help clarify requirements and acceptance criteria</li>
              </ul>
              <p className="info-note">
                ⚠️ <strong>Rate Limits:</strong> The app uses conservative rate limits (50 requests/min)
                to protect your API budget. Haiku model is used for cost efficiency.
              </p>
            </div>
          </section>
          )}
        </div>

        <div className="settings-footer">
          <button onClick={onClose} className="btn-primary">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
