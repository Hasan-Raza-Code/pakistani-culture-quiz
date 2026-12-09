import { expect, test } from "@playwright/test";
import {
  answerCurrentQuestion,
  setExpiryInSeconds,
  startQuiz,
} from "./helpers";

test.describe("server-authoritative timer", () => {
  test("auto-submits when the deadline passes and marks the attempt expired", async ({
    page,
  }) => {
    const sessionId = await startQuiz(page);
    await answerCurrentQuestion(page, 0);

    // Give the client a short but realistic remaining window, then reload so
    // it re-reads the authoritative deadline from the server.
    await setExpiryInSeconds(sessionId, 8);
    await page.reload();

    await page.waitForURL(`**/result/${sessionId}`, { timeout: 60_000 });
    await expect(page.getByText("Time expired")).toBeVisible();
    await expect(page.getByText("EXPIRED", { exact: true })).toBeVisible();
    await expect(page.getByText("Time taken", { exact: true })).toBeVisible();
    await expect(page.getByText("15:00", { exact: true })).toBeVisible();
  });

  test("an expired attempt cannot be resumed from the quiz page", async ({
    page,
  }) => {
    const sessionId = await startQuiz(page);
    await setExpiryInSeconds(sessionId, 6);
    await page.reload();
    await page.waitForURL(`**/result/${sessionId}`, { timeout: 60_000 });

    await page.goto("/quiz");
    await page.waitForURL(`**/result/${sessionId}`, { timeout: 45_000 });
    await expect(page.getByText("Time expired")).toBeVisible();
  });

  test("the timer counts down rather than staying frozen", async ({ page }) => {
    await startQuiz(page);
    const first = await page
      .locator('header [aria-live="polite"]')
      .first()
      .innerText();

    await page.waitForTimeout(2200);

    const second = await page
      .locator('header [aria-live="polite"]')
      .first()
      .innerText();
    expect(second).not.toBe(first);
  });
});
