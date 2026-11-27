/**
 * 软件版本号 — 全局唯一事实源
 *
 * v0.95.87 由 git 历史推导：
 *   MAJOR  0   — 0.x 阶段，破坏性变更由 MINOR 承载
 *   MINOR  95  — feat 且引入新业务代码文件的提交数（.ts/.vue 与脚本）
 *   PATCH  87  — fix 类提交数
 *
 * 本次 MINOR +1 来源：feat(语音终端) ——
 * 新增浏览器端语音终端页（/voice）与语音通话浮层（与 /agent 复用同一套语音组件），
 * 语音识别时机判断与识别文本整理抽为 speech-text 工具 + 校验脚本。
 * （上一提交 feat(大屏) 隐患排查治理子页面的 MINOR +1 尚未记入本次一并补齐）
 *
 * 发布时同步更新本文件，并打同名 git tag。
 */
export const APP_VERSION = '0.95.87'

/** 展示用版本标识，如 v0.53.59 */
export const APP_VERSION_LABEL = `v${APP_VERSION}`
