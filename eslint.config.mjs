import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-e2e/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Third-party project-local Codex skills are vendored tooling, not app code.
    ".agents/skills/impeccable/**",
    ".agents/skills/web-design-guidelines/**",
  ]),
  // Turns off ESLint rules that would conflict with Prettier formatting.
  prettier,
]);

export default eslintConfig;
