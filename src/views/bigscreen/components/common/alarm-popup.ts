/**
 * alarm-popup.ts — 大屏警情弹窗的状态单例
 *
 * 弹窗本体只有一个实例（宿主组件 BigscreenAlarmHost 渲染），
 * 但打开它的入口有两个：
 *   ① SSE 推送：告警落库后服务端广播，匹配企业的所有大屏自动弹窗
 *   ② 手动点行：页面里点警情行打开同一条警情
 *
 * 两个入口写同一份状态，就不会有「两个遮罩叠在一起」的情况。
 */
import { ref } from 'vue'
import type { AlarmConfirmPayload, AlarmDetail } from './alarm-dialog-data'

/** 当前弹窗内容 */
const detail = ref<AlarmDetail | null>(null)
/** 弹窗是否打开 */
const visible = ref(false)

/** 核实处置的回调（页面可注册自己的反馈，如顶部反馈条） */
type ConfirmHandler = (payload: AlarmConfirmPayload) => void
let confirmHandler: ConfirmHandler | null = null

/** 打开弹窗 */
export function showAlarmPopup(d: AlarmDetail) {
  detail.value = d
  visible.value = true
}

/** 关闭弹窗 */
export function closeAlarmPopup() {
  visible.value = false
}

/** 注册核实处置回调（页面卸载时传 null 注销） */
export function setAlarmConfirmHandler(fn: ConfirmHandler | null) {
  confirmHandler = fn
}

/** 触发核实处置回调 */
export function emitAlarmConfirm(payload: AlarmConfirmPayload) {
  confirmHandler?.(payload)
}

/** 是否有页面注册了回调 */
export function hasAlarmConfirmHandler(): boolean {
  return confirmHandler !== null
}

/** 弹窗状态（组件里用） */
export function useAlarmPopup() {
  return { detail, visible, show: showAlarmPopup, close: closeAlarmPopup }
}
