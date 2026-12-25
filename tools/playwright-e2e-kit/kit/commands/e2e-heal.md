---
description: 修复失败的 Playwright 用例（先体检，再派自愈子智能体）
agent: playwright-test-healer
---
!`node "$HOME/.config/opencode/scripts/e2e-doctor.mjs" --gate`

开始前先看上方结果：
- 如果出现 `E2E_GATE=FAIL`：立即停止，不要调用任何浏览器或文件工具；只向用户列出 MISSING 项并提示运行 `/e2e-init` 补齐项目接入。
- 如果是 `E2E_GATE=OK`：继续执行任务。

任务：诊断并修复失败的端到端测试用例 $ARGUMENTS（未指定时按当前项目配置运行全部用例）。

如果用户给的是流程名/端名而不是文件路径：先读 `tests/FLOWS.md`，把流程名转成 `--grep "@flow:<流程键>"`、端名转成 `--project=<端>` 后再运行和修复；不要修改用例的流程标签来绕过失败。

必须遵守 tests/AGENTS.md 的硬规则（优先于其它提示词）：
1. 只允许修改定位器、等待、测试数据准备；禁止修改、放宽或删除 expect 的预期值；
2. 禁止把修不好的用例标成 test.fixme() 或 skip 来伪装通过；
3. 同一用例修复 3 次仍失败就停止，报告失败现象、疑似原因与证据位置（tests/test-results/、tests/playwright-report/）；
4. 修复后重新运行验证，并汇报修改了哪些文件以及运行结果。
