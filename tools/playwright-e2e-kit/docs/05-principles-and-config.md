# 05 原理与配置地图：命令、子智能体、MCP 是怎么接起来的

- 读者设定：想理解机制、排查「命令不生效/子智能体没工具」类问题的开发者。日常指挥不需要读本文，看 `04-operations-manual.md` 即可。
- 核实方式：本文所有机制都可用文末「自行核实」一节的命令在本机验证；OpenCode 版本演进可能改变细节，以实测为准。

## 术语表

| 术语 | 含义 | 锚点 |
|---|---|---|
| 全局配置 | 用户级 OpenCode 配置，对所有项目生效 | `~/.config/opencode/opencode.jsonc`（或 `.json`） |
| 项目配置 | 项目级配置，与全局合并 | 项目根 `opencode.json` |
| 命令模板 | 斜杠命令的 Markdown 定义，可含 shell 块与 agent 绑定 | `~/.config/opencode/commands/e2e-*.md` |
| shell 块 | 模板里 `` !`命令` `` 语法，展开阶段由 OpenCode 执行 | 各命令模板顶部 |
| 子智能体 | mode 为 subagent 的 agent 定义，独立子会话执行 | 全局配置 `agent` 块 |
| MCP 服务 | OpenCode 按配置拉起的本地协议进程 | 项目配置 `mcp.servers.playwright-test` |
| 工具通配 | 工具权限按前缀通配授予 | `playwright-test*browser_click` 等 |

## 一、全景流程

```
用户输入 /e2e-plan <描述>
  │
  ├─ ① OpenCode 展开命令模板：执行 shell 块（体检闸门 --gate）
  │     输出 E2E_GATE=OK/FAIL 拼进提示词（既成事实，模型无法伪造）
  │
  ├─ ② 模板头部 agent: playwright-test-planner → 创建子会话
  │     子会话装载：角色提示词（{file:prompts/...}）+ 收窄的工具清单
  │
  ├─ ③ 子智能体调用 playwright-test MCP 工具（planner_setup_page 等）
  │     MCP 进程由项目配置声明：node tests/node_modules/playwright/cli.js
  │       run-test-mcp-server -c tests/playwright.config.ts --headless
  │     浏览器在该进程内，按项目配置的环境档案开页面
  │
  ├─ ④ 子智能体探索页面、写计划（planner_save_plan 落 tests/specs/）
  │
  └─ ⑤ 子会话结束，结果回报主对话；用户人审后才进 /e2e-gen
```

## 二、配置合并与生效链

- **全局配置**提供：三个子智能体定义（`agent` 块）、命令（`commands/` 目录）、提示词（`prompts/` 目录，被 `{file:...}` 相对全局配置目录引用）。
- **项目配置**提供：`mcp.servers.playwright-test` 声明——指向**该项目**的 tests 工程。这就是「全局角色 + 项目接入」的分工：角色与护栏全局共享，被测地址/账号/用例各项目自带。
- 项目侧还需 `tests/` 工程（模板复制 + 按项目改环境清单与种子）。闸门查的就是这份契约。
- 配置热重载有边界：改完全局配置后**新开会话或 `/reload`** 才生效。

## 三、三个角色的工具权限（为什么收窄）

| 角色 | 给什么 | 不给什么 | 理由 |
|---|---|---|---|
| 测试计划制定（planner） | 浏览器导航/快照/交互 + planner_setup_page / planner_save_plan | edit/write | 只探索与写计划，不许碰代码 |
| 测试脚本生成（generator） | 浏览器交互 + generator_setup_page / generator_read_log / generator_write_test | edit/write、test_run | 通过专用写测试工具落盘，走日志最佳实践 |
| 测试自愈（healer） | edit/write + test_run / test_debug / test_list + 快照/网络/控制台 | planner/generator 专用工具 | 需要改用例与跑测试，但行为受命令护栏约束 |

工具名按 `playwright-test*<工具名>` 通配授予（MCP 工具全名带服务前缀）。角色定义见 `kit/agents.jsonc`。

## 四、命令护栏的机制本质

- **闸门是 OpenCode 执行的，不是模型执行的**：shell 块在命令展开阶段运行，输出直接拼进提示词。模型声称「我检查过了」不算数，它看到的是脚本的真实输出。
- **FAIL 即停**：模板明文要求 FAIL 时不调用任何浏览器/文件工具，只列缺失项。
- **agent 绑定**：`/e2e-plan`、`/e2e-heal` 头部 `agent:` 字段把命令绑到对应子智能体（独立上下文，不污染主对话）；`/e2e-gen` 不绑定——主会话当调度器，用 subagent 工具派生成器；`/e2e-doctor`、`/e2e-init`、`/e2e-run` 在主对话执行。
- **护栏优先级**：项目 `tests/AGENTS.md` 硬规则 > 命令模板约束 > 子智能体提示词。官方 healer 提示词的 fixme 倾向被命令模板硬约束覆盖（见边界文档第 5 条）。

## 五、MCP 进程与环境

- MCP 进程由 OpenCode 按项目配置拉起，**环境变量在进程启动时固定**。所以环境切换写 `tests/env/active.json` 文件（命令行与 MCP 读同一份），切完 `/reload` 重启服务。
- 浏览器缓存按平台：macOS `~/Library/Caches/ms-playwright`、Linux `~/.cache/ms-playwright`、Windows `~/AppData/Local/ms-playwright`（体检脚本已按平台适配）。
- MCP 浏览器单实例：并行批次禁用 MCP 浏览器工具，跑测试用运行锁（见设计文档第三节）。

## 六、相关文件清单

| 文件 | 作用 |
|---|---|
| `kit/commands/e2e-*.md` | 六个命令模板（闸门 + 护栏 + 任务） |
| `kit/prompts/playwright-test-*.md` | 三份角色提示词 |
| `kit/agents.jsonc` | 三个子智能体定义（工具权限收窄） |
| `kit/scripts/e2e-doctor.mjs` | 闸门（--gate）与深度体检（--full） |
| `kit/scripts/e2e-init.mjs` | 项目接入：复制模板 + 写 MCP 声明（保守合并） |
| `kit/scripts/e2e-common.mjs` | JSONC 容错解析、闸门判定、MCP 声明检查 |
| `kit/templates/playwright-e2e/tests/` | tests 工程模板 v2 |
| `scripts/install.mjs` / `check-drift.mjs` | 真源同步与漂移检查 |

## 七、自行核实

```bash
opencode debug config     # 看合并后的生效配置（全局 + 项目）
opencode debug agents     # 看子智能体清单与提示词装载
opencode mcp list         # 看 playwright-test 连接状态
node ~/.config/opencode/scripts/e2e-doctor.mjs --gate   # 在项目根跑闸门
node ~/.config/opencode/scripts/e2e-doctor.mjs --full   # 深度体检
```

已知边界（历史实测，OpenCode 版本演进可能变化）：CLI 非交互执行 `opencode run "/e2e-doctor"` 时，命令模板里的 shell 块**不会像 TUI 斜杠命令那样展开**——闸门输出没有拼进提示词，护栏在 CLI 下不可依赖。因此 CI/脚本场景不要走斜杠命令，直接调脚本层：闸门用 `node ~/.config/opencode/scripts/e2e-doctor.mjs --gate`（退出码 0/1），运行用项目内 `node tests/scripts/run-e2e.mjs`（退出码透传 Playwright）。这两条路径不依赖 OpenCode 展开机制，是稳定的自动化入口；命令行为验收以 TUI/桌面端实际展开为准。