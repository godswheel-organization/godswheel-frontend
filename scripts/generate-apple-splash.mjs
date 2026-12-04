// Makes the iOS launch images (public/splash/apple-splash-*.png) by screenshotting the app's own launch splash at
// each iPhone size in src/shared/pwa/launch-splash/appleSplashScreens.json, so the two always look the same.
// See src/shared/pwa/launch-splash/appleSplash.ts.
//
// Needs the app running (npm run dev). Usage: npm run splash:apple [-- http://localhost:3000]

import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const baseUrl = process.argv[2] ?? `http://localhost:${process.env.PORT ?? "3000"}`;
const screens = JSON.parse(await readFile(path.join(root, "src/shared/pwa/launch-splash/appleSplashScreens.json"), "utf8"));
const outDir = path.join(root, "public/splash");
await mkdir(outDir, { recursive: true });

// The splash as it rests once its entrance has played: on screen whatever the head script decided, with no
// animation, no expanding ring, and nothing of the page around it (nor the dev server's Next.js badge).
const FREEZE_CSS = `
  nextjs-portal{display:none!important}
  .launch-splash{display:flex!important;position:fixed!important;inset:0!important;z-index:2147483647!important;opacity:1!important;visibility:visible!important;animation:none!important}
  .launch-splash *{animation:none!important}
  .launch-splash-ring{display:none!important}
`;

const browser = await chromium.launch();
try {
  for (const { width, height, ratio } of screens) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: ratio, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto(`${baseUrl}/offline`, { waitUntil: "load" });
    await page.addStyleTag({ content: FREEZE_CSS });
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(outDir, `apple-splash-${width * ratio}x${height * ratio}.png`);
    await page.screenshot({ path: file });
    console.log(`wrote ${path.relative(root, file)}`);
    await context.close();
  }
} finally {
  await browser.close();
}
