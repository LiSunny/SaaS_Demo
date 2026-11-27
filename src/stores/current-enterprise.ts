/**
 * current-enterprise.ts — 当前选中的企业（单一事实源）
 *
 * 口径：顶栏「当前企业」切换器（EnterpriseSwitcher）选中的那个企业。
 *   - 持久化在 localStorage（大屏常以 window.open 另开窗口，与主窗口同源共享）
 *   - 切换时写 store，别的页面（同一窗口）跟着变
 *   - 别的窗口改了 localStorage，本窗口靠 'storage' 事件同步（见 main.ts）
 *
 * 为什么要有这个 store：原先选择只存在 EnterpriseSwitcher 的组件内 ref 里，
 * 别的组件读不到（只能直接翻 localStorage 兜底），大屏那边更没法知道
 * 「当前选中的是哪个企业」—— 告警推送的企业匹配就卡在这。
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'

/** localStorage 键：与 EnterpriseSwitcher 原先的键名保持一致 */
const STORAGE_KEY_ENT = 'demo-enterprise-id'
/** localStorage 键：岗位 */
const STORAGE_KEY_POS = 'demo-position-name'

export const useCurrentEnterpriseStore = defineStore('current-enterprise', () => {
  /** 当前选中的企业 id（0 = 未选） */
  const enterpriseId = ref<number>(0)
  /** 当前选中的岗位 key */
  const position = ref<string>('')

  /** 从 localStorage 读回选择（启动时 / 跨窗口同步时调用） */
  function hydrate() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ENT)
      enterpriseId.value = raw ? +raw : 0
      position.value = localStorage.getItem(STORAGE_KEY_POS) || ''
    } catch {
      // 隐私模式下 localStorage 不可用：保持未选状态
    }
  }

  /** 选中企业并持久化 */
  function select(id: number, pos: string) {
    enterpriseId.value = id
    position.value = pos
    try {
      localStorage.setItem(STORAGE_KEY_ENT, String(id))
      localStorage.setItem(STORAGE_KEY_POS, pos)
    } catch {
      // 存不进去也不影响本次会话内的取值
    }
  }

  return { enterpriseId, position, hydrate, select }
})
