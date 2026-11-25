/**
 * ebike-v2 大屏 · 隐患排查治理 · 浮层配置
 *
 * 「未闭环隐患列表」与「排查任务列表」两个浮层共用一个渲染组件
 * （`EbikeV2HazardTableDialog.vue`），差异全部落在本文件的配置里：
 * 列、筛选项、异常值集合。这样两个列表的版式不会各写一套、互相漂移。
 *
 * 数据一律从 `hazard-data.ts` 取，本文件不存业务数据，只存"怎么展示"。
 */
import {
  HAZARDS,
  HAZARD_STATUS_LABEL,
  TASKS,
  TASK_STATUS_LABEL,
  isOpenHazard,
  type BigscreenHazard,
  type HazardStatusKey,
  type HazardTask,
  type HazardTaskStatus,
} from './hazard-data'

// ============================================================
// 类型
// ============================================================

/** 表格列 */
export interface HazardDialogColumn {
  /** 列 key，对应行对象的字段 */
  key: string
  /** 表头文案 */
  label: string
  /** 列宽占比（fr） */
  flex: number
  /** 最小宽（px）：窄视口按最小宽撑开、容器横向滚动，不压扁列 */
  minWidth: number
  /** 固定宽（px）；给了就不参与 flex 分配 */
  fixed?: number
  /**
   * 单元格类型：
   *   - text   普通文字
   *   - status 状态胶囊（异常值走异常红，其余走中性色阶）
   *   - badge  胶囊角标（等级 / 状态，统一异常红）
   */
  type?: 'text' | 'status' | 'badge'
  /**
   * 列级强制色调：给了就整列按这个色调渲染，忽略 abnormalValues。
   *
   * 隐患等级列用这个 —— 卡片上的等级角标一律是异常红（用户 2026-11-02 定：
   * 全页角标只留一个红，等级差异由角标文案承担），浮层必须与卡片一致，
   * 不能因为它是个"等级"就降级成中性色。
   */
  tone?: 'normal' | 'abnormal'
}

/** 筛选维度 */
export interface HazardDialogFilter {
  /** 维度 key */
  key: string
  /** 维度名（用于 aria-label） */
  label: string
  /** 「全部」项文案 */
  allLabel: string
  /** 可选值（含「全部」在首） */
  options: string[]
}

/** 顶部统计块 */
export interface HazardDialogStat {
  /** 指标名 */
  label: string
  /** 数值 */
  value: string
  /** 色调：normal 中性 / abnormal 异常红 */
  tone: 'normal' | 'abnormal'
}

// ============================================================
// 未闭环隐患列表
// ============================================================

/** 未闭环隐患的列集 */
export const HAZARD_LIST_COLUMNS: HazardDialogColumn[] = [
  { key: 'code', label: '隐患编号', flex: 1, minWidth: 140 },
  { key: 'level', label: '等级', flex: 0.5, minWidth: 76, type: 'badge', tone: 'abnormal' },
  { key: 'summary', label: '隐患描述', flex: 1.6, minWidth: 200 },
  { key: 'location', label: '隐患位置', flex: 1.3, minWidth: 170 },
  { key: 'status', label: '整改状态', flex: 0.8, minWidth: 100, type: 'status' },
  { key: 'reporter', label: '上报人', flex: 0.7, minWidth: 96 },
  { key: 'owner', label: '责任人', flex: 0.7, minWidth: 96 },
  { key: 'dueAt', label: '整改期限', flex: 0.9, minWidth: 116 },
  // 172：完整时间戳 "2026-11-02 15:20:00" 在 14px 下约需 148px，再加左右各 10px 内距。
  // 给窄了会被截成 "2026-11-02 15:"，而时间戳被截断正是「看不全就等于没有」。
  { key: 'foundAt', label: '发现时间', flex: 1.1, minWidth: 172 },
]

/** 未闭环隐患的筛选项 */
export const HAZARD_LIST_FILTERS: HazardDialogFilter[] = [
  {
    key: 'level',
    label: '等级',
    allLabel: '全部等级',
    options: ['全部等级', '一般', '重大'],
  },
  {
    key: 'status',
    label: '整改状态',
    allLabel: '全部状态',
    options: ['全部状态', ...uniqueStatuses()],
  },
  {
    key: 'source',
    label: '上报来源',
    allLabel: '全部来源',
    options: ['全部来源', ...uniqueValues(HAZARDS.map((h) => h.source))],
  },
  {
    key: 'owner',
    label: '责任人',
    allLabel: '全部责任人',
    options: ['全部责任人', ...uniqueValues(HAZARDS.map((h) => h.owner))],
  },
]

/** 隐患行（表格渲染用的扁平行） */
export interface HazardDialogRow extends Record<string, string> {
  /** 关联的隐患 key —— 点行开详情用 */
  hazardKey: string
}

/** 隐患 → 表格行 */
export function hazardToRow(h: BigscreenHazard): HazardDialogRow {
  return {
    hazardKey: h.key,
    code: h.code,
    level: h.level === 'major' ? '重大' : '一般',
    summary: h.summary,
    location: h.location,
    status: HAZARD_STATUS_LABEL[h.status],
    reporter: h.reporter,
    owner: h.owner,
    dueAt: h.dueAt,
    foundAt: h.foundAt,
  }
}

/** 未闭环隐患的表格行 */
export const HAZARD_LIST_ROWS: HazardDialogRow[] = HAZARDS.filter(isOpenHazard).map(hazardToRow)

/** 隐患列表的统计条 */
export function hazardListStats(): HazardDialogStat[] {
  const open = HAZARDS.filter(isOpenHazard)
  const general = open.filter((h) => h.level === 'general').length
  const major = open.filter((h) => h.level === 'major').length
  const overdue = open.filter((h) => h.status === 'overdue').length
  return [
    { label: '未闭环隐患', value: String(open.length), tone: 'abnormal' },
    { label: '一般', value: String(general), tone: 'normal' },
    { label: '重大', value: String(major), tone: 'abnormal' },
    { label: '超期未整改', value: String(overdue), tone: 'abnormal' },
  ]
}

/** 隐患列表里按"异常红"着色的状态值 */
export const HAZARD_ABNORMAL_STATUSES: string[] = [
  HAZARD_STATUS_LABEL.overdue,
  HAZARD_STATUS_LABEL.rejected,
]

// ============================================================
// 排查任务列表
// ============================================================

/** 排查任务的列集 */
export const TASK_LIST_COLUMNS: HazardDialogColumn[] = [
  { key: 'code', label: '任务编号', flex: 1.1, minWidth: 150 },
  { key: 'name', label: '任务名称', flex: 1.7, minWidth: 210 },
  { key: 'plan', label: '所属排查计划', flex: 1.4, minWidth: 175 },
  { key: 'area', label: '责任区域', flex: 1, minWidth: 120 },
  { key: 'owner', label: '责任人', flex: 0.7, minWidth: 90 },
  { key: 'status', label: '任务状态', flex: 0.8, minWidth: 100, type: 'status' },
  // 172：完整时间戳放得下（同隐患列表的发现时间）。这列宽任务表整体会超出一屏，
  // 横向滚动是宽表的常规做法，但不能靠截断时间戳来省宽度。
  { key: 'planDueAt', label: '计划完成时间', flex: 1.1, minWidth: 172 },
  { key: 'finishedAt', label: '实际完成时间', flex: 1.1, minWidth: 172 },
  { key: 'hazardCount', label: '关联隐患', flex: 0.6, minWidth: 90 },
]

/** 排查任务的筛选项 */
export const TASK_LIST_FILTERS: HazardDialogFilter[] = [
  {
    key: 'status',
    label: '任务状态',
    allLabel: '全部状态',
    options: ['全部状态', ...uniqueTaskStatuses()],
  },
  {
    key: 'area',
    label: '责任区域',
    allLabel: '全部区域',
    options: ['全部区域', ...uniqueValues(TASKS.map((t) => t.area))],
  },
  {
    key: 'owner',
    label: '责任人',
    allLabel: '全部责任人',
    options: ['全部责任人', ...uniqueValues(TASKS.map((t) => t.owner))],
  },
  {
    key: 'plan',
    label: '排查计划',
    allLabel: '全部计划',
    options: ['全部计划', ...uniqueValues(TASKS.map((t) => t.plan))],
  },
]

/** 任务行（表格渲染用的扁平行） */
export interface TaskDialogRow extends Record<string, string> {
  /** 关联的任务 key */
  taskKey: string
}

/** 任务 → 表格行 */
export function taskToRow(t: HazardTask): TaskDialogRow {
  return {
    taskKey: t.key,
    code: t.code,
    name: t.name,
    plan: t.plan,
    area: t.area,
    owner: t.owner,
    status: TASK_STATUS_LABEL[t.status],
    planDueAt: t.planDueAt,
    finishedAt: t.finishedAt ?? '—',
    hazardCount: String(t.hazardCount),
  }
}

/** 排查任务的表格行 */
export const TASK_LIST_ROWS: TaskDialogRow[] = TASKS.map(taskToRow)

/** 任务列表的统计条 */
export function taskListStats(): HazardDialogStat[] {
  const total = TASKS.length
  const done = TASKS.filter((t) => t.status === 'done' || t.status === 'overdue').length
  const undone = total - done
  const overdue = TASKS.filter((t) => t.status === 'overdue' || t.status === 'missed').length
  return [
    { label: '本月任务', value: String(total), tone: 'normal' },
    { label: '已完成', value: String(done), tone: 'normal' },
    { label: '未完成', value: String(undone), tone: 'abnormal' },
    { label: '完成率', value: `${total > 0 ? ((done / total) * 100).toFixed(1) : '0.0'}%`, tone: 'normal' },
    { label: '逾期口径', value: String(overdue), tone: 'abnormal' },
  ]
}

/** 任务列表里按"异常红"着色的状态值 */
export const TASK_ABNORMAL_STATUSES: string[] = [
  TASK_STATUS_LABEL.overdue,
  TASK_STATUS_LABEL.missed,
]

// ============================================================
// 工具
// ============================================================

/** 去重并保持出现顺序 */
function uniqueValues(list: string[]): string[] {
  return Array.from(new Set(list))
}

/** 表里实际出现过的隐患状态（按后台 9 态顺序） */
function uniqueStatuses(): string[] {
  const order: HazardStatusKey[] = [
    'pending_audit',
    'pending_level',
    'rejected',
    'assigned',
    'rectifying',
    'overdue',
    'pending_accept',
    'pending_archive',
  ]
  const used = new Set(HAZARDS.filter(isOpenHazard).map((h) => h.status))
  return order.filter((s) => used.has(s)).map((s) => HAZARD_STATUS_LABEL[s])
}

/** 表里实际出现过的任务状态 */
function uniqueTaskStatuses(): string[] {
  const order: HazardTaskStatus[] = ['pending', 'running', 'done', 'overdue', 'missed', 'cancelled']
  const used = new Set(TASKS.map((t) => t.status))
  return order.filter((s) => used.has(s)).map((s) => TASK_STATUS_LABEL[s])
}
