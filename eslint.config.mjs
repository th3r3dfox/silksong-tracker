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
      "import-x/extensions": ["warn", "ignorePackages", { fix: true }],

      // See the comment for "import-x/extensions".
      "n/file-extension-in-import": "off",

      // Functions often set properties on the DOM elements and state objects they are given.
      "no-param-reassign": ["warn", { props: false }],

      // Each module keeps its own state (such as the loaded save or whether its listeners are
      // registered) in top-level variables.
      "unicorn/no-top-level-assignment-in-function": "off",
    },
  },

  // Save analysis must stay free of the DOM so that it can run in tests and scripts.
  {
    files: ["src/analysis/**/*.ts"],
    rules: {
      "no-restricted-globals": [
        "warn",
        {
          message: "Analysis code must not use the DOM.",
          name: "document",
        },
        {
          message: "Analysis code must not use the DOM.",
          name: "window",
        },
      ],

      "no-restricted-imports": [
        "warn",
        {
          patterns: [
            {
              message: "Analysis code must not depend on the DOM or app state.",
              regex: String.raw`(^|/)(elements|events|file-handle-store|file-system-access|manual-marks|page-elements|render-tab|save-data|save-store|utils)\.ts$`,
            },
            {
              message: "Analysis code must not depend on the DOM or app state.",
              regex: "(^|/)(tabs|components)/",
            },
          ],
        },
      ],
    },
  },

  {
    files: ["**/*.test.ts"],
    rules: {
      "import-x/no-extraneous-dependencies": "off",
    },
  },
  {
    // Tests build and change fake save files in place.
    files: ["**/*.test.ts", "src/analysis/test-fixtures.ts"],
    rules: {
      "complete/type-declaration-immutability": "off",
    },
  },
);
