/**
 * test-data.ts — 测试数据管理 API（告警/隐患/设备）
 * 走真实 HTTP API（Agent 数据链测试工具）
 */
import request from '@/utils/request'

export interface TestEnterprise {
  id: number
  name: string
  groups: string[]
}

export interface AlarmItem {
  id: number
  point: string
  type: string
  level: string
  status: string
  occurredAt: string
  enterpriseId: number
  enterpriseName: string
}

/** 告警详情（告警 + 关联设备 + 关联企业） */
export interface AlarmDetail extends AlarmItem {
  deviceId: number
  createdAt: string
  device: {
    id: number
    name: string
    type: string
    status: string
    location: string
  } | null
  enterprise: {
    id: number
    name: string
    contactName: string
    contactPhone: string
    address: string
    region: string
  } | null
}

export interface HazardItem {
  id: number
  location: string
  category: string
  level: string
  status: string
  foundAt: string
  description: string
  enterpriseId: number
  enterpriseName: string
}

export interface DeviceItem {
  id: number
  name: string
  type: string
  status: string
  location: string
  enterpriseId: number
  enterpriseName: string
}

export interface Paginated<T> {
  data: T[]
  total: number
}

export interface Query {
  page?: number
  size?: number
  keyword?: string
  enterpriseId?: number
  status?: string
}

// ===== 企业（下拉） =====
export async function getEnterprises(): Promise<TestEnterprise[]> {
  const res = await request.get('/test-data/enterprises')
  return (res as any).data
}

/**
 * 探测本机局域网 IPv4（手机扫码访问用）
 *
 * 浏览器拿不到本机局域网 IP，只能由服务端用 os.networkInterfaces() 探测。
 * 返回值是排序后的裸 IP 列表，端口/协议由前端按当前页面 location 拼装。
 */
export async function getNetworkAddresses(): Promise<string[]> {
  const res = await request.get('/test-data/network-addresses')
  return (res as any).data?.addresses ?? []
}

// ===== 告警 =====
export async function getAlarms(q: Query): Promise<Paginated<AlarmItem>> {
  const res = await request.get('/test-data/alarms', { params: q })
  return (res as any).data
}
/**
 * 取单条告警详情（告警 + 关联设备 + 关联企业）
 *
 * 移动端详情页的数据源；与 SSE 推送后大屏拉详情走的是同一个服务端口径。
 */
export async function getAlarmById(id: number): Promise<AlarmDetail> {
  const res = await request.get(`/test-data/alarms/${id}`)
  return (res as any).data
}
export async function createAlarm(form: any) {
  const res = await request.post('/test-data/alarms', form)
  return (res as any).data
}
export async function updateAlarm(id: number, form: any) {
  const res = await request.put(`/test-data/alarms/${id}`, form)
  return (res as any).data
}
export async function deleteAlarm(id: number) {
  await request.delete(`/test-data/alarms/${id}`)
}
/**
 * 把一条已有告警重新推送到大屏
 *
 * 不新建记录 —— 服务端按该 id 广播，SSE 推给大屏后大屏自动弹窗。
 * 用于「已有告警重复演示」，省去每次新增一条。
 */
export async function pushAlarm(id: number) {
  const res = await request.post(`/test-data/alarms/${id}/push`)
  return (res as any).data
}

// ===== 隐患 =====
export async function getHazards(q: Query): Promise<Paginated<HazardItem>> {
  const res = await request.get('/test-data/hazards', { params: q })
  return (res as any).data
}
export async function createHazard(form: any) {
  const res = await request.post('/test-data/hazards', form)
  return (res as any).data
}
export async function updateHazard(id: number, form: any) {
  const res = await request.put(`/test-data/hazards/${id}`, form)
  return (res as any).data
}
export async function deleteHazard(id: number) {
  await request.delete(`/test-data/hazards/${id}`)
}

// ===== 设备 =====
export async function getDevices(q: Query): Promise<Paginated<DeviceItem>> {
  const res = await request.get('/test-data/devices', { params: q })
  return (res as any).data
}
export async function createDevice(form: any) {
  const res = await request.post('/test-data/devices', form)
  return (res as any).data
}
export async function updateDevice(id: number, form: any) {
  const res = await request.put(`/test-data/devices/${id}`, form)
  return (res as any).data
}
export async function deleteDevice(id: number) {
  await request.delete(`/test-data/devices/${id}`)
}
