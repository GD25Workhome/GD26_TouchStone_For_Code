# playwright-e2e-kit

**用 OpenCode 斜杠命令与子智能体指挥 Playwright 回归测试的可安装基座。**
把「AI 做回归」从口头派单变成有护栏的流水线：体检闸门 → 人审计划 → 生成用例 → 归档运行 → 受限自愈。从一套生产电商项目（约 200 条用例、5 个跨端流程）的回归实践提炼，彻底去项目化，任何 OpenCode 用户可装。

## 它解决什么

- AI 修失败用例时改预期值、标 skip 制造**假绿** → 命令模板写死护栏：禁改预期、禁 fixme/skip、3 次停下；
- 官方 Playwright 智能体不懂你的项目 → tests 工程契约：登录态复用、环境清单、流程标签、运行归档；
- 每个项目从零搭 → 一条命令安装全局基座，`/e2e-init` 给项目接入模板。

## 前提

- [OpenCode](https://opencode.ai)（TUI 或桌面端）+ Node.js 18+
- 被测项目能在本地起服务（模板默认电商四端 + 接口层，可按项目增删）

## 快速开始

```bash
# 1) 进入本模块根目录（本 README 所在目录），安装全局基座
#    （命令/角色/脚本/模板 → ~/.config/opencode，已有文件先备份）
cd <本模块所在路径>
node scripts/install.mjs

# 2) OpenCode 里 /reload 或新开会话，然后到目标项目：
/e2e-doctor        # 体检；未接入会列缺失项
/e2e-init          # 复制 tests 模板 + 写 playwright-test MCP 声明

# 3) 按项目实际改三处（都在 tests/ 下）：
#    env/local.json     各端地址与测试账号（TODO 占位）
#    seed.spec.ts       买家端登录页路径、定位器、成功信号
#    seed-admin.spec.ts 管理后台同上
cd tests && npm install && npx playwright install chromium
npx playwright test --project=buyer seed.spec.ts   # 生成登录态

# 4) 首次落地先补基础组件（登录态夹具/造数工厂，三件套职责外，
#    派单模板见 docs/04-operations-manual.md 第四节），再开始第一条流程：
/e2e-plan <流程名 + 范围 + 需求权威源>   # 出计划，停下等你审
#（人审预期后）
/e2e-gen tests/specs/<模块>/<计划>.md    # 调度生成，批次方案先给你确认
/e2e-run <业务名>                        # 日常复测，独立归档
/e2e-heal <用例路径>                     # 只有失败才用
```

## 目录

```
docs/        知识层：01 需求 / 02 设计 / 03 边界 / 04 操作手册 / 05 原理与配置
kit/         资产层（唯一真源）：commands / prompts / agents.jsonc / scripts / templates
examples/    样板层：脱敏的计划 + 用例 + FLOWS + 环境清单
scripts/     install.mjs（安装）/ check-drift.mjs（漂移）/ gate.sh（门禁）/ acceptance.sh（净室验收）
```

**先读哪份**：要指挥干活 → `docs/04-operations-manual.md`；要改本模块 → `AGENTS.md` + `docs/02-design.md`；想知道它不能承诺什么 → `docs/03-boundaries.md`。

## 真源规则（重要）

`kit/` 是唯一真源，`~/.config/opencode` 是安装实例。**改命令/提示词/脚本/模板一律改 kit/，再跑 `node scripts/install.mjs`**；直接改全局副本会被 `node scripts/check-drift.mjs` 报为漂移。给子智能体固定模型（`agent.model`）是合法本地覆盖，不算漂移。

## 交付前

```bash
bash scripts/gate.sh        # 完整性 + 语法 + 脱敏扫描
bash scripts/acceptance.sh  # 净室验收：安装/初始化/闸门/JSONC 拒绝/漂移（临时目录，不碰真实全局）
```

净室验收不跑真实浏览器（见 `docs/03-boundaries.md` 第 10 条）；真实链路验收在接入项目后做。

## 许可

随仓库 LICENSE。