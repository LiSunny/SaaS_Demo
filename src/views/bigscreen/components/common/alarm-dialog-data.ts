/**
 * alarm-dialog-data.ts — 警情弹窗的数据契约（公共）
 *
 * 这里只放「弹窗本身要什么」：字段类型 + 核实处置选项。
 * 各大屏的演示数据（消防/水系统的警情表）留在各自业务目录，
 * 用本文件的类型组装 —— 同一套弹窗、同一份字段口径，不因页面不同而分叉。
 */

/** 报警单位信息 */
export interface AlarmCompanyInfo {
  /** 企业名称 */
  name: string
  /** 企业标签 */
  tag: string
  /** 企业类型 */
  type: string
  /** 风险等级 */
  riskLevel: string
  /** 负责人 */
  owner: string
  /** 详细地址 */
  address: string
}

/** 报警设备信息 */
export interface AlarmDeviceInfo {
  /** 告警设备 */
  device: string
  /** 告警位置 */
  position: string
  /** 告警内容（火警 / 故障 / 预警） */
  content: string
  /** 管理单元 */
  unit: string
  /** 最新报警时间 */
  latestAt: string
  /** 首次报警时间 */
  firstAt: string
  /** 设备编码 */
  code: string
  /** 告警值 */
  value: string
  /** 告警图片 */
  image: string
  /** 设备联系人 */
  contact: string
}

/** 持续报警数据的一条 */
export interface AlarmTimelineItem {
  /** 报警时间 */
  time: string
  /** 报警类型 */
  type: string
}

/** 警情详情：弹窗的全部内容来源 */
export interface AlarmDetail {
  /** 警情 key（与列表行的 key 对应，提交处置时回传） */
  key: string
  /** 弹窗标题（发生火警 / 发生故障 …） */
  title: string
  /** 所属企业 id（真实告警才有；演示数据不带） */
  enterpriseId?: number
  /** 报警单位信息 */
  company: AlarmCompanyInfo
  /** 持续报警数据（倒序：最新在前） */
  timeline: AlarmTimelineItem[]
  /** 报警设备信息 */
  device: AlarmDeviceInfo
  /** 设备运行状态 */
  deviceStatus: string
}

/** 核实处置的提交载荷 */
export interface AlarmConfirmPayload {
  /** 警情 key（与列表行的 key 对应） */
  key: string
  /** 告警内容 */
  content: string
  /** 核实结果 */
  verify: string
  /** 处理结果 */
  handle: string
  /** 处理说明 */
  remark: string
}

/** 核实结果选项（设计稿 #200:1219 的 radio-group，四选一） */
export const VERIFY_OPTIONS = ['火警', '故障', '误报', '测试'] as const

/** 处理结果选项（设计稿 #200:1260 的 radio-group，三选一） */
export const HANDLE_OPTIONS = ['火警排除', '转隐患处置', '生成真实警情'] as const

/**
 * 核实结果的默认选中项
 *
 * 取该警情自身的类型 —— 设计稿里「发生火警」对应选中「火警」，同理
 * 故障类警情默认选「故障」。「预警」不在四个选项里（预警 = 通讯中断类），
 * 落到「故障」。
 */
export function defaultVerifyOf(content: string): string {
  if ((VERIFY_OPTIONS as readonly string[]).includes(content)) return content
  if (content === '预警') return '故障'
  return VERIFY_OPTIONS[0]
}
