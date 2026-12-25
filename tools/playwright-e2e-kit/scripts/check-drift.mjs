#!/usr/bin/env node
/**
 * 漂移检查：比对全局「安装实例」与本模块 kit/ 真源。
 *
 * 真源方向：kit/ 是唯一真源，全局目录是安装实例。直接改全局副本会被本报为漂移；
 * 正确做法是改 kit/ 再跑 install.mjs。给角色固定模型（agent.model）属于合法本地覆盖，
 * 只提示不算漂移。
 *
 * 用法：
 *   node scripts/check-drift.mjs                 # 检查 ~/.config/opencode
 *   node scripts/check-drift.mjs --target <dir>  # 检查指定安装目录
 *
 * 退出码：0 一致；1 有漂移/缺失；2 未安装或配置无法解析。
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { exists, findProjectConfig, parseJsonc, readText } from "../kit/scripts/e2e-common.mjs";

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const kitRoot = path.join(moduleRoot, "kit");

const args = process.argv.slice(2);
const targetIdx = args.indexOf("--target");
const target =
  targetIdx >= 0
    ? path.resolve(args[targetIdx + 1] || "")
    : process.env.OPENCODE_CONFIG_DIR || path.join(process.env.HOME || "", ".config/opencode");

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

const manifestPath = path.join(target, ".e2e-kit-install.json");
if (!exists(manifestPath)) {
  console.error(`❌ ${target} 没有安装清单（.e2e-kit-install.json），请先运行 node scripts/install.mjs`);
  process.exit(2);
}
const manifest = JSON.parse(readText(manifestPath));
console.log(`漂移检查（真源 kit ${manifest.version} → ${target}）`);
console.log("");

const drifted = [];
const missing = [];
let same = 0;
for (const [destRel, srcHash] of Object.entries(manifest.files)) {
  const destAbs = path.join(target, destRel);
  if (!exists(destAbs)) {
    missing.push(destRel);
    continue;
  }
  if (sha256(destAbs) !== srcHash) drifted.push(destRel);
  else same += 1;
}

// kit 里新增但清单没有的文件（安装后 kit 又更新了）
const kitFiles = [];
for (const dir of ["commands", "prompts", "scripts", "templates"]) {
  for (const rel of walkFiles(path.join(kitRoot, dir))) kitFiles.push(path.join(dir, rel));
}
const stale = kitFiles.filter((rel) => !(rel in manifest.files));

// 子智能体语义比对（忽略 model 本地覆盖）
const snippet = parseJsonc(readText(path.join(kitRoot, "agents.jsonc")));
const agentIssues = [];
const modelOverrides = [];
const found = findProjectConfig(target);
if (!found) {
  agentIssues.push("全局配置文件不存在");
} else {
  let data;
  try {
    data = parseJsonc(readText(found.file));
  } catch (e) {
    agentIssues.push(`全局配置解析失败：${e.message}`);
  }
  if (data) {
    for (const [name, expected] of Object.entries(snippet.agent)) {
      const actual = data.agent?.[name];
      if (!actual) {
        agentIssues.push(`缺少子智能体 ${name}`);
        continue;
      }
      const { model: actualModel, ...actualRest } = actual;
      const { model: expectedModel, ...expectedRest } = expected;
      if (canonical(actualRest) !== canonical(expectedRest)) {
        agentIssues.push(`子智能体 ${name} 定义与 kit 不一致`);
      } else if (actualModel && !expectedModel) {
        modelOverrides.push(`${name} → ${actualModel}`);
      }
    }
  }
}

console.log(`文件：一致 ${same} 个，漂移 ${drifted.length} 个，缺失 ${missing.length} 个，kit 新增未安装 ${stale.length} 个`);
for (const rel of drifted) console.log(`  ⚠️ 漂移（全局被直接改过）：${rel}`);
for (const rel of missing) console.log(`  ❌ 缺失：${rel}`);
for (const rel of stale) console.log(`  ℹ️ kit 新增未安装：${rel}`);
if (modelOverrides.length) console.log(`本地 model 覆盖（合法，不算漂移）：${modelOverrides.join("；")}`);
for (const issue of agentIssues) console.log(`  ❌ 子智能体：${issue}`);

const bad = drifted.length + missing.length + agentIssues.length;
console.log("");
if (bad === 0 && stale.length === 0) {
  console.log("✅ 全局安装实例与 kit 真源一致");
  process.exit(0);
}
if (bad === 0) {
  console.log("ℹ️ 无漂移，但 kit 有新增文件未安装：运行 node scripts/install.mjs");
  process.exit(0);
}
console.log("处置：把改动搬回 kit/ 后重跑 install.mjs；或确认全局改动是要保留的新真源，先同步进 kit。");
process.exit(1);