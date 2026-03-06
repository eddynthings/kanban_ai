const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Board operations
  getBoards: () => ipcRenderer.invoke('get-boards'),
  getColumns: (boardId) => ipcRenderer.invoke('get-columns', boardId),

  // Task operations
  getTasks: (columnId) => ipcRenderer.invoke('get-tasks', columnId),
  getAllTasks: (boardId) => ipcRenderer.invoke('get-all-tasks', boardId),
  createTask: (task) => ipcRenderer.invoke('create-task', task),
  updateTask: (id, updates) => ipcRenderer.invoke('update-task', id, updates),
  deleteTask: (id) => ipcRenderer.invoke('delete-task', id),
  moveTask: (taskId, newColumnId, newPosition) =>
    ipcRenderer.invoke('move-task', taskId, newColumnId, newPosition),

  // History
  getTaskHistory: (taskId) => ipcRenderer.invoke('get-task-history', taskId),

  // File watcher
  getWatchPath: () => ipcRenderer.invoke('get-watch-path'),
  onTaskImported: (callback) => {
    ipcRenderer.on('task-imported', (event, task) => callback(task));
  },

  // File attachments
  uploadFile: (taskId, filePath) => ipcRenderer.invoke('upload-file', taskId, filePath),
  deleteAttachment: (taskId, attachmentId) => ipcRenderer.invoke('delete-attachment', taskId, attachmentId),
  getAttachmentPath: (attachment) => ipcRenderer.invoke('get-attachment-path', attachment),

  // AI improvement
  improveTaskDescription: (description, taskContext) => ipcRenderer.invoke('improve-task-description', description, taskContext),
  generateProjectPlan: (projectDescription) => ipcRenderer.invoke('generate-project-plan', projectDescription),
  onAIImproveRequest: (callback) => {
    ipcRenderer.on('ai-improve-request', (event, description) => callback(description));
  },

  // User management
  getCurrentUser: () => ipcRenderer.invoke('get-current-user'),
  getUsers: () => ipcRenderer.invoke('get-users'),
  createUser: (user) => ipcRenderer.invoke('create-user', user),

  // Board management
  createBoard: (name, description, visibility, existingPath) => ipcRenderer.invoke('create-board', name, description, visibility, existingPath),
  updateBoard: (id, updates) => ipcRenderer.invoke('update-board', id, updates),
  archiveBoard: (id) => ipcRenderer.invoke('archive-board', id),
  unarchiveBoard: (id) => ipcRenderer.invoke('unarchive-board', id),
  getArchivedBoards: () => ipcRenderer.invoke('get-archived-boards'),
  deleteBoard: (id) => ipcRenderer.invoke('delete-board', id),

  // Column management
  createColumn: (boardId, name) => ipcRenderer.invoke('create-column', boardId, name),
  updateColumn: (id, name) => ipcRenderer.invoke('update-column', id, name),
  deleteColumn: (id) => ipcRenderer.invoke('delete-column', id),

  // Settings management
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (settings) => ipcRenderer.invoke('update-settings', settings),
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  updateBoardPath: (boardId, path) => ipcRenderer.invoke('update-board-path', boardId, path),

  // AI Agent integration
  executeTaskWithAI: (taskId, boardId) => ipcRenderer.invoke('execute-task-with-ai', taskId, boardId),
  cancelTaskExecution: (taskId) => ipcRenderer.invoke('cancel-task-execution', taskId),
  getActiveAITasks: () => ipcRenderer.invoke('get-active-ai-tasks'),
  onAITaskOutput: (callback) => {
    ipcRenderer.on('ai-task-output', (event, data) => callback(data));
  },

  // Board-level execution
  executeBoardWithAI: (boardId) => ipcRenderer.invoke('execute-board-with-ai', boardId),
  cancelBoardExecution: () => ipcRenderer.invoke('cancel-board-execution'),
  getBoardExecutionStatus: () => ipcRenderer.invoke('get-board-execution-status'),
  onBoardExecutionQueue: (callback) => {
    // Remove all previous listeners to prevent duplicates
    ipcRenderer.removeAllListeners('board-execution-queue');
    ipcRenderer.on('board-execution-queue', (event, data) => callback(data));
  },
  onBoardExecutionProgress: (callback) => {
    // Remove all previous listeners to prevent duplicates
    ipcRenderer.removeAllListeners('board-execution-progress');
    ipcRenderer.on('board-execution-progress', (event, data) => callback(data));
  },

  // Dependency Graph Management
  getOrCreateDependencyGraph: (taskIds) => ipcRenderer.invoke('get-or-create-dependency-graph', taskIds),
  updateDependencyGraph: (graphId, orderedTaskIds) => ipcRenderer.invoke('update-dependency-graph', graphId, orderedTaskIds),
  addTaskToGraph: (graphId, taskId) => ipcRenderer.invoke('add-task-to-graph', graphId, taskId),
  removeTaskFromGraph: (graphId, taskId) => ipcRenderer.invoke('remove-task-from-graph', graphId, taskId),
  getTaskDependencyGraph: (taskId) => ipcRenderer.invoke('get-task-dependency-graph', taskId),

  // Codebase Scanning
  scanCodebase: (boardId, options) => ipcRenderer.invoke('scan-codebase', boardId, options),
  createTasksFromRecommendations: (boardId, recommendations) => ipcRenderer.invoke('create-tasks-from-recommendations', boardId, recommendations),
  onCodebaseScanProgress: (callback) => {
    ipcRenderer.on('codebase-scan-progress', (event, data) => callback(data));
  },

  // App Identification
  getAppIdentification: (boardId) => ipcRenderer.invoke('get-app-identification', boardId),
  saveAppIdentification: (boardId, identification) => ipcRenderer.invoke('save-app-identification', boardId, identification),

  // File operations
  openInVSCode: (filePath) => ipcRenderer.invoke('open-in-vscode', filePath),

  // Version Control
  vcInitRepo: (boardId) => ipcRenderer.invoke('vc-init-repo', boardId),
  vcGetChangelog: (boardId, limit) => ipcRenderer.invoke('vc-get-changelog', boardId, limit),
  vcGetStatus: (boardId) => ipcRenderer.invoke('vc-get-status', boardId),
  vcCommit: (boardId, message, files) => ipcRenderer.invoke('vc-commit', boardId, message, files),
  vcRollback: (boardId, commitHash) => ipcRenderer.invoke('vc-rollback', boardId, commitHash),
  vcGetBranches: (boardId) => ipcRenderer.invoke('vc-get-branches', boardId),
  vcCreateBranch: (boardId, branchName) => ipcRenderer.invoke('vc-create-branch', boardId, branchName),
  vcSwitchBranch: (boardId, branchName) => ipcRenderer.invoke('vc-switch-branch', boardId, branchName),
  vcCreateTag: (boardId, tagName, message) => ipcRenderer.invoke('vc-create-tag', boardId, tagName, message),
  vcPush: (boardId, remote, branch) => ipcRenderer.invoke('vc-push', boardId, remote, branch),
  vcGetDetailedDiff: (boardId, target) => ipcRenderer.invoke('vc-get-detailed-diff', boardId, target),
  vcGetRemoteUrl: (boardId, remote) => ipcRenderer.invoke('vc-get-remote-url', boardId, remote),
  vcGetCommitUrl: (boardId, commitHash) => ipcRenderer.invoke('vc-get-commit-url', boardId, commitHash),
  vcOpenDiffInVSCode: (filePath, commitHash) => ipcRenderer.invoke('vc-open-diff-in-vscode', filePath, commitHash),

  // Board Permissions
  getBoardPermissions: (boardId) => ipcRenderer.invoke('get-board-permissions', boardId),
  removeBoardPermission: (boardId, userId) => ipcRenderer.invoke('remove-board-permission', boardId, userId),
  deleteBoardWithDirectory: (boardId, deleteDirectory) => ipcRenderer.invoke('delete-board-with-directory', boardId, deleteDirectory),
  reorderBoards: (boardIds) => ipcRenderer.invoke('reorder-boards', boardIds),

  // Board Context
  updateBoardContext: (boardId, context) => ipcRenderer.invoke('update-board-context', boardId, context),
  getBoardContext: (boardId) => ipcRenderer.invoke('get-board-context', boardId),

  // AI Plans
  saveAIPlan: (plan) => ipcRenderer.invoke('save-ai-plan', plan),
  getAIPlans: (boardId) => ipcRenderer.invoke('get-ai-plans', boardId),
  updateAIPlan: (planId, updates) => ipcRenderer.invoke('update-ai-plan', planId, updates),
  deleteAIPlan: (planId) => ipcRenderer.invoke('delete-ai-plan', planId),
});
