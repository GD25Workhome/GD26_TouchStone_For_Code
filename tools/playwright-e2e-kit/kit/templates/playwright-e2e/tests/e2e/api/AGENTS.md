# 接口层用例（api）

- **project：** `api`（不依赖浏览器，使用 Playwright request / fetch）
- **目录：** 按端分二级子目录 `buyer/`、`seller/`、`admin/`，再按业务域（`auth/`、`merchant/`、`shop/` 等）；文件命名 `<流程>.spec.ts`
- **地址：** 一律从 `tests/env.ts` 的 `services` 取（`services.api`、`services.adminApi` 等），禁止写死地址
- **流程标签：** 与界面用例共用同一套 `@flow:<流程键>`（见 `tests/FLOWS.md`），无需 `@end` 时可只打 `@flow`
- **分工：** 业务规则、金额、库存、权限、状态流转优先写在接口层；界面层只留关键路径冒烟
- **完整规则：** 见 [`../../AGENTS.md`](../../AGENTS.md)