// spec: tests/specs/登录注册/01-买家端密码登录.md
// seed: tests/seed.spec.ts
// 黄金样板（已脱敏）：示例商城买家端密码登录。选择器与接口路径仅演示写法。
// 本用例验证「登录」本身，必须在无登录态上下文执行：直接从 @playwright/test 引入，
// 不要从 fixtures.ts 引入带登录态的 test。
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { accounts, authFile } from "../../../../env";

test.describe("买家端密码登录", { tag: ["@flow:auth", "@end:buyer"] }, () => {
    test("1.1 密码登录成功进入已登录态", async ({ page }) => {
        const authStateBefore = fs.readFileSync(authFile("buyer"), "utf8");

        // 1. 打开登录页 ./login（未登录态：本用例在无登录态上下文中执行）。
        await page.goto("./login");

        // expect: 页面显示用户名输入框、密码输入框、「登 录」按钮
        const usernameInput = page.getByPlaceholder("请输入用户名");
        const passwordInput = page.getByPlaceholder("请输入密码");
        await expect(usernameInput).toBeVisible();
        await expect(passwordInput).toBeVisible();
        await expect(page.getByRole("button", { name: /登\s*录/ })).toBeVisible();

        // 2. 输入买家主账号（accounts.buyer）的用户名与密码，点击「登 录」。
        await usernameInput.fill(accounts.buyer.username);
        await passwordInput.fill(accounts.buyer.password);
        const [signinResponse] = await Promise.all([
            page.waitForResponse(
                (response) => response.url().includes("/api/user/login/signin") && response.request().method() === "POST",
                { timeout: 20_000 }
            ),
            page.getByRole("button", { name: /登\s*录/ }).click()
        ]);

        // expect: HTTP 成功且返回体 code=0（HTTP 200 不等于业务成功）
        expect(signinResponse.ok()).toBeTruthy();
        expect((await signinResponse.json()).code, "登录接口业务码应为成功值").toBe(0);

        // expect: 页面离开登录页；localStorage 写入 token
        await expect(page).not.toHaveURL(/\/login/);
        await expect
            .poll(async () => page.evaluate(() => localStorage.getItem("token")), { timeout: 15_000 })
            .toBeTruthy();

        // 3. 打开需登录页面 ./member。
        await page.goto("./member");

        // expect: 不被踢回登录页，页面显示买家主账号用户名
        await expect(page).not.toHaveURL(/\/login/);
        await expect(page.getByText(accounts.buyer.username, { exact: true })).toBeVisible();

        // 4. 收尾：清除本次上下文登录态。
        await page.evaluate(() => localStorage.removeItem("token"));

        // expect: 种子登录态文件不被改写
        expect(fs.readFileSync(authFile("buyer"), "utf8")).toBe(authStateBefore);
    });
});