import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import tseslint from "typescript-eslint";

const typedFiles = [
  "app/**/*.{ts,tsx}",
  "components/**/*.{ts,tsx}",
  "data/**/*.ts",
  "features/**/*.{ts,tsx}",
  "shared/**/*.ts",
  "lib/**/*.ts",
  "proxy.ts",
  "next.config.ts",
];

export default defineConfig([
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "node_modules/**",
    "next-env.d.ts",
    "backend/target/**",
    ".cache/**",
    ".agents/**",
    ".codex/**",
    // Locally installed GitHub Modernize hooks, outside the repository.
    ".github/modernize/.runtime/agent-hooks/**",
    // Supplied design references are not application source.
    "design/**",
    "DamTap_Assets_Pack_1/**",
    "DamTap_Food_Assets_Pack_2/**",
  ]),
  js.configs.recommended,
  ...nextVitals,
  ...nextTs,
  ...tseslint.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: typedFiles,
  })),
  {
    files: typedFiles,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": "error",
      "@typescript-eslint/no-unused-expressions": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unsafe-type-assertion": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
]);
