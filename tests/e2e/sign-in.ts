import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";

export const newEmail = () => `${randomUUID()}@example.com`;

/** From /signin through "Google" and back. */
export async function continueWithGoogle(page: Page, email: string) {
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** A new user who has finished setup and is on My Day. */
export async function signIn(page: Page) {
  await page.goto("/");
  await continueWithGoogle(page, newEmail());
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
}
