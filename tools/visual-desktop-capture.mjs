#!/usr/bin/env node
/**
 * Capture Desktop UI screenshots for visual QA.
 * Prereq: npm run dev:os (API :3001, UI :5173)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = process.env.JUV_API ?? "http://127.0.0.1:3001";
const UI = process.env.JUV_UI ?? "http://127.0.0.1:5173";
const VIEWPORT = { width: 980, height: 680 };

const SHOTS = [
  { name: "desktop-work", path: "/?route=desktop" },
  { name: "settings-privacy", path: "/?route=desktop#desktop?settings=privacy" },
  { name: "settings-account", path: "/?route=desktop#desktop?settings=account" },
  { name: "settings-plan", path: "/?route=desktop#desktop?settings=plan" },
  { name: "settings-files", path: "/?route=desktop#desktop?settings=files" },
  { name: "settings-filters", path: "/?route=desktop#desktop?settings=filters" },
  { name: "settings-developer", path: "/?route=desktop#desktop?settings=developer" },
];

async function loginToken() {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "john@juvantage.com", password: "demo1234" }),
  });
  if (!res.ok) throw new Error(`Login failed HTTP ${res.status}`);
  const data = await res.json();
  if (!data.token) throw new Error("No token in login response");
  return data.token;
}

async function healthOk() {
  try {
    const res = await fetch(`${API}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function run() {
  if (!(await healthOk())) {
    console.error("Brain not up. Run: npm run dev:os");
    process.exit(1);
  }

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    console.error("Install Playwright:\n  npm install -D playwright\n  npx playwright install chromium");
    process.exit(1);
  }

  const token = await loginToken();
  const day = new Date().toISOString().slice(0, 10);
  const outDir = path.join(root, "tests/screenshots", day);
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
  const page = await context.newPage();

  await page.goto(`${UI}/?route=desktop`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.evaluate((t) => {
    try {
      localStorage.setItem("juvantage_os_token", t);
    } catch {
      /* ignore */
    }
  }, token);

  for (const shot of SHOTS) {
    await page.goto(`${UI}${shot.path}`, { waitUntil: "networkidle", timeout: 60_000 });
    await page.waitForTimeout(shot.name.includes("settings") ? 800 : 1200);
    const file = path.join(outDir, `${shot.name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    console.log("wrote", path.relative(root, file));
  }

  await browser.close();
  console.log("Done →", path.relative(root, outDir));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});