import { useState, useEffect } from 'react';
import { useBoardStore } from '../store/useBoardStore';
import './DiffViewer.css';

interface DiffFile {
  path: string;
  added: number;
  deleted: number;
  total: number;
  diff: string;
  lineChanges: LineChange[];
}

interface LineChange {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  lines: string[];
}

interface DiffViewerProps {
  isOpen: boolean;
  onClose: () => void;
  commitHash?: string;
  title?: string;
}

export default function DiffViewer({ isOpen, onClose, commitHash, title }: DiffViewerProps) {
  const { selectedBoard } = useBoardStore();
  const [files, setFiles] = useState<DiffFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [repoUrl, setRepoUrl] = useState<string>('');
  const [commitUrl, setCommitUrl] = useState<string>('');
  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen && selectedBoard) {
      loadDiff();
    }
  }, [isOpen, selectedBoard, commitHash]);

  const loadDiff = async () => {
    if (!selectedBoard) return;

    setLoading(true);
    try {
      // Get detailed diff
      const diffResult = await window.electronAPI.vcGetDetailedDiff(selectedBoard.id, commitHash);
      if (diffResult.success) {
        setFiles(diffResult.files);
      }

      // Get remote URL
      const remoteResult = await window.electronAPI.vcGetRemoteUrl(selectedBoard.id);
      if (remoteResult.success) {
        setRepoUrl(remoteResult.url);
      }

      // Get commit URL if viewing a specific commit
      if (commitHash) {
        const commitUrlResult = await window.electronAPI.vcGetCommitUrl(selectedBoard.id, commitHash);
        if (commitUrlResult.success) {
          setCommitUrl(commitUrlResult.url);
        }
      }
    } catch (error) {
      console.error('Error loading diff:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleFile = (filePath: string) => {
    const newExpanded = new Set(expandedFiles);
    if (newExpanded.has(filePath)) {
      newExpanded.delete(filePath);
    } else {
      newExpanded.add(filePath);
    }
    setExpandedFiles(newExpanded);
  };

  const openInVSCode = async (filePath: string) => {
    if (!selectedBoard?.project_path) return;
    
    const fullPath = `${selectedBoard.project_path}/${filePath}`;
    await window.electronAPI.openInVSCode(fullPath);
  };

  const openDiffInVSCode = async (filePath: string) => {
    if (!selectedBoard?.project_path) return;
    
    const fullPath = `${selectedBoard.project_path}/${filePath}`;
    await window.electronAPI.vcOpenDiffInVSCode(fullPath, commitHash);
  };

  const getLineNumberRange = (lineChanges: LineChange[]) => {
    if (lineChanges.length === 0) return '';
    
    const ranges = lineChanges.map(change => {
      const start = change.newStart;
      const end = change.newStart + change.newCount - 1;
      return start === end ? `${start}` : `${start}-${end}`;
    });
    
    return ranges.join(', ');
  };

  if (!isOpen) return null;

  const totalAdded = files.reduce((sum, f) => sum + f.added, 0);
  const totalDeleted = files.reduce((sum, f) => sum + f.deleted, 0);

  return (
    <div className="diff-viewer-overlay" onClick={onClose}>
      <div className="diff-viewer" onClick={(e) => e.stopPropagation()}>
        <div className="diff-viewer-header">
          <div className="diff-viewer-title">
            <h2>📊 {title || 'Diff Viewer'}</h2>
            {repoUrl && (
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="repo-link"
                onClick={(e) => e.stopPropagation()}
              >
                🔗 {repoUrl.replace('https://github.com/', '')}
              </a>
            )}
            {commitUrl && (
              <a
                href={commitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="commit-link"
                onClick={(e) => e.stopPropagation()}
              >
                View on GitHub →
              </a>
            )}
          </div>
          <button onClick={onClose} className="btn-close">✕</button>
        </div>

        <div className="diff-stats">
          <span className="stat-files">{files.length} file{files.length !== 1 ? 's' : ''} changed</span>
          <span className="stat-added">+{totalAdded}</span>
          <span className="stat-deleted">-{totalDeleted}</span>
        </div>

        <div className="diff-viewer-body">
          {loading && <div className="loading">Loading diff...</div>}

          {!loading && files.length === 0 && (
            <div className="empty-state">No changes to display</div>
          )}

          {!loading && files.length > 0 && (
            <div className="files-list">
              {files.map((file, idx) => {
                const isExpanded = expandedFiles.has(file.path);
                const lineRange = getLineNumberRange(file.lineChanges);

                return (
                  <div key={idx} className="file-diff">
                    <div className="file-diff-header" onClick={() => toggleFile(file.path)}>
                      <div className="file-info">
                        <span className="expand-icon">{isExpanded ? '▼' : '▶'}</span>
                        <span className="file-path">{file.path}</span>
                        {lineRange && (
                          <span className="line-range" title="Changed lines">
                            Lines: {lineRange}
                          </span>
                        )}
                      </div>
                      <div className="file-stats">
                        <span className="stat-added">+{file.added}</span>
                        <span className="stat-deleted">-{file.deleted}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openDiffInVSCode(file.path);
                          }}
                          className="btn-vscode-diff"
                          title="Open diff in VS Code"
                        >
                          🔍 Diff
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openInVSCode(file.path);
                          }}
                          className="btn-vscode"
                          title="Open file in VS Code"
                        >
                          📝 Open
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="file-diff-content">
                        {file.lineChanges.map((change, changeIdx) => (
                          <div key={changeIdx} className="diff-hunk">
                            <div className="hunk-header">
                              @@ -{change.oldStart},{change.oldCount} +{change.newStart},{change.newCount} @@
                            </div>
                            <div className="hunk-lines">
                              {change.lines.map((line, lineIdx) => {
                                let lineClass = 'diff-line';
                                if (line.startsWith('+')) lineClass += ' added';
                                else if (line.startsWith('-')) lineClass += ' deleted';
                                else lineClass += ' context';

                                return (
                                  <div key={lineIdx} className={lineClass}>
                                    <span className="line-content">{line}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

