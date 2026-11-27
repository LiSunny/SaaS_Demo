/**
 * 软件版本号 — 全局唯一事实源
 *
 * v0.96.87 由 git 历史推导：
 *   MAJOR  0   — 0.x 阶段，破坏性变更由 MINOR 承载
 *   MINOR  96  — feat 且引入新业务代码文件的提交数（.ts/.vue 与脚本）
 *   PATCH  87  — fix 类提交数
 *
 * 本次 MINOR +1 来源：feat(告警管理) ——
 * 打通「告警触发页 → SSE 推送 → 大屏警情弹窗」闭环（服务端广播 + 前端订阅 + 按 id 拉详情）；
 * /test-data 页新增二维码入口（地址全自动生成：本地局域网 IPv4，正式环境当前域名），
 * 窄屏自动切移动布局，卡片进独立告警详情页、推送入口放在详情页。
 *
 * 发布时同步更新本文件，并打同名 git tag。
 */
export const APP_VERSION = '0.96.87'

/** 展示用版本标识，如 v0.53.59 */
export const APP_VERSION_LABEL = `v${APP_VERSION}`
