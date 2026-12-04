/**
 * ebike-v2 大屏 · 隐患排查治理 · 浮层配置
 *
 * 「未闭环隐患列表」与「排查任务列表」两个浮层共用一个渲染组件
 * （`EbikeV2HazardTableDialog.vue`），差异全部落在本文件的配置里：
 * 统计卡、列、筛选项、角标配色、日期字段、搜索字段。这样两个列表的版式
 * 不会各写一套、互相漂移。
 *
 * 版式按两份设计稿：
 *   未闭环隐患  Figma「林业大学」节点 241:2299「Dialog - 未闭环隐患」
 *   排查任务    Figma「林业大学」节点 245:4784「Dialog - 隐患排查任务」
 *   统计卡  两张并排（高 110、底 #002C5E、描边 #004671、圆角 10）：
 *           48×48 图标 + 名称 + 24px 数值 + 单位；右侧 84px 环形图 + 图例
 *   工具条  排查任务：下拉（177）→ 搜索（283）→ 日期区间（380）→ 查询 …… 批量导出
 *           未闭环隐患：搜索（283）→ 下拉（177）→ 日期区间（380）→ 查询 …… 批量导出
 *   表格    表头底 #013E79、文字 16px #D4E3FF；数据行 12px 内距、底边线 #0C3464
 *   分页条  每页显示 + 共 N 条数据；上一页 / 页码 / 下一页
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
  type HazardTask,
  type HazardTaskStatus,
} from './hazard-data'
import cardIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-card-open.svg'

// ============================================================
// 类型
// ============================================================

/**
 * 浮层版式变体。
 *
 * 两个浮层共用一个渲染组件，但设计稿是两份：
 *   - hazard 未闭环隐患（#241:2299）
 *   - task   排查任务（#245:4784）
 * 差异（工具条控件顺序、胶囊字号与中性色、行高、图例行高、卡片数值色、
 * 日期区间图标）都挂在组件的 `.is-task` 变体上，不写进共用样式，
 * 免得改一处两个弹窗一起变。
 */
export type HazardDialogVariant = 'hazard' | 'task'

/** 统计卡图例 / 环形图的一段 */
export interface HazardDialogCardSegment {
  /** 段名（一般 / 重大 / 已完成 …） */
  label: string
  /** 占比 0~1 */
  ratio: number
  /** 图例色块与环形图分段共用同一个色 */
  color: string
  /**
   * 图例右侧显示的「数量」；不给就显示占比百分比。
   *
   * 排查任务弹窗（设计稿 #245:4801）的第一张卡图例右侧是数量（已完成 12 /
   * 未完成 25），第二张卡是占比（12.5%）—— 两种都在设计稿里出现过，所以由
   * 配置决定，不是组件里写死一种。
   */
  count?: number
}

/** 顶部统计卡（设计稿「单个指标总分占比」） */
export interface HazardDialogCard {
  key: string
  /** 指标名 */
  label: string
  /** 数值 */
  value: string
  /** 数值后的单位 */
  unit: string
  /** 48×48 图标 */
  icon: string
  /** 环形图分段 + 图例（两段） */
  segments: HazardDialogCardSegment[]
}

/** 表格列 */
export interface HazardDialogColumn {
  /** 列 key，对应行对象的字段；操作列用 `__action` */
  key: string
  /** 表头文案 */
  label: string
  /** 固定宽（设计稿 px）；不给则自适应填满剩余宽度 */
  width?: number
  /**
   * 最小宽（px，不随视口缩放）。
   *
   * 字号有 10px 下限，列宽却继续按视口缩 —— 视口一窄（1920 → 1440），
   * 10px 的胶囊文字装不进缩到 73px 的列里就被截断。给了这个值就按
   * `max(缩放宽, minWidth)` 排，保住胶囊文案。
   */
  minWidth?: number
  /**
   * 单元格类型：
   *   - text   普通文字
   *   - pill   胶囊角标（等级 / 状态）
   *   - action 操作列（22×22 图标按钮）
   */
  type?: 'text' | 'pill' | 'action'
  /** 对齐：默认左对齐，操作列居中 */
  align?: 'left' | 'center'
  /** 文字层级：primary #A9C9EA（默认）/ secondary #93AFCC */
  tone?: 'primary' | 'secondary'
}

/** 筛选维度 */
export interface HazardDialogFilter {
  /** 维度 key */
  key: string
  /** 维度名（用于 aria-label） */
  label: string
  /** 「全部」项文案 */
  options: string[]
  /** 「全部」项文案（= options[0]，显式写出来便于阅读） */
  allLabel: string
}

// ============================================================
// 配色（设计稿 241:2299）
// ============================================================

/**
 * 等级角标：一般 #FFA600、重大 #E5523F —— 照设计稿分色。
 *
 * 项目此前的口径是「等级角标一律红」（2026-11-02），本弹窗按用户
 * 2026-12-04 的决定改回设计稿的分色；只作用于本弹窗的等级 / 状态胶囊，
 * 不改动卡片与其它页面的角标。
 */
const LEVEL_COLOR = {
  general: '#FFA600',
  major: '#E5523F',
} as const

/** 异常状态胶囊（超期未整改 / 已驳回 / 逾期完成 / 预期未完成） */
const STATUS_ABNORMAL_COLOR = '#E5523F'

/**
 * 统计卡图例与环形图配色。
 *
 * 设计稿图例色块：一般 #3DD1E2、重大 #4CAF50。
 * 设计稿环形图底环是 #3678E3，与它自己的图例色块不一致 —— 这里统一取
 * 图例色，让图例与环上的分段同色（否则「图例说青、环上是蓝」）。
 */
const SEGMENT_COLOR = {
  normal: '#3DD1E2',
  second: '#4CAF50',
  /** 排查任务卡用：完成类走青、需关注走橙、异常走红 */
  warn: '#FFA600',
  danger: '#E5523F',
} as const

/** 未闭环隐患：等级 + 异常状态的胶囊配色（值 → 语义色） */
export const HAZARD_BADGE_COLORS: Record<string, string> = {
  一般: LEVEL_COLOR.general,
  重大: LEVEL_COLOR.major,
  [HAZARD_STATUS_LABEL.overdue]: STATUS_ABNORMAL_COLOR,
  [HAZARD_STATUS_LABEL.rejected]: STATUS_ABNORMAL_COLOR,
}

/** 排查任务：异常状态的胶囊配色 */
export const TASK_BADGE_COLORS: Record<string, string> = {
  [TASK_STATUS_LABEL.overdue]: STATUS_ABNORMAL_COLOR,
  [TASK_STATUS_LABEL.missed]: STATUS_ABNORMAL_COLOR,
}

/** 操作列的占位 key（行对象里没有这个字段） */
export const ACTION_COLUMN_KEY = '__action'

// ============================================================
// 未闭环隐患列表
// ============================================================

/**
 * 未闭环隐患的列集：照设计稿收敛 —— 去掉「隐患编号」「上报人」，加「操作」。
 * 发现时间列不给固定宽，填满剩余宽度（设计稿里它就是自适应那一列）。
 */
export const HAZARD_LIST_COLUMNS: HazardDialogColumn[] = [
  { key: 'level', label: '隐患等级', width: 98, type: 'pill' },
  { key: 'summary', label: '隐患描述', width: 284 },
  { key: 'location', label: '隐患位置', width: 284, tone: 'secondary' },
  { key: 'status', label: '整改状态', width: 98, minWidth: 84, type: 'pill' },
  { key: 'foundAt', label: '发现时间' },
  { key: 'owner', label: '责任人', width: 156, tone: 'secondary' },
  { key: 'dueAt', label: '整改期限', width: 130 },
  { key: ACTION_COLUMN_KEY, label: '操作', width: 76, type: 'action', align: 'center' },
]

/** 未闭环隐患的筛选项：设计稿只留一个「全部等级」下拉 */
export const HAZARD_LIST_FILTERS: HazardDialogFilter[] = [
  {
    key: 'level',
    label: '等级',
    allLabel: '全部等级',
    options: ['全部等级', '一般', '重大'],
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

/** 日期区间筛的是哪一列 */
export const HAZARD_DATE_FIELD = 'foundAt'

/** 搜索框（占位「描述/位置」）命中哪些列 */
export const HAZARD_SEARCH_FIELDS = ['summary', 'location']

/** 未闭环隐患的统计卡：未闭环总数 / 超期未整改数，各带等级占比 */
export function hazardListCards(): HazardDialogCard[] {
  const open = HAZARDS.filter(isOpenHazard)
  const overdue = open.filter((h) => h.status === 'overdue')
  return [
    {
      key: 'open',
      label: '未闭环隐患',
      value: String(open.length),
      unit: '件',
      icon: cardIcon,
      segments: levelSegments(open),
    },
    {
      key: 'overdue',
      label: '超期未整改',
      value: String(overdue.length),
      unit: '件',
      icon: cardIcon,
      segments: levelSegments(overdue),
    },
  ]
}

/** 按等级切两段（一般 / 重大），占比由表统计得出 */
function levelSegments(list: BigscreenHazard[]): HazardDialogCardSegment[] {
  const total = list.length
  const general = list.filter((h) => h.level === 'general').length
  const major = total - general
  return [
    { label: '一般', ratio: total ? general / total : 0, color: SEGMENT_COLOR.normal },
    { label: '重大', ratio: total ? major / total : 0, color: SEGMENT_COLOR.second },
  ]
}

// ============================================================
// 排查任务列表
// ============================================================

/**
 * 排查任务的列集：照设计稿 #245:4896 收敛 —— 状态列前置，
 * 去掉设计稿没有的「任务编号」「责任区域」「实际完成时间」。
 *
 * 列宽照设计稿：任务状态 98 / 任务名称 284 / 所属排查计划 284 / 责任人 156 /
 * 关联隐患 130 / 操作 76，「计划完成时间」是设计稿里自适应那一列（fill）。
 * 合计固定列 1028，内容区 1305，剩余 277px 给时间戳，任务表不再横向溢出。
 */
export const TASK_LIST_COLUMNS: HazardDialogColumn[] = [
  { key: 'status', label: '任务状态', width: 98, minWidth: 84, type: 'pill' },
  { key: 'name', label: '任务名称', width: 284, tone: 'secondary' },
  { key: 'plan', label: '所属排查计划', width: 284, tone: 'secondary' },
  { key: 'owner', label: '责任人', width: 156, tone: 'secondary' },
  { key: 'planDueAt', label: '计划完成时间' },
  { key: 'hazardCount', label: '关联隐患', width: 130 },
  { key: ACTION_COLUMN_KEY, label: '操作', width: 76, type: 'action', align: 'center' },
]

/** 排查任务的筛选项：设计稿只留一个下拉，这里取「任务状态」 */
export const TASK_LIST_FILTERS: HazardDialogFilter[] = [
  {
    key: 'status',
    label: '任务状态',
    allLabel: '全部状态',
    options: ['全部状态', ...uniqueTaskStatuses()],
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

/** 日期区间筛的是哪一列 */
export const TASK_DATE_FIELD = 'planDueAt'

/** 搜索框（占位「任务名称/计划名称」）命中哪些列 —— 照设计稿 #245:4870 */
export const TASK_SEARCH_FIELDS = ['name', 'plan']

/**
 * 排查任务的统计卡。
 *
 * 指标口径仍由 mock 数据统计得出（`TASKS`），设计稿 #245:4801 的示例值
 * （「本月任务完成率 98.3」「发现隐患数 12」）只是版式示意，不改数据源。
 *
 * 图例右侧按设计稿分两种：卡 1 给数量（已完成 / 未完成 各多少个），
 * 卡 2 给占比（逾期完成 / 预期未完成）。
 *
 * 卡 1 配色照设计稿 #245:4825 / #245:4829：已完成 #3DD1E2、未完成 #4CAF50
 * （图例色块与环形图分段共用同一个色）。
 * 卡 2 不套设计稿的青 / 绿 —— 设计稿那张卡的图例是隐患等级（一般 / 重大），
 * mock 这张卡的口径是逾期完成 / 预期未完成，沿用已确认的异常语义配色
 * （橙 / 红），与表格里这两个状态的红色胶囊保持一致。
 */
export function taskListCards(): HazardDialogCard[] {
  const total = TASKS.length
  const done = TASKS.filter((t) => t.status === 'done' || t.status === 'overdue').length
  const undone = total - done
  const late = TASKS.filter((t) => t.status === 'overdue').length
  const missed = TASKS.filter((t) => t.status === 'missed').length
  const lateTotal = late + missed
  return [
    {
      key: 'total',
      label: '本月排查任务',
      value: String(total),
      unit: '个',
      icon: cardIcon,
      segments: [
        { label: '已完成', ratio: total ? done / total : 0, color: SEGMENT_COLOR.normal, count: done },
        { label: '未完成', ratio: total ? undone / total : 0, color: SEGMENT_COLOR.second, count: undone },
      ],
    },
    {
      key: 'late',
      label: '逾期未完成',
      value: String(lateTotal),
      unit: '个',
      icon: cardIcon,
      segments: [
        { label: '逾期完成', ratio: lateTotal ? late / lateTotal : 0, color: SEGMENT_COLOR.warn },
        { label: '预期未完成', ratio: lateTotal ? missed / lateTotal : 0, color: SEGMENT_COLOR.danger },
      ],
    },
  ]
}

// ============================================================
// 工具
// ============================================================

/** 表里实际出现过的任务状态 */
export function uniqueTaskStatuses(): string[] {
  const order: HazardTaskStatus[] = ['pending', 'running', 'done', 'overdue', 'missed', 'cancelled']
  const used = new Set(TASKS.map((t) => t.status))
  return order.filter((s) => used.has(s)).map((s) => TASK_STATUS_LABEL[s])
}
