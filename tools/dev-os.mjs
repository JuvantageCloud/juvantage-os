#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const guard = path.join(root, "tools/dev-os-guard.mjs");

const pre = spawnSync(process.execPath, [guard], { cwd: root, stdio: "inherit" });
if (pre.status === 2) {
  process.exit(0);
}
if (pre.status !== 0) {
  process.exit(pre.status ?? 1);
}

const build = spawnSync("npm", ["run", "build", "-w", "@juvantage/shared"], {
  cwd: root,
  stdio: "inherit",
});
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

const child = spawn(
  "npx",
  [
    "concurrently",
    "-k",
    "-n",
    "api,ui",
    "-c",
    "blue,teal",
    "npm run dev:api",
    "npm run dev:ui -w @juvantage/desktop",
  ],
  { cwd: root, stdio: "inherit", env: process.env },
);
child.on("exit", (code) => process.exit(code ?? 1));