const config = {
  printWidth: 110,
  overrides: [
    {
      files: ["app/**/*.tsx", "components/**/*.{ts,tsx}"],
      options: {
        plugins: ["prettier-plugin-tailwindcss"],
        tailwindStylesheet: "./app/globals.css",
      },
    },
  ],
};

export default config;
