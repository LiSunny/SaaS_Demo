import { ref, computed, onMounted, onUnmounted } from 'vue'

/**
 * 移动端断点
 *
 * 与项目既有约定一致：AgentWorkbench / CaseDetail / PortalPage 均按 <768px 判定手机端。
 * CSS 侧统一用 @media (max-width: 767px)，与本常量等价。
 */
export const MOBILE_BREAKPOINT = 768

/**
 * 视口宽度（响应式）
 *
 * 用 matchMedia 而非 innerWidth + resize 轮询：跨阈值时才触发回调，
 * 且首帧即可拿到正确值（避免手机上先渲染桌面表格再切换造成的闪烁）。
 */
export function useViewport() {
  const mq = typeof window !== 'undefined' ? window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`) : null
  const isNarrow = ref(mq?.matches ?? false)
  const width = ref(typeof window !== 'undefined' ? window.innerWidth : MOBILE_BREAKPOINT)

  const onChange = (e: MediaQueryListEvent) => {
    isNarrow.value = e.matches
    width.value = window.innerWidth
  }
  const onResize = () => {
    width.value = window.innerWidth
  }

  onMounted(() => {
    mq?.addEventListener('change', onChange)
    window.addEventListener('resize', onResize)
  })
  onUnmounted(() => {
    mq?.removeEventListener('change', onChange)
    window.removeEventListener('resize', onResize)
  })

  return { isNarrow, width, isMobile: computed(() => isNarrow.value) }
}
