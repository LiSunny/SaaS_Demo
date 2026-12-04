/**
 * ebike-v2 大屏 · 隐患排查治理 · 演示数据
 *
 * 本文件是「隐患排查治理」在大屏上的唯一数据源：卡片汇总、未闭环隐患列表、
 * 排查任务浮层与隐患详情抽屉都读这一份，避免同一个业务对象在大屏里
 * 出现两套口径两套数字。
 *
 * 隐患详情按 Figma「林业大学」节点 248:6615「隐患详情抽屉页」重构（2026-12-04），
 * mock 数据同步重做：字段收敛到设计稿真正展示的那几项 —— 隐患编号 / 位置 /
 * 等级 / 上报人 / 类型 / 发现时间、整改责任人 / 整改倒计时 / 验收结论、
 * 整改前后照片、整改时间线。设计稿不展示的字段（隐患描述 / 整改措施 /
 * 上报来源 / 是否挂牌 / 验收人 / 闭环时间）不再保留：留着就是没人读的假数据。
 *
 * 与后台隐患台账（`src/types/hazard.ts`）的关系：
 *   - 状态机沿用后台 9 态，将来接真接口时只换数据文件、不动组件。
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

/** 流转时间线的一个节点（设计稿 248:6615「整改时间线」） */
export interface HazardTimelineNode {
  /** 节点名：隐患上报 / 分级指派 / 隐患处置 / 整改验收 */
  label: string
  /** 进入该节点的时间（设计稿「开始」，YYYY-MM-DD HH:mm） */
  startedAt: string
  /** 完成该节点的时间（设计稿「完成」）；未完成时为空 */
  finishedAt?: string
  /** 操作人 */
  operator: string
  /** 节点说明（节点名下方那行文字） */
  detail: string
  /**
   * 说明里要高亮的人名（设计稿「分级指派」把被指派人做成深底胶囊）。
   * 必须是 `detail` 的子串，渲染时按它把说明切成三段。
   */
  assignee?: string
  /** 是否为当前停留的节点（设计稿的蓝色节点） */
  current?: boolean
}

/** 一条隐患（列表行 + 详情抽屉共用一条记录） */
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
  /** 整改责任人；未分派时写「待分派 / 待定级」，驳回写「—」 */
  owner: string
  /** 整改期限 YYYY-MM-DD；未定级 / 待审核 / 已驳回写「—」 */
  dueAt: string
  /** 短标题（卡片列表 / 详情抽屉标题共用） */
  summary: string
  /** 整改前现场照片（设计稿「整改前」卡） */
  beforePhoto?: string
  /** 整改前照片底部的说明条（设计稿「现场原状」） */
  beforePhotoNote?: string
  /** 整改后照片；未上传时抽屉显示「整改后照片待上传」 */
  afterPhoto?: string
  /** 整改后照片底部的说明条 */
  afterPhotoNote?: string
  /** 验收结论；未出结论时抽屉显示设计稿的「----」 */
  acceptanceConclusion?: string
  /** 流转时间线 */
  timeline: HazardTimelineNode[]
}

// ============================================================
// ② 未闭环隐患表（手写）
// ============================================================

/**
 * 现场照片路径（素材在 `public/bigscreen/ebike-v2/hazard/`）。
 *
 * 照片是按隐患内容生成的演示取证照，不是设计稿原图 —— 设计稿只给了一张
 * 灭火器压力表，这里 12 条隐患各有自己的现场照。
 */
function photo(name: string): string {
  return `/bigscreen/ebike-v2/hazard/${name}.jpg`
}

/**
 * 时间线节点构造器：少写一堆重复字段。
 *
 * @param label 节点名
 * @param startedAt 进入时间
 * @param finishedAt 完成时间；未完成传 undefined
 * @param operator 操作人
 * @param detail 节点说明
 * @param extra 当前节点 / 高亮人名
 */
function tl(
  label: string,
  startedAt: string,
  finishedAt: string | undefined,
  operator: string,
  detail: string,
  extra: { current?: boolean; assignee?: string } = {},
): HazardTimelineNode {
  return { label, startedAt, finishedAt, operator, detail, ...extra }
}

/**
 * 未闭环隐患表：12 条，手写。
 *
 * 为什么手写不用生成：详情抽屉要展示整改责任人、验收结论、整改前后照片与
 * 整改时间线，这些内容生成出来没有业务含义，一眼假。手写 12 条能覆盖到
 * 9 态里的 7 个未闭环状态，抽屉的各种分支（超期 / 待验收 / 已驳回 /
 * 整改后照片待上传）都有真实样本可看。
 *
 * 时间语义统一以 `HAZARD_DEMO_TODAY`（2026-12-05）为「今天」：
 * 已分派 / 整改中的条目期限在未来或已超期，待验收 / 待销号的条目已整改完，
 * 不会出现"未来的隐患已超期"这种一眼假的数据。
 *
 * 排序：按 foundAt 倒序（与卡片列表「最近」的取法一致）。
 */
export const HAZARDS: BigscreenHazard[] = [
  {
    key: 'h-20261203-01',
    code: 'HZ-20261203-0001',
    level: 'general',
    types: ['灭火器', '压力异常'],
    status: 'rectifying',
    foundAt: '2026-12-03 09:20:00',
    location: '第一食堂 大厅东侧',
    reporter: '张斌',
    owner: '李世海',
    dueAt: '2026-12-04',
    summary: '灭火器压力表指针在红区',
    beforePhoto: photo('hz-01-before'),
    beforePhotoNote: '现场原状',
    timeline: [
      tl('隐患上报', '2026-12-03 09:20', '2026-12-03 09:20', '张斌', '灭火器压力异常，指针在红区'),
      tl('分级指派', '2026-12-03 09:35', '2026-12-03 09:38', '王大山', '一般隐患，指派整改责任人李世海处置', {
        assignee: '李世海',
      }),
      tl('隐患处置', '2026-12-04 09:35', undefined, '李世海', '更换新灭火器，待压力复核', { current: true }),
    ],
  },
  {
    key: 'h-20261202-02',
    code: 'HZ-20261202-0002',
    level: 'major',
    types: ['疏散通道', '堆物堆料'],
    status: 'rectifying',
    foundAt: '2026-12-02 14:05:00',
    location: '3 号楼 2 单元 东侧疏散通道',
    reporter: '张斌',
    owner: '刘建国',
    dueAt: '2026-12-08',
    summary: '疏散通道被成品纸箱堆放堵塞',
    beforePhoto: photo('hz-02-before'),
    beforePhotoNote: '现场原状',
    timeline: [
      tl('隐患上报', '2026-12-02 14:05', '2026-12-02 14:11', '张斌', '疏散通道被成品纸箱占用，净宽不足 0.8 米'),
      tl('分级指派', '2026-12-02 14:52', '2026-12-02 15:10', '王大山', '重大隐患，指派整改责任人刘建国处置', {
        assignee: '刘建国',
      }),
      tl('隐患处置', '2026-12-03 08:40', undefined, '刘建国', '分两批次清运纸箱，划定 1.2 米净宽标线', {
        current: true,
      }),
    ],
  },
  {
    key: 'h-20261202-03',
    code: 'HZ-20261202-0003',
    level: 'major',
    types: ['电气线路', '私拉乱接'],
    status: 'overdue',
    foundAt: '2026-12-02 16:30:00',
    location: '5 号楼 3 单元 竖井配电箱',
    reporter: '李阳',
    owner: '陈建国',
    dueAt: '2026-12-03',
    summary: '配电箱私拉乱接电线，多股铜线裸露',
    beforePhoto: photo('hz-03-before'),
    beforePhotoNote: '现场原状',
    timeline: [
      tl('隐患上报', '2026-12-02 16:30', '2026-12-02 16:36', '李阳', '竖井配电箱内多股铜线私拉乱接，无防护盖板'),
      tl('分级指派', '2026-12-02 17:18', '2026-12-02 17:40', '王建国', '重大隐患，指派整改责任人陈建国处置', {
        assignee: '陈建国',
      }),
      tl('隐患处置', '2026-12-03 09:00', undefined, '陈建国', '持证电工重新布线，防护盖板待补装', {
        current: true,
      }),
    ],
  },
  {
    key: 'h-20261201-04',
    code: 'HZ-20261201-0004',
    level: 'general',
    types: ['疏散指示', '应急照明'],
    status: 'pending_accept',
    foundAt: '2026-12-01 11:42:00',
    location: '大门口充电站 北侧通道',
    reporter: '李明',
    owner: '赵敏',
    dueAt: '2026-12-06',
    summary: '疏散指示灯不亮，应急照明失效',
    beforePhoto: photo('hz-04-before'),
    beforePhotoNote: '现场原状',
    afterPhoto: photo('hz-04-after'),
    afterPhotoNote: '整改完成',
    timeline: [
      tl('隐患上报', '2026-12-01 11:42', '2026-12-01 11:48', '李明', '6 套疏散指示灯不亮，应急照明失效'),
      tl('分级指派', '2026-12-01 13:20', '2026-12-01 13:35', '王大山', '一般隐患，指派整改责任人赵敏处置', {
        assignee: '赵敏',
      }),
      tl('隐患处置', '2026-12-02 09:10', '2026-12-02 16:20', '赵敏', '更换 6 套疏散指示灯与应急照明灯具'),
      tl('整改验收', '2026-12-03 10:00', undefined, '李阳', '现场通电测试，待出具验收结论', { current: true }),
    ],
  },
  {
    key: 'h-20261201-05',
    code: 'HZ-20261201-0005',
    level: 'general',
    types: ['燃气', '软管老化'],
    status: 'pending_accept',
    foundAt: '2026-12-01 09:15:00',
    location: '第一食堂 后厨灶台区',
    reporter: '孙悦',
    owner: '王志豪',
    dueAt: '2026-12-05',
    summary: '厨房燃气软管老化开裂',
    beforePhoto: photo('hz-05-before'),
    beforePhotoNote: '现场原状',
    afterPhoto: photo('hz-05-after'),
    afterPhotoNote: '整改完成',
    timeline: [
      tl('隐患上报', '2026-12-01 09:15', '2026-12-01 09:20', '孙悦', '2 号灶台燃气软管外皮龟裂老化'),
      tl('分级指派', '2026-12-01 10:05', '2026-12-01 10:20', '王大山', '一般隐患，指派整改责任人王志豪处置', {
        assignee: '王志豪',
      }),
      tl('隐患处置', '2026-12-02 14:00', '2026-12-02 17:30', '王志豪', '整段更换为不锈钢波纹管并做气密性检测'),
      tl('整改验收', '2026-12-04 09:30', undefined, '李阳', '气密性检测合格，待签署验收意见', { current: true }),
    ],
  },
  {
    key: 'h-20261130-06',
    code: 'HZ-20261130-0006',
    level: 'general',
    types: ['充电设施', '电气线路'],
    status: 'overdue',
    foundAt: '2026-11-30 11:05:00',
    location: '室外充电棚 东侧 7 号桩',
    reporter: '李明',
    owner: '赵敏',
    dueAt: '2026-12-02',
    summary: '室外充电棚插座线缆破损',
    beforePhoto: photo('hz-06-before'),
    beforePhotoNote: '现场原状',
    timeline: [
      tl('隐患上报', '2026-11-30 11:05', '2026-11-30 11:12', '李明', '7 号桩接线端子线缆护套破损，铜芯外露'),
      tl('分级指派', '2026-11-30 14:20', '2026-11-30 14:35', '王大山', '一般隐患，指派整改责任人赵敏处置', {
        assignee: '赵敏',
      }),
      tl('隐患处置', '2026-12-01 08:30', undefined, '赵敏', '已联系厂商到场，待更换接线端子', { current: true }),
    ],
  },
  {
    key: 'h-20261130-07',
    code: 'HZ-20261130-0007',
    level: 'major',
    types: ['应急照明', '疏散指示'],
    status: 'rectifying',
    foundAt: '2026-11-30 09:15:00',
    location: '地下车库 B1 层 B 区',
    reporter: '李阳',
    owner: '陈建国',
    dueAt: '2026-12-07',
    summary: '地下车库应急照明与疏散指示失效',
    beforePhoto: photo('hz-07-before'),
    beforePhotoNote: '现场原状',
    timeline: [
      tl('隐患上报', '2026-11-30 09:15', '2026-11-30 09:22', '李阳', '14 套应急照明与 6 套疏散指示灯均不亮'),
      tl('分级指派', '2026-11-30 10:40', '2026-11-30 11:05', '王建国', '重大隐患，指派整改责任人陈建国处置', {
        assignee: '陈建国',
      }),
      tl('隐患处置', '2026-12-01 08:30', undefined, '陈建国', '已更换 20 套灯具，剩余 2 套待接线', {
        current: true,
      }),
    ],
  },
  {
    key: 'h-20261129-08',
    code: 'HZ-20261129-0008',
    level: 'general',
    types: ['消防通道', '标识'],
    status: 'assigned',
    foundAt: '2026-11-29 10:12:00',
    location: '2 号楼 1 单元 主通道',
    reporter: '孙悦',
    owner: '刘建国',
    dueAt: '2026-12-10',
    summary: '消防通道地面标识磨损褪色',
    beforePhoto: photo('hz-08-before'),
    beforePhotoNote: '现场原状',
    timeline: [
      tl('隐患上报', '2026-11-29 10:12', '2026-11-29 10:18', '孙悦', '地面消防通道标识磨损褪色约 60%'),
      tl('分级指派', '2026-11-29 15:20', undefined, '王大山', '一般隐患，指派整改责任人刘建国处置', {
        current: true,
        assignee: '刘建国',
      }),
    ],
  },
  {
    key: 'h-20261129-09',
    code: 'HZ-20261129-0009',
    level: 'general',
    types: ['灭火器', '遮挡'],
    status: 'pending_archive',
    foundAt: '2026-11-29 08:30:00',
    location: '实验楼 A 区 302 实验室',
    reporter: '张斌',
    owner: '刘建国',
    dueAt: '2026-12-02',
    summary: '实验室灭火器被货架遮挡',
    beforePhoto: photo('hz-09-before'),
    beforePhotoNote: '现场原状',
    afterPhoto: photo('hz-09-after'),
    afterPhotoNote: '整改完成',
    acceptanceConclusion: '现场复核 2 具灭火器取用无遮挡，验收通过。',
    timeline: [
      tl('隐患上报', '2026-11-29 08:30', '2026-11-29 08:36', '张斌', '东墙 2 具灭火器被货架货物遮挡'),
      tl('分级指派', '2026-11-29 09:40', '2026-11-29 09:55', '王大山', '一般隐患，指派整改责任人刘建国处置', {
        assignee: '刘建国',
      }),
      tl('隐患处置', '2026-11-30 10:00', '2026-11-30 15:20', '刘建国', '移开货架并划定取用通道'),
      tl('整改验收', '2026-12-01 09:20', '2026-12-01 10:05', '李阳', '验收通过'),
    ],
  },
  {
    key: 'h-20261128-10',
    code: 'HZ-20261128-0010',
    level: 'general',
    types: ['疏散门', '闭门器'],
    status: 'pending_level',
    foundAt: '2026-11-28 20:10:00',
    location: '学生宿舍 6 号楼 3 层',
    reporter: '李明',
    owner: '待定级',
    dueAt: '—',
    summary: '宿舍楼疏散门闭门器失效',
    beforePhoto: photo('hz-10-before'),
    beforePhotoNote: '现场原状',
    timeline: [
      tl('隐患上报', '2026-11-28 20:10', '2026-11-28 20:15', '李明', '3 层东侧疏散门闭门器失效，门无法自闭'),
      tl('分级指派', '2026-11-28 20:15', undefined, '李阳', '待现场复核后定级', { current: true }),
    ],
  },
  {
    key: 'h-20261128-11',
    code: 'HZ-20261128-0011',
    level: 'general',
    types: ['疏散通道', '堆物堆料'],
    status: 'pending_audit',
    foundAt: '2026-11-28 16:40:00',
    location: '图书馆 2 层北侧安全出口',
    reporter: '李明',
    owner: '待分派',
    dueAt: '—',
    summary: '图书馆安全出口被清洁工具占用',
    beforePhoto: photo('hz-11-before'),
    beforePhotoNote: '现场原状',
    timeline: [
      tl('隐患上报', '2026-11-28 16:40', undefined, '李明', '北侧安全出口被保洁推车与拖把占用', {
        current: true,
      }),
    ],
  },
  {
    key: 'h-20261127-12',
    code: 'HZ-20261127-0012',
    level: 'general',
    types: ['用电安全', '违规用电'],
    status: 'rejected',
    foundAt: '2026-11-27 19:40:00',
    location: '学生宿舍 6 号楼 512 室',
    reporter: '张斌',
    owner: '—',
    dueAt: '—',
    summary: '宿舍区违规使用大功率电器',
    timeline: [
      tl('隐患上报', '2026-11-27 19:40', '2026-11-27 19:45', '张斌', '寝室疑似使用大功率电热器具'),
      tl('分级指派', '2026-11-27 19:45', '2026-11-28 09:30', '李阳', '经现场复核未发现大功率器具，驳回上报', {
        current: true,
      }),
    ],
  },
]

// ============================================================
// 整改倒计时（设计稿「整改倒计时」：已超期 92 天）
// ============================================================

/** 演示基准日：mock 数据的时间语义都以它为「今天」 */
export const HAZARD_DEMO_TODAY = '2026-12-05'

/** 已整改完、倒计时不再有意义的状态 */
const RECTIFIED_STATUSES: HazardStatusKey[] = ['pending_accept', 'pending_archive', 'closed']

/** 整改倒计时 */
export interface RectifyCountdown {
  /** 展示文案：已超期 N 天 / 剩余 N 天 / 今日到期 / 已完成整改 / — */
  text: string
  /** 是否超期（超期走异常红） */
  overdue: boolean
}

/**
 * 算整改倒计时。
 *
 * 口径：
 *   - 已驳回 / 没有整改期限（未定级、待审核）→ 「—」
 *   - 已整改完（待验收 / 待销号 / 已闭环）→ 「已完成整改」，不再算天数
 *   - 其余按期限与基准日的天数差：已超期 N 天 / 今日到期 / 剩余 N 天
 */
export function rectifyCountdown(h: BigscreenHazard, today = HAZARD_DEMO_TODAY): RectifyCountdown {
  if (h.status === 'rejected' || !/^\d{4}-\d{2}-\d{2}$/.test(h.dueAt)) {
    return { text: '—', overdue: false }
  }
  if (RECTIFIED_STATUSES.includes(h.status)) {
    return { text: '已完成整改', overdue: false }
  }
  const days = Math.round((Date.parse(h.dueAt) - Date.parse(today)) / 86_400_000)
  if (days < 0) return { text: `已超期${-days}天`, overdue: true }
  if (days === 0) return { text: '今日到期', overdue: false }
  return { text: `剩余${days}天`, overdue: false }
}

/**
 * 是否超期未整改：状态本身就是超期，或倒计时算出来已超期。
 *
 * 抽屉标题行右侧那枚红色「超期未整改」角标按它显示 —— 状态标签已经是
 * 「超期未整改」时不再重复挂一枚。
 */
export function isOverdueHazard(h: BigscreenHazard): boolean {
  return h.status === 'overdue' || rectifyCountdown(h).overdue
}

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
