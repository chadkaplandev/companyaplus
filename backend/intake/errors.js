'use strict';

// something went wrong in the AI call itself. code is one of:
// not_configured | timeout | unavailable | malformed_output
class AiServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
  }
}

// a problem with the request or the result that is safe to show the admin as-is
class IntakeError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'IntakeError';
    this.code = code;
    this.status = status;
  }
}

module.exports = { AiServiceError, IntakeError };
