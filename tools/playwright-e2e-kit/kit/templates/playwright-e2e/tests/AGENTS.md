# 测试目录约定（tests/）

本目录是 Playwright 回归测试资产。改任何测试、夹具、配置前先读本文件。
本文件由 playwright-e2e-kit 模板复制而来，是本项目测试硬规则的唯一来源；项目可以在本文件上追加自己的规则，但不要在子目录另立一套同主题约定。

## 硬规则

1. **预期值来自需求/原型/回归记录或人的确认**，禁止 AI 自造"看起来对"的预期。不确定的标待确认，不要写进断言。
2. **断言只许加严，不许放松或删除**。healer / AI 修复失败时只允许改定位器、等待、测试数据准备，不允许改 `expect(...)` 的预期值。
3. **skip 当失败看**。禁止"缺环境变量就 skip"的假绿；CI 必须核对实际执行的用例条数。
4. **不用生产数据**。测试数据走接口造数或唯一后缀，跑完清理/还原；不要写死"总数为 0"这类绝对断言。
5. **语义定位器优先**：`getByRole`、`getByLabel`、`getByText`、`getByPlaceholder`；避免脆弱的长 CSS 路径与 `nth-child`。
6. **界面只守关键路径**：10–20 条冒烟即可；业务规则、金额、库存、权限、状态流转优先写在 `e2e/api/`。
7. **登录态复用**：已登录用例从 `fixtures.ts` 引入对应角色的 `test`（复用 `.auth/<角色>.<环境名>.json`），不要在每条用例里重复登录。
8. **一个缺陷对应一条用例**：修过的 bug 必须在用例里留复现步骤注释与缺陷编号。
9. **官方三件套约定**：planner 产 `tests/specs/<模块>/<流程>.md`（人审预期后才允许生成代码）；generator 按端产 `tests/e2e/features/<buyer|seller|admin|pc>/<业务域>/<流程>.spec.ts` 或 `tests/e2e/api/<端>/<业务域>/<流程>.spec.ts`；healer 不许把修不好的用例静默留成 `test.fixme()` 当通过，必须报告。
10. **连续跑 3 次不抖动** 才能提交；失败先留证据：截图、视频、trace 在 `test-results/`，HTML 报告在 `playwright-report/`。
11. **地址只在环境清单里出现**：具体 IP/端口/域名只维护在 `tests/env/<环境名>.json`（`env/` 是地址、账号的唯一真源）。用例、夹具、`playwright.config.ts`、`tests/README.md`、端目录 `AGENTS.md` 中都不得写死具体地址，只能写"由 `services.<键>` 提供 / 见 `env/<环境名>.json`"；需要临时覆盖用 shell 环境变量。用例里地址从 `tests/env.ts` 的 `services` 取，账号从 `accounts` 取，登录态路径用 `authFile(角色)`。
12. **页面跳转用相对路径**：各端 base 都以斜杠结尾，`page.goto` 一律写 `"./xxx"` 形式。**前导斜杠会丢掉 base 里的路径前缀**（按 `new URL()` 语义从域名根重新开始）——例如 base 带 `/admin/` 前缀时，写 `"/user/list"` 会 404，必须写 `"./user/list"`。接口路径同理，统一用相对路径拼接。
13. **登录态按环境隔离**：文件名是 `.auth/<角色>.<环境名>.json`（扁平命名，不用子目录——全局体检脚本只扫 `.auth/` 顶层的 `.json`，子目录会让它误报缺失）。切环境后必须重跑种子，一个环境的 token 拿到另一个环境必然 401。
14. **计划写角色，账号存环境清单**：测试计划与用例里只写角色名（买家主账号、管理后台主账号等），不写死用户名、密码、手机号；账号值放 `tests/env/<环境名>.json` 的 `accounts`，代码从 `tests/env.ts` 的 `accounts` 取值，缺角色键直接报错不静默回退。每份计划文件头附「角色对照表」（角色 → 环境清单键 → 本地取值备注）。临时账号（注册、找回密码、故意输错密码）由数据工厂唯一生成并清理，不入环境清单；失败登录类用例禁止拿主账号反复试错密码（会触发真人校验污染后续用例）。
15. **目录按「端 → 业务域 → 流程」组织**：一级目录默认 `buyer`（买家端）、`seller`（商家端）、`admin`（管理后台）、`pc`（PC 端）、`api`（接口层），项目可按实际端增删（同步改 `playwright.config.ts` 的 projects 与 `FLOWS.md` 标签规范）；二级是业务域（英文小写短词，如 `auth`、`merchant`、`message`、`shop`）；文件是英文 kebab-case 的 `<流程>.spec.ts`，目录已表达端时文件名不再带端前缀，也不用中文文件名。每个端目录有简短 `AGENTS.md`，只记本端事实（project、账号角色键、夹具、流程标签），不复制完整硬规则，也不抄具体地址、账号值——需要时写 `services.<键>` / `accounts.<键>` 并指向 `env/<环境名>.json`。
16. **一个文件只能属于一个端，流程靠标签跨端**：同一 `.spec.ts` 内可以有多个 `test()`，但只能测一个端（project/baseURL/设备/登录态按端配置）。`test.describe` 必须带 `{ tag: ["@flow:<流程键>", "@end:<端>"] }`；流程键与中文业务名的对应登记在 `tests/FLOWS.md`，新增流程先登记再生成用例。复测一个跨端流程用 `node scripts/run-e2e.mjs --label "<测试简介>" --grep "@flow:<流程键>"` 或 `/e2e-run <业务名>`，不靠报文件名。
17. **每次正式运行独立归档**：通过 `node scripts/run-e2e.mjs --label "<测试简介>" ...`（`/e2e-run` 的底层命令）运行，结果落 `tests/runs/<年月日时分秒>-<测试简介>/`，含 `playwright-report/index.html`、`playwright-results.json` 与 `test-results/`。不要给命令加 `--reporter=line` 等覆盖 reporter 的参数，也不要用默认 `npx playwright test` 覆盖正式回归结果（直接运行仍写默认 `playwright-report/`、`playwright-results.json`，供临时调试）。

## 目录

```
tests/                            测试资产整体（计划、用例、环境、夹具都在这里）
├── AGENTS.md                     本文件：硬规则唯一来源（改本目录前必读）
├── specs/                        测试计划（人看的用例文档，人审后才允许生成代码）
│   └── <模块>/<流程>.md
├── FLOWS.md                      流程索引：中文业务名 ↔ @flow 标签 ↔ 涉及端 ↔ 计划文档
├── README.md                     给人看的上手说明：目录、运行、切环境、阅读方式
├── playwright.config.ts          运行器配置：project api / buyer / seller / admin / pc
├── package.json                  依赖与 npm 脚本（test:e2e:*、test:e2e:flow、env:*）
│
├── env.ts                        环境清单加载器：地址 / 账号 / 登录态路径 / 超时倍率
├── env/                          环境清单（多环境切换的唯一真相）
│   ├── active.json               当前环境选择，只一个字段
│   └── local.json                本地开发环境（接入时改成真实地址与账号）
├── scripts/
│   ├── use-env.mjs               环境切换脚本，改完打印后续必做事项
│   ├── run-e2e.mjs               统一运行入口：生成带编号与简介的独立结果目录
│   └── show-latest-report.mjs    打开最近一次 HTML 报告
│
├── seed.spec.ts                  买家端登录种子，保存 .auth/buyer.<环境名>.json
├── seed-admin.spec.ts            管理后台登录种子，保存 .auth/admin.<环境名>.json
├── fixtures.ts                   按角色复用登录态的 test 夹具
├── fixtures/                     数据工厂 / 接口客户端 / 输入辅助，不放测试用例
│   ├── README.md                 夹具工具箱的写法模式
│   └── unique.ts                 唯一手机号 / 密码 / 后缀生成器
│
├── e2e/
│   ├── api/                      接口回归，按端分子目录 buyer/ seller/ admin/
│   │   └── AGENTS.md
│   └── features/
│       ├── buyer/                买家端（project buyer）
│       │   └── AGENTS.md         本端事实（账号、夹具、标签）
│       ├── seller/               商家端（project seller）
│       │   └── AGENTS.md
│       ├── admin/                管理后台（project admin）
│       │   └── AGENTS.md
│       └── pc/                   PC 端（project pc）
│           └── AGENTS.md
│
├── runs/                         每次正式运行的结果，已 gitignore
├── .auth/                        登录态，已 gitignore：<角色>.<环境名>.json（扁平顶层）
├── test-results/                 失败证据：截图 / 视频 / trace，已 gitignore
└── playwright-report/            HTML 报告，已 gitignore
```

## 多环境切换

地址、账号、登录态路径、超时倍率全部来自环境清单，**用例里不写死任何地址**。
模板自带 `local` 一个环境；需要第二个环境（如远端测试环境）时复制 `env/local.json` 为 `env/<环境名>.json` 改值，并在 `package.json` 加一条 `env:<环境名>` 脚本。

```bash
cd tests
npm run env:show     # 看当前环境
npm run env:local    # 切到本地开发
```

切换后必须做三件事：

1. 重跑种子刷新该环境登录态：`npx playwright test --project=buyer seed.spec.ts`（其它角色种子同理）；
2. 在 OpenCode 里 `/reload` 重启 `playwright-test` 服务——它由 OpenCode 拉起，环境变量在进程启动时固定，不重启则子智能体仍走旧环境；
3. 跑用例前确认目标环境服务可达。

不同环境的部署形状可能不同（本地每端独立端口、远端单一入口按路径前缀分流等），写用例前先看环境清单的 `notes` 与 base 是否带路径前缀；base 带前缀时 `page.goto` 必须用相对路径（硬规则 12）。

**已知限制**：全局体检脚本 `e2e-doctor.mjs` 的「被测服务」探活读取 `tests/env/local.json` 的 `services`（本地环境清单），切到其它环境后该项只说明本地服务可达，**不代表当前环境状态**。

共享部署环境（多人共用）仍须遵守：造数带唯一后缀、跑完清理还原；改全局开关必须读原值→改→还原；`workers=1` 不加压；超时按清单 `timeoutScale` 放大。

## 运行

```bash
cd tests
npx playwright test --project=buyer seed.spec.ts   # 先跑种子，刷新当前环境登录态

# 按端跑
npm run test:e2e:buyer
npm run test:e2e:seller
npm run test:e2e:admin
npm run test:e2e:pc
npm run test:e2e:api

# 按流程跨端跑（流程键见 tests/FLOWS.md；在 OpenCode 里用 /e2e-run <业务名>）
node scripts/run-e2e.mjs --label "<测试简介>" --grep "@flow:<流程键>"
node scripts/run-e2e.mjs --label "<测试简介>" --grep "@flow:<流程键>" --project buyer
node scripts/run-e2e.mjs --label "<测试简介>" --grep "@flow:<流程键>" --list   # 只看会跑哪些用例
```