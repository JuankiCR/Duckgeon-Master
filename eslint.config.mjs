import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  {
    ignores: [".next/**", ".next-build/**", "node_modules/**", "scripts/**", "next-env.d.ts"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    files: ["src/engine/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react/*",
                "react-dom",
                "react-dom/*",
                "next",
                "next/*",
                "appwrite",
                "appwrite/*",
                "node-appwrite",
                "node-appwrite/*",
                "konva",
                "konva/*",
                "react-konva",
                "react-konva/*",
              ],
              message:
                "src/engine/ debe mantenerse puro y determinista (sin React, Next, Appwrite ni Konva).",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
