// The launcher's own page: the set-up form, and what runs. Plain HTML; the only script asks for the states.

/**
 * @typedef {import('./texts.mjs').Texts} Texts
 * @typedef {{ name: string, state: string, tone: 'ok' | 'wait' | 'problem' | 'off', url?: string }} Row
 * @typedef {{ churchTools: string, clickTrackOnline: string }} Addresses
 * @typedef {Partial<Record<keyof Addresses, import('./addresses.mjs').AddressProblem | 'notChurchTools'>>} Problems
 */

/** @param {string} text */
const escape = (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const STYLE = `
:root { color-scheme: light dark; --ink: #1b2529; --quiet: #55636a; --line: #d5dde0; --paper: #fff; --back: #f3f6f7;
  --teal: #006780; --on: #fff; --bad: #b3261e; --good: #1f6f43; }
@media (prefers-color-scheme: dark) { :root { --ink: #e6ecee; --quiet: #a3b1b7; --line: #38454b; --paper: #1c2529;
  --back: #12191c; --teal: #6fd3e6; --on: #00323f; --bad: #ffb4ab; --good: #8bd8a8; } }
* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.5 system-ui, sans-serif; color: var(--ink); background: var(--back); }
main { max-width: 34rem; margin: 3rem auto; padding: 1.5rem; background: var(--paper); border: 1px solid var(--line);
  border-radius: 8px; }
h1 { margin: 0 0 1rem; font-size: 1.5rem; }
label { display: block; margin-top: 1rem; font-weight: 600; }
input { width: 100%; margin-top: .25rem; padding: .6rem .75rem; font: inherit; color: inherit; background: var(--paper);
  border: 1px solid var(--quiet); border-radius: 6px; }
input[aria-invalid=true] { border-color: var(--bad); }
p { margin: .25rem 0 0; } .problem { color: var(--bad); } .ok { color: var(--good); } .wait, .off { color: var(--quiet); }
ul { list-style: none; margin: 0; padding: 0; }
li { display: grid; grid-template-columns: 1fr auto 6rem; gap: 1rem; align-items: center; min-height: 3.5rem;
  border-bottom: 1px solid var(--line); }
li b { font-weight: 600; }
.actions { display: flex; gap: .75rem; margin-top: 1.5rem; align-items: center; }
.button { display: inline-block; padding: .5rem 1rem; font: inherit; font-weight: 600; text-align: center; cursor: pointer;
  color: var(--teal); background: none; border: 1px solid var(--teal); border-radius: 6px; text-decoration: none; }
.main { color: var(--on); background: var(--teal); }
:focus-visible { outline: 3px solid var(--teal); outline-offset: 2px; }`;

// draws the list anew when a state has changed; the server is gone after Quit
const SCRIPT = `
setInterval(async () => {
  const list = document.getElementById('servers');
  const html = await fetch('/servers').then((r) => r.ok ? r.text() : null, () => null);
  if (html !== null && html !== list.dataset.html) { list.innerHTML = html; list.dataset.html = html; }
}, 1500);`;

/** What the page may load, for the header. @param {string} nonce */
export const contentSecurityPolicy = (nonce) => `default-src 'none'; style-src 'nonce-${nonce}'; `
  + `script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;

/** @param {Texts} t @param {string} nonce @param {string} body */
const layout = (t, nonce, body) => `<!doctype html>
<html lang="${t.lang}"><head><meta charset="utf-8"><title>Songs Hub</title>
<meta name="viewport" content="width=device-width"><style nonce="${nonce}">${STYLE}</style></head>
<body><main><h1>Songs Hub</h1>${body}</main></body></html>`;

/** The rows of the list. @param {Texts} t @param {Row[]} rows */
export const rowsHtml = (t, rows) => rows.map(({ name, state, tone, url }) => `<li><b>${escape(name)}</b>`
  + `<span class="${tone}">${escape(state)}</span>`
  + (url ? `<a class="button" href="${escape(url)}" target="_blank" aria-label="${escape(`${name}: ${t.open}`)}">${
    t.open}</a>` : '<span></span>') + '</li>').join('');

/** @param {Texts} t @param {string} nonce @param {Row[]} rows */
export const statusPage = (t, nonce, rows) => layout(t, nonce, `<ul id="servers">${rowsHtml(t, rows)}</ul>
<div class="actions"><a class="button" href="/settings">${t.settings}</a>
<form method="post" action="/stop"><button class="button">${t.stop}</button></form></div>
<script nonce="${nonce}">${SCRIPT}</script>`);

/**
 * @param {Texts} t @param {string} nonce @param {Addresses} values as typed
 * @param {Problems} problems @param {boolean} canGoBack
 */
export function settingsPage(t, nonce, values, problems, canGoBack) {
  /** @param {keyof Addresses} name */
  const field = (name) => {
    const problem = problems[name];
    const mark = problem ? ` aria-invalid="true" aria-describedby="${name}-problem"` : '';
    return `<label for="${name}">${t[name]}</label>
<input id="${name}" name="${name}" inputmode="url" autocomplete="off" spellcheck="false" value="${
  escape(values[name])}"${mark}>${problem ? `<p class="problem" id="${name}-problem">${t.problems[problem]}</p>` : ''}`;
  };
  return layout(t, nonce, `<form method="post" action="/settings">${field('churchTools')}${field('clickTrackOnline')}
<div class="actions"><button class="button main">${t.save}</button>${
  canGoBack ? `<a class="button" href="/">${t.back}</a>` : ''}</div></form>`);
}

/** @param {Texts} t @param {string} nonce */
export const stoppedPage = (t, nonce) => layout(t, nonce, `<p>${t.stopped}</p>`);
