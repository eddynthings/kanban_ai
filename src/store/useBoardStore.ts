import { create } from 'zustand';
import { BoardState, Task, Board } from '../types';

export const useBoardStore = create<BoardState>((set, get) => ({
  boards: [],
  columns: [],
  tasks: [],
  users: [],
  selectedBoard: null,
  selectedTask: null,
  isLoading: false,
  isSidebarOpen: false, // Default to closed

  loadBoards: async () => {
    set({ isLoading: true });
    try {
      if (!window.electronAPI) {
        throw new Error('Electron API not available. Make sure the app is running in Electron.');
      }
      const allBoards = await window.electronAPI.getBoards();
      // Filter out archived boards
      const boards = allBoards.filter(b => !b.archived);
      set({ boards });

      // Try to restore last selected board from localStorage
      const lastBoardId = localStorage.getItem('lastSelectedBoardId');
      if (lastBoardId) {
        const lastBoard = boards.find(b => b.id === parseInt(lastBoardId));
        if (lastBoard) {
          get().selectBoard(lastBoard);
          return;
        }
      }

      // Auto-select first board if no last board found
      if (boards.length > 0 && !get().selectedBoard) {
        get().selectBoard(boards[0]);
      }
    } catch (error) {
      console.error('Failed to load boards:', error);
      console.error('window.electronAPI:', window.electronAPI);
    } finally {
      set({ isLoading: false });
    }
  },

  loadColumns: async (boardId: number) => {
    set({ isLoading: true });
    try {
      const columns = await window.electronAPI.getColumns(boardId);
      set({ columns });
    } catch (error) {
      console.error('Failed to load columns:', error);
    } finally {
      set({ isLoading: false });
    }
  },

  loadTasks: async (boardId: number) => {
    set({ isLoading: true });
    try {
      const tasks = await window.electronAPI.getAllTasks(boardId);
      // Parse tags if they're stored as JSON strings
      const parsedTasks = tasks.map(task => ({
        ...task,
        tags: typeof task.tags === 'string' ? JSON.parse(task.tags) : task.tags
      }));
      set({ tasks: parsedTasks });
    } catch (error) {
      console.error('Failed to load tasks:', error);
    } finally {
      set({ isLoading: false });
    }
  },

  loadUsers: async () => {
    try {
      const users = await window.electronAPI.getUsers();
      set({ users });
    } catch (error) {
      console.error('Failed to load users:', error);
    }
  },

  selectBoard: (board: Board) => {
    set({ selectedBoard: board });
    get().loadColumns(board.id);
    get().loadTasks(board.id);
    // Save to localStorage for persistence
    localStorage.setItem('lastSelectedBoardId', board.id.toString());
  },

  selectTask: (task: Task | null) => {
    set({ selectedTask: task });
  },

  createTask: async (taskData: Partial<Task>) => {
    try {
      const newTask = await window.electronAPI.createTask(taskData);
      set(state => ({
        tasks: [...state.tasks, {
          ...newTask,
          tags: typeof newTask.tags === 'string' ? JSON.parse(newTask.tags) : newTask.tags
        }]
      }));
      return newTask;
    } catch (error) {
      console.error('Failed to create task:', error);
      throw error; // Re-throw so calling code can handle it
    }
  },

  updateTask: async (id: number, updates: Partial<Task>) => {
    try {
      const updatedTask = await window.electronAPI.updateTask(id, updates);
      set(state => ({
        tasks: state.tasks.map(task =>
          task.id === id ? {
            ...updatedTask,
            tags: typeof updatedTask.tags === 'string' ? JSON.parse(updatedTask.tags) : updatedTask.tags
          } : task
        ),
        selectedTask: state.selectedTask?.id === id ? {
          ...updatedTask,
          tags: typeof updatedTask.tags === 'string' ? JSON.parse(updatedTask.tags) : updatedTask.tags
        } : state.selectedTask
      }));
    } catch (error) {
      console.error('Failed to update task:', error);
    }
  },

  deleteTask: async (id: number) => {
    try {
      await window.electronAPI.deleteTask(id);
      set(state => ({
        tasks: state.tasks.filter(task => task.id !== id),
        selectedTask: state.selectedTask?.id === id ? null : state.selectedTask
      }));
    } catch (error) {
      console.error('Failed to delete task:', error);
    }
  },

  moveTask: async (taskId: number, newColumnId: number, newPosition: number) => {
    try {
      const updatedTask = await window.electronAPI.moveTask(taskId, newColumnId, newPosition);
      set(state => ({
        tasks: state.tasks.map(task =>
          task.id === taskId ? {
            ...updatedTask,
            tags: typeof updatedTask.tags === 'string' ? JSON.parse(updatedTask.tags) : updatedTask.tags
          } : task
        )
      }));

      // Reload tasks to get correct positions
      const { selectedBoard } = get();
      if (selectedBoard) {
        get().loadTasks(selectedBoard.id);
      }
    } catch (error) {
      console.error('Failed to move task:', error);
    }
  },

  createBoard: async (name: string, description?: string, visibility?: 'private' | 'public', existingPath?: string) => {
    try {
      const newBoard = await window.electronAPI.createBoard(name, description, visibility, existingPath);
      set(state => ({
        boards: [...state.boards, newBoard]
      }));
      // Auto-select the newly created board
      get().selectBoard(newBoard);
    } catch (error) {
      console.error('Failed to create board:', error);
    }
  },

  updateBoard: async (id: number, updates: Partial<Board>) => {
    try {
      const updatedBoard = await window.electronAPI.updateBoard(id, updates);
      set(state => ({
        boards: state.boards.map(b => b.id === id ? updatedBoard : b),
        selectedBoard: state.selectedBoard?.id === id ? updatedBoard : state.selectedBoard
      }));
    } catch (error) {
      console.error('Failed to update board:', error);
    }
  },

  archiveBoard: async (id: number) => {
    try {
      await window.electronAPI.archiveBoard(id);
      set(state => ({
        boards: state.boards.filter(b => b.id !== id),
        selectedBoard: state.selectedBoard?.id === id ? null : state.selectedBoard
      }));
      // Clear localStorage if this was the last selected board
      if (get().selectedBoard?.id === id) {
        localStorage.removeItem('lastSelectedBoardId');
      }
    } catch (error) {
      console.error('Failed to archive board:', error);
    }
  },

  unarchiveBoard: async (id: number) => {
    try {
      const unarchivedBoard = await window.electronAPI.unarchiveBoard(id);
      set(state => ({
        boards: [...state.boards, unarchivedBoard]
      }));
    } catch (error) {
      console.error('Failed to unarchive board:', error);
    }
  },

  deleteBoard: async (id: number, deleteDirectory: boolean = false) => {
    try {
      await window.electronAPI.deleteBoardWithDirectory(id, deleteDirectory);
      set(state => ({
        boards: state.boards.filter(b => b.id !== id),
        selectedBoard: state.selectedBoard?.id === id ? null : state.selectedBoard
      }));
      // Clear localStorage if this was the last selected board
      if (get().selectedBoard?.id === id) {
        localStorage.removeItem('lastSelectedBoardId');
      }
    } catch (error) {
      console.error('Failed to delete board:', error);
      throw error;
    }
  },

  toggleSidebar: () => {
    set(state => ({ isSidebarOpen: !state.isSidebarOpen }));
  },

  createColumn: async (boardId: number, name: string) => {
    try {
      const newColumn = await window.electronAPI.createColumn(boardId, name);
      set(state => ({
        columns: [...state.columns, newColumn].sort((a, b) => a.position - b.position)
      }));
    } catch (error: any) {
      console.error('Failed to create column:', error);
      alert(error.message || 'Failed to create column');
    }
  },

  updateColumn: async (id: number, name: string) => {
    try {
      const updatedColumn = await window.electronAPI.updateColumn(id, name);
      set(state => ({
        columns: state.columns.map(col => col.id === id ? updatedColumn : col)
      }));
    } catch (error) {
      console.error('Failed to update column:', error);
    }
  },

  deleteColumn: async (id: number) => {
    try {
      await window.electronAPI.deleteColumn(id);
      set(state => ({
        columns: state.columns.filter(col => col.id !== id),
        tasks: state.tasks.filter(task => task.column_id !== id)
      }));
    } catch (error) {
      console.error('Failed to delete column:', error);
    }
  },
}));

// Listen for imported tasks
if (typeof window !== 'undefined' && window.electronAPI) {
  window.electronAPI.onTaskImported((task: Task) => {
    const store = useBoardStore.getState();
    store.loadTasks(store.selectedBoard!.id);
  });
}
