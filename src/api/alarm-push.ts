/**
 * alarm-push.ts — 告警实时推送（SSE）客户端
 *
 * 用浏览器原生 EventSource：
 *   - 自带断线自动重连（间隔由服务端 `retry:` 控制）
 *   - 自带 Last-Event-ID 续传头
 *   - 不引入任何新依赖
 *
 * 原生 EventSource 不能带自定义请求头，因此本通道设计为免鉴权
 * （服务端端点与 test-data 同一豁免口径，仅本地 Demo 开放）。
 * 若将来要带鉴权头，需降级为 fetch + ReadableStream 手工解析 SSE 帧。
 */

/** SSE 推送帧内容 */
export interface AlarmPushEvent {
  /** 新告警 id（详情按此 id 走 GET 接口取） */
  alarmId: number
  /** 所属企业 id */
  enterpriseId: number
}

/** SSE 连接异常时的回调（用于诊断，不影响弹窗逻辑） */
export type AlarmPushErrorHandler = (err: Event) => void

/**
 * 订阅告警推送
 *
 * @param onAlarm 收到新告警通知时回调
 * @param onError 连接异常时回调（可选）
 * @returns 取消订阅函数
 */
export function subscribeAlarms(
  onAlarm: (e: AlarmPushEvent) => void,
  onError?: AlarmPushErrorHandler,
): () => void {
  const es = new EventSource('/api/alarm-push/subscribe')

  // 具名事件：与服务端 `event: alarm` 对应
  es.addEventListener('alarm', (ev) => {
    try {
      const payload = JSON.parse((ev as MessageEvent).data) as AlarmPushEvent
      if (typeof payload?.alarmId === 'number') onAlarm(payload)
    } catch {
      // 坏帧直接忽略，不打断连接
    }
  })

  es.onerror = (err) => {
    // EventSource 自带重连，这里只做诊断上报
    onError?.(err)
  }

  return () => {
    es.close()
  }
}
