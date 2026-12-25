import fs from "node:fs";
import path from "node:path";

/**
 * 环境清单加载器（多环境切换的唯一真相）
 *
 * 为什么用文件而不是只用 shell 环境变量：
 *   命令行跑用例与子智能体用的 playwright-test 服务（由 OpenCode 拉起的常驻进程）
 *   必须读到同一份环境选择。MCP 进程的环境变量在启动时就固定了，
 *   只在 shell 里 export 不会让它跟着切；落在文件里两边才一致。
 *   改完 active.json 需要 /reload 重启 MCP 服务，子智能体才会走新环境。
 *
 * 优先级：shell 环境变量 > tests/env/<当前环境>.json > 配置里的字面量兜底。
 *
 * 用法：
 *   import { services, accounts, account, authFile, envName, scale } from "./env";
 *
 * 模板默认只要求 buyer / admin 两个角色账号；项目新增角色时：
 *   1. 在 env/<环境名>.json 的 accounts 里加键；
 *   2. 如需强制校验，把键名加进下方 REQUIRED_ROLES；
 *   3. 在 fixtures.ts 里加对应角色的 test 导出。
 */

/** 各端入口地址。base 一律以斜杠结尾，用例里用相对路径 "./xxx" 拼接。 */
export interface ServiceUrls {
    /** 管理后台界面 */
    admin: string;
    /** 管理端接口，用例路径按项目实际前缀拼接 */
    adminApi: string;
    /** 买家端界面（如 H5） */
    h5: string;
    /** 买家端接口 */
    api: string;
    /** 商家端界面（可选） */
    seller?: string;
    /** PC 端界面（可选） */
    pc?: string;
    /** 项目可按实际端追加键 */
    [key: string]: string | undefined;
}

export interface Account {
    username: string;
    password: string;
    /** 以下字段按角色可选：夹具需要的稳定身份信息放环境清单，不在用例写死 */
    userId?: number;
    adminId?: number;
    shopId?: number;
    shopTitle?: string;
    mobile?: string;
    /** 多组织账号绑定的店铺列表（选店页多卡片场景） */
    shops?: Array<{ shopId: number; shopTitle: string }>;
}

export interface EnvDefinition {
    name: string;
    label: string;
    services: ServiceUrls;
    accounts: Record<string, Account>;
    /** 超时倍率：外网环境延迟高，按此放大各类超时 */
    timeoutScale: number;
    /** 是否允许造数与清理（共享环境也须唯一后缀 + 跑完还原） */
    allowDestructiveData?: boolean;
    notes?: string;
    /** 项目可按需扩展其它配置块（如消息队列、数据库连接，供专用夹具使用） */
    [key: string]: unknown;
}

/** 必需角色：缺失直接报错，不静默回退。项目按实际端增删。 */
const REQUIRED_ROLES = ["buyer", "admin"] as const;

const envDir = path.join(__dirname, "env");

function readJson<T>(file: string): T | null {
    try {
        return JSON.parse(fs.readFileSync(file, "utf8")) as T;
    } catch {
        return null;
    }
}

/** 当前环境名，取自 tests/env/active.json；缺省按 local */
export const envName: string = readJson<{ env: string }>(path.join(envDir, "active.json"))?.env || "local";

const definition = readJson<EnvDefinition>(path.join(envDir, `${envName}.json`));

// 清单缺失直接抛错，不静默回退：避免「以为在测远端、其实打在本地」的假绿
if (!definition) {
    throw new Error(
        `环境清单缺失或不是合法 JSON：tests/env/${envName}.json。` +
            `请检查 tests/env/active.json 指向的环境名，或补齐该清单文件。`
    );
}

// 缺角色键直接报错，不静默 skip 或回退到其它账号
for (const role of REQUIRED_ROLES) {
    const accountDef = definition.accounts?.[role];
    if (!accountDef?.username || !accountDef?.password) {
        throw new Error(`环境清单 tests/env/${envName}.json 缺少必需账号键 accounts.${role}.username/password`);
    }
}

export const env: EnvDefinition = definition;
export const services: ServiceUrls = definition.services;
export const accounts: Record<string, Account> = definition.accounts;

/** 取角色账号，缺失直接抛错（防止静默使用 undefined） */
export function account(role: string): Account {
    const accountDef = accounts[role];
    if (!accountDef?.username || !accountDef?.password) {
        throw new Error(`环境清单 tests/env/${envName}.json 缺少账号键 accounts.${role}.username/password`);
    }
    return accountDef;
}

/**
 * 登录态按环境隔离：一个环境的 token 拿到另一个环境必然 401，不能共用一个文件。
 * 命名用扁平的 <角色>.<环境>.json（不用子目录）：全局体检脚本只扫 .auth/ 顶层的
 * .json 文件、不递归子目录，用子目录会让它误报「没有登录态」。
 */
export function authFile(role: string): string {
    return path.join(__dirname, ".auth", `${role}.${envName}.json`);
}

/** 按当前环境的超时倍率放大毫秒数 */
export function scale(ms: number): number {
    return Math.round(ms * (definition.timeoutScale || 1));
}