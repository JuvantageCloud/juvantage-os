#!/usr/bin/env node
/**
 * Kill stale Vite + API listeners on 5173/3001, then start dev:os once.
 * Use a dedicated terminal — if dev:os is already running here, Ctrl+C first.
 */
import { execSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pidsOnPort(port) {
  try {
    const out = execSync(`lsof -nP -iTCP:${port} -sTCP:LISTEN -t`, { encoding: "utf8" }).trim();
    return out ? out.split("\n").map((s) => s.trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function killPort(port) {
  for (const pid of pidsOnPort(port)) {
    try {
      execSync(`kill ${pid}`, { stdio: "ignore" });
    } catch {
      try {
        execSync(`kill -9 ${pid}`, { stdio: "ignore" });
      } catch {
        /* ignore */
      }
    }
  }
}

async function waitPortsFree(ports, attempts = 12) {
  for (let i = 0; i < attempts; i++) {
    const busy = ports.filter((p) => pidsOnPort(p).length > 0);
    if (busy.length === 0) return true;
    for (const p of busy) killPort(p);
    await sleep(250);
  }
  return ports.every((p) => pidsOnPort(p).length === 0);
}

async function main() {
  console.log("Stopping anything on 5173 (UI) and 3001 (Brain)…");
  killPort(5173);
  killPort(3001);
  const free = await waitPortsFree([5173, 3001]);
  if (!free) {
    console.error(
      "Ports still busy. Quit other dev:os terminals (or Cursor tasks), then retry.\n" +
        "  lsof -nP -iTCP:5173 -sTCP:LISTEN\n" +
        "  lsof -nP -iTCP:3001 -sTCP:LISTEN",
    );
    process.exit(1);
  }
  await sleep(400);

  console.log("Generating Prisma client (Brain)…");
  try {
    execSync("npm run db:generate", { cwd: root, stdio: "inherit" });
  } catch {
    console.warn("db:generate failed — if Brain crashes on start, run: npm run db:generate");
  }

  console.log("Starting dev:os (leave this terminal open)…\n");
  const child = spawn(process.execPath, [path.join(root, "tools/dev-os.mjs")], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });
  child.on("exit", (code) => process.exit(code ?? 1));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});