'use strict';

const config = require('./config');
const { EDITABLE_FIELDS } = require('./fields');

const ACTIONS = ['add', 'update', 'remove'];

// Strict check of what the model sent back. Anything that does not fit is rejected and nothing is proposed.
// (FR-6, NFR-3: the model's output is untrusted data until it passes this check)
function validateModelOutput(output) {
  const fail = (error) => ({ ok: false, error });

  if (!output || typeof output !== 'object' || Array.isArray(output)) return fail('Output is not an object');
  const extraTop = Object.keys(output).filter((k) => k !== 'changes');
  if (extraTop.length) return fail(`Unexpected top-level field: ${extraTop[0]}`);
  if (!Array.isArray(output.changes)) return fail('"changes" must be a list');
  if (output.changes.length > config.MAX_CHANGES_PER_REQUEST) return fail('Too many changes in one request');

  const changes = [];
  for (let i = 0; i < output.changes.length; i++) {
    const c = output.changes[i];
    const where = `change ${i + 1}`;
    if (!c || typeof c !== 'object' || Array.isArray(c)) return fail(`${where} is not an object`);

    const extra = Object.keys(c).filter((k) => !['action', 'firstName', 'lastName', 'fields', 'unmapped'].includes(k));
    if (extra.length) return fail(`${where} has an unexpected field: ${extra[0]}`);
    if (!ACTIONS.includes(c.action)) return fail(`${where} has an unknown action`);
    if (typeof c.firstName !== 'string') return fail(`${where} is missing firstName`);
    if (c.lastName !== undefined && typeof c.lastName !== 'string') return fail(`${where} has a bad lastName`);
    if (c.firstName.length > 200 || (c.lastName || '').length > 200) return fail(`${where} has a name that is too long`);
    if (c.unmapped !== undefined && (typeof c.unmapped !== 'string' || c.unmapped.length > 500)) {
      return fail(`${where} has a bad unmapped note`);
    }

    let fields = {};
    if (c.fields !== undefined) {
      if (!c.fields || typeof c.fields !== 'object' || Array.isArray(c.fields)) return fail(`${where} has bad fields`);
      for (const key of Object.keys(c.fields)) {
        if (!EDITABLE_FIELDS.includes(key)) return fail(`${where} tries to set a field that is not allowed: ${key}`);
        if (typeof c.fields[key] !== 'string') return fail(`${where} has a non-text value for ${key}`);
        if (c.fields[key].length > 1000) return fail(`${where} has a value that is too long for ${key}`);
        fields[key] = c.fields[key];
      }
    }
    // a removal never carries field values, so anything there is dropped
    if (c.action === 'remove') fields = {};

    changes.push({
      action: c.action,
      firstName: c.firstName.trim(),
      lastName: (c.lastName || '').trim(),
      fields,
      unmapped: (c.unmapped || '').trim()
    });
  }

  const removals = changes.filter((c) => c.action === 'remove').length;
  if (removals > config.MAX_REMOVALS_PER_REQUEST) {
    return fail(`More than ${config.MAX_REMOVALS_PER_REQUEST} removals in one request`);
  }

  return { ok: true, value: { changes } };
}

// the same rules written as JSON Schema, given to the model as the tool it must call
const fieldProperties = {};
EDITABLE_FIELDS.forEach((f) => { fieldProperties[f] = { type: 'string' }; });

const TOOL_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    changes: {
      type: 'array',
      maxItems: config.MAX_CHANGES_PER_REQUEST,
      items: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ACTIONS },
          firstName: { type: 'string', description: 'First name exactly as written in the text, or "" if none was given' },
          lastName: { type: 'string', description: 'Last name exactly as written in the text, or "" if none was given' },
          fields: {
            type: 'object',
            description: 'Member details to set. Leave empty for removals.',
            properties: fieldProperties,
            additionalProperties: false
          },
          unmapped: { type: 'string', description: 'Anything in the text about this person that does not fit a field' }
        },
        required: ['action', 'firstName', 'lastName'],
        additionalProperties: false
      }
    }
  },
  required: ['changes'],
  additionalProperties: false
};

module.exports = { validateModelOutput, TOOL_INPUT_SCHEMA, ACTIONS };
