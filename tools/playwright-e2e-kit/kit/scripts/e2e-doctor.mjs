#!/usr/bin/env node
/**
 * 全局 e2e 接入体检器（用户级，适用任何遵循 tests/ 契约的项目）
 *
 * 用法：
 *   node ~/.config/opencode/scripts/e2e-doctor.mjs --gate   # 默认：毫秒级本地闸门，只输出一行状态
 *   node ~/.config/opencode/scripts/e2e-doctor.mjs --full   # 深度体检：依赖/浏览器/登录态/MCP 连接/服务端口
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  checkGate,
  exists,
  parseJsonc,
  readProjectConfig,
  readText,
  resolveFrom,
  inspectMcpServer,
  dedupeIssues,
} from "./e2e-common.mjs";

const args = process.argv.slice(2);
const full = args.includes("--full");
const root = process.cwd();

function runGate() {
  const issues = checkGate(root);
  if (issues.length === 0) {
    console.log("E2E_GATE=OK");
    return 0;
  }
  console.log("E2E_GATE=FAIL");
  console.log("MISSING:");
  for (const issue of issues) {
    console.log(`- ${issue.id}: ${issue.message}（修复：${issue.fix}）`);
  }
  console.log("NEXT: 运行 /e2e-init 补齐项目接入，或按上面提示修复后重试");
  return 1;
}

function line(ok, title, detail, fix) {
  console.log(`${ok ? "✅" : "❌"} ${title}${detail ? `：${detail}` : ""}`);
  if (!ok && fix) console.log(`   → 修复：${fix}`);
}

function checkNodeAndVersions() {
  const cfg = readProjectConfig(root);
  const cfgOk = !!cfg.file && !cfg.error;
  const mcp = inspectMcpServer(root, cfg.data || {});
  const command = mcp.command || [];

  const execPath = command[0];
  if (execPath && path.isAbsolute(execPath)) {
    line(exists(execPath), "MCP 使用的 Node 程序", execPath, "改用当前机器存在的 node 绝对路径（which node）");
  }

  let declared = null;
  let installed = null;
  const pkgText = readText(path.join(root, "tests/package.json"));
  if (pkgText) {
    try {
      const pkg = JSON.parse(pkgText);
      declared = pkg.devDependencies?.["@playwright/test"] || pkg.dependencies?.["@playwright/test"] || null;
    } catch {
      /* ignore */
    }
  }
  const installedPkg = readText(path.join(root, "tests/node_modules/@playwright/test/package.json"));
  if (installedPkg) {
    try {
      installed = JSON.parse(installedPkg).version || null;
    } catch {
      /* ignore */
    }
  }
  if (declared || installed) {
    const same = !!declared && !!installed && declared.replace(/^[~^]/, "") === installed;
    line(
      same,
      "Playwright 版本",
      `package.json=${declared ?? "未声明"} / node_modules=${installed ?? "未安装"}`,
      "cd tests && npm install（让 node_modules 版本与 package.json 一致）"
    );
  }
}

function checkBrowserCache() {
  // Playwright 默认浏览器缓存目录按平台不同（macOS / Linux / Windows）
  const home = os.homedir();
  const cacheDir =
    process.platform === "darwin"
      ? path.join(home, "Library", "Caches", "ms-playwright")
      : process.platform === "win32"
        ? path.join(home, "AppData", "Local", "ms-playwright")
        : path.join(process.env.XDG_CACHE_HOME || path.join(home, ".cache"), "ms-playwright");
  let dirs = [];
  try {
    dirs = fs.readdirSync(cacheDir).filter((d) => /^chromium/i.test(d));
  } catch {
    /* ignore */
  }
  line(
    dirs.length > 0,
    "Chromium 浏览器缓存",
    dirs.length ? dirs.join(", ") : `${cacheDir} 下没有 chromium*`,
    "cd tests && npx playwright install chromium"
  );
}

function checkAuthState() {
  const authDir = path.join(root, "tests/.auth");
  let files = [];
  try {
    files = fs.readdirSync(authDir).filter((f) => f.endsWith(".json"));
  } catch {
    /* ignore */
  }
  line(
    files.length > 0,
    "登录态文件",
    files.length ? files.map((f) => `.auth/${f}`).join(", ") : "tests/.auth/ 下没有登录态 json",
    "按项目 README 运行种子用例刷新登录态（如 cd tests && npx playwright test --project=buyer seed.spec.ts）"
  );
}

function checkMcpConnected() {
  try {
    const out = execFileSync("opencode", ["mcp", "list"], {
      encoding: "utf8",
      timeout: 15000,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const row = out
      .split(/\r?\n/)
      .find((l) => l.includes("playwright-test"));
    const ok = !!row && /connected/i.test(row) && !/not connected|disconnected/i.test(row);
    line(ok, "MCP 连接状态", row ? row.replace(/^[✓✔✗✘\s]+/, "").trim() : "输出中未找到 playwright-test", "检查项目 opencode.json 的 mcp.servers.playwright-test 命令，或执行 /reload");
  } catch (e) {
    line(false, "MCP 连接状态", `执行 opencode mcp list 失败：${e.message}`, "确认 opencode CLI 可用后重试");
  }
}

async function checkServices() {
  // 优先读多环境项目的本地环境清单（tests/env/local.json 的 services），
  // 不再要求 playwright.config.ts 里保留 localhost 字面量；
  // 未使用多环境清单的项目退回正则扫描 config。
  let urls = [];
  const localEnvText = readText(path.join(root, "tests/env/local.json"));
  if (localEnvText) {
    try {
      const services = JSON.parse(localEnvText).services || {};
      urls = Object.values(services).filter(
        (value) => typeof value === "string" && /^https?:\/\//.test(value)
      );
    } catch {
      /* 清单不是合法 JSON 时走下方兜底 */
    }
  }
  if (urls.length === 0) {
    const cfgText = readText(path.join(root, "tests/playwright.config.ts")) || "";
    const ports = [...new Set([...cfgText.matchAll(/(?:127\.0\.0\.1|localhost):(\d{2,5})/g)].map((m) => Number(m[1])))];
    urls = ports.map((port) => `http://127.0.0.1:${port}/`);
  }
  urls = [...new Set(urls)];
  if (urls.length === 0) {
    console.log("ℹ️ 被测服务地址：未从 tests/env/local.json 或 tests/playwright.config.ts 解析到地址，跳过");
    return;
  }
  for (const url of urls) {
    let ok = false;
    let detail = "";
    let label = url;
    try {
      const parsed = new URL(url);
      label = `${parsed.hostname}:${parsed.port || (parsed.protocol === "https:" ? 443 : 80)}`;
    } catch {
      /* ignore */
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      ok = true;
      detail = `${label} 可达（HTTP ${res.status}）`;
    } catch (e) {
      detail = `${label} 不可达（${e.cause?.code || e.name || e.message}）`;
    }
    line(ok, "被测服务", detail, "启动该端服务（项目 scripts/dev-*.sh 或等价命令）");
  }
}

async function runFull() {
  console.log(`项目 e2e 接入体检（项目：${root}）`);
  console.log("");

  // 1. 闸门项逐条展开
  const gateIssues = checkGate(root);
  const gateIds = new Set(gateIssues.map((i) => i.id));
  const checks = [
    ["tests/package.json", "tests/package.json"],
    ["tests/node_modules/playwright/cli.js", "tests/node_modules/playwright/cli.js"],
    ["tests/playwright.config.ts", "tests/playwright.config.ts"],
    ["tests/AGENTS.md", "tests/AGENTS.md"],
  ];
  for (const [id] of checks) {
    const issue = gateIssues.find((i) => i.id === id);
    line(!issue, id, issue ? issue.message : "存在", issue?.fix);
  }
  const cfg = readProjectConfig(root);
  if (!cfg.file) {
    line(false, "opencode.json", "未找到项目配置文件", "运行 /e2e-init");
  } else if (cfg.error) {
    line(false, cfg.rel, cfg.error, `修正 ${cfg.rel} 的 JSON 语法`);
  } else {
    const mcp = inspectMcpServer(root, cfg.data);
    const mcpIssues = mcp.issues;
    line(
      mcpIssues.length === 0,
      `${cfg.rel} 的 playwright-test MCP 声明`,
      mcpIssues.length ? mcpIssues.map((i) => i.message).join("；") : "已配置且路径存在",
      mcpIssues[0]?.fix
    );
    for (const issue of mcpIssues.slice(1)) line(false, issue.id, issue.message, issue.fix);
  }
  // 去重提示其余未列出的 gate 问题
  for (const issue of gateIssues) {
    if (checks.some(([id]) => id === issue.id)) continue;
    if (cfg.file && issue.id.startsWith("mcp.servers")) continue;
    line(false, issue.id, issue.message, issue.fix);
  }

  // 2. 扩展检查
  checkNodeAndVersions();
  checkBrowserCache();
  checkAuthState();
  checkMcpConnected();
  await checkServices();

  console.log("");
  const failed = gateIssues.length > 0;
  console.log(failed ? "结论：存在阻断项，先修复 ❌ 后再运行 /e2e-plan 等命令。" : "结论：闸门检查通过（上面若有 ❌ 为深度检查项，影响实际执行，请按提示修复）。");
  return failed ? 1 : 0;
}

const code = full ? await runFull() : runGate();
process.exit(code);
