/**
 * 软件版本号 — 全局唯一事实源
 *
 * v0.98.88 由 git 历史推导：
 *   MAJOR  0   — 0.x 阶段，破坏性变更由 MINOR 承载
 *   MINOR  98  — feat 且引入新业务代码文件的提交数（.ts/.vue 与脚本）
 *   PATCH  88  — fix 类提交数
 *
 * 本次 PATCH +1 来源：fix(登录) 修正阿里云短信 SDK 默认导入 ——
 * @alicloud/dysmsapi20170525 是 CJS 包，tsx/ESM 运行时下 default 拿到的是
 * module.exports 对象而非客户端类，new Dysmsapi() 会抛 "not a constructor"
 * （tsc 类型检查无法发现）；改为 namespace 导入后取 default.default。
 * MINOR 不变：区间内无新增业务文件的 feat 提交。
 *
 * 发布时同步更新本文件，并打同名 git tag。
 */
export const APP_VERSION = '0.98.88'

/** 展示用版本标识，如 v0.53.59 */
export const APP_VERSION_LABEL = `v${APP_VERSION}`
