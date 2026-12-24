import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // keeps files easy to read and to find one's way in; split a file or a component instead of raising a limit
    rules: {
      "max-lines": ["error", { max: 300 }],
      "max-len": ["error", { code: 120, ignoreUrls: true, ignoreStrings: true, ignoreTemplateLiterals: true }],
      "react/no-multi-comp": ["error", { ignoreStateless: false }],
    },
  },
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
