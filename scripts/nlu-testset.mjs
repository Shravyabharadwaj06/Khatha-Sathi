#!/usr/bin/env node
// Text version of the Phase 1 test set. Runs all 60 prompts (20 × kn/hi/en) through the
// deterministic parser and reports customer + amount accuracy.
//
//   npm run nlu:testset        (add --verbose for per-prompt results)
//
// The "Rakesh" prompts expect a customer the pilot shop has not saved yet; we exclude
// Rakesh from the fixture on purpose and count a correctly-proposed new customer as right.

import { parseEntry } from '../src/nlu/parse.js';
import { DEMO_CUSTOMERS } from '../src/ledger/seed.js';
import { readFileSync } from 'node:fs';

const prompts = JSON.parse(readFileSync(new URL('../testset/prompts.json', import.meta.url), 'utf8')).prompts;
const customers = DEMO_CUSTOMERS.filter((c) => c.name !== 'Rakesh');
const verbose = process.argv.includes('--verbose');

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

function customerMatches(result, expected, newCustomer) {
  if (newCustomer) return Boolean(result.customer?.isNew && result.customer?.name);
  if (!expected) return !result.customer || result.customer.isNew === false;
  if (norm(result.customer?.name) === norm(expected)) return true;
  // When we ask "Shanti or Shanta?", the intended name is still among the candidates.
  return (result.customer?.candidates || []).some((c) => norm(c.name) === norm(expected));
}

const tally = { hi: { ok: 0, n: 0 }, kn: { ok: 0, n: 0 }, en: { ok: 0, n: 0 } };
const failures = [];

for (const prompt of prompts) {
  for (const lang of ['hi', 'kn', 'en']) {
    const text = prompt.text[lang];
    const result = await parseEntry(text, { customers });
    const expect = prompt.expect;
    let pass;

    if (expect.mustAsk) {
      pass = result.action === 'ask';
    } else if (expect.amount == null) {
      pass = customerMatches(result, expect.customer, false);
    } else {
      pass = result.amount === expect.amount && customerMatches(result, expect.customer, expect.newCustomer);
    }

    tally[lang].n++;
    if (pass) tally[lang].ok++;
    else {
      failures.push({
        id: prompt.id,
        lang,
        text,
        expect,
        got: {
          action: result.action,
          intent: result.intent,
          customer: result.customer,
          amount: result.amount,
          confidence: result.confidence,
          asks: result.asks?.map((a) => a.code)
        }
      });
    }

    if (verbose) {
      console.log(`${pass ? '✓' : '✗'} ${prompt.id} ${lang}  ${result.action} ${result.intent} ${result.customer?.name ?? '—'} ${result.amount ?? '—'} (${result.confidence})  ${text}`);
    }
  }
}

const totalOk = tally.hi.ok + tally.kn.ok + tally.en.ok;
const totalN = tally.hi.n + tally.kn.n + tally.en.n;
console.log(`\nCustomer + amount accuracy: ${totalOk}/${totalN} = ${((totalOk / totalN) * 100).toFixed(1)}%`);
console.log(`  hi ${tally.hi.ok}/${tally.hi.n}   kn ${tally.kn.ok}/${tally.kn.n}   en ${tally.en.ok}/${tally.en.n}`);

if (failures.length) {
  console.log(`\n${failures.length} failing:`);
  for (const f of failures) {
    console.log(`  ${f.id} ${f.lang}: expected ${JSON.stringify(f.expect)} got ${JSON.stringify(f.got)}\n     ${f.text}`);
  }
}

process.exit(totalN - totalOk <= Math.floor(totalN * 0.05) ? 0 : 1);
