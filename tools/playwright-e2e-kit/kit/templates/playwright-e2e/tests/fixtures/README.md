# 夹具工具箱（fixtures/）

本目录放**造数工厂、接口客户端、输入辅助**，不放测试用例。用例在 `e2e/`，计划
在 `specs/`。模板自带 `unique.ts`（唯一手机号/密码/后缀生成器），其余按项目需要建。

## 写法模式（从生产项目提炼，照此扩展）

### 1. 数据工厂（dataFactory.ts）

职责：临时账号注册、业务单据造数、跑完清理。要点：

- 地址从 `../env` 的 `services` 取，账号从 `accounts` 取，**不写死**；
- 临时值用 `unique.ts` 唯一生成，不占用主账号；
- 清理走**业务接口**（如管理端删除接口），禁止直接改数据库；
- 每个造数函数配对一个清理函数，用例里 `try/finally` 保证收尾；
- 涉及全局开关：读原值 → 改 → `finally` 还原。

骨架：

```ts
import { accounts, services } from "../env";
import { generateUniqueMobile, generateTempPassword } from "./unique";

async function fetchJson(url: string, init: RequestInit = {}): Promise<any> {
    const response = await fetch(url, {
        ...init,
        headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }
    });
    if (!response.ok) throw new Error(`请求失败(${response.status}): ${url}`);
    return response.json();
}

// TODO: 按项目接口实现 registerTempAccount / createTestRecord / cleanup...
// 业务成功码断言放调用方（用例或工厂内 throw），HTTP 200 不代表业务成功。
```

### 2. 接口客户端（按端建，如 adminClient.ts）

管理端/买家端登录取 token 的封装：登录接口返回体业务码成功才返回 token；
失败直接 throw 并带返回体 message，不静默回退。token 只在内存传递，不落盘。

### 3. 验证码辅助（captcha.ts，按需）

滑块/拼图类真人校验的辅助：从验证码接口返回的原图与拼图计算偏移、按前端同口径
生成校验参数、界面拖动。**这是项目强相关的实现**，模板不提供现成代码；需要时
参考你项目验证码组件的前端源码口径实现，并在计划里标明依赖。

### 4. 输入辅助（按前端框架建，如 uniH5.ts）

自定义输入组件（如 uni-app 的 uni-input）直接 `fill` 可能不触发框架双向绑定，
需要封装「聚焦 → 逐字输入 → 失焦」或触发框架事件的辅助函数，用例统一调用。

## 边界

- 夹具是共享文件：生成子智能体**禁止修改**本目录（见 `/e2e-gen` 派单模板），
  缺口写进回报由调度器统一处理；
- 真实短信、扫码、第三方支付等外部依赖，夹具解决不了，需要项目提供测试通道
  （固定验证码、测试开关等），并在测试计划的前置依赖里写明。