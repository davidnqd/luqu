import js from "@eslint/js";
import globals from "globals";

// The library and the demo run in a browser; the tests and the build script run in Node.
export default [
  { ignores: ["demo/bundle.js"] },
  js.configs.recommended,
  {
    files: ["src/**/*.js", "demo/**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser },
    },
  },
  {
    files: ["test/**/*.js", "demo/**/*.mjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.node },
    },
  },
];
