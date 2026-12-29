import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signIn } from "./sign-in";

test.beforeEach(({ page }) => signIn(page));

const TABS = [
  { label: "My Day", path: "/", heading: "Today" },
  { label: "Goals", path: "/goals", heading: "Goals" },
  { label: "Calendar", path: "/calendar", heading: "Calendar" },
  { label: "Stats", path: "/stats", heading: "Stats" },
];

test("every tab opens its page and is marked as current", async ({ page }) => {
  await page.goto("/settings");
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const { label, path, heading } of TABS) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(label);
  }
});

test("the bar is at the bottom, and a sidebar on desktop", async ({ page }, { project }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  const box = (await nav.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  if (project.name === "desktop") {
    expect(box).toMatchObject({ x: 0, y: 0, height });
    await nav.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL("/settings");
  } else {
    expect(box.y).toBeGreaterThan(height / 2);
    expect(box.x + box.width / 2).toBeCloseTo(width / 2, 0);
    await expect(nav.getByRole("link", { name: "Settings" })).toBeHidden();
    await page.getByRole("link", { name: "Settings" }).click(); // the avatar
    await expect(page).toHaveURL("/settings");
  }
});

for (const path of ["/", "/goals", "/calendar", "/stats", "/settings", "/nowhere"]) {
  test(`${path} is accessible and fits the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const target of await page.getByRole("link").or(page.getByRole("button")).all()) {
      const box = (await target.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
  });
}

test("an unknown address says so and leads to My Day", async ({ page }) => {
  expect((await page.goto("/nowhere"))!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "We couldn’t find that page" })).toBeVisible();
  await page.getByRole("link", { name: "Go to My Day" }).click();
  await expect(page).toHaveURL("/");
});
