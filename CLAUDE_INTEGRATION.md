# 🤖 Claude AI Integration Guide

## Overview

The PM Desktop Tool now features full Claude AI integration for task management and intelligent task description improvement. This allows you to:

- **Assign tasks to Claude AI** as if it were another team member
- **Automatically improve task descriptions** using Claude's language understanding
- **Collaborate with AI** on project planning and execution

---

## 🚀 Quick Start

### 1. Get Your API Key

1. Visit [console.anthropic.com](https://console.anthropic.com/)
2. Sign up or log in to your account
3. Navigate to API Keys section
4. Create a new API key (starts with `sk-ant-...`)
5. Copy the key (you won't be able to see it again!)

### 2. Add Claude as a User

1. Click **⚙️ Settings** in the top-right header
2. In the "Users & AI Assistants" section, click **➕ Add User/AI**
3. Select **🤖 AI Assistant (Claude)** as the user type
4. Enter a name (e.g., "Claude AI")
5. Enter an email (e.g., "claude@ai.local")
6. Paste your **Anthropic API Key**
7. Click **✅ Add AI Assistant**

That's it! Claude is now ready to help with your tasks.

---

## 📝 Features

### 1. AI-Powered Task Description Improvement

The **✨ Magic** button uses Claude to intelligently reorganize and enhance task descriptions:

**What it does:**
- Adds markdown formatting for better readability
- Organizes content into clear sections
- Structures requirements and acceptance criteria
- Preserves all original information without adding new content

**How to use:**
1. Open any task
2. Write a rough description (can be messy notes!)
3. Click **✨ Magic** button
4. Claude will reorganize and format it automatically
5. Review and save

**Example transformation:**

**Before:**
```
need to add user auth, should use jwt tokens,
need login and logout, hash passwords with bcrypt
store sessions in db
```

**After:**
```markdown
## Task: Implement User Authentication

### Requirements
- JWT-based authentication
- Login and logout endpoints
- Password hashing with bcrypt
- Session management in database

### Technical Details
- **Framework:** To be determined
- **Auth Library:** JWT tokens
- **Security:** bcrypt for password hashing

### Acceptance Criteria
- [ ] User can login with credentials
- [ ] JWT tokens are issued on successful login
- [ ] Passwords are securely hashed
- [ ] Sessions are persisted in database
- [ ] User can logout and invalidate session
```

### 2. Task Assignment to Claude

You can assign tasks directly to Claude AI:

1. Open any task
2. Scroll to **Assigned To** dropdown
3. Select **🤖 Claude AI**
4. Save the task

This is useful for:
- Marking tasks that need AI assistance
- Organizing work between human and AI team members
- Tracking which tasks Claude has helped with

### 3. User Management

Manage both human team members and AI assistants:

- **Add humans:** Regular team members
- **Add AI assistants:** Claude instances with different API keys
- **View all users:** See who's assigned to what

---

## 💰 API Costs & Rate Limits

### Model Used

The app uses **Claude 3.5 Haiku** by default for optimal cost/performance:

- **Input:** $0.80 per million tokens
- **Output:** $4.00 per million tokens
- **Speed:** Very fast responses

### Rate Limits

Conservative rate limits are built-in to protect your API budget:

| Limit Type | Value |
|------------|-------|
| Requests per minute | 50 |
| Input tokens per minute | 50,000 |
| Output tokens per minute | 10,000 |

These limits are **per application instance**, not per API account.

### Estimated Costs

Typical task description improvement:
- **Input tokens:** 200-500 (your rough description)
- **Output tokens:** 300-800 (formatted description)
- **Cost per request:** $0.001 - $0.004 (less than half a cent!)

With $100 credit, you can improve **25,000 - 50,000 task descriptions**! 🎉

---

## 🔒 Security & Privacy

### API Key Storage

- API keys are stored **locally** in your app's data file
- Located at: `~/Library/Application Support/pm-desktop-tool/data.json`
- **Never transmitted** except to Anthropic's API
- **Never logged** or exposed in the UI (shown as password field)

### Data Privacy

- Task descriptions are sent to Anthropic's API for processing
- Anthropic's data policy: [anthropic.com/legal/privacy](https://www.anthropic.com/legal/privacy)
- No data is stored by this app beyond local JSON file
- You control all data - delete the JSON file to remove everything

---

## 🛠️ Troubleshooting

### "Claude AI service not available"

This means no API key is configured. Solutions:

1. Go to **⚙️ Settings**
2. Check if you have an AI user added
3. If not, add one with your API key
4. If yes, try deleting and re-adding with a fresh API key

### "Rate limit reached. Waiting..."

You're hitting the built-in rate limits. This is normal and protects your budget:

- Wait a few seconds and try again
- The app will automatically wait and retry
- Consider spacing out multiple improvements

### API Key Not Working

Verify your key:

1. Check it starts with `sk-ant-`
2. Test it at [console.anthropic.com](https://console.anthropic.com/)
3. Ensure you have available credits
4. Try creating a new API key

### Magic Button Does Nothing

Check browser console (Cmd+Option+I) for errors:

- If you see "Not available", API key is missing
- If you see network errors, check internet connection
- Try closing and reopening the task detail panel

---

## 📊 Monitoring Usage

### In the Console

When running in dev mode (`npm run dev`), you'll see:

```
✅ Claude service initialized (model: claude-3-5-haiku-20241022)
   Rate limits: 50 req/min, 50000 input tokens/min, 10000 output tokens/min

Claude API usage: 342 input, 581 output tokens
```

### In Anthropic Console

Visit [console.anthropic.com](https://console.anthropic.com/) to:

- View real-time API usage
- Check remaining credits
- See request history
- Monitor costs

---

## 🎯 Best Practices

### 1. Write First, Improve Later

- Jot down rough notes quickly
- Don't worry about formatting
- Use the Magic button when ready

### 2. Review AI Output

- Always review what Claude generates
- It reorganizes but won't change meaning
- Edit if something doesn't look right

### 3. Use Markdown

Claude outputs markdown formatting:
- `**bold**` for emphasis
- `- lists` for organization
- `## headings` for structure
- `` `code` `` for technical terms

### 4. Batch Similar Tasks

If improving many tasks:
- Wait a few seconds between requests
- Rate limits reset every minute
- Be mindful of API costs

---

## 🔮 Future Enhancements

Potential features for future versions:

- [ ] Multi-turn conversations with Claude about tasks
- [ ] Automatic task breakdown and subtask generation
- [ ] Code generation for technical tasks
- [ ] Integration with GitHub/GitLab for code-related tasks
- [ ] Custom prompts and templates
- [ ] Usage analytics and cost tracking
- [ ] Multiple AI models (Sonnet, Opus)

---

## 🐛 Known Issues

1. **First request slow:** Claude's first API call may take 2-3 seconds
2. **No undo:** Magic button changes are immediate (manually revert if needed)
3. **API key visible in data.json:** Keep that file secure

---

## 📞 Support

**Issues or Questions?**

- Check this documentation first
- Review the main README.md
- Check Anthropic's API docs: [docs.anthropic.com](https://docs.anthropic.com/)
- Open an issue on GitHub

**API Support:**

- Anthropic Support: support@anthropic.com
- API Status: [status.anthropic.com](https://status.anthropic.com/)

---

## 🎉 Enjoy!

You now have an AI-powered project management assistant at your fingertips. Use Claude to:

- **Organize** messy thoughts into structured tasks
- **Clarify** vague requirements
- **Format** descriptions for better readability
- **Collaborate** with AI on complex projects

Happy building! 🚀
