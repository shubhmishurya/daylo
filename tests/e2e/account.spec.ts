import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { continueWithGoogle, newEmail, signIn } from "./sign-in";

test("sign in, set up, sign out, sign in again: same profile (test 1)", async ({ page }) => {
  const email = newEmail();
  await page.goto("/");
  await expect(page).toHaveURL("/signin");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await continueWithGoogle(page, email);

  await expect(page.getByRole("heading", { name: "Welcome to Daylo" })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Asha Rao");
  await expect(page.getByLabel("Time zone")).toHaveValue("Asia/Kolkata");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("Name").fill("Asha");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("main")).toContainText("Asha");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/signin");
  await page.goto("/goals");
  await expect(page).toHaveURL("/signin?next=%2Fgoals");

  await continueWithGoogle(page, email);
  await expect(page).toHaveURL("/goals"); // no setup, and back where they were going
  await expect(page.getByRole("heading", { name: "Goals" })).toBeVisible();
});

test("setup asks for a name", async ({ page }) => {
  await page.goto("/");
  await continueWithGoogle(page, newEmail());
  await expect(page.getByLabel("Name")).toHaveValue("Asha Rao");
  await page.getByLabel("Name").fill("  ");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter a name.")).toBeVisible();
  await expect(page.getByLabel("Name")).toBeFocused();
});

test("cancelling at Google returns to sign-in with a message", async ({ page }) => {
  await page.goto("/signin");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Sign-in didn’t finish. Try again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
});

test("sign-in never leads to another site", async ({ page }) => {
  for (const next of ["https://evil.test/", "//evil.test/", "/\\evil.test/"]) {
    await page.context().clearCookies();
    await page.goto(`/signin?next=${encodeURIComponent(next)}`);
    await continueWithGoogle(page, newEmail());
    await expect(page.getByRole("heading", { name: "Welcome to Daylo" })).toBeVisible();
    await expect(page).toHaveURL("/");
  }
});

test("a forged session is refused", async ({ page, request }) => {
  await signIn(page);
  const cookies = (await page.context().cookies()).filter(({ name }) => /auth-token(\.\d+)?$/.test(name));
  const value = cookies.map(({ value }) => decodeURIComponent(value)).join("");
  const session = JSON.parse(Buffer.from(value.replace("base64-", ""), "base64url").toString());
  const send = (token: string) =>
    request.get("/api/me", {
      headers: { cookie: `sb-localhost-auth-token=base64-${Buffer.from(JSON.stringify({ ...session, access_token: token })).toString("base64url")}` },
    });
  expect((await send(session.access_token)).status()).toBe(200);
  const [head, body, signature] = session.access_token.split(".");
  const claims = { ...JSON.parse(Buffer.from(body, "base64url").toString()), sub: "22222222-2222-4222-8222-222222222222" };
  expect((await send(`${head}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${signature}`)).status()).toBe(401);
});

test("a failed load offers Try again", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/me", (route) => route.fulfill({ status: 500, json: { error: { code: "server_error", message: "x" } } }));
  await page.reload();
  await expect(page.getByRole("heading", { name: "This didn’t load" })).toBeVisible();
  await page.unroute("**/api/me");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});
