/**
 * 消防总览页 · 演示数据
 *
 * 口径分两类，不要混：
 *   - 真实：设备台数、报警阈值，取自 `config/subsystem-profiles.ts` 的设备档案
 *   - 演示：实时值、完好率、警情，本文件里的常量
 *
 * 接口接入后只替换本文件，组件不动。
 *
 * 隐患排查治理的数据不在本文件：已迁到 `../hazard/hazard-data.ts`
 * （隐患表 + 排查任务表 + 统计口径），卡片的汇总数与列表都读那一份 ——
 * 大屏上「隐患」只有一个数据源，不要在本文件再抄一份。
 */
import { getSubsystemProfile } from '@/config/subsystem-profiles'

/**
 * 语义档位。页面的两条色彩规则（见 `fire-common.scss`）：
 *   - abnormal：异常数据，一律同一个红
 *   - normal：非异常正常值，不占用语义色，只靠字号与明度分层
 *   - idle：无告警的弱化状态（屏蔽 / 待机 / 待接入 / 演示标记）
 */
export type Tone = 'normal' | 'abnormal' | 'idle'

/** 完好率目标：达标为正常，低于即异常 */
export const RATE_TARGET = 97

/**
 * 设备状态三态的配色（设计稿 80:4933 · 环 #226:1314 · 图例 #80:4975，2026-12-04 新稿）
 *
 * 新稿把状态分布从「正常 / 火警 / 预警 / 故障」四态收敛成三态，并给每一态
 * 指定了颜色：正常蓝 #5F96D4、故障橙 #FFA600、离线灰 #676767。
 *
 * 这与本文件顶部「异常统一一个红」的规则不同 —— 那条是 2026-11-02 定的旧口径，
 * 本卡按最新设计稿执行（用户 2026-12-04 明确要求照设计稿取色）。
 * 色值与状态一一对应，改口径时色值跟着走，不要单独调色。
 */
export const STATE_COLOR = {
  normal: 'var(--fire-state-normal)',
  fault: 'var(--fire-state-fault)',
  offline: 'var(--fire-state-offline)',
} as const

/**
 * 数据色（文字级）。
 *
 * hero = 核心数值级（白 / 红），label = 次级数值级（淡蓝 / 红）。
 * 非异常不取语义色：核心用白，次级用淡蓝，明度差本身就构成层级。
 */
export function dataColor(tone: Tone, level: 'hero' | 'label' = 'hero'): string {
  if (tone === 'abnormal') return 'var(--fire-anomaly)'
  if (tone === 'idle') return 'var(--fire-text-sub)'
  return level === 'hero' ? 'var(--fire-text-hero)' : 'var(--fire-text-label)'
}

/** 设备台数：主机 + 分机 + 采集器件 */
export function deviceTotal(profileKey: string): number {
  const p = getSubsystemProfile(profileKey)
  if (!p) return 0
  return (
    p.scale.host +
    p.scale.slave +
    p.scale.devices.reduce((sum, d) => sum + d.count, 0)
  )
}

/** 取档案里某设备类型某指标的正常区间与单位 */
export function metricSpec(
  profileKey: string,
  typeKey: string,
  metricKey: string,
): { low: number; high: number; unit: string } {
  const p = getSubsystemProfile(profileKey)
  const dp = p
    ? [...p.hostProfiles, ...p.deviceProfiles].find((d) => d.typeKey === typeKey)
    : undefined
  const m = dp?.metrics.find((x) => x.key === metricKey)
  if (!m || m.kind !== 'analog') return { low: 0, high: 0, unit: '' }
  const nr = m.normalRange ?? [0, 0]
  return { low: nr[0], high: nr[1], unit: m.unit ?? '' }
}

/** 某类设备的台数 */
export function deviceCount(profileKey: string, typeKey: string): number {
  const p = getSubsystemProfile(profileKey)
  if (!p) return 0
  return p.scale.devices
    .filter((d) => d.typeKey === typeKey)
    .reduce((s, d) => s + d.count, 0)
}

// ============================================================
// 系统汇总
// ============================================================

/** 8 个系统的汇总（前三有档案 → 台数为真值；后五待接入） */
export interface SystemRow {
  key: string
  name: string
  /** 图标 key（对应 FireSystemIcon） */
  icon: string
  /** 设备台数（待接入系统为 0） */
  total: number
  /** 正常台数 */
  normal: number
  /** 报警台数 */
  alarm: number
  /** 故障台数 */
  fault: number
  /** 离线台数 */
  offline: number
  /** 可用率 % =（总数 − 故障 − 离线）/ 总数 */
  rate: number
  /** 待接入系统：档案与点表尚未建立 */
  pending: boolean
}

/**
 * 9 个系统的汇总（前三有档案 → 台数为真值；后六待接入）
 *
 * 系统名用设计稿 70:703 的全称（消防用水监测 / 气体灭火系统 …），
 * 短名只留在同页其他卡片里（消防保障卡按四大系统分组，用短名）。
 *
 * 第 9 个「可燃气体监控」不在设计稿 80:4933 里，是用户 2026-12-04 要求补的：
 * 平台档案（config/subsystem-profiles.ts）目前只有 pipeline / gas / smoke 三个系统，
 * 没有它的档案，因此与后五个一样标「待接入」，不编台数与完好率。
 *
 * 9 个系统一屏放不下（2 列 4 行 = 8 格），卡片按 8 个一页横向分页、自动轮播。
 */
export const SYSTEM_ROWS: SystemRow[] = [
  { key: 'water', name: '消防用水监测', icon: 'water', total: deviceTotal('pipeline'), normal: 0, alarm: 8, fault: 7, offline: 16, rate: 0, pending: false },
  { key: 'gas', name: '气体灭火系统', icon: 'gas', total: deviceTotal('gas'), normal: 0, alarm: 1, fault: 2, offline: 2, rate: 0, pending: false },
  { key: 'smoke', name: '防排烟系统', icon: 'smoke', total: deviceTotal('smoke'), normal: 0, alarm: 2, fault: 2, offline: 2, rate: 0, pending: false },
  { key: 'alarm', name: '火灾报警系统', icon: 'alarm', total: 0, normal: 0, alarm: 0, fault: 0, offline: 0, rate: 0, pending: true },
  { key: 'door', name: '防火门监控', icon: 'door', total: 0, normal: 0, alarm: 0, fault: 0, offline: 0, rate: 0, pending: true },
  { key: 'evac', name: '应急疏散救援', icon: 'evac', total: 0, normal: 0, alarm: 0, fault: 0, offline: 0, rate: 0, pending: true },
  { key: 'power', name: '消防电源监控', icon: 'power', total: 0, normal: 0, alarm: 0, fault: 0, offline: 0, rate: 0, pending: true },
  { key: 'elec', name: '电气火灾监控', icon: 'elec', total: 0, normal: 0, alarm: 0, fault: 0, offline: 0, rate: 0, pending: true },
  { key: 'combustible', name: '可燃气体监控', icon: 'combustible', total: 0, normal: 0, alarm: 0, fault: 0, offline: 0, rate: 0, pending: true },
]

// 完好率与正常台数由台数与故障/离线数算出，不手写百分比。
// 两者必须同一口径（设计稿 #226:1328 说明气泡：故障、离线设备均不计入正常）——
// 进度条画的是 normal/total，右侧百分比是 rate，口径不一致时条会比数字短一截。
// 触发火警信号的设备（alarm）不属于故障/离线，按设计稿口径仍计入正常。
SYSTEM_ROWS.forEach((r) => {
  r.rate = r.total > 0 ? ((r.total - r.fault - r.offline) / r.total) * 100 : 0
  r.normal = Math.max(0, r.total - r.fault - r.offline)
})

/** 状态分布口径：正常 / 故障 / 离线（设计稿 80:4933 新稿的三态） */
export interface DistItem {
  key: 'normal' | 'fault' | 'offline'
  label: string
  count: number
  /** 占比 0~1 */
  ratio: number
  color: string
}

/**
 * 状态分布：环形图与图例共用
 *
 * 口径与完好率一致（设计稿 #226:1328 说明弹窗文案）：
 *   正常 = 设备总数 − 故障 − 离线；故障、离线设备均不计入正常。
 * 因此三项占比之和恒等于 100%，环上不会出现「加起来不是 100%」的缺口。
 *
 * 排列顺序按设计稿 #226:1314：从 12 点方向顺时针依次是 故障 → 离线 → 正常
 * （两个小段挨在一起，剩下的一整圈是正常）。
 */
export function stateDistributionOf(total: number, fault: number, offline: number): DistItem[] {
  const t = total || 1
  const normal = Math.max(0, total - fault - offline)
  return [
    { key: 'fault', label: '故障', count: fault, ratio: fault / t, color: STATE_COLOR.fault },
    { key: 'offline', label: '离线', count: offline, ratio: offline / t, color: STATE_COLOR.offline },
    { key: 'normal', label: '正常', count: normal, ratio: normal / t, color: STATE_COLOR.normal },
  ]
}

const CONNECTED = SYSTEM_ROWS.filter((r) => !r.pending)
const TOTAL_DEVICES = CONNECTED.reduce((s, r) => s + r.total, 0)
const TOTAL_ALARM = CONNECTED.reduce((s, r) => s + r.alarm, 0)
const TOTAL_FAULT = CONNECTED.reduce((s, r) => s + r.fault, 0)
const TOTAL_OFFLINE = CONNECTED.reduce((s, r) => s + r.offline, 0)
const TOTAL_AVAILABLE =
  TOTAL_DEVICES > 0 ? ((TOTAL_DEVICES - TOTAL_FAULT - TOTAL_OFFLINE) / TOTAL_DEVICES) * 100 : 0

/**
 * 设备概况：完好率卡片顶部总体区用
 *
 * 总览页不再有通栏态势条（设计稿 70:313 无此元素），
 * 「今日警情 / 待处置 / 闭环 / 平均响应 / 值班在岗 / 巡查完成率」随之移出总览页。
 */
export const DEVICE_OVERALL = {
  total: TOTAL_DEVICES,
  fault: TOTAL_FAULT,
  offline: TOTAL_OFFLINE,
  warning: TOTAL_ALARM + TOTAL_FAULT,
  available: TOTAL_DEVICES - TOTAL_FAULT - TOTAL_OFFLINE,
  rate: TOTAL_AVAILABLE,
  /** 与 available 同口径（设计稿 #226:1328）：故障、离线不计入正常 */
  normal: TOTAL_DEVICES - TOTAL_FAULT - TOTAL_OFFLINE,
  alarm: TOTAL_ALARM,
}

/** 总体状态分布（环形图用）：故障 → 离线 → 正常，三项之和恒为 100% */
export const OVERALL_DIST = stateDistributionOf(TOTAL_DEVICES, TOTAL_FAULT, TOTAL_OFFLINE)

/**
 * 图例（设计稿 #80:4975）：一行两项，左「离线」右「故障」，不列「正常」。
 *
 * 正常占比就是顶部那个大数字（完好率），再在图例里重复一遍没有信息增量；
 * 图例只回答「那 2.3% 去哪了」。
 */
export const OVERALL_LEGEND: DistItem[] = (['offline', 'fault'] as const).map(
  (k) => OVERALL_DIST.find((d) => d.key === k)!,
)

// ============================================================
// 实时警情
// ============================================================

export interface AlarmKpi {
  key: string
  label: string
  count: number
  /**
   * 该计数当前是否异常。
   *
   * tone 描述"这一项现在有没有问题"，不描述类目本身：
   *   - 火警 0 起属正常，标成异常会让一个红色的 0 站在最前面
   *   - 屏蔽非零即异常 —— 有点位被屏蔽就不再上报，属于要处置的事
   */
  tone: Tone
  /** 图标素材 key（对应 `assets/bigscreen/ebike-v2/fire/alarm/kpi-*.svg`，设计稿原图） */
  icon: 'fire' | 'warn' | 'fault' | 'shield'
  /** ⓘ 说明气泡的标题（设计稿 226:1273 第一行，如「待处置火警」） */
  tipTitle: string
  /** ⓘ 说明气泡的正文（设计稿 226:1273 第二行） */
  tipDesc: string
  /**
   * 旧版 ⓘ 的原生 title 文案（`<title>{{ c.hint }}</title>`）。
   *
   * 新版卡片已改用 tipTitle / tipDesc 气泡，这个字段只为兼容尚未改造的
   * 「实时警情监控」卡而保留 —— 删掉它会让那一版卡片类型检查不过。
   * 两版卡片都改造完成后可一并删除。
   */
  hint: string
}

/**
 * 主机信号四类计数（火灾报警系统档案未建，取演示值）。
 *
 * 版式按设计稿 80:4812：2×2，46×46 图标 + 名称ⓘ + 28px 数值 + 单位「件」。
 * 四类与排列顺序照设计稿：火警 / 预警（上排）、故障 / 屏蔽（下排）。
 *
 * 「预警」承接原先的「通讯异常」计数 —— 通讯中断 / 离线这类信号缺失
 * 尚未定性为设备故障，归到预警档位。
 *
 * 色调按计数推导，不逐条手写：计数为 0 = 这一项现在没问题（正常的 0），
 * 计数大于 0 = 有火警 / 有预警 / 有故障 / 有屏蔽，属异常。
 * 设计稿的占位值正好符合这条规则（火警 12、屏蔽 12 是红；
 * 预警 0、故障 0 是蓝），换成真实计数后配色自动跟对。
 */
export const ALARM_COUNTS: AlarmKpi[] = (
  [
    { key: 'fire', label: '火警', count: 0, icon: 'fire', tipTitle: '待处置火警', tipDesc: '累计尚未处理的火警事件数', hint: '当前处于火警状态的报警点位数量' },
    { key: 'warn', label: '预警', count: 2, icon: 'warn', tipTitle: '待处置预警', tipDesc: '累计尚未处理的预警事件数', hint: '当前处于预警状态的报警点位数量' },
    { key: 'fault', label: '故障', count: 3, icon: 'fault', tipTitle: '待处置故障', tipDesc: '累计尚未处理的故障事件数', hint: '当前处于故障状态的报警点位数量' },
    { key: 'shield', label: '屏蔽', count: 1, icon: 'shield', tipTitle: '当前屏蔽', tipDesc: '累计被屏蔽、不再上报的点位事件数', hint: '被临时屏蔽、不再上报的报警点位数量' },
  ] satisfies Omit<AlarmKpi, 'tone'>[]
).map((c) => ({ ...c, tone: (c.count > 0 ? 'abnormal' : 'normal') as Tone }))

/** 警情档位：决定列表图标（设计稿 80:4899 每条左侧 24×24 图标） */
export type AlarmIcon = 'fire' | 'warn' | 'fault' | 'shield'

export interface AlarmRow {
  key: string
  /**
   * 警情档位文案（火警 / 预警 / 故障 / 屏蔽）。
   *
   * 「实时警情监控」卡按设计稿 80:4899 改用图标表达档位，不再渲染角标；
   * 该字段仍被警情弹窗（alarm-dialog-data.ts 的 detailOf）与二级列表浮层
   * （alarm/alarm-dialog.ts 的类型筛选）使用，不要删。
   */
  badge: string
  /** 列表左侧图标：与档位一一对应（设计稿原图 24×24） */
  icon: AlarmIcon
  /** 事件标题 */
  title: string
  /** 完整时间戳 */
  time: string
  /** 发生位置（卡片列表用的短位置） */
  location: string

  /* ===== 以下为二级列表浮层与警情弹窗用的设备侧信息（卡片列表不渲染） ===== */

  /** 告警设备 */
  device?: string
  /** 告警位置（详细到单元 / 楼层） */
  position?: string
  /** 管理单元（园区/楼栋） */
  unit?: string
  /** 所属系统（火灾报警 / 消防水 / 电气火灾 / 气体灭火 / 防排烟 / 防火门 / 应急疏散 / 消防电源） */
  system?: string
  /** 设备编码 */
  code?: string
  /** 告警值 */
  value?: string
  /** 设备联系人 */
  contact?: string
  /** 设备运行状态（弹窗「设备运行状态」栏） */
  deviceStatus?: string
}

/**
 * 警情设备档案（事件 → 设备侧信息的归属表）
 *
 * 一台设备可以有多条警情（持续报警），事件表只存 key 与告警值，
 * 设备名 / 位置 / 系统 / 编码 / 联系人从这里取 —— 同一台设备在卡片列表、
 * 二级列表浮层、警情弹窗三处的说法不会各写一遍。
 *
 * `short` 是卡片列表那一行显示的短位置（= AlarmRow.location），
 * `position` 是弹窗与二级列表里的详细位置。
 */
interface AlarmDeviceSpec {
  device: string
  short: string
  position: string
  unit: string
  system: string
  code: string
  contact: string
}

const ALARM_DEVICES = {
  gas2f: {
    device: '可燃气体探测器',
    short: '2 号楼 燃气报警器',
    position: '2 号楼 1 单元 厨房',
    unit: '林业大学雄安校区/2 号楼',
    system: '火灾报警',
    code: 'RQ-GAS-2F-0032',
    contact: '张建国 13903331234',
  },
  tempCanteen: {
    device: '缆式感温探测器',
    short: '第一食堂 电缆温度',
    position: '第一食堂 后厨配电箱',
    unit: '林业大学雄安校区/第一食堂',
    system: '电气火灾',
    code: 'RJ-TEMP-C01-0008',
    contact: '赵敏 13903332345',
  },
  evacHospital: {
    device: '疏散通道占用检测器',
    short: '校医院 疏散通道',
    position: '校医院 2 层 疏散通道',
    unit: '林业大学雄安校区/校医院',
    system: '应急疏散',
    code: 'XS-OCC-YY-0014',
    contact: '孙丽 13903336789',
  },
  volt3f: {
    device: '三相电压监测模块',
    short: '3 号楼 2 单元 5 层',
    position: '3 号楼 2 单元 5 层 配电间',
    unit: '林业大学雄安校区/3 号楼',
    system: '消防电源',
    code: 'DY-VOL-3F-0117',
    contact: '李国强 13903335678',
  },
  press1f: {
    device: '消防水压监测终端',
    short: '1 号楼 消火栓',
    position: '1 号楼 1 单元 消火栓',
    unit: '林业大学雄安校区/1 号楼',
    system: '消防水',
    code: 'XJ-PRESS-1F-0021',
    contact: '王海涛 13903339012',
  },
  smoke4f: {
    device: '感烟探测器',
    short: '4 号楼 3 层 走道',
    position: '4 号楼 3 层 走道',
    unit: '林业大学雄安校区/4 号楼',
    system: '火灾报警',
    code: 'YG-SMOKE-4F-0102',
    contact: '陈志强 13903337890',
  },
  leak2f: {
    device: '剩余电流探测器',
    short: '2 号楼 2 单元 配电箱',
    position: '2 号楼 2 单元 1 层 配电箱',
    unit: '林业大学雄安校区/2 号楼',
    system: '电气火灾',
    code: 'DQ-LEAK-2F-0056',
    contact: '张建国 13903331234',
  },
  smokeValve3b: {
    device: '排烟防火阀',
    short: '3 号楼 排烟机房',
    position: '3 号楼 地下室 排烟机房',
    unit: '林业大学雄安校区/3 号楼',
    system: '防排烟',
    code: 'PY-VALVE-3B-0019',
    contact: '刘建军 13903333456',
  },
  gasLib: {
    device: '气体灭火瓶组压力传感器',
    short: '图书馆 气瓶间',
    position: '图书馆 1 层 气瓶间',
    unit: '林业大学雄安校区/图书馆',
    system: '气体灭火',
    code: 'QT-PRESS-LIB-0003',
    contact: '马海燕 13903338901',
  },
  doorMag1f: {
    device: '防火门门磁',
    short: '1 号楼 2 单元 楼梯间',
    position: '1 号楼 2 单元 3 层 楼梯间',
    unit: '林业大学雄安校区/1 号楼',
    system: '防火门',
    code: 'FM-MAG-1F-0027',
    contact: '王海涛 13903339012',
  },
  pumpRoom: {
    device: '消防泵控制柜',
    short: '泵房 1# 消防主泵',
    position: '泵房 1# 消防主泵控制柜',
    unit: '林业大学雄安校区/泵房',
    system: '消防水',
    code: 'BZ-PUMP-1-0002',
    contact: '吴建民 13903334567',
  },
  light2f: {
    device: '应急照明控制器',
    short: '2 号楼 1 层 应急照明',
    position: '2 号楼 1 层 配电间',
    unit: '林业大学雄安校区/2 号楼',
    system: '应急疏散',
    code: 'YJ-LIGHT-2F-0004',
    contact: '孙丽 13903336789',
  },
  hydrantBtn3f: {
    device: '消火栓按钮',
    short: '3 号楼 1 单元 消火栓',
    position: '3 号楼 1 单元 2 层 消火栓箱',
    unit: '林业大学雄安校区/3 号楼',
    system: '火灾报警',
    code: 'XH-BTN-3F-0031',
    contact: '刘建军 13903333456',
  },
} satisfies Record<string, AlarmDeviceSpec>

/** 一条警情事件（设备侧信息按 dev 归属到 ALARM_DEVICES） */
interface AlarmEventSpec {
  key: string
  badge: '火警' | '预警' | '故障' | '屏蔽'
  icon: AlarmIcon
  title: string
  time: string
  dev: keyof typeof ALARM_DEVICES
  value: string
  deviceStatus: string
}

/**
 * 警情事件表（时间倒序：最新在前）
 *
 * 前 5 条（a1–a5）是「实时警情监控」卡一直显示的那几条，可见字段与重构前
 * 完全一致 —— 卡片取前 4 条，所以一级卡的列表内容不受本次扩充影响。
 * a6 起的 21 条给二级列表浮层用：凑够 3 页（10 条/页），让筛选、搜索、
 * 日期区间、分页都是真能用的，而不是在 5 条数据上假装翻页。
 *
 * 口径：四档位与一级卡 KPI 同源（KPI 是**点位状态数**，单位「台」；
 * 这里是**事件**，单位「件」，一台设备可持续上报多条）。
 * 火警当前为 0 —— 与 KPI「火警 0」一致，所以类型筛选选到火警是空表。
 */
const ALARM_EVENTS: AlarmEventSpec[] = [
  { key: 'a1', badge: '预警', icon: 'warn', title: '燃气预警', time: '2026-11-02 15:41', dev: 'gas2f', value: '25%LEL', deviceStatus: '预警（可燃气体浓度超限）' },
  { key: 'a2', badge: '故障', icon: 'fault', title: '欠压故障', time: '2026-11-02 15:12', dev: 'volt3f', value: '176V', deviceStatus: '故障（电压低于下限）' },
  { key: 'a3', badge: '故障', icon: 'fault', title: '通讯中断', time: '2026-11-02 14:55', dev: 'press1f', value: '0.28MPa', deviceStatus: '离线（通讯中断）' },
  { key: 'a4', badge: '预警', icon: 'warn', title: '烟感误报', time: '2026-11-02 14:31', dev: 'tempCanteen', value: '68℃', deviceStatus: '预警（温度超限）' },
  { key: 'a5', badge: '预警', icon: 'warn', title: '疏散通道占用', time: '2026-11-02 13:58', dev: 'evacHospital', value: '占用', deviceStatus: '预警（疏散通道被占用）' },
  { key: 'a6', badge: '预警', icon: 'warn', title: '燃气浓度超限', time: '2026-11-02 11:20', dev: 'gas2f', value: '25%LEL', deviceStatus: '预警（可燃气体浓度超限）' },
  { key: 'a7', badge: '屏蔽', icon: 'shield', title: '探测器屏蔽', time: '2026-11-02 10:15', dev: 'smoke4f', value: '已屏蔽', deviceStatus: '屏蔽（探测器被临时屏蔽，不再上报）' },
  { key: 'a8', badge: '故障', icon: 'fault', title: '欠压故障', time: '2026-11-02 09:36', dev: 'volt3f', value: '176V', deviceStatus: '故障（电压低于下限）' },
  { key: 'a9', badge: '预警', icon: 'warn', title: '剩余电流超限', time: '2026-11-02 08:22', dev: 'leak2f', value: '320mA', deviceStatus: '预警（剩余电流超限）' },
  { key: 'a10', badge: '故障', icon: 'fault', title: '通讯中断', time: '2026-11-01 21:03', dev: 'press1f', value: '无数据', deviceStatus: '离线（通讯中断）' },
  { key: 'a11', badge: '预警', icon: 'warn', title: '电缆温度超限', time: '2026-11-01 18:05', dev: 'tempCanteen', value: '68℃', deviceStatus: '预警（温度超限）' },
  { key: 'a12', badge: '预警', icon: 'warn', title: '疏散通道占用', time: '2026-11-01 14:40', dev: 'evacHospital', value: '占用', deviceStatus: '预警（疏散通道被占用）' },
  { key: 'a13', badge: '故障', icon: 'fault', title: '阀门无反馈', time: '2026-11-01 11:30', dev: 'smokeValve3b', value: '未反馈', deviceStatus: '故障（阀门状态无反馈）' },
  { key: 'a14', badge: '预警', icon: 'warn', title: '燃气浓度超限', time: '2026-11-01 09:12', dev: 'gas2f', value: '22%LEL', deviceStatus: '预警（可燃气体浓度超限）' },
  { key: 'a15', badge: '故障', icon: 'fault', title: '欠压故障', time: '2026-10-31 22:18', dev: 'volt3f', value: '181V', deviceStatus: '故障（电压低于下限）' },
  { key: 'a16', badge: '预警', icon: 'warn', title: '剩余电流超限', time: '2026-10-31 15:09', dev: 'leak2f', value: '305mA', deviceStatus: '预警（剩余电流超限）' },
  { key: 'a17', badge: '预警', icon: 'warn', title: '瓶组压力偏低', time: '2026-10-31 13:25', dev: 'gasLib', value: '3.8MPa', deviceStatus: '预警（瓶组压力低于下限）' },
  { key: 'a18', badge: '故障', icon: 'fault', title: '门磁通讯中断', time: '2026-10-30 20:11', dev: 'doorMag1f', value: '无数据', deviceStatus: '离线（通讯中断）' },
  { key: 'a19', badge: '故障', icon: 'fault', title: '数据异常', time: '2026-10-30 16:27', dev: 'press1f', value: '—', deviceStatus: '故障（上报数据超出量程）' },
  { key: 'a20', badge: '故障', icon: 'fault', title: '阀门无反馈', time: '2026-10-30 09:14', dev: 'smokeValve3b', value: '未反馈', deviceStatus: '故障（阀门状态无反馈）' },
  { key: 'a21', badge: '故障', icon: 'fault', title: '主泵故障', time: '2026-10-29 16:20', dev: 'pumpRoom', value: '未运行', deviceStatus: '故障（主泵故障停机）' },
  { key: 'a22', badge: '预警', icon: 'warn', title: '电池容量不足', time: '2026-10-28 19:02', dev: 'light2f', value: '62%', deviceStatus: '预警（备电容量低于下限）' },
  { key: 'a23', badge: '预警', icon: 'warn', title: '漏电流预警', time: '2026-10-28 10:41', dev: 'leak2f', value: '288mA', deviceStatus: '预警（剩余电流超限）' },
  { key: 'a24', badge: '故障', icon: 'fault', title: '执行机构故障', time: '2026-10-27 17:52', dev: 'smokeValve3b', value: '未动作', deviceStatus: '故障（执行机构未动作）' },
  { key: 'a25', badge: '故障', icon: 'fault', title: '按钮通讯中断', time: '2026-10-27 08:33', dev: 'hydrantBtn3f', value: '无数据', deviceStatus: '离线（通讯中断）' },
  { key: 'a26', badge: '预警', icon: 'warn', title: '瓶组压力偏低', time: '2026-10-26 09:48', dev: 'gasLib', value: '3.9MPa', deviceStatus: '预警（瓶组压力低于下限）' },
]

/**
 * 实时警情（设计稿 80:4899 列表容器：图标 + 事件名/地点两行 + 右侧时间）
 *
 * 图标按档位取设计稿原图：故障 → 问号（#FFA600）、火警 → 火（#FF8080）、
 * 预警 → 警灯（#FF8080）、屏蔽 → 眼睛（#92DBFF）。
 *
 * 这一份是**全站大屏警情的唯一数据源**：一级卡取前 4 条，二级列表浮层取全量
 * （`alarm/alarm-dialog.ts`），警情弹窗按 key 取详情（`alarm-dialog-data.ts`）。
 * 不要在别处再抄一份警情表。
 */
export const ALARM_ROWS: AlarmRow[] = ALARM_EVENTS.map((e) => {
  const d = ALARM_DEVICES[e.dev]
  return {
    key: e.key,
    badge: e.badge,
    icon: e.icon,
    title: e.title,
    time: e.time,
    location: d.short,
    device: d.device,
    position: d.position,
    unit: d.unit,
    system: d.system,
    code: d.code,
    contact: d.contact,
    value: e.value,
    deviceStatus: e.deviceStatus,
  }
})

/**
 * 消防水系统告警（演示数据）
 *
 * 「消防用水监控」卡的最近警情专用，与上面的 ALARM_ROWS 是两套：
 *   - ALARM_ROWS      跨系统总览，给右侧「实时警情监控」卡用（火警 / 故障 /
 *                      屏蔽 / 通讯异常四类计数下的全系统警情）
 *   - WATER_ALARM_ROWS 只给消防水卡用 —— 卡片本身是水系统监控，列表里却挂着
 *                      燃气预警、欠压故障这些别的系统的告警，值班员会以为水
 *                      系统出了燃气问题。按系统收口后只留水系统自己的告警。
 *
 * 设备与部件名取平台消防管网监控档案（config/subsystem-profiles.ts 的
 * `pipeline`）：液位探测器 / 压力探测器 / 流量传感器 / 阀门探测装置 /
 * 末端试水装置 / 消防泵；位置沿用本页其它列表的「楼栋 + 部位」写法。
 *
 * 角标只有「故障 / 预警」两类，语义与 ALARM_ROWS 一致（统一异常红，
 * 档位由文案承担）。
 */
export const WATER_ALARM_ROWS: AlarmRow[] = [
  { key: 'w1', badge: '预警', icon: 'warn', title: '管网压力偏低', time: '2026-11-02 15:41', location: '3 号楼 2 单元 立管' },
  { key: 'w2', badge: '故障', icon: 'fault', title: '阀门状态异常', time: '2026-11-02 15:12', location: '1 号楼 消火栓环网阀门' },
  { key: 'w3', badge: '预警', icon: 'warn', title: '消防水箱液位低', time: '2026-11-02 14:55', location: '消防水箱 液位探测器' },
  { key: 'w4', badge: '故障', icon: 'fault', title: '消防主泵故障', time: '2026-11-02 14:31', location: '泵房 1# 消防主泵' },
  { key: 'w5', badge: '预警', icon: 'warn', title: '末端试水装置启动', time: '2026-11-02 13:58', location: '2 号楼 末端试水装置' },
]

// ============================================================
// 消防保障系统概况
// ============================================================

export interface AssuranceMetric {
  label: string
  value: string
  unit?: string
  /** 阈值说明（正常区间） */
  threshold?: string
  tone?: Tone
}

export interface AssuranceBlock {
  key: string
  name: string
  metrics: AssuranceMetric[]
  /** 24 点趋势（仅消防水压力） */
  trend?: number[]
  trendLabel?: string
  pending?: boolean
}

const waterPressureSpec = metricSpec('pipeline', 'pipe_pressure', 'pressure')
const waterLevelSpec = metricSpec('pipeline', 'water_level', 'level')
const gasSpec = metricSpec('gas', 'cylinder_pressure', 'pressure')
const smokeSpec = metricSpec('smoke', 'fan_pressure', 'diffPressure')

export const ASSURANCE_BLOCKS: AssuranceBlock[] = [
  {
    key: 'water',
    name: '消防水',
    metrics: [
      {
        label: '最不利压力',
        value: '0.32',
        unit: waterPressureSpec.unit,
        threshold: `正常 ${waterPressureSpec.low.toFixed(2)}~${waterPressureSpec.high.toFixed(2)}`,
      },
      {
        label: '水池水位',
        value: '4.20',
        unit: waterLevelSpec.unit,
        threshold: `正常 ${waterLevelSpec.low.toFixed(2)}~${waterLevelSpec.high.toFixed(2)}`,
      },
      {
        label: '末端试水 / 阀门',
        value: `${deviceCount('pipeline', 'hydrant_test')} / ${deviceCount('pipeline', 'valve_switch')}`,
        unit: '处',
      },
    ],
    trend: [
      0.41, 0.39, 0.38, 0.36, 0.35, 0.34, 0.33, 0.34, 0.32, 0.33, 0.34, 0.32,
      0.31, 0.32, 0.33, 0.32, 0.31, 0.30, 0.32, 0.33, 0.32, 0.32, 0.31, 0.32,
    ],
    trendLabel: '24h 最不利压力趋势',
  },
  {
    key: 'gas',
    name: '气体灭火',
    metrics: [
      {
        label: '最低钢瓶压力',
        value: '1.28',
        unit: gasSpec.unit,
        threshold: `正常 ${gasSpec.low.toFixed(2)}~${gasSpec.high.toFixed(2)}`,
      },
      { label: '钢瓶探测器', value: String(deviceCount('gas', 'cylinder_pressure')), unit: '只' },
    ],
  },
  {
    key: 'smoke',
    name: '防排烟',
    metrics: [
      {
        label: '风机压差',
        value: '218',
        unit: smokeSpec.unit,
        threshold: `正常 ${smokeSpec.low}~${smokeSpec.high}`,
      },
      { label: '压差探测器', value: String(deviceCount('smoke', 'fan_pressure')), unit: '只' },
    ],
  },
  {
    key: 'power',
    name: '消防电源',
    metrics: [],
    pending: true,
  },
]
