/** @type {import("prettier").Config} */
const config = {
  printWidth: 80,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: false,
  trailingComma: "all",
  bracketSpacing: true,
  bracketSameLine: false,
  singleAttributePerLine: true,
  arrowParens: "always",
  endOfLine: "lf",
  objectWrap: "preserve",
  proseWrap: "preserve",
  overrides: [
    {
      files: "**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}",
      options: {
        plugins: ["prettier-plugin-tailwindcss"],
        tailwindStylesheet: "./app/globals.css",
      },
    },
    {
      files: ["backend/pom.xml", "backend/config/*.xml"],
      options: {
        plugins: ["@prettier/plugin-xml"],
        xmlWhitespaceSensitivity: "preserve",
        xmlSelfClosingSpace: false,
      },
    },
  ],
};

export default config;
