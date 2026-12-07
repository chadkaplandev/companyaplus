'use strict';

// every limit for the roster intake feature lives here so they are easy to find and explain

module.exports = {
  // NFR-7 (cost): the pasted text is capped, and so is how much the model may answer
  MAX_INPUT_CHARS: 4000,
  MAX_OUTPUT_TOKENS: 1500,
  MAX_CHANGES_PER_REQUEST: 20,
  // a message that proposes more removals than this is rejected outright (guards against "delete everyone")
  MAX_REMOVALS_PER_REQUEST: 3,
  MAX_ITEMS_PER_APPLY: 50,

  // NFR-4 (reliability): bounded wait and a single retry for temporary failures
  AI_TIMEOUT_MS: 25000,
  AI_MAX_RETRIES: 1,
  AI_RETRY_DELAY_MS: 500,

  // abuse guard on the one endpoint that costs money
  RATE_LIMIT_MAX: 10,
  RATE_LIMIT_WINDOW_MS: 60 * 1000,

  DEFAULT_MODEL: 'claude-haiku-5-5',
  DEFAULT_API_URL: 'https://api.anthropic.com/v1/messages',
  ANTHROPIC_VERSION: '2023-06-01',
  TOOL_NAME: 'report_roster_changes'
};
