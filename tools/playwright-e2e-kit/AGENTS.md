# AGENTS.md — playwright-e2e-kit

改本模块前先读 `docs/02-design.md`（架构与真源方向）与 `docs/03-boundaries.md`（不能承诺什么）。本模块是可对外分享的独立知识体系 + 可安装资产，不是某个业务的测试工程。

## 硬规则（门禁可查）

1. **kit/ 是唯一真源**。改命令/提示词/脚本/模板一律改 `kit/`，再跑 `node scripts/install.mjs` 同步到全局；禁止只改全局 `~/.config/opencode` 副本不回写 kit（`scripts/check-drift.mjs` 会报漂移）。
2. **对外脱敏**。kit/docs/examples/README 禁止出现来源项目的账号密码、服务器 IP、项目名/代码名、个人绝对路径、个人模型供应商。`scripts/gate.sh` 的脱敏扫描命中即 FAIL；新增来源项目敏感词时同步补扫描模式（用拼接写法避免门禁自命中）。
3. **模板保持中性**。`kit/templates/` 里地址用示例端口、账号用 `TODO_` 占位、登录步骤用 TODO 注释标改点；禁止把任何具体项目的选择器、接口路径、业务名写进模板。业务写法进 `examples/`（脱敏）或 `fixtures/README.md`（模式说明）。
4. **agents.jsonc 不写 model 字段**。使用者给角色固定模型属于本地覆盖（安装/漂移检查都保留并只提示）；禁止把个人供应商/模型写进共享片段。
5. **保守合并不可放松**。install/init 对含注释配置（JSONC）只打印手工指引不改写；严格 JSON 写入必须备份 + 回读校验。禁止整文件覆盖用户配置、禁止删除用户已有 agent/MCP。
6. **护栏只加严不放松**。命令模板的「禁改预期值、禁 fixme/skip 假绿、3 次停下、FAIL 即停、人审闸门」是产品核心卖点；修改命令/提示词时不得削弱这些约束。官方 healer 提示词的 fixme 倾向由命令模板覆盖，不要「顺手修掉」这层覆盖。
7. **版本与变更记录**。kit 内容变更必须 bump `kit/kit.json` 的 version 并记 `CHANGELOG.md`；安装清单记录版本与哈希，漂移检查依赖它。
8. **文档冷读**。改 docs 后做一次冷读测试（无上下文子代理只读文档答关键问题）；术语表前置、结论句自包含、边界不冒充结论（对齐仓库 system-docs 文化）。

## 验收口径

- 交付前执行 `bash scripts/gate.sh`（完整性/语法/JSON/占位中性/脱敏）与 `bash scripts/acceptance.sh`（净室：安装、幂等重装、项目初始化、闸门 FAIL/OK、JSONC 拒绝改写、漂移检查）。
- 净室验收的「闸门 OK」用占位 cli.js 模拟依赖已装，**只证明判定逻辑**；不得据此声称「真实测试能跑通」（边界文档第 2、10 条）。
- 改 install/check-drift 后必须重跑 acceptance；改模板后必须在真实项目走一遍 `/e2e-init` → 种子 → 冒烟连续 3 轮（项目侧验收，报告运行编号）。
- 改命令护栏后，用一次真实 `/e2e-heal` 场景验证约束仍生效（或至少冷读模板确认约束句未被削弱）。

## 门禁

`bash scripts/gate.sh`：必备文件清单、`node --check` 全部 .mjs、JSON/JSONC 可解析、模板账号 TODO 占位、脱敏扫描。净室逻辑验收在 `bash scripts/acceptance.sh`。

## 已知环境陷阱

- 模板资产 `kit/templates/playwright-e2e/tests/.gitignore` 可能被使用者全局 gitignore（忽略一切 `.gitignore` 的规则）挡在提交外；它是模板必备文件，提交时需 `git add -f`。克隆后验收若发现模板缺 `.gitignore`，先查这里。
- macOS 自带 bash 3.2 中，`$VAR` 后紧跟全角字符（如中文括号）会被并入变量名报 unbound variable；shell 脚本里变量后接中文一律写 `${VAR}`。