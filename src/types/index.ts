export type UserRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface AppSettings {
  projects_root_path?: string; // Root directory for all projects
  auto_create_project_dirs?: boolean; // Auto-create directories for new boards
  default_project_structure?: string; // Template for new projects
}

export interface User {
  id: number;
  name: string;
  email: string;
  type: 'human' | 'ai';
  avatar?: string;
  api_key?: string; // Only for AI users
  role?: UserRole; // Global role
  created_at: string;
}

export interface BoardPermission {
  board_id: number;
  user_id: number;
  role: UserRole;
  granted_at: string;
  granted_by: number;
}

export interface AIPlan {
  id: number;
  board_id: number;
  user_input: string; // What the user asked for
  analysis?: {
    project_type: string;
    target_market: string;
    key_challenges: string[];
    success_metrics: string[];
  };
  tasks: AIGeneratedTask[]; // All tasks from this plan
  created_task_ids: number[]; // Which tasks were actually created on the board
  created_at: string;
}

export interface AIGeneratedTask {
  title: string;
  description: string;
  category?: string;
  column: string;
  priority: string;
  execution_order: number;
  depends_on?: string[];
  tags?: string[];
  estimated_hours?: number;
  fingerprint: string; // Unique identifier to prevent duplicates
}

export interface BoardContext {
  project_theme?: string; // Overall project vision/theme
  task_fingerprints?: string[]; // Hash of task titles to prevent duplicates
  rules?: string[]; // Custom rules/guidelines for AI behavior
  user_guidelines?: string; // Global behavioral instructions
  tools?: BoardTool[]; // Configured tools and integrations
  secrets?: BoardSecret[]; // Encrypted credentials
  mcp_servers?: MCPServer[]; // Model Context Protocol servers
}

export interface BoardTool {
  id: string;
  name: string;
  type: 'github' | 'linear' | 'notion' | 'jira' | 'stripe' | 'custom';
  enabled: boolean;
  config: Record<string, any>;
}

export interface BoardSecret {
  id: string;
  name: string;
  type: 'api_key' | 'password' | 'token' | 'env_var';
  encrypted_value: string; // Encrypted, never exposed to frontend
  description?: string;
}

export interface MCPServer {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  config?: Record<string, any>;
}

export interface Board {
  id: number;
  name: string;
  description?: string;
  visibility: 'private' | 'public';
  created_by: number; // User ID
  project_path?: string; // Local filesystem path for this project
  archived?: boolean; // Whether board is archived
  archived_at?: string; // When board was archived
  position?: number; // Order position in sidebar
  context?: BoardContext; // Rich context and configuration
  created_at: string;
  updated_at: string;
}

export interface Column {
  id: number;
  board_id: number;
  name: string;
  position: number;
  created_at: string;
}

export interface TaskAttachment {
  id: string;
  filename: string;
  filepath: string;
  type: 'image' | 'file';
  size: number;
  uploaded_at: string;
}

export interface Task {
  id: number;
  column_id: number;
  title: string;
  description?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  tags: string[];
  attachments?: TaskAttachment[];
  assigned_to?: number; // User ID
  depends_on?: number[]; // Array of task IDs this task depends on
  blocked_by?: number[]; // Array of task IDs blocking this task
  position: number;
  status?: 'pending' | 'in_progress' | 'completed' | 'blocked';
  execution_order?: number; // Computed order for AI execution
  start_date?: string; // ISO date string for Gantt chart
  due_date?: string; // ISO date string for Gantt chart
  estimated_hours?: number; // Estimated hours for completion
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface TaskHistory {
  id: number;
  task_id: number;
  action: string;
  details?: string;
  created_at: string;
}

export interface BoardState {
  boards: Board[];
  columns: Column[];
  tasks: Task[];
  users: User[];
  selectedBoard: Board | null;
  selectedTask: Task | null;
  isLoading: boolean;
  isSidebarOpen: boolean;

  // Actions
  loadBoards: () => Promise<void>;
  loadColumns: (boardId: number) => Promise<void>;
  loadTasks: (boardId: number) => Promise<void>;
  loadUsers: () => Promise<void>;
  selectBoard: (board: Board) => void;
  selectTask: (task: Task | null) => void;
  createTask: (task: Partial<Task>) => Promise<void>;
  updateTask: (id: number, updates: Partial<Task>) => Promise<void>;
  deleteTask: (id: number) => Promise<void>;
  moveTask: (taskId: number, newColumnId: number, newPosition: number) => Promise<void>;
  createBoard: (name: string, description?: string, visibility?: 'private' | 'public', existingPath?: string) => Promise<void>;
  updateBoard: (id: number, updates: Partial<Board>) => Promise<void>;
  archiveBoard: (id: number) => Promise<void>;
  unarchiveBoard: (id: number) => Promise<void>;
  deleteBoard: (id: number, deleteDirectory?: boolean) => Promise<void>;
  createColumn: (boardId: number, name: string) => Promise<void>;
  updateColumn: (id: number, name: string) => Promise<void>;
  deleteColumn: (id: number) => Promise<void>;
  toggleSidebar: () => void;
}

declare global {
  interface Window {
    electronAPI: {
      getBoards: () => Promise<Board[]>;
      getColumns: (boardId: number) => Promise<Column[]>;
      getTasks: (columnId: number) => Promise<Task[]>;
      getAllTasks: (boardId: number) => Promise<Task[]>;
      createTask: (task: Partial<Task>) => Promise<Task>;
      updateTask: (id: number, updates: Partial<Task>) => Promise<Task>;
      deleteTask: (id: number) => Promise<{ success: boolean }>;
      moveTask: (taskId: number, newColumnId: number, newPosition: number) => Promise<Task>;
      getTaskHistory: (taskId: number) => Promise<TaskHistory[]>;
      getWatchPath: () => Promise<string>;
      onTaskImported: (callback: (task: Task) => void) => void;
      uploadFile: (taskId: number, filePath: string) => Promise<TaskAttachment>;
      deleteAttachment: (taskId: number, attachmentId: string) => Promise<void>;
      getAttachmentPath: (attachment: TaskAttachment) => string;
      improveTaskDescription: (description: string, taskContext?: { title?: string; priority?: string; tags?: string[] }) => Promise<string>;
      createBoard: (name: string, description?: string, visibility?: 'private' | 'public', existingPath?: string) => Promise<Board>;
      updateBoard: (id: number, updates: Partial<Board>) => Promise<Board>;
      archiveBoard: (id: number) => Promise<{ success: boolean }>;
      unarchiveBoard: (id: number) => Promise<Board>;
      getArchivedBoards: () => Promise<Board[]>;
      deleteBoard: (id: number) => Promise<{ success: boolean }>;
      getCurrentUser: () => Promise<User>;
      getUsers: () => Promise<User[]>;
      createUser: (user: Partial<User>) => Promise<User>;
      createColumn: (boardId: number, name: string) => Promise<Column>;
      updateColumn: (id: number, name: string) => Promise<Column>;
      deleteColumn: (id: number) => Promise<{ success: boolean }>;
      getSettings: () => Promise<AppSettings>;
      updateSettings: (settings: Partial<AppSettings>) => Promise<AppSettings>;
      selectDirectory: () => Promise<string | null>;
      updateBoardPath: (boardId: number, path: string) => Promise<Board>;
      executeTaskWithAI: (taskId: number, boardId: number) => Promise<{ success: boolean; output: string; taskId: number }>;
      cancelTaskExecution: (taskId: number) => Promise<{ success: boolean }>;
      getActiveAITasks: () => Promise<number[]>;
      onAITaskOutput: (callback: (data: { type: string; message: string; taskId: number }) => void) => void;
      executeBoardWithAI: (boardId: number) => Promise<{ completed: number; failed: number; total: number; results: any[] }>;
      cancelBoardExecution: () => Promise<{ success: boolean }>;
      getBoardExecutionStatus: () => Promise<{ active: boolean; currentTaskIndex?: number; totalTasks?: number; currentTask?: any }>;
      onBoardExecutionQueue: (callback: (data: { queue: any[]; total: number }) => void) => void;
      onBoardExecutionProgress: (callback: (data: any) => void) => void;
      getOrCreateDependencyGraph: (taskIds: number[]) => Promise<DependencyGraph>;
      updateDependencyGraph: (graphId: number, orderedTaskIds: number[]) => Promise<DependencyGraph>;
      addTaskToGraph: (graphId: number, taskId: number) => Promise<DependencyGraph>;
      removeTaskFromGraph: (graphId: number, taskId: number) => Promise<DependencyGraph | null>;
      getTaskDependencyGraph: (taskId: number) => Promise<DependencyGraph | null>;
      scanCodebase: (boardId: number, options?: { includeTechnical?: boolean; includeCompetitive?: boolean; includeReddit?: boolean }) => Promise<CodebaseScanResult>;
      createTasksFromRecommendations: (boardId: number, recommendations: TaskRecommendation[]) => Promise<Task[]>;
      onCodebaseScanProgress: (callback: (data: { type: string; message: string }) => void) => void;
      openInVSCode: (filePath: string) => Promise<{ success: boolean; fallback?: boolean }>;

      // Version Control
      vcInitRepo: (boardId: number) => Promise<{ success: boolean; message?: string; error?: string }>;
      vcGetChangelog: (boardId: number, limit?: number) => Promise<{ success: boolean; commits: any[]; error?: string }>;
      vcGetStatus: (boardId: number) => Promise<{ success: boolean; files: any[]; error?: string }>;
      vcCommit: (boardId: number, message: string, files?: string[]) => Promise<{ success: boolean; hash?: string; shortHash?: string; error?: string }>;
      vcRollback: (boardId: number, commitHash: string) => Promise<{ success: boolean; message?: string; error?: string }>;
      vcGetBranches: (boardId: number) => Promise<{ success: boolean; branches: any[]; error?: string }>;
      vcCreateBranch: (boardId: number, branchName: string) => Promise<{ success: boolean; branch?: string; error?: string }>;
      vcSwitchBranch: (boardId: number, branchName: string) => Promise<{ success: boolean; branch?: string; error?: string }>;
      vcCreateTag: (boardId: number, tagName: string, message?: string) => Promise<{ success: boolean; tag?: string; error?: string }>;
      vcPush: (boardId: number, remote?: string, branch?: string) => Promise<{ success: boolean; message?: string; error?: string }>;
      vcGetDetailedDiff: (boardId: number, target?: string) => Promise<{ success: boolean; files: any[]; fullDiff: string; error?: string }>;
      vcGetRemoteUrl: (boardId: number, remote?: string) => Promise<{ success: boolean; url: string; originalUrl: string; error?: string }>;
      vcGetCommitUrl: (boardId: number, commitHash: string) => Promise<{ success: boolean; url: string; error?: string }>;
      vcOpenDiffInVSCode: (filePath: string, commitHash?: string) => Promise<{ success: boolean; error?: string }>;

      // Board Permissions
      getBoardPermissions: (boardId: number) => Promise<(BoardPermission & { user: User })[]>;
      removeBoardPermission: (boardId: number, userId: number) => Promise<{ success: boolean }>;
      deleteBoardWithDirectory: (boardId: number, deleteDirectory: boolean) => Promise<{ success: boolean }>;
      reorderBoards: (boardIds: number[]) => Promise<{ success: boolean }>;
      updateBoardContext: (boardId: number, context: Partial<BoardContext>) => Promise<{ success: boolean }>;
      getBoardContext: (boardId: number) => Promise<BoardContext | null>;

      // AI Plans
      saveAIPlan: (plan: Omit<AIPlan, 'id' | 'created_at'>) => Promise<AIPlan>;
      getAIPlans: (boardId: number) => Promise<AIPlan[]>;
      updateAIPlan: (planId: number, updates: Partial<AIPlan>) => Promise<AIPlan>;
      deleteAIPlan: (planId: number) => Promise<{ success: boolean }>;
    };
  }
}

export interface DependencyGraph {
  id: number;
  task_ids: number[];
  ordered_task_ids: number[];
  created_at: string;
  updated_at: string;
}

export interface TaskRecommendation {
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  tags: string[];
  category: string;
  complexity?: string;
}

export interface CodebaseAnalysis {
  projectPath: string;
  fileCount: number;
  categories: {
    source: number;
    config: number;
    documentation: number;
    tests: number;
    other: number;
  };
  technologies: string[];
}

export interface CodebaseScanResult {
  analysis: CodebaseAnalysis;
  recommendations: TaskRecommendation[];
  scannedAt: string;
}
