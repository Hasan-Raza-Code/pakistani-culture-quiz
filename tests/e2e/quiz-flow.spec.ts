import { expect, test } from "@playwright/test";
import {
  answerCurrentQuestion,
  openSubmitDialog,
  startQuiz,
} from "./helpers";

test.describe("quiz flow", () => {
  test("answers one question at a time with progress and submits for a server score", async ({
    page,
  }) => {
    const sessionId = await startQuiz(page);

    await expect(
      page.getByText("Question 1 of 20", { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(4);
    await expect(page.getByRole("radio").first()).toHaveAttribute(
      "aria-checked",
      "false",
    );

    await answerCurrentQuestion(page, 0);
    await expect(page.getByText("1/20")).toBeVisible();

    await page.getByRole("button", { name: /^next$/i }).click();
    await expect(
      page.getByText("Question 2 of 20", { exact: false }),
    ).toBeVisible();
    await expect(page.getByText("1/20")).toBeVisible();

    await page.getByRole("button", { name: /previous/i }).click();
    await expect(
      page.getByText("Question 1 of 20", { exact: false }),
    ).toBeVisible();
    await expect(page.getByRole("radio").first()).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await openSubmitDialog(page);
    await expect(page.getByText(/19 unanswered questions/i)).toBeVisible();
    await page.getByRole("button", { name: /go back/i }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await openSubmitDialog(page);
    await page.getByRole("button", { name: /^submit quiz$/i }).click();

    await page.waitForURL(`**/result/${sessionId}`);
    await expect(page.getByText("Your score")).toBeVisible();
    await expect(page.getByText("/ 100")).toBeVisible();
    await expect(page.getByText("Summary")).toBeVisible();
    await expect(page.getByText("Correct", { exact: true })).toBeVisible();
    await expect(page.getByText("Incorrect", { exact: true })).toBeVisible();
    await expect(page.getByText("Unanswered", { exact: true })).toBeVisible();
    await expect(page.getByText("Time taken", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /retake quiz/i }),
    ).toBeVisible();

    const html = await page.content();
    expect(html).not.toContain("correctAnswer");
    expect(html).not.toContain("isCorrect");

    await page.getByRole("link", { name: /retake quiz/i }).click();
    await expect(page).toHaveURL(/\/rules$/);
  });

  test("a submitted attempt cannot be replayed through the quiz page", async ({
    page,
  }) => {
    const sessionId = await startQuiz(page);
    await openSubmitDialog(page);
    await page.getByRole("button", { name: /^submit quiz$/i }).click();
    await page.waitForURL(`**/result/${sessionId}`);

    await page.goto("/quiz");
    await page.waitForURL(`**/result/${sessionId}`);
    await expect(page.getByText("Your score")).toBeVisible();
  });

  test("the submission dialog can be dismissed without submitting", async ({
    page,
  }) => {
    await startQuiz(page);
    await openSubmitDialog(page);
    await page.getByRole("button", { name: /go back/i }).click();
    await expect(page.getByRole("radio")).toHaveCount(4);
    await expect(page).toHaveURL(/\/quiz$/);
  });
});
