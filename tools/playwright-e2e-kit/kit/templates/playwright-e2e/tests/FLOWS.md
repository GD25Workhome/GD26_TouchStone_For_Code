# 流程索引（FLOWS）

按**业务流程**组织所有端的用例。用户只说业务名时，AI 通过本表找到 `@flow:<流程键>` 标签，用 `node scripts/run-e2e.mjs --label "<简介>" --grep "@flow:<流程键>"`（或 `/e2e-run <业务名>`）跨端复测；也用于核对哪些端还没生成用例。

## 流程清单

| 流程键 | 业务名（中文） | 标签 | 涉及端 | 测试计划 | 当前覆盖 |
|---|---|---|---|---|---|
| `auth` | 登录注册（示例行，接入后按项目实际填写） | `@flow:auth` | `buyer`、`admin` | 〔待填：tests/specs/<模块>/01-...md〕 | 〔待填：各端生成情况与最近验收运行编号〕 |

## 使用方式

```bash
cd tests

# 复测一个流程的所有端（界面 + 接口）
node scripts/run-e2e.mjs --label "登录注册" --grep "@flow:auth"

# 只复测某流程的某个端
node scripts/run-e2e.mjs --label "登录注册-买家端" --grep "@flow:auth" --project buyer

# 只看会跑哪些用例，不执行
node scripts/run-e2e.mjs --label "登录注册" --grep "@flow:auth" --list
```

在 OpenCode 里直接说「复测登录注册所有端」或 `/e2e-run 登录注册`，AI 会按本表解析标签并执行。

## 标签规范

- 每个 `.spec.ts` 的 `test.describe` 必须带标签：`{ tag: ["@flow:<流程键>", "@end:<端>"] }`
- 流程键英文小写，多个单词用连字符；端默认 `buyer` / `seller` / `admin` / `pc`（项目增删端时同步改这里）
- 同一条用例可以属于多个流程时追加多个 `@flow:*` 标签
- 新增流程先在本表登记，再生成用例；新生成测试计划的文件头写 `**流程标签：** @flow:<流程键>`
- 「当前覆盖」列记录各端已生成条数与最近一次连续 3 轮通过的运行编号（runs/ 归档），未生成的端明确写缺口，不要当成通过
- 目录与命名的完整规则见 [`AGENTS.md`](./AGENTS.md)