/**
 * 软件版本号 — 全局唯一事实源
 *
 * v0.98.87 由 git 历史推导：
 *   MAJOR  0   — 0.x 阶段，破坏性变更由 MINOR 承载
 *   MINOR  98  — feat 且引入新业务代码文件的提交数（.ts/.vue 与脚本）
 *   PATCH  87  — fix 类提交数
 *
 * 本次 MINOR +1 来源：feat(登录) 短信验证码登录 ——
 * 登录页接入真实短信验证码：后端新增 sms.service（阿里云 dysmsapi 下发 + 一次性校验 +
 * 发送频控/失败次数上限）与 SmsVerificationCode 表，前端 /auth/sms-code 与
 * /auth/login-by-code 替换掉原先的模拟发送与「验证码当密码」占位逻辑。
 *
 * 发布时同步更新本文件，并打同名 git tag。
 */
export const APP_VERSION = '0.98.87'

/** 展示用版本标识，如 v0.53.59 */
export const APP_VERSION_LABEL = `v${APP_VERSION}`
