import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function readText(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

export function exists(file) {
  try {
    fs.accessSync(file);
    return true;
  } catch {
    return false;
  }
}

export function resolveFrom(root, p) {
  if (!p || typeof p !== "string") return null;
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  return path.isAbsolute(p) ? p : path.resolve(root, p);
}

/**
 * 全局 OpenCode 配置目录。默认 ~/.config/opencode；
 * 可用环境变量 OPENCODE_CONFIG_DIR 覆盖（净室验收用，日常不需要设）。
 */
export function globalConfigDir() {
  return process.env.OPENCODE_CONFIG_DIR || path.join(os.homedir(), ".config/opencode");
}

/** 去掉 JSONC 注释与尾逗号（仅用于容错读取配置，不用于回写） */
export function sanitizeJsonc(text) {
  let out = "";
  let inString = false;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (lineComment) {
      if (ch === "\n") {
        lineComment = false;
        out += ch;
      }
      continue;
    }
    if (blockComment) {
      if (ch === "*" && next === "/") {
        blockComment = false;
        i++;
      }
      continue;
    }
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === "/" && next === "/") {
      lineComment = true;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      blockComment = true;
      i++;
      continue;
    }
    out += ch;
  }
  // 去尾逗号（字符串外）
  let cleaned = "";
  inString = false;
  escaped = false;
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (inString) {
      cleaned += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      cleaned += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] === "}" || out[j] === "]") continue;
    }
    cleaned += ch;
  }
  return cleaned;
}

export function parseJsonc(text) {
  return JSON.parse(sanitizeJsonc(text));
}

export function findProjectConfig(root) {
  const candidates = [
    "opencode.jsonc",
    "opencode.json",
    ".opencode/opencode.jsonc",
    ".opencode/opencode.json",
  ];
  for (const rel of candidates) {
    const abs = path.join(root, rel);
    if (exists(abs)) return { file: abs, rel };
  }
  return null;
}

export function readProjectConfig(root) {
  const found = findProjectConfig(root);
  if (!found) return { file: null, rel: null, data: null, error: "未找到项目配置文件" };
  const text = readText(found.file);
  try {
    return { ...found, data: parseJsonc(text), error: null };
  } catch (e) {
    return { ...found, data: null, error: `解析失败：${e.message}` };
  }
}

const MCP_SERVER_NAME = "playwright-test";

export function inspectMcpServer(root, config) {
  const issues = [];
  const server = config?.mcp?.servers?.[MCP_SERVER_NAME];
  if (!server || typeof server !== "object") {
    issues.push({
      id: `mcp.servers.${MCP_SERVER_NAME}`,
      message: "项目配置缺少 playwright-test MCP 服务声明",
      fix: "运行 /e2e-init 自动补齐，或手动在项目 opencode.json 的 mcp.servers 加入",
    });
    return { issues, server: null, command: [] };
  }
  if (server.disabled === true) {
    issues.push({
      id: `mcp.servers.${MCP_SERVER_NAME}`,
      message: "playwright-test MCP 服务被 disabled:true 关闭",
      fix: "把 disabled 改为 false",
    });
  }
  const command = Array.isArray(server.command) ? server.command : [];
  if (command.length === 0) {
    issues.push({
      id: `mcp.servers.${MCP_SERVER_NAME}.command`,
      message: "playwright-test MCP 未配置启动命令 command",
      fix: "参考全局模板补齐 command",
    });
    return { issues, server, command };
  }
  const executable = command[0];
  if (path.isAbsolute(executable) && !exists(executable)) {
    issues.push({
      id: `mcp.servers.${MCP_SERVER_NAME}.command`,
      message: `MCP 启动程序不存在：${executable}`,
      fix: "改成当前机器存在的 node 绝对路径（which node）或重跑 /e2e-init",
    });
  }
  const scriptArg = command.find((a) => typeof a === "string" && /\.(?:m?js|cjs)$/.test(a));
  if (scriptArg) {
    const scriptAbs = resolveFrom(root, scriptArg);
    if (!exists(scriptAbs)) {
      issues.push({
        id: "tests/node_modules/playwright/cli.js",
        message: `MCP 引用的脚本不存在：${scriptArg}`,
        fix: "cd tests && npm install（安装 @playwright/test）",
      });
    }
  } else {
    issues.push({
      id: `mcp.servers.${MCP_SERVER_NAME}.command`,
      message: "MCP command 里没有找到 Playwright 的 cli.js 脚本参数",
      fix: "参照模板把 command 改为 node tests/node_modules/playwright/cli.js run-test-mcp-server -c tests/playwright.config.ts --headless",
    });
  }
  const cfgFlag = command.findIndex((a) => a === "-c" || a === "--config");
  if (cfgFlag === -1 || !command[cfgFlag + 1]) {
    issues.push({
      id: `mcp.servers.${MCP_SERVER_NAME}.command`,
      message: "MCP command 缺少 -c tests/playwright.config.ts",
      fix: "加上 -c tests/playwright.config.ts（相对项目根目录）",
    });
  } else {
    const cfgAbs = resolveFrom(root, command[cfgFlag + 1]);
    if (!exists(cfgAbs)) {
      issues.push({
        id: "tests/playwright.config.ts",
        message: `MCP 指定的测试配置不存在：${command[cfgFlag + 1]}`,
        fix: "运行 /e2e-init 复制模板，或修正 -c 后的配置路径",
      });
    }
  }
  return { issues, server, command };
}

export function checkGate(root) {
  const issues = [];
  const requiredFiles = [
    ["tests/package.json", "缺少 tests/package.json", "运行 /e2e-init 复制模板"],
    ["tests/playwright.config.ts", "缺少 tests/playwright.config.ts", "运行 /e2e-init 复制模板"],
    ["tests/AGENTS.md", "缺少 tests/AGENTS.md（测试护栏）", "运行 /e2e-init 复制模板"],
    ["tests/node_modules/playwright/cli.js", "缺少 Playwright 本地依赖", "cd tests && npm install"],
  ];
  for (const [rel, message, fix] of requiredFiles) {
    if (!exists(path.join(root, rel))) issues.push({ id: rel, message, fix });
  }
  const cfg = readProjectConfig(root);
  if (!cfg.file) {
    issues.push({
      id: "opencode.json",
      message: "项目根目录缺少 opencode.json（含 playwright-test MCP 声明）",
      fix: "运行 /e2e-init 自动创建",
    });
  } else if (cfg.error) {
    issues.push({
      id: cfg.rel,
      message: `项目配置${cfg.error}`,
      fix: `修正 ${cfg.rel} 的 JSON 语法后再试`,
    });
  } else {
    issues.push(...inspectMcpServer(root, cfg.data).issues);
  }
  return dedupeIssues(issues);
}

export function dedupeIssues(issues) {
  const seen = new Set();
  const out = [];
  for (const issue of issues) {
    const key = `${issue.id}|${issue.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(issue);
  }
  return out;
}

export const MCP_NAME = MCP_SERVER_NAME;
