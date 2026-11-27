<template>
  <div class="voice-terminal">
    <!-- ===== 顶部栏 ===== -->
    <header class="vt-header">
      <div class="vt-brand">
        <img src="@/assets/agent-robot-chat.svg" alt="小尼平安" class="vt-logo" />
        <div class="vt-brand-text">
          <span class="vt-title">智能音响终端</span>
          <span class="vt-subtitle">小尼平安 · 平台数据语音助手</span>
        </div>
      </div>
      <div class="vt-header-right">
        <span class="vt-status" :class="`vt-status--${statusKey}`">
          <i class="vt-status-dot" />
          {{ statusText }}
        </span>
        <button class="vt-link-btn" title="打开完整工作台" @click="openWorkbench">
          完整工作台
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M7 17 17 7M7 7h10v10" />
          </svg>
        </button>
      </div>
    </header>

    <!-- ===== 主体 ===== -->
    <main class="vt-main">
      <!-- 左：设备 + 语音交互 -->
      <section class="vt-voice-col">
        <!-- 设备形象：灯带颜色跟随语音状态 -->
        <div class="vt-device" :class="`is-${statusKey}`">
          <div class="vt-device-lamp" />
          <div class="vt-device-body">
            <div class="vt-device-grille" />
          </div>
          <div class="vt-device-shadow" />
        </div>
        <p class="vt-device-tip">{{ deviceTip }}</p>

        <!-- 语音通话区 -->
        <div class="vt-call">
          <VoiceCallPanel mode="inline" @close="handleClose" />
        </div>

        <!-- 设备说明：iPhone 麦克风场景最容易踩坑，说清楚 -->
        <p class="vt-tip">
          识别不到声音？多半是<b>拾音设备</b>与<b>识别引擎</b>不是同一个 ——
          Chrome 语音识别固定用「系统默认输入」。对着 iPhone 说话时，
          请在「系统设置 → 声音 → 输入」把默认输入设为 iPhone 麦克风。
        </p>
      </section>

      <!-- 右：文字对话记录（与语音共用同一份会话） -->
      <section class="vt-log-col">
        <div class="vt-log-header">
          <span>对话记录</span>
          <button v-if="store.messages.length" class="vt-clear-btn" @click="clearLog">清空</button>
        </div>
        <div ref="logRef" class="vt-log">
          <div v-if="!store.messages.length" class="vt-log-empty">
            <p class="vt-log-empty-title">还没有对话</p>
            <p class="vt-log-empty-hint">
              点左边的麦克风开始说话，可以这样问：<br />
              「今天有几条紧急告警」「未整改的隐患有哪些」「某企业的设备在线情况」
            </p>
          </div>
          <div
            v-for="msg in store.messages"
            :key="msg.id"
            class="vt-msg"
            :class="`vt-msg--${msg.role}`"
          >
            <div class="vt-msg-avatar">{{ msg.role === 'assistant' ? 'AI' : '你' }}</div>
            <div class="vt-msg-body">
              <div v-if="msg.role === 'assistant'" class="vt-msg-bubble">
                <span v-if="msg.content" v-html="renderMarkdown(msg.content)"></span>
                <span v-else class="vt-msg-dots"><i /><i /><i /></span>
              </div>
              <div v-else class="vt-msg-bubble vt-msg-bubble--user">{{ msg.content }}</div>
            </div>
          </div>
        </div>

        <!-- 文字输入：麦克风被拒 / 不支持 / 不想说话时的兜底，与语音共用同一场会话 -->
        <div class="vt-input-bar">
          <input
            v-model="inputText"
            class="vt-input"
            type="text"
            placeholder="也可以直接打字提问，回车发送"
            @keyup.enter="sendText"
          />
          <button class="vt-send-btn" :disabled="!inputText.trim() || store.isLoading" @click="sendText">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="m22 2-7 20-4-9-9-4Z" />
              <path d="M22 2 11 13" />
            </svg>
          </button>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
/**
 * VoiceTerminalPage.vue — 智能音响终端页（/voice）
 *
 * 形态：浏览器端的语音终端（PC 开网页即用）。
 * 与项目里 Agent 的关系：语音只是「输入输出方式」，
 * 对话内核仍是项目自己的 Agent（同一套工具、同一个多租户范围过滤、同一份数据），
 * 所以这里不另接一套模型或接口 —— 直接复用 ai-chat store。
 *
 * 左语音、右文字：两者是同一场会话（共用 store.messages），
 * 用户说话 → AI 回答 → 文字区同步可见，方便回看刚才问了什么。
 */
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { marked } from 'marked'
import { useAiChatStore } from '@/stores/ai-chat'
import VoiceCallPanel from '@/components/business/VoiceCallPanel.vue'

const router = useRouter()
const store = useAiChatStore()
const logRef = ref<HTMLElement | null>(null)
/** 文字输入内容 */
const inputText = ref('')

/** 与语音面板共用的状态（读 store 的加载态即可判断是否在回复） */
const statusKey = computed(() => {
  if (store.isLoading) return 'speaking'
  return 'idle'
})

const statusText = computed(() => (store.isLoading ? '正在回复' : '待命'))

const deviceTip = computed(() => {
  if (store.isLoading) return '正在回答你的问题…'
  return '说句话就能查平台数据'
})

function renderMarkdown(text: string): string {
  if (!text) return ''
  return marked.parse(text) as string
}

function openWorkbench() {
  router.push('/agent')
}

function clearLog() {
  store.reset()
}

/** 文字提问：与语音走同一条链路（同一个 store、同一套工具与数据范围） */
async function sendText() {
  const text = inputText.value.trim()
  if (!text || store.isLoading) return
  inputText.value = ''
  await store.sendMessage(text)
}

function handleClose() {
  // 内嵌模式下没有浮层可关，留作将来「退出终端」用
}

onMounted(() => {
  // 终端页常驻使用：把浏览器标签页标题改成终端名，便于多开窗口时区分
  document.title = '智能音响终端 · 小尼平安'
})

// 右侧记录自动滚动到最新
watch(() => [store.messages.length, store.messages.at(-1)?.content], async () => {
  await nextTick()
  if (logRef.value) {
    logRef.value.scrollTop = logRef.value.scrollHeight
  }
})
</script>

<style lang="scss" scoped>
.voice-terminal {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(1200px 700px at 18% -10%, rgba(86, 240, 244, 0.10), transparent 60%),
    radial-gradient(900px 600px at 100% 100%, rgba(0, 63, 118, 0.35), transparent 55%),
    #060d1a;
  color: #c0d8e8;
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
  overflow: hidden;
}

/* ===== 顶部栏 ===== */
.vt-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 28px;
  border-bottom: 1px solid rgba(86, 240, 244, 0.1);
  background: rgba(6, 13, 26, 0.6);
  backdrop-filter: blur(8px);
}

.vt-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.vt-logo {
  width: 34px;
  height: 34px;
}

.vt-brand-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.vt-title {
  font-size: 16px;
  font-weight: 600;
  color: #d8ecf8;
  letter-spacing: 0.5px;
}

.vt-subtitle {
  font-size: 12px;
  color: #5a7a9a;
}

.vt-header-right {
  display: flex;
  align-items: center;
  gap: 18px;
}

.vt-status {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: #7a9bb5;
}

.vt-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #3a5a7a;
  transition: all 0.25s;
}

.vt-status--speaking .vt-status-dot {
  background: #a8ff78;
  box-shadow: 0 0 8px rgba(168, 255, 120, 0.7);
}

.vt-link-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 7px 14px;
  border-radius: 16px;
  border: 1px solid rgba(86, 240, 244, 0.25);
  background: rgba(86, 240, 244, 0.06);
  color: #56f0f4;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s;

  &:hover {
    background: rgba(86, 240, 244, 0.14);
    border-color: rgba(86, 240, 244, 0.45);
  }
}

/* ===== 主体 ===== */
.vt-main {
  flex: 1;
  display: grid;
  /* minmax(0, 1fr) 而不是 1fr：否则右栏的 min-content 宽度会把 grid 撑破，
     窄窗口下右栏会被挤成几像素（实测 500px 视口下只剩 2px）。 */
  grid-template-columns: minmax(360px, 460px) minmax(0, 1fr);
  gap: 28px;
  padding: 24px 28px;
  min-height: 0;
}

/* 窄窗口：改成上下单列，语音在上、记录在下 */
@media (max-width: 900px) {
  .vt-main {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    gap: 16px;
    padding: 16px;
  }
  .vt-voice-col {
    min-height: 440px;
  }
  .vt-log-col {
    min-height: 320px;
  }
}

/* ===== 左：设备 + 语音 ===== */
.vt-voice-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: 8px;
}

/* 设备形象：圆柱机身 + 顶部灯带 */
.vt-device {
  position: relative;
  flex-shrink: 0;
  width: 108px;
  height: 108px;
  margin: 8px auto 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.vt-device-lamp {
  width: 100%;
  height: 6px;
  border-radius: 3px 3px 0 0;
  background: #24405c;
  transition: background 0.3s, box-shadow 0.3s;
}

.vt-device.is-speaking .vt-device-lamp {
  background: #a8ff78;
  box-shadow: 0 0 18px rgba(168, 255, 120, 0.6);
}

.vt-device-body {
  flex: 1;
  width: 100%;
  border-radius: 0 0 26px 26px;
  background: linear-gradient(160deg, #1b3350 0%, #0d1f3c 100%);
  border: 1px solid rgba(86, 240, 244, 0.12);
  border-top: none;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 8px 24px rgba(255, 255, 255, 0.03);
}

.vt-device-grille {
  width: 58%;
  height: 58%;
  border-radius: 50%;
  background:
    radial-gradient(circle, rgba(86, 240, 244, 0.14) 1px, transparent 1px) 0 0 / 7px 7px;
  opacity: 0.8;
}

.vt-device-shadow {
  position: absolute;
  bottom: -10px;
  width: 76%;
  height: 12px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.45);
  filter: blur(6px);
}

.vt-device-tip {
  text-align: center;
  font-size: 12px;
  color: #5a7a9a;
  margin: 6px 0 0;
}

.vt-call {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* ===== 右：对话记录 ===== */
.vt-log-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-radius: 16px;
  border: 1px solid rgba(86, 240, 244, 0.1);
  background: rgba(10, 22, 40, 0.5);
  overflow: hidden;
}

.vt-log-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  font-size: 13px;
  color: #a0c8e8;
  border-bottom: 1px solid rgba(86, 240, 244, 0.08);
}

.vt-clear-btn {
  padding: 4px 12px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: #7a9bb5;
  font-size: 12px;
  cursor: pointer;

  &:hover {
    color: #ff8a8a;
    border-color: rgba(255, 71, 87, 0.3);
  }
}

.vt-log {
  flex: 1;
  overflow-y: auto;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;

  &::-webkit-scrollbar { width: 5px; }
  &::-webkit-scrollbar-thumb {
    background: rgba(86, 240, 244, 0.12);
    border-radius: 3px;
  }
}

.vt-log-empty {
  margin: auto;
  text-align: center;
  color: #3a5a7a;
  font-size: 13px;
  line-height: 1.8;
}

.vt-log-empty-title {
  font-size: 15px;
  color: #5a7a9a;
  margin: 0 0 10px;
}

.vt-log-empty-hint {
  margin: 0;
}

/* ===== 设备说明 ===== */
.vt-tip {
  flex-shrink: 0;
  margin: 10px 0 0;
  font-size: 11px;
  line-height: 1.7;
  color: #3a5a7a;
  text-align: center;

  b {
    color: #5a7a9a;
    font-weight: 600;
  }
}

/* ===== 文字输入栏 ===== */.vt-input-bar {
  flex-shrink: 0;
  display: flex;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid rgba(86, 240, 244, 0.08);
}

.vt-input {
  flex: 1;
  min-width: 0;
  height: 38px;
  padding: 0 14px;
  border-radius: 19px;
  border: 1px solid rgba(86, 240, 244, 0.18);
  background: rgba(255, 255, 255, 0.04);
  color: #d0e0f0;
  font-size: 13px;
  outline: none;
  transition: all 0.15s;

  &::placeholder { color: #3a5a7a; }

  &:focus {
    border-color: rgba(86, 240, 244, 0.5);
    background: rgba(86, 240, 244, 0.06);
  }
}

.vt-send-btn {
  flex-shrink: 0;
  width: 38px;
  height: 38px;
  border-radius: 19px;
  border: 1px solid rgba(86, 240, 244, 0.3);
  background: rgba(86, 240, 244, 0.1);
  color: #56f0f4;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;

  &:hover:not(:disabled) {
    background: rgba(86, 240, 244, 0.2);
  }

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
}

.vt-msg {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.vt-msg-avatar {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
}

.vt-msg--user .vt-msg-avatar {
  background: rgba(86, 240, 244, 0.15);
  color: #56f0f4;
}

.vt-msg--assistant .vt-msg-avatar {
  background: rgba(168, 255, 120, 0.14);
  color: #a8ff78;
}

.vt-msg-body {
  flex: 1;
  min-width: 0;
}

.vt-msg-bubble {
  font-size: 13px;
  line-height: 1.75;
  color: #d0e0f0;
  word-break: break-word;

  :deep(table) {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0;
    font-size: 12px;
  }
  :deep(th),
  :deep(td) {
    border: 1px solid rgba(86, 240, 244, 0.12);
    padding: 5px 8px;
    text-align: left;
  }
  :deep(th) {
    background: rgba(86, 240, 244, 0.06);
    color: #a0c8e8;
  }
  :deep(.scope-note) {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-top: 10px;
    font-size: 12px;
    color: #5a7a9a;
  }
}

.vt-msg-bubble--user {
  background: rgba(86, 240, 244, 0.08);
  border: 1px solid rgba(86, 240, 244, 0.15);
  border-radius: 10px;
  padding: 8px 12px;
  display: inline-block;
  color: #c0d8e8;
}

.vt-msg-dots {
  display: inline-flex;
  gap: 4px;

  i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #a8ff78;
    animation: vt-blink 1.2s infinite;
  }
  i:nth-child(2) { animation-delay: 0.2s; }
  i:nth-child(3) { animation-delay: 0.4s; }
}

@keyframes vt-blink {
  0%, 100% { opacity: 0.25; }
  50% { opacity: 1; }
}
</style>
