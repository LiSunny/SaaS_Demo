/**
 * ebike-v2 大屏 · 隐患排查治理 · 演示数据
 *
 * 本文件是「隐患排查治理」在大屏上的唯一数据源：卡片汇总、未闭环隐患列表、
 * （后续）排查任务浮层与隐患详情浮层都读这一份，避免同一个业务对象在大屏里
 * 出现两套口径两套数字。
 *
 * 与后台隐患台账（`src/types/hazard.ts`）的关系：
 *   - 字段名与状态机对齐后台 9 态，将来接真接口时只换数据文件、不动组件。
 *   - 数据本身是演示值。后台台账种子挂在 enterprise 1，大屏演示账号属
 *     enterprise 2，`applyScope` 过滤后取不到数，所以这轮不接 store。
 *
 * 汇总数字一律由表统计得出，不手写百分比：
 *   - 「本月排查任务」= 任务表按状态口径分「完成 / 未完成」
 *   - 「未闭环隐患」= 隐患表中状态 ≠ 已闭环 的条数，按等级分「一般 / 重大」
 *   改数据即改汇总，不存在"改了表、汇总还是旧值"的假数。
 */
import { seedOf, rngOf, pickOf } from '../seeded-random'

// ============================================================
// 类型
// ============================================================

/** 隐患等级：一般 / 重大（与后台隐患台账 `HazardLevel` 同名同义） */
export type HazardLevelKey = 'general' | 'major'

/**
 * 隐患状态：沿用后台隐患台账的 9 态（`src/types/hazard.ts` 的 `HazardStatus`）。
 *
 * 大屏只用到未闭环的 7 态；`closed` 保留在类型里，是为了让「未闭环」的判定
 * 写成 `status !== 'closed'` 而不是枚举白名单 —— 后台加新状态时不会被漏掉。
 */
export type HazardStatusKey =
  | 'pending_audit'   // 待审核
  | 'pending_level'   // 待定级
  | 'rejected'        // 已驳回
  | 'assigned'        // 已分派
  | 'rectifying'      // 整改中
  | 'overdue'         // 超期未整改
  | 'pending_accept'  // 待验收
  | 'pending_archive' // 待销号
  | 'closed'          // 已闭环

/** 隐患状态中文（ⓘ 提示、详情浮层共用一份） */
export const HAZARD_STATUS_LABEL: Record<HazardStatusKey, string> = {
  pending_audit: '待审核',
  pending_level: '待定级',
  rejected: '已驳回',
  assigned: '已分派',
  rectifying: '整改中',
  overdue: '超期未整改',
  pending_accept: '待验收',
  pending_archive: '待销号',
  closed: '已闭环',
}

/** 流转时间线的一个节点 */
export interface HazardTimelineNode {
  /** 节点名：隐患上报 / 审核定级 / 分派责任人 / 现场整改 / 整改验收 / 销号闭环 */
  label: string
  /** 进入该节点的时间 */
  startedAt: string
  /** 完成该节点的时间；未到达该节点时为空 */
  finishedAt?: string
  /** 操作人 */
  operator: string
  /** 是否为当前停留的节点 */
  current?: boolean
}

/** 一条隐患（列表行 + 详情共用一条记录） */
export interface BigscreenHazard {
  key: string
  /** 业务编码 HZ-YYYYMMDD-XXXX */
  code: string
  level: HazardLevelKey
  /** 隐患类型（多标签） */
  types: string[]
  status: HazardStatusKey
  /** 发现时间 YYYY-MM-DD HH:mm:ss */
  foundAt: string
  /** 位置：区域 + 点位 */
  location: string
  /** 上报人 */
  reporter: string
  /** 上报来源 */
  source: string
  /** 责任人 */
  owner: string
  /** 整改期限 YYYY-MM-DD */
  dueAt: string
  /** 是否挂牌 */
  flagged: boolean
  /** 隐患描述 */
  description: string
  /** 短标题（卡片列表用） */
  summary: string
  /** 整改措施 */
  rectification?: string
  /** 验收意见 */
  acceptanceConclusion?: string
  /** 验收人 */
  acceptanceBy?: string
  /** 闭环时间 */
  closedAt?: string
  /** 现场照片；演示数据暂无真实取证照片，详情浮层按「暂无现场照片」占位 */
  photos: string[]
  /** 流转时间线 */
  timeline: HazardTimelineNode[]
}

// ============================================================
// ② 未闭环隐患表（手写）
// ============================================================

/**
 * 时间线节点构造器：少写一堆重复字段。
 *
 * @param label 节点名
 * @param startedAt 进入时间
 * @param finishedAt 完成时间；未完成传 undefined
 * @param operator 操作人
 * @param current 是否为当前节点
 */
function tl(
  label: string,
  startedAt: string,
  finishedAt: string | undefined,
  operator: string,
  current = false,
): HazardTimelineNode {
  return { label, startedAt, finishedAt, operator, current }
}

/**
 * 未闭环隐患表：12 条，手写。
 *
 * 为什么手写不用生成：隐患详情浮层要展示整改措施、验收意见、流转时间线，
 * 这些内容生成出来没有业务含义，一眼假。手写 12 条能覆盖到 9 态里的 7 个
 * 未闭环状态，详情浮层的各种分支都有真实样本可看。
 *
 * 排序：按 foundAt 倒序（与卡片列表「最近」的取法一致）。
 * 前 5 条沿用设计稿 80:4573 列表的原文，卡片只显示前 4 条，视觉不变。
 */
export const HAZARDS: BigscreenHazard[] = [
  {
    key: 'h-20261102-01',
    code: 'HZ-20261102-0001',
    level: 'general',
    types: ['灭火器', '压力异常'],
    status: 'pending_accept',
    foundAt: '2026-11-02 15:20:00',
    location: '第一食堂 大厅东侧',
    reporter: '巡查员 张斌',
    source: '日常巡查',
    owner: '王志豪',
    dueAt: '2026-11-06',
    flagged: false,
    description: '员工食堂大厅东侧 2kg 干粉灭火器压力表指针处于红区，压力不足，随时可能失效。',
    summary: '灭火器压力表指针在红区',
    rectification: '已联系维保单位更换同型号 2kg 干粉灭火器，并完成压力复核。',
    acceptanceConclusion: '现场复核新灭火器压力表指针位于绿区，铅封完好。',
    acceptanceBy: '安全员 李阳',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-11-02 15:20:00', '2026-11-02 15:24:00', '巡查员 张斌'),
      tl('审核定级', '2026-11-02 15:24:00', '2026-11-02 16:05:00', '安全员 李阳'),
      tl('分派责任人', '2026-11-02 16:05:00', '2026-11-02 16:20:00', '主管 王建国'),
      tl('现场整改', '2026-11-03 09:10:00', '2026-11-04 15:30:00', '维保员 周师傅'),
      tl('整改验收', '2026-11-04 15:30:00', undefined, '安全员 李阳', true),
    ],
  },
  {
    key: 'h-20261102-02',
    code: 'HZ-20261102-0002',
    level: 'major',
    types: ['疏散通道', '堆物堆料'],
    status: 'rectifying',
    foundAt: '2026-11-02 14:05:00',
    location: '3 号楼 2 单元 东侧疏散通道',
    reporter: '巡查员 张斌',
    source: '日常巡查',
    owner: '刘建国',
    dueAt: '2026-11-04',
    flagged: true,
    description: '3 号楼 2 单元东侧疏散通道被成品纸箱占用，通道净宽不足 0.8 米，疏散标志被遮挡。',
    summary: '疏散通道被成品纸箱堆放堵塞',
    rectification: '已安排 6 名保洁与搬运人员分两批次清运纸箱，并在通道划定 1.2 米净宽标线。',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-11-02 14:05:00', '2026-11-02 14:11:00', '巡查员 张斌'),
      tl('审核定级', '2026-11-02 14:11:00', '2026-11-02 14:52:00', '安全员 李阳'),
      tl('分派责任人', '2026-11-02 14:52:00', '2026-11-02 15:10:00', '主管 王建国'),
      tl('现场整改', '2026-11-05 08:40:00', undefined, '维修工 刘建国', true),
    ],
  },
  {
    key: 'h-20261102-03',
    code: 'HZ-20261102-0003',
    level: 'general',
    types: ['疏散指示', '应急照明'],
    status: 'assigned',
    foundAt: '2026-11-02 11:42:00',
    location: '大门口充电站 北侧通道',
    reporter: '网格员 李明',
    source: '网格巡查',
    owner: '赵敏',
    dueAt: '2026-11-08',
    flagged: false,
    description: '充电站北侧通道 6 套疏散指示灯不亮，应急照明备用电池已失效，夜间无法提供疏散指引。',
    summary: '疏散指示灯不亮，应急照明失效',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-11-02 11:42:00', '2026-11-02 11:48:00', '网格员 李明'),
      tl('审核定级', '2026-11-02 11:48:00', '2026-11-02 13:20:00', '安全员 李阳'),
      tl('分派责任人', '2026-11-02 13:20:00', undefined, '主管 王建国', true),
    ],
  },
  {
    key: 'h-20261101-04',
    code: 'HZ-20261101-0004',
    level: 'major',
    types: ['电气线路', '私拉乱接'],
    status: 'overdue',
    foundAt: '2026-11-01 16:30:00',
    location: '5 号楼 3 单元 竖井配电箱',
    reporter: '安全员 李阳',
    source: '专项排查',
    owner: '陈建国',
    dueAt: '2026-11-03',
    flagged: true,
    description: '竖井配电箱内多股铜线私拉乱接、无防护盖板，线径与回路不匹配，存在短路与触电风险。',
    summary: '配电箱私拉乱接电线，多股铜线裸露',
    rectification: '已安排持证电工重新布线，待验收。',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-11-01 16:30:00', '2026-11-01 16:36:00', '安全员 李阳'),
      tl('审核定级', '2026-11-01 16:36:00', '2026-11-01 17:18:00', '主管 王建国'),
      tl('分派责任人', '2026-11-01 17:18:00', '2026-11-01 17:40:00', '主管 王建国'),
      tl('现场整改', '2026-11-02 09:00:00', undefined, '持证电工 陈建国', true),
    ],
  },
  {
    key: 'h-20261101-05',
    code: 'HZ-20261101-0005',
    level: 'general',
    types: ['消防通道', '标识'],
    status: 'pending_audit',
    foundAt: '2026-11-01 10:12:00',
    location: '2 号楼 1 单元 主通道',
    reporter: '巡查员 孙悦',
    source: '日常巡查',
    owner: '待分派',
    dueAt: '2026-11-10',
    flagged: false,
    description: '主通道地面消防通道标识磨损褪色约 60%，夜间基本不可辨识。',
    summary: '消防通道地面标识磨损褪色',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-11-01 10:12:00', undefined, '巡查员 孙悦', true),
    ],
  },
  {
    key: 'h-20261031-06',
    code: 'HZ-20261031-0006',
    level: 'general',
    types: ['燃气', '软管老化'],
    status: 'pending_level',
    foundAt: '2026-10-31 17:20:00',
    location: '第一食堂 后厨灶台区',
    reporter: '巡查员 孙悦',
    source: '日常巡查',
    owner: '待定级',
    dueAt: '2026-11-10',
    flagged: false,
    description: '后厨 2 号灶台燃气软管外皮龟裂老化、管径已明显变硬，需判定是否整段更换。',
    summary: '厨房燃气软管老化开裂',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-10-31 17:20:00', '2026-10-31 17:26:00', '巡查员 孙悦'),
      tl('审核定级', '2026-10-31 17:26:00', undefined, '安全员 李阳', true),
    ],
  },
  {
    key: 'h-20261031-07',
    code: 'HZ-20261031-0007',
    level: 'major',
    types: ['应急照明', '疏散指示'],
    status: 'rectifying',
    foundAt: '2026-10-31 09:15:00',
    location: '地下车库 B1 层 B 区',
    reporter: '安全员 李阳',
    source: '专项排查',
    owner: '陈建国',
    dueAt: '2026-11-08',
    flagged: true,
    description: '地下车库 B1 层 B 区 14 套应急照明与 6 套疏散指示灯均不亮，蓄电池已失效。',
    summary: '地下车库应急照明与疏散指示失效',
    rectification: '已批量更换 14 套应急照明灯具与 6 套疏散指示灯，剩余 2 套待接线。',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-10-31 09:15:00', '2026-10-31 09:22:00', '安全员 李阳'),
      tl('审核定级', '2026-10-31 09:22:00', '2026-10-31 10:40:00', '主管 王建国'),
      tl('分派责任人', '2026-10-31 10:40:00', '2026-10-31 11:05:00', '主管 王建国'),
      tl('现场整改', '2026-11-02 08:30:00', undefined, '维修工 陈建国', true),
    ],
  },
  {
    key: 'h-20261030-08',
    code: 'HZ-20261030-0008',
    level: 'general',
    types: ['灭火器', '遮挡'],
    status: 'assigned',
    foundAt: '2026-10-30 14:48:00',
    location: '实验楼 A 区 302 实验室',
    reporter: '巡查员 张斌',
    source: '日常巡查',
    owner: '刘建国',
    dueAt: '2026-11-09',
    flagged: false,
    description: '实验室东墙 2 具灭火器被货架货物遮挡，取用距离超过 1.5 米。',
    summary: '实验室灭火器被货架遮挡',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-10-30 14:48:00', '2026-10-30 14:53:00', '巡查员 张斌'),
      tl('审核定级', '2026-10-30 14:53:00', '2026-10-31 09:10:00', '安全员 李阳'),
      tl('分派责任人', '2026-10-31 09:10:00', undefined, '主管 王建国', true),
    ],
  },
  {
    key: 'h-20261029-09',
    code: 'HZ-20261029-0009',
    level: 'general',
    types: ['充电设施', '电气线路'],
    status: 'overdue',
    foundAt: '2026-10-29 11:05:00',
    location: '室外充电棚 东侧 7 号桩',
    reporter: '网格员 李明',
    source: '网格巡查',
    owner: '赵敏',
    dueAt: '2026-11-01',
    flagged: false,
    description: '7 号充电桩接线端子处线缆护套破损、铜芯外露，雨天存在进水短路风险。',
    summary: '室外充电棚插座线缆破损',
    rectification: '待厂商更换充电桩接线端子。',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-10-29 11:05:00', '2026-10-29 11:10:00', '网格员 李明'),
      tl('审核定级', '2026-10-29 11:10:00', '2026-10-29 15:30:00', '安全员 李阳'),
      tl('分派责任人', '2026-10-29 15:30:00', '2026-10-30 08:20:00', '主管 王建国'),
      tl('现场整改', '2026-10-30 08:20:00', undefined, '维修工 赵敏', true),
    ],
  },
  {
    key: 'h-20261029-10',
    code: 'HZ-20261029-0010',
    level: 'general',
    types: ['疏散门', '闭门器'],
    status: 'pending_audit',
    foundAt: '2026-10-29 08:30:00',
    location: '学生宿舍 6 号楼 3 层',
    reporter: '巡查员 孙悦',
    source: '日常巡查',
    owner: '待分派',
    dueAt: '2026-11-08',
    flagged: false,
    description: '3 层东侧疏散门闭门器失效，门无法自闭，防火分隔失效。',
    summary: '宿舍楼疏散门闭门器失效',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-10-29 08:30:00', undefined, '巡查员 孙悦', true),
    ],
  },
  {
    key: 'h-20261028-11',
    code: 'HZ-20261028-0011',
    level: 'general',
    types: ['疏散通道', '堆物堆料'],
    status: 'pending_level',
    foundAt: '2026-10-28 20:10:00',
    location: '图书馆 2 层北侧安全出口',
    reporter: '网格员 李明',
    source: '网格巡查',
    owner: '待定级',
    dueAt: '2026-11-08',
    flagged: false,
    description: '北侧安全出口被保洁推车与拖把占用，闭馆后仍堆放，疏散受阻。',
    summary: '图书馆安全出口被清洁工具占用',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-10-28 20:10:00', '2026-10-28 20:15:00', '网格员 李明'),
      tl('审核定级', '2026-10-28 20:15:00', undefined, '安全员 李阳', true),
    ],
  },
  {
    key: 'h-20261028-12',
    code: 'HZ-20261028-0012',
    level: 'general',
    types: ['用电安全', '违规用电'],
    status: 'rejected',
    foundAt: '2026-10-28 19:40:00',
    location: '学生宿舍 6 号楼 512 室',
    reporter: '巡查员 张斌',
    source: '日常巡查',
    owner: '待定级',
    dueAt: '2026-11-06',
    flagged: false,
    description: '巡查发现寝室疑似使用大功率电热器具，需现场复核确认。',
    summary: '宿舍区违规使用大功率电器',
    photos: [],
    timeline: [
      tl('隐患上报', '2026-10-28 19:40:00', '2026-10-28 19:45:00', '巡查员 张斌'),
      tl('审核定级', '2026-10-28 19:45:00', '2026-10-29 09:30:00', '安全员 李阳'),
      tl('已驳回', '2026-10-29 09:30:00', undefined, '安全员 李阳', true),
    ],
  },
]

// ============================================================
// ① 排查任务表（生成式，268 条）
// ============================================================

/** 排查任务状态 */
export type HazardTaskStatus =
  | 'pending'   // 待执行
  | 'running'   // 执行中
  | 'done'      // 已完成
  | 'overdue'   // 逾期完成
  | 'missed'    // 预期未完成
  | 'cancelled' // 已取消

/** 任务状态中文 */
export const TASK_STATUS_LABEL: Record<HazardTaskStatus, string> = {
  pending: '待执行',
  running: '执行中',
  done: '已完成',
  overdue: '逾期完成',
  missed: '预期未完成',
  cancelled: '已取消',
}

/** 一条排查任务 */
export interface HazardTask {
  key: string
  /** 任务编号 RW-YYYYMMDD-XXX */
  code: string
  /** 任务名称 */
  name: string
  /** 所属排查计划 */
  plan: string
  /** 责任区域 */
  area: string
  /** 责任人 */
  owner: string
  status: HazardTaskStatus
  /** 计划完成时间 */
  planDueAt: string
  /** 实际完成时间 */
  finishedAt?: string
  /** 必查项数 */
  itemsTotal: number
  /** 已查项数 */
  itemsDone: number
  /** 完成即生成排查工单关联隐患台账，故带关联隐患数 */
  hazardCount: number
}

/** 责任区域池 */
const TASK_AREAS = [
  '第一食堂',
  '第二食堂',
  '大门口充电站',
  '2 号楼',
  '3 号楼',
  '5 号楼',
  '实验楼 A 区',
  '图书馆',
  '学生宿舍 6 号楼',
  '地下车库',
  '室外充电棚',
  '羽毛球馆',
]

/** 排查对象池（拼在区域后面构成任务名） */
const TASK_OBJECTS = [
  '消防设施排查',
  '疏散通道排查',
  '用电安全排查',
  '灭火器有效性检查',
  '应急照明与疏散指示检查',
  '充电设施专项排查',
  '危险动火作业检查',
  '夜间防火巡查',
]

/** 排查计划池 */
const TASK_PLANS = [
  '员工食堂隐患排查计划',
  '生活服务区隐患排查计划',
  '教学楼消防安全排查计划',
  '宿舍区夜间巡查计划',
  '充电设施专项排查计划',
  '实验楼月度安全排查计划',
]

/** 责任人池 */
const TASK_OWNERS = ['李阳', '王志豪', '陈建国', '刘建国', '赵敏', '孙安全']

/**
 * 状态配额：刻意设定，对齐设计稿 80:4517 的「完成 222 / 未完成 46」。
 *
 * 汇总数字由表统计得出，所以这里必须把配比定死 —— 改配比即改汇总，
 * 这是有意的：数据与汇总只有一条链，不会出现"改了表、汇总还是旧值"。
 */
const TASK_STATUS_QUOTA: Array<[HazardTaskStatus, number]> = [
  ['done', 200],
  ['overdue', 22],
  ['running', 10],
  ['pending', 22],
  ['missed', 8],
  ['cancelled', 6],
]

/** 确定性洗牌（Fisher-Yates，用同一个种子发生器） */
function shuffle<T>(list: T[], rnd: () => number): T[] {
  const arr = list.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

/** 演示基准月：2026-11（任务计划完成时间都落在本月内） */
function taskTime(day: number, hour: number, minute: number): string {
  const d = String(day).padStart(2, '0')
  const h = String(hour).padStart(2, '0')
  const m = String(minute).padStart(2, '0')
  return `2026-11-${d} ${h}:${m}:00`
}

/**
 * 各状态的计划完成日区间。
 *
 * 与演示基准日（11-24）对齐：待执行排在 25 日之后，执行中落在当下，
 * 已完成 / 逾期 / 预期未完成 / 已取消都在 23 日之前 —— 时间语义自洽，
 * 不会出现"未来的任务已逾期"这种一眼假的数据。
 */
function taskDayRange(status: HazardTaskStatus): [number, number] {
  switch (status) {
    case 'pending':
      return [25, 30]
    case 'running':
      return [20, 24]
    case 'missed':
      return [18, 23]
    case 'cancelled':
      return [10, 23]
    default:
      return [1, 23]
  }
}

/** 生成排查任务表 */
function buildTasks(): HazardTask[] {
  const rnd = rngOf(seedOf('ebike-v2-hazard-tasks'))
  const statusSeq = shuffle(
    TASK_STATUS_QUOTA.flatMap(([s, n]) => Array<HazardTaskStatus>(n).fill(s)),
    rnd,
  )

  return statusSeq.map((status, i) => {
    const area = pickOf(rnd, TASK_AREAS)
    const object = pickOf(rnd, TASK_OBJECTS)
    const [d0, d1] = taskDayRange(status)
    const day = d0 + Math.floor(rnd() * (d1 - d0 + 1))
    const hour = 8 + Math.floor(rnd() * 10)
    const minute = Math.floor(rnd() * 60)
    const planDueAt = taskTime(day, hour, minute)

    const itemsTotal = 5 + Math.floor(rnd() * 12)
    const finished = status === 'done' || status === 'overdue'
    const itemsDone = finished
      ? itemsTotal
      : status === 'running'
        ? Math.floor(rnd() * itemsTotal)
        : 0

    // 逾期完成：实际完成时间晚于计划时间；正常完成：不晚于计划时间
    const finishedAt = finished
      ? status === 'overdue'
        ? taskTime(Math.min(day, 30), Math.min(23, hour + 1 + Math.floor(rnd() * 3)), minute)
        : taskTime(day, Math.max(8, hour - Math.floor(rnd() * 3)), minute)
      : undefined

    return {
      key: `t-${String(i + 1).padStart(3, '0')}`,
      code: `RW-202611${String(day).padStart(2, '0')}-${String(i + 1).padStart(3, '0')}`,
      name: `${area} ${object}`,
      plan: pickOf(rnd, TASK_PLANS),
      area,
      owner: pickOf(rnd, TASK_OWNERS),
      status,
      planDueAt,
      finishedAt,
      itemsTotal,
      itemsDone,
      hazardCount: finished ? Math.floor(rnd() * 4) : 0,
    }
  })
}

/** 排查任务表（演示基准月 2026-11） */
export const TASKS: HazardTask[] = buildTasks()

// ============================================================
// 统计口径
// ============================================================

/** 占比：分母为 0 时返回 0，避免出 NaN */
function pct(part: number, total: number): number {
  return total > 0 ? (part / total) * 100 : 0
}

/** 完成口径：已完成 + 逾期完成（任务实际做完了，只是晚了） */
export const TASK_DONE_STATUSES: HazardTaskStatus[] = ['done', 'overdue']

/** 未完成口径：待执行 + 执行中 + 预期未完成 + 已取消 */
export const TASK_UNDONE_STATUSES: HazardTaskStatus[] = ['pending', 'running', 'missed', 'cancelled']

/** 本月排查任务汇总 */
export interface TaskSummary {
  /** 本月派发任务总数 */
  total: number
  /** 已完成 */
  done: number
  /** 未完成 */
  undone: number
  /** 完成占比 % */
  doneRatio: number
  /** 未完成占比 % */
  undoneRatio: number
  /** 逾期口径：逾期完成 + 预期未完成 */
  overdue: number
}

export const TASK_SUMMARY: TaskSummary = (() => {
  const total = TASKS.length
  const done = TASKS.filter((t) => TASK_DONE_STATUSES.includes(t.status)).length
  const undone = total - done
  return {
    total,
    done,
    undone,
    doneRatio: pct(done, total),
    undoneRatio: pct(undone, total),
    overdue: TASKS.filter((t) => t.status === 'overdue' || t.status === 'missed').length,
  }
})()

/** 未闭环判定：状态 ≠ 已闭环 */
export function isOpenHazard(h: BigscreenHazard): boolean {
  return h.status !== 'closed'
}

/** 未闭环隐患汇总 */
export interface OpenHazardSummary {
  /** 未闭环总数 */
  total: number
  /** 一般隐患数 */
  general: number
  /** 重大隐患数 */
  major: number
  /** 一般占比 % */
  generalRatio: number
  /** 重大占比 % */
  majorRatio: number
  /** 超期未整改数 */
  overdue: number
}

export const OPEN_HAZARD_SUMMARY: OpenHazardSummary = (() => {
  const open = HAZARDS.filter(isOpenHazard)
  const total = open.length
  const general = open.filter((h) => h.level === 'general').length
  const major = open.filter((h) => h.level === 'major').length
  return {
    total,
    general,
    major,
    generalRatio: pct(general, total),
    majorRatio: pct(major, total),
    overdue: open.filter((h) => h.status === 'overdue').length,
  }
})()

// ============================================================
// 卡片汇总（结构与原 fire-mock 保持一致，只换数据来源）
// ============================================================

/** 汇总子项 */
export interface HazardSummaryItem {
  /** 子项名：完成 / 未完成 / 一般 / 重大 */
  label: string
  /** 子项计数 */
  count: number
  /** 占比 % —— 由 count 与总数算出，不手写百分比 */
  ratio: number
}

/** 卡片汇总块 */
export interface HazardSummary {
  key: string
  name: string
  /** 图标素材 key（对应 `src/assets/bigscreen/ebike-v2/fire/sum-*.png`，设计稿原图） */
  icon: string
  /** ⓘ 说明角标的文案 */
  hint: string
  /** 主数值 */
  count: number
  /** 主数值单位 */
  unit: string
  /** 数值色调：normal 中性蓝 / abnormal 异常红 */
  tone: 'normal' | 'abnormal'
  /** 两个子项（占比之和为 100%） */
  items: HazardSummaryItem[]
}

/**
 * 卡片两块汇总：数值全部来自上面的统计，不手写。
 *
 * 图标素材仍在 `fire/` 目录（设计稿原图导出），不在这里搬。
 */
export const HAZARD_SUMMARIES: HazardSummary[] = [
  {
    key: 'task',
    name: '本月排查任务',
    icon: 'task',
    hint: '本月按排查计划派发的现场排查任务数（完成 = 已完成 + 逾期完成；演示口径）',
    count: TASK_SUMMARY.total,
    unit: '个',
    tone: 'normal',
    items: [
      { label: '完成', count: TASK_SUMMARY.done, ratio: TASK_SUMMARY.doneRatio },
      { label: '未完成', count: TASK_SUMMARY.undone, ratio: TASK_SUMMARY.undoneRatio },
    ],
  },
  {
    key: 'open',
    name: '未闭环隐患',
    icon: 'hazard',
    hint: '状态非「已闭环」的隐患条数，按一般 / 重大分级（演示口径）',
    count: OPEN_HAZARD_SUMMARY.total,
    unit: '个',
    tone: 'abnormal',
    items: [
      { label: '一般', count: OPEN_HAZARD_SUMMARY.general, ratio: OPEN_HAZARD_SUMMARY.generalRatio },
      { label: '重大', count: OPEN_HAZARD_SUMMARY.major, ratio: OPEN_HAZARD_SUMMARY.majorRatio },
    ],
  },
]

// ============================================================
// 卡片列表行（隐患表 → 卡片 2 行式的投影）
// ============================================================

/** 卡片列表的一行：等级角标 + 隐患描述 + 时间戳 / 位置 */
export interface HazardRow {
  key: string
  /** 等级角标：一般 / 重大 */
  level: HazardLevelKey
  /** 隐患描述 */
  title: string
  /** 发现时间（YYYY-MM-DD HH:mm） */
  time: string
  /** 位置 */
  location: string
}

/** 未闭环隐患列表（按发现时间倒序） */
export const HAZARD_ROWS: HazardRow[] = HAZARDS.filter(isOpenHazard).map((h) => ({
  key: h.key,
  level: h.level,
  title: h.summary,
  time: h.foundAt.slice(0, 16),
  location: h.location,
}))

// ============================================================
// 查询辅助（后续任务浮层 / 详情浮层用）
// ============================================================

/** 任务筛选条件（多条件 AND） */
export interface TaskQuery {
  /** 状态，'all' 表示不限 */
  status?: HazardTaskStatus | 'all'
  /** 责任人，'all' 表示不限 */
  owner?: string | 'all'
  /** 责任区域，'all' 表示不限 */
  area?: string | 'all'
  /** 所属计划，'all' 表示不限 */
  plan?: string | 'all'
  /** 关键词：任务名 / 编号 */
  keyword?: string
}

/** 按条件筛任务；空条件返回全量 */
export function filterTasks(query: TaskQuery): HazardTask[] {
  const kw = query.keyword?.trim()
  return TASKS.filter((t) => {
    if (query.status && query.status !== 'all' && t.status !== query.status) return false
    if (query.owner && query.owner !== 'all' && t.owner !== query.owner) return false
    if (query.area && query.area !== 'all' && t.area !== query.area) return false
    if (query.plan && query.plan !== 'all' && t.plan !== query.plan) return false
    if (kw && !`${t.code}${t.name}`.includes(kw)) return false
    return true
  })
}

/** 按 key 取隐患 */
export function hazardOf(key: string): BigscreenHazard | undefined {
  return HAZARDS.find((h) => h.key === key)
}
