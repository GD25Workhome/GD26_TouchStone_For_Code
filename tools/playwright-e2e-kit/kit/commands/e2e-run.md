---
description: 按流程或端运行 Playwright 用例（读 tests/FLOWS.md 解析流程标签）
---
任务：复测 $ARGUMENTS。

先读 `tests/FLOWS.md` 与 `tests/AGENTS.md`，把参数解析成 Playwright 过滤条件：

1. **流程名/流程键**（如「登录注册」「商家入驻」「auth」）→ 查 `tests/FLOWS.md` 得流程键，用 `--grep "@flow:<流程键>"`；
2. **端名**（买家端 buyer / 商家端 seller / 管理后台 admin / PC 商城 pc）→ 加 `--project=<端>`；
3. **两者同时给**（如「登录注册 买家端」）→ 同时加 `--grep` 与 `--project`；
4. **计划文档路径或编号**（如 `tests/specs/登录注册/02-买家端商家入驻申请.md`）→ 读该计划文件头的 `**流程标签：**`，转成 `--grep`；若只给模块名（如「登录注册」）按第 1 条处理；
5. **具体 `.spec.ts` 路径** → 直接跑该文件（可叠加 `--project`）；
6. 用户说「看看 / 列出会跑哪些」时，在命令末尾加 `--list`，只列出不执行；
7. 无法解析或流程未登记时，停下来列出 `tests/FLOWS.md` 里可选的流程与端，不要猜，也不要退化成全量运行。

在 `tests` 目录用统一运行脚本执行（**不要直接手敲 `npx playwright test`，也不要加 `--reporter` 覆盖默认报告**）：

```bash
node scripts/run-e2e.mjs --label "<测试简介>" --grep "@flow:<流程键>" [--project <端>] [--list] [具体 .spec.ts 路径]
```

- `--label` 写本次测试简介：通常就是用户说的业务名（如「登录注册」）；同时指定端时写「登录注册-买家端」这类形式。
- 只有 `--grep` 时跑流程全端；带 `--project` 时只跑该端；指定 `.spec.ts` 路径时直接传文件参数。
- 用户说「列出」时加 `--list`（只列不跑，不生成运行目录）。
- 脚本会自动给本次运行生成 `tests/runs/<年月日时分秒>-<测试简介>/`，内含 `playwright-report/index.html`、`playwright-results.json` 与失败时的 `test-results/`；控制台输出照常实时显示（`workers=1` 已在配置里，不要改并发、不要加 `--grep-invert` 等削弱过滤的条件）。

完成后用中文汇报：
- 本次运行编号、测试简介；
- 实际执行的命令与过滤条件；
- 实际运行条数、通过 / 失败 / 跳过（**skip 视为失败**）；
- HTML 报告路径、JSON 结果路径（脚本结束会打印，直接照抄）；
- 每个失败用例的文件、用例名与首条错误；
- 失败证据位置（本次运行目录下的 `test-results/`）；
- 若 `tests/FLOWS.md` 标注该流程还有端未生成用例，明确列出缺口，不要当成通过。

不要修改任何测试或业务代码；需要修复时提示用户使用 `/e2e-heal`。
