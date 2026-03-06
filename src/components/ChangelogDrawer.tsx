import { useState, useEffect } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import DiffViewer from './DiffViewer';
import './ChangelogDrawer.css';

interface Commit {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  date: Date;
  message: string;
}

interface Branch {
  name: string;
  current: boolean;
}

interface FileStatus {
  status: string;
  path: string;
}

interface ChangelogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ChangelogDrawer({ isOpen, onClose }: ChangelogDrawerProps) {
  const { selectedBoard } = useBoardStore();
  const [commits, setCommits] = useState<Commit[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [changedFiles, setChangedFiles] = useState<FileStatus[]>([]);
  const [commitMessage, setCommitMessage] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [tagName, setTagName] = useState('');
  const [tagMessage, setTagMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'changelog' | 'changes' | 'branches' | 'deploy'>('changelog');
  const [showDiffViewer, setShowDiffViewer] = useState(false);
  const [selectedCommitHash, setSelectedCommitHash] = useState<string>('');
  const [selectedCommitMessage, setSelectedCommitMessage] = useState<string>('');

  useEffect(() => {
    if (isOpen && selectedBoard) {
      loadData();
    }
  }, [isOpen, selectedBoard]);

  const loadData = async () => {
    if (!selectedBoard) return;

    setLoading(true);
    try {
      // Initialize repo if needed
      await window.electronAPI.vcInitRepo(selectedBoard.id);

      // Load changelog
      const changelogResult = await window.electronAPI.vcGetChangelog(selectedBoard.id, 50);
      if (changelogResult.success) {
        setCommits(changelogResult.commits.map((c: any) => ({
          ...c,
          date: new Date(c.date)
        })));
      }

      // Load branches
      const branchesResult = await window.electronAPI.vcGetBranches(selectedBoard.id);
      if (branchesResult.success) {
        setBranches(branchesResult.branches);
      }

      // Load changed files
      const statusResult = await window.electronAPI.vcGetStatus(selectedBoard.id);
      if (statusResult.success) {
        setChangedFiles(statusResult.files);
      }
    } catch (error) {
      console.error('Error loading version control data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    if (!selectedBoard || !commitMessage.trim()) {
      alert('Please enter a commit message');
      return;
    }

    setLoading(true);
    try {
      const result = await window.electronAPI.vcCommit(selectedBoard.id, commitMessage, []);
      if (result.success) {
        alert(`✅ Committed: ${result.shortHash}`);
        setCommitMessage('');
        loadData();
      } else {
        alert(`❌ Commit failed: ${result.error}`);
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRollback = async (commitHash: string) => {
    if (!selectedBoard) return;

    const confirmed = confirm(
      `⚠️ WARNING: This will reset your project to commit ${commitHash.substring(0, 7)}.\n\n` +
      'All changes after this commit will be lost!\n\n' +
      'Are you sure you want to continue?'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const result = await window.electronAPI.vcRollback(selectedBoard.id, commitHash);
      if (result.success) {
        alert(`✅ ${result.message}`);
        loadData();
      } else {
        alert(`❌ Rollback failed: ${result.error}`);
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBranch = async () => {
    if (!selectedBoard || !newBranchName.trim()) {
      alert('Please enter a branch name');
      return;
    }

    setLoading(true);
    try {
      const result = await window.electronAPI.vcCreateBranch(selectedBoard.id, newBranchName);
      if (result.success) {
        alert(`✅ Created and switched to branch: ${result.branch}`);
        setNewBranchName('');
        loadData();
      } else {
        alert(`❌ Failed to create branch: ${result.error}`);
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchBranch = async (branchName: string) => {
    if (!selectedBoard) return;

    setLoading(true);
    try {
      const result = await window.electronAPI.vcSwitchBranch(selectedBoard.id, branchName);
      if (result.success) {
        alert(`✅ Switched to branch: ${result.branch}`);
        loadData();
      } else {
        alert(`❌ Failed to switch branch: ${result.error}`);
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTag = async () => {
    if (!selectedBoard || !tagName.trim()) {
      alert('Please enter a tag name');
      return;
    }

    setLoading(true);
    try {
      const result = await window.electronAPI.vcCreateTag(selectedBoard.id, tagName, tagMessage);
      if (result.success) {
        alert(`✅ Created tag: ${result.tag}`);
        setTagName('');
        setTagMessage('');
      } else {
        alert(`❌ Failed to create tag: ${result.error}`);
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handlePush = async (environment: 'dev' | 'test' | 'prod') => {
    if (!selectedBoard) return;

    const confirmed = confirm(
      `🚀 Deploy to ${environment.toUpperCase()}?\n\n` +
      'This will push your changes to the remote repository.\n\n' +
      'Continue?'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      // Create deployment tag
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const deployTag = `deploy-${environment}-${timestamp}`;
      await window.electronAPI.vcCreateTag(selectedBoard.id, deployTag, `Deploy to ${environment}`);

      // Push to remote
      const result = await window.electronAPI.vcPush(selectedBoard.id, 'origin', null);
      if (result.success) {
        alert(`✅ ${result.message}\n\nDeployment tag: ${deployTag}`);
        loadData();
      } else {
        alert(`❌ Push failed: ${result.error}`);
      }
    } catch (error: any) {
      alert(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleViewDiff = (commit: Commit) => {
    setSelectedCommitHash(commit.hash);
    setSelectedCommitMessage(commit.message);
    setShowDiffViewer(true);
  };

  const handleViewUncommittedDiff = () => {
    setSelectedCommitHash('');
    setSelectedCommitMessage('Uncommitted Changes');
    setShowDiffViewer(true);
  };

  if (!isOpen) return null;

  const currentBranch = branches.find(b => b.current);

  return (
    <div className="changelog-drawer-overlay" onClick={onClose}>
      <div className="changelog-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="changelog-drawer-header">
          <h2>📋 Project Changelog</h2>
          <button onClick={onClose} className="btn-close">✕</button>
        </div>

        <div className="changelog-tabs">
          <button
            className={activeTab === 'changelog' ? 'active' : ''}
            onClick={() => setActiveTab('changelog')}
          >
            History
          </button>
          <button
            className={activeTab === 'changes' ? 'active' : ''}
            onClick={() => setActiveTab('changes')}
          >
            Changes ({changedFiles.length})
          </button>
          <button
            className={activeTab === 'branches' ? 'active' : ''}
            onClick={() => setActiveTab('branches')}
          >
            Branches
          </button>
          <button
            className={activeTab === 'deploy' ? 'active' : ''}
            onClick={() => setActiveTab('deploy')}
          >
            Deploy
          </button>
        </div>

        <div className="changelog-drawer-body">
          {loading && <div className="loading">Loading...</div>}

          {!loading && activeTab === 'changelog' && (
            <div className="changelog-list">
              {commits.length === 0 && (
                <p className="empty-state">No commits yet. Make your first commit!</p>
              )}
              {commits.map((commit) => (
                <div key={commit.hash} className="commit-item">
                  <div className="commit-header">
                    <span className="commit-hash">{commit.shortHash}</span>
                    <span className="commit-date">
                      {commit.date.toLocaleDateString()} {commit.date.toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="commit-message">{commit.message}</div>
                  <div className="commit-author">by {commit.author}</div>
                  <div className="commit-actions">
                    <button
                      onClick={() => handleViewDiff(commit)}
                      className="btn-view-diff"
                    >
                      📊 View Diff
                    </button>
                    <button
                      onClick={() => handleRollback(commit.hash)}
                      className="btn-rollback"
                    >
                      ↩️ Rollback
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && activeTab === 'changes' && (
            <div className="changes-tab">
              <div className="commit-section">
                <h3>Commit Changes</h3>
                <textarea
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder="Enter commit message..."
                  rows={3}
                />
                <div className="commit-actions-row">
                  <button onClick={handleCommit} className="btn-primary" disabled={!commitMessage.trim()}>
                    💾 Commit All Changes
                  </button>
                  {changedFiles.length > 0 && (
                    <button onClick={handleViewUncommittedDiff} className="btn-secondary">
                      📊 View Diff
                    </button>
                  )}
                </div>
              </div>

              <div className="files-list">
                <h3>Changed Files ({changedFiles.length})</h3>
                {changedFiles.length === 0 && (
                  <p className="empty-state">No changes to commit</p>
                )}
                {changedFiles.map((file, idx) => (
                  <div key={idx} className="file-item">
                    <span className={`file-status status-${file.status}`}>
                      {file.status.toUpperCase()}
                    </span>
                    <span className="file-path">{file.path}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && activeTab === 'branches' && (
            <div className="branches-tab">
              <div className="current-branch">
                <h3>Current Branch</h3>
                <div className="branch-name">🌿 {currentBranch?.name || 'unknown'}</div>
              </div>

              <div className="create-branch-section">
                <h3>Create New Branch</h3>
                <input
                  type="text"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder="feature/my-new-feature"
                />
                <button onClick={handleCreateBranch} className="btn-primary" disabled={!newBranchName.trim()}>
                  ➕ Create Branch
                </button>
              </div>

              <div className="branches-list">
                <h3>All Branches</h3>
                {branches.map((branch, idx) => (
                  <div key={idx} className={`branch-item ${branch.current ? 'current' : ''}`}>
                    <span className="branch-name">
                      {branch.current && '★ '}
                      {branch.name}
                    </span>
                    {!branch.current && (
                      <button
                        onClick={() => handleSwitchBranch(branch.name)}
                        className="btn-switch"
                      >
                        Switch
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && activeTab === 'deploy' && (
            <div className="deploy-tab">
              <div className="deploy-section">
                <h3>🚀 Deploy to Environment</h3>
                <p>Create a deployment tag and push to remote repository</p>
                
                <div className="deploy-buttons">
                  <button onClick={() => handlePush('dev')} className="btn-deploy btn-dev">
                    🔧 Deploy to DEV
                  </button>
                  <button onClick={() => handlePush('test')} className="btn-deploy btn-test">
                    🧪 Deploy to TEST
                  </button>
                  <button onClick={() => handlePush('prod')} className="btn-deploy btn-prod">
                    🌟 Deploy to PROD
                  </button>
                </div>
              </div>

              <div className="tag-section">
                <h3>Create Release Tag</h3>
                <input
                  type="text"
                  value={tagName}
                  onChange={(e) => setTagName(e.target.value)}
                  placeholder="v1.0.0"
                />
                <input
                  type="text"
                  value={tagMessage}
                  onChange={(e) => setTagMessage(e.target.value)}
                  placeholder="Release message (optional)"
                />
                <button onClick={handleCreateTag} className="btn-primary" disabled={!tagName.trim()}>
                  🏷️ Create Tag
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <DiffViewer
        isOpen={showDiffViewer}
        onClose={() => setShowDiffViewer(false)}
        commitHash={selectedCommitHash}
        title={selectedCommitMessage}
      />
    </div>
  );
}

