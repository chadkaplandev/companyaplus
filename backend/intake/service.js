'use strict';

const crypto = require('crypto');
const config = require('./config');
const { validateModelOutput } = require('./schema');
const { buildProposals } = require('./proposals');
const { AiServiceError, IntakeError } = require('./errors');

const MANUAL_HINT = 'You can still add and edit members by hand on the Members tab.';

// FR-13: empty, wrong-type or oversized input is turned away before anything costs money
function cleanInput(text) {
  if (typeof text !== 'string') throw new IntakeError('empty_input', 'Paste the update text first.');
  const cleaned = text.replace(/[^\S\n\t]+/g, ' ').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  if (!cleaned) throw new IntakeError('empty_input', 'Paste the update text first.');
  if (cleaned.length > config.MAX_INPUT_CHARS) {
    throw new IntakeError('too_long', `That text is too long. Keep it under ${config.MAX_INPUT_CHARS} characters, or split it into two updates.`);
  }
  return cleaned;
}

function mapAiError(err) {
  if (err instanceof AiServiceError) {
    const map = {
      not_configured: [503, `The AI helper is not set up on this server. ${MANUAL_HINT}`],
      timeout: [504, `The AI helper took too long to answer, so nothing was proposed. ${MANUAL_HINT}`],
      unavailable: [502, `The AI helper is unavailable right now, so nothing was proposed. ${MANUAL_HINT}`],
      malformed_output: [502, `The AI helper sent an answer that could not be used, so nothing was proposed. ${MANUAL_HINT}`]
    };
    const [status, message] = map[err.code] || map.unavailable;
    return new IntakeError(`ai_${err.code}`, message, status);
  }
  console.error('intake unexpected error:', err && err.message);
  return new IntakeError('internal', `Something went wrong, so nothing was proposed. ${MANUAL_HINT}`, 500);
}

// Steps 2-5 of the data flow: minimised request -> model -> schema check -> name matching -> proposals.
// Nothing in here writes to the database.
async function proposeChanges({ text, extractor, repo, adminId }) {
  const clean = cleanInput(text);
  const sha256 = crypto.createHash('sha256').update(clean).digest('hex');
  const requestId = crypto.randomUUID();
  const source = { requestId, sha256 };

  let result;
  try {
    result = await extractor.extractChanges(clean);
  } catch (err) {
    throw mapAiError(err);
  }

  const checked = validateModelOutput(result.output);
  if (!checked.ok) {
    console.warn('intake: model output rejected:', checked.error);
    throw new IntakeError('ai_malformed_output', `The AI helper sent an answer that did not match the expected format, so nothing was proposed. ${MANUAL_HINT}`, 502);
  }

  const members = await repo.listMembers();
  const proposals = buildProposals(checked.value.changes, members, { adminId, source });

  return {
    requestId,
    source,
    proposals,
    message: proposals.length ? undefined : 'No roster changes were found in that text.',
    usage: result.usage,
    model: result.model
  };
}

module.exports = { proposeChanges, cleanInput, mapAiError, MANUAL_HINT };
