/**
 * useAlarmPush.ts — 大屏告警实时推送接入
 *
 * 职责：订阅服务端 SSE → 按 alarmId 拉告警详情 → 映射成弹窗所需的 AlarmDetail。
 *
 * 企业匹配：SSE 帧自带告警的 enterpriseId，可在拉详情之前判断是否属于本大屏，
 * 由调用方通过 matchEnterprise 传入判定口径（当前登录用户当前选中的企业）。
 *
 * 与警情弹窗的关系：
 *   弹窗组件与字段类型都在公共目录 components/common/，组件本身不归本 composable 管。
 *   本 composable 独立完成「真实告警记录 → AlarmDetail」的映射，
 *   大屏宿主把结果塞进共享弹窗状态即可。
 */

import { onBeforeUnmount, onMounted, ref } from 'vue'
import { subscribeAlarms, type AlarmPushEvent } from '@/api/alarm-push'
import request from '@/utils/request'
import type {
  AlarmDetail,
  AlarmDeviceInfo,
  AlarmCompanyInfo,
  AlarmTimelineItem,
} from '@/views/bigscreen/components/common/alarm-dialog-data'

/** 服务端告警记录（含 device / enterprise 关联） */
interface AlarmRecord {
  id: number
  deviceId: number
  point: string
  type: string
  level: string
  status: string
  occurredAt: string
  createdAt: string
  enterpriseId: number
  enterpriseName?: string
  device?: {
    id: number
    name: string
    type: string
    status: string
    location: string
  }
  enterprise?: {
    id: number
    name: string
    code?: string
    dimALevel1?: string
    dimALevel2?: string
    dimALevel3?: string
    dimB?: string
    dimCCode?: string
    dimCName?: string
    dimCSectionCode?: string
    dimCSectionName?: string
    region?: string
    contactName?: string
    contactPhone?: string
    address?: string
    tags?: string
  }
}

/** 字段缺失时的占位（弹窗本身就有「-」的展示惯例） */
const DASH = '-'
/** 设备联系人缺省文案（与演示数据保持同一口径） */
const NO_CONTACT = '暂无联系人'

/** 取第一个非空字符串 */
function firstText(...vals: (string | undefined | null)[]): string {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return ''
}

/** 解析 JSON 数组字段（如 enterprise.tags），失败返回空数组 */
function parseTags(raw?: string): string[] {
  if (!raw) return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.map((x) => String(x)) : []
  } catch {
    return []
  }
}

/** 时间格式化：YYYY-MM-DD HH:mm:ss */
function fmtTime(v?: string | Date | null): string {
  if (!v) return DASH
  const d = v instanceof Date ? v : new Date(v)
  if (Number.isNaN(d.getTime())) return DASH
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** 告警类型 → 弹窗标题 */
function titleOf(type: string): string {
  if (/火警/.test(type)) return '发生火警'
  if (/故障/.test(type)) return '发生故障'
  if (/预警/.test(type)) return '发生预警'
  return '发生告警'
}

/**
 * 报警单位信息
 *
 * Enterprise 表无 type / riskLevel / owner 字段，对应到实际存在的字段：
 *   tag       ← tags（JSON 数组）或 dimALevel1
 *   type      ← dimCSectionName（行业分类名称）或 dimCName
 *   riskLevel ← 无对应字段，用告警等级 level 兜底
 *   owner     ← contactName（联系人）
 */
function buildCompany(a: AlarmRecord): AlarmCompanyInfo {
  const e = a.enterprise
  const tags = parseTags(e?.tags)
  return {
    name: firstText(e?.name, a.enterpriseName) || DASH,
    tag: firstText(tags.join('、'), e?.dimALevel1, e?.dimALevel2, e?.dimALevel3) || DASH,
    type: firstText(e?.dimCSectionName, e?.dimCName, e?.dimCCode) || DASH,
    riskLevel: firstText(a.level) || DASH,
    owner: firstText(e?.contactName, e?.contactPhone) || DASH,
    address: firstText(e?.address, e?.region) || DASH,
  }
}

/** 报警设备信息 */
function buildDevice(a: AlarmRecord): AlarmDeviceInfo {
  const d = a.device
  return {
    device: firstText(d?.name, a.point) || DASH,
    position: firstText(d?.location) || DASH,
    content: firstText(a.type) || DASH,
    unit: firstText(a.enterprise?.name, a.enterpriseName) || DASH,
    latestAt: fmtTime(a.occurredAt),
    firstAt: fmtTime(a.createdAt || a.occurredAt),
    code: d?.id ? String(d.id) : DASH,
    value: DASH,
    image: DASH,
    contact: firstText(a.enterprise?.contactName, a.enterprise?.contactPhone) || NO_CONTACT,
  }
}

/** 持续报警数据（倒序：最新在前） */
function buildTimeline(a: AlarmRecord): AlarmTimelineItem[] {
  return [{ time: fmtTime(a.occurredAt), type: firstText(a.type) || '告警' }]
}

/**
 * 真实告警记录 → 弹窗详情
 *
 * 任何字段缺失都回退占位符，不抛错 —— 拉不到详情就不弹窗，而不是让大屏报错。
 */
export function toAlarmDetail(a: AlarmRecord): AlarmDetail {
  return {
    key: String(a.id),
    title: titleOf(a.type || ''),
    enterpriseId: a.enterpriseId,
    company: buildCompany(a),
    timeline: buildTimeline(a),
    device: buildDevice(a),
    deviceStatus: firstText(a.device?.status) || DASH,
  }
}

/** 按 id 拉告警详情；拉不到返回 null */
export async function fetchAlarmDetail(alarmId: number): Promise<AlarmDetail | null> {
  try {
    const res = await request.get(`/test-data/alarms/${alarmId}`)
    const record = (res as any)?.data as AlarmRecord | undefined
    if (!record || typeof record.id !== 'number') return null
    return toAlarmDetail(record)
  } catch {
    // 详情拉取失败不打断大屏，只是不弹窗
    return null
  }
}

/** 大屏告警推送订阅的附加选项 */
export interface AlarmPushOptions {
  /**
   * 企业匹配：返回 true 才弹窗。
   *
   * SSE 帧自带告警的 enterpriseId，在拉详情之前就能判断，
   * 因此「本大屏的企业」与「告警的企业」不匹配时可直接跳过，不产生多余请求。
   *
   * 不传 = 不做企业过滤（所有企业的告警都弹）。
   */
  matchEnterprise?: (enterpriseId: number) => boolean
}

/**
 * 大屏告警推送订阅
 *
 * @param onDetail 拉到详情并映射成功后回调（弹窗由调用方控制）
 * @param options 企业匹配等附加条件
 * @returns 停止订阅的函数（供非组件环境手动调用）
 */
export function useAlarmPush(
  onDetail: (detail: AlarmDetail) => void,
  options: AlarmPushOptions = {},
) {
  const connected = ref(false)
  let stop: (() => void) | null = null

  function handleEvent(e: AlarmPushEvent) {
    // 企业不匹配：本大屏不弹窗，直接丢弃这条通知
    if (options.matchEnterprise && !options.matchEnterprise(e.enterpriseId)) return
    void fetchAlarmDetail(e.alarmId).then((detail) => {
      if (detail) onDetail(detail)
    })
  }

  onMounted(() => {
    stop = subscribeAlarms(handleEvent, () => {
      connected.value = false
    })
    connected.value = true
  })

  onBeforeUnmount(() => {
    stop?.()
    stop = null
    connected.value = false
  })

  return { connected }
}
