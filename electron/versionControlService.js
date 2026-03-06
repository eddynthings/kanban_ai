/**
 * Version Control Service
 * Manages Git operations for project boards
 */

const { exec } = require('child_process');
const { promisify } = require('util');
const path = require('path');

const execAsync = promisify(exec);

class VersionControlService {
  constructor() {
    this.projectPaths = new Map(); // boardId -> projectPath
  }

  /**
   * Initialize Git repository if not already initialized
   */
  async initRepo(projectPath) {
    try {
      await execAsync('git rev-parse --git-dir', { cwd: projectPath });
      return { success: true, message: 'Repository already initialized' };
    } catch (error) {
      // Not a git repo, initialize it
      try {
        await execAsync('git init', { cwd: projectPath });
        await execAsync('git config user.name "PM Desktop Tool"', { cwd: projectPath });
        await execAsync('git config user.email "pm@desktop.tool"', { cwd: projectPath });
        return { success: true, message: 'Repository initialized' };
      } catch (initError) {
        return { success: false, error: initError.message };
      }
    }
  }

  /**
   * Get commit history (changelog)
   */
  async getChangelog(projectPath, limit = 50) {
    try {
      const { stdout } = await execAsync(
        `git log --pretty=format:'%H|%an|%ae|%ad|%s' --date=iso -n ${limit}`,
        { cwd: projectPath }
      );

      if (!stdout.trim()) {
        return { success: true, commits: [] };
      }

      const commits = stdout.trim().split('\n').map(line => {
        const [hash, author, email, date, message] = line.split('|');
        return {
          hash,
          shortHash: hash.substring(0, 7),
          author,
          email,
          date: new Date(date),
          message
        };
      });

      return { success: true, commits };
    } catch (error) {
      return { success: false, error: error.message, commits: [] };
    }
  }

  /**
   * Get current branch
   */
  async getCurrentBranch(projectPath) {
    try {
      const { stdout } = await execAsync('git branch --show-current', { cwd: projectPath });
      return { success: true, branch: stdout.trim() };
    } catch (error) {
      return { success: false, error: error.message, branch: 'unknown' };
    }
  }

  /**
   * Get all branches
   */
  async getBranches(projectPath) {
    try {
      const { stdout } = await execAsync('git branch -a', { cwd: projectPath });
      const branches = stdout.trim().split('\n').map(b => {
        const isCurrent = b.startsWith('*');
        const name = b.replace('*', '').trim();
        return { name, current: isCurrent };
      });
      return { success: true, branches };
    } catch (error) {
      return { success: false, error: error.message, branches: [] };
    }
  }

  /**
   * Create a commit
   */
  async commit(projectPath, message, files = []) {
    try {
      // Stage files
      if (files.length > 0) {
        for (const file of files) {
          await execAsync(`git add "${file}"`, { cwd: projectPath });
        }
      } else {
        // Stage all changes
        await execAsync('git add -A', { cwd: projectPath });
      }

      // Check if there are changes to commit
      const { stdout: statusOutput } = await execAsync('git status --porcelain', { cwd: projectPath });
      if (!statusOutput.trim()) {
        return { success: false, error: 'No changes to commit' };
      }

      // Commit
      await execAsync(`git commit -m "${message}"`, { cwd: projectPath });
      
      // Get the commit hash
      const { stdout: hashOutput } = await execAsync('git rev-parse HEAD', { cwd: projectPath });
      const hash = hashOutput.trim();

      return { success: true, hash, shortHash: hash.substring(0, 7) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Rollback to a specific commit
   */
  async rollbackToCommit(projectPath, commitHash) {
    try {
      // Reset to the commit (keep working directory changes)
      await execAsync(`git reset --hard ${commitHash}`, { cwd: projectPath });
      return { success: true, message: `Rolled back to ${commitHash}` };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Create a new branch
   */
  async createBranch(projectPath, branchName) {
    try {
      await execAsync(`git checkout -b ${branchName}`, { cwd: projectPath });
      return { success: true, branch: branchName };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Switch to a branch
   */
  async switchBranch(projectPath, branchName) {
    try {
      await execAsync(`git checkout ${branchName}`, { cwd: projectPath });
      return { success: true, branch: branchName };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Get status (changed files)
   */
  async getStatus(projectPath) {
    try {
      const { stdout } = await execAsync('git status --porcelain', { cwd: projectPath });
      
      const files = stdout.trim().split('\n').filter(line => line).map(line => {
        const status = line.substring(0, 2).trim();
        const filePath = line.substring(3);
        
        let statusText = 'modified';
        if (status === 'A' || status === '??') statusText = 'added';
        if (status === 'D') statusText = 'deleted';
        if (status === 'M') statusText = 'modified';
        if (status === 'R') statusText = 'renamed';
        
        return { status: statusText, path: filePath };
      });

      return { success: true, files };
    } catch (error) {
      return { success: false, error: error.message, files: [] };
    }
  }

  /**
   * Get diff for a file or commit
   */
  async getDiff(projectPath, target = null) {
    try {
      let command = 'git diff';
      if (target) {
        command = `git show ${target}`;
      }

      const { stdout } = await execAsync(command, { cwd: projectPath });
      return { success: true, diff: stdout };
    } catch (error) {
      return { success: false, error: error.message, diff: '' };
    }
  }

  /**
   * Get detailed diff with file-level information
   */
  async getDetailedDiff(projectPath, target = null) {
    try {
      let command = 'git diff --numstat';
      if (target) {
        command = `git show ${target} --numstat`;
      }

      const { stdout: numstat } = await execAsync(command, { cwd: projectPath });

      // Get full diff
      let diffCommand = 'git diff';
      if (target) {
        diffCommand = `git show ${target}`;
      }
      const { stdout: fullDiff } = await execAsync(diffCommand, { cwd: projectPath });

      // Parse numstat to get file changes
      const files = [];
      const lines = numstat.trim().split('\n');

      for (const line of lines) {
        if (!line.trim()) continue;

        const parts = line.split('\t');
        if (parts.length >= 3) {
          const added = parts[0] === '-' ? 0 : parseInt(parts[0]);
          const deleted = parts[1] === '-' ? 0 : parseInt(parts[1]);
          const filePath = parts[2];

          // Extract diff for this specific file
          const fileRegex = new RegExp(`diff --git a/${filePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} b/${filePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([\\s\\S]*?)(?=diff --git|$)`, 'g');
          const match = fileRegex.exec(fullDiff);
          const fileDiff = match ? match[0] : '';

          // Parse line numbers from diff
          const lineChanges = this.parseLineChanges(fileDiff);

          files.push({
            path: filePath,
            added,
            deleted,
            total: added + deleted,
            diff: fileDiff,
            lineChanges
          });
        }
      }

      return { success: true, files, fullDiff };
    } catch (error) {
      return { success: false, error: error.message, files: [], fullDiff: '' };
    }
  }

  /**
   * Parse line changes from diff
   */
  parseLineChanges(diff) {
    const changes = [];
    const lines = diff.split('\n');
    let currentHunk = null;

    for (const line of lines) {
      // Parse hunk header: @@ -oldStart,oldCount +newStart,newCount @@
      const hunkMatch = line.match(/^@@ -(\d+),?(\d*) \+(\d+),?(\d*) @@/);
      if (hunkMatch) {
        currentHunk = {
          oldStart: parseInt(hunkMatch[1]),
          oldCount: hunkMatch[2] ? parseInt(hunkMatch[2]) : 1,
          newStart: parseInt(hunkMatch[3]),
          newCount: hunkMatch[4] ? parseInt(hunkMatch[4]) : 1,
          lines: []
        };
        changes.push(currentHunk);
      } else if (currentHunk && (line.startsWith('+') || line.startsWith('-') || line.startsWith(' '))) {
        currentHunk.lines.push(line);
      }
    }

    return changes;
  }

  /**
   * Get remote repository URL
   */
  async getRemoteUrl(projectPath, remote = 'origin') {
    try {
      const { stdout } = await execAsync(`git remote get-url ${remote}`, { cwd: projectPath });
      const url = stdout.trim();

      // Convert SSH to HTTPS for GitHub
      let httpsUrl = url;
      if (url.startsWith('git@github.com:')) {
        httpsUrl = url.replace('git@github.com:', 'https://github.com/').replace('.git', '');
      } else if (url.endsWith('.git')) {
        httpsUrl = url.replace('.git', '');
      }

      return { success: true, url: httpsUrl, originalUrl: url };
    } catch (error) {
      return { success: false, error: error.message, url: '', originalUrl: '' };
    }
  }

  /**
   * Get GitHub commit URL
   */
  async getCommitUrl(projectPath, commitHash) {
    const remoteResult = await this.getRemoteUrl(projectPath);
    if (!remoteResult.success) {
      return { success: false, error: remoteResult.error, url: '' };
    }

    const commitUrl = `${remoteResult.url}/commit/${commitHash}`;
    return { success: true, url: commitUrl };
  }

  /**
   * Tag a commit (for releases/deployments)
   */
  async createTag(projectPath, tagName, message = '') {
    try {
      const cmd = message 
        ? `git tag -a ${tagName} -m "${message}"`
        : `git tag ${tagName}`;
      
      await execAsync(cmd, { cwd: projectPath });
      return { success: true, tag: tagName };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Get all tags
   */
  async getTags(projectPath) {
    try {
      const { stdout } = await execAsync('git tag -l', { cwd: projectPath });
      const tags = stdout.trim().split('\n').filter(t => t);
      return { success: true, tags };
    } catch (error) {
      return { success: false, error: error.message, tags: [] };
    }
  }

  /**
   * Push to remote
   */
  async push(projectPath, remote = 'origin', branch = null) {
    try {
      const branchArg = branch || (await this.getCurrentBranch(projectPath)).branch;
      await execAsync(`git push ${remote} ${branchArg}`, { cwd: projectPath });
      return { success: true, message: `Pushed to ${remote}/${branchArg}` };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Pull from remote
   */
  async pull(projectPath, remote = 'origin', branch = null) {
    try {
      const branchArg = branch || (await this.getCurrentBranch(projectPath)).branch;
      await execAsync(`git pull ${remote} ${branchArg}`, { cwd: projectPath });
      return { success: true, message: `Pulled from ${remote}/${branchArg}` };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

module.exports = new VersionControlService();

