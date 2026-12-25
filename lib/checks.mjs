// The rules a design has to follow before it can join. Used by the website, the GitHub intake and the repo check.

export const ISSUE_MAX = 60000; // a GitHub issue holds 65,536 characters, and the form needs some of them
export const FILE_MAX = 200000;

const NAMES = /\b(claude|anthropic|opus|sonnet|haiku|fable|gpt|openai|chatgpt|codex|gemini|gemma|llama|mistral|grok|deepseek|qwen|kimi|glm|astra|copilot|language model|ai[- ]generated)\b/gi;
const STORAGE = /\b(localStorage|sessionStorage|indexedDB)\b|document\s*\.\s*cookie/g;
const NETWORK = /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bRTCPeerConnection\b|\bsendBeacon\b|\bimportScripts\b|\bimport\s*\(/g;
const LINKS = /https?:\/\/[^\s"'`<>)\\]+|(?<=["'(=]\s*)\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s"'`<>)\\]*/gi;
const NAMESPACE = /^https?:\/\/www\.w3\.org\//i;
const FILES = /<script\b[^>]*\bsrc\s*=|<link\b[^>]*\bhref\s*=\s*["']?(?!data:)[^\s>]|<(?:img|source|video|audio|embed|object|iframe|frame)\b[^>]*\b(?:src|srcset|data)\s*=\s*["']?(?!data:|["'\s>])|@import\b|<base\b[^>]*\bhref|<meta\b[^>]*\bhttp-equiv\s*=\s*["']?refresh/gi;

const some = (list, max = 3) => {
  const unique = [...new Set(list.map(x => x.trim().slice(0, 60)))];
  return unique.slice(0, max).join(', ') + (unique.length > max ? ` and ${unique.length - max} more` : '');
};
const count = n => n.toLocaleString('en-US');

/** Returns a list of { id, state: 'pass' | 'fail' | 'note', title, detail }. Only 'fail' blocks a design. */
export function checkDesign(html, { mustInclude = [], lines: range = null, max = ISSUE_MAX } = {}) {
  const text = String(html ?? '');
  const add = (id, bad, title, detail, soft) => list.push({ id, state: bad ? (soft ? 'note' : 'fail') : 'pass', title, detail: bad ? detail : '' });
  const list = [];

  const whole = /^\s*<!doctype html/i.test(text) && /<\/html>\s*$/i.test(text);
  add('page', !whole, 'One complete HTML page', 'It should start with <!DOCTYPE html> and end with </html>, with nothing before or after.');

  add('size', text.length > max, 'Small enough to send', `It has ${count(text.length)} characters. The limit is ${count(max)}.`);

  const links = (text.match(LINKS) ?? []).filter(u => !NAMESPACE.test(u));
  const files = text.match(FILES) ?? [];
  const calls = text.match(NETWORK) ?? [];
  add('offline', links.length || files.length || calls.length, 'Works offline, with nothing loaded from elsewhere',
    [links.length && `It links to ${some(links)}.`, files.length && `It loads other files: ${some(files)}.`, calls.length && `It uses the network: ${some(calls)}.`].filter(Boolean).join(' '));

  const storage = text.match(STORAGE) ?? [];
  add('storage', storage.length, 'Saves nothing in the browser', `It uses ${some(storage)}, which the prompt rules out.`);

  const names = text.match(NAMES) ?? [];
  add('blind', names.length, 'No model or AI names, so voting stays blind', `It mentions ${some(names)}.`);

  const missing = mustInclude.filter(t => !text.includes(t) && !text.includes(t.replaceAll('&', '&amp;')));
  add('content', missing.length, 'Has the content the prompt asks for', `Missing: ${some(missing, 6)}.`);

  if (range) {
    const n = text.trimEnd().split('\n').length;
    add('length', n < range[0] || n > range[1], 'About the length the prompt asks for', `It has ${count(n)} lines, and the prompt asks for ${range[0]} to ${range[1]}. That's fine, just worth knowing.`, true);
  }
  return list;
}

export const failures = checks => checks.filter(c => c.state === 'fail');
