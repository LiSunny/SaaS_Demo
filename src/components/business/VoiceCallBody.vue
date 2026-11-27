<template>
  <div class="vc-body">
    <!-- ===== 顶部栏（内嵌模式显示；浮层模式由外壳负责标题） ===== -->
    <div class="vc-header">
      <span class="vc-title">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
        小尼平安 · 语音通话
      </span>
      <div class="vc-header-right">
        <span v-if="duration > 0" class="vc-duration">{{ formatDuration(duration) }}</span>
        <button
          v-if="started"
          class="vc-mute-btn"
          :class="{ 'is-muted': speechMuted }"
          :title="speechMuted ? '恢复朗读' : '静音朗读'"
          @click="emit('toggle-mute')"
        >
          <svg v-if="!speechMuted" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
          </svg>
          <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <line x1="22" x2="16" y1="9" y2="15" />
            <line x1="16" x2="22" y1="9" y2="15" />
          </svg>
        </button>
      </div>
    </div>

    <!-- ===== 中心动画区 ===== -->
    <div class="vc-center" :class="`vc-state--${state}`">
      <!-- 等待麦克风授权 -->
      <template v-if="state === 'starting'">
        <div class="vc-pulse-ring is-thinking">
          <div class="vc-pulse-ring-inner">
            <div class="vc-pulse-ring-core">
              <span class="vc-mic-icon">🎤</span>
            </div>
          </div>
        </div>
        <p class="vc-state-hint">请在浏览器弹窗中允许使用麦克风…</p>
      </template>

      <!-- 错误 -->
      <template v-else-if="state === 'error'">
        <div class="vc-error-icon">⚠️</div>
        <p class="vc-error-text">{{ errorMessage }}</p>
        <button class="vc-retry-btn" @click="emit('start')">重新开始</button>
      </template>

      <!-- 待机：点击开始（浏览器要求用户手势才能申请麦克风） -->
      <template v-else-if="!started">
        <button class="vc-start-btn" title="开始语音通话" @click="emit('start')">
          <span class="vc-start-ring" />
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" x2="12" y1="19" y2="22" />
          </svg>
        </button>
        <p class="vc-state-hint">点击麦克风，开始语音通话</p>
      </template>

      <!-- 正在听 / 正在识别 -->
      <template v-else-if="state === 'listening' || state === 'hearing'">
        <div class="vc-pulse-ring" :class="{ 'is-recording': state === 'hearing' }">
          <div class="vc-pulse-ring-inner">
            <div class="vc-pulse-ring-core">
              <span class="vc-mic-icon">{{ state === 'hearing' ? '🎤' : '👂' }}</span>
            </div>
          </div>
        </div>
        <div class="vc-wave-bars" v-if="state === 'hearing'">
          <div
            v-for="i in 5"
            :key="i"
            class="vc-wave-bar"
            :style="{ height: waveHeight(i) + 'px', animationDelay: (i - 1) * 0.1 + 's' }"
          />
        </div>
        <p class="vc-state-hint">{{ state === 'hearing' ? '正在听你说…' : '我在听，请说话' }}</p>
      </template>

      <!-- 已听到，正在理解 -->
      <template v-else-if="state === 'thinking'">
        <div class="vc-pulse-ring is-thinking">
          <div class="vc-pulse-ring-inner">
            <div class="vc-pulse-ring-core">
              <span class="vc-mic-icon">🤔</span>
            </div>
          </div>
        </div>
        <p class="vc-state-hint">听到了，正在理解…</p>
      </template>

      <!-- 正在说 -->
      <template v-else-if="state === 'speaking'">
        <div class="vc-pulse-ring is-speaking">
          <div class="vc-pulse-ring-inner">
            <div class="vc-pulse-ring-core">
              <span class="vc-mic-icon">🤖</span>
            </div>
          </div>
        </div>
        <div class="vc-wave-bars is-ai">
          <div
            v-for="i in 5"
            :key="i"
            class="vc-wave-bar"
            :style="{ height: waveHeight(i) + 'px', animationDelay: (i - 1) * 0.08 + 's' }"
          />
        </div>
        <p class="vc-state-hint">{{ speechMuted ? '正在回复（已静音）' : '正在回复…' }}</p>
      </template>

      <!-- 临时提示（没听清之类） -->
      <transition name="vc-notice">
        <div v-if="notice" class="vc-notice">{{ notice }}</div>
      </transition>
    </div>

    <!-- ===== 对话转写区 ===== -->
    <div class="vc-transcripts" ref="transcriptRef">
      <div
        v-for="line in transcripts"
        :key="line.id"
        :class="['vc-transcript-line', `vc-transcript--${line.role}`]"
      >
        <span class="vc-transcript-role">{{ line.role === 'user' ? '你' : 'AI' }}</span>
        <span class="vc-transcript-text">
          {{ line.text }}
          <span v-if="line.isStreaming" class="vc-transcript-cursor">▍</span>
        </span>
      </div>
      <div v-if="interimText" class="vc-transcript-line vc-transcript--user vc-transcript--interim">
        <span class="vc-transcript-role">你</span>
        <span class="vc-transcript-text">{{ interimText }}</span>
      </div>
      <div v-if="transcripts.length === 0 && !interimText" class="vc-transcripts-empty">
        可以这样问：「今天有几条紧急告警」「未整改的隐患有哪些」「某企业的设备在线率」
      </div>
    </div>

    <!-- ===== 底部控制 ===== -->
    <div class="vc-footer">
      <!-- 麦克风设备选择 -->
      <div class="vc-device-picker" v-if="started">
        <button class="vc-device-btn" :class="{ 'is-open': devicePanelOpen }" title="选择麦克风设备" @click="devicePanelOpen = !devicePanelOpen">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" x2="12" y1="19" y2="22" />
          </svg>
          <span class="vc-device-name">{{ currentDeviceLabel }}</span>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <!-- 设备列表 -->
        <div v-if="devicePanelOpen" class="vc-device-menu">
          <div class="vc-device-menu-hint">
            此处只切换<b>拾音与端点检测</b>。浏览器语音识别固定使用系统默认输入设备，无法在此更改 ——
            若两者不是同一个设备，会出现「界面显示在听，但识别听不到」。
          </div>
          <button
            v-for="d in (devices ?? [])"
            :key="d.deviceId"
            class="vc-device-item"
            :class="{ 'is-active': d.deviceId === selectedDeviceId }"
            @click="pickDevice(d.deviceId)"
          >
            <span class="vc-device-item-label">{{ d.label }}</span>
            <svg v-if="d.deviceId === selectedDeviceId" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </button>
          <div v-if="!(devices ?? []).length" class="vc-device-empty">未找到可用麦克风</div>
        </div>
      </div>

      <button v-if="started" class="vc-hangup-btn" @click="emit('hangup')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" transform="rotate(135 12 12)"/>
        </svg>
        <span>挂断</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * VoiceCallBody.vue — 语音通话面板的主体
 *
 * 与 VoiceCallPanel 分离的原因：浮层模式的外壳（遮罩、关闭按钮）和内嵌模式
 * （终端页铺满）结构不同，但中间的状态区、转写区、底部控制完全一样，
 * 拆出来避免两套模式各写一份 UI 造成漂移。
 */
import { ref, computed, watch, nextTick } from 'vue'
import type { VoiceState, TranscriptLine, AudioInputDevice } from '@/composables/useVoiceChat'

const props = defineProps<{
  state: VoiceState
  stateLabel?: string
  interimText: string
  transcripts: readonly TranscriptLine[]
  audioLevel: number
  errorMessage: string
  duration: number
  speechMuted: boolean
  started: boolean
  /** 临时提示（没听清之类） */
  notice?: string
  /** 可选输入设备 */
  devices?: readonly AudioInputDevice[]
  selectedDeviceId?: string
  /** 实际生效的输入设备（跟随系统时的真实拾音设备） */
  activeDeviceLabel?: string
}>()

const emit = defineEmits<{
  start: []
  hangup: []
  'toggle-mute': []
  'select-device': [deviceId: string]
}>()

const transcriptRef = ref<HTMLElement | null>(null)
const devicePanelOpen = ref(false)

/** 声波高度：跟随实时音量，不做随机抖动（随机数每次渲染都变，反而更抖） */
function waveHeight(index: number): number {
  const base = 12 + props.audioLevel * 40
  return base + (index % 2 === 0 ? 5 : -5)
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

/**
 * 当前拾音设备名
 *
 * 跟随系统时不能只写「系统默认」——macOS 的 iPhone 麦克风联动是动态的，
 * 系统默认指向的设备会随 iPhone 是否靠近而变。必须显示此刻真正在用的那个。
 */
const currentDeviceLabel = computed(() => {
  const list = props.devices ?? []
  const hit = list.find(d => d.deviceId === props.selectedDeviceId)
  if (hit) return hit.label.replace(/\s*\(.*\)$/, '')
  // 跟随系统 → 显示实际生效的设备
  const actual = (props.activeDeviceLabel || '').replace(/\s*\(.*\)$/, '')
  return actual ? `跟随系统 · ${actual}` : '跟随系统'
})

function pickDevice(deviceId: string) {
  devicePanelOpen.value = false
  emit('select-device', deviceId)
}

// 自动滚动到最新一条
watch(() => [props.transcripts.length, props.transcripts.at(-1)?.text], async () => {
  await nextTick()
  if (transcriptRef.value) {
    transcriptRef.value.scrollTop = transcriptRef.value.scrollHeight
  }
})

watch(() => props.interimText, async () => {
  await nextTick()
  if (transcriptRef.value) {
    transcriptRef.value.scrollTop = transcriptRef.value.scrollHeight
  }
})
</script>

<style lang="scss" scoped>
.vc-body {
  /* 主题变量由 VoiceCallPanel 的根元素提供（CSS 变量向下继承），
     这样外壳背景与内部文字用的是同一套颜色，不会出现「壳深字浅」的割裂。 */
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

/* ===== 顶部栏 ===== */
.vc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  flex-shrink: 0;
  padding-right: 52px;
}

.vc-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  color: var(--vc-text-strong);
}

.vc-header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.vc-duration {
  font-size: 13px;
  color: var(--vc-text-dim);
  font-variant-numeric: tabular-nums;
  font-family: 'SF Mono', 'Menlo', monospace;
}

.vc-mute-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid var(--vc-border);
  background: var(--vc-surface);
  color: var(--vc-text-dim);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;

  &:hover {
    background: var(--vc-accent-soft);
    color: var(--vc-accent);
  }

  &.is-muted {
    background: rgba(255, 71, 87, 0.15);
    color: #ff6b7a;
    border-color: rgba(255, 71, 87, 0.25);
  }
}

/* ===== 中心动画区 ===== */
.vc-center {
  flex-shrink: 0;
  height: 200px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  position: relative;
}

/* 待机时的开始按钮 */
.vc-start-btn {
  position: relative;
  width: 88px;
  height: 88px;
  border-radius: 50%;
  border: 1.5px solid rgba(var(--vc-accent-rgb), 0.4);
  background: linear-gradient(135deg, rgba(var(--vc-accent-rgb), 0.16), rgba(var(--vc-accent-rgb), 0.18));
  color: var(--vc-accent);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;

  &:hover {
    transform: scale(1.05);
    border-color: rgba(var(--vc-accent-rgb), 0.7);
    box-shadow: 0 0 40px rgba(var(--vc-accent-rgb), 0.25);
  }

  &:active {
    transform: scale(0.97);
  }
}

.vc-start-ring {
  position: absolute;
  inset: -10px;
  border-radius: 50%;
  border: 1.5px solid rgba(var(--vc-accent-rgb), 0.25);
  animation: pulse-ring 2s ease-out infinite;
}

/* 脉冲环 */
.vc-pulse-ring {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;

  &.is-recording::before {
    content: '';
    position: absolute;
    inset: -8px;
    border-radius: 50%;
    border: 2px solid rgba(var(--vc-accent-rgb), 0.5);
    animation: pulse-ring 1.5s ease-out infinite;
  }

  &.is-recording::after {
    content: '';
    position: absolute;
    inset: -20px;
    border-radius: 50%;
    border: 1.5px solid rgba(var(--vc-accent-rgb), 0.25);
    animation: pulse-ring 1.5s ease-out 0.5s infinite;
  }

  &.is-speaking::before {
    content: '';
    position: absolute;
    inset: -8px;
    border-radius: 50%;
    border: 2px solid rgba(var(--vc-ok-rgb), 0.4);
    animation: pulse-ring 2s ease-out infinite;
  }

  &.is-speaking::after {
    content: '';
    position: absolute;
    inset: -20px;
    border-radius: 50%;
    border: 1.5px solid rgba(var(--vc-ok-rgb), 0.2);
    animation: pulse-ring 2s ease-out 0.5s infinite;
  }

  /* 思考中：用中性强调色 + 缓慢脉冲，与「在听」「在说」区分开 */
  &.is-thinking::before {
    content: '';
    position: absolute;
    inset: -8px;
    border-radius: 50%;
    border: 2px solid rgba(var(--vc-accent-rgb), 0.35);
    animation: pulse-ring 2.6s ease-out infinite;
  }
}

.vc-pulse-ring-inner {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background: rgba(var(--vc-accent-rgb), 0.06);
  display: flex;
  align-items: center;
  justify-content: center;
}

.vc-pulse-ring-core {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: linear-gradient(135deg, rgba(var(--vc-accent-rgb), 0.18), rgba(var(--vc-accent-rgb), 0.08));
  border: 1.5px solid rgba(var(--vc-accent-rgb), 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
}

.vc-mic-icon {
  font-size: 28px;
  line-height: 1;
}

@keyframes pulse-ring {
  0% {
    transform: scale(0.9);
    opacity: 1;
  }
  100% {
    transform: scale(1.3);
    opacity: 0;
  }
}

/* 声波条 */
.vc-wave-bars {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 4px;
  height: 50px;

  &.is-ai .vc-wave-bar {
    background: var(--vc-ok);
    opacity: 0.55;
  }
}

.vc-wave-bar {
  width: 4px;
  min-height: 8px;
  border-radius: 2px;
  background: var(--vc-accent);
  opacity: 0.55;
  animation: wave-anim 0.6s ease-in-out infinite alternate;
}

@keyframes wave-anim {
  0% { height: 12px; }
  100% { height: 48px; }
}

/* 状态提示 */
.vc-state-hint {
  font-size: 13px;
  color: var(--vc-text-dim);
  margin: 0;
}

/* 临时提示 */
.vc-notice {
  position: absolute;
  bottom: 4px;
  padding: 5px 12px;
  border-radius: 14px;
  background: rgba(255, 138, 138, 0.14);
  border: 1px solid rgba(255, 138, 138, 0.3);
  color: #ff8a8a;
  font-size: 12px;
}

.vc-notice-enter-active,
.vc-notice-leave-active {
  transition: all 0.2s;
}
.vc-notice-enter-from,
.vc-notice-leave-to {
  opacity: 0;
  transform: translateY(4px);
}

/* 错误 */
.vc-error-icon {
  font-size: 40px;
}

.vc-error-text {
  font-size: 13px;
  color: #ff8a8a;
  text-align: center;
  max-width: 300px;
  margin: 0;
  line-height: 1.6;
}

.vc-retry-btn {
  margin-top: 8px;
  padding: 8px 20px;
  border-radius: 20px;
  border: 1px solid var(--vc-accent);
  background: var(--vc-accent-soft);
  color: var(--vc-accent);
  cursor: pointer;
  font-size: 13px;
  transition: all 0.15s;

  &:hover {
    background: var(--vc-accent-soft);
    filter: brightness(1.1);
  }
}

/* ===== 转写区 ===== */
.vc-transcripts {
  flex: 1;
  overflow-y: auto;
  padding: 12px 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;

  &::-webkit-scrollbar {
    width: 3px;
  }
  &::-webkit-scrollbar-thumb {
    background: rgba(var(--vc-accent-rgb), 0.16);
    border-radius: 2px;
  }
}

.vc-transcripts-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  font-size: 13px;
  color: var(--vc-text-faint);
  padding: 0 40px;
  line-height: 1.6;
}

.vc-transcript-line {
  display: flex;
  gap: 8px;
  font-size: 13px;
  line-height: 1.6;
}

.vc-transcript-role {
  flex-shrink: 0;
  font-weight: 600;
  font-size: 11px;
  width: 24px;
  text-align: right;
}

.vc-transcript--user {
  .vc-transcript-role { color: var(--vc-accent); }
  .vc-transcript-text { color: var(--vc-text); }
}

.vc-transcript--assistant {
  .vc-transcript-role { color: var(--vc-ok); }
  .vc-transcript-text { color: var(--vc-text); }
}

.vc-transcript--interim {
  opacity: 0.6;
  font-style: italic;
}

.vc-transcript-cursor {
  animation: blink 1s step-end infinite;
  color: var(--vc-ok);
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* ===== 底部 ===== */
.vc-footer {
  padding: 16px 20px 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-shrink: 0;
  position: relative;
}

/* 设备选择 */
.vc-device-picker {
  position: relative;
}

.vc-device-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 160px;
  padding: 8px 12px;
  border-radius: 16px;
  border: 1px solid var(--vc-border);
  background: var(--vc-surface);
  color: var(--vc-text-dim);
  cursor: pointer;
  font-size: 12px;
  transition: all 0.15s;

  &:hover,
  &.is-open {
    border-color: rgba(var(--vc-accent-rgb), 0.4);
    color: var(--vc-accent);
  }
}

.vc-device-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vc-device-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  width: 260px;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid var(--vc-border);
  background: var(--vc-menu-bg, #10203a);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
  z-index: 10;
}

.vc-device-menu-hint {
  font-size: 11px;
  line-height: 1.5;
  color: var(--vc-text-faint);
  padding: 4px 6px 8px;
  border-bottom: 1px solid var(--vc-border);
  margin-bottom: 4px;
}

.vc-device-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--vc-text);
  font-size: 12px;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--vc-accent-soft);
  }

  &.is-active {
    color: var(--vc-accent);
  }
}

.vc-device-item-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vc-device-empty {
  padding: 10px 8px;
  font-size: 12px;
  color: var(--vc-text-faint);
}

.vc-hangup-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 36px;
  border-radius: 28px;
  border: none;
  background: linear-gradient(135deg, #e74c3c, #c0392b);
  color: #fff;
  cursor: pointer;
  font-size: 15px;
  font-weight: 600;
  box-shadow: 0 4px 16px rgba(231, 76, 60, 0.3);
  transition: all 0.15s;

  &:hover {
    background: linear-gradient(135deg, #ff5c4c, #e74c3c);
    box-shadow: 0 6px 24px rgba(231, 76, 60, 0.45);
    transform: translateY(-1px);
  }

  &:active {
    transform: scale(0.97);
  }
}
</style>
