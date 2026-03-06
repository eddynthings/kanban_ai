# 📋 PM Desktop Tool

A minimalist Kanban-style project management desktop application built for AI-human collaboration. This Electron + React app runs entirely locally on your Mac (Apple Silicon optimized) without needing Docker or external servers.

## ✨ Features

- **Kanban Board**: Drag-and-drop tasks between columns (Backlog → To Do → In Progress → In Review → Done)
- **🤖 Claude AI Integration**: Direct API integration for intelligent task description improvement
- **👥 User Management**: Assign tasks to team members or AI assistants
- **✨ Magic Button**: AI-powered task description formatting and organization
- **📎 File Attachments**: Attach images and files to tasks
- **📝 Markdown Support**: Rich text formatting with live preview
- **File Watcher**: Automatically import tasks created by AI assistants
- **Local JSON Database**: All data stored locally in a simple JSON file
- **Task Management**: Create, update, delete, and move tasks with full CRUD operations
- **Apple Silicon Native**: Optimized for M1/M2/M3 Macs
- **No Server Required**: Runs entirely offline (except Claude API calls)

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- macOS with Apple Silicon (M1/M2/M3)

### Installation

```bash
# Navigate to project directory
cd pm_desktop_tool

# Install dependencies
npm install

# Start development mode
npm run dev
```

The app will open automatically in a new window.

### Building for Production

```bash
# Build macOS .dmg installer (Apple Silicon)
npm run build:mac
```

The installer will be created in the `dist/` directory.

## 🤖 Claude AI Setup

**New Feature!** The app now includes direct Claude AI integration for intelligent task management.

### Quick Setup

1. Click **⚙️ Settings** in the top-right header
2. Click **➕ Add User/AI**
3. Select **🤖 AI Assistant (Claude)**
4. Enter your Anthropic API key (get one at [console.anthropic.com](https://console.anthropic.com/))
5. Click **✅ Add AI Assistant**

That's it! Now you can:
- Use the **✨ Magic** button to improve task descriptions
- Assign tasks to Claude AI
- Collaborate with AI on project planning

**See [CLAUDE_INTEGRATION.md](./CLAUDE_INTEGRATION.md) for full documentation.**

## 📖 Usage

### Manual Task Creation

1. Click **"+ Add Task"** at the bottom of any column
2. Enter task title and press Enter or click "Add"
3. Click on a task card to open the detail panel
4. Edit description, priority, tags, and other properties
5. Drag and drop tasks between columns to update their status

### AI-Assisted Task Creation

The app watches a special directory for new task files created by AI assistants like Claude Code.

#### Get the Watch Path

1. Click **"📁 Copy Import Path"** in the header
2. The path will be copied to your clipboard

#### Create Tasks via AI

When working with Claude Code or other AI assistants, you can ask them to create task files:

**Example prompt:**
```
Create a new task for implementing user authentication.
Save it as a JSON file to [paste import path here]/new-task.json
```

**Task File Format:**
```json
{
  "columnId": 2,
  "title": "Implement user authentication",
  "description": "Add JWT-based authentication with login/logout endpoints",
  "priority": "high",
  "tags": ["backend", "security", "api"]
}
```

**Column IDs:**
- 1: Backlog
- 2: To Do
- 3: In Progress
- 4: In Review
- 5: Done

The app will automatically:
1. Detect the new JSON file
2. Import the task into the database
3. Display it on the board
4. Delete the import file

### Task Properties

- **Title**: Short task name (required)
- **Description**: Detailed task description (supports Markdown!)
- **Priority**: Low, Medium, High, or Urgent
- **Tags**: Categorize tasks (e.g., "frontend", "bug", "feature")
- **Assigned To**: Assign to team members or AI assistants
- **Attachments**: Upload images and files
- **Timestamps**: Created and updated dates tracked automatically

### Using the Magic Button

The **✨ Magic** button uses Claude AI to intelligently improve your task descriptions:

1. Write a rough task description (don't worry about formatting!)
2. Click **✨ Magic** button
3. Claude reorganizes and formats it with proper markdown
4. Review and save

**Example:**
```
Before: "need login page with email password validation remember me checkbox"

After:
## Task: Create Login Page

### Requirements
- Email input field with validation
- Password input field
- "Remember me" checkbox
- Form submission handling

### Acceptance Criteria
- [ ] Email validates proper format
- [ ] Password meets security requirements
- [ ] Remember me persists session
- [ ] Form handles errors gracefully
```

## 🏗️ Project Structure

```
pm_desktop_tool/
├── electron/
│   ├── main.js          # Electron main process (database, file watcher)
│   └── preload.js       # IPC bridge (security layer)
├── src/
│   ├── components/      # React components
│   │   ├── Board.tsx
│   │   ├── Column.tsx
│   │   ├── TaskCard.tsx
│   │   ├── TaskDetail.tsx
│   │   ├── Header.tsx
│   │   └── CreateTaskForm.tsx
│   ├── store/
│   │   └── useBoardStore.ts   # Zustand state management
│   ├── types/
│   │   └── index.ts           # TypeScript types
│   ├── App.tsx
│   └── main.tsx
├── package.json
└── vite.config.ts
```

## 🛠️ Technology Stack

- **Electron 28**: Desktop app framework
- **React 18**: UI framework
- **TypeScript**: Type safety
- **Vite**: Build tool
- **Zustand**: State management
- **@dnd-kit**: Drag-and-drop functionality
- **chokidar**: File system watcher
- **@anthropic-ai/sdk**: Claude AI integration
- **react-markdown**: Markdown rendering
- **remark-gfm**: GitHub Flavored Markdown support

## 💾 Data Storage

All data is stored in a local JSON file:

**Location:** `~/Library/Application Support/pm-desktop-tool/data.json`

**Data Structure:**
- `boards` - Project boards
- `columns` - Board columns
- `tasks` - Task items with assignments and attachments
- `users` - Team members and AI assistants
- `task_history` - Audit trail of task changes

**Note:** API keys for AI users are stored in this file. Keep it secure!

## 🤖 AI Integration Examples

### Example 1: Creating a Task via Claude Code

```
Hey Claude, I need to add a new task to my PM board.
Create a JSON file at [your-watch-path]/task-1.json with this info:
- Title: "Refactor user service"
- Description: "Extract common logic into reusable utilities"
- Priority: medium
- Tags: ["refactor", "backend"]
- Column: 2 (To Do)
```

### Example 2: Bulk Task Creation

```
Create 5 tasks for a new feature implementation.
Save them as separate JSON files in [your-watch-path]/:
1. Design database schema (column 1, high priority)
2. Create API endpoints (column 2, high priority)
3. Implement business logic (column 2, medium priority)
4. Write unit tests (column 2, medium priority)
5. Update documentation (column 2, low priority)
```

### Example 3: Updating Task Status

When you complete a task:
1. Open task details in the app
2. Update the description with completion notes
3. Drag to "Done" column
4. Or ask AI: "Mark task #42 as complete and move to Done"

## 🔧 Development

### Running in Development Mode

```bash
npm run dev
```

This starts:
- Vite dev server on `http://localhost:3000`
- Electron app with hot reload
- DevTools automatically opened

### Debugging

- **React DevTools**: Available in the Electron window
- **Console**: Check both browser console and terminal output
- **Database**: Use any SQLite browser to inspect the .db file

## 📝 Future Enhancements

Potential features to add:

- [ ] Multiple boards support
- [ ] Task attachments (files, images)
- [ ] Search and filter tasks
- [ ] Reports and analytics (burndown charts, velocity)
- [ ] Export to CSV/JSON
- [ ] Keyboard shortcuts
- [ ] Dark mode
- [ ] Task comments and activity feed
- [ ] Due dates and reminders
- [ ] Custom column creation
- [ ] Sub-tasks and checklists

## 🐛 Troubleshooting

**App won't start:**
- Check Node.js version: `node -v` (should be 18+)
- Delete `node_modules` and run `npm install` again

**Tasks not appearing:**
- Check if database was created: `~/Library/Application Support/pm-desktop-tool/`
- Look for errors in the terminal or DevTools console

**File watcher not working:**
- Verify watch path exists: Click "Copy Import Path" button
- Check file permissions on the watch directory
- Ensure JSON files are valid format

**Drag-and-drop not working:**
- Try refreshing the app (Cmd+R in the Electron window)
- Check browser console for errors

## 📄 License

MIT

## 🤝 Contributing

This is a personal tool, but feel free to fork and customize for your needs!

---

**Built with ❤️ for AI-human collaboration**
