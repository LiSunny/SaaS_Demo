<template>
  <!-- 警情弹窗：全项目大屏共用一个实例 -->
  <BigscreenAlarmDialog v-model="visible" :detail="detail" @confirm="onConfirm" />

  <!-- 核实处置反馈：页面自己注册了回调就交给页面，这里不再出提示条 -->
  <div v-if="toast" class="alarm-host__toast">{{ toast }}</div>
</template>

<script setup lang="ts">
/**
 * BigscreenAlarmHost.vue — 大屏告警推送宿主
 *
 * 挂在 StandaloneLayout 里，一次覆盖全部大屏路由（landing / gongmao /
 * enterprise-cockpit / resumption / ebike / ebike-v2 / campus / campus-monitor /
 * pump-room / linking 系列…）。
 *
 * 职责：
 *   ① 订阅服务端 SSE 告警推送；
 *   ② 按「当前选中企业」匹配 —— 只有所属企业与本大屏当前选中企业一致的告警才弹窗；
 *   ③ 渲染那一个警情弹窗（手动点行与推送共用，避免两层遮罩叠加）。
 *
 * 匹配口径：当前登录用户当前选中的企业（顶栏「当前企业」切换器）。
 *   取不到（未登录 / 未选企业）时不弹 —— 没有归属就不打扰。
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useAlarmPush } from '@/composables/useAlarmPush'
import { useCurrentEnterpriseStore } from '@/stores/current-enterprise'
import { useUserStore } from '@/stores/user'
import BigscreenAlarmDialog from './BigscreenAlarmDialog.vue'
import { emitAlarmConfirm, hasAlarmConfirmHandler, useAlarmPopup } from './alarm-popup'
import type { AlarmConfirmPayload } from './alarm-dialog-data'

const { detail, visible, show } = useAlarmPopup()

const entStore = useCurrentEnterpriseStore()
const userStore = useUserStore()

/**
 * 本大屏的企业：当前登录用户当前选中的企业。
 *
 * 优先用切换器选中的；没选过就退回登录用户关联的第一个企业。
 */
const currentEnterpriseId = computed<number>(() => {
  if (entStore.enterpriseId) return entStore.enterpriseId
  const list = userStore.user?.enterprises
  if (Array.isArray(list) && list.length > 0) return Number(list[0]?.enterpriseId) || 0
  return 0
})

useAlarmPush(
  (d) => show(d),
  {
    // SSE 帧自带告警的 enterpriseId，不匹配直接丢弃，不必再拉详情
    matchEnterprise: (enterpriseId) =>
      currentEnterpriseId.value > 0 && enterpriseId === currentEnterpriseId.value,
  },
)

/** 核实处置反馈条（仅在没有页面注册回调时兜底） */
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

function onConfirm(payload: AlarmConfirmPayload) {
  emitAlarmConfirm(payload)
  if (hasAlarmConfirmHandler()) return
  toast.value = `${payload.content}已核实处置：${payload.handle}`
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 2600)
}

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = null
})
</script>

<style scoped>
.alarm-host__toast {
  position: fixed;
  top: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10050;
  padding: 10px 20px;
  border-radius: 6px;
  border: 1px solid rgba(120, 190, 255, 0.22);
  background: rgba(0, 13, 52, 0.92);
  box-shadow: 0 6px 24px rgba(0, 8, 24, 0.55);
  color: #cfe6ff;
  font-size: 14px;
  line-height: 1.5;
  white-space: nowrap;
}
</style>
