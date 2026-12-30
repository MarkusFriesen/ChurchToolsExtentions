// Lets `node --test` load the TypeScript modules of the app: "@/...", "next/..." and imports without a file ending.
// Needs Node.js 22.18 or newer.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const src = new URL('../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes('/node_modules/')) return next(specifier, context);
    if (/^next\/\w+$/.test(specifier)) return next(`${specifier}.js`, context);
    const local = /^\.{1,2}\//.test(specifier);
    if (!local && !specifier.startsWith('@/')) return next(specifier, context);
    const url = local ? new URL(specifier, context.parentURL) : new URL(specifier.slice(2), src);
    const file = [`${url.href}.ts`, `${url.href}/index.ts`].find((href) => existsSync(fileURLToPath(href)));
    return next(file ?? url.href, context);
  },
});
