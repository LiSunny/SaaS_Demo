/**
 * 软件版本号 — 全局唯一事实源
 *
 * v0.95.87 由 git 历史推导：
 *   MAJOR  0   — 0.x 阶段，破坏性变更由 MINOR 承载
 *   MINOR  95  — feat 且引入新业务代码文件的提交数（.ts/.vue 与脚本）
 *   PATCH  87  — fix 类提交数
 *
 * 本次 MINOR +1 来源：feat(大屏) 隐患排查治理子页面 ——
 * 新增隐患排查治理模块（数据层 hazard-data / 浮层配置 hazard-dialog /
 * 列表浮层 / 详情浮层），隐患数据从 fire-mock.ts 迁出独立成档。
 *
 * 发布时同步更新本文件，并打同名 git tag。
 */
export const APP_VERSION = '0.94.87'

/** 展示用版本标识，如 v0.53.59 */
export const APP_VERSION_LABEL = `v${APP_VERSION}`
