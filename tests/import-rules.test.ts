import { ESLint } from "eslint";
import { expect, test } from "vitest";

const eslint = new ESLint();

async function isAllowed(file: string, imported: string) {
  const [result] = await eslint.lintText(`import "${imported}";\n`, { filePath: file });
  const fatal = result.messages.find((message) => message.fatal);
  if (fatal) throw new Error(fatal.message);
  return !result.messages.some((message) => message.ruleId === "no-restricted-imports");
}

test.each([
  ["src/features/today/a.ts", "@/rules/day"],
  ["src/features/today/a.ts", "@/lib/api"],
  ["src/components/a.ts", "@/shared/schemas"],
  ["src/app/api/me/route.ts", "@/server/route"],
  ["src/app/api/me/route.ts", "@/shared/schemas"],
  ["src/app/(app)/page.tsx", "@/features/today/day-screen"],
  ["src/server/days.ts", "@/rules/goal"],
  ["src/server/days.ts", "./errors"],
  ["src/server/days.ts", "drizzle-orm"],
  ["src/rules/goal.ts", "./dates"],
  ["src/rules/goal.test.ts", "vitest"],
  ["src/shared/schemas.ts", "zod"],
])("%s may import %s", async (file, imported) => {
  expect(await isAllowed(file, imported)).toBe(true);
});

test.each([
  ["src/features/today/a.ts", "@/server/days"],
  ["src/features/today/a.ts", "../../server/days"],
  ["src/components/a.ts", "@/server/db"],
  ["src/lib/api.ts", "@/server/db"],
  ["src/app/(app)/page.tsx", "@/server/days"],
  ["src/app/api/me/route.ts", "@/rules/day"],
  ["src/app/api/me/route.ts", "@/features/today/a"],
  ["src/server/days.ts", "@/features/today/a"],
  ["src/rules/goal.ts", "@/server/db"],
  ["src/rules/goal.ts", "react"],
  ["src/shared/schemas.ts", "@/rules/day"],
])("%s may not import %s", async (file, imported) => {
  expect(await isAllowed(file, imported)).toBe(false);
});
