#!/usr/bin/env bash
# playwright-e2e-kit 净室验收：在临时目录模拟「干净机器 + 新项目」，
# 验证 安装 → 幂等重装 → 项目初始化 → 闸门 FAIL/OK → JSONC 保守拒绝 → 漂移检查 全链路。
#
# 范围声明（与 docs/03-boundaries.md 一致）：
# - 本验收不跑真实浏览器用例（需要 npm install 与被测服务，属接入后的项目侧验收）；
# - 闸门 OK 一步用占位 cli.js 模拟「依赖已安装」，只验证闸门判定逻辑，不冒充真实执行。
set -uo pipefail
cd "$(dirname "$0")/.."
MODULE_ROOT="$(pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAIL=0

ok()  { printf '✅ %s\n' "$*"; }
bad() { printf '❌ %s\n' "$*"; FAIL=1; }

FAKE_HOME="$TMP/home"
TARGET="$FAKE_HOME/.config/opencode"
mkdir -p "$FAKE_HOME"

echo "净室验收（临时目录 ${TMP}）"
echo ""

# 1. 安装到干净目标
if node scripts/install.mjs --target "$TARGET" >"$TMP/install1.log" 2>&1; then
  ok "install：干净目标安装成功"
else
  bad "install：干净目标安装失败"; cat "$TMP/install1.log"
fi
for f in commands/e2e-doctor.md commands/e2e-run.md prompts/playwright-test-planner.md \
         scripts/e2e-doctor.mjs templates/playwright-e2e/tests/AGENTS.md .e2e-kit-install.json; do
  [[ -f "$TARGET/$f" ]] || bad "install：缺少已装文件 $f"
done
if node -e "
const c = JSON.parse(require('fs').readFileSync('$TARGET/opencode.json','utf8'));
const names = ['playwright-test-planner','playwright-test-generator','playwright-test-healer'];
process.exit(names.every(n => c.agent?.[n]?.mode === 'subagent') ? 0 : 1);
"; then ok "install：三个子智能体已写入干净配置"; else bad "install：子智能体写入不完整"; fi

# 2. 幂等重装
if node scripts/install.mjs --target "$TARGET" >"$TMP/install2.log" 2>&1; then
  if grep -q "已一致跳过" "$TMP/install2.log" && ! grep -q "备份目录" "$TMP/install2.log"; then
    ok "install：幂等重装（全部跳过、无新备份）"
  else
    bad "install：幂等重装产生了多余动作"; cat "$TMP/install2.log"
  fi
else
  bad "install：幂等重装失败"; cat "$TMP/install2.log"
fi

# 3. 新项目初始化（HOME 指向净室，脚本从净室全局目录取模板）
PROJ="$TMP/proj"
mkdir -p "$PROJ"
if (cd "$PROJ" && HOME="$FAKE_HOME" node "$TARGET/scripts/e2e-init.mjs" >"$TMP/init.log" 2>&1); then
  ok "init：新项目初始化成功"
else
  bad "init：新项目初始化失败"; cat "$TMP/init.log"
fi
for f in tests/AGENTS.md tests/FLOWS.md tests/playwright.config.ts tests/env.ts tests/env/local.json \
         tests/seed.spec.ts tests/seed-admin.spec.ts tests/scripts/run-e2e.mjs opencode.json; do
  [[ -f "$PROJ/$f" ]] || bad "init：缺少项目文件 $f"
done

# 4. 依赖未装时闸门必须 FAIL
GATE_OUT="$(cd "$PROJ" && HOME="$FAKE_HOME" node "$TARGET/scripts/e2e-doctor.mjs" --gate 2>&1)"
GATE_CODE=$?
if [[ $GATE_CODE -ne 0 ]] && grep -q "E2E_GATE=FAIL" <<<"$GATE_OUT"; then
  ok "gate：依赖未装时正确 FAIL"
else
  bad "gate：依赖未装时应 FAIL（实际退出码 ${GATE_CODE}）"; echo "$GATE_OUT"
fi

# 5. 模拟依赖已装（占位 cli.js，只验闸门逻辑）后闸门必须 OK
mkdir -p "$PROJ/tests/node_modules/playwright"
echo "// 净室验收占位：模拟 npm install 后的 cli.js，不是真实 Playwright" > "$PROJ/tests/node_modules/playwright/cli.js"
GATE_OUT="$(cd "$PROJ" && HOME="$FAKE_HOME" node "$TARGET/scripts/e2e-doctor.mjs" --gate 2>&1)"
GATE_CODE=$?
if [[ $GATE_CODE -eq 0 ]] && grep -q "E2E_GATE=OK" <<<"$GATE_OUT"; then
  ok "gate：文件契约齐备时正确 OK（占位依赖，仅验判定逻辑）"
else
  bad "gate：文件契约齐备时应 OK（实际退出码 ${GATE_CODE}）"; echo "$GATE_OUT"
fi

# 6. 含注释的项目配置：init 必须拒绝改写并打印片段（退出码 2），原文件逐字节不变
PROJ2="$TMP/proj-jsonc"
mkdir -p "$PROJ2"
cat > "$PROJ2/opencode.jsonc" <<'EOF'
{
  // 项目原有注释，必须保留
  "mcp": { "servers": {} }
}
EOF
BEFORE="$(shasum -a 256 "$PROJ2/opencode.jsonc" | cut -d' ' -f1)"
(cd "$PROJ2" && HOME="$FAKE_HOME" node "$TARGET/scripts/e2e-init.mjs" >"$TMP/init2.log" 2>&1)
INIT2_CODE=$?
AFTER="$(shasum -a 256 "$PROJ2/opencode.jsonc" | cut -d' ' -f1)"
if [[ $INIT2_CODE -eq 2 ]] && [[ "$BEFORE" == "$AFTER" ]] && grep -q "playwright-test" "$TMP/init2.log"; then
  ok "init：含注释配置拒绝改写（退出码 2、原文件未动、打印手工片段）"
else
  bad "init：含注释配置处理不符合保守策略（退出码 ${INIT2_CODE}）"; cat "$TMP/init2.log"
fi

# 7. 漂移检查：一致 → 0；篡改全局副本 → 1
if node scripts/check-drift.mjs --target "$TARGET" >"$TMP/drift1.log" 2>&1; then
  ok "drift：安装实例与 kit 一致"
else
  bad "drift：刚安装就报漂移"; cat "$TMP/drift1.log"
fi
echo "// 人为篡改" >> "$TARGET/commands/e2e-doctor.md"
if node scripts/check-drift.mjs --target "$TARGET" >"$TMP/drift2.log" 2>&1; then
  bad "drift：篡改全局副本后未报漂移"
else
  if grep -q "漂移" "$TMP/drift2.log"; then ok "drift：篡改全局副本被正确报出"; else bad "drift：退出码非 0 但未指明漂移"; cat "$TMP/drift2.log"; fi
fi

echo ""
if [[ $FAIL -eq 0 ]]; then echo "净室验收结论：PASS"; else echo "净室验收结论：FAIL"; fi
exit $FAIL