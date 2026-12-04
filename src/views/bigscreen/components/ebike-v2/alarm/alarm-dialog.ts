/**
 * ebike-v2 大屏 · 实时警情监控 · 二级列表浮层配置
 *
 * 「实时警情监控」卡（总览右列上卡）的二级页：点「更多 ›」或 4 个 KPI 卡进
 * 页内浮层，看警情全量列表。渲染组件复用隐患模块那一个
 * （`hazard/EbikeV2HazardTableDialog.vue`：统计卡 + 工具条 + 表格 + 分页），
 * 差异全部落在本文件的配置里 —— 不另写一个列表浮层，两套版式不会互相漂移。
 *
 * 为什么复用：那份组件本来就是配置驱动的（标题 / 统计卡 / 列 / 筛选项 / 行 /
 * 角标配色 / 日期列 / 搜索列都是 props），隐患与排查任务已经共用一份；
 * 警情列表再写一遍只会多一处要同步的版式。
 *
 * 数据一律从 `fire/fire-mock.ts` 的 `ALARM_ROWS` 取（与一级卡列表、警情弹窗
 * 同一份），本文件不存业务数据，只存"怎么展示"。
 *
 * 没有设计稿：Figma「林业大学」里只有「Dialog - 未闭环隐患」#241:2299 与
 * 「Dialog - 隐患排查任务」#245:4784 两份列表浮层，没有实时警情的二级页节点，
 * 因此版式照隐患浮层范式做，列集按「值班员按什么找人、按什么判性质」收敛。
 */
import { ALARM_ROWS, type AlarmRow } from '../fire/fire-mock'
import {
  ACTION_COLUMN_KEY,
  type HazardDialogCard,
  type HazardDialogColumn,
  type HazardDialogFilter,
} from '../hazard/hazard-dialog'
import cardIcon from '@/assets/bigscreen/ebike-v2/fire/alarm/kpi-warn.svg'
import titleIcon from '@/assets/bigscreen/ebike-v2/fire/alarm/row-warn.svg'

/** 浮层标题 */
export const ALARM_DIALOG_TITLE = '实时警情'

/**
 * 标题栏图标：复用一级卡的警灯原图（24×24 线性，#FF8080）。
 *
 * 隐患浮层的标题图标是写死在组件里的（隐患专用），所以本浮层通过组件的
 * `titleIcon` prop 换掉 —— 项目内没有别的警情图标可用，禁止手写 SVG。
 */
export const ALARM_DIALOG_TITLE_ICON = titleIcon

// ============================================================
// 类型
// ============================================================

/** 警情行（表格渲染用的扁平行） */
export interface AlarmDialogRow extends Record<string, string> {
  /** 关联的警情 key —— 点行开警情弹窗用 */
  alarmKey: string
}

// ============================================================
// 列集
// ============================================================

/**
 * 列集：警情类型 / 警情内容 / 告警设备 / 告警位置 / 所属系统 / 告警时间 / 操作
 *
 * 「告警时间」是自适应那一列（不给 width，填满剩余宽度）：固定列合计
 * 98 + 180 + 190 + 280 + 130 + 76 = 954，内容区 1305，剩下 351px 给时间戳，
 * 表格不会横向溢出。
 *
 * 不设「处置状态」列：Alarm 表没有任何处理时间戳（统计指标体系已记录），
 * 响应 / 处置 / 闭环率无源可算 —— 没有源就不造列。
 */
export const ALARM_LIST_COLUMNS: HazardDialogColumn[] = [
  { key: 'badge', label: '警情类型', width: 98, minWidth: 84, type: 'pill' },
  { key: 'title', label: '警情内容', width: 180 },
  { key: 'device', label: '告警设备', width: 190, tone: 'secondary' },
  { key: 'position', label: '告警位置', width: 280, tone: 'secondary' },
  { key: 'system', label: '所属系统', width: 130 },
  { key: 'time', label: '告警时间' },
  { key: ACTION_COLUMN_KEY, label: '操作', width: 76, type: 'action', align: 'center' },
]

// ============================================================
// 筛选
// ============================================================

/** 八个系统的固定顺序（与一级卡「设备状态监控」的 8 个系统同一套） */
const SYSTEM_ORDER = [
  '火灾报警',
  '消防水',
  '电气火灾',
  '气体灭火',
  '防排烟',
  '防火门',
  '应急疏散',
  '消防电源',
]

/** 表里实际出现过的系统（按固定顺序排） */
export function uniqueAlarmSystems(): string[] {
  const used = new Set(ALARM_ROWS.map((r) => r.system).filter((s): s is string => !!s))
  return SYSTEM_ORDER.filter((s) => used.has(s))
}

/**
 * 筛选项：警情类型（KPI 卡点进来时预筛的就是这一项）+ 所属系统
 *
 * 「警情类型」四个选项与一级卡 4 个 KPI 一一对应，火警即使当前 0 条也保留 ——
 * KPI 上有这一档，筛选里就该能选到（选中后是空表，与「火警 0 台」一致）。
 */
export const ALARM_LIST_FILTERS: HazardDialogFilter[] = [
  {
    key: 'badge',
    label: '警情类型',
    allLabel: '全部类型',
    options: ['全部类型', '火警', '预警', '故障', '屏蔽'],
  },
  {
    key: 'system',
    label: '所属系统',
    allLabel: '全部系统',
    options: ['全部系统', ...uniqueAlarmSystems()],
  },
]

/** KPI 卡 → 预筛的警情类型（key 与 ALARM_LIST_FILTERS 的 badge 维度一致） */
export function alarmFilterOfKpi(kpiKey: string): Record<string, string> | undefined {
  const map: Record<string, string> = { fire: '火警', warn: '预警', fault: '故障', shield: '屏蔽' }
  const badge = map[kpiKey]
  return badge ? { badge } : undefined
}

// ============================================================
// 行
// ============================================================

/** 警情 → 表格行 */
export function alarmToRow(r: AlarmRow): AlarmDialogRow {
  return {
    alarmKey: r.key,
    badge: r.badge,
    title: r.title,
    device: r.device ?? r.title,
    position: r.position ?? r.location,
    system: r.system ?? '—',
    time: r.time,
  }
}

/** 警情全量行（时间倒序，与一级卡列表同一顺序） */
export const ALARM_LIST_ROWS: AlarmDialogRow[] = ALARM_ROWS.map(alarmToRow)

/** 按 key 取回原始警情行 —— 浮层点行时用它交给警情弹窗 */
export function alarmRowOf(key: string): AlarmRow | undefined {
  return ALARM_ROWS.find((r) => r.key === key)
}

/** 日期区间筛的是哪一列 */
export const ALARM_DATE_FIELD = 'time'

/** 搜索框（占位「内容/设备/位置」）命中哪些列 */
export const ALARM_SEARCH_FIELDS = ['title', 'device', 'position']

// ============================================================
// 角标配色
// ============================================================

/**
 * 警情类型胶囊：火警 / 预警 / 故障统一异常红（`fire-common.scss` 的
 * `$fire-anomaly`，2026-11-02 定的「全页异常一个红」；设计稿审核 A2 也要求
 * 故障与预警角标统一），档位由文案承担。
 *
 * 屏蔽不给语义色、走中性胶囊：屏蔽是人为把探测器关掉不上报，不是设备出了
 * 异常 —— 一级卡给它的也是蓝色眼睛图标（#92DBFF），两处口径一致。
 */
export const ALARM_BADGE_COLORS: Record<string, string> = {
  火警: '#FF8080',
  预警: '#FF8080',
  故障: '#FF8080',
}

// ============================================================
// 统计卡
// ============================================================

/**
 * 统计卡图例与环形图配色。
 *
 * 卡 1 的三段直接取一级卡列表图标的原图色（火警 / 预警 #FF8080、故障 #FFA600、
 * 屏蔽 #92DBFF）—— 同一档位在大屏各处同一个颜色。
 * 卡 2 的两段：持续上报 #FFA600（需关注）、首次上报 #3DD1E2（中性）。
 * 橙色在两张卡里各出现一次（卡 1 是「故障」、卡 2 是「持续上报」），含义由
 * 各自图例承担，与隐患浮层两张卡复用同一套色的做法一致。
 */
const SEGMENT_COLOR = {
  alarm: '#FF8080',
  fault: '#FFA600',
  shield: '#92DBFF',
  repeat: '#FFA600',
  first: '#3DD1E2',
} as const

/**
 * 统计卡：待处置警情（件）+ 持续报警（件）
 *
 * 两张卡都是**事件**口径（单位「件」），按 `ALARM_ROWS` 统计：
 *   待处置警情 = 列表全部事件；分段 = 档位分布（火警+预警 / 故障 / 屏蔽）
 *   持续报警   = 同一台设备上报 ≥ 2 次的那些事件；分段 = 持续上报 / 首次上报
 *
 * 刻意不做「涉及设备 N 台」卡：一级卡 4 个 KPI 是**点位状态数**（台），
 * 与事件（件）不同源、当前数字也不相等（KPI 是手写演示值），放一张设备台数卡
 * 会让两个页面的数字被拿来对比。要不要把 KPI 改成由同一份设备数据推导，
 * 属于口径变更，需要单独定 —— 见交付说明。
 */
export function alarmListCards(): HazardDialogCard[] {
  const rows = ALARM_LIST_ROWS
  const total = rows.length

  const alarm = rows.filter((r) => r.badge === '火警' || r.badge === '预警').length
  const fault = rows.filter((r) => r.badge === '故障').length
  const shield = total - alarm - fault

  const byDevice = new Map<string, number>()
  for (const r of rows) byDevice.set(r.device, (byDevice.get(r.device) ?? 0) + 1)
  const repeat = rows.filter((r) => (byDevice.get(r.device) ?? 0) >= 2).length
  const first = total - repeat

  const ratio = (n: number) => (total ? n / total : 0)

  return [
    {
      key: 'pending',
      label: '待处置警情',
      value: String(total),
      unit: '件',
      icon: cardIcon,
      segments: [
        { label: '火警/预警', ratio: ratio(alarm), color: SEGMENT_COLOR.alarm, count: alarm },
        { label: '故障', ratio: ratio(fault), color: SEGMENT_COLOR.fault, count: fault },
        { label: '屏蔽', ratio: ratio(shield), color: SEGMENT_COLOR.shield, count: shield },
      ],
    },
    {
      key: 'repeat',
      label: '持续报警',
      value: String(repeat),
      unit: '件',
      icon: cardIcon,
      segments: [
        { label: '持续上报', ratio: ratio(repeat), color: SEGMENT_COLOR.repeat, count: repeat },
        { label: '首次上报', ratio: ratio(first), color: SEGMENT_COLOR.first, count: first },
      ],
    },
  ]
}
