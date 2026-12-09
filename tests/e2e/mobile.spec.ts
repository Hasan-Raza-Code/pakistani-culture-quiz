import { expect, test } from "@playwright/test";
import { startQuiz } from "./helpers";

async function assertNoHorizontalOverflow(
  page: import("@playwright/test").Page,
): Promise<void> {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("mobile experience", () => {
  test("landing and rules fit a phone viewport", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /pakistani culture quiz/i,
      }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto("/rules");
    await expect(
      page.getByRole("heading", { name: /quiz rules/i }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test("the quiz is answerable and navigable on a phone", async ({ page }) => {
    await startQuiz(page);
    await assertNoHorizontalOverflow(page);

    await expect(page.getByRole("radio")).toHaveCount(4);
    await expect(page.locator('header [aria-live="polite"]')).toBeVisible();

    await page.getByRole("radio").nth(1).tap();
    await expect(page.getByRole("radio").nth(1)).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(page.getByText("1/20")).toBeVisible();

    await page.getByRole("button", { name: /^next$/i }).tap();
    await expect(
      page.getByText("Question 2 of 20", { exact: false }),
    ).toBeVisible();

    const review = page.getByRole("button", { name: /review & submit/i });
    await review.scrollIntoViewIfNeeded();
    await review.tap();
    await expect(
      page.getByRole("dialog", { name: /confirm submission/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^submit quiz$/i }),
    ).toBeVisible();
  });
});
