#!/usr/bin/env node
/**
 * 切换 e2e 测试环境（写 tests/env/active.json）
 *
 * 用法：
 *   node scripts/use-env.mjs            # 查看当前环境
 *   node scripts/use-env.mjs local      # 切到本地开发环境
 *   node scripts/use-env.mjs <环境名>   # 切到任意已建清单的环境（env/<环境名>.json）
 *
 * 为什么切换要落文件而不是 export 环境变量：
 *   子智能体用的 playwright-test 服务由 OpenCode 拉起，环境变量在进程启动时固定，
 *   shell 里 export 不会影响它。写文件后命令行与 MCP 读同一份，/reload 后两边一致。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envDir = path.join(testsDir, "env");
const activeFile = path.join(envDir, "active.json");

function readJson(file) {
    try {
        return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
        return null;
    }
}

function available() {
    return fs
        .readdirSync(envDir)
        .filter((f) => f.endsWith(".json") && f !== "active.json")
        .map((f) => f.replace(/\.json$/, ""));
}

function show(name) {
    const def = readJson(path.join(envDir, `${name}.json`));
    if (!def) {
        console.error(`环境清单缺失或非法：tests/env/${name}.json`);
        process.exit(2);
    }
    console.log(`当前环境：${def.name}（${def.label}）`);
    for (const [key, url] of Object.entries(def.services)) {
        console.log(`  ${key.padEnd(9)} ${url}`);
    }
    console.log(`  超时倍率   ${def.timeoutScale}`);
    console.log(`  登录态文件 tests/.auth/<角色>.${def.name}.json`);
    if (def.notes) console.log(`说明：${def.notes}`);
}

const target = process.argv[2];
const names = available();

if (!target) {
    const current = readJson(activeFile)?.env || "local";
    show(current);
    console.log(`\n可选环境：${names.join(", ")}`);
    console.log("切换：npm run env:local（其它环境按 package.json 的 env:* 脚本）");
    process.exit(0);
}

if (!names.includes(target)) {
    console.error(`未知环境「${target}」。可选：${names.join(", ")}`);
    process.exit(2);
}

fs.writeFileSync(activeFile, JSON.stringify({ env: target }, null, 4) + "\n");
console.log(`已切换到 ${target}。`);
show(target);
console.log("\n接下来必须做三件事：");
console.log("  1. 重跑种子刷新该环境的登录态：npx playwright test --project=buyer seed.spec.ts");
console.log("  2. 在 OpenCode 里执行 /reload，重启 playwright-test 服务，子智能体才会走新环境");
console.log("  3. 注意：全局体检的服务探活读取 env/local.json 的 services，切到其它环境后该项不代表当前环境状态");
