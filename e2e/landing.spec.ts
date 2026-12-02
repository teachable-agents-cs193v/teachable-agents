import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PASSWORDS } from "../e2e-auth/fixtures";

// The landing page is public, but teaching isn't: a visitor who clicks "Start
// teaching" is asked to make an account first, gets the intro, and then lands on
// Home, where the lessons are (team decision from user testing).
test("logged out, Start teaching asks you to sign up, then the intro, then Home", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /You teach\.\s*Pip learns\./ })).toBeVisible();
  await page.getByRole("link", { name: "Start teaching" }).first().click();
  await expect(page).toHaveURL(/\/signup$/);
  // A returning student can switch to logging in; that lands on Home too.
  await expect(page.getByRole("main").getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");

  await page.getByLabel("Name").fill("Test Student");
  await page.getByLabel("Email").fill(`student-${randomUUID()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORDS.strong);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/welcome$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /I.m Pip\. You.re going to teach me\./ })).toBeVisible();
  await page.getByRole("button", { name: "Skip intro" }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /^Welcome, Test!/ })).toBeVisible();
  // From Home, teaching and the Lesson Library are one tap away.
  await expect(page.getByRole("main").getByRole("link", { name: "Start teaching" })).toHaveAttribute("href", "/topics");
  await expect(page.getByRole("main").getByRole("link", { name: "Lesson Library", exact: true })).toHaveAttribute("href", "/topics");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Lessons" })).toBeVisible();
});

test("the closing call to action sends a visitor to sign up too", async ({ page }) => {
  await page.goto("/");
  const cta = page.getByRole("region", { name: /Teach Pip something today/ });
  await expect(cta.getByRole("link", { name: "Start teaching" })).toHaveAttribute("href", "/signup");
});
