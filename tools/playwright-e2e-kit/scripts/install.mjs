#!/usr/bin/env node
/**
 * playwright-e2e-kit 安装器：把 kit/ 资产同步到全局 OpenCode 配置目录。
 *
 * 真源方向（用户拍板 2026-12-25）：本模块 kit/ 是唯一真源，
 * ~/.config/opencode 是「安装实例」。改命令/提示词/脚本/模板一律改 kit/，
 * 再跑本脚本安装；直接改全局副本会被 check-drift.mjs 报为漂移。
 *
 * 用法：
 *   node scripts/install.mjs                 # 安装到 ~/.config/opencode
 *   node scripts/install.mjs --target <dir>  # 安装到指定目录（净室验收用）
 *
 * 行为：
 * - commands/prompts/scripts/templates 逐文件比对哈希：相同跳过，不同先备份再覆盖；
 *   备份落 <target>/.e2e-kit-backups/<时间戳>/，不删除任何已有文件。
 * - 三个子智能体定义合并进全局配置的 agent 块：
 *   - 全局配置是无注释严格 JSON：备份 → 合并（只动三个角色键，其余保留）→ 回读校验；
 *   - 全局配置含注释（JSONC）：不自动改写，打印手工合并指引，退出码 2；
 *   - 已安装且一致（忽略本地 model 覆盖）：跳过。
 * - 写安装清单 <target>/.e2e-kit-install.json（版本 + 文件哈希），供 check-drift 使用。
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { exists, findProjectConfig, parseJsonc, readText } from "../kit/scripts/e2e-common.mjs";

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const kitRoot = path.join(moduleRoot, "kit");
const kitMeta = JSON.parse(readText(path.join(kitRoot, "kit.json")));

const args = process.argv.slice(2);
const targetIdx = args.indexOf("--target");
const target = targetIdx >= 0 ? path.resolve(args[targetIdx + 1] || "") : path.join(process.env.OPENCODE_CONFIG_DIR || path.join(process.env.HOME || "", ".config/opencode"));
if (!target || target === path.resolve(".")) {
  console.error("❌ --target 需要目录参数");
  process.exit(2);
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function walkFiles(dir, rel = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relPath = path.join(rel, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(path.join(dir, entry.name), relPath));
    else out.push(relPath);
  }
  return out;
}

const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const backupRoot = path.join(target, ".e2e-kit-backups", stamp);
const copied = [];
const skipped = [];
const backedUp = [];
const manifestFiles = {};

function installFile(srcAbs, destRel) {
  const destAbs = path.join(target, destRel);
  const srcHash = sha256(srcAbs);
  manifestFiles[destRel] = srcHash;
  if (exists(destAbs) && sha256(destAbs) === srcHash) {
    skipped.push(destRel);
    return;
  }
  if (exists(destAbs)) {
    const backupAbs = path.join(backupRoot, destRel);
    fs.mkdirSync(path.dirname(backupAbs), { recursive: true });
    fs.copyFileSync(destAbs, backupAbs);
    backedUp.push(destRel);
  }
  fs.mkdirSync(path.dirname(destAbs), { recursive: true });
  fs.copyFileSync(srcAbs, destAbs);
  copied.push(destRel);
}

// 1. 四类文件资产
const groups = [
  ["commands", "commands"],
  ["prompts", "prompts"],
  ["scripts", "scripts"],
  ["templates", "templates"]
];
for (const [kitDir, destDir] of groups) {
  const srcDir = path.join(kitRoot, kitDir);
  for (const rel of walkFiles(srcDir)) {
    installFile(path.join(srcDir, rel), path.join(destDir, rel));
  }
}

// 2. 子智能体定义合并
const snippet = parseJsonc(readText(path.join(kitRoot, "agents.jsonc")));
const AGENT_NAMES = Object.keys(snippet.agent);

/** 忽略 model 键比较（本地固定模型属于合法覆盖，不算漂移）；递归按键排序序列化 */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}
function agentEqual(a, b) {
  const strip = (obj) => {
    const { model, ...rest } = obj || {};
    return canonical(rest);
  };
  return strip(a) === strip(b);
}

let agentsStatus = "";
let agentsExit = 0;
const found = findProjectConfig(target);
const cfgFile = found?.file ?? path.join(target, "opencode.json");
const raw = found ? readText(found.file) : null;

if (!found) {
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(cfgFile, JSON.stringify({ $schema: "https://opencode.ai/config.json", ...snippet }, null, 2) + "\n", "utf8");
  agentsStatus = `已创建 ${path.basename(cfgFile)} 并写入三个测试子智能体`;
} else {
  let data;
  let strictJson = true;
  try {
    data = JSON.parse(raw);
  } catch {
    strictJson = false;
    try {
      data = parseJsonc(raw);
    } catch (e) {
      console.error(`❌ 全局配置解析失败：${e.message}`);
      process.exit(1);
    }
  }
  const existing = data.agent || {};
  const missing = AGENT_NAMES.filter((name) => !existing[name]);
  const drifted = AGENT_NAMES.filter((name) => existing[name] && !agentEqual(existing[name], snippet.agent[name]));
  const modelOverrides = AGENT_NAMES.filter((name) => existing[name]?.model && !snippet.agent[name].model);

  if (missing.length === 0 && drifted.length === 0) {
    agentsStatus = `三个测试子智能体已安装且与 kit 一致${modelOverrides.length ? `（保留本地 model 覆盖：${modelOverrides.join(", ")}）` : ""}`;
  } else if (strictJson) {
    const backupAbs = path.join(backupRoot, path.relative(target, cfgFile));
    fs.mkdirSync(path.dirname(backupAbs), { recursive: true });
    fs.copyFileSync(cfgFile, backupAbs);
    backedUp.push(path.relative(target, cfgFile));
    data.agent = { ...existing };
    for (const name of AGENT_NAMES) {
      // 保留本地 model 覆盖
      const localModel = existing[name]?.model;
      data.agent[name] = localModel ? { ...snippet.agent[name], model: localModel } : snippet.agent[name];
    }
    fs.writeFileSync(cfgFile, JSON.stringify(data, null, 2) + "\n", "utf8");
    // 回读校验
    const reread = JSON.parse(readText(cfgFile));
    const ok = AGENT_NAMES.every((name) => agentEqual(reread.agent?.[name], snippet.agent[name]));
    if (!ok) {
      console.error("❌ 写入后回读校验失败，请检查配置；备份在 " + backupAbs);
      process.exit(1);
    }
    agentsStatus = `已合并三个测试子智能体到 ${path.basename(cfgFile)}（回读校验通过）`;
  } else {
    agentsStatus = [
      `⚠️ ${found.rel} 含注释/尾逗号，为避免破坏内容不自动改写。请手动把 kit/agents.jsonc 的 agent 块合并进该文件：`,
      `   片段文件：${path.join(kitRoot, "agents.jsonc")}`,
      `   缺失：${missing.join(", ") || "无"}；与 kit 不一致：${drifted.join(", ") || "无"}`,
      "   合并后执行 /reload 或新开会话生效，可用 opencode debug agents 核对。"
    ].join("\n");
    agentsExit = 2;
  }
}

// 3. 安装清单
const manifest = {
  name: kitMeta.name,
  version: kitMeta.version,
  installedAt: new Date().toISOString(),
  source: kitRoot,
  agents: agentsExit === 2 ? "manual-required" : "ok",
  files: manifestFiles
};
fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(path.join(target, ".e2e-kit-install.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

console.log(`playwright-e2e-kit 安装（版本 ${kitMeta.version} → ${target}）`);
console.log("");
console.log(`文件：新装/更新 ${copied.length} 个，已一致跳过 ${skipped.length} 个，备份 ${backedUp.length} 个`);
if (copied.length) console.log(`  更新：${copied.join(", ")}`);
if (backedUp.length) console.log(`  备份目录：${backupRoot}`);
console.log(`子智能体：${agentsStatus}`);
console.log("");
console.log("下一步：");
console.log("1. 在 OpenCode 里 /reload 或新开会话，使新命令/角色生效");
console.log("2. 到目标项目运行 /e2e-doctor 体检，缺接入时 /e2e-init");
console.log("3. 日常改 kit 后重跑本脚本；怀疑全局被直接改过时跑 node scripts/check-drift.mjs");
process.exit(agentsExit);