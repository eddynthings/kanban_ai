/**
 * Competitive Analysis Service
 * Combines codebase analysis with Reddit research to find competitive insights
 */
class CompetitiveAnalyzer {
  constructor(claudeService, redditService) {
    this.claudeService = claudeService;
    this.redditService = redditService;
  }

  /**
   * Identify app category and competitors from codebase
   */
  async identifyAppCategory(codebaseAnalysis) {
    if (!this.claudeService || !this.claudeService.isAvailable()) {
      throw new Error('Claude AI service not available');
    }

    // Build detailed project context
    const packageInfo = codebaseAnalysis.packageJson || {};
    const projectName = packageInfo.name || 'Unknown Project';
    const projectDescription = packageInfo.description || '';
    const dependencies = Object.keys(packageInfo.dependencies || {});
    const devDependencies = Object.keys(packageInfo.devDependencies || {});

    // Extract key technology indicators
    const hasElectron = dependencies.includes('electron') || devDependencies.includes('electron');
    const hasReact = dependencies.includes('react') || dependencies.includes('react-dom');
    const hasVue = dependencies.includes('vue');
    const hasAngular = dependencies.includes('@angular/core');
    const hasExpress = dependencies.includes('express');
    const hasNext = dependencies.includes('next');

    // Get sample code snippets
    const sampleFiles = codebaseAnalysis.sampleFiles || [];
    let codeSnippets = '';
    if (sampleFiles.length > 0) {
      codeSnippets = '\nSAMPLE CODE FILES:\n';
      sampleFiles.slice(0, 3).forEach(file => {
        const preview = file.content.substring(0, 2000); // First 2000 chars
        codeSnippets += `\n--- ${file.path} ---\n${preview}\n`;
      });
    }

    const prompt = `You are analyzing a software project to identify its category, competitors, and relevant discussion communities.

PROJECT CONTEXT:
- Project Name: "${projectName}"
- Description: "${projectDescription || 'Not provided'}"
- Technologies: ${codebaseAnalysis.technologies.join(', ')}
- Total Files: ${codebaseAnalysis.fileCount}
- Source Code Files: ${codebaseAnalysis.categories.source}
- Test Files: ${codebaseAnalysis.categories.tests}
- Config Files: ${codebaseAnalysis.categories.config}
${hasElectron ? '- Desktop Application: Uses Electron framework\n' : ''}${hasReact ? '- Frontend Framework: React\n' : ''}${hasVue ? '- Frontend Framework: Vue\n' : ''}${hasAngular ? '- Frontend Framework: Angular\n' : ''}${hasExpress ? '- Backend: Express.js\n' : ''}${hasNext ? '- Framework: Next.js\n' : ''}
KEY DEPENDENCIES (${dependencies.length} total):
${dependencies.slice(0, 15).map(dep => `  - ${dep}`).join('\n')}

${codebaseAnalysis.readme ? `README CONTENT:
${codebaseAnalysis.readme.substring(0, 1500)}
` : 'No README available.'}
${codeSnippets}

TASK: Based on the above information, determine:
1. **App Type**: What kind of application is this? (e.g., "Project Management Desktop App", "E-commerce Platform", "Developer Tool", "Social Media App", etc.)
2. **Industry**: What industry/domain does this serve? (e.g., "Productivity", "E-commerce", "Healthcare", "Education", etc.)
3. **Competitors**: List 5 real, well-known competing products or services
4. **Relevant Subreddits**: List 10-15 active subreddits where users discuss this type of application. Choose from these categories:
   - Startup/Entrepreneurship: startups, Entrepreneur, SideProject, IMadeThis, EntrepreneurRideAlong, smallbusiness, sweatystartup, alphaandbetausers
   - Software/Product: SaaS, indiehackers, softwaredevelopment, webdev, programming, learnprogramming
   - Business Problems: mildlyinfuriating, assholedesign, freelance, RemoteWork, sales, marketing
   - Productivity: productivity, notion, ObsidianMD, automation, LifeProTips
   - Tech: technology, Futurology, artificial, MachineLearning
   - Industry-specific: RealEstate, ecommerce, shopify, AmazonSeller, SEO, PPC, Accounting, digitalnomad, podcasting, youtubers, ContentCreation
5. **Search Keywords**: List 5-7 search terms users would use when looking for solutions or discussing problems related to this type of app

IMPORTANT REQUIREMENTS:
- If you cannot determine specific details, make reasonable inferences based on the technology stack and project structure
- Use actual competitor names (real products/services)
- Use real subreddit names WITHOUT the "r/" prefix (just "productivity" not "r/productivity")
- Make search keywords specific to the problem domain
- DO NOT use "N/A", "Unknown", "Unspecified", or similar placeholders
- Be specific and concrete in your analysis
- Look at the actual CODE to understand what the app does

Respond with ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "appType": "Specific description of what this application does (e.g., 'Kanban Project Management Desktop App', 'E-commerce Platform', etc.)",
  "industry": "Primary industry or domain (e.g., 'Productivity', 'E-commerce', etc.)",
  "competitors": ["Real Competitor 1", "Real Competitor 2", "Real Competitor 3", "Real Competitor 4", "Real Competitor 5"],
  "relevantSubreddits": ["subreddit1", "subreddit2", "subreddit3", "... 10-15 total subreddits"],
  "searchKeywords": ["specific keyword 1", "specific keyword 2", "... 5-7 total keywords"]
}

EXAMPLE for a project management tool:
{
  "appType": "Kanban-style Project Management Desktop Application",
  "industry": "Productivity",
  "competitors": ["Trello", "Asana", "Monday.com", "Jira", "ClickUp"],
  "relevantSubreddits": ["productivity", "SaaS", "indiehackers", "startups", "Entrepreneur", "smallbusiness", "freelance", "RemoteWork", "webdev", "programming", "notion", "automation"],
  "searchKeywords": ["project management", "kanban board", "task tracking", "team collaboration", "workflow management", "productivity tool", "task manager"]
}`;

    try {
      console.log('[CompetitiveAnalyzer] Sending app identification prompt...');
      console.log('[CompetitiveAnalyzer] Prompt length:', prompt.length, 'characters');

      // Use Haiku model for faster, cheaper testing
      const response = await this.claudeService.generate(prompt, 2048, 0.3, 'claude-3-haiku-20240307');

      console.log('[CompetitiveAnalyzer] Claude response:', response.substring(0, 500));

      // Extract JSON
      let jsonText = response.trim();
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.replace(/^```json\n?/, '').replace(/\n?```$/, '');
      } else if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/^```\n?/, '').replace(/\n?```$/, '');
      }

      const objectMatch = jsonText.match(/\{[\s\S]*\}/);
      if (objectMatch) {
        jsonText = objectMatch[0];
      }

      const parsed = JSON.parse(jsonText);

      // Fix subreddit names - remove "r/" prefix if Claude included it
      if (parsed.relevantSubreddits) {
        parsed.relevantSubreddits = parsed.relevantSubreddits.map(sub =>
          sub.startsWith('r/') ? sub.substring(2) : sub
        );
      }

      console.log('[CompetitiveAnalyzer] ✅ Successfully parsed app category:', parsed.appType);
      console.log('[CompetitiveAnalyzer] Subreddits:', parsed.relevantSubreddits);
      return parsed;
    } catch (error) {
      console.error('[CompetitiveAnalyzer] ❌ Error identifying app category:', error.message);
      console.error('[CompetitiveAnalyzer] Response received:', error.response || 'No response');

      // Return defaults if AI fails - comprehensive subreddit list for startup/product research
      return {
        appType: 'General Software Application',
        industry: 'Technology',
        competitors: ['Microsoft Office', 'Google Workspace', 'Notion', 'Atlassian', 'Monday.com'],
        relevantSubreddits: [
          // Core startup & entrepreneurship
          'startups', 'Entrepreneur', 'SideProject', 'IMadeThis', 'EntrepreneurRideAlong',
          'smallbusiness', 'sweatystartup', 'alphaandbetausers',
          // Software & product development
          'SaaS', 'indiehackers', 'softwaredevelopment', 'webdev', 'programming',
          // Productivity & tools
          'productivity', 'notion', 'ObsidianMD', 'automation',
          // Business problems
          'freelance', 'RemoteWork', 'marketing', 'sales',
          // Tech & innovation
          'technology', 'artificial'
        ],
        searchKeywords: ['productivity software', 'project management', 'collaboration tool', 'desktop app', 'workflow automation']
      };
    }
  }

  /**
   * Perform full competitive analysis
   * @param {object} codebaseAnalysis - Analysis of the codebase
   * @param {number} boardId - Board ID
   * @param {boolean} includeReddit - Whether to perform Reddit research
   * @param {object} cachedIdentification - Cached app identification to skip detection
   */
  async performCompetitiveAnalysis(codebaseAnalysis, boardId, includeReddit = true, cachedIdentification = null) {
    console.log('[CompetitiveAnalyzer] Starting competitive analysis... includeReddit:', includeReddit);

    // Step 1: Use cached identification or identify app category
    let category;
    if (cachedIdentification) {
      console.log('[CompetitiveAnalyzer] Using cached app identification:', cachedIdentification.appType);
      category = {
        appType: cachedIdentification.appType,
        industry: cachedIdentification.industry,
        competitors: cachedIdentification.competitors || [],
        relevantSubreddits: cachedIdentification.relevantSubreddits || [],
        searchKeywords: cachedIdentification.searchKeywords || []
      };
    } else {
      console.log('[CompetitiveAnalyzer] Running app identification with Sonnet...');
      category = await this.identifyAppCategory(codebaseAnalysis);
      console.log('[CompetitiveAnalyzer] Identified app category:', category.appType);
    }

    let redditAnalysis = { complaints: [], featureRequests: [] };
    let competitorMentions = [];

    // Only perform Reddit research if enabled AND valid data returned
    if (includeReddit) {
      // Validate that we have actual data (not N/A)
      const hasValidKeywords = category.searchKeywords &&
        category.searchKeywords.length > 0 &&
        !category.searchKeywords.every(k => k === 'N/A' || !k);

      const hasValidSubreddits = category.relevantSubreddits &&
        category.relevantSubreddits.length > 0 &&
        !category.relevantSubreddits.every(s => s === 'N/A' || !s);

      if (!hasValidKeywords || !hasValidSubreddits) {
        console.log('[CompetitiveAnalyzer] ⚠️  Skipping Reddit search - invalid keywords or subreddits');
        console.log('[CompetitiveAnalyzer] Keywords:', category.searchKeywords);
        console.log('[CompetitiveAnalyzer] Subreddits:', category.relevantSubreddits);
      } else {
        // Step 2: Search Reddit for complaints and feature requests
        console.log('[CompetitiveAnalyzer] Searching Reddit for user complaints and feature requests...');
        redditAnalysis = await this.redditService.analyzeComplaintsAndRequests(
          category.searchKeywords,
          category.relevantSubreddits,
          50
        );

        // Step 3: Find competitor mentions
        const validCompetitors = category.competitors.filter(c => c && c.length > 0 && c !== 'N/A');
        if (validCompetitors.length > 0) {
          console.log('[CompetitiveAnalyzer] Searching for competitor mentions...');
          competitorMentions = await this.redditService.findCompetitorMentions(
            validCompetitors,
            category.relevantSubreddits,
            30
          );
        } else {
          console.log('[CompetitiveAnalyzer] No valid competitors to search for');
        }
      }
    } else {
      console.log('[CompetitiveAnalyzer] Skipping Reddit research (disabled by user)');
    }

    // Step 4: Use AI to analyze data and generate insights
    console.log('[CompetitiveAnalyzer] Generating competitive insights with AI...');
    const insights = await this.generateCompetitiveInsights({
      category,
      redditAnalysis,
      competitorMentions,
      codebaseAnalysis
    });

    return {
      boardId,
      category,
      redditAnalysis: {
        complaintsCount: redditAnalysis.complaints.length,
        featureRequestsCount: redditAnalysis.featureRequests.length,
        topComplaints: redditAnalysis.complaints.slice(0, 10),
        topFeatureRequests: redditAnalysis.featureRequests.slice(0, 10)
      },
      competitorMentions: competitorMentions.map(cm => ({
        competitor: cm.competitor,
        subreddit: cm.subreddit,
        mentionCount: cm.posts.length,
        topPosts: cm.posts.slice(0, 5)
      })),
      insights,
      analyzedAt: new Date().toISOString()
    };
  }

  /**
   * Generate actionable insights from competitive data
   */
  async generateCompetitiveInsights(data) {
    if (!this.claudeService || !this.claudeService.isAvailable()) {
      return {
        summary: 'AI service unavailable',
        opportunities: [],
        threats: [],
        recommendations: []
      };
    }

    const prompt = `You are a product strategist analyzing competitive intelligence. Based on Reddit research and codebase analysis, provide strategic insights.

APP TYPE: ${data.category.appType}
INDUSTRY: ${data.category.industry}
COMPETITORS: ${data.category.competitors.join(', ')}

USER COMPLAINTS (Top 10 by upvotes):
${data.redditAnalysis.complaints.slice(0, 10).map((c, i) =>
  `${i + 1}. [Post ID: ${c.id}] [${c.score} upvotes, ${c.num_comments} comments] ${c.title}\n   Subreddit: r/${c.subreddit}\n   ${c.selftext.substring(0, 200)}\n   Link: ${c.permalink}`
).join('\n\n')}

FEATURE REQUESTS (Top 10 by upvotes):
${data.redditAnalysis.featureRequests.slice(0, 10).map((f, i) =>
  `${i + 1}. [Post ID: ${f.id}] [${f.score} upvotes, ${f.num_comments} comments] ${f.title}\n   Subreddit: r/${f.subreddit}\n   ${f.selftext.substring(0, 200)}\n   Link: ${f.permalink}`
).join('\n\n')}

COMPETITOR MENTIONS:
${data.competitorMentions.map(cm =>
  `${cm.competitor} (${cm.posts.length} mentions in r/${cm.subreddit})`
).join('\n')}

Based on this data, provide strategic insights in JSON format:
{
  "summary": "2-3 sentence summary of competitive landscape",
  "opportunities": [
    {
      "title": "Opportunity title",
      "description": "Why this is an opportunity based on Reddit data",
      "basedOn": "Specific Reddit insights with post details",
      "priority": "high/medium/low",
      "sourcePostIds": ["post_id_1", "post_id_2"]
    }
    // Generate 5-8 opportunities based on user complaints and gaps in competitor offerings
  ],
  "threats": [
    {
      "competitor": "Competitor name",
      "strength": "What they do well based on mentions",
      "mitigation": "How to compete"
    }
    // Generate 3-5 competitive threats
  ],
  "featureRecommendations": [
    {
      "feature": "Feature name",
      "justification": "Why users want this (with data)",
      "userDemand": "high/medium/low",
      "implementationComplexity": "low/medium/high",
      "sourcePostIds": ["post_id_1", "post_id_2"]
    }
    // Generate 7-10 feature recommendations based on Reddit feature requests and complaints
  ]
}

IMPORTANT:
- Include specific Reddit post IDs in sourcePostIds arrays so we can link back to the original discussions
- Generate AT LEAST 10-15 total recommendations across all categories (opportunities + threats + features)
- Focus on the most upvoted and discussed Reddit posts
- Be specific and actionable

Return ONLY valid JSON.`;

    try {
      const response = await this.claudeService.generate(prompt, 3072, 0.5);

      let jsonText = response.trim();
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.replace(/^```json\n?/, '').replace(/\n?```$/, '');
      } else if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/^```\n?/, '').replace(/\n?```$/, '');
      }

      const objectMatch = jsonText.match(/\{[\s\S]*\}/);
      if (objectMatch) {
        jsonText = objectMatch[0];
      }

      return JSON.parse(jsonText);
    } catch (error) {
      console.error('Error generating insights:', error);
      return {
        summary: 'Analysis completed but insights generation failed',
        opportunities: [],
        threats: [],
        featureRecommendations: []
      };
    }
  }

  /**
   * Convert competitive insights to task recommendations
   * @param {object} insights - AI-generated insights
   * @param {object} fullAnalysis - Full competitive analysis data including Reddit posts
   */
  convertInsightsToTasks(insights, fullAnalysis = null) {
    const tasks = [];

    // Helper function to find Reddit posts by ID
    const findRedditPosts = (postIds) => {
      if (!fullAnalysis || !postIds || postIds.length === 0) return [];

      const allPosts = [
        ...(fullAnalysis.redditAnalysis?.topComplaints || []),
        ...(fullAnalysis.redditAnalysis?.topFeatureRequests || [])
      ];

      return postIds.map(id => allPosts.find(p => p.id === id)).filter(p => p);
    };

    // Helper function to format Reddit sources
    const formatRedditSources = (posts) => {
      if (!posts || posts.length === 0) return '';

      return '\n\n## Reddit Sources\n' + posts.map(post => {
        const url = post.permalink.startsWith('http') ? post.permalink : `https://reddit.com${post.permalink}`;
        return `\n**[${post.title}](${url})**\n` +
               `📊 ${post.score} upvotes • 💬 ${post.num_comments} comments • r/${post.subreddit}\n` +
               `> ${post.selftext ? post.selftext.substring(0, 150) + '...' : 'Click to read full discussion'}`;
      }).join('\n\n');
    };

    // Add opportunity-based tasks
    if (insights.opportunities) {
      for (const opp of insights.opportunities) {
        const sourcePosts = findRedditPosts(opp.sourcePostIds || []);
        const redditSection = formatRedditSources(sourcePosts);

        tasks.push({
          title: `Market Opportunity: ${opp.title}`,
          description: `${opp.description}\n\n**Why This Matters:** ${opp.basedOn}\n\n**Priority:** ${opp.priority}\n**Type:** Competitive Opportunity${redditSection}`,
          priority: opp.priority === 'high' ? 'high' : opp.priority === 'low' ? 'low' : 'medium',
          tags: ['competitive-intelligence', 'market-opportunity', 'reddit-research'],
          category: 'Market Opportunity'
        });
      }
    }

    // Add feature recommendation tasks
    if (insights.featureRecommendations) {
      for (const feature of insights.featureRecommendations) {
        const priority = feature.userDemand === 'high' ? 'high' :
                        feature.userDemand === 'low' ? 'low' : 'medium';

        const sourcePosts = findRedditPosts(feature.sourcePostIds || []);
        const redditSection = formatRedditSources(sourcePosts);

        tasks.push({
          title: `Feature: ${feature.feature}`,
          description: `${feature.justification}\n\n**User Demand:** ${feature.userDemand}\n**Implementation Complexity:** ${feature.implementationComplexity}\n**Type:** Reddit-Validated Feature Request${redditSection}`,
          priority,
          tags: ['feature-request', 'user-validated', 'reddit-research'],
          category: 'Feature Request'
        });
      }
    }

    // Add competitive threat mitigation tasks
    if (insights.threats) {
      for (const threat of insights.threats) {
        tasks.push({
          title: `Competitive Response: ${threat.competitor}`,
          description: `**Competitor Strength:** ${threat.strength}\n\n**Mitigation Strategy:** ${threat.mitigation}\n\n**Type:** Competitive Defense`,
          priority: 'medium',
          tags: ['competitive-analysis', 'threat-mitigation'],
          category: 'Competitive Strategy'
        });
      }
    }

    return tasks;
  }
}

module.exports = CompetitiveAnalyzer;
