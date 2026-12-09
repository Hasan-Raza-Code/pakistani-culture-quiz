import { expect, test } from "@playwright/test";

test.describe("landing and rules", () => {
  test("landing page presents the quiz and links to the rules", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Pakistani Culture Quiz/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /pakistani culture quiz/i,
      }),
    ).toBeVisible();
    await expect(page.getByText("20", { exact: true }).first()).toBeVisible();

    await page.getByRole("link", { name: /^start quiz$/i }).first().click();
    await expect(page).toHaveURL(/\/rules$/);
  });

  test("rules page lists ten rules and gates the start button", async ({
    page,
  }) => {
    await page.goto("/rules");
    await expect(
      page.getByRole("heading", { name: /quiz rules/i }),
    ).toBeVisible();
    await expect(page.locator("ol > li")).toHaveCount(10);
    await expect(page.getByText("15 minutes · 20 questions")).toBeVisible();

    const start = page.getByRole("button", { name: /start quiz/i });
    await expect(start).toBeDisabled();

    await page
      .getByRole("checkbox", { name: /i have read and accept the rules/i })
      .check();
    await expect(start).toBeEnabled();
  });

  test("unknown routes show the not-found page", async ({ page }) => {
    const response = await page.goto("/definitely-not-a-page");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: /this page isn't available/i }),
    ).toBeVisible();
  });

  test("result pages are not exposed without a session", async ({ page }) => {
    const response = await page.goto(
      "/result/00000000-0000-4000-8000-000000000000",
    );
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: /this page isn't available/i }),
    ).toBeVisible();
  });
});
