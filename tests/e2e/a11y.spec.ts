import { expect, test } from "@playwright/test";
import { openSubmitDialog, startQuiz } from "./helpers";

test.describe("accessibility basics", () => {
  test("the skip link is the first focusable control", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: /skip to content/i }),
    ).toBeFocused();
  });

  test("the rules page exposes a labelled checkbox and disabled start", async ({
    page,
  }) => {
    await page.goto("/rules");
    const checkbox = page.getByRole("checkbox", {
      name: /i have read and accept the rules/i,
    });
    await expect(checkbox).toHaveAttribute("aria-checked", "false");

    const start = page.getByRole("button", { name: /start quiz/i });
    await expect(start).toBeDisabled();
    await checkbox.click();
    await expect(checkbox).toHaveAttribute("aria-checked", "true");
    await expect(start).toBeEnabled();
  });

  test("the quiz exposes a labelled radiogroup and keyboard-selectable options", async ({
    page,
  }) => {
    await startQuiz(page);

    await expect(page.locator("main#main")).toBeVisible();
    await expect(
      page.getByRole("radiogroup", { name: /question 1 options/i }),
    ).toBeVisible();
    await expect(page.getByRole("progressbar")).toBeVisible();
    await expect(page.locator('header [aria-live="polite"]')).toBeVisible();

    const first = page.getByRole("radio").first();
    await first.focus();
    await page.keyboard.press("Enter");
    await expect(first).toHaveAttribute("aria-checked", "true");
    await expect(page.getByText("1/20")).toBeVisible();
  });

  test("the result page has a top-level heading and a clear next action", async ({
    page,
  }) => {
    const sessionId = await startQuiz(page);
    await openSubmitDialog(page);
    await page.getByRole("button", { name: /^submit quiz$/i }).click();
    await page.waitForURL(`**/result/${sessionId}`);

    await expect(
      page.getByRole("heading", { level: 1, name: /quiz result/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /back to home/i }),
    ).toBeVisible();
  });
});
