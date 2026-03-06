const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const chokidar = require('chokidar');
const crypto = require('crypto');
const ClaudeService = require('./claudeService');
const AIService = require('./aiService');
const TaskQueueService = require('./taskQueueService');
const CodebaseScanner = require('./codebaseScanner');
const RedditService = require('./redditService');
const CompetitiveAnalyzer = require('./competitiveAnalyzer');
const VersionControlService = require('./versionControlService');

let mainWindow;
let dataPath;
let dbPath;
let settingsPath;
let claudeService = null;
let aiService = null;
let taskQueueService = null;
let codebaseScanner = null;
let redditService = null;
let competitiveAnalyzer = null;

function getDataPath() {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'data.json');
}

function getSettingsPath() {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'settings.json');
}

function loadSettings() {
  if (fs.existsSync(settingsPath)) {
    const data = fs.readFileSync(settingsPath, 'utf8');
    return JSON.parse(data);
  }

  // Default settings
  const defaultSettings = {
    projects_root_path: null,
    claude_code_path: null,
    auto_create_project_dirs: true,
    default_project_structure: 'standard'
  };

  saveSettings(defaultSettings);
  return defaultSettings;
}

function saveSettings(settings) {
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
}

function loadDatabase() {
  if (fs.existsSync(dbPath)) {
    const data = fs.readFileSync(dbPath, 'utf8');
    const db = JSON.parse(data);

    // Migration: Ensure users array exists
    if (!db.users) {
      db.users = [];
    }

    // Migration: Add Gantt chart fields to existing tasks
    if (db.tasks && Array.isArray(db.tasks)) {
      db.tasks.forEach(task => {
        if (!task.hasOwnProperty('start_date')) {
          task.start_date = null;
        }
        if (!task.hasOwnProperty('due_date')) {
          task.due_date = null;
        }
        if (!task.hasOwnProperty('estimated_hours')) {
          task.estimated_hours = null;
        }
      });
    }

    // Migration: Fix old boards without created_by and permissions
    if (db.boards && Array.isArray(db.boards)) {
      if (!db.board_permissions) {
        db.board_permissions = [];
      }

      let needsSave = false;
      db.boards.forEach((board, index) => {
        // Add created_by if missing
        if (!board.created_by) {
          board.created_by = 1; // Set to first user (You)
          needsSave = true;
          console.log(`✅ Set owner for old board: ${board.name} -> User ID 1`);
        }

        // Add position if missing
        if (board.position === undefined || board.position === null) {
          board.position = index;
          needsSave = true;
          console.log(`✅ Set position for board: ${board.name} -> ${index}`);
        }

        // Add owner permission if missing
        const hasPermission = db.board_permissions.some(p => p.board_id === board.id && p.user_id === board.created_by);
        if (!hasPermission) {
          db.board_permissions.push({
            board_id: board.id,
            user_id: board.created_by,
            role: 'owner',
            granted_at: new Date().toISOString(),
            granted_by: board.created_by
          });
          needsSave = true;
          console.log(`✅ Added owner permission for board: ${board.name}`);
        }
      });

      if (needsSave) {
        saveDatabase(db);
      }
    }

    // Migration: Consolidate 'pm-tool' and 'Claude Code' into a single 'AI Agent' user
    const pmToolUser = db.users.find(u => u.type === 'ai' && u.name === 'pm-tool');
    const claudeCodeUser = db.users.find(u => u.type === 'ai' && u.name === 'Claude Code');

    if (pmToolUser && claudeCodeUser) {
      // Both exist - merge Claude Code tasks into pm-tool, then delete Claude Code
      if (!db.tasks) db.tasks = [];

      // Reassign all Claude Code tasks to pm-tool
      const reassignedCount = db.tasks.filter(t => t.assigned_to === claudeCodeUser.id).length;
      db.tasks.forEach(task => {
        if (task.assigned_to === claudeCodeUser.id) {
          task.assigned_to = pmToolUser.id;
        }
      });

      // Remove Claude Code user
      db.users = db.users.filter(u => u.id !== claudeCodeUser.id);

      // Rename pm-tool to AI Agent
      pmToolUser.name = 'AI Agent';
      pmToolUser.email = 'ai@agent';

      console.log(`✅ Merged Claude Code into AI Agent (reassigned ${reassignedCount} tasks)`);
      saveDatabase(db);
    } else if (pmToolUser) {
      // Only pm-tool exists - just rename it
      pmToolUser.name = 'AI Agent';
      pmToolUser.email = 'ai@agent';
      console.log('✅ Renamed pm-tool to AI Agent');
      saveDatabase(db);
    } else if (claudeCodeUser) {
      // Only Claude Code exists - rename it
      claudeCodeUser.name = 'AI Agent';
      claudeCodeUser.email = 'ai@agent';
      console.log('✅ Renamed Claude Code to AI Agent');
      saveDatabase(db);
    }

    return db;
  }

  // Create default database
  const defaultData = {
    boards: [
      {
        id: 1,
        name: 'Main Board',
        description: 'Default project board',
        visibility: 'private',
        created_by: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ],
    columns: [
      { id: 1, board_id: 1, name: 'Backlog', position: 0, created_at: new Date().toISOString() },
      { id: 2, board_id: 1, name: 'To Do', position: 1, created_at: new Date().toISOString() },
      { id: 3, board_id: 1, name: 'In Progress', position: 2, created_at: new Date().toISOString() },
      { id: 4, board_id: 1, name: 'In Review', position: 3, created_at: new Date().toISOString() },
      { id: 5, board_id: 1, name: 'Done', position: 4, created_at: new Date().toISOString() }
    ],
    users: [
      {
        id: 1,
        name: 'You',
        email: 'user@local',
        type: 'human',
        role: 'owner',
        created_at: new Date().toISOString()
      },
      {
        id: 2,
        name: 'Claude Code',
        email: 'ai@claudecode',
        type: 'ai',
        role: 'member',
        created_at: new Date().toISOString()
      }
    ],
    board_permissions: [
      {
        board_id: 1,
        user_id: 1,
        role: 'owner',
        granted_at: new Date().toISOString(),
        granted_by: 1
      }
    ],
    tasks: [],
    task_history: [],
    dependency_graphs: [], // Shared dependency graphs
    codebase_contexts: [], // Persistent codebase analysis and context
    competitive_analyses: [], // Reddit-based competitive analysis
    nextTaskId: 1,
    nextUserId: 3,
    nextGraphId: 1,
    currentUserId: 1
  };

  saveDatabase(defaultData);
  return defaultData;
}

function saveDatabase(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function setupFileWatcher() {
  const userDataPath = app.getPath('userData');
  const watchPath = path.join(userDataPath, 'tasks-import');

  // Create watch directory if it doesn't exist
  if (!fs.existsSync(watchPath)) {
    fs.mkdirSync(watchPath, { recursive: true });
  }

  console.log('Watching for new tasks at:', watchPath);

  const watcher = chokidar.watch(watchPath, {
    persistent: true,
    ignoreInitial: false,
  });

  watcher.on('add', (filePath) => {
    if (path.extname(filePath) === '.json') {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const taskData = JSON.parse(content);

        const db = loadDatabase();
        const columnId = taskData.columnId || 1;
        const tasksInColumn = db.tasks.filter(t => t.column_id === columnId);
        const position = tasksInColumn.length;

        const newTask = {
          id: db.nextTaskId++,
          column_id: columnId,
          title: taskData.title,
          description: taskData.description || '',
          priority: taskData.priority || 'medium',
          tags: taskData.tags || [],
          position: position,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        db.tasks.push(newTask);

        db.task_history.push({
          id: db.task_history.length + 1,
          task_id: newTask.id,
          action: 'created',
          details: 'Imported from file: ' + path.basename(filePath),
          created_at: new Date().toISOString()
        });

        saveDatabase(db);

        // Notify renderer
        if (mainWindow) {
          mainWindow.webContents.send('task-imported', newTask);
        }

        // Delete the file after import
        fs.unlinkSync(filePath);
        console.log('Imported task from:', filePath);
      } catch (error) {
        console.error('Error importing task:', error);
      }
    }
  });
}

// IPC Handlers
ipcMain.handle('get-boards', () => {
  const db = loadDatabase();
  return db.boards;
});

ipcMain.handle('get-columns', (event, boardId) => {
  const db = loadDatabase();
  return db.columns.filter(c => c.board_id === boardId).sort((a, b) => a.position - b.position);
});

ipcMain.handle('get-tasks', (event, columnId) => {
  const db = loadDatabase();
  return db.tasks.filter(t => t.column_id === columnId).sort((a, b) => a.position - b.position);
});

ipcMain.handle('get-all-tasks', (event, boardId) => {
  const db = loadDatabase();
  const columnIds = db.columns.filter(c => c.board_id === boardId).map(c => c.id);
  return db.tasks.filter(t => columnIds.includes(t.column_id)).sort((a, b) => {
    const colA = db.columns.find(c => c.id === a.column_id);
    const colB = db.columns.find(c => c.id === b.column_id);
    if (colA.position !== colB.position) return colA.position - colB.position;
    return a.position - b.position;
  });
});

ipcMain.handle('create-task', (event, task) => {
  const db = loadDatabase();
  // Support both columnId (camelCase) and column_id (snake_case)
  const columnId = task.column_id || task.columnId;
  const tasksInColumn = db.tasks.filter(t => t.column_id === columnId);
  const position = tasksInColumn.length;

  const newTask = {
    id: db.nextTaskId++,
    column_id: columnId,
    title: task.title,
    description: task.description || '',
    priority: task.priority || 'medium',
    tags: task.tags || [],
    position: position,
    execution_order: task.execution_order || null,
    estimated_hours: task.estimated_hours || null,
    assigned_to: task.assigned_to || null,
    depends_on: task.depends_on || [],
    blocked_by: task.blocked_by || [],
    status: task.status || 'pending',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  db.tasks.push(newTask);

  db.task_history.push({
    id: db.task_history.length + 1,
    task_id: newTask.id,
    action: 'created',
    created_at: new Date().toISOString()
  });

  saveDatabase(db);
  return newTask;
});

ipcMain.handle('update-task', (event, id, updates) => {
  const db = loadDatabase();
  const taskIndex = db.tasks.findIndex(t => t.id === id);

  if (taskIndex !== -1) {
    db.tasks[taskIndex] = {
      ...db.tasks[taskIndex],
      ...updates,
      id: id, // Don't allow ID changes
      updated_at: new Date().toISOString()
    };

    db.task_history.push({
      id: db.task_history.length + 1,
      task_id: id,
      action: 'updated',
      details: JSON.stringify(updates),
      created_at: new Date().toISOString()
    });

    saveDatabase(db);
    return db.tasks[taskIndex];
  }

  return null;
});

ipcMain.handle('delete-task', (event, id) => {
  const db = loadDatabase();
  db.tasks = db.tasks.filter(t => t.id !== id);
  saveDatabase(db);
  return { success: true };
});

ipcMain.handle('move-task', (event, taskId, newColumnId, newPosition) => {
  const db = loadDatabase();
  const taskIndex = db.tasks.findIndex(t => t.id === taskId);

  if (taskIndex === -1) return null;

  const task = db.tasks[taskIndex];
  const oldColumnId = task.column_id;
  const oldPosition = task.position;

  // Remove from old position
  db.tasks
    .filter(t => t.column_id === oldColumnId && t.position > oldPosition)
    .forEach(t => t.position--);

  // Make space in new position
  db.tasks
    .filter(t => t.column_id === newColumnId && t.position >= newPosition)
    .forEach(t => t.position++);

  // Move task
  task.column_id = newColumnId;
  task.position = newPosition;
  task.updated_at = new Date().toISOString();

  db.task_history.push({
    id: db.task_history.length + 1,
    task_id: taskId,
    action: 'moved',
    details: `Moved to column ${newColumnId} at position ${newPosition}`,
    created_at: new Date().toISOString()
  });

  saveDatabase(db);
  return task;
});

ipcMain.handle('get-task-history', (event, taskId) => {
  const db = loadDatabase();
  return db.task_history.filter(h => h.task_id === taskId).sort((a, b) =>
    new Date(b.created_at) - new Date(a.created_at)
  );
});

ipcMain.handle('get-watch-path', () => {
  return path.join(app.getPath('userData'), 'tasks-import');
});

// File upload handler
ipcMain.handle('upload-file', async (event, taskId, filePath) => {
  const db = loadDatabase();
  const task = db.tasks.find(t => t.id === taskId);

  if (!task) {
    throw new Error('Task not found');
  }

  // Create attachments directory
  const attachmentsDir = path.join(app.getPath('userData'), 'attachments', String(taskId));
  if (!fs.existsSync(attachmentsDir)) {
    fs.mkdirSync(attachmentsDir, { recursive: true });
  }

  // Copy file to attachments directory
  const filename = path.basename(filePath);
  const attachmentId = crypto.randomBytes(8).toString('hex');
  const newFilePath = path.join(attachmentsDir, `${attachmentId}_${filename}`);

  fs.copyFileSync(filePath, newFilePath);

  // Get file stats
  const stats = fs.statSync(newFilePath);
  const isImage = /\.(jpg|jpeg|png|gif|bmp|webp|svg)$/i.test(filename);

  const attachment = {
    id: attachmentId,
    filename: filename,
    filepath: newFilePath,
    type: isImage ? 'image' : 'file',
    size: stats.size,
    uploaded_at: new Date().toISOString()
  };

  // Add to task
  if (!task.attachments) {
    task.attachments = [];
  }
  task.attachments.push(attachment);
  task.updated_at = new Date().toISOString();

  saveDatabase(db);
  return attachment;
});

// Delete attachment handler
ipcMain.handle('delete-attachment', async (event, taskId, attachmentId) => {
  const db = loadDatabase();
  const task = db.tasks.find(t => t.id === taskId);

  if (!task || !task.attachments) {
    return;
  }

  const attachment = task.attachments.find(a => a.id === attachmentId);
  if (attachment && fs.existsSync(attachment.filepath)) {
    fs.unlinkSync(attachment.filepath);
  }

  task.attachments = task.attachments.filter(a => a.id !== attachmentId);
  task.updated_at = new Date().toISOString();

  saveDatabase(db);
});

// Get attachment path (for displaying)
ipcMain.handle('get-attachment-path', (event, attachment) => {
  return attachment.filepath;
});

// AI implementation plan generator (Magic Button)
ipcMain.handle('improve-task-description', async (event, description, taskContext = {}) => {
  if (!claudeService || !claudeService.isAvailable()) {
    throw new Error('Claude AI service not available. Please configure API key.');
  }

  try {
    const plan = await claudeService.improveTaskDescription(description, taskContext);
    return plan;
  } catch (error) {
    console.error('Error generating implementation plan:', error);
    throw error;
  }
});

// AI project plan generator
ipcMain.handle('generate-project-plan', async (event, projectDescription) => {
  if (!claudeService || !claudeService.isAvailable()) {
    throw new Error('Claude AI service not available. Please configure API key.');
  }

  try {
    const prompt = `You are an expert business and technical strategist. You will analyze the provided project/business idea and generate a comprehensive JSON task breakdown.

# CRITICAL INSTRUCTIONS
1. DO NOT ask clarifying questions
2. DO NOT provide explanations outside the JSON
3. DO NOT use conversational language
4. ONLY output valid JSON in the exact format specified below
5. Make reasonable assumptions based on the project description
6. Generate 40-100+ tasks immediately

# YOUR MISSION
Perform a DEEP, strategic analysis and create a complete execution roadmap with 40-100+ tasks across all business and technical dimensions.

# ANALYSIS FRAMEWORK

## 1. MARKETING STRATEGY
- Brand identity and positioning
- Target audience research and personas
- Content strategy and SEO
- Social media presence
- Email marketing campaigns
- Paid advertising strategy
- Analytics and tracking setup
- PR and outreach
- Community building

## 2. SALES & MONETIZATION
- Revenue model definition
- Pricing strategy
- Sales funnel design
- Payment integration
- Subscription/billing systems
- Customer onboarding
- Sales collateral
- CRM setup
- Conversion optimization

## 3. TECHNICAL INFRASTRUCTURE
- Architecture design
- Database schema
- API design
- Authentication/authorization
- Cloud hosting setup
- DevOps and CI/CD
- Monitoring and logging
- Security implementation
- Backup and disaster recovery
- Performance optimization

## 4. CODEBASE & DEV STACK
- Technology stack selection
- Development environment setup
- Code repository structure
- Testing framework
- Documentation system
- Code quality tools
- Package management
- Build and deployment pipeline

## 5. CORE FEATURES & UX
- User research and requirements
- UI/UX design
- Core feature development
- Progressive enhancement features
- Mobile responsiveness
- Accessibility
- Internationalization
- User feedback system

## 6. BUSINESS OPERATIONS
- Legal structure and compliance
- Terms of service / Privacy policy
- Customer support system
- Analytics and reporting
- Financial management
- Team collaboration tools
- Process documentation

## 7. GROWTH & OPTIMIZATION
- A/B testing framework
- User retention strategies
- Referral program
- Partnership development
- Market expansion plans
- Product roadmap
- Competitive analysis

# USER'S PROJECT DESCRIPTION:
${projectDescription}

# OUTPUT FORMAT

You MUST respond with ONLY valid JSON. No markdown code blocks, no explanations, no conversation.

START YOUR RESPONSE WITH: {
END YOUR RESPONSE WITH: }

The COMPLETE response must be parseable JSON in this EXACT structure:

{
  "analysis": {
    "project_type": "Brief description (e.g., 'B2B SaaS AI Platform', 'E-commerce Marketplace', 'Mobile App')",
    "target_market": "Primary audience (e.g., 'Real estate investors with $500K+ portfolios', 'Small business owners', 'Freelance designers')",
    "key_challenges": [
      "Specific challenge 1",
      "Specific challenge 2",
      "Specific challenge 3"
    ],
    "success_metrics": [
      "Measurable metric 1 (e.g., '1,000 paid users in 6 months')",
      "Measurable metric 2 (e.g., '$50K MRR by month 12')",
      "Measurable metric 3"
    ]
  },
  "tasks": [
    {
      "title": "Specific, actionable task title",
      "description": "Detailed description with concrete steps and deliverables",
      "category": "Marketing|Sales|Infrastructure|Codebase|Features|Operations|Growth",
      "column": "Backlog",
      "priority": "low|medium|high|urgent",
      "execution_order": 1,
      "depends_on": ["Exact title of prerequisite task"],
      "tags": ["category", "subcategory", "skill"],
      "estimated_hours": 2
    }
  ]
}

# CRITICAL REQUIREMENTS:
1. Generate 40-100+ tasks minimum - cover the ENTIRE business lifecycle
2. Each category should have multiple tasks (10-20 each)
3. Be EXTREMELY DETAILED AND SPECIFIC in descriptions - provide step-by-step guidance
4. Create realistic dependencies - infrastructure before features, MVP before growth
5. Assign execution_order logically: 1-10 (foundation), 11-30 (core build), 31-60 (polish/growth), 61+ (optimization)
6. Use descriptive tags that help categorize work
7. Include both technical AND business tasks
8. Think about the complete customer journey
9. Consider compliance, security, and legal requirements
10. Plan for marketing BEFORE and DURING development, not after

# DESCRIPTION DEPTH REQUIREMENTS:

Each task description MUST include:
- **What**: Clear objective statement
- **Why**: Business/technical rationale
- **How**: Step-by-step implementation guidance (3-8 specific steps)
- **Tools**: Specific technologies, services, or frameworks to use
- **Acceptance Criteria**: 2-4 specific criteria to mark task complete
- **Pitfalls**: Common mistakes to avoid
- **Resources**: Links to docs, examples, or best practices (when applicable)

QUALITY EXAMPLES:

❌ BAD (Too vague): "Build authentication"

✅ GOOD (Detailed & Actionable):
"Implement OAuth 2.0 Social Authentication with Google & GitHub

**What**: Enable users to sign up and log in using their Google or GitHub accounts via OAuth 2.0 protocol.

**Why**: Reduces friction in signup process (80% higher conversion than email forms), provides verified user identity, and eliminates password management burden for both users and our system.

**How**:
1. Install and configure Passport.js with passport-google-oauth20 and passport-github2 strategies
2. Register OAuth applications in Google Cloud Console and GitHub Developer Settings to obtain client IDs and secrets
3. Create /auth/google and /auth/github routes with Passport middleware
4. Implement callback routes (/auth/google/callback, /auth/github/callback) to handle OAuth responses
5. Store OAuth tokens securely in database with user profiles (encrypted at rest)
6. Create middleware to verify and refresh tokens on subsequent requests
7. Add "Sign in with Google" and "Sign in with GitHub" buttons to login UI using official button guidelines
8. Implement account linking logic if user already has email/password account

**Tools**: Passport.js, express-session, connect-mongo (session store), bcrypt (for any linked passwords)

**Acceptance Criteria**:
- Users can authenticate via Google/GitHub and are redirected to dashboard
- User profile is created/updated with OAuth data (name, email, avatar)
- Sessions persist across browser sessions using secure httpOnly cookies
- OAuth tokens are encrypted in database using AES-256

**Pitfalls**:
- Don't store OAuth tokens in localStorage (XSS vulnerability)
- Always validate the 'state' parameter to prevent CSRF
- Handle OAuth errors gracefully (user denies permission, network failures)
- Remember to implement token refresh logic before expiration"

---

❌ BAD: "Marketing"

✅ GOOD:
"Launch Pre-Launch Landing Page with Email Capture Campaign

**What**: Create and deploy a high-converting landing page to capture emails from interested users before product launch, targeting 500 signups in first 30 days.

**Why**: Building an audience before launch increases Day 1 revenue by 300%, provides validation of product-market fit, and creates a community of early advocates. Costs $0 in customer acquisition vs $50-200 per paid user.

**How**:
1. Design single-page landing with hero image, 3 key benefits, social proof placeholder, and email capture form
2. Write compelling copy focusing on pain points: headline (10 words max), subheadline (problem statement), 3 benefits (outcome-focused), CTA ("Join 500+ people getting early access")
3. Set up email capture using Mailchimp or ConvertKit with double opt-in enabled
4. Create automated welcome email sequence (3 emails over 7 days): Welcome + product teaser, Behind-the-scenes story, Exclusive early access offer
5. Deploy landing page to custom domain using Vercel/Netlify (free tier sufficient)
6. Install analytics: Google Analytics 4 + Facebook Pixel for retargeting
7. Set up A/B test for two headline variations using Google Optimize
8. Create referral mechanism: "Share and get moved up the waitlist" (built-in viral loop)

**Tools**: Figma (design), Next.js or Webflow (build), Mailchimp/ConvertKit (email), Vercel (hosting), Google Analytics 4, Unsplash (free images)

**Acceptance Criteria**:
- Landing page loads in <2 seconds on mobile
- Email capture form successfully saves to Mailchimp and triggers welcome email within 5 minutes
- Page is mobile-responsive and passes Google Mobile-Friendly Test
- Analytics tracks: page views, email signups, referral clicks, bounce rate

**Pitfalls**:
- Don't ask for too much information (just email and maybe first name)
- Avoid generic stock photos - use authentic images or screenshots
- Don't launch without email confirmation (prevents fake signups)
- Never spam - clearly state email frequency and provide easy unsubscribe"

---

❌ BAD: "Setup database"

✅ GOOD:
"Design and Implement PostgreSQL Database Schema with Optimized Indexes

**What**: Create normalized database schema for core entities (users, subscriptions, transactions, analytics events) with proper relationships, constraints, and performance indexes.

**Why**: A well-designed schema prevents data integrity issues, enables complex queries, scales efficiently (supports 100K+ users), and reduces future refactoring costs by 80%.

**How**:
1. Create ER diagram mapping entities and relationships using dbdiagram.io or Draw.io
2. Define tables with appropriate data types:
   - users: id (UUID), email (unique), password_hash, created_at, updated_at, subscription_tier
   - subscriptions: id, user_id (FK), plan_id, status (enum), current_period_start, current_period_end
   - transactions: id, user_id (FK), amount, currency, status, gateway_transaction_id, created_at
   - analytics_events: id, user_id (FK), event_type, properties (JSONB), timestamp
3. Add indexes for common query patterns:
   - B-tree indexes: user(email), subscription(user_id, status), transaction(user_id, created_at)
   - GIN index: analytics_events(properties) for JSONB queries
4. Implement foreign key constraints with ON DELETE CASCADE where appropriate
5. Create database migrations using tool like Prisma, TypeORM, or Knex.js
6. Set up connection pooling (pg-pool) with max 20 connections
7. Configure automated backups: daily full backup, hourly incrementals to S3
8. Add database monitoring with pg_stat_statements enabled

**Tools**: PostgreSQL 14+, Prisma/TypeORM (ORM), pgAdmin/TablePlus (GUI), AWS RDS or Supabase (hosted), pg_dump (backups)

**Acceptance Criteria**:
- All migrations run successfully on fresh database
- Foreign key relationships maintain referential integrity
- Queries using indexed columns execute in <50ms for 100K records
- Backup/restore procedure is documented and tested

**Pitfalls**:
- Don't use VARCHAR without length limit (use TEXT instead or specify length)
- Avoid premature optimization with too many indexes (slows INSERT/UPDATE)
- Never store sensitive data unencrypted (use pgcrypto for PII)
- Don't forget to set up read replicas for reporting queries (prevents main DB slowdown)"

GO DEEP. BE THOROUGH. PROVIDE ACTIONABLE STEPS. MAKE TASKS IMPOSSIBLE TO MISUNDERSTAND.

# FINAL REMINDERS:
- Output ONLY the JSON object, nothing else
- Start with { and end with }
- No markdown code fences (no \`\`\`json)
- No explanatory text before or after the JSON
- Generate 40-100+ tasks minimum
- Make every task description detailed with What/Why/How/Tools/Criteria/Pitfalls
- If you're unsure about project details, make reasonable assumptions and proceed
- DO NOT ask questions - just generate the comprehensive task list

BEGIN JSON OUTPUT NOW:`;

    const response = await claudeService.generate(prompt, 8192, 0.3);
    return response;
  } catch (error) {
    console.error('Error generating project plan:', error);
    throw error;
  }
});

// User management handlers
ipcMain.handle('get-current-user', () => {
  const db = loadDatabase();
  const currentUserId = db.currentUserId || 1;
  return db.users?.find(u => u.id === currentUserId) || db.users?.[0] || null;
});

ipcMain.handle('get-users', () => {
  const db = loadDatabase();
  return db.users || [];
});

// Removed: ensure-claude-code-user handler - no longer needed

ipcMain.handle('create-user', (event, user) => {
  const db = loadDatabase();

  if (!db.users) {
    db.users = [];
  }

  if (!db.nextUserId) {
    db.nextUserId = 1;
  }

  const newUser = {
    id: db.nextUserId++,
    name: user.name,
    email: user.email,
    type: user.type || 'human',
    avatar: user.avatar,
    created_at: new Date().toISOString()
  };

  // If this is an AI user with an API key, initialize Claude service
  if (user.type === 'ai' && user.api_key) {
    newUser.api_key = user.api_key;
    // Initialize Claude service for this AI user
    if (!claudeService) {
      claudeService = new ClaudeService(user.api_key);
    }
  }

  db.users.push(newUser);
  saveDatabase(db);
  return newUser;
});

// Board management handlers
ipcMain.handle('create-board', async (event, name, description, visibility = 'private', existingPath = null) => {
  const db = loadDatabase();

  if (!db.boards) {
    db.boards = [];
  }

  if (!db.board_permissions) {
    db.board_permissions = [];
  }

  const currentUserId = db.currentUserId || 1;
  const nextBoardId = Math.max(0, ...db.boards.map(b => b.id)) + 1;

  // Determine project path
  const settings = loadSettings();
  let projectPath = null;

  if (existingPath) {
    // Use existing directory path provided by user
    projectPath = existingPath;
    console.log('Using existing project directory:', projectPath);
  } else if (settings.auto_create_project_dirs && settings.projects_root_path) {
    // Auto-create new project directory
    try {
      // Sanitize board name for directory name
      const dirName = name.toLowerCase().replace(/[^a-z0-9-_]/g, '_');
      projectPath = path.join(settings.projects_root_path, dirName);

      // Create directory if it doesn't exist
      if (!fs.existsSync(projectPath)) {
        fs.mkdirSync(projectPath, { recursive: true });
        console.log('Created project directory:', projectPath);
      }
    } catch (error) {
      console.error('Failed to create project directory:', error);
      // Continue without project path
    }
  }

  const newBoard = {
    id: nextBoardId,
    name,
    description: description || '',
    visibility: visibility || 'private',
    created_by: currentUserId,
    project_path: projectPath,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  // Grant owner permission to creator
  const permission = {
    board_id: nextBoardId,
    user_id: currentUserId,
    role: 'owner',
    granted_at: new Date().toISOString(),
    granted_by: currentUserId
  };

  // Create default columns for the new board
  if (!db.columns) {
    db.columns = [];
  }

  const nextColumnId = Math.max(0, ...db.columns.map(c => c.id)) + 1;
  const defaultColumns = [
    { id: nextColumnId, board_id: nextBoardId, name: 'Backlog', position: 0, created_at: new Date().toISOString() },
    { id: nextColumnId + 1, board_id: nextBoardId, name: 'To Do', position: 1, created_at: new Date().toISOString() },
    { id: nextColumnId + 2, board_id: nextBoardId, name: 'In Progress', position: 2, created_at: new Date().toISOString() },
    { id: nextColumnId + 3, board_id: nextBoardId, name: 'In Review', position: 3, created_at: new Date().toISOString() },
    { id: nextColumnId + 4, board_id: nextBoardId, name: 'Done', position: 4, created_at: new Date().toISOString() }
  ];

  db.boards.push(newBoard);
  db.board_permissions.push(permission);
  db.columns.push(...defaultColumns);

  saveDatabase(db);
  return newBoard;
});

ipcMain.handle('update-board', async (event, id, updates) => {
  const db = loadDatabase();
  const boardIndex = db.boards.findIndex(b => b.id === id);

  if (boardIndex === -1) {
    throw new Error('Board not found');
  }

  // Update board with new data
  db.boards[boardIndex] = {
    ...db.boards[boardIndex],
    ...updates,
    updated_at: new Date().toISOString()
  };

  saveDatabase(db);
  return db.boards[boardIndex];
});

ipcMain.handle('archive-board', async (event, id) => {
  const db = loadDatabase();
  const boardIndex = db.boards.findIndex(b => b.id === id);

  if (boardIndex === -1) {
    throw new Error('Board not found');
  }

  // Mark board as archived
  db.boards[boardIndex].archived = true;
  db.boards[boardIndex].archived_at = new Date().toISOString();

  saveDatabase(db);
  return { success: true };
});

ipcMain.handle('unarchive-board', async (event, id) => {
  const db = loadDatabase();
  const boardIndex = db.boards.findIndex(b => b.id === id);

  if (boardIndex === -1) {
    throw new Error('Board not found');
  }

  // Unarchive board
  db.boards[boardIndex].archived = false;
  db.boards[boardIndex].archived_at = null;

  saveDatabase(db);
  return db.boards[boardIndex];
});

ipcMain.handle('get-archived-boards', () => {
  const db = loadDatabase();
  return db.boards.filter(b => b.archived === true);
});

ipcMain.handle('delete-board', async (event, id) => {
  const db = loadDatabase();

  // Delete board permanently
  db.boards = db.boards.filter(b => b.id !== id);

  // Delete associated columns
  const columnIds = db.columns.filter(c => c.board_id === id).map(c => c.id);
  db.columns = db.columns.filter(c => c.board_id !== id);

  // Delete associated tasks
  db.tasks = db.tasks.filter(t => !columnIds.includes(t.column_id));

  // Delete associated permissions
  if (db.board_permissions) {
    db.board_permissions = db.board_permissions.filter(p => p.board_id !== id);
  }

  saveDatabase(db);
  return { success: true };
});

// Delete board with optional directory deletion
ipcMain.handle('delete-board-with-directory', async (event, id, deleteDirectory) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === id);

  if (!board) {
    throw new Error('Board not found');
  }

  // If deleteDirectory is true and board has a project_path, delete the directory
  if (deleteDirectory && board.project_path) {
    try {
      const fsExtra = require('fs-extra');
      await fsExtra.remove(board.project_path);
      console.log(`Deleted directory: ${board.project_path}`);
    } catch (error) {
      console.error(`Failed to delete directory: ${error.message}`);
      throw new Error(`Failed to delete directory: ${error.message}`);
    }
  }

  // Delete board and associated data (same as delete-board)
  db.boards = db.boards.filter(b => b.id !== id);

  // Delete associated columns
  const columnIds = db.columns.filter(c => c.board_id === id).map(c => c.id);
  db.columns = db.columns.filter(c => c.board_id !== id);

  // Delete associated tasks
  db.tasks = db.tasks.filter(t => !columnIds.includes(t.column_id));

  // Delete associated permissions
  if (db.board_permissions) {
    db.board_permissions = db.board_permissions.filter(p => p.board_id !== id);
  }

  saveDatabase(db);
  return { success: true };
});

// Get board permissions with user details
ipcMain.handle('get-board-permissions', async (event, boardId) => {
  const db = loadDatabase();

  if (!db.board_permissions) {
    db.board_permissions = [];
  }

  const permissions = db.board_permissions
    .filter(p => p.board_id === boardId)
    .map(perm => {
      const user = db.users.find(u => u.id === perm.user_id);
      return {
        ...perm,
        user: user || { id: perm.user_id, name: 'Unknown User', email: '', type: 'human' }
      };
    });

  return permissions;
});

// Remove board permission (uninvite user)
ipcMain.handle('remove-board-permission', async (event, boardId, userId) => {
  const db = loadDatabase();

  if (!db.board_permissions) {
    return { success: false };
  }

  // Don't allow removing owner permissions
  const permission = db.board_permissions.find(
    p => p.board_id === boardId && p.user_id === userId
  );

  if (permission && permission.role === 'owner') {
    throw new Error('Cannot remove board owner');
  }

  db.board_permissions = db.board_permissions.filter(
    p => !(p.board_id === boardId && p.user_id === userId)
  );

  saveDatabase(db);
  return { success: true };
});

// Reorder boards
ipcMain.handle('reorder-boards', async (event, boardIds) => {
  const db = loadDatabase();

  // Update position for each board based on the order in the array
  boardIds.forEach((boardId, index) => {
    const board = db.boards.find(b => b.id === boardId);
    if (board) {
      board.position = index;
    }
  });

  saveDatabase(db);
  return { success: true };
});

// Update board context (AI plan memory, deduplication, rules, etc.)
ipcMain.handle('update-board-context', async (event, boardId, contextUpdate) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);

  if (!board) {
    throw new Error('Board not found');
  }

  // Initialize context if it doesn't exist
  if (!board.context) {
    board.context = {};
  }

  // Merge the context update
  board.context = {
    ...board.context,
    ...contextUpdate
  };

  // If task_fingerprints are being updated, merge with existing ones
  if (contextUpdate.task_fingerprints) {
    const existing = board.context.task_fingerprints || [];
    board.context.task_fingerprints = [...new Set([...existing, ...contextUpdate.task_fingerprints])];
  }

  saveDatabase(db);
  return { success: true };
});

// Get board context
ipcMain.handle('get-board-context', async (event, boardId) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);

  if (!board) {
    return null;
  }

  return board.context || null;
});

// AI Plan Management
ipcMain.handle('save-ai-plan', async (event, planData) => {
  const db = loadDatabase();

  if (!db.ai_plans) {
    db.ai_plans = [];
    db.nextAIPlanId = 1;
  }

  const newPlan = {
    id: db.nextAIPlanId++,
    ...planData,
    created_at: new Date().toISOString()
  };

  db.ai_plans.push(newPlan);
  saveDatabase(db);

  return newPlan;
});

ipcMain.handle('get-ai-plans', async (event, boardId) => {
  const db = loadDatabase();

  if (!db.ai_plans) {
    return [];
  }

  return db.ai_plans
    .filter(plan => plan.board_id === boardId)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); // Newest first
});

ipcMain.handle('update-ai-plan', async (event, planId, updates) => {
  const db = loadDatabase();

  if (!db.ai_plans) {
    throw new Error('No AI plans found');
  }

  const planIndex = db.ai_plans.findIndex(p => p.id === planId);

  if (planIndex === -1) {
    throw new Error('AI plan not found');
  }

  db.ai_plans[planIndex] = {
    ...db.ai_plans[planIndex],
    ...updates
  };

  saveDatabase(db);
  return db.ai_plans[planIndex];
});

ipcMain.handle('delete-ai-plan', async (event, planId) => {
  const db = loadDatabase();

  if (!db.ai_plans) {
    return { success: false };
  }

  db.ai_plans = db.ai_plans.filter(p => p.id !== planId);
  saveDatabase(db);

  return { success: true };
});

// Column management handlers
ipcMain.handle('create-column', async (event, boardId, name) => {
  const db = loadDatabase();

  if (!db.columns) {
    db.columns = [];
  }

  // Check column limit (10 per board)
  const boardColumns = db.columns.filter(c => c.board_id === boardId);
  if (boardColumns.length >= 10) {
    throw new Error('Maximum 10 columns per board');
  }

  const nextColumnId = Math.max(0, ...db.columns.map(c => c.id)) + 1;
  const position = boardColumns.length;

  const newColumn = {
    id: nextColumnId,
    board_id: boardId,
    name,
    position,
    created_at: new Date().toISOString()
  };

  db.columns.push(newColumn);
  saveDatabase(db);
  return newColumn;
});

ipcMain.handle('update-column', async (event, id, name) => {
  const db = loadDatabase();

  const columnIndex = db.columns.findIndex(c => c.id === id);
  if (columnIndex === -1) {
    throw new Error('Column not found');
  }

  db.columns[columnIndex].name = name;
  saveDatabase(db);
  return db.columns[columnIndex];
});

ipcMain.handle('delete-column', async (event, id) => {
  const db = loadDatabase();

  const column = db.columns.find(c => c.id === id);
  if (!column) {
    throw new Error('Column not found');
  }

  // Delete all tasks in this column
  db.tasks = db.tasks.filter(t => t.column_id !== id);

  // Delete the column
  db.columns = db.columns.filter(c => c.id !== id);

  // Reorder remaining columns in the same board
  const boardColumns = db.columns.filter(c => c.board_id === column.board_id);
  boardColumns.sort((a, b) => a.position - b.position);
  boardColumns.forEach((col, index) => {
    col.position = index;
  });

  saveDatabase(db);
  return { success: true };
});

// Settings handlers
ipcMain.handle('get-settings', () => {
  return loadSettings();
});

ipcMain.handle('update-settings', (event, newSettings) => {
  const settings = loadSettings();
  const updated = { ...settings, ...newSettings };
  saveSettings(updated);
  return updated;
});

// Directory selection
ipcMain.handle('select-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    title: 'Select Projects Root Directory'
  });

  if (result.canceled) {
    return null;
  }

  return result.filePaths[0];
});

// Update board path
ipcMain.handle('update-board-path', (event, boardId, projectPath) => {
  const db = loadDatabase();
  const boardIndex = db.boards.findIndex(b => b.id === boardId);

  if (boardIndex === -1) {
    throw new Error('Board not found');
  }

  db.boards[boardIndex].project_path = projectPath;
  db.boards[boardIndex].updated_at = new Date().toISOString();

  saveDatabase(db);
  return db.boards[boardIndex];
});

// AI Agent integration handlers
ipcMain.handle('execute-task-with-ai', async (event, taskId, boardId) => {
  if (!aiService) {
    aiService = AIService;
  }

  const db = loadDatabase();
  const task = db.tasks.find(t => t.id === taskId);
  const board = db.boards.find(b => b.id === boardId);

  if (!task) {
    throw new Error('Task not found');
  }

  if (!board) {
    throw new Error('Board not found');
  }

  if (!board.project_path) {
    throw new Error('Board does not have a project path assigned');
  }

  // Find the AI user assigned to this task
  const aiUser = db.users.find(u => u.id === task.assigned_to && u.type === 'ai');
  if (!aiUser) {
    throw new Error('Task is not assigned to an AI user');
  }

  if (!aiUser.api_key) {
    throw new Error('AI user does not have an API key configured');
  }

  // Send output updates to the renderer
  const onOutput = (data) => {
    event.sender.send('ai-task-output', { ...data, taskId });
  };

  // Update task status to in_progress
  const taskIndex = db.tasks.findIndex(t => t.id === taskId);
  db.tasks[taskIndex].status = 'in_progress';
  db.tasks[taskIndex].updated_at = new Date().toISOString();
  saveDatabase(db);

  try {
    const result = await aiService.executeTask(task, board.project_path, aiUser, onOutput);

    // Update task status to completed
    db.tasks[taskIndex].status = 'completed';
    db.tasks[taskIndex].completed_at = new Date().toISOString();
    db.tasks[taskIndex].updated_at = new Date().toISOString();
    saveDatabase(db);

    return result;
  } catch (error) {
    // Update task status to blocked on error
    db.tasks[taskIndex].status = 'blocked';
    db.tasks[taskIndex].updated_at = new Date().toISOString();
    saveDatabase(db);

    throw error;
  }
});

ipcMain.handle('cancel-task-execution', async (event, taskId) => {
  if (!aiService) {
    return { success: false, message: 'AI service not initialized' };
  }

  const result = await aiService.cancelTask(taskId);

  if (result.success) {
    // Update task status back to pending
    const db = loadDatabase();
    const taskIndex = db.tasks.findIndex(t => t.id === taskId);
    if (taskIndex !== -1) {
      db.tasks[taskIndex].status = 'pending';
      db.tasks[taskIndex].updated_at = new Date().toISOString();
      saveDatabase(db);
    }
  }

  return result;
});

ipcMain.handle('get-active-ai-tasks', async () => {
  if (!aiService) {
    return [];
  }
  return aiService.getActiveTasks();
});

// Board-level task queue execution
ipcMain.handle('execute-board-with-ai', async (event, boardId) => {
  if (!aiService) {
    aiService = AIService;
  }

  if (!taskQueueService) {
    taskQueueService = new TaskQueueService(aiService);
  }

  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);

  if (!board) {
    throw new Error('Board not found');
  }

  if (!board.project_path) {
    throw new Error('Board does not have a project path assigned');
  }

  // Find AI Agent user
  const aiAgentUser = db.users.find(u => u.type === 'ai' && u.name.toLowerCase().includes('ai agent'));

  if (!aiAgentUser) {
    throw new Error('AI Agent not found. Please create an AI user with an API key in Settings.');
  }

  if (!aiAgentUser.api_key) {
    throw new Error('AI Agent does not have an API key configured. Please add an API key in Settings.');
  }

  // Initialize AI service with user's API key
  aiService.initializeClient(aiAgentUser.id, aiAgentUser.api_key);

  // Get all tasks and columns for this board
  const boardColumns = db.columns.filter(c => c.board_id === boardId);
  const columnIds = boardColumns.map(c => c.id);
  const allTasks = db.tasks.filter(t => columnIds.includes(t.column_id));

  // Build execution queue (only tasks assigned to AI Agent, excluding completed/done)
  const queue = taskQueueService.buildQueue(allTasks, aiAgentUser.id, boardColumns);

  if (queue.length === 0) {
    throw new Error(`No tasks assigned to AI Agent found, or all assigned tasks are already completed. Please assign new tasks to "AI Agent" in the task details to execute them.`);
  }

  // Send initial queue info
  event.sender.send('board-execution-queue', {
    queue: queue.map(t => ({ id: t.id, title: t.title, execution_order: t.execution_order })),
    total: queue.length
  });

  // Progress callback
  const onProgress = (progressData) => {
    event.sender.send('board-execution-progress', progressData);
  };

  // Task completion callback
  const onTaskComplete = async (task, result) => {
    const taskIndex = db.tasks.findIndex(t => t.id === task.id);
    if (taskIndex !== -1) {
      // Update task status
      db.tasks[taskIndex].status = 'completed';
      db.tasks[taskIndex].completed_at = new Date().toISOString();
      db.tasks[taskIndex].updated_at = new Date().toISOString();

      // Save execution report
      db.tasks[taskIndex].execution_report = {
        completedAt: new Date().toISOString(),
        filesChanged: result.fileChangeDetails || [],
        fileCount: result.fileChanges || 0,
        output: result.output || '',
        usage: result.usage || null
      };

      // Move to Review column
      const reviewColumn = db.columns.find(c =>
        c.board_id === boardId &&
        c.title.toLowerCase().includes('review')
      );

      if (reviewColumn) {
        db.tasks[taskIndex].column_id = reviewColumn.id;
      }

      saveDatabase(db);

      // Auto-commit changes to git if files were changed
      if (result.fileChangeDetails && result.fileChangeDetails.length > 0 && board.project_path) {
        try {
          const commitMessage = `AI Task: ${task.title}`;
          const files = result.fileChangeDetails.map(f => f.path);
          const commitResult = await VersionControlService.commit(board.project_path, commitMessage, files);

          if (commitResult.success) {
            console.log(`✅ Auto-committed changes: ${commitResult.shortHash}`);
          }
        } catch (error) {
          console.error('Failed to auto-commit:', error);
          // Don't fail the task if commit fails
        }
      }
    }
  };

  // Error callback
  const onError = (task, error) => {
    const taskIndex = db.tasks.findIndex(t => t.id === task.id);
    if (taskIndex !== -1) {
      db.tasks[taskIndex].status = 'blocked';
      db.tasks[taskIndex].updated_at = new Date().toISOString();
      saveDatabase(db);
    }
  };

  // Execute the queue
  try {
    const result = await taskQueueService.executeQueue(
      queue,
      board,
      aiAgentUser,
      onProgress,
      onTaskComplete,
      onError
    );

    return result;
  } catch (error) {
    throw error;
  }
});

ipcMain.handle('cancel-board-execution', async (event) => {
  if (!taskQueueService) {
    return { success: false, message: 'No active execution' };
  }

  // Progress callback for rollback
  const onOutput = (output) => {
    event.sender.send('board-execution-progress', {
      status: 'rolling_back',
      output: output
    });
  };

  const result = await taskQueueService.cancelQueue(onOutput);
  return result;
});

ipcMain.handle('get-board-execution-status', async () => {
  if (!taskQueueService) {
    return { active: false };
  }

  return taskQueueService.getStatus();
});

// Dependency Graph Management
ipcMain.handle('get-or-create-dependency-graph', async (event, taskIds) => {
  const db = loadDatabase();

  if (!db.dependency_graphs) {
    db.dependency_graphs = [];
    db.nextGraphId = 1;
  }

  // Find existing graph that contains any of these tasks
  let graph = db.dependency_graphs.find(g =>
    g.task_ids.some(id => taskIds.includes(id))
  );

  if (!graph) {
    // Create new graph
    graph = {
      id: db.nextGraphId++,
      task_ids: taskIds,
      ordered_task_ids: taskIds, // Order matters for execution
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.dependency_graphs.push(graph);
    saveDatabase(db);
  }

  return graph;
});

ipcMain.handle('update-dependency-graph', async (event, graphId, orderedTaskIds) => {
  const db = loadDatabase();

  if (!db.dependency_graphs) {
    throw new Error('No dependency graphs found');
  }

  const graphIndex = db.dependency_graphs.findIndex(g => g.id === graphId);
  if (graphIndex === -1) {
    throw new Error('Graph not found');
  }

  db.dependency_graphs[graphIndex].ordered_task_ids = orderedTaskIds;
  db.dependency_graphs[graphIndex].updated_at = new Date().toISOString();

  saveDatabase(db);
  return db.dependency_graphs[graphIndex];
});

ipcMain.handle('add-task-to-graph', async (event, graphId, taskId) => {
  const db = loadDatabase();

  if (!db.dependency_graphs) {
    throw new Error('No dependency graphs found');
  }

  const graphIndex = db.dependency_graphs.findIndex(g => g.id === graphId);
  if (graphIndex === -1) {
    throw new Error('Graph not found');
  }

  const graph = db.dependency_graphs[graphIndex];

  if (!graph.task_ids.includes(taskId)) {
    graph.task_ids.push(taskId);
    graph.ordered_task_ids.push(taskId);
    graph.updated_at = new Date().toISOString();
    saveDatabase(db);
  }

  return graph;
});

ipcMain.handle('remove-task-from-graph', async (event, graphId, taskId) => {
  const db = loadDatabase();

  if (!db.dependency_graphs) {
    throw new Error('No dependency graphs found');
  }

  const graphIndex = db.dependency_graphs.findIndex(g => g.id === graphId);
  if (graphIndex === -1) {
    throw new Error('Graph not found');
  }

  const graph = db.dependency_graphs[graphIndex];

  graph.task_ids = graph.task_ids.filter(id => id !== taskId);
  graph.ordered_task_ids = graph.ordered_task_ids.filter(id => id !== taskId);
  graph.updated_at = new Date().toISOString();

  // Delete graph if empty
  if (graph.task_ids.length === 0) {
    db.dependency_graphs.splice(graphIndex, 1);
  }

  saveDatabase(db);
  return graph.task_ids.length > 0 ? graph : null;
});

ipcMain.handle('get-task-dependency-graph', async (event, taskId) => {
  const db = loadDatabase();

  if (!db.dependency_graphs) {
    return null;
  }

  return db.dependency_graphs.find(g => g.task_ids.includes(taskId)) || null;
});

// Codebase Scanning
ipcMain.handle('scan-codebase', async (event, boardId, options = {}) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);

  if (!board) {
    throw new Error('Board not found');
  }

  if (!board.project_path) {
    throw new Error('Board has no project path configured');
  }

  if (!codebaseScanner) {
    throw new Error('Codebase scanner not available. Please configure Claude AI API key in settings.');
  }

  // Default options: all enabled
  const scanOptions = {
    includeTechnical: options.includeTechnical !== undefined ? options.includeTechnical : true,
    includeCompetitive: options.includeCompetitive !== undefined ? options.includeCompetitive : true,
    includeReddit: options.includeReddit !== undefined ? options.includeReddit : true
  };

  console.log('[Scan] Options:', scanOptions);

  try {
    // Send progress update
    if (mainWindow) {
      mainWindow.webContents.send('codebase-scan-progress', {
        type: 'start',
        message: 'Starting codebase scan...'
      });
    }

    // Check for cached app identification
    let cachedIdentification = null;
    if (db.app_identifications) {
      cachedIdentification = db.app_identifications.find(a => a.boardId === boardId);
      if (cachedIdentification) {
        console.log('[Scan] Using cached app identification:', cachedIdentification.appType);
      }
    }

    // Perform scan with options and cached identification
    const result = await codebaseScanner.scanAndRecommend(board.project_path, boardId, scanOptions, cachedIdentification);

    // Persist codebase context
    if (!db.codebase_contexts) {
      db.codebase_contexts = [];
    }

    const contextIndex = db.codebase_contexts.findIndex(c => c.boardId === boardId);
    const context = {
      boardId,
      analysis: result.analysis,
      lastScannedAt: result.scannedAt,
      technologies: result.analysis.technologies,
      fileCount: result.analysis.fileCount
    };

    if (contextIndex >= 0) {
      db.codebase_contexts[contextIndex] = context;
    } else {
      db.codebase_contexts.push(context);
    }

    // Persist app identification (category) for reuse
    if (result.competitiveAnalysis && result.competitiveAnalysis.category) {
      if (!db.app_identifications) {
        db.app_identifications = [];
      }

      const identificationIndex = db.app_identifications.findIndex(a => a.boardId === boardId);
      const identification = {
        boardId,
        appType: result.competitiveAnalysis.category.appType,
        industry: result.competitiveAnalysis.category.industry,
        competitors: result.competitiveAnalysis.category.competitors || [],
        relevantSubreddits: result.competitiveAnalysis.category.relevantSubreddits || [],
        searchKeywords: result.competitiveAnalysis.category.searchKeywords || [],
        detectedAt: new Date().toISOString()
      };

      if (identificationIndex >= 0) {
        db.app_identifications[identificationIndex] = identification;
      } else {
        db.app_identifications.push(identification);
      }
      console.log('[Scan] Stored app identification for board', boardId);
    }

    // Persist competitive analysis
    if (result.competitiveAnalysis) {
      if (!db.competitive_analyses) {
        db.competitive_analyses = [];
      }

      const analysisIndex = db.competitive_analyses.findIndex(a => a.boardId === boardId);
      if (analysisIndex >= 0) {
        db.competitive_analyses[analysisIndex] = result.competitiveAnalysis;
      } else {
        db.competitive_analyses.push(result.competitiveAnalysis);
      }
    }

    saveDatabase(db);

    // Smarter similarity-based deduplication against existing tasks
    const existingTasks = db.tasks.filter(t => {
      const taskColumns = db.columns.filter(c => c.board_id === boardId).map(c => c.id);
      return taskColumns.includes(t.column_id);
    });

    /**
     * Calculate similarity between two strings using a combination of:
     * 1. Exact match
     * 2. Normalized word overlap (Jaccard similarity)
     * 3. Key concept matching
     */
    const calculateSimilarity = (str1, str2) => {
      // Normalize strings
      const normalize = (str) => {
        return str.toLowerCase()
          .trim()
          .replace(/[^\w\s]/g, '') // Remove punctuation
          .replace(/\s+/g, ' '); // Normalize spaces
      };

      const norm1 = normalize(str1);
      const norm2 = normalize(str2);

      // Exact match
      if (norm1 === norm2) return 1.0;

      // Extract words (remove common stop words)
      const stopWords = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'for', 'with', 'to', 'of', 'in', 'on', 'at', 'by', 'from']);
      const getWords = (str) => {
        return new Set(
          str.split(' ')
            .filter(word => word.length > 2 && !stopWords.has(word))
        );
      };

      const words1 = getWords(norm1);
      const words2 = getWords(norm2);

      if (words1.size === 0 || words2.size === 0) return 0;

      // Calculate Jaccard similarity (intersection / union)
      const intersection = new Set([...words1].filter(w => words2.has(w)));
      const union = new Set([...words1, ...words2]);
      const jaccardSimilarity = intersection.size / union.size;

      // Boost similarity if key concepts match
      const keyConceptBonus = (intersection.size >= 2) ? 0.2 : 0;

      return Math.min(1.0, jaccardSimilarity + keyConceptBonus);
    };

    const originalCount = result.recommendations.length;
    const SIMILARITY_THRESHOLD = 0.6; // 60% similarity = considered duplicate

    result.recommendations = result.recommendations.filter(rec => {
      const recTitle = rec.title;
      const recDesc = rec.description || '';

      // Check against each existing task
      for (const task of existingTasks) {
        const taskTitle = task.title;
        const taskDesc = task.description || '';

        // Compare titles
        const titleSimilarity = calculateSimilarity(recTitle, taskTitle);

        if (titleSimilarity >= SIMILARITY_THRESHOLD) {
          console.log(`[Dedup] Filtered recommendation "${recTitle}" (${(titleSimilarity * 100).toFixed(0)}% similar to existing task "${taskTitle}")`);
          return false; // Filter out
        }

        // If titles are somewhat similar (40%+), also check descriptions
        if (titleSimilarity >= 0.4 && recDesc && taskDesc) {
          const descSimilarity = calculateSimilarity(recDesc.substring(0, 200), taskDesc.substring(0, 200));

          if (descSimilarity >= SIMILARITY_THRESHOLD) {
            console.log(`[Dedup] Filtered recommendation "${recTitle}" (description ${(descSimilarity * 100).toFixed(0)}% similar to "${taskTitle}")`);
            return false; // Filter out
          }
        }
      }

      return true; // Keep this recommendation
    });

    const duplicatesRemoved = originalCount - result.recommendations.length;
    console.log(`[Dedup] Removed ${duplicatesRemoved} similar/duplicate recommendations`);

    // Send completion update
    if (mainWindow) {
      const competitiveMsg = result.competitiveRecommendations?.length > 0
        ? ` (${result.codeRecommendations?.length || 0} code + ${result.competitiveRecommendations.length} market insights)`
        : '';

      const dedupeMsg = duplicatesRemoved > 0
        ? ` - Filtered ${duplicatesRemoved} duplicate${duplicatesRemoved > 1 ? 's' : ''}`
        : '';

      mainWindow.webContents.send('codebase-scan-progress', {
        type: 'complete',
        message: `Scan complete! Generated ${result.recommendations.length} recommendations${competitiveMsg}${dedupeMsg}.`
      });
    }

    return result;
  } catch (error) {
    console.error('Codebase scan error:', error);
    if (mainWindow) {
      mainWindow.webContents.send('codebase-scan-progress', {
        type: 'error',
        message: error.message
      });
    }
    throw error;
  }
});

ipcMain.handle('create-tasks-from-recommendations', async (event, boardId, recommendations) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);

  if (!board) {
    throw new Error('Board not found');
  }

  // Find the "Backlog" column or the first column for this board
  const columns = db.columns.filter(c => c.board_id === boardId).sort((a, b) => a.position - b.position);
  if (columns.length === 0) {
    throw new Error('No columns found for this board');
  }

  const backlogColumn = columns.find(c => c.name.toLowerCase() === 'backlog') || columns[0];

  // Create tasks from recommendations
  const createdTasks = [];
  const nextTaskId = Math.max(0, ...db.tasks.map(t => t.id)) + 1;

  for (let i = 0; i < recommendations.length; i++) {
    const rec = recommendations[i];
    const task = {
      id: nextTaskId + i,
      column_id: backlogColumn.id,
      title: rec.title,
      description: rec.description,
      priority: rec.priority,
      tags: rec.tags,
      position: db.tasks.filter(t => t.column_id === backlogColumn.id).length + i,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    db.tasks.push(task);
    createdTasks.push(task);

    // Add to task history
    if (!db.task_history) {
      db.task_history = [];
    }
    db.task_history.push({
      id: db.task_history.length + 1,
      task_id: task.id,
      action: 'created_from_scan',
      details: `Created from codebase scan recommendation: ${rec.category || 'General'}`,
      created_at: new Date().toISOString()
    });
  }

  saveDatabase(db);
  return createdTasks;
});

// App Identification Management
ipcMain.handle('get-app-identification', async (event, boardId) => {
  const db = loadDatabase();

  if (!db.app_identifications) {
    return null;
  }

  const identification = db.app_identifications.find(a => a.boardId === boardId);
  return identification || null;
});

ipcMain.handle('save-app-identification', async (event, boardId, identification) => {
  const db = loadDatabase();

  if (!db.app_identifications) {
    db.app_identifications = [];
  }

  const identificationIndex = db.app_identifications.findIndex(a => a.boardId === boardId);
  const savedIdentification = {
    boardId,
    appType: identification.appType,
    industry: identification.industry,
    competitors: identification.competitors || [],
    relevantSubreddits: identification.relevantSubreddits || [],
    searchKeywords: identification.searchKeywords || [],
    updatedAt: new Date().toISOString()
  };

  if (identificationIndex >= 0) {
    // Keep the original detectedAt if it exists
    savedIdentification.detectedAt = db.app_identifications[identificationIndex].detectedAt;
    db.app_identifications[identificationIndex] = savedIdentification;
  } else {
    savedIdentification.detectedAt = new Date().toISOString();
    db.app_identifications.push(savedIdentification);
  }

  saveDatabase(db);
  console.log('[App Identification] Saved for board', boardId);
  return savedIdentification;
});

// Open file in VS Code
ipcMain.handle('open-in-vscode', async (event, filePath) => {
  const { exec } = require('child_process');
  const { promisify } = require('util');
  const execAsync = promisify(exec);

  try {
    // Try to open with 'code' command (VS Code CLI)
    await execAsync(`code "${filePath}"`);
    return { success: true };
  } catch (error) {
    console.error('Error opening in VS Code:', error);
    // Fallback: try to open with system default
    const { shell } = require('electron');
    await shell.openPath(filePath);
    return { success: true, fallback: true };
  }
});

// Version Control Handlers
ipcMain.handle('vc-init-repo', async (event, boardId) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found' };
  }
  return await VersionControlService.initRepo(board.project_path);
});

ipcMain.handle('vc-get-changelog', async (event, boardId, limit) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found', commits: [] };
  }
  return await VersionControlService.getChangelog(board.project_path, limit);
});

ipcMain.handle('vc-get-status', async (event, boardId) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found', files: [] };
  }
  return await VersionControlService.getStatus(board.project_path);
});

ipcMain.handle('vc-commit', async (event, boardId, message, files) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found' };
  }
  return await VersionControlService.commit(board.project_path, message, files);
});

ipcMain.handle('vc-rollback', async (event, boardId, commitHash) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found' };
  }
  return await VersionControlService.rollbackToCommit(board.project_path, commitHash);
});

ipcMain.handle('vc-get-branches', async (event, boardId) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found', branches: [] };
  }
  return await VersionControlService.getBranches(board.project_path);
});

ipcMain.handle('vc-create-branch', async (event, boardId, branchName) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found' };
  }
  return await VersionControlService.createBranch(board.project_path, branchName);
});

ipcMain.handle('vc-switch-branch', async (event, boardId, branchName) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found' };
  }
  return await VersionControlService.switchBranch(board.project_path, branchName);
});

ipcMain.handle('vc-create-tag', async (event, boardId, tagName, message) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found' };
  }
  return await VersionControlService.createTag(board.project_path, tagName, message);
});

ipcMain.handle('vc-push', async (event, boardId, remote, branch) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found' };
  }
  return await VersionControlService.push(board.project_path, remote, branch);
});

ipcMain.handle('vc-get-detailed-diff', async (event, boardId, target) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found', files: [], fullDiff: '' };
  }
  return await VersionControlService.getDetailedDiff(board.project_path, target);
});

ipcMain.handle('vc-get-remote-url', async (event, boardId, remote) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found', url: '', originalUrl: '' };
  }
  return await VersionControlService.getRemoteUrl(board.project_path, remote);
});

ipcMain.handle('vc-get-commit-url', async (event, boardId, commitHash) => {
  const db = loadDatabase();
  const board = db.boards.find(b => b.id === boardId);
  if (!board || !board.project_path) {
    return { success: false, error: 'Board or project path not found', url: '' };
  }
  return await VersionControlService.getCommitUrl(board.project_path, commitHash);
});

ipcMain.handle('vc-open-diff-in-vscode', async (event, filePath, commitHash) => {
  const { exec } = require('child_process');
  const { promisify } = require('util');
  const execAsync = promisify(exec);

  try {
    // Open diff in VS Code using git diff command
    if (commitHash) {
      await execAsync(`code --diff "${filePath}" "${filePath}" --wait`);
    } else {
      // Compare working copy with HEAD
      await execAsync(`code --diff "HEAD:${filePath}" "${filePath}"`);
    }
    return { success: true };
  } catch (error) {
    console.error('Error opening diff in VS Code:', error);
    return { success: false, error: error.message };
  }
});

app.whenReady().then(() => {
  dbPath = getDataPath();
  settingsPath = getSettingsPath();
  console.log('Database path:', dbPath);
  console.log('Settings path:', settingsPath);
  loadDatabase();
  loadSettings();

  // Initialize services
  const db = loadDatabase();
  const aiUser = db.users?.find(u => u.type === 'ai');
  if (aiUser && aiUser.api_key) {
    claudeService = new ClaudeService(aiUser.api_key);
    redditService = new RedditService();
    competitiveAnalyzer = new CompetitiveAnalyzer(claudeService, redditService);
    codebaseScanner = new CodebaseScanner(claudeService, redditService, competitiveAnalyzer);
  }

  createWindow();
  setupFileWatcher();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
