const fs = require('fs');
const path = require('path');

class CodebaseScanner {
  constructor(claudeService, redditService = null, competitiveAnalyzer = null) {
    this.claudeService = claudeService;
    this.redditService = redditService;
    this.competitiveAnalyzer = competitiveAnalyzer;
    this.ignorePatterns = [
      'node_modules',
      '.git',
      'dist',
      'build',
      '.next',
      'coverage',
      '.DS_Store',
      '*.log',
      'package-lock.json',
      'yarn.lock',
      '.env',
      '.env.local'
    ];
  }

  /**
   * Check if a path should be ignored
   */
  shouldIgnore(filePath, fileName) {
    return this.ignorePatterns.some(pattern => {
      if (pattern.includes('*')) {
        const regex = new RegExp(pattern.replace('*', '.*'));
        return regex.test(fileName);
      }
      return filePath.includes(pattern) || fileName === pattern;
    });
  }

  /**
   * Recursively scan directory and collect file information
   */
  scanDirectory(dirPath, maxDepth = 5, currentDepth = 0) {
    if (currentDepth >= maxDepth) return [];

    const files = [];
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        if (this.shouldIgnore(fullPath, entry.name)) continue;

        if (entry.isDirectory()) {
          files.push(...this.scanDirectory(fullPath, maxDepth, currentDepth + 1));
        } else if (entry.isFile()) {
          const stats = fs.statSync(fullPath);
          const ext = path.extname(entry.name);

          files.push({
            path: fullPath,
            name: entry.name,
            size: stats.size,
            extension: ext,
            modified: stats.mtime,
            relativePath: path.relative(dirPath, fullPath)
          });
        }
      }
    } catch (error) {
      console.error(`Error scanning directory ${dirPath}:`, error);
    }

    return files;
  }

  /**
   * Categorize files by type
   */
  categorizeFiles(files) {
    const categories = {
      source: [],
      config: [],
      documentation: [],
      tests: [],
      assets: [],
      other: []
    };

    const sourceExts = ['.js', '.jsx', '.ts', '.tsx', '.py', '.java', '.go', '.rs', '.c', '.cpp', '.rb', '.php'];
    const configExts = ['.json', '.yaml', '.yml', '.toml', '.ini', '.conf'];
    const configFiles = ['package.json', 'tsconfig.json', 'webpack.config.js', 'vite.config.js', 'Dockerfile', 'docker-compose.yml'];
    const docExts = ['.md', '.txt', '.rst'];
    const testPatterns = ['test', 'spec', '__tests__'];

    for (const file of files) {
      if (testPatterns.some(pattern => file.path.toLowerCase().includes(pattern))) {
        categories.tests.push(file);
      } else if (configFiles.some(cf => file.name === cf) || configExts.includes(file.extension)) {
        categories.config.push(file);
      } else if (sourceExts.includes(file.extension)) {
        categories.source.push(file);
      } else if (docExts.includes(file.extension)) {
        categories.documentation.push(file);
      } else {
        categories.other.push(file);
      }
    }

    return categories;
  }

  /**
   * Read file content (with size limit)
   */
  readFileContent(filePath, maxSize = 100000) {
    try {
      const stats = fs.statSync(filePath);
      if (stats.size > maxSize) {
        return `[File too large: ${stats.size} bytes]`;
      }
      return fs.readFileSync(filePath, 'utf-8');
    } catch (error) {
      return `[Error reading file: ${error.message}]`;
    }
  }

  /**
   * Analyze codebase structure and generate summary
   */
  analyzeCodebase(projectPath) {
    const files = this.scanDirectory(projectPath);
    const categorized = this.categorizeFiles(files);

    // Read important files
    const packageJsonPath = path.join(projectPath, 'package.json');
    const readmePath = path.join(projectPath, 'README.md');

    let packageJson = null;
    let readme = null;

    if (fs.existsSync(packageJsonPath)) {
      try {
        packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      } catch (error) {
        console.error('Error reading package.json:', error);
      }
    }

    if (fs.existsSync(readmePath)) {
      readme = this.readFileContent(readmePath);
    }

    // Sample source files for analysis
    const sampleSourceFiles = categorized.source
      .sort((a, b) => b.size - a.size)
      .slice(0, 10)
      .map(file => ({
        path: file.relativePath,
        content: this.readFileContent(file.path, 50000)
      }));

    return {
      projectPath,
      fileCount: files.length,
      categories: {
        source: categorized.source.length,
        config: categorized.config.length,
        documentation: categorized.documentation.length,
        tests: categorized.tests.length,
        other: categorized.other.length
      },
      packageJson,
      readme,
      sampleFiles: sampleSourceFiles,
      technologies: this.detectTechnologies(packageJson, categorized)
    };
  }

  /**
   * Detect technologies used in the project
   */
  detectTechnologies(packageJson, categorizedFiles) {
    const technologies = [];

    if (packageJson) {
      const allDeps = {
        ...packageJson.dependencies,
        ...packageJson.devDependencies
      };

      // Frontend frameworks
      if (allDeps.react) technologies.push('React');
      if (allDeps.vue) technologies.push('Vue');
      if (allDeps.angular) technologies.push('Angular');
      if (allDeps.svelte) technologies.push('Svelte');

      // Backend frameworks
      if (allDeps.express) technologies.push('Express');
      if (allDeps.fastify) technologies.push('Fastify');
      if (allDeps.nestjs) technologies.push('NestJS');

      // Build tools
      if (allDeps.webpack) technologies.push('Webpack');
      if (allDeps.vite) technologies.push('Vite');
      if (allDeps.rollup) technologies.push('Rollup');

      // Desktop
      if (allDeps.electron) technologies.push('Electron');
      if (allDeps.tauri) technologies.push('Tauri');

      // State management
      if (allDeps.redux) technologies.push('Redux');
      if (allDeps.zustand) technologies.push('Zustand');
      if (allDeps.mobx) technologies.push('MobX');

      // TypeScript
      if (allDeps.typescript) technologies.push('TypeScript');

      // Testing
      if (allDeps.jest) technologies.push('Jest');
      if (allDeps.vitest) technologies.push('Vitest');
      if (allDeps.playwright) technologies.push('Playwright');
      if (allDeps.cypress) technologies.push('Cypress');
    }

    // Detect by file extensions
    if (categorizedFiles.source.some(f => f.extension === '.py')) {
      technologies.push('Python');
    }
    if (categorizedFiles.source.some(f => f.extension === '.go')) {
      technologies.push('Go');
    }
    if (categorizedFiles.source.some(f => f.extension === '.rs')) {
      technologies.push('Rust');
    }

    return technologies;
  }

  /**
   * Generate recommendations using Claude AI
   */
  async generateRecommendations(analysis, boardId) {
    if (!this.claudeService || !this.claudeService.isAvailable()) {
      throw new Error('Claude AI service not available. Please configure API key in settings.');
    }

    const prompt = `You are a senior software architect reviewing a codebase. Analyze the project and generate task recommendations.

PROJECT ANALYSIS:
- Total Files: ${analysis.fileCount}
- Source Files: ${analysis.categories.source}
- Config Files: ${analysis.categories.config}
- Test Files: ${analysis.categories.tests}
- Documentation Files: ${analysis.categories.documentation}
- Technologies: ${analysis.technologies.join(', ')}

${analysis.packageJson ? `PACKAGE.JSON:
${JSON.stringify(analysis.packageJson, null, 2).substring(0, 2000)}
` : ''}

${analysis.readme ? `README:
${analysis.readme.substring(0, 1000)}
` : ''}

SAMPLE SOURCE FILES:
${analysis.sampleFiles.map(f => `
File: ${f.path}
${f.content.substring(0, 1000)}
`).join('\n---\n')}

Generate 10-15 specific, actionable task recommendations in these categories:
- Code Quality & Refactoring
- Infrastructure & DevOps
- Testing & Quality Assurance
- Performance Optimization
- Security Improvements
- Documentation
- Automation
- Architecture Improvements

CRITICAL: You MUST respond with ONLY valid JSON. No explanations, no markdown, no additional text.

Return a JSON array with this exact structure:
[
  {
    "title": "Task title here (under 80 chars)",
    "description": "Detailed description with WHY and HOW",
    "priority": "medium",
    "complexity": "moderate",
    "tags": ["tag1", "tag2"],
    "category": "Code Quality"
  }
]

Priority must be one of: low, medium, high, urgent
Return ONLY the JSON array, nothing else.`;

    try {
      // Use a higher max_tokens since we need JSON output with multiple recommendations
      const response = await this.claudeService.generate(prompt, 4096, 0.3);

      // Extract JSON from response (Claude might wrap it in markdown code blocks or add text)
      let jsonText = response.trim();

      // Remove markdown code blocks
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.replace(/^```json\n?/, '').replace(/\n?```$/, '');
      } else if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/^```\n?/, '').replace(/\n?```$/, '');
      }

      // Try to extract JSON array if there's extra text
      const arrayMatch = jsonText.match(/\[[\s\S]*\]/);
      if (arrayMatch) {
        jsonText = arrayMatch[0];
      }

      const recommendations = JSON.parse(jsonText);

      // Validate that it's an array
      if (!Array.isArray(recommendations)) {
        console.error('Response is not an array:', recommendations);
        throw new Error('AI response was not in the expected array format');
      }

      // Validate and normalize recommendations
      return recommendations.map(rec => ({
        title: rec.title || 'Untitled Task',
        description: rec.description || '',
        priority: ['low', 'medium', 'high', 'urgent'].includes(rec.priority) ? rec.priority : 'medium',
        tags: Array.isArray(rec.tags) ? rec.tags : [],
        category: rec.category || 'General',
        complexity: rec.complexity || 'moderate'
      }));
    } catch (error) {
      console.error('Error generating recommendations:', error);
      console.error('Raw response:', response.substring(0, 500));
      console.error('Extracted JSON text:', jsonText ? jsonText.substring(0, 500) : 'null');
      throw new Error(`Failed to generate recommendations: ${error.message}`);
    }
  }

  /**
   * Main scan function with competitive analysis
   * @param {string} projectPath - Path to the project
   * @param {number} boardId - Board ID for context
   * @param {object} options - Scan options { includeTechnical, includeCompetitive, includeReddit }
   * @param {object} cachedIdentification - Cached app identification to skip detection
   */
  async scanAndRecommend(projectPath, boardId, options = {}, cachedIdentification = null) {
    // Handle backward compatibility: if options is a boolean, treat it as includeCompetitive
    if (typeof options === 'boolean') {
      options = {
        includeTechnical: true,
        includeCompetitive: options,
        includeReddit: options
      };
    }

    // Default all options to true
    const scanOptions = {
      includeTechnical: options.includeTechnical !== undefined ? options.includeTechnical : true,
      includeCompetitive: options.includeCompetitive !== undefined ? options.includeCompetitive : true,
      includeReddit: options.includeReddit !== undefined ? options.includeReddit : true
    };

    console.log('[CodebaseScanner] Scan options:', scanOptions);

    if (!fs.existsSync(projectPath)) {
      throw new Error(`Project path does not exist: ${projectPath}`);
    }

    // Analyze codebase
    const analysis = this.analyzeCodebase(projectPath);

    // Generate code-based recommendations if enabled
    let codeRecommendations = [];
    if (scanOptions.includeTechnical) {
      console.log('[CodebaseScanner] Generating technical recommendations...');
      codeRecommendations = await this.generateRecommendations(analysis, boardId);
      console.log(`[CodebaseScanner] Generated ${codeRecommendations.length} technical recommendations`);
    } else {
      console.log('[CodebaseScanner] Skipping technical recommendations (disabled)');
    }

    let competitiveAnalysis = null;
    let competitiveRecommendations = [];

    // Perform competitive analysis if enabled and services available
    if (scanOptions.includeCompetitive && this.competitiveAnalyzer) {
      try {
        console.log('[CodebaseScanner] Performing competitive analysis...');
        competitiveAnalysis = await this.competitiveAnalyzer.performCompetitiveAnalysis(
          analysis,
          boardId,
          scanOptions.includeReddit,
          cachedIdentification
        );

        // Convert competitive insights to task recommendations (with full analysis for Reddit context)
        competitiveRecommendations = this.competitiveAnalyzer.convertInsightsToTasks(
          competitiveAnalysis.insights,
          competitiveAnalysis
        );
        console.log(`[CodebaseScanner] Generated ${competitiveRecommendations.length} competitive recommendations`);
      } catch (error) {
        console.error('[CodebaseScanner] Competitive analysis failed:', error);
      }
    } else if (!scanOptions.includeCompetitive) {
      console.log('[CodebaseScanner] Skipping competitive analysis (disabled)');
    }

    // Combine all recommendations
    const allRecommendations = [...codeRecommendations, ...competitiveRecommendations];

    return {
      analysis,
      recommendations: allRecommendations,
      codeRecommendations,
      competitiveRecommendations,
      competitiveAnalysis,
      scannedAt: new Date().toISOString()
    };
  }
}

module.exports = CodebaseScanner;
