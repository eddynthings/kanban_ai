const https = require('https');
const zlib = require('zlib');

/**
 * Reddit API Service for Competitive Analysis
 * Uses Reddit's public JSON API (no authentication required for read-only)
 */
class RedditService {
  constructor() {
    this.baseUrl = 'https://old.reddit.com';
    this.userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    this.lastRequestTime = 0;
    this.minRequestInterval = 3000; // 3 seconds between requests (increased from 2)
    this.requestCount = 0;
  }

  /**
   * Rate limit requests to avoid being blocked
   * Adds randomization to appear more human-like
   */
  async rateLimit() {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;

    // Add random jitter (±500ms) to make requests less predictable
    const jitter = Math.floor(Math.random() * 1000) - 500;
    const minInterval = this.minRequestInterval + jitter;

    if (timeSinceLastRequest < minInterval) {
      const waitTime = minInterval - timeSinceLastRequest;
      console.log(`[Reddit] Rate limiting: waiting ${waitTime}ms before next request`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    this.lastRequestTime = Date.now();
    this.requestCount++;
  }

  /**
   * Make HTTP request to Reddit API
   */
  async makeRequest(path) {
    await this.rateLimit();

    return new Promise((resolve, reject) => {
      // Add .json to path if not already there
      if (!path.includes('.json')) {
        path = path.replace(/\?/, '.json?');
        if (!path.includes('.json')) {
          path += '.json';
        }
      }

      console.log(`[Reddit] Request #${this.requestCount}: GET ${this.baseUrl}${path}`);

      const options = {
        hostname: 'old.reddit.com', // Use old.reddit.com which is more API-friendly
        path: path,
        method: 'GET',
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'application/json',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Cache-Control': 'no-cache',
          'Referer': 'https://old.reddit.com/',
          'Connection': 'keep-alive'
        }
      };

      https.get(options, (res) => {
        console.log(`[Reddit] Response status: ${res.statusCode}`);
        console.log(`[Reddit] Content-Encoding: ${res.headers['content-encoding']}`);

        // Handle different encodings
        let stream = res;
        const encoding = res.headers['content-encoding'];

        if (encoding === 'gzip') {
          stream = res.pipe(zlib.createGunzip());
        } else if (encoding === 'deflate') {
          stream = res.pipe(zlib.createInflate());
        } else if (encoding === 'br') {
          stream = res.pipe(zlib.createBrotliDecompress());
        }

        let data = '';

        stream.on('data', (chunk) => {
          data += chunk.toString('utf8');
        });

        stream.on('end', () => {
          try {
            // Check if response is HTML (Reddit is blocking us)
            if (data.trim().startsWith('<') || data.trim().startsWith('<!DOCTYPE')) {
              console.warn(`[Reddit] ⚠️  Received HTML instead of JSON - Reddit may be blocking requests`);
              console.warn(`[Reddit] First 200 chars: ${data.substring(0, 200)}`);
              resolve({ data: { children: [] } }); // Return empty results instead of failing
              return;
            }

            const parsed = JSON.parse(data);
            const resultCount = parsed.data?.children?.length || 0;
            console.log(`[Reddit] ✅ Successfully parsed JSON - ${resultCount} results`);
            resolve(parsed);
          } catch (error) {
            console.warn(`[Reddit] ❌ Parse error: ${error.message}`);
            console.warn(`[Reddit] Data preview: ${data.substring(0, 200)}`);
            resolve({ data: { children: [] } }); // Return empty results instead of failing
          }
        });

        stream.on('error', (error) => {
          console.error(`[Reddit] ❌ Decompression error: ${error.message}`);
          resolve({ data: { children: [] } });
        });
      }).on('error', (error) => {
        console.error(`[Reddit] ❌ Network error: ${error.message}`);
        reject(error);
      });
    });
  }

  /**
   * Search Reddit for posts related to keywords
   */
  async searchPosts(query, subreddit = null, limit = 25, sort = 'top', time = 'month') {
    try {
      const searchPath = subreddit
        ? `/r/${subreddit}/search.json?q=${encodeURIComponent(query)}&restrict_sr=1&limit=${limit}&sort=${sort}&t=${time}`
        : `/search.json?q=${encodeURIComponent(query)}&limit=${limit}&sort=${sort}&t=${time}`;

      console.log(`[Reddit] Searching for "${query}" in ${subreddit || 'all of Reddit'}`);

      const response = await this.makeRequest(searchPath);

      if (!response.data || !response.data.children) {
        console.log(`[Reddit] No results for query "${query}"`);
        return [];
      }

      const posts = response.data.children
        .filter(child => child.kind === 't3')
        .map(child => child.data);

      console.log(`[Reddit] Found ${posts.length} posts for "${query}"`);
      return posts;
    } catch (error) {
      console.error(`[Reddit] ❌ Search failed for "${query}":`, error.message);
      return [];
    }
  }

  /**
   * Get top posts from a subreddit
   */
  async getTopPosts(subreddit, limit = 25, time = 'month') {
    try {
      const response = await this.makeRequest(`/r/${subreddit}/top.json?limit=${limit}&t=${time}`);

      if (!response.data || !response.data.children) {
        return [];
      }

      return response.data.children
        .filter(child => child.kind === 't3')
        .map(child => child.data);
    } catch (error) {
      console.error(`[Reddit] Error getting top posts from r/${subreddit}:`, error);
      return [];
    }
  }

  /**
   * Get comments for a post
   */
  async getPostComments(subreddit, postId, limit = 100) {
    try {
      const response = await this.makeRequest(`/r/${subreddit}/comments/${postId}.json?limit=${limit}`);

      if (!Array.isArray(response) || response.length < 2) {
        return [];
      }

      const commentsListing = response[1];
      if (!commentsListing.data || !commentsListing.data.children) {
        return [];
      }

      return commentsListing.data.children
        .filter(child => child.kind === 't1')
        .map(child => child.data);
    } catch (error) {
      console.error(`Error getting comments for post ${postId}:`, error);
      return [];
    }
  }

  /**
   * Find competitor mentions on Reddit
   */
  async findCompetitorMentions(competitorNames, subreddits, limit = 50) {
    const mentions = [];
    console.log(`[Reddit] 🔍 Searching for competitor mentions: ${competitorNames.join(', ')}`);

    for (const competitor of competitorNames) {
      for (const subreddit of subreddits) {
        console.log(`[Reddit] Checking r/${subreddit} for "${competitor}"`);
        const posts = await this.searchPosts(competitor, subreddit, limit, 'top', 'year');
        const filteredPosts = posts.filter(p => p.score >= 5);

        console.log(`[Reddit] Found ${filteredPosts.length} relevant posts about ${competitor} in r/${subreddit}`);

        mentions.push({
          competitor,
          subreddit,
          posts: filteredPosts
        });
      }
    }

    const totalMentions = mentions.reduce((sum, m) => sum + m.posts.length, 0);
    console.log(`[Reddit] 📊 Total competitor mentions found: ${totalMentions}`);
    return mentions;
  }

  /**
   * Analyze user complaints and feature requests
   */
  async analyzeComplaintsAndRequests(keywords, subreddits, limit = 100) {
    const complaints = [];
    const featureRequests = [];

    const complaintKeywords = ['hate', 'annoying', 'frustrating', 'wish', 'missing', 'lacks', 'terrible', 'broken', 'bug', 'issue', 'problem'];
    const featureKeywords = ['feature request', 'would be nice', 'should have', 'need', 'want', 'suggestion', 'idea', 'improvement'];

    console.log(`[Reddit] 🔍 Analyzing complaints and feature requests`);
    console.log(`[Reddit] Keywords: ${keywords.join(', ')}`);
    console.log(`[Reddit] Subreddits: ${subreddits.join(', ')}`);

    for (const subreddit of subreddits) {
      for (const keyword of keywords) {
        const posts = await this.searchPosts(keyword, subreddit, limit, 'top', 'year');
        console.log(`[Reddit] Analyzing ${posts.length} posts from r/${subreddit} for keyword "${keyword}"`);

        for (const post of posts) {
          // Filter for medium to high engagement (score >= 10 or comments >= 5)
          if (post.score < 10 && post.num_comments < 5) continue;

          const contentLower = (post.title + ' ' + post.selftext).toLowerCase();

          const isComplaint = complaintKeywords.some(kw => contentLower.includes(kw));
          const isFeatureRequest = featureKeywords.some(kw => contentLower.includes(kw));

          if (isComplaint) {
            complaints.push({
              ...post,
              keyword,
              type: 'complaint'
            });
          }

          if (isFeatureRequest) {
            featureRequests.push({
              ...post,
              keyword,
              type: 'feature_request'
            });
          }
        }
      }
    }

    const sortedComplaints = complaints.sort((a, b) => b.score - a.score).slice(0, 50);
    const sortedFeatureRequests = featureRequests.sort((a, b) => b.score - a.score).slice(0, 50);

    console.log(`[Reddit] 📊 Found ${sortedComplaints.length} complaints`);
    console.log(`[Reddit] 📊 Found ${sortedFeatureRequests.length} feature requests`);

    return {
      complaints: sortedComplaints,
      featureRequests: sortedFeatureRequests
    };
  }
}

module.exports = RedditService;
