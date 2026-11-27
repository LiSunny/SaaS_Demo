<template>
  <component :is="mode === 'overlay' ? 'Teleport' : 'div'" v-bind="overlayAttrs">
    <!-- 浮层模式：遮罩 -->
    <div v-if="mode === 'overlay'" class="voice-call-overlay" @click.self="handleOverlayClick">
      <div class="voice-call-panel" :class="[`vc-mode--${mode}`, theme === 'light' ? 'vc-theme--light' : '']">
        <VoiceCallBody
          :state="vc.state.value"
          :state-label="vc.stateLabel.value"
          :interim-text="vc.interimText.value"
          :transcripts="vc.transcripts.value"
          :audio-level="vc.audioLevel.value"
          :error-message="vc.errorMessage.value"
          :duration="duration"
          :speech-muted="vc.speechMuted.value"
          :started="started"
          :notice="notice"
          :devices="vc.devices.value"
          :selected-device-id="vc.selectedDeviceId.value"
          :active-device-label="vc.activeDeviceLabel.value"
          @start="startCall"
          @hangup="hangUp"
          @toggle-mute="toggleMute"
          @select-device="onSelectDevice"
        />
        <button class="vc-close-btn" title="关闭" @click="emit('close')">✕</button>
      </div>
    </div>

    <!-- 内嵌模式：终端页直接铺满 -->
    <div v-else class="voice-call-panel" :class="['vc-mode--inline', theme === 'light' ? 'vc-theme--light' : '']">
      <VoiceCallBody
        :state="vc.state.value"
        :state-label="vc.stateLabel.value"
        :interim-text="vc.interimText.value"
        :transcripts="vc.transcripts.value"
        :audio-level="vc.audioLevel.value"
        :error-message="vc.errorMessage.value"
        :duration="duration"
        :speech-muted="vc.speechMuted.value"
        :started="started"
        :notice="notice"
        :devices="vc.devices.value"
        :selected-device-id="vc.selectedDeviceId.value"
        :active-device-label="vc.activeDeviceLabel.value"
        @start="startCall"
        @hangup="hangUp"
        @toggle-mute="toggleMute"
        @select-device="onSelectDevice"
      />
    </div>
  </component>
</template>

<script setup lang="ts">
/**
 * VoiceCallPanel.vue — 语音通话面板（公共组件）
 *
 * 定位：把项目里的 Agent 变成可以「说话交互」的终端。
 * 复用的是同一套能力（useVoiceChat + ai-chat store），
 * 不另写一份专用实现 —— 工作台、大屏、语音终端页都走这个组件。
 *
 * 两个模式：
 *   overlay：浮层面板（工作台右上角、大屏机器人浮层用）
 *   inline ：内嵌铺满（/voice 独立终端页用）
 *
 * 相比早期的 VoiceChatPanel（已下线、零引用），这里修掉了三个真问题：
 *   1. 原来在 onMounted 里直接申请麦克风 —— 浏览器要求用户手势，必然被拒，
 *      改成用户点「开始通话」才启动。
 *   2. 原来每 300ms 轮询 store 数组取文本 —— 慢半拍且会误判「说完了」，
 *      改成订阅 store 的 SSE 流式事件，与网络流同频。
 *   3. 原来把 Markdown 原文直接丢给 TTS —— 会把 `|`、`**` 念出来，
 *      改成走 speech-text 清洗，表格转叙述句。
 */
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useVoiceChat } from '@/composables/useVoiceChat'
import { useAiChatStore } from '@/stores/ai-chat'
import VoiceCallBody from './VoiceCallBody.vue'

const props = withDefaults(defineProps<{
  /** overlay = 浮层面板；inline = 内嵌铺满 */
  mode?: 'overlay' | 'inline'
  /** 配色主题：deep 深色（终端页）/ light 浅色（工作台浅色模式、大屏浅色浮层） */
  theme?: 'dark' | 'light'
}>(), {
  mode: 'overlay',
  theme: 'dark',
})

const emit = defineEmits<{
  close: []
}>()

const store = useAiChatStore()
const theme = computed(() => props.theme)

/**
 * 是否已开始通话
 *
 * 由状态机派生而不是单独维护一个 ref ——
 * 状态机的 'starting' / 'listening' / 'hearing' / 'thinking' / 'speaking' 都算已启动，
 * 单独维护容易和真实状态脱节（出现「界面显示在听，但麦克风其实没开」）。
 */
const started = computed(() => {
  const s = vc.state.value
  return s !== 'idle' && s !== 'error'
})
/** 通话时长（秒） */
const duration = ref(0)
/** 临时提示（如「没听清」），3 秒后自动消失 */
const notice = ref('')

let durationTimer: ReturnType<typeof setInterval> | null = null
let unsubscribe: (() => void) | null = null
let noticeTimer: ReturnType<typeof setTimeout> | null = null

const overlayAttrs = computed(() => (
  props.mode === 'overlay' ? { to: 'body' } : {}
))

// ===== 语音实例 =====

const vc = useVoiceChat({
  onUserSpeech: async (text: string) => {
    vc.beginAIResponse()
    try {
      await store.sendMessage(text)
    } catch { /* 错误已在 store 内落到气泡 */ }
  },

  onInterrupt: () => {
    // 用户打断 → 中止当前 SSE
    store.stop()
  },

  onError: (msg: string) => {
    console.warn('[VoiceCallPanel] 语音错误:', msg)
  },

  onUnclear: (msg: string) => {
    // 没听清必须给出明确提示，不能静默回到待命态 ——
    // 用户会以为是系统没听到，于是又说一遍，反而更困惑。
    showNotice(msg)
  },
})

/** 显示一条临时提示 */
function showNotice(msg: string) {
  notice.value = msg
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = '' }, 3000)
}

// ===== 流式订阅：把 AI 回复喂给 TTS =====
//
// 与 store 的 SSE 同频，不再轮询。done 时把剩余内容（表格摘要、尾巴）一次性念完。
unsubscribe = store.subscribe(({ text, done }) => {
  if (done) {
    vc.endAIResponse(text)
  } else {
    vc.feedAIText(text)
  }
})

// ===== 控制 =====

async function startCall() {
  if (started.value) return
  // 浏览器会在这里弹麦克风权限框，用户点「允许」前这个 await 不会返回；
  // 期间状态机停在 'starting'，界面显示「请允许使用麦克风」，不会像卡死。
  await vc.startVoiceChat()
  if (vc.state.value !== 'error') {
    durationTimer = setInterval(() => {
      duration.value++
    }, 1000)
  }
}

async function hangUp() {
  vc.hangUp()
  duration.value = 0
  if (durationTimer) {
    clearInterval(durationTimer)
    durationTimer = null
  }
  emit('close')
}

function toggleMute() {
  vc.setSpeechMuted(!vc.speechMuted.value)
}

/** 切换麦克风设备（只影响拾音与端点检测，见 useVoiceChat 的两条通路说明） */
async function onSelectDevice(deviceId: string) {
  await vc.setDevice(deviceId)
}

function handleOverlayClick() {
  // 不关闭，避免误触
}

// ===== 生命周期 =====

onMounted(() => {
  // 注意：不在这里申请麦克风。浏览器要求用户手势（getUserMedia 必须在点击等交互后调用），
  // 在 onMounted 里调用必然被拒 —— 这是旧实现最大的问题。
})

onUnmounted(() => {
  unsubscribe?.()
  unsubscribe = null
  if (noticeTimer) {
    clearTimeout(noticeTimer)
    noticeTimer = null
  }
  vc.hangUp()
  if (durationTimer) {
    clearInterval(durationTimer)
    durationTimer = null
  }
})
</script>

<style lang="scss" scoped>
/* ===== 覆盖层 ===== */
.voice-call-overlay {
  position: fixed;
  inset: 0;
  z-index: 9998;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(12px);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ===== 主题变量 =====
   深浅两套主题共用同一份结构，颜色只在这里切换，
   避免为了适配浅色再写一套组件（那样必然漂移）。 */
.voice-call-panel {
  --vc-bg: linear-gradient(180deg, #0a1628 0%, #0d1f3c 40%, #0a1628 100%);
  --vc-surface: rgba(255, 255, 255, 0.04);
  --vc-border: rgba(255, 255, 255, 0.1);
  --vc-text: #d0e0f0;
  --vc-text-strong: #a0c8e8;
  --vc-text-dim: #5a7a9a;
  --vc-text-faint: #3a5a7a;
  --vc-accent: #56f0f4;
  --vc-accent-rgb: 86, 240, 244;
  --vc-accent-soft: rgba(86, 240, 244, 0.08);
  --vc-ok: #a8ff78;
  --vc-ok-rgb: 168, 255, 120;

  position: relative;
  width: 420px;
  height: 620px;
  max-height: 90vh;
  border-radius: 24px;
  background: var(--vc-bg);
  border: 1px solid rgba(var(--vc-accent-rgb), 0.15);
  box-shadow: 0 0 80px rgba(var(--vc-accent-rgb), 0.08), 0 24px 64px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

/* 浅色主题（工作台浅色模式 / 浅色大屏浮层用） */
.voice-call-panel.vc-theme--light {
  --vc-bg: linear-gradient(180deg, #ffffff 0%, #f4f8fc 100%);
  --vc-surface: rgba(0, 0, 0, 0.04);
  --vc-border: rgba(0, 0, 0, 0.1);
  --vc-text: #1f3348;
  --vc-text-strong: #274b6d;
  --vc-text-dim: #6b8299;
  --vc-text-faint: #93a7b8;
  --vc-accent: #0f9aa8;
  --vc-accent-rgb: 15, 154, 168;
  --vc-accent-soft: rgba(15, 154, 168, 0.08);
  --vc-ok: #4b9c2d;
  --vc-ok-rgb: 75, 156, 45;

  box-shadow: 0 0 60px rgba(0, 0, 0, 0.12), 0 18px 48px rgba(0, 0, 0, 0.18);
}

/* 内嵌模式：铺满父容器，不自带圆角阴影 */
.vc-mode--inline {
  width: 100%;
  height: 100%;
  max-height: none;
  border-radius: 0;
  border: none;
  box-shadow: none;
  background: transparent;
}

.vc-close-btn {
  position: absolute;
  top: 14px;
  right: 16px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid var(--vc-border);
  background: var(--vc-surface);
  color: var(--vc-text-dim);
  cursor: pointer;
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;
  z-index: 2;

  &:hover {
    background: rgba(255, 71, 87, 0.15);
    color: #ff6b7a;
    border-color: rgba(255, 71, 87, 0.25);
  }
}
</style>
