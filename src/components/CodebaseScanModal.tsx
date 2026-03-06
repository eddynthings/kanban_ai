import { useState, useEffect } from 'react';
import { CodebaseScanResult } from '../types';
import './CodebaseScanModal.css';

interface CodebaseScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  boardId: number;
  onTasksCreated: () => void;
}

type WizardStep = 'options' | 'summary' | 'scanning' | 'results' | 'creating';

interface ScanOptions {
  includeTechnical: boolean;
  includeCompetitive: boolean;
  includeReddit: boolean;
}

export default function CodebaseScanModal({ isOpen, onClose, boardId, onTasksCreated }: CodebaseScanModalProps) {
  const [currentStep, setCurrentStep] = useState<WizardStep>('options');
  const [scanOptions, setScanOptions] = useState<ScanOptions>({
    includeTechnical: true,
    includeCompetitive: true,
    includeReddit: true
  });
  const [scanResult, setScanResult] = useState<CodebaseScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progressMessage, setProgressMessage] = useState('');
  const [selectedRecommendations, setSelectedRecommendations] = useState<Set<number>>(new Set());
  const [appIdentification, setAppIdentification] = useState<{
    appType: string;
    industry: string;
    competitors: string[];
  } | null>(null);
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [expandedRecommendations, setExpandedRecommendations] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (window.electronAPI && isOpen) {
      window.electronAPI.onCodebaseScanProgress((data) => {
        setProgressMessage(data.message);
        if (data.type === 'error') {
          setError(data.message);
          setCurrentStep('start');
        }
      });
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      // Reset wizard when opened
      setCurrentStep('options');
      setScanOptions({
        includeTechnical: true,
        includeCompetitive: true,
        includeReddit: true
      });
      setScanResult(null);
      setError(null);
      setSelectedRecommendations(new Set());
      setAppIdentification(null);
      setIsEditingSummary(false);

      // Load existing app identification if available
      window.electronAPI.getAppIdentification(boardId).then((existing) => {
        if (existing) {
          console.log('[Scan Modal] Loaded existing app identification:', existing.appType);
          setAppIdentification({
            appType: existing.appType,
            industry: existing.industry,
            competitors: existing.competitors || []
          });
        }
      }).catch(err => {
        console.error('[Scan Modal] Failed to load app identification:', err);
      });
    }
  }, [isOpen, boardId]);

  const handleContinueFromOptions = () => {
    // Validate at least one option is selected
    if (!scanOptions.includeTechnical && !scanOptions.includeCompetitive) {
      setError('Please select at least one scan option');
      return;
    }

    // Go to summary step (will show cached or detected app info)
    setError(null);
    setCurrentStep('summary');
  };

  const handleStartScanFromSummary = async () => {
    // Start actual scanning
    setCurrentStep('scanning');
    setError(null);
    setScanResult(null);
    setProgressMessage('Analyzing your codebase...');

    try {
      const result = await window.electronAPI.scanCodebase(boardId, scanOptions);
      setScanResult(result);

      // Select all recommendations by default
      setSelectedRecommendations(new Set(result.recommendations.map((_, idx) => idx)));
      setCurrentStep('results');
    } catch (err: any) {
      setError(err.message || 'Failed to scan codebase');
      setCurrentStep('summary');
    }
  };

  const handleToggleRecommendation = (index: number) => {
    const newSelected = new Set(selectedRecommendations);
    if (newSelected.has(index)) {
      newSelected.delete(index);
    } else {
      newSelected.add(index);
    }
    setSelectedRecommendations(newSelected);
  };

  const handleSelectAll = () => {
    if (!scanResult) return;
    setSelectedRecommendations(new Set(scanResult.recommendations.map((_, idx) => idx)));
  };

  const handleDeselectAll = () => {
    setSelectedRecommendations(new Set());
  };

  const handleSaveAppIdentification = async () => {
    if (!appIdentification) return;

    try {
      await window.electronAPI.saveAppIdentification(boardId, appIdentification);
      console.log('[Scan Modal] Saved app identification');
      setIsEditingSummary(false);
    } catch (err: any) {
      console.error('[Scan Modal] Failed to save app identification:', err);
      alert('Failed to save identification: ' + err.message);
    }
  };

  const handleCreateTasks = async () => {
    if (!scanResult) return;

    const selectedRecs = scanResult.recommendations.filter((_, idx) => selectedRecommendations.has(idx));

    if (selectedRecs.length === 0) {
      alert('Please select at least one recommendation');
      return;
    }

    setCurrentStep('creating');

    try {
      await window.electronAPI.createTasksFromRecommendations(boardId, selectedRecs);
      onTasksCreated();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create tasks');
      setCurrentStep('results');
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return '#f44336';
      case 'high': return '#ff9800';
      case 'medium': return '#2196f3';
      case 'low': return '#4caf50';
      default: return '#999';
    }
  };

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'urgent': return '🔴';
      case 'high': return '🟠';
      case 'medium': return '🔵';
      case 'low': return '🟢';
      default: return '⚪';
    }
  };

  const getCategoryIcon = (category: string) => {
    const lower = category.toLowerCase();
    if (lower.includes('test')) return '🧪';
    if (lower.includes('security')) return '🔒';
    if (lower.includes('performance')) return '⚡';
    if (lower.includes('infrastructure') || lower.includes('devops')) return '🏗️';
    if (lower.includes('documentation') || lower.includes('docs')) return '📚';
    if (lower.includes('refactor') || lower.includes('code quality')) return '♻️';
    if (lower.includes('automation')) return '🤖';
    if (lower.includes('architecture')) return '🏛️';
    return '📋';
  };

  const getUpvoteCount = (priority: string) => {
    // Mock upvote counts based on priority
    switch (priority) {
      case 'urgent': return Math.floor(Math.random() * 50) + 150;
      case 'high': return Math.floor(Math.random() * 50) + 75;
      case 'medium': return Math.floor(Math.random() * 40) + 30;
      case 'low': return Math.floor(Math.random() * 30) + 10;
      default: return Math.floor(Math.random() * 20) + 5;
    }
  };

  const getCommentCount = () => {
    // Mock comment counts
    return Math.floor(Math.random() * 30) + 5;
  };

  const handleToggleExpand = (index: number) => {
    const newExpanded = new Set(expandedRecommendations);
    if (newExpanded.has(index)) {
      newExpanded.delete(index);
    } else {
      newExpanded.add(index);
    }
    setExpandedRecommendations(newExpanded);
  };

  if (!isOpen) return null;

  return (
    <div className="scan-modal-overlay" onClick={(e) => {
      // Don't allow closing by clicking outside - user must use Cancel or X button
      e.stopPropagation();
    }}>
      <div className="scan-modal" onClick={(e) => e.stopPropagation()}>
        <div className="scan-modal-header">
          <h2>🔍 Codebase Scan Wizard</h2>
          <button
            className="scan-modal-close"
            onClick={onClose}
            disabled={currentStep === 'scanning' || currentStep === 'creating'}
          >
            ✕
          </button>
        </div>

        <div className="scan-modal-content">
          {/* Step 0: Options */}
          {currentStep === 'options' && (
            <div className="wizard-step step-options">
              <div className="step-icon">⚙️</div>
              <h3>Scan Options</h3>
              <p className="step-description">
                Choose what to include in your codebase scan. This helps optimize token usage and scanning time.
              </p>

              <div className="scan-options-list">
                <label className="option-item">
                  <input
                    type="checkbox"
                    checked={scanOptions.includeTechnical}
                    onChange={(e) => setScanOptions({ ...scanOptions, includeTechnical: e.target.checked })}
                  />
                  <div className="option-content">
                    <div className="option-header">
                      <span className="option-icon">🔧</span>
                      <span className="option-title">Technical & Infrastructure Recommendations</span>
                    </div>
                    <p className="option-description">
                      Analyze code quality, testing, security, performance, architecture, and DevOps opportunities
                    </p>
                  </div>
                </label>

                <label className="option-item">
                  <input
                    type="checkbox"
                    checked={scanOptions.includeCompetitive}
                    onChange={(e) => setScanOptions({ ...scanOptions, includeCompetitive: e.target.checked })}
                  />
                  <div className="option-content">
                    <div className="option-header">
                      <span className="option-icon">🎯</span>
                      <span className="option-title">Competitive Analysis</span>
                    </div>
                    <p className="option-description">
                      Identify your app category and generate market-focused recommendations
                    </p>
                  </div>
                </label>

                <label className="option-item">
                  <input
                    type="checkbox"
                    checked={scanOptions.includeReddit}
                    onChange={(e) => setScanOptions({ ...scanOptions, includeReddit: e.target.checked })}
                    disabled={!scanOptions.includeCompetitive}
                  />
                  <div className="option-content">
                    <div className="option-header">
                      <span className="option-icon">💬</span>
                      <span className="option-title">Reddit Research (requires Competitive Analysis)</span>
                    </div>
                    <p className="option-description">
                      Search Reddit for user complaints and feature requests to identify market gaps
                    </p>
                  </div>
                </label>
              </div>

              {error && (
                <div className="error-message">
                  <span className="error-icon">⚠️</span>
                  <span>{error}</span>
                </div>
              )}

              <div className="wizard-navigation">
                <button className="btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button className="btn-primary" onClick={handleContinueFromOptions}>
                  Continue
                </button>
              </div>
            </div>
          )}

          {/* Step 1: Summary - Review App Identification Before Scanning */}
          {currentStep === 'summary' && (
            <div className="wizard-step step-summary">
              <div className="step-icon">🎯</div>
              <h3>Application Identification</h3>
              <p className="step-description">
                {appIdentification
                  ? 'Review and edit the detected application information before scanning.'
                  : 'No previous identification found. We\'ll detect your application during the scan.'}
              </p>

              {appIdentification && (
                <div className="app-identification-summary">
                  <div className="summary-header">
                    <h4>Identified Application</h4>
                    <button
                      className="btn-text"
                      onClick={() => {
                        if (isEditingSummary) {
                          handleSaveAppIdentification();
                        } else {
                          setIsEditingSummary(true);
                        }
                      }}
                    >
                      {isEditingSummary ? 'Save' : 'Edit'}
                    </button>
                  </div>

                  {isEditingSummary ? (
                    <div className="summary-edit-form">
                      <div className="form-group">
                        <label>App Type:</label>
                        <input
                          type="text"
                          value={appIdentification.appType}
                          onChange={(e) => setAppIdentification({ ...appIdentification, appType: e.target.value })}
                          placeholder="e.g., Kanban Project Management Desktop App"
                        />
                      </div>
                      <div className="form-group">
                        <label>Industry:</label>
                        <input
                          type="text"
                          value={appIdentification.industry}
                          onChange={(e) => setAppIdentification({ ...appIdentification, industry: e.target.value })}
                          placeholder="e.g., Productivity"
                        />
                      </div>
                      <div className="form-group">
                        <label>Competitors (comma-separated):</label>
                        <input
                          type="text"
                          value={appIdentification.competitors.join(', ')}
                          onChange={(e) => setAppIdentification({
                            ...appIdentification,
                            competitors: e.target.value.split(',').map(c => c.trim()).filter(c => c.length > 0)
                          })}
                          placeholder="e.g., Trello, Asana, Monday.com"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="summary-display">
                      <p><strong>Type:</strong> {appIdentification.appType}</p>
                      <p><strong>Industry:</strong> {appIdentification.industry}</p>
                      <p><strong>Competitors:</strong> {appIdentification.competitors.join(', ')}</p>
                    </div>
                  )}
                </div>
              )}

              {!appIdentification && (
                <div className="no-identification-message">
                  <p>This is the first scan for this board. We'll analyze your codebase to identify:</p>
                  <ul>
                    <li>Application type and purpose</li>
                    <li>Industry and target market</li>
                    <li>Competitor landscape</li>
                    <li>Relevant discussion communities</li>
                  </ul>
                  <p>After the first scan, you'll be able to review and edit this information for future scans.</p>
                </div>
              )}

              {error && (
                <div className="error-message">
                  <span className="error-icon">⚠️</span>
                  <span>{error}</span>
                </div>
              )}

              <div className="wizard-navigation">
                <button className="btn-secondary" onClick={() => setCurrentStep('options')}>
                  Back
                </button>
                <button className="btn-primary" onClick={handleStartScanFromSummary}>
                  Start Scan
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Scanning */}
          {currentStep === 'scanning' && (
            <div className="wizard-step step-scanning">
              <div className="scan-spinner"></div>
              <h3>Analyzing Your Codebase...</h3>
              <p className="progress-message">{progressMessage}</p>
              <p className="progress-note">This may take a minute...</p>
            </div>
          )}

          {/* Step 3: Results - Review Recommendations */}
          {currentStep === 'results' && scanResult && (
            <div className="wizard-step step-results">
              <div className="step-header">
                <h3>📊 Scan Results</h3>
                <p className="step-description">
                  Found {scanResult.recommendations.length} recommendations. Select which ones to create as tasks.
                </p>
              </div>

              {/* App Identification Summary - Editable */}
              {appIdentification && (
                <div className="app-identification-summary">
                  <div className="summary-header">
                    <h4>🎯 Identified Application</h4>
                    <button
                      className="btn-text"
                      onClick={() => {
                        if (isEditingSummary) {
                          handleSaveAppIdentification();
                        } else {
                          setIsEditingSummary(true);
                        }
                      }}
                    >
                      {isEditingSummary ? 'Save' : 'Edit'}
                    </button>
                  </div>

                  {isEditingSummary ? (
                    <div className="summary-edit-form">
                      <div className="form-group">
                        <label>App Type:</label>
                        <input
                          type="text"
                          value={appIdentification.appType}
                          onChange={(e) => setAppIdentification({ ...appIdentification, appType: e.target.value })}
                          placeholder="e.g., Kanban Project Management Desktop App"
                        />
                      </div>
                      <div className="form-group">
                        <label>Industry:</label>
                        <input
                          type="text"
                          value={appIdentification.industry}
                          onChange={(e) => setAppIdentification({ ...appIdentification, industry: e.target.value })}
                          placeholder="e.g., Productivity"
                        />
                      </div>
                      <div className="form-group">
                        <label>Competitors (comma-separated):</label>
                        <input
                          type="text"
                          value={appIdentification.competitors.join(', ')}
                          onChange={(e) => setAppIdentification({
                            ...appIdentification,
                            competitors: e.target.value.split(',').map(c => c.trim()).filter(c => c.length > 0)
                          })}
                          placeholder="e.g., Trello, Asana, Monday.com"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="summary-display">
                      <p><strong>Type:</strong> {appIdentification.appType}</p>
                      <p><strong>Industry:</strong> {appIdentification.industry}</p>
                      <p><strong>Competitors:</strong> {appIdentification.competitors.join(', ')}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Selection Controls */}
              <div className="selection-controls">
                <div className="selection-info">
                  <strong>{selectedRecommendations.size}</strong> of {scanResult.recommendations.length} selected
                </div>
                <div className="selection-buttons">
                  <button className="btn-text" onClick={handleSelectAll}>
                    Select All
                  </button>
                  <button className="btn-text" onClick={handleDeselectAll}>
                    Deselect All
                  </button>
                </div>
              </div>

              {/* Recommendations List - Reddit Style */}
              <div className="recommendations-list reddit-style">
                {scanResult.recommendations.map((rec, index) => {
                  const isExpanded = expandedRecommendations.has(index);
                  const upvotes = getUpvoteCount(rec.priority);
                  const comments = getCommentCount();

                  return (
                    <div
                      key={index}
                      className={`reddit-post ${selectedRecommendations.has(index) ? 'selected' : ''}`}
                    >
                      {/* Left side - Voting and checkbox */}
                      <div className="post-voting">
                        <div className="vote-count">{upvotes}</div>
                        <input
                          type="checkbox"
                          checked={selectedRecommendations.has(index)}
                          onChange={() => handleToggleRecommendation(index)}
                          className="post-checkbox"
                          title="Select to create as task"
                        />
                      </div>

                      {/* Main content */}
                      <div className="post-content">
                        {/* Title and category */}
                        <div className="post-header">
                          <span className="post-category-icon">{getCategoryIcon(rec.category)}</span>
                          <h4 className="post-title">{rec.title}</h4>
                          <span className="post-priority" style={{
                            backgroundColor: getPriorityColor(rec.priority),
                            color: 'white'
                          }}>
                            {getPriorityIcon(rec.priority)} {rec.priority.toUpperCase()}
                          </span>
                        </div>

                        {/* Category and metadata */}
                        <div className="post-meta">
                          <span className="post-category">r/{rec.category.toLowerCase().replace(/\s+/g, '')}</span>
                          <span className="post-separator">•</span>
                          <span className="post-tags">
                            {rec.tags && rec.tags.length > 0 && rec.tags.slice(0, 2).map(tag => (
                              <span key={tag} className="post-tag">#{tag}</span>
                            ))}
                          </span>
                        </div>

                        {/* Description - always visible */}
                        <p className="post-description">{rec.description}</p>

                        {/* Expanded details */}
                        {isExpanded && (
                          <div className="post-details">
                            {rec.complexity && (
                              <div className="detail-item">
                                <strong>Implementation Complexity:</strong> {rec.complexity}
                              </div>
                            )}
                            {rec.tags && rec.tags.length > 0 && (
                              <div className="detail-item">
                                <strong>Tags:</strong>
                                <div className="detail-tags">
                                  {rec.tags.map(tag => (
                                    <span key={tag} className="detail-tag">{tag}</span>
                                  ))}
                                </div>
                              </div>
                            )}
                            <div className="detail-item">
                              <strong>Why This Matters:</strong>
                              <p>This recommendation is important because it addresses {rec.category.toLowerCase()} concerns in your codebase, helping improve overall quality and maintainability.</p>
                            </div>
                          </div>
                        )}

                        {/* Footer with expand/collapse and comment count */}
                        <div className="post-footer">
                          <button
                            className="post-action-btn"
                            onClick={() => handleToggleExpand(index)}
                          >
                            💬 {comments} comments
                          </button>
                          <button
                            className="post-action-btn"
                            onClick={() => handleToggleExpand(index)}
                          >
                            {isExpanded ? '⬆️ Collapse' : '⬇️ Expand'}
                          </button>
                          <button
                            className="post-action-btn"
                            onClick={() => handleToggleRecommendation(index)}
                          >
                            {selectedRecommendations.has(index) ? '✓ Selected' : '+ Add to Tasks'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Navigation Buttons */}
              <div className="wizard-navigation">
                <button className="btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button
                  className="btn-primary"
                  onClick={handleCreateTasks}
                  disabled={selectedRecommendations.size === 0}
                >
                  Create {selectedRecommendations.size} Task{selectedRecommendations.size !== 1 ? 's' : ''}
                </button>
              </div>
            </div>
          )}

          {/* Step 4: Creating Tasks */}
          {currentStep === 'creating' && (
            <div className="wizard-step step-creating">
              <div className="scan-spinner"></div>
              <h3>Creating Tasks...</h3>
              <p className="progress-note">Adding {selectedRecommendations.size} tasks to your board...</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
