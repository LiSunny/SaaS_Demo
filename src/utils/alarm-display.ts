/**
 * alarm-display.ts — 告警相关的展示口径（列表页与详情页共用同一份）
 *
 * 同一功能在多处出现时用同一份实现，避免样式与文案漂移。
 */

/** 等级 → 样式类名（紧急/重大 高亮，重要 次高亮，其余中性） */
export function alarmLevelClass(level: string): string {
  if (level === '紧急' || level === '重大') return 'lv lv-high'
  if (level === '重要') return 'lv lv-mid'
  return 'lv'
}

/** 设备状态 → 样式类名 */
export function deviceStatusClass(status: string): string {
  if (status === '在线') return 'ds ds-on'
  if (status === '离线') return 'ds ds-off'
  return 'ds ds-fault'
}

/**
 * 时间格式化
 *
 * @param t 原始时间串（ISO / 'YYYY-MM-DD HH:mm:ss'）
 * @param dateOnly 只保留日期
 * @param withSecond 保留到秒
 */
export function fmtTime(t?: string | null, dateOnly = false, withSecond = false): string {
  if (!t) return '—'
  const s = t.replace('T', ' ').slice(0, dateOnly ? 10 : withSecond ? 19 : 16)
  return s
}
