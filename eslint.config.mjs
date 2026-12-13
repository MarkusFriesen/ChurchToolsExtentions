import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // not part of the app: agent worktrees, build output of the removed .NET projects, local data
    ".claude/**",
    "ChurchToolsExtentions/**",
    "ChurchToolsExtentionsTests/**",
    "DownloadAllSongBeamerFiles/**",
    "data/**",
  ]),
]);

export default eslintConfig;
