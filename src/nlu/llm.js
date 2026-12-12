// The LLM layer: prompt, strict JSON extraction, schema validation, one repair retry.
//
// The model is injectable on purpose. In production it is a fetch call to the chosen
// provider; in tests it is a stub. The engine below never trusts its output: the schema
// decides, and the deterministic number parser cross-checks the amount.

import { validateLLMOutput, JSON_CONTRACT } from './schema.js';

export function buildPrompt(text, { customers = [], language = 'hi', today = new Date().toISOString().slice(0, 10) } = {}) {
  const names = customers.map((c) => c.name).join(', ');
  return [
    'You turn one spoken line from a Bengaluru kirana shopkeeper into strict JSON.',
    'Never do arithmetic. Never invent a customer or an amount.',
    JSON_CONTRACT,
    `Shop language is usually ${language}. Today is ${today}.`,
    `Known customers: ${names || '(none yet)'}`,
    'Examples:',
    'Input: "Ramesh ka teen sau chalis udhaar" -> {"intent":"add","customer":"Ramesh","amount":340,"type":"credit","date":null,"items":[],"confidence":0.95}',
    'Input: "Lakshmi ne do sau wapas kiye" -> {"intent":"repay","customer":"Lakshmi","amount":200,"type":"payment","date":null,"items":[],"confidence":0.95}',
    'Input: "Ramesh 340, Suresh 120" -> {"intent":"add","customer":null,"amount":null,"type":"credit","date":null,"items":[],"confidence":0.9,"entries":[{"intent":"add","customer":"Ramesh","amount":340,"type":"credit","date":null,"items":[],"confidence":0.95},{"intent":"add","customer":"Suresh","amount":120,"type":"credit","date":null,"items":[],"confidence":0.95}]}',
    'Input: "nahi, 430 tha" -> {"intent":"correct","customer":null,"amount":430,"type":"correction","date":null,"items":[],"confidence":0.9,"targetHint":"last"}',
    'Input: "ruko, cancel karo" -> {"intent":"undo","customer":null,"amount":null,"type":"undo","date":null,"items":[],"confidence":0.9,"targetHint":"last"}',
    `Input: ${JSON.stringify(text)}`
  ].join('\n');
}

/** Pull the first JSON object out of a possibly-chatty model response. */
export function extractJSON(text) {
  if (typeof text !== 'string') return text;
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  if (start < 0) return cleaned;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return cleaned.slice(start, i + 1);
    }
  }
  return cleaned.slice(start);
}

/**
 * @param {string} text
 * @param {{llm?: Function, customers?: Array, maxAttempts?: number, language?: string}} opts
 * @returns {Promise<{ok:boolean, configured:boolean, value?:object, errors?:string[], attempts:number}>}
 */
export async function parseWithLLM(text, { llm, customers = [], maxAttempts = 2, language = 'hi' } = {}) {
  if (typeof llm !== 'function') {
    return { ok: false, configured: false, attempts: 0, errors: ['no LLM configured'] };
  }

  let prompt = buildPrompt(text, { customers, language });
  let lastErrors = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let result;
    try {
      result = await llm(prompt, { attempt, text });
    } catch (err) {
      lastErrors = [`LLM call failed: ${err?.message || err}`];
      continue;
    }

    const raw = typeof result === 'string'
      ? result
      : result?.text ?? result?.content ?? result?.output_text ?? JSON.stringify(result);
    const check = validateLLMOutput(extractJSON(raw));

    if (check.ok) {
      return { ok: true, configured: true, value: check.value, attempts: attempt, raw };
    }

    lastErrors = check.errors;
    prompt += `\n\nYour previous output was invalid: ${check.errors.join('; ')}. Return only corrected JSON.`;
  }

  return { ok: false, configured: true, attempts: maxAttempts, errors: lastErrors };
}
