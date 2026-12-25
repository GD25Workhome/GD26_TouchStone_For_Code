# 商家端用例（seller）

- **端：** 商家端，Playwright project：`seller`
- **地址：** 运行地址统一由 `tests/env/<当前环境>.json` 的 `services.seller` 提供（baseURL 由 `seller` project 注入）；本文件不记具体 IP 端口
- **目录：** 按业务域分子目录（如 `auth/`、`merchant/`），每个业务域目录对应 `tests/specs/` 的一份或多份计划〔接入后填写〕
- **流程标签：** 〔接入后填写，如 `@flow:auth`；与 `tests/FLOWS.md` 一致〕
- **账号角色：** 主账号 `accounts.seller`；临时账号由 `tests/fixtures/` 数据工厂唯一生成并清理
- **登录态：** `tests/seed.seller.spec.ts〔待建〕` 写入 `.auth/seller.<环境名>.json`；需要已登录上下文时从 `tests/fixtures.ts` 引入 `sellerTest`，未登录流程（登录/注册/守卫）直接从 `@playwright/test` 引入
- **完整规则：** 见 [`../../../AGENTS.md`](../../../AGENTS.md)，本目录不重复硬规则
