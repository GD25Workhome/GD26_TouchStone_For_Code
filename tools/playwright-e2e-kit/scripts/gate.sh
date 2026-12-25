#!/usr/bin/env bash
# playwright-e2e-kit 门禁：完整性 + 语法 + 脱敏扫描。交付前必跑。
# 脱敏模式用拼接写法，避免门禁文件自身命中扫描。
set -uo pipefail
cd "$(dirname "$0")/.."
FAIL=0

note() { printf '%s\n' "$*"; }
ok()   { note "✅ $*"; }
bad()  { note "❌ $*"; FAIL=1; }

# 1. 必备文件清单
REQUIRED=(
  README.md AGENTS.md CHANGELOG.md
  kit/kit.json kit/agents.jsonc
  kit/commands/e2e-doctor.md kit/commands/e2e-init.md kit/commands/e2e-plan.md
  kit/commands/e2e-gen.md kit/commands/e2e-heal.md kit/commands/e2e-run.md
  kit/prompts/playwright-test-planner.md kit/prompts/playwright-test-generator.md kit/prompts/playwright-test-healer.md
  kit/scripts/e2e-common.mjs kit/scripts/e2e-doctor.mjs kit/scripts/e2e-init.mjs
  kit/templates/playwright-e2e/tests/AGENTS.md
  kit/templates/playwright-e2e/tests/README.md
  kit/templates/playwright-e2e/tests/FLOWS.md
  kit/templates/playwright-e2e/tests/package.json
  kit/templates/playwright-e2e/tests/playwright.config.ts
  kit/templates/playwright-e2e/tests/env.ts
  kit/templates/playwright-e2e/tests/env/active.json
  kit/templates/playwright-e2e/tests/env/local.json
  kit/templates/playwright-e2e/tests/fixtures.ts
  kit/templates/playwright-e2e/tests/fixtures/README.md
  kit/templates/playwright-e2e/tests/fixtures/unique.ts
  kit/templates/playwright-e2e/tests/seed.spec.ts
  kit/templates/playwright-e2e/tests/seed-admin.spec.ts
  kit/templates/playwright-e2e/tests/scripts/run-e2e.mjs
  kit/templates/playwright-e2e/tests/scripts/use-env.mjs
  kit/templates/playwright-e2e/tests/scripts/show-latest-report.mjs
  kit/templates/playwright-e2e/tests/specs/README.md
  kit/templates/playwright-e2e/tests/e2e/api/AGENTS.md
  kit/templates/playwright-e2e/tests/e2e/features/buyer/AGENTS.md
  kit/templates/playwright-e2e/tests/e2e/features/seller/AGENTS.md
  kit/templates/playwright-e2e/tests/e2e/features/admin/AGENTS.md
  kit/templates/playwright-e2e/tests/e2e/features/pc/AGENTS.md
  docs/01-requirement.md docs/02-design.md docs/03-boundaries.md
  docs/04-operations-manual.md docs/05-principles-and-config.md
  examples/README.md
  scripts/install.mjs scripts/check-drift.mjs scripts/acceptance.sh
)
MISSING=0
for f in "${REQUIRED[@]}"; do
  if [[ ! -f "$f" ]]; then bad "缺少文件：$f"; MISSING=1; fi
done
[[ $MISSING -eq 0 ]] && ok "必备文件清单（${#REQUIRED[@]} 项）齐全"

# 2. JS 语法
SYNTAX_FAIL=0
while IFS= read -r f; do
  if ! node --check "$f" >/dev/null 2>&1; then bad "语法错误：$f"; SYNTAX_FAIL=1; fi
done < <(find kit/scripts scripts kit/templates -name '*.mjs' -type f)
[[ $SYNTAX_FAIL -eq 0 ]] && ok "全部 .mjs 通过 node --check"

# 3. JSON / JSONC 可解析 + 模板账号占位中性
if node --input-type=module -e '
import fs from "node:fs";
import { parseJsonc } from "./kit/scripts/e2e-common.mjs";
const jsons = ["kit/kit.json","kit/templates/playwright-e2e/tests/package.json",
  "kit/templates/playwright-e2e/tests/env/active.json","kit/templates/playwright-e2e/tests/env/local.json"];
for (const f of jsons) JSON.parse(fs.readFileSync(f,"utf8"));
parseJsonc(fs.readFileSync("kit/agents.jsonc","utf8"));
const env = JSON.parse(fs.readFileSync("kit/templates/playwright-e2e/tests/env/local.json","utf8"));
for (const [role, acc] of Object.entries(env.accounts)) {
  if (!String(acc.username).startsWith("TODO_") || !String(acc.password).startsWith("TODO_")) {
    console.error("模板账号不是 TODO 占位：" + role); process.exit(1);
  }
}
'; then ok "JSON/JSONC 可解析；模板账号均为 TODO 占位"; else bad "JSON/JSONC 解析或模板占位检查失败"; fi

# 4. 脱敏扫描（对外公开仓禁止出现来源项目的账号/凭据/内部路径/项目名）
if node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
const patterns = [
  ["admin" + "123", "来源项目管理员密码"],
  ["HuiYuan" + "01", "来源项目买家账号"],
  ["120.53." + "24.251", "来源项目服务器 IP"],
  ["da" + "tang", "来源项目名（拼音）"],
  ["tig" + "shop", "来源项目代码名"],
  ["wazhang" + "gui", "来源原型仓名"],
  ["shu" + "xiaolong", "个人路径名"],
  ["alibaba-token" + "-plan", "个人模型供应商"],
  ["\u889c", "来源行业词"],
  ["/Us" + "ers/", "个人绝对路径"]
];
const hits = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === ".git" || e.name === "node_modules") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    const text = fs.readFileSync(p, "utf8");
    const lines = text.split("\n");
    for (const [pat, label] of patterns) {
      const re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      lines.forEach((line, i) => { if (re.test(line)) hits.push(`${p}:${i + 1} [${label}] ${line.trim().slice(0, 80)}`); });
    }
  }
}
walk(".");
if (hits.length) { console.error(hits.join("\n")); process.exit(1); }
'; then ok "脱敏扫描：未发现来源项目凭据/内部路径/项目名"; else bad "脱敏扫描命中（见上方清单），清理后才能对外分享"; fi

note ""
if [[ $FAIL -eq 0 ]]; then note "门禁结论：PASS"; else note "门禁结论：FAIL"; fi
exit $FAIL