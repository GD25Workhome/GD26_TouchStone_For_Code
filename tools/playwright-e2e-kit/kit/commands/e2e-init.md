---
description: 初始化当前项目的 e2e 接入（复制 tests 模板 + 写项目 MCP 声明）
---
!`node "$HOME/.config/opencode/scripts/e2e-doctor.mjs" --gate`

任务：检查并补齐当前项目的 e2e 接入。若上方已经是 E2E_GATE=OK，说明项目已接入，直接汇报即可，不要重复初始化。

需要补齐时按顺序执行：
1. 运行 `node "$HOME/.config/opencode/scripts/e2e-init.mjs"`。如果它提示项目配置文件含注释而拒绝改写，按它的输出手动在项目 opencode.json 的 mcp.servers 里加入 playwright-test 声明（保留原有字段和注释）。
2. 在 tests 目录执行 `npm install`；浏览器没有安装时执行 `npx playwright install chromium`。
3. 查看当前项目实际端口与测试账号，修改 tests/env/local.json 的地址账号、tests/seed.spec.ts 与 tests/seed-admin.spec.ts 的登录步骤；不要凭空猜账号，不确定就问用户。
4. 运行种子用例生成登录态：`cd tests && npx playwright test --project=buyer seed.spec.ts`；需要管理后台用例时再跑 `npx playwright test --project=admin seed-admin.spec.ts`。
5. 运行 `node "$HOME/.config/opencode/scripts/e2e-doctor.mjs" --full` 验证全绿，并汇报结果与仍未通过的项。
