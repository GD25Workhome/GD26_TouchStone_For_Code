import { test as base, expect } from "@playwright/test";
import { authFile } from "./env";

/**
 * 按角色复用登录态的测试夹具。
 * 登录态由对应种子用例生成（seed.spec.ts → buyer，seed-admin.spec.ts → admin），
 * 按环境隔离（tests/.auth/<角色>.<环境名>.json），切环境后必须重跑种子。
 *
 * 用例写法（已登录场景）：
 *   import { test, expect } from "../../../fixtures";        // 买家端
 *   import { adminTest as test, expect } from "../../../fixtures";  // 管理后台
 * 未登录流程（登录/注册/守卫）直接从 @playwright/test 引入，不要带登录态。
 *
 * 新增角色：env/<环境名>.json 加账号键 → 写 seed.<角色>.spec.ts →
 * 这里加一行 roleTest(authFile("<角色>")) 导出 → playwright.config.ts 的
 * 对应端 testMatch 加入该种子文件。
 */
function roleTest(authPath: string) {
    return base.extend({
        storageState: async ({}, use) => {
            await use(authPath);
        }
    });
}

/** 买家端主账号（accounts.buyer）登录态 */
export const test = roleTest(authFile("buyer"));
/** 管理后台主账号（accounts.admin）登录态 */
export const adminTest = roleTest(authFile("admin"));
/** 商家端主账号（accounts.seller）登录态 */
export const sellerTest = roleTest(authFile("seller"));

export { expect };