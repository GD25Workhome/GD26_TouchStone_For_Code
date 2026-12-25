#!/usr/bin/env node
/**
 * 打开最近一次报告：在 tests/runs/ 的各次归档与默认 playwright-report/ 中取最新的 index.html。
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const testsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const playwrightCli = path.join(testsRoot, "node_modules", "playwright", "cli.js");
const runsRoot = path.join(testsRoot, "runs");

const candidates = [];

function addCandidate(reportDir, indexFile) {
  if (!fs.existsSync(indexFile)) return;
  candidates.push({ reportDir, mtimeMs: fs.statSync(indexFile).mtimeMs });
}

if (fs.existsSync(runsRoot)) {
  for (const entry of fs.readdirSync(runsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const reportDir = path.join(runsRoot, entry.name, "playwright-report");
    addCandidate(reportDir, path.join(reportDir, "index.html"));
  }
}
addCandidate(path.join(testsRoot, "playwright-report"), path.join(testsRoot, "playwright-report", "index.html"));

if (candidates.length === 0) {
  console.error("还没有可打开的报告，请先执行 /e2e-run <业务名> 或 npm run test:e2e:buyer 等命令。");
  process.exit(1);
}

candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
const latest = candidates[0];
console.log(`打开报告：${path.relative(testsRoot, latest.reportDir)}/index.html`);
const result = spawnSync(process.execPath, [playwrightCli, "show-report", latest.reportDir], {
  cwd: testsRoot,
  stdio: "inherit"
});
process.exit(result.status ?? 1);
