/**
 * 唯一值生成器（纯函数，无业务依赖）：临时账号与造数唯一后缀的基础工具。
 *
 * 口径（见 tests/AGENTS.md 硬规则 4、14）：
 * - 注册 / 找回密码 / 失败登录等用例一律用这里唯一生成的值，不占用主账号；
 * - 造数名称带唯一后缀，跑完清理/还原；
 * - 禁止拿主账号反复试错密码（会触发真人校验污染后续用例）。
 */

let uniqueSequence = 0;

/** 生成唯一 11 位大陆手机号形状字符串（139 + 6 位毫秒时间 + 2 位递增序号，同毫秒内多次调用也不重复）。
 *  注意：这是测试造数用的号码形状，不是真实可用手机号；短信类场景需要项目提供测试通道。 */
export function generateUniqueMobile(): string {
    const sequence = uniqueSequence % 100;
    uniqueSequence += 1;
    const timePart = String(Date.now() % 1000000).padStart(6, "0");
    return `139${timePart}${String(sequence).padStart(2, "0")}`;
}

/** 生成满足常见密码规则的临时密码（6-20 位，含字母与数字，非纯数字/字母/符号）。
 *  项目密码规则不同时按实际调整。 */
export function generateTempPassword(): string {
    const randomPart = String(Math.floor(Math.random() * 900) + 100);
    return `Tmp${randomPart}Zm`;
}

/** 生成唯一后缀（毫秒时间 + 递增序号），用于店名、标题等造数字段防唯一约束冲突。 */
export function uniqueSuffix(): string {
    const sequence = uniqueSequence % 100;
    uniqueSequence += 1;
    return `${Date.now() % 1000000}${String(sequence).padStart(2, "0")}`;
}