#!/usr/bin/env node
/**
 * 全局 e2e 接入初始化器（用户级）
 * 在当前项目根目录：
 *   1. 从全局模板复制 tests/ 基础文件（不覆盖已有文件，除非 --force）
 *   2. 创建测试/计划目录
 *   3. 在项目 opencode.json 补齐 mcp.servers.playwright-test（仅处理无注释的标准 JSON；JSONC 有注释时拒绝改写并打印片段）
 *
 * 用法：node ~/.config/opencode/scripts/e2e-init.mjs [--force]
 */
import fs from "node:fs";
import path from "node:path";
import { exists, findProjectConfig, globalConfigDir, readText } from "./e2e-common.mjs";

const args = process.argv.slice(2);
const force = args.includes("--force");
const root = process.cwd();
const templateDir = path.join(globalConfigDir(), "templates/playwright-e2e/tests");

if (!exists(templateDir)) {
  console.error(`❌ 找不到全局模板目录：${templateDir}`);
  process.exit(1);
}

const copied = [];
const skipped = [];

function copyTemplateFiles(srcDir, destDir, rel = "") {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    const relPath = path.join(rel, entry.name);
    if (entry.isDirectory()) {
      copyTemplateFiles(src, dest, relPath);
    } else if (!exists(dest) || force) {
      fs.copyFileSync(src, dest);
      copied.push(path.join("tests", relPath));
    } else {
      skipped.push(path.join("tests", relPath));
    }
  }
}

copyTemplateFiles(templateDir, path.join(root, "tests"));

// 创建目录与占位说明
const dirs = [
  "tests/e2e/api",
  "tests/e2e/features/buyer",
  "tests/e2e/features/seller",
  "tests/e2e/features/admin",
  "tests/e2e/features/pc",
  "tests/.auth",
  "tests/specs",
];
for (const d of dirs) fs.mkdirSync(path.join(root, d), { recursive: true });
const specsReadme = path.join(root, "tests/specs/README.md");
if (!exists(specsReadme)) {
  fs.writeFileSync(
    specsReadme,
    "# 测试计划\n\n本目录存放由测试计划制定子智能体产出的 Markdown 测试计划；人审预期后再生成测试代码。\n",
    "utf8"
  );
  copied.push("tests/specs/README.md");
}

// 合并项目配置
const nodePath = exists("/opt/homebrew/bin/node") ? "/opt/homebrew/bin/node" : process.execPath;
const command = [
  nodePath,
  "tests/node_modules/playwright/cli.js",
  "run-test-mcp-server",
  "-c",
  "tests/playwright.config.ts",
  "--headless",
];
const serverSnippet = {
  type: "local",
  command,
  disabled: false,
};

let configMessage = "";
let configExit = 0;
const found = findProjectConfig(root);
let cfgFile = found?.file ?? path.join(root, "opencode.json");
const raw = found ? readText(found.file) : null;

if (!found) {
  const data = {
    $schema: "https://opencode.ai/config.json",
    mcp: { servers: { "playwright-test": serverSnippet } },
  };
  fs.writeFileSync(cfgFile, JSON.stringify(data, null, 2) + "\n", "utf8");
  configMessage = `已创建 ${path.basename(cfgFile)} 并写入 mcp.servers.playwright-test`;
} else {
  let data;
  let strictJson = true;
  try {
    data = JSON.parse(raw);
  } catch {
    strictJson = false;
  }
  if (!strictJson) {
    configMessage = [
      `⚠️ ${found.rel} 不是无注释的严格 JSON（可能含注释/尾逗号），为避免破坏内容不自动改写。请手动加入以下配置（保留原有字段）：`,
      "",
      '"mcp": {',
      '  "servers": {',
      '    "playwright-test": {',
      '      "type": "local",',
      '      "command": [',
      ...command.map((c, i) => `        ${JSON.stringify(c)}${i < command.length - 1 ? "," : ""}`),
      "      ],",
      '      "disabled": false',
      "    }",
      "  }",
      "}",
    ].join("\n");
    configExit = 2;
  } else {
    data.mcp = data.mcp && typeof data.mcp === "object" ? data.mcp : {};
    data.mcp.servers = data.mcp.servers && typeof data.mcp.servers === "object" ? data.mcp.servers : {};
    if (data.mcp.servers["playwright-test"]) {
      configMessage = `${found.rel} 已存在 mcp.servers.playwright-test，保持不变`;
    } else {
      data.mcp.servers["playwright-test"] = serverSnippet;
      fs.writeFileSync(found.file, JSON.stringify(data, null, 2) + "\n", "utf8");
      configMessage = `已在 ${found.rel} 写入 mcp.servers.playwright-test`;
    }
  }
}

console.log(`项目 e2e 接入初始化（项目：${root}）`);
console.log("");
console.log(`模板文件：新建/覆盖 ${copied.length} 个${copied.length ? `（${copied.join(", ")}）` : ""}`);
if (skipped.length) console.log(`已存在跳过：${skipped.join(", ")}（需要覆盖可加 --force）`);
console.log(`项目配置：${configMessage}`);
console.log("");
console.log("下一步：");
console.log("1. cd tests && npm install");
console.log("2. cd tests && npx playwright install chromium");
console.log("3. 按项目实际修改 tests/env/local.json（地址/账号）与 tests/seed.spec.ts、tests/seed-admin.spec.ts（登录页、定位器、成功信号）");
console.log("4. cd tests && npx playwright test --project=buyer seed.spec.ts   # 生成登录态（管理后台：--project=admin seed-admin.spec.ts）");
console.log(`5. node "${path.join(globalConfigDir(), "scripts/e2e-doctor.mjs")}" --full`);
process.exit(configExit);
