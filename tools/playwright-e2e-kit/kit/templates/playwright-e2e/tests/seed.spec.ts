import { test, expect } from "@playwright/test";
import { accounts, authFile } from "./env";

/**
 * 买家端登录态种子（模板）：登录一次并保存登录态到 .auth/buyer.<环境名>.json。
 * 由 /e2e-init 复制到项目后，必须改成该项目真实的登录页路径、表单定位与成功信号；
 * 账号从 env/<当前环境>.json 的 accounts.buyer 取，不在本文件写死。
 *
 * 运行：npx playwright test --project=buyer seed.spec.ts
 * 切环境后必须重跑，一个环境的 token 拿到另一个环境必然 401。
 */
test.describe("seed", { tag: ["@end:buyer"] }, () => {
    test("seed：买家端登录并保存登录态", async ({ page }) => {
        // TODO: 改成项目真实的登录页路径（相对路径 "./xxx"，base 见 env/<环境>.json 的 services.h5）
        await page.goto("./login", { waitUntil: "domcontentloaded" });

        // TODO: 改成项目真实的登录表单定位（优先语义定位器）
        await page.getByPlaceholder("TODO_用户名占位文案").fill(accounts.buyer.username);
        await page.getByPlaceholder("TODO_密码占位文案").fill(accounts.buyer.password);

        // TODO: 如有协议勾选/记住登录等前置步骤，在此补上。
        // 注意：storageState 只保存 cookie 与 localStorage；token 存 sessionStorage 的应用
        // 需要勾选「记住登录」之类开关让 token 落入 localStorage，否则登录态存不下来。

        // 关键一课：HTTP 200 不等于业务成功。等登录接口响应，断言业务成功码。
        // TODO: 改成项目真实的登录接口路径与成功码（下例假设返回体 { code: 0 } 为成功）
        const [signinResponse] = await Promise.all([
            page.waitForResponse(
                (response) => response.url().includes("TODO_登录接口路径") && response.request().method() === "POST",
                { timeout: 20_000 }
            ),
            page.getByRole("button", { name: /登录|确\s*认/ }).click()
        ]);
        expect(signinResponse.ok()).toBeTruthy();
        expect((await signinResponse.json()).code, "登录接口业务码应为成功值").toBe(0);

        // TODO: 改成项目真实的登录成功信号（localStorage token 键名 / 跳转后页面元素）
        await expect
            .poll(async () => page.evaluate(() => localStorage.getItem("token")), { timeout: 15_000 })
            .toBeTruthy();
        await expect(page).not.toHaveURL(/\/login/);

        await page.context().storageState({ path: authFile("buyer") });
    });
});