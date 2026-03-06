/**
 * Task Queue Service
 * Manages ordered execution of tasks based on dependencies and execution order
 */

class TaskQueueService {
  constructor(aiService) {
    this.aiService = aiService;
    this.activeQueue = null;
    this.currentTaskIndex = 0;
    this.completedTaskIds = []; // Track completed tasks for rollback
  }

  /**
   * Build execution queue from tasks
   * @param {Array} tasks - All tasks from the board
   * @param {Number} aiUserId - The user ID for AI Agent
   * @param {Array} columns - All columns from the board (to check for completed column)
   * @returns {Array} Ordered task queue
   */
  buildQueue(tasks, aiUserId, columns = []) {
    // Filter tasks assigned to AI Agent
    let aiTasks = tasks.filter(t => t.assigned_to === aiUserId);

    // Exclude tasks that are already completed or in review
    aiTasks = aiTasks.filter(t => {
      // Exclude by status
      if (t.status === 'completed') {
        return false;
      }

      // Exclude if in a "completed" or "done" column
      if (columns.length > 0) {
        const taskColumn = columns.find(c => c.id === t.column_id);
        if (taskColumn) {
          const columnTitle = taskColumn.title.toLowerCase();
          if (columnTitle.includes('done') ||
              columnTitle.includes('completed') ||
              columnTitle.includes('finish')) {
            return false;
          }
        }
      }

      return true;
    });

    if (aiTasks.length === 0) {
      return [];
    }

    // Sort by execution_order (if set) and priority
    const sortedTasks = this.topologicalSort(aiTasks);

    return sortedTasks;
  }

  /**
   * Topological sort considering dependencies and execution order
   */
  topologicalSort(tasks) {
    const result = [];
    const visited = new Set();
    const visiting = new Set();

    // Build adjacency map
    const taskMap = new Map(tasks.map(t => [t.id, t]));

    const visit = (taskId) => {
      if (visited.has(taskId)) return;
      if (visiting.has(taskId)) {
        console.warn(`Circular dependency detected involving task ${taskId}`);
        return;
      }

      const task = taskMap.get(taskId);
      if (!task) return;

      visiting.add(taskId);

      // Visit dependencies first
      if (task.depends_on && Array.isArray(task.depends_on)) {
        // Sort dependencies by their execution_order
        const sortedDeps = task.depends_on
          .map(depId => taskMap.get(depId))
          .filter(Boolean)
          .sort((a, b) => {
            const orderA = a.execution_order || 999999;
            const orderB = b.execution_order || 999999;
            return orderA - orderB;
          });

        for (const dep of sortedDeps) {
          visit(dep.id);
        }
      }

      visiting.delete(taskId);
      visited.add(taskId);
      result.push(task);
    };

    // Start with tasks that have execution_order set, then others
    const tasksWithOrder = tasks
      .filter(t => t.execution_order != null)
      .sort((a, b) => a.execution_order - b.execution_order);

    const tasksWithoutOrder = tasks
      .filter(t => t.execution_order == null)
      .sort((a, b) => {
        // Sort by priority if no execution order
        const priorityMap = { urgent: 0, high: 1, medium: 2, low: 3 };
        return priorityMap[a.priority] - priorityMap[b.priority];
      });

    const allTasks = [...tasksWithOrder, ...tasksWithoutOrder];

    for (const task of allTasks) {
      visit(task.id);
    }

    return result;
  }

  /**
   * Execute tasks in queue sequentially
   */
  async executeQueue(queue, board, aiUser, onProgress, onTaskComplete, onError) {
    this.activeQueue = queue;
    this.currentTaskIndex = 0;
    this.completedTaskIds = []; // Reset for new execution

    const results = [];

    for (let i = 0; i < queue.length; i++) {
      this.currentTaskIndex = i;
      const task = queue[i];

      try {
        if (onProgress) {
          onProgress({
            currentTask: i + 1,
            totalTasks: queue.length,
            task: task,
            status: 'starting'
          });
        }

        // Check if dependencies are completed
        if (task.depends_on && task.depends_on.length > 0) {
          const incompleteDeps = task.depends_on.filter(depId => {
            const depResult = results.find(r => r.taskId === depId);
            return !depResult || !depResult.success;
          });

          if (incompleteDeps.length > 0) {
            throw new Error(`Task ${task.id} has incomplete dependencies: ${incompleteDeps.join(', ')}`);
          }
        }

        // Execute the task
        const result = await this.aiService.executeTask(
          task,
          board.project_path,
          aiUser,
          (output) => {
            if (onProgress) {
              onProgress({
                currentTask: i + 1,
                totalTasks: queue.length,
                task: task,
                status: 'executing',
                output: output
              });
            }
          }
        );

        results.push({
          taskId: task.id,
          success: true,
          result: result
        });

        // Track completed task for potential rollback
        this.completedTaskIds.push(task.id);

        if (onTaskComplete) {
          onTaskComplete(task, result);
        }

      } catch (error) {
        console.error(`Task ${task.id} failed:`, error);

        results.push({
          taskId: task.id,
          success: false,
          error: error.message
        });

        if (onError) {
          onError(task, error);
        }

        // Stop execution on error
        break;
      }
    }

    this.activeQueue = null;
    this.currentTaskIndex = 0;

    return {
      completed: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      total: queue.length,
      results: results
    };
  }

  /**
   * Cancel the active queue and rollback changes
   */
  async cancelQueue(onOutput) {
    if (!this.activeQueue) {
      return { success: false, message: 'No active queue' };
    }

    // Cancel current task if running
    if (this.currentTaskIndex < this.activeQueue.length) {
      const currentTask = this.activeQueue[this.currentTaskIndex];
      this.aiService.cancelTask(currentTask.id);
    }

    // Rollback all completed tasks in reverse order
    if (onOutput) {
      onOutput({
        type: 'info',
        message: `\n🔄 Rolling back ${this.completedTaskIds.length} completed task(s)...\n`
      });
    }

    let totalRolledBack = 0;
    for (let i = this.completedTaskIds.length - 1; i >= 0; i--) {
      const taskId = this.completedTaskIds[i];

      if (onOutput) {
        onOutput({
          type: 'info',
          message: `↩️ Rolling back task ${taskId}...\n`
        });
      }

      const rollbackResult = await this.aiService.rollbackTask(taskId, onOutput);
      totalRolledBack += rollbackResult.rolledBack || 0;
    }

    if (onOutput) {
      onOutput({
        type: 'success',
        message: `\n✅ Rollback complete! Restored/deleted ${totalRolledBack} file(s)\n`
      });
    }

    this.activeQueue = null;
    this.currentTaskIndex = 0;
    this.completedTaskIds = [];

    return { success: true, rolledBack: totalRolledBack };
  }

  /**
   * Get current queue status
   */
  getStatus() {
    if (!this.activeQueue) {
      return { active: false };
    }

    return {
      active: true,
      currentTaskIndex: this.currentTaskIndex,
      totalTasks: this.activeQueue.length,
      currentTask: this.activeQueue[this.currentTaskIndex],
      queue: this.activeQueue.map((task, index) => ({
        id: task.id,
        title: task.title,
        execution_order: task.execution_order,
        status: index < this.currentTaskIndex ? 'completed' :
                index === this.currentTaskIndex ? 'executing' : 'pending'
      }))
    };
  }
}

module.exports = TaskQueueService;
