import { expect, test } from "@playwright/test";
import {
  answerCurrentQuestion,
  readTimerSeconds,
  startQuiz,
} from "./helpers";

test.describe("refresh behaviour", () => {
  test("refreshing keeps the session, saved answers and running timer", async ({
    page,
  }) => {
    const sessionId = await startQuiz(page);

    const before = await readTimerSeconds(page);
    await answerCurrentQuestion(page, 0);
    await page.getByRole("button", { name: /^next$/i }).click();
    await expect(
      page.getByText("Question 2 of 20", { exact: false }),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByRole("radiogroup")).toBeVisible({ timeout: 45_000 });

    const cookies = await page.context().cookies();
    const raw = cookies.find((cookie) => cookie.name === "qz_session")?.value;
    expect(raw?.startsWith(`${sessionId}.`)).toBe(true);

    const after = await readTimerSeconds(page);
    expect(after).toBeLessThanOrEqual(before);
    expect(after).toBeGreaterThanOrEqual(before - 30);
    // A reset would put the timer back at (or near) 15 minutes.
    expect(after).toBeLessThan(15 * 60);

    // Answer state survives even though the visible index resets to the first
    // unanswered question page.
    await expect(page.getByText("1/20")).toBeVisible();
    await expect(
      page.getByRole("radio").first(),
    ).toHaveAttribute("aria-checked", "true");
  });

  test("opening the quiz without a session redirects to the rules", async ({
    page,
  }) => {
    await page.goto("/quiz");
    await page.waitForURL(/\/rules$/);
    await expect(
      page.getByRole("heading", { name: /quiz rules/i }),
    ).toBeVisible();
  });
});
