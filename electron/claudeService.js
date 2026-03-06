/**
 * Claude AI Service for Task Description Improvement
 * Uses Anthropic's Claude API with rate limiting to prevent excessive API usage
 */

const { Anthropic } = require('@anthropic-ai/sdk');

class ClaudeService {
  /**
   * Rate limit configurations for different models
   */
  static RATE_LIMITS = {
    'claude-3-opus-20240229': {
      requests_per_minute: 50, // Conservative limit
      input_tokens_per_minute: 40000,
      output_tokens_per_minute: 8000
    },
    'claude-3-haiku-20240307': {
      requests_per_minute: 50,
      input_tokens_per_minute: 50000,
      output_tokens_per_minute: 10000
    },
    'claude-3-5-haiku-20241022': {
      requests_per_minute: 50,
      input_tokens_per_minute: 50000,
      output_tokens_per_minute: 10000
    }
  };

  constructor(apiKey, model = 'claude-3-5-haiku-20241022') {
    if (!apiKey) {
      console.error('No Anthropic API key provided');
      this.client = null;
      return;
    }

    this.model = model;
    this.rate_limits = ClaudeService.RATE_LIMITS[model] || ClaudeService.RATE_LIMITS['claude-3-5-haiku-20241022'];

    // Rate limiting tracking
    this.request_times = [];
    this.input_tokens = [];
    this.output_tokens = [];

    try {
      this.client = new Anthropic({ apiKey });
      console.log(`✅ Claude service initialized (model: ${model})`);
      console.log(`   Rate limits: ${this.rate_limits.requests_per_minute} req/min, ` +
                  `${this.rate_limits.input_tokens_per_minute} input tokens/min, ` +
                  `${this.rate_limits.output_tokens_per_minute} output tokens/min`);
    } catch (error) {
      console.error('Error initializing Claude:', error);
      this.client = null;
    }
  }

  isAvailable() {
    return this.client !== null;
  }

  /**
   * Check if we're within rate limits, wait if necessary
   */
  async checkRateLimits(estimatedInputTokens = 500, estimatedOutputTokens = 300) {
    const currentTime = Date.now();
    const minuteAgo = currentTime - 60000;

    // Remove requests older than 1 minute
    const recentIndices = this.request_times.findIndex(t => t >= minuteAgo);
    if (recentIndices > 0) {
      this.request_times = this.request_times.slice(recentIndices);
      this.input_tokens = this.input_tokens.slice(recentIndices);
      this.output_tokens = this.output_tokens.slice(recentIndices);
    }

    // Check request rate limit
    if (this.request_times.length >= this.rate_limits.requests_per_minute) {
      const waitTime = 60000 - (currentTime - this.request_times[0]);
      if (waitTime > 0) {
        console.warn(`Rate limit reached. Waiting ${(waitTime / 1000).toFixed(1)}s...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return this.checkRateLimits(estimatedInputTokens, estimatedOutputTokens);
      }
    }

    // Check input token rate limit
    const totalInputTokens = this.input_tokens.reduce((sum, t) => sum + t, 0) + estimatedInputTokens;
    if (totalInputTokens > this.rate_limits.input_tokens_per_minute) {
      const waitTime = this.request_times.length > 0 ? 60000 - (currentTime - this.request_times[0]) : 60000;
      if (waitTime > 0) {
        console.warn(`Input token limit reached. Waiting ${(waitTime / 1000).toFixed(1)}s...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return this.checkRateLimits(estimatedInputTokens, estimatedOutputTokens);
      }
    }

    // Check output token rate limit
    const totalOutputTokens = this.output_tokens.reduce((sum, t) => sum + t, 0) + estimatedOutputTokens;
    if (totalOutputTokens > this.rate_limits.output_tokens_per_minute) {
      const waitTime = this.request_times.length > 0 ? 60000 - (currentTime - this.request_times[0]) : 60000;
      if (waitTime > 0) {
        console.warn(`Output token limit reached. Waiting ${(waitTime / 1000).toFixed(1)}s...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return this.checkRateLimits(estimatedInputTokens, estimatedOutputTokens);
      }
    }
  }

  /**
   * Record a request for rate limiting
   */
  recordRequest(inputTokens, outputTokens) {
    this.request_times.push(Date.now());
    this.input_tokens.push(inputTokens);
    this.output_tokens.push(outputTokens);
  }

  /**
   * Generate text from prompt using Claude with rate limiting
   */
  async generate(prompt, maxTokens = 1024, temperature = 0.7, model = null) {
    if (!this.isAvailable()) {
      throw new Error('Claude service not available');
    }

    // Use provided model or fall back to default
    const modelToUse = model || this.model;

    // Estimate tokens (rough: 1 token ≈ 4 characters)
    const estimatedInputTokens = Math.ceil(prompt.length / 4);
    const estimatedOutputTokens = maxTokens;

    // Check rate limits before making request
    await this.checkRateLimits(estimatedInputTokens, estimatedOutputTokens);

    try {
      const message = await this.client.messages.create({
        model: modelToUse,
        max_tokens: maxTokens,
        temperature: temperature,
        messages: [
          { role: 'user', content: prompt }
        ]
      });

      // Record actual usage for rate limiting
      const actualInputTokens = message.usage.input_tokens;
      const actualOutputTokens = message.usage.output_tokens;
      this.recordRequest(actualInputTokens, actualOutputTokens);

      console.log(`Claude API usage: ${actualInputTokens} input, ${actualOutputTokens} output tokens`);

      return message.content[0].text.trim();
    } catch (error) {
      console.error('Error generating response:', error);
      // Still record the request attempt for rate limiting
      this.recordRequest(estimatedInputTokens, 0);
      throw error;
    }
  }

  /**
   * Generate an implementation plan for a task (used by Magic Button)
   */
  async improveTaskDescription(description, taskContext = {}) {
    const prompt = `You are an expert software engineer creating an implementation plan.

Task Title: ${taskContext.title || 'Untitled Task'}
${taskContext.priority ? `Priority: ${taskContext.priority}` : ''}
${taskContext.tags ? `Tags: ${taskContext.tags.join(', ')}` : ''}

Task Description:
${description}

Create a detailed implementation plan that includes:

### Implementation Plan
[Brief overview of the approach]

### Files to Create/Modify

For each file, use EXACTLY this format:

#### File: path/to/file.ext
**Action:** CREATE
**Reason:** Why this file is needed

\`\`\`language
[Describe what code should go here - be specific about functions, classes, logic]
\`\`\`

### Testing
[How to test the implementation]

IMPORTANT:
- Use the EXACT format shown above (#### File:, **Action:**, code blocks)
- Be specific about file paths, function names, and logic
- Describe what code should be written (the AI will write the actual code later)
- Include all necessary files (components, services, tests, etc.)
- Consider error handling and edge cases

Return ONLY the implementation plan in markdown format.`;

    return await this.generate(prompt, 2048, 0.3);
  }

  /**
   * Generate a task breakdown for an AI agent
   */
  async generateTaskBreakdown(task) {
    const prompt = `You are an expert software engineer breaking down a task for implementation.

Task: ${task.title}

Description:
${task.description || 'No description provided'}

Priority: ${task.priority}
${task.tags ? `Tags: ${task.tags.join(', ')}` : ''}

Please create a detailed implementation breakdown including:
1. **Analysis**: What needs to be understood first
2. **Steps**: Numbered action items to complete the task
3. **Technical Details**: Key considerations and approaches
4. **Acceptance Criteria**: How to verify completion

Format as markdown. Be specific and actionable.`;

    return await this.generate(prompt, 1500, 0.5);
  }

  /**
   * Get usage statistics
   */
  getUsageStats() {
    const totalInputTokens = this.input_tokens.reduce((sum, t) => sum + t, 0);
    const totalOutputTokens = this.output_tokens.reduce((sum, t) => sum + t, 0);
    const totalRequests = this.request_times.length;

    return {
      total_requests: totalRequests,
      total_input_tokens: totalInputTokens,
      total_output_tokens: totalOutputTokens,
      estimated_cost: (totalInputTokens * 0.000003 + totalOutputTokens * 0.000015).toFixed(4), // Haiku pricing
      requests_in_last_minute: this.request_times.filter(t => t >= Date.now() - 60000).length
    };
  }
}

module.exports = ClaudeService;
