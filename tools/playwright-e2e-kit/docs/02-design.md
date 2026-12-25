# 02 设计：架构、真源方向与关键机制

- 读者设定：要修改本模块、或想理解「为什么这样设计」的开发者。改代码前先读本文与模块根 `AGENTS.md`。
- 配套：问题背景见 `01-requirement.md`；不能承诺的事见 `03-boundaries.md`；日常用法见 `04-operations-manual.md`；OpenCode 内部机制见 `05-principles-and-config.md`。

## 术语表

| 术语 | 含义 | 锚点 |
|---|---|---|
| kit | 本模块的可安装资产目录，唯一真源 | `kit/` |
| 安装实例 | 全局 OpenCode 配置目录里的 kit 副本 | `~/.config/opencode/` |
| 体检闸门 | 命令展开时执行的毫秒级本地检查，输出一行状态 | `kit/scripts/e2e-doctor.mjs --gate` |
| 深度体检 | 主动体检时的全量检查（依赖/浏览器/登录态/MCP 连接/服务探活） | `kit/scripts/e2e-doctor.mjs --full` |
| 命令展开 | OpenCode 先执行命令模板里的 shell 块、把输出拼进提示词的过程 | 模板顶部 `` !`...` `` |
| 调度器 | `/e2e-gen` 的主会话角色：拆批、派单、收口、验收，不自己写代码 | `kit/commands/e2e-gen.md` |
| 流程标签 | `@flow:<流程键>` 用例标签，跨端复测的过滤依据 | `tests/FLOWS.md` |
| 环境档案 | Playwright 配置里的 project：地址 + 设备 + 跑哪些文件的组合 | `tests/playwright.config.ts` |
| tests 四件套 | 闸门必查的四个本地文件：`tests/package.json`、`tests/playwright.config.ts`、`tests/AGENTS.md`、本地 Playwright 依赖 `tests/node_modules/playwright/cli.js`（另查项目配置的 MCP 声明） | `kit/scripts/e2e-common.mjs` 的 `checkGate` |
| 收口 | 共享文件（夹具/FLOWS/环境清单/种子/配置）由调度器在派单前补好、回报后统一修改；生成子智能体禁止改这些文件 | `kit/commands/e2e-gen.md` |
| 净室 | 临时目录里模拟「干净机器 + 新项目」的验收方式，不触碰真实全局配置 | `scripts/acceptance.sh` |
| 环境清单 | 地址与账号的唯一真源文件 | `tests/env/<环境名>.json` |
| 漂移 | 安装实例被直接修改、与 kit 真源不一致的状态 | `scripts/check-drift.mjs` |

## 一、三层架构与目录

```
playwright-e2e-kit/
├── docs/        知识层：需求、设计、边界、操作手册、原理
├── kit/         资产层（唯一真源）
│   ├── commands/    6 个斜杠命令模板
│   ├── prompts/     3 个子智能体中文提示词
│   ├── agents.jsonc 3 个子智能体定义片段（安装时合并进全局配置）
│   ├── scripts/     体检闸门 / 项目初始化 / 公共函数
│   └── templates/   tests 工程模板（复制到接入项目）
├── examples/    样板层：脱敏黄金样板
└── scripts/     模块自身工具：install / check-drift / gate / acceptance
```

安装后的全局分布：

| kit 来源 | 安装到 | 作用 |
|---|---|---|
| `kit/commands/*.md` | `~/.config/opencode/commands/` | 斜杠命令入口 |
| `kit/prompts/*.md` | `~/.config/opencode/prompts/` | 子智能体提示词（`{file:...}` 引用） |
| `kit/scripts/*.mjs` | `~/.config/opencode/scripts/` | 闸门与初始化脚本 |
| `kit/templates/` | `~/.config/opencode/templates/` | `/e2e-init` 复制到项目的模板 |
| `kit/agents.jsonc` | 合并进全局配置 `agent` 块 | 三个子智能体定义 |

## 二、真源方向（核心决策）

**kit/ 是唯一真源，全局目录是安装实例。** 改命令/提示词/脚本/模板一律改 kit，再跑 `node scripts/install.mjs` 同步。理由：资产如果以全局目录为真源，分享出去的副本必然随时间漂移，且无法版本化。

配套机制：

- `install.mjs` 逐文件比对 SHA-256：相同跳过，不同先备份（`<目标>/.e2e-kit-backups/<时间戳>/`）再覆盖；写安装清单 `.e2e-kit-install.json`（版本 + 全部文件哈希）。
- `check-drift.mjs` 比对安装实例与清单：报漂移/缺失/kit 新增未安装。给子智能体固定模型（`agent.model`）是合法本地覆盖，只提示不算漂移。
- 版本号在 `kit/kit.json`，变更记录在 `CHANGELOG.md`。

## 三、六个命令的职责与护栏

| 命令 | 职责 | 绑定子智能体 | 关键护栏 |
|---|---|---|---|
| `/e2e-doctor` | 深度体检并逐条汇报 | 无（主对话） | 只读，不改文件 |
| `/e2e-init` | 项目接入：复制模板 + 写 MCP 声明 | 无（主对话） | 不覆盖已有文件；含注释配置拒绝改写 |
| `/e2e-plan` | 探索页面产出测试计划 | 测试计划制定 | 预期不许自造；停下等人审 |
| `/e2e-gen` | 按已审计划生成用例 | 无（主对话当调度器，派生成子智能体） | 拆批人审后才派单；共享文件收口 |
| `/e2e-heal` | 诊断修复失败用例 | 测试自愈 | 禁改预期值；禁 fixme/skip 假绿；3 次停下 |
| `/e2e-run` | 按流程/端复测既有用例 | 无（主对话） | 只跑不改；skip 视为失败 |

除 `/e2e-doctor` 外，每个命令模板顶部都有体检闸门 shell 块：`E2E_GATE=FAIL` 时立即停止，只列缺失项并提示 `/e2e-init`。

### 调度器模式（/e2e-gen 的进化）

生成不是「一个子智能体包办」，而是主会话当调度器：

1. **防重复派单**：检查计划是否人审过、目标文件是否已有人在做；
2. **拆批**：同一流程不拆（场景共享状态）；跨流程并行必须同时满足数据独立、文件独立、共享文件收口三条；
3. **人审闸门**：批次方案列给用户确认后才派单；
4. **派单**：提示词模板自包含（子智能体是全新上下文），写明运行锁与并行限制；
5. **统一验收**：主会话串行跑生成用例，连续 3 轮全绿才合格；共享文件（夹具/FLOWS/环境清单/种子/配置）由调度器统一收口，生成器禁止修改。

**运行锁**：跑任何 Playwright 测试前 `mkdir tests/.e2e-run-lock` 拿锁，跑完 `rmdir` 释放；锁被占就等。防止多个子智能体同时跑测试互踩数据。**并行限制**：并行批次禁用 MCP 浏览器工具（单实例浏览器会互踩），页面探索改用独立脚本自启浏览器。

### 自愈护栏为什么写死在命令里

官方自愈提示词有「修不好就标 `test.fixme()`」「修复断言与预期值」的倾向。本模块保留官方提示词的调查方法论，但用命令模板的硬约束覆盖其行为：只改定位器/等待/数据准备、禁 fixme/skip、3 次停下报告。口头派单绕过命令就绕过了这层护栏——所以总原则是「用命令，不口头派单」。

## 四、tests 工程模板的关键设计

- **计划/用例/支撑三层**：`specs/`（人审的计划）→ `e2e/`（用例）→ `fixtures/` + `env/`（支撑）。用例文件头 `// spec:` 注释回链计划。
- **流程标签跨端复测**：一个文件只属一个端；`test.describe` 带 `@flow:<键>` + `@end:<端>` 标签；`FLOWS.md` 登记业务名 ↔ 键 ↔ 端 ↔ 计划 ↔ 覆盖情况。用户说业务名，AI 查表转成 `--grep`。
- **环境清单唯一真源**：地址/账号只在 `env/<环境名>.json`；`env.ts` 加载并强校验（缺清单/缺必需角色直接抛错，不静默回退）。切环境写 `active.json` 文件而非 shell 变量——MCP 常驻进程的环境变量启动时固定，文件才能让命令行与子智能体读到同一份。
- **登录态按角色 × 环境隔离**：`.auth/<角色>.<环境名>.json` 扁平命名（体检脚本只扫顶层）；种子用例登录一次存盘，夹具按角色复用。
- **运行归档**：`scripts/run-e2e.mjs` 给每次正式运行生成 `runs/<时间戳>-<简介>/`（HTML + JSON + 失败证据），通过环境变量覆盖 reporter 输出位置，不覆盖 reporter 本身。
- **相对路径跳转**：base 以斜杠结尾，`page.goto("./xxx")`——前导斜杠会丢 base 的路径前缀（`new URL()` 语义）。

## 五、保守合并策略

全局配置常含注释（JSONC）与用户其它 agent/MCP。安装器与初始化器一律：

- 无注释严格 JSON：备份 → 只合并自己的键 → 回读校验；
- 含注释：不自动改写，打印片段与手工合并指引，退出码 2；
- 绝不整文件覆盖、绝不删除用户已有内容。

## 六、验收分层

| 层 | 手段 | 覆盖 |
|---|---|---|
| 模块门禁 | `bash scripts/gate.sh` | 文件完整性、JS 语法、JSON 可解析、模板占位中性、脱敏扫描 |
| 净室验收 | `bash scripts/acceptance.sh` | 安装/幂等/初始化/闸门 FAIL 与 OK/JSONC 拒绝/漂移检查（临时目录，不碰真实全局） |
| 项目验收 | 接入项目后 `/e2e-doctor` + 种子 + 连续 3 轮运行 | 真实浏览器与服务（本模块不代做，见边界文档） |