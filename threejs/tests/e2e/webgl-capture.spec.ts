import { test, expect } from '@playwright/test';
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';

/**
 * T0.2 gate: prove headless Chrome in this environment really rasterises
 * WebGL and that a Playwright screenshot is a non-blank image.
 */
test('headless Chrome renders WebGL and screenshots are non-blank', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?camera=preset');
  await page.waitForFunction(() => (window as unknown as { __booted?: boolean }).__booted === true);

  const gl = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return { has: false, width: 0, height: 0, renderer: 'no canvas' };
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!context) return { has: false, width: canvas.width, height: canvas.height, renderer: 'no context' };
    const info = context.getExtension('WEBGL_debug_renderer_info');
    return {
      has: true,
      width: canvas.width,
      height: canvas.height,
      renderer: info ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown',
    };
  });

  const dir = path.resolve('tests/visual/shots/boot');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'webgl-boot.png');
  await page.screenshot({ path: file });

  const png = PNG.sync.read(fs.readFileSync(file));
  const colors = new Set<number>();
  let sum = 0;
  let sumSquares = 0;
  let count = 0;
  for (let i = 0; i < png.data.length; i += 4) {
    const r = png.data[i];
    const g = png.data[i + 1];
    const b = png.data[i + 2];
    colors.add((r << 16) | (g << 8) | b);
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    sum += luminance;
    sumSquares += luminance * luminance;
    count += 1;
  }
  const mean = sum / count;
  const sd = Math.sqrt(sumSquares / count - mean * mean);
  const stats = { gl, file, pixels: count, distinctColors: colors.size, luminanceSd: Number(sd.toFixed(2)), errors };
  fs.writeFileSync(path.join(dir, 'webgl-boot.json'), JSON.stringify(stats, null, 2));
  console.log(JSON.stringify(stats, null, 2));

  expect(gl.has, 'WebGL context exists in headless Chrome').toBe(true);
  // Flat cel shading is the point of this look, so the colour count is small
  // by design; a blank page is 1 colour with sd 0, a working frame is not.
  expect(colors.size, 'screenshot is not a flat fill').toBeGreaterThan(30);
  expect(sd, 'screenshot has real tonal range').toBeGreaterThan(12);
  expect(errors, 'no console errors').toEqual([]);
});
