/**
 * 软件版本号 — 全局唯一事实源
 *
 * v0.97.87 由 git 历史推导：
 *   MAJOR  0   — 0.x 阶段，破坏性变更由 MINOR 承载
 *   MINOR  97  — feat 且引入新业务代码文件的提交数（.ts/.vue 与脚本）
 *   PATCH  87  — fix 类提交数
 *
 * 本次 MINOR +1 来源：feat(大屏告警推送) ——
 * 大屏警情弹窗改为「当前登录用户当前选中的企业」命中即弹（不再要求页面勾选推送）；
 * 弹窗组件上移到公共目录 common/，全项目大屏共用同一份组件与状态单例；
 * 触发页去掉「推送到大屏」勾选项，保存即推送，行内入口改为重推已有告警。
 *
 * 发布时同步更新本文件，并打同名 git tag。
 */
export const APP_VERSION = '0.97.87'

/** 展示用版本标识，如 v0.53.59 */
export const APP_VERSION_LABEL = `v${APP_VERSION}`
