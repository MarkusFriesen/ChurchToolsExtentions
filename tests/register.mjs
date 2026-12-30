// Lets `node --test` load the TypeScript modules of the app: "@/...", "next/..." and imports without a file ending.
// Needs Node.js 22.18 or newer.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const src = new URL('../src/', import.meta.url);

/** The client of ChurchTools is CommonJS and packed: Node.js does not see the names it exports. */
const CLIENT = '@churchtools/churchtools-client';
const client = `data:text/javascript,${encodeURIComponent(`
  import { createRequire } from 'node:module';
  export const { ChurchToolsClient } = createRequire('${new URL('../node_modules/_.js', import.meta.url)}')('${CLIENT}');
`)}`;

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('/node_modules/')) return next(specifier, context);
    if (specifier === CLIENT) return { url: client, shortCircuit: true };
    if (/^next\/\w+$/.test(specifier)) return next(`${specifier}.js`, context);
    const local = /^\.{1,2}\//.test(specifier);
    if (!local && !specifier.startsWith('@/')) return next(specifier, context);
    const url = local ? new URL(specifier, context.parentURL) : new URL(specifier.slice(2), src);
    const file = [`${url.href}.ts`, `${url.href}/index.ts`].find((href) => existsSync(fileURLToPath(href)));
    return next(file ?? url.href, context);
  },
  load(url, context, next) {
    if (!url.startsWith(src.href) || !/\.ts(\?|$)/.test(url)) return next(url, context);
    const text = readFileSync(fileURLToPath(url), 'utf8');
    // Node.js only leaves types out; fields declared in a constructor's parameters are more than that
    if (!/constructor\([^)]*\b(private|readonly)\b/.test(text)) return next(url, context);
    return { format: 'module', source: stripTypeScriptTypes(text, { mode: 'transform' }), shortCircuit: true };
  },
});
