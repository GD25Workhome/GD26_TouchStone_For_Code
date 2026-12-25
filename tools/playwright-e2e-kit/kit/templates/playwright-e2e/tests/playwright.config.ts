import { defineConfig, devices } from "@playwright/test";
import { envName, services, scale } from "./env";

/**
 * E2E 运行器配置（playwright-e2e-kit 模板，接入时按项目实际修改）
 *
 * 多环境：地址来自 tests/env/<当前环境>.json，当前环境由 tests/env/active.json 选择。
 * 切换用 `npm run env:local`（其它环境自行加脚本）；切完要重跑种子刷新登录态，
 * 并 /reload 重启 playwright-test 服务，子智能体才会走新环境。
 *
 * 本文件不写死任何地址：services 全部来自 tests/env.ts（即 env/<当前环境>.json）。
 * 环境变量仍可用于临时覆盖（优先级：shell 环境变量 > env/<当前环境>.json）。
 * 全局体检脚本 e2e-doctor.mjs 会读取 tests/env/local.json 的 services 探活本地服务。
 *
 * project 与端目录一一对应（项目可按实际端增删）：
 * - buyer  → e2e/features/buyer/
 * - seller → e2e/features/seller/
 * - admin  → e2e/features/admin/
 * - pc     → e2e/features/pc/
 * - api    → e2e/api/
 *
 * 种子文件（seed*.spec.ts）在 tests 根目录，必须显式写进对应端的 testMatch 才会被执行。
 * 环境变量缺失不再 skip，用例直接失败（避免 CI 假绿）。
 */
const adminBase = process.env.ADMIN_BASE_URL || services.admin;
const adminApiBase = process.env.ADMIN_API_BASE_URL || services.adminApi;
const h5Base = process.env.H5_BASE_URL || services.h5;
const apiBase = process.env.API_BASE_URL || services.api;
const sellerBase = process.env.SELLER_BASE_URL || services.seller || services.h5;
const pcBase = process.env.PC_BASE_URL || services.pc || services.admin;

export default defineConfig({
    testDir: ".",
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: 1,
    timeout: scale(45_000),
    expect: { timeout: scale(10_000) },
    // 登记当前环境与管理端接口地址：报告里可见，也让体检/排查能确认打的是哪个环境
    // runId / runLabel 由 tests/scripts/run-e2e.mjs 注入，直接运行 playwright 时为空
    metadata: {
        env: envName,
        adminApiBase,
        runId: process.env.E2E_RUN_ID || "",
        runLabel: process.env.E2E_RUN_LABEL || ""
    },
    reporter: [
        ["list"],
        ["html", { outputFolder: "playwright-report", open: "never" }],
        ["json", { outputFile: "playwright-results.json" }]
    ],
    use: {
        trace: "on-first-retry",
        screenshot: "only-on-failure",
        video: "retain-on-failure",
        actionTimeout: scale(15_000),
        navigationTimeout: scale(30_000)
    },
    projects: [
        {
            name: "api",
            testMatch: /e2e\/api\/.*\.spec\.ts/,
            use: { baseURL: apiBase }
        },
        {
            name: "buyer",
            testMatch: /(e2e\/features\/buyer\/.*\.spec\.ts|seed\.spec\.ts)/,
            use: { ...devices["iPhone 15"], browserName: "chromium", baseURL: h5Base }
        },
        {
            name: "seller",
            testMatch: /(e2e\/features\/seller\/.*\.spec\.ts|seed\.seller\.spec\.ts)/,
            use: { ...devices["iPhone 15"], browserName: "chromium", baseURL: sellerBase }
        },
        {
            name: "admin",
            testMatch: /(e2e\/features\/admin\/.*\.spec\.ts|seed-admin\.spec\.ts)/,
            use: { ...devices["Desktop Chrome"], baseURL: adminBase }
        },
        {
            name: "pc",
            testMatch: /e2e\/features\/pc\/.*\.spec\.ts/,
            use: { ...devices["Desktop Chrome"], baseURL: pcBase }
        }
    ]
});