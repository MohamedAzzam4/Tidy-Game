import { test, expect, type Page } from '@playwright/test';

/**
 * P01a — the save-safety regressions, through the real page.
 *
 * The bug these exist for is not a crash: a boot that could not read the run
 * copied it aside and deleted the original in the same breath, and a URL whose
 * tape size disagreed with the file did the same. Both paths destroyed the only
 * copy. Everything below is asserted against `localStorage` itself, so a later
 * change that quietly starts writing on the read path fails here.
 *
 * No sleeps: every wait is a state (the panel, the shell, a download event).
 */

const SAVE_KEY = 'tidy-tapes-3d-save-v1';
const REJECTED_KEY = 'tidy-tapes-3d-save-v1-rejected';
/** Deliberately ugly, with whitespace and a newline, so "byte for byte" means something. */
const BAD_BYTES = '{\n  "version": 1,\n  "tapeSizePercent": 150,\n  "seed": "not a number"\n}\n';

const shellReady = async (page: Page) => {
  await page.waitForFunction(() => (window as unknown as { __shell?: { ready: boolean } }).__shell?.ready === true);
};

const recoveryVisible = async (page: Page) => {
  await page.waitForSelector('[data-save-recovery]', { state: 'visible' });
};

const stored = (page: Page, key: string) =>
  page.evaluate((k) => window.localStorage.getItem(k), key);

/**
 * The file without the two numbers an ordinary save moves on its own: the write
 * stamp and the clock the run has been playing for. "The file was not rewritten"
 * is a claim about everything else in it - the board, the record, the settings.
 */
const body = (raw: string | null) => {
  const value = JSON.parse(raw as string) as Record<string, unknown>;
  delete value.savedAt;
  const run = value.run as Record<string, unknown> | undefined;
  if (run) delete run.playSeconds;
  return value;
};

const seedSave = async (page: Page, raw: string) => {
  await page.addInitScript(
    ([key, value]) => {
      // Exactly once per tab: a reload inside the test must see whatever the
      // page itself left behind, not the seed again.
      if (window.sessionStorage.getItem('p01a-seeded') === '1') return;
      window.localStorage.setItem(key as string, value as string);
      window.sessionStorage.setItem('p01a-seeded', '1');
    },
    [SAVE_KEY, raw] as const,
  );
};

test('P01a: a malformed save is kept, explained on every boot, and exports byte for byte', async ({ page }) => {
  await seedSave(page, BAD_BYTES);
  await page.goto('/');
  await recoveryVisible(page);

  // The screen says why, and the room is not running behind it.
  expect(await page.locator('[data-save-recovery-reasons] li').count()).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as unknown as { __shell?: unknown }).__shell)).toBeUndefined();

  // The bytes are untouched, and no copy was made or removed behind his back.
  expect(await stored(page, SAVE_KEY)).toBe(BAD_BYTES);
  expect(await stored(page, REJECTED_KEY)).toBeNull();

  // Export gives him exactly what is on disk, whitespace and newline included.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-recovery-action="Export a copy"]').click(),
  ]);
  const path = await download.path();
  expect(path).not.toBeNull();
  const exported = await (await import('node:fs/promises')).readFile(path as string, 'utf8');
  expect(exported).toBe(BAD_BYTES);

  // ... and the export changed nothing on disk, including after the page is hidden.
  expect(await stored(page, SAVE_KEY)).toBe(BAD_BYTES);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await stored(page, SAVE_KEY)).toBe(BAD_BYTES);

  // Second boot: same bytes, same warning. Nothing was cleaned up to make the
  // notice go away.
  await page.reload();
  await recoveryVisible(page);
  expect(await stored(page, SAVE_KEY)).toBe(BAD_BYTES);

  // The fresh room stays locked until a copy exists.
  const fresh = page.locator('[data-recovery-action="Start a fresh room"]');
  await expect(fresh).toBeDisabled();
  await Promise.all([page.waitForEvent('download'), page.locator('[data-recovery-action="Export a copy"]').click()]);
  await expect(fresh).toBeEnabled();

  // Choosing it keeps the old bytes as a backup and starts a writable room.
  await fresh.click();
  await shellReady(page);
  expect(await stored(page, SAVE_KEY)).toBeNull();
  expect(await stored(page, REJECTED_KEY)).toBe(BAD_BYTES);
});

test('P01a: a denied storage shows Retry and no export, and recovers in place', async ({ page }) => {
  // The property read itself throws while the flag is set, which is what a
  // browser does when it refuses storage - before any method is called.
  await page.addInitScript(() => {
    const w = window as unknown as { __denyStorage?: boolean };
    w.__denyStorage = true;
    const real = window.localStorage;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        if (w.__denyStorage) throw new DOMException('denied', 'SecurityError');
        return real;
      },
    });
  });
  await page.goto('/');
  await recoveryVisible(page);

  // A denied read has no bytes, so there is nothing to export and nothing that
  // could be exported as an empty replacement.
  expect(await page.locator('[data-recovery-action="Export a copy"]').count()).toBe(0);
  expect(await page.locator('[data-recovery-action="Retry"]').count()).toBe(1);

  // Permissions come back: Retry re-reads the original key in place.
  await page.evaluate(() => {
    (window as unknown as { __denyStorage?: boolean }).__denyStorage = false;
  });
  await page.locator('[data-recovery-action="Retry"]').click();
  await shellReady(page);
  await expect(page.locator('[data-save-recovery]')).toHaveCount(0);
});

test('P01a: a save at another size is offered back at its own size and never rewritten', async ({ page }) => {
  // Make a real save at 125% by letting the shell write one: a slider move is a
  // settings change, which is a save.
  await page.goto('/?tapeSize=125');
  await shellReady(page);
  await page.locator('input[aria-label="Mouse sensitivity"]').fill('140');
  await page.waitForFunction(
    (key) => {
      const raw = window.localStorage.getItem(key as string);
      if (!raw) return false;
      return JSON.parse(raw).tapeSizePercent === 125;
    },
    SAVE_KEY,
  );
  const saved = await stored(page, SAVE_KEY);
  expect(saved).not.toBeNull();
  // Leaving the room flushes a save (pagehide), so the stamp moves; the run
  // itself is what must not change.
  const savedBody = body(saved);

  // The default page asks for 150%: that is a mismatch, not a corrupt file.
  await page.goto('/');
  await recoveryVisible(page);
  expect(body(await stored(page, SAVE_KEY))).toEqual(savedBody);
  await expect(page.locator('[data-save-recovery] li').first()).toContainText('125%');

  // Resume corrects the URL only - no write - and the room comes back at 125%.
  await page.locator('[data-recovery-action="Resume at 125%"]').click();
  await page.waitForURL(/tapeSize=125/);
  await shellReady(page);
  expect(body(await stored(page, SAVE_KEY))).toEqual(savedBody);
  const sensitivity = await page.locator('input[aria-label="Mouse sensitivity"]').inputValue();
  expect(sensitivity).toBe('140');
});

test('P01a: the size form writes the new size first, and keeps the run when it cannot', async ({ page }) => {
  await page.goto('/?tapeSize=125');
  await shellReady(page);
  await page.locator('input[aria-label="Mouse sensitivity"]').fill('140');
  await page.waitForFunction(
    (key) => {
      const raw = window.localStorage.getItem(key as string);
      return !!raw && JSON.parse(raw).tapeSizePercent === 125;
    },
    SAVE_KEY,
  );

  // A blocked write must not navigate, must not lose the run, and must say so.
  await page.evaluate((key) => {
    const w = window as unknown as { __blockWrites?: boolean };
    w.__blockWrites = true;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function patched(k: string, v: string) {
      if (w.__blockWrites && k === key) throw new DOMException('full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, SAVE_KEY);
  const before = await stored(page, SAVE_KEY);
  await page.locator('input[aria-label="Tape size"]').fill('100');
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('[data-size-status]')).toContainText('not restarted');
  expect(new URL(page.url()).searchParams.get('tapeSize')).toBe('125');
  expect(await stored(page, SAVE_KEY)).toBe(before);

  // With the write allowed, the same form restarts the room at the new size,
  // and the settings he set survive it.
  await page.evaluate(() => {
    (window as unknown as { __blockWrites?: boolean }).__blockWrites = false;
  });
  await page.locator('input[aria-label="Tape size"]').fill('100');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/tapeSize=100/);
  await shellReady(page);
  const written = await stored(page, SAVE_KEY);
  expect(written).not.toBeNull();
  const parsed = JSON.parse(written as string);
  expect(parsed.tapeSizePercent).toBe(100);
  expect(parsed.run.tapes).toHaveLength(0);
  expect(parsed.settings.sensitivity).toBeCloseTo(1.4);
  expect(parsed.record.paidRows).toEqual([]);
});
