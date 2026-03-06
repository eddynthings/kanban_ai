const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');

const execAsync = promisify(exec);

class AIService {
  constructor() {
    this.activeTasks = new Map(); // taskId -> abort controller
    this.clients = new Map(); // userId -> Anthropic client
    this.taskFileChanges = new Map(); // taskId -> array of file changes for rollback
  }

  /**
   * Initialize Anthropic client for a specific user with their API key
   */
  initializeClient(userId, apiKey) {
    if (!apiKey) {
      throw new Error('API key is required');
    }

    const client = new Anthropic({
      apiKey: apiKey
    });

    this.clients.set(userId, client);
    console.log(`✅ Initialized AI client for user ${userId}`);
  }

  /**
   * Get or create Anthropic client for a user
   */
  getClient(userId, apiKey) {
    if (!this.clients.has(userId)) {
      if (!apiKey) {
        throw new Error(`No API key configured for user ${userId}`);
      }
      this.initializeClient(userId, apiKey);
    }
    return this.clients.get(userId);
  }

  /**
   * Execute a task using Claude API
   */
  async executeTask(task, projectPath, aiUser, onOutput) {
    const taskId = task.id;

    try {
      // Get or create client for this AI user
      const client = this.getClient(aiUser.id, aiUser.api_key);

      if (onOutput) {
        onOutput({
          type: 'info',
          message: `🤖 Starting AI execution for task: ${task.title}\n`
        });
        onOutput({
          type: 'info',
          message: `📂 Analyzing project structure...\n`
        });
      }

      // Build the prompt (now async - includes project context)
      const prompt = await this.buildTaskPrompt(task, projectPath);

      if (onOutput) {
        onOutput({
          type: 'info',
          message: `✅ Project context loaded\n`
        });
      }

      // Create abort controller for cancellation
      const abortController = new AbortController();
      this.activeTasks.set(taskId, abortController);

      // Call Claude API
      // Using Claude 3 Haiku - fastest and cheapest model for testing
      // Alternative models: 'claude-3-opus-20240229' (most capable) or 'claude-3-5-haiku-20241022' (newer)
      const response = await client.messages.create({
        model: 'claude-3-haiku-20240307',
        max_tokens: 4096, // Haiku max is 4096, Opus/Sonnet can do 8096+
        messages: [{
          role: 'user',
          content: prompt
        }]
      }, {
        signal: abortController.signal
      });

      // Extract the response text
      const outputText = response.content
        .filter(block => block.type === 'text')
        .map(block => block.text)
        .join('\n');

      if (onOutput) {
        onOutput({
          type: 'output',
          message: outputText + '\n'
        });
      }

      // Parse file changes from the AI response
      if (onOutput) {
        onOutput({
          type: 'info',
          message: '\n🔍 Parsing file changes from AI response...\n'
        });
      }

      const fileChanges = this.parseFileChanges(outputText);

      if (fileChanges.length === 0) {
        if (onOutput) {
          onOutput({
            type: 'warning',
            message: '⚠️ No file changes detected in AI response. Task completed as planning only.\n'
          });
        }
      } else {
        if (onOutput) {
          onOutput({
            type: 'info',
            message: `📝 Found ${fileChanges.length} file(s) to modify\n`
          });
        }

        // Apply the file changes
        if (onOutput) {
          onOutput({
            type: 'info',
            message: '\n🚀 Applying file changes...\n'
          });
        }

        const applyResults = await this.applyFileChanges(fileChanges, projectPath, onOutput, taskId);

        const successCount = applyResults.filter(r => r.success).length;
        const failCount = applyResults.filter(r => !r.success).length;

        if (onOutput) {
          onOutput({
            type: 'info',
            message: `\n✅ Applied ${successCount}/${fileChanges.length} file changes successfully\n`
          });

          if (failCount > 0) {
            onOutput({
              type: 'warning',
              message: `⚠️ ${failCount} file(s) failed to apply\n`
            });
          }
        }
      }

      // Clean up
      this.activeTasks.delete(taskId);

      return {
        success: true,
        output: outputText,
        fileChanges: fileChanges.length,
        fileChangeDetails: fileChanges.map(fc => ({
          path: fc.filePath,
          action: fc.action,
          fullPath: path.join(projectPath, fc.filePath)
        })),
        usage: response.usage
      };

    } catch (error) {
      this.activeTasks.delete(taskId);

      if (error.name === 'AbortError') {
        throw new Error('Task execution was cancelled');
      }

      if (onOutput) {
        onOutput({
          type: 'error',
          message: `❌ Error: ${error.message}\n`
        });
      }

      throw error;
    }
  }

  /**
   * Get project context (file tree, package.json, tech stack)
   */
  async getProjectContext(projectPath) {
    try {
      const context = {
        fileTree: '',
        techStack: '',
        packageJson: null
      };

      // Get file tree (excluding node_modules, .git, etc.)
      try {
        const { stdout } = await execAsync(
          `find . -type f -not -path "*/node_modules/*" -not -path "*/.git/*" -not -path "*/dist/*" -not -path "*/build/*" | head -100`,
          { cwd: projectPath, timeout: 5000 }
        );
        context.fileTree = stdout.trim();
      } catch (error) {
        console.warn('Could not get file tree:', error.message);
      }

      // Read package.json to understand tech stack
      try {
        const packageJsonPath = path.join(projectPath, 'package.json');
        const packageJsonContent = await fs.readFile(packageJsonPath, 'utf8');
        context.packageJson = JSON.parse(packageJsonContent);

        // Extract tech stack info
        const deps = { ...context.packageJson.dependencies, ...context.packageJson.devDependencies };
        const techStack = [];

        if (deps['react']) techStack.push('React');
        if (deps['electron']) techStack.push('Electron');
        if (deps['typescript']) techStack.push('TypeScript');
        if (deps['vue']) techStack.push('Vue');
        if (deps['angular']) techStack.push('Angular');
        if (deps['express']) techStack.push('Express');
        if (deps['next']) techStack.push('Next.js');

        context.techStack = techStack.join(', ');
      } catch (error) {
        console.warn('Could not read package.json:', error.message);
      }

      return context;
    } catch (error) {
      console.error('Error getting project context:', error);
      return { fileTree: '', techStack: '', packageJson: null };
    }
  }

  /**
   * Build a prompt for EXECUTING an existing implementation plan
   * The task description should already contain the plan from the Magic Button
   */
  async buildTaskPrompt(task, projectPath) {
    let prompt = `You are an expert software engineer executing an implementation plan.\n\n`;

    if (!task.description || task.description.trim().length === 0) {
      throw new Error('Task description is empty. Please use the Magic Button to generate an implementation plan first.');
    }

    // Get project context
    const context = await this.getProjectContext(projectPath);

    prompt += `## Project Information:\n\n`;
    prompt += `**Path:** ${projectPath}\n`;
    if (context.techStack) {
      prompt += `**Tech Stack:** ${context.techStack}\n`;
    }
    if (context.packageJson?.name) {
      prompt += `**Project:** ${context.packageJson.name}\n`;
    }
    prompt += `\n`;

    if (context.fileTree) {
      prompt += `## Existing Project Structure (first 100 files):\n\`\`\`\n${context.fileTree}\n\`\`\`\n\n`;
    }

    prompt += `## Task: ${task.title}\n\n`;
    prompt += `## Implementation Plan (from task description):\n\n`;
    prompt += task.description + '\n\n';

    prompt += `## Your Mission:\n`;
    prompt += `Execute the implementation plan above by providing the EXACT code for each file.\n`;
    prompt += `IMPORTANT: Use the project's existing tech stack (${context.techStack || 'see file tree above'}).\n`;
    prompt += `Match the existing code style and file structure shown above.\n\n`;

    prompt += `## CRITICAL Output Format:\n`;
    prompt += `You MUST use this exact format for each file:\n\n`;
    prompt += `#### File: path/to/file.ext\n`;
    prompt += `**Action:** CREATE\n`;
    prompt += `**Reason:** Brief explanation\n\n`;
    prompt += `\`\`\`language\n`;
    prompt += `[Complete file content here]\n`;
    prompt += `\`\`\`\n\n`;

    prompt += `IMPORTANT:\n`;
    prompt += `- Use EXACTLY the format above (#### File:, **Action:**, code block)\n`;
    prompt += `- Provide COMPLETE, working code for each file\n`;
    prompt += `- Use the CORRECT tech stack: ${context.techStack || 'match existing files'}\n`;
    prompt += `- Follow the existing project structure\n`;
    prompt += `- Use CREATE for new files, MODIFY for existing files\n`;
    prompt += `- Include ALL necessary imports, functions, and logic\n`;
    prompt += `- Make sure code is production-ready\n`;

    return prompt;
  }

  /**
   * Cancel a running task
   */
  async cancelTask(taskId) {
    const abortController = this.activeTasks.get(taskId);
    if (abortController) {
      abortController.abort();
      this.activeTasks.delete(taskId);
      return { success: true, message: 'Task cancelled' };
    }
    return { success: false, message: 'Task not found or already completed' };
  }

  /**
   * Get list of active task IDs
   */
  getActiveTasks() {
    return Array.from(this.activeTasks.keys());
  }

  /**
   * Check if service is ready (has at least one configured client)
   */
  isReady() {
    return this.clients.size > 0;
  }

  /**
   * Parse AI response to extract file changes
   * Looks for markdown code blocks with file paths
   */
  parseFileChanges(aiResponse) {
    const fileChanges = [];

    // Match patterns like:
    // #### File: path/to/file.ext
    // **Action:** CREATE
    // **Reason:** ...
    // ```language
    // code here
    // ```

    // More flexible regex that handles multiple lines between File and code block
    const fileBlockRegex = /####\s*File:\s*(.+?)\n[\s\S]*?\*\*Action:\*\*\s*(CREATE|MODIFY)[\s\S]*?```(\w+)?\n([\s\S]*?)```/gi;

    let match;
    while ((match = fileBlockRegex.exec(aiResponse)) !== null) {
      const filePath = match[1].trim();
      const action = match[2].trim();
      const content = match[4].trim();

      fileChanges.push({
        filePath,
        action,
        content
      });
    }

    // Fallback: Look for any code blocks with file paths mentioned before them
    if (fileChanges.length === 0) {
      const simpleBlockRegex = /(?:File|Path):\s*`?([^\n`]+)`?[\s\S]*?```(\w+)?\n([\s\S]*?)```/gi;
      while ((match = simpleBlockRegex.exec(aiResponse)) !== null) {
        fileChanges.push({
          filePath: match[1].trim(),
          action: 'MODIFY',
          content: match[3].trim()
        });
      }
    }

    return fileChanges;
  }

  /**
   * Apply file changes to the project (with backup for rollback)
   */
  async applyFileChanges(fileChanges, projectPath, onOutput, taskId = null) {
    const results = [];
    const backups = []; // Store backups for rollback

    for (const change of fileChanges) {
      try {
        const fullPath = path.join(projectPath, change.filePath);
        const dir = path.dirname(fullPath);

        // Backup existing file if it exists (for rollback)
        let backup = null;
        try {
          const existingContent = await fs.readFile(fullPath, 'utf8');
          backup = {
            filePath: change.filePath,
            fullPath: fullPath,
            existed: true,
            content: existingContent
          };
        } catch (error) {
          // File doesn't exist - mark for deletion on rollback
          backup = {
            filePath: change.filePath,
            fullPath: fullPath,
            existed: false
          };
        }
        backups.push(backup);

        // Create directory if it doesn't exist
        await fs.mkdir(dir, { recursive: true });

        // Write the file
        await fs.writeFile(fullPath, change.content, 'utf8');

        if (onOutput) {
          onOutput({
            type: 'info',
            message: `✅ ${change.action}: ${change.filePath}\n`
          });
        }

        results.push({
          success: true,
          filePath: change.filePath,
          action: change.action
        });

      } catch (error) {
        if (onOutput) {
          onOutput({
            type: 'error',
            message: `❌ Failed to ${change.action} ${change.filePath}: ${error.message}\n`
          });
        }

        results.push({
          success: false,
          filePath: change.filePath,
          action: change.action,
          error: error.message
        });
      }
    }

    // Store backups for rollback if taskId provided
    if (taskId) {
      this.taskFileChanges.set(taskId, backups);
    }

    return results;
  }

  /**
   * Rollback file changes for a task
   */
  async rollbackTask(taskId, onOutput) {
    const backups = this.taskFileChanges.get(taskId);

    if (!backups || backups.length === 0) {
      if (onOutput) {
        onOutput({
          type: 'warning',
          message: '⚠️ No file changes to rollback\n'
        });
      }
      return { success: true, rolledBack: 0 };
    }

    let rolledBack = 0;

    for (const backup of backups) {
      try {
        if (backup.existed) {
          // Restore original content
          await fs.writeFile(backup.fullPath, backup.content, 'utf8');
          if (onOutput) {
            onOutput({
              type: 'info',
              message: `↩️ Restored: ${backup.filePath}\n`
            });
          }
        } else {
          // Delete file that was created
          await fs.unlink(backup.fullPath);
          if (onOutput) {
            onOutput({
              type: 'info',
              message: `🗑️ Deleted: ${backup.filePath}\n`
            });
          }
        }
        rolledBack++;
      } catch (error) {
        if (onOutput) {
          onOutput({
            type: 'error',
            message: `❌ Failed to rollback ${backup.filePath}: ${error.message}\n`
          });
        }
      }
    }

    // Clean up backups
    this.taskFileChanges.delete(taskId);

    return { success: true, rolledBack };
  }
}

// Export singleton instance
module.exports = new AIService();
