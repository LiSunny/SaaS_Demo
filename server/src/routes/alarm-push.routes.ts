/**
 * alarm-push.routes.ts — 告警实时推送通道（SSE）
 *
 * GET /api/alarm-push/subscribe
 *   → text/event-stream 长连接，事件流形式推送新告警通知
 *
 * 免登录（与 test-data 路由同一豁免口径，仅本地 Demo 开放）。
 */

import { Router } from 'express'
import { subscribe, subscriberCount } from '../services/alarm-push.service.js'

const router = Router()

/** 心跳间隔：25s
 *
 * 必须有心跳，否则空闲长连接会被两侧掐断：
 *   - server.timeout = 60000（server/src/index.ts）
 *   - Nginx proxy_read_timeout 默认 60s
 * 25s 的注释行既能保活，又能让代理看到连接仍然活跃。
 */
const HEARTBEAT_INTERVAL = 25_000

router.get('/subscribe', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    // 让 Nginx 自行关闭响应缓冲，否则 SSE 事件会被攒着不发
    'X-Accel-Buffering': 'no',
  })
  res.flushHeaders?.()

  const unsubscribe = subscribe(res)

  const heartbeat = setInterval(() => {
    try {
      // SSE 注释行：客户端会忽略，但能让代理看到活跃
      res.write(': keepalive\n\n')
    } catch {
      // 写失败说明连接已断，close 事件会负责清理
    }
  }, HEARTBEAT_INTERVAL)

  // 客户端断开（关标签页 / 断网）时清理订阅与定时器
  req.on('close', () => {
    clearInterval(heartbeat)
    unsubscribe()
  })
})

/** 订阅者数量（调试用） */
router.get('/subscribers', (_req, res) => {
  res.json({ code: 0, message: 'ok', data: { count: subscriberCount() } })
})

export { router as alarmPushRouter }
