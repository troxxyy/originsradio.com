import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist", ".next", "node_modules", "public", "public/**",
      // The standalone Spline exports ship the same generated Draco loader.
      "assets/spline/*/public/draco_wasm_wrapper.js",
      "assets/spline/*/dist/**",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx,js,jsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        {
          allowConstantExport: true,
          allowExportNames: ["metadata", "viewport", "generateMetadata", "generateStaticParams", "revalidate", "dynamic", "runtime"],
        },
      ],
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "@typescript-eslint/no-require-imports": "off",
      "no-case-declarations": "off",
      "no-constant-condition": "off",
      "no-empty": "off",
      "no-extra-semi": "off",
      "no-prototype-builtins": "off",
    },
  },
  {
    // Keep the MIT-licensed registry sources byte-for-byte comparable upstream.
    files: ["src/app/components/liquid-glass/dom-snapshot.ts"],
    rules: { "prefer-const": "off" },
  },
  {
    files: ["src/app/components/liquid-glass/glass-layer.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  }
);
