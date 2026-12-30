// The launcher's own page, for when the hub cannot run and has no page: what is wrong, a button to try again and one to
// turn everything off. Plain HTML, as the app is not there.

/** @typedef {import('./texts.mjs').Texts} Texts */

/** @param {string} text */
const escape = (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const STYLE = `
:root { color-scheme: light dark; --ink: #1b2529; --line: #d5dde0; --paper: #fff; --back: #f3f6f7; --teal: #006780;
  --on: #fff; --bad: #b3261e; }
@media (prefers-color-scheme: dark) { :root { --ink: #e6ecee; --line: #38454b; --paper: #1c2529; --back: #12191c;
  --teal: #6fd3e6; --on: #00323f; --bad: #ffb4ab; } }
* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.5 system-ui, sans-serif; color: var(--ink); background: var(--back); }
main { max-width: 34rem; margin: 3rem auto; padding: 1.5rem; background: var(--paper); border: 1px solid var(--line);
  border-radius: 8px; }
h1 { margin: 0 0 1rem; font-size: 1.5rem; }
p { margin: 0; overflow-wrap: anywhere; white-space: pre-line; } .problem { color: var(--bad); }
.actions { display: flex; flex-wrap: wrap; gap: .75rem; margin-top: 1.5rem; }
button { padding: .5rem 1rem; font: inherit; font-weight: 600; cursor: pointer; color: var(--teal); background: none;
  border: 1px solid var(--teal); border-radius: 6px; }
.main { color: var(--on); background: var(--teal); }
:focus-visible { outline: 3px solid var(--teal); outline-offset: 2px; }`;

/** Goes to the hub once it runs, and says what is wrong now. */
const SCRIPT = `
setInterval(async () => {
  const state = await fetch('/state').then((r) => r.ok ? r.json() : null, () => null);
  const text = document.getElementById('problem');
  if (state?.up) location.replace(text.dataset.hub);
  else if (state && state.problem !== text.textContent) text.textContent = state.problem;
}, 1000);`;

/** What the page may load, for the header. @param {string} nonce */
export const contentSecurityPolicy = (nonce) => `default-src 'none'; style-src 'nonce-${nonce}'; `
  + `script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;

/** @param {Texts} t @param {string} nonce @param {string} body */
const layout = (t, nonce, body) => `<!doctype html>
<html lang="${t.lang}"><head><meta charset="utf-8"><title>Songs Hub</title>
<meta name="viewport" content="width=device-width"><style nonce="${nonce}">${STYLE}</style></head>
<body><main><h1>Songs Hub</h1>${body}</main></body></html>`;

/** @param {Texts} t @param {string} nonce @param {string} problem @param {string} hubUrl */
export const fallbackPage = (t, nonce, problem, hubUrl) => layout(t, nonce, `<p class="problem" role="status" id="problem" `
  + `data-hub="${escape(hubUrl)}">${escape(problem)}</p>
<div class="actions"><form method="post" action="/retry"><button class="main">${t.retry}</button></form>
<form method="post" action="/stop"><button>${t.stop}</button></form></div>
<script nonce="${nonce}">${SCRIPT}</script>`);

/** @param {Texts} t @param {string} nonce */
export const stoppedPage = (t, nonce) => layout(t, nonce, `<p>${t.stopped}</p>`);
