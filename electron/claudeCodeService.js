const { exec, spawn } = require('child_process');
const { promisify } = require('util');
const path = require('path');

const execAsync = promisify(exec);

class ClaudeCodeService {
  constructor() {
    this.isInstalled = false;
    this.isNpmInstalled = false;
    this.claudeCodePath = null;
    this.activeProcesses = new Map(); // taskId -> process
  }

  /**
   * Check if npm is installed on the system
   */
  async checkNpmInstalled() {
    try {
      await execAsync('npm --version');
      this.isNpmInstalled = true;
      return true;
    } catch (error) {
      this.isNpmInstalled = false;
      return false;
    }
  }

  /**
   * Check if Claude Code is installed
   */
  async checkClaudeCodeInstalled() {
    try {
      // Try to run npx @anthropic-ai/claude-code --version
      const { stdout } = await execAsync('npx @anthropic-ai/claude-code --version');
      this.isInstalled = true;
      return {
        installed: true,
        version: stdout.trim()
      };
    } catch (error) {
      this.isInstalled = false;
      return {
        installed: false,
        error: error.message
      };
    }
  }

  /**
   * Install Claude Code globally
   */
  async installClaudeCode(onProgress) {
    if (!this.isNpmInstalled) {
      throw new Error('npm is not installed. Please install Node.js and npm first.');
    }

    return new Promise((resolve, reject) => {
      const process = spawn('npm', ['install', '-g', '@anthropic-ai/claude-code'], {
        shell: true
      });

      let output = '';
      let errorOutput = '';

      process.stdout.on('data', (data) => {
        const message = data.toString();
        output += message;
        if (onProgress) {
          onProgress({ type: 'stdout', message });
        }
      });

      process.stderr.on('data', (data) => {
        const message = data.toString();
        errorOutput += message;
        if (onProgress) {
          onProgress({ type: 'stderr', message });
        }
      });

      process.on('close', (code) => {
        if (code === 0) {
          this.isInstalled = true;
          resolve({
            success: true,
            output
          });
        } else {
          reject(new Error(`Installation failed with code ${code}: ${errorOutput}`));
        }
      });

      process.on('error', (error) => {
        reject(error);
      });
    });
  }

  /**
   * Execute a task using Claude Code CLI
   * @param {Object} task - Task object with title, description, etc.
   * @param {string} projectPath - Path to the project directory
   * @param {Function} onOutput - Callback for output updates
   */
  async executeTask(task, projectPath, onOutput) {
    if (!this.isInstalled) {
      throw new Error('Claude Code is not installed');
    }

    if (!projectPath) {
      throw new Error('No project path assigned to this board');
    }

    // Build the prompt for Claude Code
    const prompt = this.buildTaskPrompt(task);

    return new Promise((resolve, reject) => {
      console.log('🚀 Executing Claude Code with prompt:', prompt.substring(0, 200) + '...');
      console.log('📂 Working directory:', projectPath);

      // Execute Claude Code in the project directory in non-interactive mode
      const process = spawn('npx', [
        '@anthropic-ai/claude-code',
        '--print',                    // Non-interactive mode
        '--output-format', 'text',    // Text output
        '--dangerously-skip-permissions', // Skip permission dialogs for automation
        prompt                         // The prompt as an argument
      ], {
        cwd: projectPath,
        shell: true,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      console.log('✅ Claude Code process spawned, PID:', process.pid);

      // Store the process for potential cancellation
      this.activeProcesses.set(task.id, process);

      let output = '';
      let errorOutput = '';

      process.stdout.on('data', (data) => {
        const message = data.toString();
        console.log('📤 Claude Code stdout:', message);
        output += message;
        if (onOutput) {
          onOutput({ type: 'stdout', message, taskId: task.id });
        }
      });

      process.stderr.on('data', (data) => {
        const message = data.toString();
        console.log('⚠️ Claude Code stderr:', message);
        errorOutput += message;
        if (onOutput) {
          onOutput({ type: 'stderr', message, taskId: task.id });
        }
      });

      process.on('close', (code) => {
        this.activeProcesses.delete(task.id);

        if (code === 0) {
          resolve({
            success: true,
            output,
            taskId: task.id
          });
        } else {
          reject(new Error(`Task execution failed with code ${code}: ${errorOutput}`));
        }
      });

      process.on('error', (error) => {
        this.activeProcesses.delete(task.id);
        reject(error);
      });
    });
  }

  /**
   * Build a prompt for Claude Code from a task
   */
  buildTaskPrompt(task) {
    let prompt = `# Task: ${task.title}\n\n`;

    if (task.description) {
      prompt += `${task.description}\n\n`;
    }

    if (task.priority) {
      prompt += `Priority: ${task.priority}\n\n`;
    }

    if (task.tags && task.tags.length > 0) {
      prompt += `Tags: ${task.tags.join(', ')}\n\n`;
    }

    if (task.depends_on && task.depends_on.length > 0) {
      prompt += `Note: This task depends on the completion of task IDs: ${task.depends_on.join(', ')}\n\n`;
    }

    prompt += 'Please complete this task following the description above.';

    return prompt;
  }

  /**
   * Cancel a running task
   */
  cancelTask(taskId) {
    const process = this.activeProcesses.get(taskId);
    if (process) {
      process.kill('SIGTERM');
      this.activeProcesses.delete(taskId);
      return true;
    }
    return false;
  }

  /**
   * Get the status of all active tasks
   */
  getActiveTasks() {
    return Array.from(this.activeProcesses.keys());
  }

  /**
   * Check system requirements
   */
  async checkSystemRequirements() {
    const npmInstalled = await this.checkNpmInstalled();
    const claudeCodeStatus = await this.checkClaudeCodeInstalled();

    return {
      npm: {
        installed: npmInstalled
      },
      claudeCode: {
        installed: claudeCodeStatus.installed,
        version: claudeCodeStatus.version || null
      },
      ready: npmInstalled && claudeCodeStatus.installed
    };
  }
}

module.exports = ClaudeCodeService;
