# 买家端密码登录 E2E 测试计划（示例）

> **所属模块：** 登录注册 ｜ **文件编号：** 01 ｜ **阅读顺序：** 第 1 份，共 1 份
> **上一份：** 无（首份） ｜ **下一份：** 无
> **流程标签：** @flow:auth
> **前置依赖：** 买家端种子 `tests/seed.spec.ts`（已就绪）；本计划用例在无登录态上下文执行，不依赖种子登录态
>
> **角色对照：** 计划步骤只写角色名，账号值由 `tests/env.ts` 的 `accounts` 提供；本地取值仅为备注，换环境不改计划。
>
> | 角色 | 环境清单键 | 本地取值备注 |
> |---|---|---|
> | 买家主账号 | `accounts.buyer` | 见 env/local.json（占位） |

## 覆盖范围与依赖

面向示例商城买家端登录页（相对路径 `./login`，base 由 `services.h5` 提供）的密码登录测试计划。
**依据：** 示例应用登录页渲染与登录接口返回体（示例假设：`POST /api/user/login/signin`，返回体 `{ code: 0 }` 为成功，`code: 1001` 为账号或密码错误）。真实项目接入时，这里必须写你按需求权威源与源码核实后的现状描述，不得照抄示例假设。

范围外：手机验证码登录（依赖短信测试通道，另行计划）、注册、找回密码。
待确认项：无（示例）。

## Test Scenarios

### 1. 买家端密码登录

**Seed:** `tests/seed.spec.ts`

#### 1.1. 密码登录成功进入已登录态

**File:** `tests/e2e/features/buyer/auth/login-password.spec.ts`

**Steps:**
1. 打开登录页 `./login`（未登录态：本用例在无登录态上下文中执行）。
   expect: 页面显示用户名输入框（placeholder「请输入用户名」）、密码输入框（placeholder「请输入密码」）、「登 录」按钮。
2. 输入买家主账号（`accounts.buyer`）的用户名与密码，点击「登 录」。
   expect: 发出 POST /api/user/login/signin，HTTP 成功且返回体 code=0（HTTP 200 不等于业务成功）。
   expect: 页面离开登录页；localStorage 写入 token。
3. 打开需登录页面 `./member`。
   expect: 不被踢回登录页，页面显示买家主账号用户名。
4. 收尾：清除本次上下文登录态。
   expect: 种子登录态文件 `.auth/buyer.<环境名>.json` 内容不被改写。

#### 1.2. 密码错误提示失败且不写入登录态

**File:** `tests/e2e/features/buyer/auth/login-wrong-password.spec.ts`

**Steps:**
1. 打开登录页 `./login`，输入买家主账号用户名与**故意错误的密码**（错误密码由用例临时构造，不改主账号真实密码），点击「登 录」。
   expect: 登录接口返回体 code=1001，页面显示错误提示文案（以接口返回 message 为准）。
   expect: 停留在登录页，localStorage 无 token。
2. 收尾：无需清理（未产生数据）。
   注意：本场景只允许失败一次；禁止拿主账号反复试错密码（错误次数达阈值触发真人校验，污染后续用例）。