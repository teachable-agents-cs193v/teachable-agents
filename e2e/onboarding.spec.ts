import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PASSWORDS } from "../e2e-auth/fixtures";
import { signUpTestStudent } from "../e2e-auth/signIn";

// Week 10 team feedback: a new account gets a full-screen intro (meet Pip, a
// practice lesson, customise your Pip, ready), Pip's look is saved on the
// account, and How it works / Your data and AI are in the signed-in navigation.

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });
const main = (page: Page) => page.getByRole("main");
/** Any drawing of Pip on the page carries the student's look as data attributes. */
const pip = (page: Page) => page.getByRole("img", { name: /^Pip/ }).first();

async function signUpThroughForm(page: Page) {
  const email = `student-${randomUUID()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Test Student");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORDS.strong);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/welcome$/, { timeout: 30_000 });
  return email;
}

async function logOut(page: Page) {
  await nav(page).getByRole("button", { name: "Log out" }).click();
  await expect(nav(page).getByRole("link", { name: "Log in" })).toBeVisible();
}

/** Through the form, starting logged out; every login lands on Home. */
async function logIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORDS.strong);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 });
}

async function expectLook(page: Page, look: { hair: string; outfit: string; accessory: string }) {
  await expect(pip(page)).toHaveAttribute("data-hair", look.hair);
  await expect(pip(page)).toHaveAttribute("data-outfit", look.outfit);
  await expect(pip(page)).toHaveAttribute("data-accessory", look.accessory);
}

test.describe("the intro after signing up", () => {
  test("meet Pip, a three-turn practice lesson, customise Pip, then Home shows that Pip everywhere", async ({ browser, baseURL }) => {
    const page = await (await browser.newContext()).newPage();
    const email = await signUpThroughForm(page);

    // 1. Meet Pip: full screen, no site nav.
    await expect(page.getByRole("heading", { name: /I.m Pip\. You.re going to teach me\./ })).toBeVisible();
    await expect(nav(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Try it with Pip" }).click();

    // 2. Practice: whatever you write, Pip asks, gets it wrong, says it back, gets it.
    const log = page.getByRole("log", { name: "Practice conversation with Pip" });
    await expect(log.locator("[data-role=learner]")).toHaveCount(1);
    const composer = page.getByLabel("Your message to Pip");
    for (const [i, line] of ["Gravity pulls them toward the ground.", "No, everything is pulled the same. Air just slows light things down.", "Yes, exactly."].entries()) {
      await composer.fill(line);
      await page.getByRole("button", { name: "Send message" }).click();
      await expect(log.locator("[data-role=student]")).toHaveCount(i + 1);
      await expect(log.locator("[data-role=learner]")).toHaveCount(i + 2);
    }
    await expect(log.getByText("Pip learned something new!")).toBeVisible();
    await expect(page.getByText("That's the whole loop")).toBeVisible();
    await page.getByRole("button", { name: "Next: customize your Pip" }).click();

    // 3. Customise: the preview follows every choice.
    await expect(page.getByRole("heading", { name: "Make Pip yours." })).toBeVisible();
    const preview = page.getByTestId("pip-preview").getByRole("img");
    await expect(preview).toHaveAttribute("data-hair", "bob");
    await page.getByText("Curly", { exact: true }).click();
    await page.getByText("Butter", { exact: true }).click();
    await page.getByText("Beanie", { exact: true }).click();
    await expect(preview).toHaveAttribute("data-hair", "curly");
    await expect(preview).toHaveAttribute("data-outfit", "butter");
    await expect(preview).toHaveAttribute("data-accessory", "beanie");
    await page.getByRole("button", { name: "Save and continue" }).click();

    // 4. Ready: the data statement, then Home.
    await expect(page.getByRole("heading", { name: /Ready to go, Test\./ })).toBeVisible();
    await expect(page.getByRole("link", { name: "The full details" })).toHaveAttribute("href", "/ai-data");
    await page.getByRole("link", { name: "Go to Home" }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: /^Welcome, Test!/ })).toBeVisible();
    const chosen = { hair: "curly", outfit: "butter", accessory: "beanie" };
    await expectLook(page, chosen);

    // Survives a refresh, a new login, and a new device.
    await page.reload();
    await expectLook(page, chosen);
    await logOut(page);
    await logIn(page, email);
    await expectLook(page, chosen);
    const device2 = await (await browser.newContext()).newPage();
    await logIn(device2, email);
    await expectLook(device2, chosen);
    // The profile shows that Pip by the name and opens the customiser on the saved choice.
    await device2.goto("/profile");
    await expect(device2.getByRole("img", { name: /^Your Pip/ }).first()).toHaveAttribute("data-hair", "curly");
    await expect(device2.getByTestId("pip-preview").getByRole("img")).toHaveAttribute("data-hair", "curly");

    // A second account on the same browser has its own, untouched Pip.
    const other = await (await browser.newContext()).newPage();
    await signUpTestStudent(other, baseURL);
    await other.goto("/dashboard");
    await expectLook(other, { hair: "bob", outfit: "sage", accessory: "none" });
    await other.goto("/profile");
    await other.getByText("Short", { exact: true }).click();
    await other.getByText("Round glasses", { exact: true }).click();
    await other.getByRole("button", { name: "Save your Pip" }).click();
    await expect(main(other).getByRole("status")).toContainText("Saved.");
    await other.goto("/dashboard");
    await expectLook(other, { hair: "short", outfit: "sage", accessory: "glasses" });
    // ...and the first account still has its own.
    await device2.goto("/dashboard");
    await expectLook(device2, chosen);
  });

  test("the intro can be skipped, and Home offers it again until a first lesson", async ({ page }) => {
    await signUpThroughForm(page);
    await page.getByRole("button", { name: "Skip intro" }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Take the intro" })).toHaveAttribute("href", "/welcome");
    await page.getByRole("link", { name: "Take the intro" }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByRole("heading", { name: /I.m Pip/ })).toBeVisible();
  });

  test("a deep link set before signing up is kept through the intro", async ({ page }) => {
    const email = `student-${randomUUID()}@example.com`;
    await page.goto("/signup?next=%2Ftopics");
    await page.getByLabel("Name").fill("Test Student");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORDS.strong);
    await page.getByRole("button", { name: "Sign up" }).click();
    await expect(page).toHaveURL(/\/welcome\?next=%2Ftopics$/, { timeout: 30_000 });
    await page.getByRole("button", { name: "Skip intro" }).click();
    await expect(page).toHaveURL(/\/topics$/, { timeout: 30_000 });
  });
});

test.describe("How it works and Your data and AI in the signed-in navigation", () => {
  const PAGES = [
    { name: "How it works", url: /\/how-it-works$/, heading: "Three steps, one curious student." },
    { name: "Your data and AI", url: /\/ai-data$/, heading: "What happens to what you teach Pip" },
  ];

  test("desktop: both open from the bar and mark themselves current", async ({ page, baseURL }) => {
    await signUpTestStudent(page, baseURL);
    await page.goto("/dashboard");
    for (const { name, url, heading } of PAGES) {
      await nav(page).getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await expect(nav(page).getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
    }
    // Logged in, the How it works page offers the lessons, not a sign-up.
    await page.goto("/how-it-works");
    await expect(main(page).getByRole("link", { name: "Pick a lesson" })).toHaveAttribute("href", "/topics");
    await expect(main(page).getByRole("link", { name: "Start teaching" })).toHaveCount(0);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("both are in the menu and work", async ({ page, baseURL }) => {
      await signUpTestStudent(page, baseURL);
      await page.goto("/dashboard");
      for (const { name, url, heading } of PAGES) {
        await page.getByRole("button", { name: "Open menu" }).click();
        await page.locator("#mobile-nav").getByRole("link", { name, exact: true }).click();
        await expect(page).toHaveURL(url);
        await expect(page.getByRole("heading", { name: heading })).toBeVisible();
        await expect(page.locator("#mobile-nav")).toHaveCount(0); // the menu closes on navigation
      }
    });
  });
});
