/**
 * alarm-push.service.ts — 告警实时推送（SSE）
 *
 * 职责：维护 SSE 订阅者集合，在新告警落库成功后把「有新的了」通知推给所有订阅者。
 *
 * 载荷只带 alarmId，不带详情：
 *   详情需要 device / enterprise 关联字段，序列化进推送帧会与 REST 口径重复且易漂移。
 *   推送只负责通知前端「有新告警了」，详情由前端按 id 走 GET 接口取，保持单一事实源。
 *
 * 订阅表放内存：demo 单实例部署 + 人工触发级别告警量，内存 Map 足够。
 *   多实例部署时需换成 Redis Pub/Sub（见计划「未决风险」）。
 */

import type { Response } from 'express'

/** 一个 SSE 订阅者 */
interface Subscriber {
  id: number
  res: Response
}

/** 订阅者集合 */
const subscribers = new Map<number, Subscriber>()

/** 订阅者自增 id */
let seq = 0

/**
 * 注册一个 SSE 订阅者
 * @param res 已被写成 text/event-stream 的响应对象
 * @returns 取消订阅函数（连接关闭时调用）
 */
export function subscribe(res: Response): () => void {
  const id = ++seq
  subscribers.set(id, { id, res })

  // retry: 客户端断线后 3s 自动重连（EventSource 原生支持）
  try {
    res.write('retry: 3000\n\n')
  } catch {
    subscribers.delete(id)
  }

  return () => {
    subscribers.delete(id)
  }
}

/** 当前订阅者数量（供健康检查/调试用） */
export function subscriberCount(): number {
  return subscribers.size
}

/**
 * 广播一条新告警
 *
 * 只通知「有新的了」，不携带详情 —— 详情由前端按 alarmId 拉取。
 *
 * 写失败即视为该连接已断开，直接移除，避免向僵尸连接反复写。
 */
export function broadcastAlarm(alarmId: number, enterpriseId: number): void {
  if (subscribers.size === 0) return

  const payload = `event: alarm\ndata: ${JSON.stringify({ alarmId, enterpriseId })}\n\n`

  for (const s of subscribers.values()) {
    try {
      s.res.write(payload)
    } catch {
      subscribers.delete(s.id)
    }
  }
}
