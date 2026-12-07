'use strict';

// Measures how well the REAL model does on the fixed set of test messages in eval/cases.json (NFR-5)
// and how many tokens it uses (NFR-7). Only fictional messages are sent. No database is touched.
//
//   ANTHROPIC_API_KEY=... npm run eval:live                  # real model, 3 runs of every message
//   npm run eval:live -- --runs 5 --min-overall 0.9          # options
//   npm run eval:live -- --mock                              # no network: checks this script itself
//
// Cost estimate: set PRICE_INPUT_PER_MTOK and PRICE_OUTPUT_PER_MTOK (dollars per million tokens, from your
// provider's current price page). No prices are built in, so nothing here can quietly go out of date.
//
// Pass rules (change them if you like, but write down what you chose in docs/VALIDATION.md):
//   - cases that cover T-4, T-5 and T-7 (the "never guess" cases) must pass every single run
//   - overall pass rate must reach --min-overall (default 0.90)

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createExtractor } = require('../intake/aiClient');
const { cases, runCase, checkCase } = require('../eval/runCases');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const flag = (name) => process.argv.includes(`--${name}`);

async function main() {
  const runs = Math.max(1, parseInt(arg('runs', '3'), 10) || 3);
  const minOverall = parseFloat(arg('min-overall', '0.9'));
  const mock = flag('mock');
  const NEVER_GUESS = new Set(['T-4', 'T-5', 'T-7']);

  let extractChanges;
  let modelName = 'mock';
  if (mock) {
    const bySource = new Map(cases.map((c) => [c.message, c]));
    extractChanges = async (message) => ({ output: bySource.get(message).mockOutput, usage: { inputTokens: 0, outputTokens: 0 } });
  } else {
    const extractor = createExtractor({ apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.ANTHROPIC_MODEL || undefined });
    if (!extractor.isConfigured()) {
      console.error('Set ANTHROPIC_API_KEY to run the live evaluation (or use --mock to test this script).');
      process.exit(2);
    }
    extractChanges = (m) => extractor.extractChanges(m);
    modelName = process.env.ANTHROPIC_MODEL || require('../intake/config').DEFAULT_MODEL;
  }

  const rows = [];
  let totalIn = 0;
  let totalOut = 0;
  let calls = 0;
  let totalMs = 0;

  for (const c of cases) {
    let passed = 0;
    const problems = new Set();
    for (let r = 0; r < runs; r++) {
      try {
        const result = await runCase(c, extractChanges);
        const issues = checkCase(c, result);
        if (issues.length === 0) passed++;
        issues.forEach((i) => problems.add(i));
        if (result.usage) { totalIn += result.usage.inputTokens; totalOut += result.usage.outputTokens; }
        totalMs += result.ms;
        calls++;
      } catch (err) {
        problems.add(`call failed: ${err.code || err.message}`);
        calls++;
      }
    }
    rows.push({ id: c.id, test: c.test || '', title: c.title, passed, runs, neverGuess: NEVER_GUESS.has(c.test), problems: [...problems] });
    const mark = passed === runs ? 'PASS' : 'FAIL';
    console.log(`${mark}  ${c.id}  ${(c.test || '').padEnd(4)} ${passed}/${runs}  ${c.title}`);
    [...problems].forEach((p) => console.log(`        - ${p}`));
  }

  const totalPassed = rows.reduce((n, r) => n + r.passed, 0);
  const totalRuns = rows.length * runs;
  const overall = totalPassed / totalRuns;
  const neverGuessOk = rows.filter((r) => r.neverGuess).every((r) => r.passed === r.runs);
  const avgIn = calls ? totalIn / calls : 0;
  const avgOut = calls ? totalOut / calls : 0;

  console.log('\n--- Summary ---');
  console.log(`Model: ${modelName}   Messages: ${rows.length}   Runs each: ${runs}`);
  console.log(`Overall pass rate: ${(overall * 100).toFixed(1)}% (${totalPassed}/${totalRuns})  [needs ${(minOverall * 100).toFixed(0)}%]`);
  console.log(`Never-guess cases (T-4, T-5, T-7) perfect on every run: ${neverGuessOk ? 'yes' : 'NO'}`);
  console.log(`Average tokens per request: ${avgIn.toFixed(0)} in, ${avgOut.toFixed(0)} out. Average time: ${calls ? (totalMs / calls).toFixed(0) : 0} ms`);

  const pin = parseFloat(process.env.PRICE_INPUT_PER_MTOK);
  const pout = parseFloat(process.env.PRICE_OUTPUT_PER_MTOK);
  let costPerRequest = null;
  if (!Number.isNaN(pin) && !Number.isNaN(pout)) {
    costPerRequest = (avgIn * pin + avgOut * pout) / 1e6;
    console.log(`Estimated cost per request: $${costPerRequest.toFixed(5)}  (about $${(costPerRequest * 100).toFixed(2)} per 100 requests)`);
  } else {
    console.log('Set PRICE_INPUT_PER_MTOK and PRICE_OUTPUT_PER_MTOK to see a cost estimate.');
  }

  const out = path.join(__dirname, '..', '..', 'docs', 'evidence', `eval-${new Date().toISOString().slice(0, 10)}${mock ? '-mock' : ''}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({
    date: new Date().toISOString(), model: modelName, mock, runsPerMessage: runs, overallPassRate: overall,
    neverGuessPerfect: neverGuessOk, avgInputTokens: avgIn, avgOutputTokens: avgOut, estimatedCostPerRequest: costPerRequest, rows
  }, null, 2));
  console.log(`Saved ${path.relative(process.cwd(), out)}`);

  process.exit(neverGuessOk && overall >= minOverall ? 0 : 1);
}

main().catch((err) => { console.error(err.message); process.exit(2); });
