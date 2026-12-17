#!/usr/bin/env node
/**
 * Preflight before `npm run dev:os`: if Brain + UI already respond, exit 0 with a hint.
 */
import http from "node:http";
import { execSync } from "node:child_process";

function pidsOnPort(port) {
  try {
    const out = execSync(`lsof -nP -iTCP:${port} -sTCP:LISTEN -t`, { encoding: "utf8" }).trim();
    return out ? out.split("\n").map((s) => s.trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function get(url, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", () => resolve(0));
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(0);
    });
  });
}

const uiPids = pidsOnPort(5173);
const apiPids = pidsOnPort(3001);

if (uiPids.length === 0 && apiPids.length === 0) {
  process.exit(0);
}

const [uiCode, brainCode] = await Promise.all([
  get("http://127.0.0.1:5173/"),
  get("http://127.0.0.1:3001/health"),
]);

const uiUp = uiCode >= 200 && uiCode < 400;
const brainUp = brainCode >= 200 && brainCode < 400;

if (uiUp && brainUp) {
  console.log(
    "dev:os already running (UI :5173, Brain :3001). Reload the Mac app — do not start a second stack.\n" +
      "  npm run dev:os:status\n" +
      "  npm run dev:os:restart   # stop listeners and start fresh",
  );
  process.exit(2);
}

if (uiPids.length > 0 && !uiUp) {
  console.error(
    `Port 5173 is in use (pid ${uiPids.join(", ")}) but UI is not responding.\n` +
      "  npm run dev:os:restart",
  );
  process.exit(1);
}

if (apiPids.length > 0 && !brainUp) {
  console.error(
    `Port 3001 is in use (pid ${apiPids.join(", ")}) but Brain /health failed.\n` +
      "  npm run dev:os:restart",
  );
  process.exit(1);
}

if (uiPids.length > 0 && apiPids.length === 0) {
  console.error(
    `Only UI is up on :5173 (pid ${uiPids.join(", ")}); Brain :3001 is down.\n` +
      "  npm run dev:os:restart",
  );
  process.exit(1);
}

if (apiPids.length > 0 && uiPids.length === 0) {
  console.error(
    `Only Brain is up on :3001 (pid ${apiPids.join(", ")}); UI :5173 is down.\n` +
      "  npm run dev:os:restart",
  );
  process.exit(1);
}

process.exit(0);