/**
 * test-data.service.ts — 测试数据管理（告警/隐患/设备）
 * 用途：为 Agent 数据链提供可见可改的测试数据，不参与业务权限
 */

import db from '../config/db.js'
import { broadcastAlarm } from './alarm-push.service.js'

// ===== 通用分页 =====
interface PageParams {
  page?: number
  size?: number
  keyword?: string
  enterpriseId?: number
  status?: string
}

function pageSkip(p: PageParams) {
  const page = +(p.page || 1)
  const size = +(p.size || 20)
  return { page, size, skip: (page - 1) * size }
}

// ============================================================
// 企业列表（下拉用）
// ============================================================
export async function getEnterprises() {
  const list = await db.enterprise.findMany({
    where: { deletedAt: null },
    orderBy: { id: 'asc' },
    select: { id: true, name: true, groups: true },
  })
  return list.map((e: any) => ({ id: e.id, name: e.name, groups: JSON.parse(e.groups || '[]') }))
}

// ============================================================
// 告警
// ============================================================
export async function getAlarms(p: PageParams) {
  const { page, size, skip } = pageSkip(p)
  const where: any = {}
  if (p.keyword) where.point = { contains: p.keyword }
  if (p.enterpriseId) where.enterpriseId = p.enterpriseId
  if (p.status) where.status = p.status

  const [data, total] = await Promise.all([
    db.alarm.findMany({
      where,
      include: { enterprise: { select: { id: true, name: true } } },
      orderBy: { occurredAt: 'desc' },
      skip,
      take: size,
    }),
    db.alarm.count({ where }),
  ])
  return {
    data: data.map((a: any) => ({
      ...a,
      enterpriseName: a.enterprise?.name || '',
      enterprise: undefined,
    })),
    total,
  }
}

/** 告警录入：点位必填；设备未指定时自动挂该企业第一个设备（没有则自动创建）
 *
 * 落库成功后向 SSE 订阅者广播「有新的了」——
 * 只在 create 时广播：编辑/删除历史告警不该触发大屏弹窗。
 *
 * pushToScreen 控制是否推送到大屏：触发页的「推送到大屏」勾选项关闭时，
 * 只落库不推送（便于先备好测试数据，再按需触发弹窗）。
 */
export async function createAlarm(form: {
  point: string
  type: string
  level: string
  status?: string
  occurredAt: string
  enterpriseId: number
  deviceId?: number
  pushToScreen?: boolean
}) {
  let deviceId = form.deviceId
  if (!deviceId) {
    let d = await db.device.findFirst({ where: { enterpriseId: form.enterpriseId } })
    if (!d) {
      d = await db.device.create({
        data: { name: `自动-${form.point}`, type: '手动', status: '在线', enterpriseId: form.enterpriseId },
      })
    }
    deviceId = d.id
  }
  const alarm = await db.alarm.create({
    data: {
      point: form.point,
      type: form.type,
      level: form.level,
      status: form.status || '未处理',
      occurredAt: new Date(form.occurredAt),
      enterpriseId: form.enterpriseId,
      deviceId,
    },
  })
  // 先落库、后广播：落库失败则不推送，大屏不会弹出半条告警
  if (form.pushToScreen !== false) {
    broadcastAlarm(alarm.id, alarm.enterpriseId)
  }
  return alarm
}

/**
 * 按 id 查单条告警详情（SSE 推送后前端按 id 取详情用）
 *
 * 带上 device / enterprise 关联字段，供大屏弹窗直接组装内容。
 */
export async function getAlarmById(id: number) {
  const a = await db.alarm.findUnique({
    where: { id },
    include: {
      device: true,
      enterprise: true,
    },
  })
  if (!a) return null
  return {
    ...a,
    enterpriseName: a.enterprise?.name || '',
  }
}

/**
 * 把一条已有告警重新推送到大屏
 *
 * 不新建记录 —— 直接按该告警 id 广播，大屏据此拉详情并弹窗。
 * 用于「已有告警重复演示」的场景：省去每次新增一条的步骤。
 *
 * @returns 推送的告警信息；告警不存在返回 null
 */
export async function pushAlarm(id: number) {
  const a = await db.alarm.findUnique({
    where: { id },
    select: { id: true, enterpriseId: true },
  })
  if (!a) return null
  broadcastAlarm(a.id, a.enterpriseId)
  return { id: a.id, enterpriseId: a.enterpriseId }
}

export async function updateAlarm(id: number, form: Partial<{
  point: string; type: string; level: string; status: string; occurredAt: string
}>) {
  const data: any = { ...form }
  if (form.occurredAt) data.occurredAt = new Date(form.occurredAt)
  return db.alarm.update({ where: { id }, data })
}

export async function removeAlarm(id: number) {
  return db.alarm.delete({ where: { id } })
}

// ============================================================
// 隐患
// ============================================================
export async function getHazards(p: PageParams) {
  const { page, size, skip } = pageSkip(p)
  const where: any = {}
  if (p.keyword) where.location = { contains: p.keyword }
  if (p.enterpriseId) where.enterpriseId = p.enterpriseId
  if (p.status) where.status = p.status

  const [data, total] = await Promise.all([
    db.hazard.findMany({
      where,
      include: { enterprise: { select: { id: true, name: true } } },
      orderBy: { foundAt: 'desc' },
      skip,
      take: size,
    }),
    db.hazard.count({ where }),
  ])
  return {
    data: data.map((h: any) => ({ ...h, enterpriseName: h.enterprise?.name || '', enterprise: undefined })),
    total,
  }
}

export async function createHazard(form: {
  location: string
  category: string
  level: string
  status?: string
  foundAt: string
  description?: string
  enterpriseId: number
}) {
  return db.hazard.create({
    data: {
      location: form.location,
      category: form.category,
      level: form.level,
      status: form.status || '未整改',
      foundAt: new Date(form.foundAt),
      description: form.description || '',
      enterpriseId: form.enterpriseId,
    },
  })
}

export async function updateHazard(id: number, form: Partial<{
  location: string; category: string; level: string; status: string; foundAt: string; description: string
}>) {
  const data: any = { ...form }
  if (form.foundAt) data.foundAt = new Date(form.foundAt)
  return db.hazard.update({ where: { id }, data })
}

export async function removeHazard(id: number) {
  return db.hazard.delete({ where: { id } })
}

// ============================================================
// 设备
// ============================================================
export async function getDevices(p: PageParams) {
  const { page, size, skip } = pageSkip(p)
  const where: any = {}
  if (p.keyword) where.name = { contains: p.keyword }
  if (p.enterpriseId) where.enterpriseId = p.enterpriseId
  if (p.status) where.status = p.status

  const [data, total] = await Promise.all([
    db.device.findMany({
      where,
      include: { enterprise: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: size,
    }),
    db.device.count({ where }),
  ])
  return {
    data: data.map((d: any) => ({ ...d, enterpriseName: d.enterprise?.name || '', enterprise: undefined })),
    total,
  }
}

export async function createDevice(form: {
  name: string
  type: string
  status?: string
  location?: string
  enterpriseId: number
}) {
  return db.device.create({
    data: {
      name: form.name,
      type: form.type,
      status: form.status || '在线',
      location: form.location || '',
      enterpriseId: form.enterpriseId,
    },
  })
}

export async function updateDevice(id: number, form: Partial<{
  name: string; type: string; status: string; location: string
}>) {
  return db.device.update({ where: { id }, data: { ...form } })
}

export async function removeDevice(id: number) {
  return db.device.delete({ where: { id } })
}
