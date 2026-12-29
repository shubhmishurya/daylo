import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** Which layer may import which: section 2 of the technical design. */
function forbidImports(files, regex, message) {
  return {
    files,
    ignores: ["**/*.test.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [{ regex, message }] }] },
  };
}
/** Matches "@/server/days" and "../server/days". */
const layers = (names) => `^(@/|(\\.\\./)+)(${names})(/|$)`;

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  forbidImports(["src/rules/**"], "^(?!\\./)", "Rules are pure and import only other rules."),
  forbidImports(["src/shared/**"], "^(@/|\\.\\./)", "Shared code imports nothing from the project."),
  forbidImports(["src/lib/**"], layers("app|features|components|server"), "lib may import only rules and shared."),
  forbidImports(
    ["src/features/**", "src/components/**"],
    layers("app|server"),
    "Browser code may import only rules, shared, lib and other UI.",
  ),
  forbidImports(["src/server/**"], layers("app|features|components|lib"), "Server code may import only rules and shared."),
  forbidImports(["src/app/**"], layers("server"), "Pages load data through /api, not from the server folder."),
  forbidImports(
    ["src/app/**/route.ts"],
    layers("rules|features|components|lib"),
    "Route handlers may import only server and shared.",
  ),
  globalIgnores([".next/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
