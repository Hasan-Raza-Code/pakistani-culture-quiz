import { expect, test, type Page } from "@playwright/test";
import {
  countSecurityEvents,
  readSessionRow,
  startQuiz,
} from "./helpers";

async function triggerTabSwitch(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

async function triggerFullscreenExit(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => null,
    });
    document.dispatchEvent(new Event("fullscreenchange"));
  });
}

async function dismissWarning(page: Page): Promise<void> {
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: /return to quiz/i }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
}

test.describe("security violations", () => {
  test("the first tab switch warns and the second invalidates the attempt", async ({
    page,
  }) => {
    const sessionId = await startQuiz(page);

    await triggerTabSwitch(page);
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByText(/warning 1 of 2/i)).toBeVisible();
    await dismissWarning(page);

    await triggerTabSwitch(page);
    await expect(
      page.getByRole("alertdialog", { name: /attempt invalidated/i }),
    ).toBeVisible();

    await page.waitForURL(`**/result/${sessionId}`, { timeout: 30_000 });
    await expect(page.getByText("Attempt invalidated")).toBeVisible();
    await expect(page.getByText("Invalidated", { exact: true })).toBeVisible();
    await expect(page.getByText("0", { exact: true }).first()).toBeVisible();

    const row = await readSessionRow(sessionId);
    expect(row.status).toBe("INVALIDATED");
    expect(row.tabSwitchCount).toBe(2);
    expect(await countSecurityEvents(sessionId, "TAB_SWITCH")).toBe(2);
  });

  test("repeated fullscreen exits invalidate the attempt", async ({ page }) => {
    const sessionId = await startQuiz(page);

    await triggerFullscreenExit(page);
    await expect(page.getByText(/fullscreen warning/i)).toBeVisible();
    await dismissWarning(page);

    await triggerFullscreenExit(page);
    await expect(
      page.getByRole("alertdialog", { name: /attempt invalidated/i }),
    ).toBeVisible();

    await page.waitForURL(`**/result/${sessionId}`, { timeout: 30_000 });
    const row = await readSessionRow(sessionId);
    expect(row.status).toBe("INVALIDATED");
    expect(row.fullscreenExitCount).toBe(2);
    expect(await countSecurityEvents(sessionId, "FULLSCREEN_EXIT")).toBe(2);
  });

  test("copy and right-click are blocked and logged without invalidating", async ({
    page,
  }) => {
    const sessionId = await startQuiz(page);

    const copyPrevented = await page.evaluate(() => {
      const event = new Event("copy", { bubbles: true, cancelable: true });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(copyPrevented).toBe(true);

    const menuPrevented = await page.evaluate(() => {
      const event = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(menuPrevented).toBe(true);

    await expect
      .poll(() => countSecurityEvents(sessionId, "COPY"), { timeout: 15_000 })
      .toBe(1);
    await expect
      .poll(() => countSecurityEvents(sessionId, "CONTEXT_MENU"), {
        timeout: 15_000,
      })
      .toBe(1);

    const row = await readSessionRow(sessionId);
    expect(row.status).toBe("ACTIVE");
    expect(row.tabSwitchCount).toBe(0);
    expect(row.fullscreenExitCount).toBe(0);
  });

  test("devtools shortcuts are intercepted and logged", async ({ page }) => {
    const sessionId = await startQuiz(page);

    const prevented = await page.evaluate(() => {
      const event = new KeyboardEvent("keydown", {
        key: "F12",
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(prevented).toBe(true);

    await expect
      .poll(() => countSecurityEvents(sessionId, "DEVTOOLS_SHORTCUT"), {
        timeout: 15_000,
      })
      .toBe(1);

    const row = await readSessionRow(sessionId);
    expect(row.status).toBe("ACTIVE");
  });
});
