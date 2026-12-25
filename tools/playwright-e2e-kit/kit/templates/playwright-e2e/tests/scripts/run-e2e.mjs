#!/usr/bin/env node
/**
 * 统一运行入口：给每次正式运行生成带「年月日时分秒 + 测试简介」的独立结果目录。
 *
 * 用法（在 tests 目录或仓库根均可）：
 *   node scripts/run-e2e.mjs --label "登录注册" --grep "@flow:auth"
 *   node scripts/run-e2e.mjs --label "登录注册-买家端" --grep "@flow:auth" --project buyer
 *   node scripts/run-e2e.mjs --label "登录注册" --grep "@flow:auth" --list
 *
 * 正式运行产物：
 *   tests/runs/<YYYYMMDD-HHMMSS>-<测试简介>/
 *     playwright-report/index.html
 *     playwright-results.json
 *     test-results/
 *
 * 控制台输出保持实时可见（stdio: inherit）。--list 只列用例，不生成结果目录。
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const testsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(testsRoot, "..");
const runsRoot = path.join(testsRoot, "runs");
const playwrightCli = path.join(testsRoot, "node_modules", "playwright", "cli.js");

function usage() {
  console.log(
    [
      "用法：node scripts/run-e2e.mjs --label <测试简介> [--grep <正则>] [--project <端>]... [--list] [spec.ts...]",
      "",
      "  --label    本次运行的测试简介（如：登录注册、登录注册-买家端）",
      "  --grep     传给 Playwright 的 --grep 过滤条件（如：@flow:auth）",
      "  --project  传给 Playwright 的 --project（可重复）",
      "  --list     只列出会跑的用例，不生成运行结果目录",
      "  spec.ts    也可直接指定用例文件"
    ].join("\n")
  );
}

const rawArgs = process.argv.slice(2);
let label = "";
let grep = "";
let listOnly = false;
const projects = [];
const specs = [];

for (let i = 0; i < rawArgs.length; i += 1) {
  const arg = rawArgs[i];
  if (arg === "--label") {
    label = rawArgs[(i += 1)] ?? "";
  } else if (arg.startsWith("--label=")) {
    label = arg.slice("--label=".length);
  } else if (arg === "--grep") {
    grep = rawArgs[(i += 1)] ?? "";
  } else if (arg.startsWith("--grep=")) {
    grep = arg.slice("--grep=".length);
  } else if (arg === "--project") {
    projects.push(rawArgs[(i += 1)] ?? "");
  } else if (arg.startsWith("--project=")) {
    projects.push(arg.slice("--project=".length));
  } else if (arg === "--list") {
    listOnly = true;
  } else if (arg === "--help" || arg === "-h") {
    usage();
    process.exit(0);
  } else if (arg.startsWith("--")) {
    console.error(`未知参数：${arg}`);
    usage();
    process.exit(2);
  } else {
    specs.push(arg);
  }
}

if (!grep && specs.length === 0) {
  console.error("缺少 --grep 或用例文件路径");
  usage();
  process.exit(2);
}
if (!fs.existsSync(playwrightCli)) {
  console.error(`找不到本地 Playwright：${playwrightCli}（先在 tests 目录执行 npm i）`);
  process.exit(2);
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function formatRunId(date) {
  return [
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`,
    `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  ].join("-");
}

function sanitizeLabel(input) {
  const cleaned = String(input ?? "")
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return cleaned || "run";
}

function displayPath(target) {
  return path.relative(repoRoot, target) || target;
}

const safeLabel = sanitizeLabel(label || grep || specs[0]);

// 组装 Playwright 参数（不覆盖 reporter，保留 list + html + json）
const pwArgs = ["test"];
if (grep) pwArgs.push("--grep", grep);
for (const project of projects.filter(Boolean)) pwArgs.push(`--project=${project}`);
if (listOnly) pwArgs.push("--list");
pwArgs.push(...specs);

const childEnv = { ...process.env };

if (!listOnly) {
  const stamp = formatRunId(new Date());
  let runId = stamp;
  let runDir = path.join(runsRoot, `${runId}-${safeLabel}`);
  let seq = 2;
  while (fs.existsSync(runDir)) {
    runId = `${stamp}-${seq}`;
    runDir = path.join(runsRoot, `${runId}-${safeLabel}`);
    seq += 1;
  }
  const reportDir = path.join(runDir, "playwright-report");
  const resultsFile = path.join(runDir, "playwright-results.json");
  const artifactsDir = path.join(runDir, "test-results");

  fs.mkdirSync(runDir, { recursive: true });
  pwArgs.push("--output", artifactsDir);

  // 通过环境变量覆盖 playwright.config.ts 的默认输出位置（list 仍正常打印到控制台）
  childEnv.PLAYWRIGHT_HTML_OUTPUT_DIR = reportDir;
  childEnv.PLAYWRIGHT_HTML_OPEN = "never";
  childEnv.PLAYWRIGHT_HTML_TITLE = `${label || safeLabel} · ${runId}`;
  childEnv.PLAYWRIGHT_JSON_OUTPUT_FILE = resultsFile;
  childEnv.E2E_RUN_ID = runId;
  childEnv.E2E_RUN_LABEL = label || safeLabel;

  const result = spawnSync(process.execPath, [playwrightCli, ...pwArgs], {
    cwd: testsRoot,
    env: childEnv,
    stdio: "inherit"
  });

  console.log("");
  console.log(`执行状态：${result.status === 0 ? "通过" : "失败"}`);
  console.log(`运行编号：${runId}`);
  console.log(`测试简介：${label || safeLabel}`);
  console.log(`HTML 报告：${displayPath(path.join(reportDir, "index.html"))}`);
  console.log(`JSON 结果：${displayPath(resultsFile)}`);
  console.log(`失败证据：${displayPath(artifactsDir)}`);
  console.log(`打开报告：cd tests && npx playwright show-report ${path.relative(testsRoot, reportDir)}`);

  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  process.exit(result.status ?? 1);
}

// --list：直接执行，不生成运行目录
const listResult = spawnSync(process.execPath, [playwrightCli, ...pwArgs], {
  cwd: testsRoot,
  env: childEnv,
  stdio: "inherit"
});
if (listResult.error) {
  console.error(listResult.error);
  process.exit(1);
}
process.exit(listResult.status ?? 1);
