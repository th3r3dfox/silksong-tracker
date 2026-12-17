// This is the configuration file for ESLint, the TypeScript linter:
// https://eslint.org/docs/latest/use/configure/

// @ts-check

import { completeConfigBase } from "eslint-config-complete";
import { defineConfig } from "eslint/config";

export default defineConfig(
  ...completeConfigBase,
  {
    rules: {
      // By default, the upstream "n/file-extension-in-import" rule is enabled to lint for ".js"
      // file extensions, which is standard practice when writing TypeScript with ECMAScript modules
      // that will be transpiled to JavaScript. Since we use Vite, we can use ".ts" file extensions,
      // which is less confusing. However, it does not seem possible to configure
      // "n/file-extension-in-import" to work with ".ts" file extensions. Thus, we use
      // "import-x/extensions" instead.
      "n/file-extension-in-import": "off",
      "import-x/extensions": ["warn", "ignorePackages", { fix: true }],

      // This codebase mutates parameters in several places.
      "no-param-reassign": "off",

      // We temporarily allow circular references.
      "import-x/no-cycle": "off",
    },
  },
  {
    // Save analysis must stay free of the DOM so that it can run in tests and scripts.
    files: ["src/analysis/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "warn",
        {
          patterns: [
            {
              regex: String.raw`(^|/)(elements|render-tab|save-data|save-store|utils)\.ts$`,
              message: "Analysis code must not depend on the DOM or app state.",
            },
            {
              regex: String.raw`(^|/)(tabs|components)/`,
              message: "Analysis code must not depend on the DOM or app state.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "warn",
        { name: "document", message: "Analysis code must not use the DOM." },
        { name: "window", message: "Analysis code must not use the DOM." },
      ],
    },
  },
  {
    files: ["**/*.test.ts"],
    rules: {
      "import-x/no-extraneous-dependencies": "off",
    },
  },
);
