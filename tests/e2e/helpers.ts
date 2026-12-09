import { expect, type Page } from "@playwright/test";
import { Client } from "pg";

const connectionString =
  process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

async function withClient<T>(operation: (client: Client) => Promise<T>): Promise<T> {
  if (!connectionString) {
    throw new Error("TEST_DATABASE_URL is required for E2E database helpers.");
  }
  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await operation(client);
  } finally {
    await client.end();
  }
}

export async function getSessionId(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  const raw = cookies.find((cookie) => cookie.name === "qz_session")?.value;
  if (!raw || !raw.includes(".")) {
    throw new Error("No quiz session cookie found in the browser context.");
  }
  return raw.slice(0, raw.indexOf("."));
}

export async function startQuiz(page: Page): Promise<string> {
  await page.goto("/rules");
  await page
    .getByRole("checkbox", { name: /i have read and accept the rules/i })
    .check();
  await page.getByRole("button", { name: /start quiz/i }).click();
  await page.waitForURL("**/quiz");
  await expect(page.getByRole("radiogroup")).toBeVisible({ timeout: 45_000 });
  return getSessionId(page);
}

/** Move the session deadline without changing the 15 minute window. */
export async function setExpiryInSeconds(
  sessionId: string,
  secondsFromNow: number,
): Promise<void> {
  const expiresAt = new Date(Date.now() + secondsFromNow * 1000);
  const startedAt = new Date(expiresAt.getTime() - 900_000);
  await withClient(async (client) => {
    // Prisma stores UTC wall-clock values in `timestamp(3)` columns. Passing
    // Date objects to node-postgres would serialise them in the local zone and
    // shift the deadline, so send ISO UTC strings explicitly.
    await client.query(
      'UPDATE "QuizSession" SET "startedAt" = $1, "expiresAt" = $2 WHERE "id" = $3',
      [startedAt.toISOString(), expiresAt.toISOString(), sessionId],
    );
  });
}

export async function countSecurityEvents(
  sessionId: string,
  eventType?: string,
): Promise<number> {
  return withClient(async (client) => {
    const result = eventType
      ? await client.query(
          'SELECT COUNT(*)::int AS count FROM "SecurityEvent" WHERE "sessionId" = $1 AND "eventType" = $2',
          [sessionId, eventType],
        )
      : await client.query(
          'SELECT COUNT(*)::int AS count FROM "SecurityEvent" WHERE "sessionId" = $1',
          [sessionId],
        );
    return result.rows[0].count as number;
  });
}

export async function readSessionRow(sessionId: string): Promise<{
  status: string;
  score: number | null;
  tabSwitchCount: number;
  fullscreenExitCount: number;
}> {
  return withClient(async (client) => {
    const result = await client.query(
      'SELECT "status", "score", "tabSwitchCount", "fullscreenExitCount" FROM "QuizSession" WHERE "id" = $1',
      [sessionId],
    );
    if (result.rowCount === 0) throw new Error(`Session ${sessionId} not found.`);
    return result.rows[0];
  });
}

export async function readTimerSeconds(page: Page): Promise<number> {
  const timer = page.locator('header [aria-live="polite"]').first();
  await expect(timer).toBeVisible();
  const text = await timer.innerText();
  const match = text.match(/(\d{1,2}):(\d{2})/);
  if (!match) throw new Error(`Could not parse timer text "${text}".`);
  return Number(match[1]) * 60 + Number(match[2]);
}

export async function answerCurrentQuestion(
  page: Page,
  optionIndex = 0,
): Promise<void> {
  const options = page.getByRole("radio");
  await expect(options).toHaveCount(4);
  await options.nth(optionIndex).click();
  await expect(options.nth(optionIndex)).toHaveAttribute("aria-checked", "true");
  await expect(
    page.getByText("Answered", { exact: true }).first(),
  ).toBeVisible();
}

export async function openSubmitDialog(page: Page): Promise<void> {
  await page.getByRole("button", { name: /review & submit/i }).click();
  await expect(
    page.getByRole("dialog", { name: /confirm submission/i }),
  ).toBeVisible();
}
