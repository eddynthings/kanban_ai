# Quick Start Guide

## Installation & First Run

```bash
# 1. Install dependencies
npm install

# 2. Start the app
npm run dev
```

The app will automatically:
- Start Vite dev server on port 3000
- Open Electron window
- Create SQLite database
- Set up file watcher

## First Time Setup

1. **Default Board**: A "Main Board" is created automatically with 5 columns:
   - Backlog
   - To Do
   - In Progress
   - In Review
   - Done

2. **Get Import Path**: Click "📁 Copy Import Path" button to get the directory where AI can create task files

3. **Create Your First Task**: Click "+ Add Task" in any column

## Using with Claude Code (or other AI assistants)

### Step 1: Get the Import Directory

```
Click the "📁 Copy Import Path" button in the app header
```

### Step 2: Ask AI to Create Tasks

**Example Prompt for Claude Code:**

```
I need you to create a task file for my PM tool.
Save this JSON to [paste-your-import-path]/task-auth.json:

{
  "columnId": 2,
  "title": "Add user authentication",
  "description": "Implement JWT authentication with login/logout",
  "priority": "high",
  "tags": ["backend", "security"]
}
```

### Step 3: Watch it Appear

The app will automatically:
1. Detect the new JSON file
2. Import it into the database
3. Show it on your board
4. Delete the source file

## Column IDs Reference

When creating task files, use these column IDs:

```json
{
  "columnId": 1,  // Backlog
  "columnId": 2,  // To Do
  "columnId": 3,  // In Progress
  "columnId": 4,  // In Review
  "columnId": 5   // Done
}
```

## Priority Levels

```json
{
  "priority": "low",      // Green
  "priority": "medium",   // Orange (default)
  "priority": "high",     // Red
  "priority": "urgent"    // Dark Red
}
```

## Common Workflows

### Planning a New Feature

1. **Brainstorm with AI**: Ask Claude to break down the feature into tasks
2. **Bulk Create**: Have AI create multiple JSON files
3. **Organize**: Drag tasks to appropriate columns
4. **Refine**: Click tasks to add details, tags, descriptions

### During Development

1. **Move to In Progress**: Drag task when you start working
2. **Update Progress**: Click task, add notes in description
3. **Track Changes**: All updates are timestamped automatically
4. **Complete**: Drag to Done column when finished

### Daily Standup

1. Look at "In Progress" column for current work
2. Review "Done" for completed items
3. Check "To Do" for next priorities
4. Move blocked items back to appropriate columns

## Keyboard Tips

- Click task card to open details
- Drag and drop to move between columns
- Press Enter in title input to create task quickly
- Use Tab to navigate form fields

## Data Location

Everything is stored locally at:
```
~/Library/Application Support/pm-desktop-tool/pm-tool.db
```

Import directory is at:
```
~/Library/Application Support/pm-desktop-tool/tasks-import/
```

## Building for Distribution

```bash
# Create .dmg installer for macOS (Apple Silicon)
npm run build:mac
```

Installer will be in `dist/` directory.

## Troubleshooting

**"npm install" fails:**
```bash
# Try cleaning and reinstalling
rm -rf node_modules package-lock.json
npm install
```

**App won't start:**
```bash
# Check Node version (should be 18+)
node -v

# Try reinstalling Electron
npm install electron --save-dev
```

**Database issues:**
```bash
# Delete database and restart (will lose data!)
rm ~/Library/Application\ Support/pm-desktop-tool/pm-tool.db
npm run dev
```

**File watcher not working:**
- Make sure directory has write permissions
- Check JSON format is valid
- Look for errors in terminal/console

## Next Steps

1. ✅ Create your first tasks manually
2. ✅ Try importing via JSON file
3. ✅ Organize tasks by priority and tags
4. ✅ Use with Claude Code to plan projects
5. ✅ Build a .dmg to use without terminal

Enjoy organizing your projects! 🚀
