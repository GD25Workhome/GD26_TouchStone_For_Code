# E2E 测试（Playwright）

这份 README 是给人看的：**先教你怎么读用例、怎么指挥它跑**；硬规则和实现细节在 [AGENTS.md](./AGENTS.md)，流程索引在 [FLOWS.md](./FLOWS.md)。
本工程由 playwright-e2e-kit 模板初始化，接入时把 `env/local.json` 的地址账号、种子用例的登录步骤改成项目真实值。

---

## 一、先建立整体印象

一条用例不是孤立的一段代码，它沿着这条链走：

```
tests/specs/<模块>/01-<流程>.md        ← 人审过的计划（写清每步做什么、预期是什么）
  └─ // spec: 文件头注释               ← 用例声明自己对应哪份计划
     tests/e2e/features/buyer/auth/    ← 按「端 → 业务域」放
       login-password.spec.ts          ← 一条可执行用例
         └─ .auth/buyer.local.json     ← 登录态（种子生成，切环境要重跑）
```

可以这样理解三层：

| 层 | 在哪里 | 谁看 |
|---|---|---|
| 计划 | `tests/specs/<模块>/<编号>-<流程>.md` | 人审预期、研发 review 需求的依据 |
| 用例 | `tests/e2e/features/<端>/<业务域>/*.spec.ts` | 开发、CI、AI 执行和修复 |
| 支撑 | `fixtures/`、`env/`、`playwright.config.ts` | 造数据、环境地址、设备与超时配置 |

---

## 二、怎么阅读一份用例

1. 先看 **[FLOWS.md](./FLOWS.md)**：知道系统里有几个业务流程、每个流程跨哪些端、哪些生了用例、哪些还空着。
2. 再看 **`tests/e2e/features/<端>/AGENTS.md`**：知道这个端的 project、账号角色、夹具和流程标签。
3. 打开具体 `.spec.ts`，按固定五段读：
   - 文件头 `// spec:` → 对应 `tests/specs/` 的哪份计划；
   - `test.describe(..., { tag: [...] })` → 所属流程 `@flow:<键>` 和端 `@end:<端>`；
   - `test("1.1 ...")` → 对应计划里的场景编号；
   - 每个步骤的 `// 1. ...` 注释 + `// expect:` 注释 + 断言 → 这一步在验什么；
   - `try/finally` 里的造数与清理 → 临时数据从哪来、跑完怎么还原。
4. **`tests/fixtures/` 是用例的工具箱**（不是用例）：造数工厂、接口客户端、输入辅助，写法模式见 `fixtures/README.md`。

---

## 三、怎么指挥 AI 复测

不用报 `.ts` 文件名，直接说业务名或端名。在 OpenCode 里：

| 你说 | AI 会执行 |
|---|---|
| `/e2e-run 登录注册` 或「复测登录注册所有端」 | 按 FLOWS.md 解析 `--grep "@flow:auth"` |
| `/e2e-run 登录注册 买家端` | 再加 `--project=buyer` |
| `/e2e-run 买家端` | `--project=buyer` |
| `/e2e-run 登录注册 列出` | 加 `--list`，只看会跑哪些用例 |
| 指定单文件 | 直接跑该 `.spec.ts` |

流程键与中文名的对照、以及各端覆盖情况都在 [FLOWS.md](./FLOWS.md)。

---

## 四、怎么跑

### 准备

```bash
cd tests
npm i
npx playwright install chromium
# 各端服务启动后（地址见 tests/env/local.json）：
npx playwright test --project=buyer seed.spec.ts      # 刷新买家端登录态
npx playwright test --project=admin seed-admin.spec.ts # 刷新管理后台登录态
```

### 按端跑 / 按流程跑 / 看报告

```bash
npm run test:e2e:buyer     # 买家端全部用例
npm run test:e2e:seller    # 商家端
npm run test:e2e:admin     # 管理后台
npm run test:e2e:pc        # PC 端
npm run test:e2e:api       # 接口层

npm run test:e2e:flow -- "@flow:auth"                    # 跨端流程
npx playwright test --grep "@flow:auth" --project=buyer  # 流程 + 端
npx playwright test --grep "@flow:auth" --list           # 只列不跑

npm run test:e2e:report    # 打开最近一次 HTML 报告
```

结果产物：

- `/e2e-run`（底层 `node scripts/run-e2e.mjs --label "<简介>" ...`）每次都会生成独立目录：`tests/runs/<年月日时分秒>-<测试简介>/`，里面有：
  - `playwright-report/index.html`：人看的 HTML 报告；
  - `playwright-results.json`：机器读的 JSON 结果；
  - `test-results/`：失败时的截图/视频/trace（全部通过时只有 `.last-run.json`）。
- 控制台照常实时打印 `passed / failed` 列表。
- 旧式直接运行（如 `npm run test:e2e:buyer`）仍写到默认的 `tests/playwright-report/` 与 `tests/playwright-results.json`，供临时调试。
- `npm run test:e2e:report` 会打开最近一次（归档或默认）HTML 报告。

### 多环境切换

```bash
npm run env:show     # 当前环境
npm run env:local    # 本地开发
```

地址和账号只存在 `tests/env/*.json`，用例和配置都不写死具体地址。切换后必须：

1. 重跑种子刷新登录态；
2. 在 OpenCode 里 `/reload` 重启 `playwright-test` 服务；
3. 确认目标环境服务可达。

远端环境若是单一入口按路径前缀分流，**`page.goto` 一律用相对路径 `"./xxx"`**——前导斜杠会丢掉 base 里的路径前缀。详见 AGENTS.md 第 12 条。

---

## 五、目录地图

```
tests/
├── AGENTS.md                     # 硬规则唯一来源（改测试前必读）
├── specs/                        # 测试计划（人审后才生成用例）
├── runs/                         # 每次运行的编号归档（HTML/JSON/失败证据，已 gitignore）
├── FLOWS.md                      # 流程索引（业务名 ↔ @flow 标签 ↔ 端 ↔ 计划）
├── README.md                     # 本文件：给人看的上手说明
├── playwright.config.ts          # project：api / buyer / seller / admin / pc
├── package.json                  # npm 脚本
├── env.ts + env/                 # 环境：地址、账号、登录态、超时
├── seed.spec.ts                  # 买家端登录种子
├── seed-admin.spec.ts            # 管理后台登录种子
├── fixtures.ts                   # 按角色复用登录态
├── fixtures/                     # 造数、输入辅助（写法模式见其 README）
└── e2e/
    ├── features/
    │   ├── buyer/                # 买家端（project buyer）
    │   ├── seller/               # 商家端（project seller）
    │   ├── admin/                # 管理后台（project admin）
    │   └── pc/                   # PC 端（project pc）
    └── api/                      # 接口层（按端分子目录）
```

写新用例只记三条约定：

1. **目录 = 端 → 业务域 → 流程**：一个 `.spec.ts` 只能属于一个端；同端同场景组可以放多个 `test()`。
2. **流程靠标签跨端**：`test.describe` 带 `{ tag: ["@flow:<流程键>", "@end:<端>"] }`。
3. **规则分层**：硬规则只在 `AGENTS.md`；端目录的 `AGENTS.md` 只记本端差异，不重复规则，也不记具体 IP 端口。