import { test, expect } from "@playwright/test";
import { accounts, authFile } from "./env";

/**
 * 管理后台登录态种子（模板）：登录一次并保存登录态到 .auth/admin.<环境名>.json。
 * 由 /e2e-init 复制到项目后，必须改成该项目真实的登录页路径、表单定位与成功信号；
 * 账号从 env/<当前环境>.json 的 accounts.admin 取，不在本文件写死。
 *
 * 运行：npx playwright test --project=admin seed-admin.spec.ts
 *
 * 两个常见坑（按项目实际取舍）：
 * 1. 登录成功后还有「选择要进入的后台/店铺」一步的，必须补上点击，否则停在选店页；
 * 2. 密码错误次数达阈值会触发滑块等真人校验：不要在测试里拿主账号反复试错密码；
 *    确需处理滑块的，参考夹具工具箱的验证码辅助模式（fixtures/README.md）。
 */
test.describe("seed", { tag: ["@end:admin"] }, () => {
    test("seed：管理后台登录并保存登录态", async ({ page }) => {
        // TODO: 改成项目真实的登录页路径（相对路径 "./xxx"，base 见 env/<环境>.json 的 services.admin）
        await page.goto("./login", { waitUntil: "domcontentloaded" });

        // TODO: 改成项目真实的登录表单定位（优先语义定位器）
        await page.getByPlaceholder("TODO_用户名占位文案").fill(accounts.admin.username);
        await page.getByPlaceholder("TODO_密码占位文案").fill(accounts.admin.password);

        // TODO: 协议默认勾选的项目不要重复点击（勾两次会取消）；先判断再补勾。

        // HTTP 200 不等于业务成功：等登录接口响应，断言业务成功码。
        // TODO: 改成项目真实的登录接口路径与成功码
        const [signinResponse] = await Promise.all([
            page.waitForResponse(
                (response) => response.url().includes("TODO_登录接口路径") && response.request().method() === "POST",
                { timeout: 20_000 }
            ),
            page.getByRole("button", { name: /登\s*录/ }).click()
        ]);
        expect(signinResponse.ok()).toBeTruthy();
        expect((await signinResponse.json()).code, "登录接口业务码应为成功值").toBe(0);

        // TODO: 登录后有「选择后台/店铺」步骤的，在此补上对应点击。

        // TODO: 改成项目真实的登录成功信号（凭证键名 / 跳转后页面元素）
        await expect
            .poll(async () => page.evaluate(() => localStorage.getItem("accessToken")), { timeout: 15_000 })
            .toBeTruthy();
        await expect(page).not.toHaveURL(/\/login/);

        await page.context().storageState({ path: authFile("admin") });
    });
});