/**
 * useVoiceChat.ts — 全双工语音对话 Composable
 *
 * 两条独立的音频通路（这是理解本文件的关键）：
 *
 *   1. getUserMedia → AnalyserNode → VAD
 *      浏览器采集的音频。**可以指定设备**（deviceId），macOS 上实测能拿到 iPhone 麦克风。
 *      用途：能量检测（判断有人在说话）、端点检测（判断说完）、音量显示。
 *
 *   2. SpeechRecognition（Web Speech API）
 *      Chrome 自带的识别引擎。**没有 deviceId / audioConstraints 参数**（规范限制），
 *      走自己的采集管线，无法与第 1 条对齐。
 *      用途：把语音转成文字。
 *
 * 因此会出现「VAD 听 iPhone 麦克风、STT 听系统默认输入」的错配。
 * 本文件的策略是：**端点检测以自己算的 VAD 为准，识别结果以 STT 为准，
 * 两者不一致时要有超时兜底，不能卡住**。
 *
 * 纯浏览器 API 实现，零外部依赖。
 */
import { ref, readonly, computed } from 'vue'
import { createSpeechSegmenter, toPlainText, type SpeechSegmenter } from '@/utils/speech-text'

// ===== 全局类型补充 =====

interface ISpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  maxAlternatives: number
  onresult: ((ev: ISpeechRecognitionEvent) => void) | null
  onerror: ((ev: ISpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

interface ISpeechRecognitionEvent extends Event {
  resultIndex: number
  results: ISpeechRecognitionResultList
}

interface ISpeechRecognitionResultList {
  length: number
  [index: number]: ISpeechRecognitionResult
}

interface ISpeechRecognitionResult {
  isFinal: boolean
  length: number
  [index: number]: ISpeechRecognitionAlternative
}

interface ISpeechRecognitionAlternative {
  transcript: string
  confidence: number
}

interface ISpeechRecognitionErrorEvent extends Event {
  error: string
  message: string
}

// ===== 导出类型 =====

/**
 * 语音状态机
 *
 * 刻意分成 5 个用户能感知的态，而不是笼统的「recording」：
 *   listening → hearing → thinking → speaking → listening
 * 用户最常见的困惑是「它到底听没听到我说话」，靠这 5 态就能一眼看出来。
 */
export type VoiceState =
  | 'idle'        // 未启动
  | 'starting'    // 正在申请麦克风
  | 'listening'   // 待命，等你开口
  | 'hearing'     // 正在听你说
  | 'thinking'    // 听到了，正在理解
  | 'speaking'    // 正在朗读回复
  | 'error'       // 出错

export interface TranscriptLine {
  id: string
  role: 'user' | 'assistant'
  text: string
  isStreaming?: boolean
}

/** 可选输入设备 */
export interface AudioInputDevice {
  deviceId: string
  label: string
  isDefault: boolean
}

export interface VoiceChatState {
  state: VoiceState
  stateLabel: string
  interimText: string
  transcripts: TranscriptLine[]
  errorMessage: string
  isSpeaking: boolean
  audioLevel: number
}

// ===== 常量 =====

const STT_LANG = 'zh-CN'
const TTS_RATE = 1.0
const TTS_PITCH = 1.0

/** 能量阈值下限（相对底噪自适应后的兜底值） */
const ENERGY_THRESHOLD_MIN = 0.02
/**
 * 触发阈值倍数（相对实测环境底噪）
 *
 * 为什么不能写死阈值：固定阈值在安静办公室能凑合，在有空调/键盘声的工位上
 * 会不停触发「有人在说话」→ 反复启动识别 → 误发消息。
 * 先测环境底噪再按倍数定阈值，才能在嘈杂环境里不乱触发。
 */
const ENERGY_NOISE_FACTOR = 3.5
/** 连续超阈值采样数（去抖）：单次峰值不算说话 */
const ENERGY_HIT_REQUIRED = 2
/** 底噪采样时长（ms） */
const NOISE_BASELINE_MS = 400
/** VAD 检测频率（ms） */
const VAD_INTERVAL_MS = 100

/**
 * 朗读期间的打断判定
 *
 * 这是最容易出「自己打断自己」的地方：TTS 的声音从扬声器出来，
 * 麦克风把它拾取回来，VAD 判定「有人在说话」→ 触发打断 → AI 说到一半自己停了。
 *
 * 对策：朗读期间继续测能量（当作回声基线），但打断阈值必须
 * 明显高于回声、且持续足够久，用户正常说话才打断得了。
 */
const BARGE_IN_MIN_SPEAK_MS = 700
/**
 * 打断阈值相对 TTS 回声的倍数
 *
 * 取 1.5 而不是更高：人声是「叠加」在 TTS 回声上的，
 * 实测人声峰值与回声峰值的差距并不总是很大，倍数定太高会导致「喊破喉咙也打断不了」。
 * 靠「回声 × 1.5 + 持续 700ms」两个条件共同过滤，兼顾灵敏与抗误触。
 */
const BARGE_IN_ECHO_FACTOR = 1.5
/** 打断阈值相对环境底噪的最低倍数 */
const BARGE_IN_FLOOR_FACTOR = 6

/**
 * 识别超时（ms）
 *
 * 兜底：VAD 说「用户在说话」但 STT 迟迟不出结果时（典型场景：STT 与拾音设备不一致），
 * 不能一直卡在「正在听你说」，要能退出并给出提示。
 */
const STT_RESULT_TIMEOUT_MS = 9000

// ===== 工具 =====

let lineIdCounter = 0
function nextLineId(): string { return `vl-${Date.now()}-${++lineIdCounter}` }

function isSTTSupported(): boolean {
  return !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
}

function isTTSSupported(): boolean {
  return !!window.speechSynthesis
}

function createSTTRecognition(): ISpeechRecognition {
  const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  const rec: ISpeechRecognition = new Ctor()
  rec.lang = STT_LANG
  rec.continuous = false
  rec.interimResults = true
  rec.maxAlternatives = 1
  return rec
}

// ===== 主 Composable =====

export function useVoiceChat(options: {
  onUserSpeech: (text: string) => void
  onInterrupt: () => void
  onError?: (message: string) => void
  /** 识别没听清时回调（用于给用户明确提示，而不是静默重置） */
  onUnclear?: (message: string) => void
}) {
  const _state = ref<VoiceState>('idle')
  const interimText = ref('')
  const transcripts = ref<TranscriptLine[]>([])
  const errorMessage = ref('')
  const isSpeaking = ref(false)
  const audioLevel = ref(0)
  /** 朗读静音：只显示文本，不出声 */
  const speechMuted = ref(false)
  /** 可选输入设备列表 */
  const devices = ref<AudioInputDevice[]>([])
  /** 当前选中的输入设备 deviceId（空 = 跟随系统） */
  const selectedDeviceId = ref('')
  /**
   * 实际生效的输入设备（从音轨 label 反查）
   *
   * macOS 的 Continuity 麦克风是动态的：iPhone 靠近解锁时浏览器采集会切到
   * iPhone 麦克风，离开后切回内置麦克风。界面必须显示「此刻真正在用的那个」，
   * 否则用户选了设备却不知道系统实际用了哪个。
   */
  const activeDeviceLabel = ref('')

  let recognition: ISpeechRecognition | null = null
  let _currentAILineIdx = -1
  let _silenceTimer: ReturnType<typeof setTimeout> | null = null
  /**
   * 本轮是否已被用户打断
   *
   * 打断后本轮的识别结果与朗读内容都要作废，
   * 且要等下一轮（beginAIResponse）才复位。
   */
  let _bargeInFlag = false
  /** 增量朗读分段器：只念「已经写完、不会再被改写」的片段 */
  let _segmenter: SpeechSegmenter = createSpeechSegmenter()

  // VAD 状态
  let _audioCtx: AudioContext | null = null
  let _analyser: AnalyserNode | null = null
  let _stream: MediaStream | null = null
  let _vadTimer: ReturnType<typeof setInterval> | null = null
  let _isSpeakingFlag = false
  let _silenceStartTime = 0
  /** 当前触发阈值（启动时按环境底噪算出） */
  let _energyThreshold = ENERGY_THRESHOLD_MIN
  /** 连续超阈值计数（去抖） */
  let _energyHits = 0
  /** 朗读期间测到的回声能量（滑动峰值） */
  let _echoLevel = 0
  /** 打断判定：超阈值持续计时起点 */
  let _bargeInStart = 0
  /** 识别超时定时器 */
  let _sttTimeoutTimer: ReturnType<typeof setTimeout> | null = null
  /** 本轮是否已拿到识别结果 */
  let _sttGotResult = false
  /** 本轮采到的峰值能量（判断「听到了但没识别出来」） */
  let _peakLevel = 0

  // TTS 队列
  let _ttsQueue: string[] = []
  let _ttsActive = false

  const isSupported = isSTTSupported() && isTTSSupported()

  const stateLabels: Record<VoiceState, string> = {
    'idle': '未启动',
    'starting': '正在准备麦克风…',
    'listening': '我在听，请说话',
    'hearing': '正在听你说…',
    'thinking': '听到了，正在理解…',
    'speaking': '正在回复…',
    'error': '出错了',
  }

  function updateState(s: VoiceState, errMsg?: string) {
    _state.value = s
    if (errMsg !== undefined) errorMessage.value = errMsg
  }

  function buildSnapshot(): VoiceChatState {
    return {
      state: _state.value,
      stateLabel: stateLabels[_state.value],
      interimText: interimText.value,
      transcripts: [...transcripts.value],
      errorMessage: errorMessage.value,
      isSpeaking: isSpeaking.value,
      audioLevel: audioLevel.value,
    }
  }

  // ===== 设备枚举与选择 =====

  /**
   * 枚举可用输入设备
   *
   * 注意（必须让用户知道）：这里的设备选择**只作用于 getUserMedia 通路**
   * （VAD 端点检测 + 录音），**不影响 Chrome SpeechRecognition** ——
   * Web Speech API 没有 deviceId 参数，识别引擎固定使用系统默认输入。
   */
  async function refreshDevices(): Promise<AudioInputDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return []
    const list = await navigator.mediaDevices.enumerateDevices()
    const inputs = list.filter(d => d.kind === 'audioinput')
    devices.value = inputs.map((d, i) => ({
      deviceId: d.deviceId,
      label: d.label || `麦克风 ${i + 1}`,
      isDefault: d.deviceId === 'default',
    }))
    return devices.value
  }

  /**
   * 切换输入设备
   *
   * 需要重建音频链路（getUserMedia 约束在流创建时就定死了），并重新测底噪。
   */
  async function setDevice(deviceId: string) {
    selectedDeviceId.value = deviceId
    if (_stream) {
      // 正在通话中 → 重建音频链
      const wasActive = _state.value !== 'idle' && _state.value !== 'error'
      destroyAudio()
      if (wasActive) {
        await initAudio()
        _state.value = 'listening'
      }
    } else {
      await refreshDevices()
    }
  }

  // ===== 能量检测 VAD =====

  async function initAudio() {
    const constraints: MediaStreamConstraints = {
      audio: selectedDeviceId.value
        ? { deviceId: { exact: selectedDeviceId.value }, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        : { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    }
    _stream = await navigator.mediaDevices.getUserMedia(constraints)
    const track = _stream.getAudioTracks()[0]
    activeDeviceLabel.value = track?.label || ''
    _audioCtx = new AudioContext()
    const source = _audioCtx.createMediaStreamSource(_stream)
    _analyser = _audioCtx.createAnalyser()
    _analyser.fftSize = 256
    _analyser.smoothingTimeConstant = 0.3
    source.connect(_analyser)

    const dataArray = new Uint8Array(_analyser.frequencyBinCount)
    _isSpeakingFlag = false
    _silenceStartTime = 0
    _energyHits = 0
    _echoLevel = 0

    // 先测环境底噪，再据此定触发阈值
    const baseline = await measureNoiseBaseline(_analyser)
    _energyThreshold = Math.max(ENERGY_THRESHOLD_MIN, baseline * ENERGY_NOISE_FACTOR)
    console.log(`[useVoiceChat] 环境底噪 ${baseline.toFixed(4)} → 触发阈值 ${_energyThreshold.toFixed(4)}`)

    _vadTimer = setInterval(() => {
      if (!_analyser) return
      _analyser.getByteFrequencyData(dataArray)

      let sum = 0
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i]
      const avg = sum / dataArray.length / 255
      audioLevel.value = avg

      const now = Date.now()

      // ===== 朗读期间：只测回声，不做普通「开始说话」判定 =====
      if (_state.value === 'speaking') {
        _echoLevel = Math.max(_echoLevel * 0.95, avg)
        checkBargeIn(avg, now)
        return
      }

      if (avg > _energyThreshold) {
        if (avg > _peakLevel) _peakLevel = avg
        // 连续多次超阈值才算「有人在说话」——单次峰值（关门、敲键盘）不算
        _energyHits++
        if (!_isSpeakingFlag && _energyHits >= ENERGY_HIT_REQUIRED) {
          _isSpeakingFlag = true
          _silenceStartTime = 0
          onSpeechStart(now)
        }
      } else {
        _energyHits = 0
        if (_isSpeakingFlag) {
          if (_silenceStartTime === 0) {
            _silenceStartTime = now
          } else if (now - _silenceStartTime >= 1200) {
            _isSpeakingFlag = false
            _silenceStartTime = 0
            onSpeechEnd()
          }
        }
      }
    }, VAD_INTERVAL_MS)
  }

  /**
   * 测量环境底噪
   *
   * 取采样窗口的 90 分位而不是最大值或平均值：
   * 最大值会被偶发的一次杂音拉高，平均值会被长静音拉低，
   * 分位数最接近「稳定背景噪声」这个真实基线。
   */
  async function measureNoiseBaseline(analyser: AnalyserNode): Promise<number> {
    // 自己建 buffer，不复用外部传入的：
    // TS 6 的 Uint8Array 带缓冲区类型泛型（Uint8Array<ArrayBuffer> vs ArrayBufferLike），
    // 跨函数传递会触发类型不兼容报错，这里自建最省事。
    const buf = new Uint8Array(analyser.frequencyBinCount)
    const samples: number[] = []
    const start = Date.now()
    while (Date.now() - start < NOISE_BASELINE_MS) {
      analyser.getByteFrequencyData(buf)
      let sum = 0
      for (let i = 0; i < buf.length; i++) sum += buf[i]
      samples.push(sum / buf.length / 255)
      await new Promise(r => setTimeout(r, 40))
    }
    if (samples.length === 0) return 0
    samples.sort((a, b) => a - b)
    const idx = Math.min(samples.length - 1, Math.floor(samples.length * 0.9))
    return samples[idx]
  }

  function destroyAudio() {
    if (_vadTimer) {
      clearInterval(_vadTimer)
      _vadTimer = null
    }
    if (_stream) {
      _stream.getTracks().forEach(t => t.stop())
      _stream = null
    }
    if (_audioCtx && _audioCtx.state !== 'closed') {
      _audioCtx.close()
      _audioCtx = null
    }
    _analyser = null
    audioLevel.value = 0
    _echoLevel = 0
  }

  // ===== 说话起止判定 =====

  /** 检测到用户开口 */
  function onSpeechStart(_now: number) {
    clearSilenceTimer()

    if (_state.value === 'listening' || _state.value === 'idle') {
      updateState('hearing')
      _sttGotResult = false
      _peakLevel = 0
        startRecognition()
      armSttTimeout()
    }
  }

  /** 检测到用户停下来了（但识别结果可能还没到） */
  function onSpeechEnd() {
    // 结束判定交给识别引擎：Chrome 在静音后会给最终结果。
    // 这里不强行结束，避免把「停顿想措辞」误判成说完。
    clearSilenceTimer()
  }

  /**
   * 朗读期间的打断判定
   *
   * 阈值取「TTS 回声 × 2.2」与「环境底噪 × 6」中的较大者，
   * 并要求持续 700ms 以上 —— 正常说话的能量和时长都能满足，
   * 而扬声器回声两者都不满足。
   */
  function checkBargeIn(avg: number, now: number) {
    const threshold = Math.max(
      _echoLevel * BARGE_IN_ECHO_FACTOR,
      _energyThreshold * (BARGE_IN_FLOOR_FACTOR / ENERGY_NOISE_FACTOR),
    )
    if (avg > threshold) {
      if (_bargeInStart === 0) _bargeInStart = now
      else if (now - _bargeInStart >= BARGE_IN_MIN_SPEAK_MS) {
        _bargeInStart = 0
        triggerBargeIn()
      }
    } else {
      _bargeInStart = 0
    }
  }

  /** 真正被用户打断 */
  function triggerBargeIn() {
    console.log('[useVoiceChat] 🔔 用户打断！')
    cancelTTS()
    _bargeInFlag = true
    if (_currentAILineIdx >= 0) {
      transcripts.value = transcripts.value.map((t, i) =>
        i === _currentAILineIdx ? { ...t, isStreaming: false } : t
      )
    }
    interimText.value = ''
    options.onInterrupt()
    // 用户既然开口了，就是要说新内容 → 直接转入听
    updateState('hearing')
    _sttGotResult = false
    _peakLevel = 0
    startRecognition()
    armSttTimeout()
  }

  /** 识别超时兜底：避免卡在「正在听你说」 */
  function armSttTimeout() {
    clearSttTimeout()
    _sttTimeoutTimer = setTimeout(() => {
      _sttTimeoutTimer = null
      if (_state.value === 'hearing' && !_sttGotResult) {
        const heardSomething = _peakLevel > _energyThreshold * 1.5
        safeAbortRecognition()
        interimText.value = ''
        updateState('listening')
        options.onUnclear?.(
          heardSomething
            ? '识别没听到声音：拾音设备与识别引擎可能不是同一个，请确认系统默认输入'
            : '没听清，请再说一遍',
        )
      }
    }, STT_RESULT_TIMEOUT_MS)
  }

  function clearSttTimeout() {
    if (_sttTimeoutTimer) {
      clearTimeout(_sttTimeoutTimer)
      _sttTimeoutTimer = null
    }
  }

  // ===== STT =====

  /** 启动识别（幂等：已在跑就不重复启） */
  function startRecognition() {
    if (recognition) return
    runSTT()
  }

  function runSTT() {
    if (recognition) return
    recognition = createSTTRecognition()

    recognition.onresult = (event: ISpeechRecognitionEvent) => {
      let final = ''
      let interim = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i]
        if (r.isFinal) {
          final += r[0].transcript
        } else {
          interim += r[0].transcript
        }
      }

      interimText.value = (final + interim).trim()

      if (final.trim()) {
        const text = final.trim()
        _sttGotResult = true
        clearSttTimeout()
        transcripts.value = [...transcripts.value, { id: nextLineId(), role: 'user', text }]
        interimText.value = ''
        safeAbortRecognition()
        options.onUserSpeech(text)
      }
    }

    recognition.onerror = (event: ISpeechRecognitionErrorEvent) => {
      if (event.error === 'no-speech' || event.error === 'aborted') {
        safeAbortRecognition()
        if (_state.value === 'hearing') updateState('listening')
        return
      }
      console.warn('[useVoiceChat] STT 错误:', event.error)
      safeAbortRecognition()
      if (_state.value === 'hearing') updateState('listening')
    }

    recognition.onend = () => {
      // 识别自然结束（用户停顿够久）：回到待命态，等待下一句
      recognition = null
      if (_state.value === 'hearing') {
        // 没拿到结果就结束 → 说明这次没听清
        if (!_sttGotResult) {
          clearSttTimeout()
          updateState('listening')
          options.onUnclear?.('没听清，请再说一遍')
        } else {
          updateState('listening')
        }
      }
    }

    try {
      recognition.start()
      updateState('hearing')
    } catch (err: any) {
      console.warn('[useVoiceChat] 启动 STT 失败:', err.message)
      setTimeout(() => {
        try { recognition?.start() } catch { /* ignore */ }
      }, 200)
    }
  }

  function safeAbortRecognition() {
    if (recognition) {
      try { recognition.stop() } catch { /* ignore */ }
      recognition = null
    }
  }

  // ===== TTS =====

  function enqueueTTS(text: string) {
    if (!text.trim() || !isTTSSupported()) return
    // 静音朗读：只留文字，不出声
    if (speechMuted.value) return
    _ttsQueue.push(text)
    if (!_ttsActive) playNextTTS()
  }

  /**
   * 设置朗读静音
   * 打开静音时立即停止正在念的内容 —— 否则要点一下才生效，会有「已经念了一半」的错位感。
   */
  function setSpeechMuted(muted: boolean) {
    speechMuted.value = muted
    if (muted) cancelTTS()
  }

  /** 立即停止当前朗读（不改变静音开关状态） */
  function cancelSpeaking() {
    cancelTTS()
  }

  function playNextTTS() {
    if (_ttsQueue.length === 0 || _bargeInFlag) {
      _ttsActive = false
      isSpeaking.value = false
      return
    }
    _ttsActive = true

    const text = _ttsQueue.shift()!
    const synth = window.speechSynthesis
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = STT_LANG
    utterance.rate = TTS_RATE
    utterance.pitch = TTS_PITCH

    const voices = synth.getVoices()
    const zhVoice = voices.find(v => v.lang.startsWith('zh-CN') || v.lang.startsWith('zh'))
    if (zhVoice) utterance.voice = zhVoice

    isSpeaking.value = true

    utterance.onend = () => {
      if (_bargeInFlag) return
      playNextTTS()
    }

    utterance.onerror = () => {
      if (_bargeInFlag) return
      playNextTTS()
    }

    synth.speak(utterance)
  }

  function cancelTTS() {
    _bargeInFlag = true
    _ttsQueue = []
    _ttsActive = false
    window.speechSynthesis.cancel()
    isSpeaking.value = false
  }

  // ===== 静音计时器 =====

  function clearSilenceTimer() {
    if (_silenceTimer) {
      clearTimeout(_silenceTimer)
      _silenceTimer = null
    }
  }

  // ===== 父组件桥接 =====

  /**
   * 开始一轮 AI 回复
   *
   * 状态先进入 thinking（而不是 speaking）：
   * LLM 首 token 通常要 1~3 秒，这段时间用户完全不知道系统听没听到，
   * 明确区分「听到了」和「开始回答」是这个交互的关键。
   */
  function beginAIResponse() {
    _bargeInFlag = false
    _currentAILineIdx = transcripts.value.length
    transcripts.value = [...transcripts.value, {
      id: nextLineId(), role: 'assistant', text: '', isStreaming: true,
    }]
    // 每一轮回复都要重置分段器，避免上一轮的已念位置影响这一轮
    _segmenter = createSpeechSegmenter()
    updateState('thinking')
  }

  /**
   * 喂入 AI 回复的当前全量文本
   *
   * 与旧实现的区别：旧实现是「按字符长度切片，把新增部分直接丢进 TTS」，
   * 会念出半句、也会把 Markdown 标记和表格符号念出来。
   * 现在交给分段器：只念已经写完的行（以换行结束），表格留到结束时统一转叙述。
   */
  function feedAIText(fullText: string) {
    if (_bargeInFlag) return

    // 自愈：上一轮已经结束（_currentAILineIdx 被清空）但新流又来了，
    // 说明这是一轮新回复 —— 补开一行，否则转写区不显示新内容。
    if (_currentAILineIdx < 0) {
      _currentAILineIdx = transcripts.value.length
      transcripts.value = [...transcripts.value, {
        id: nextLineId(), role: 'assistant', text: '', isStreaming: true,
      }]
      updateState('speaking')
    }

    // 转写区显示纯文本：屏幕上不该看到裸露的 `**`、`|`、`<div>`
    const displayText = toPlainText(fullText)
    transcripts.value = transcripts.value.map((t, i) =>
      i === _currentAILineIdx ? { ...t, text: displayText } : t
    )

    // 首个 token 到达 → 真正开始回答
    if (_state.value === 'thinking') updateState('speaking')

    const sayables = _segmenter.push(fullText)
    for (const s of sayables) enqueueTTS(s)
  }

  /** AI 回复结束：把剩余内容（表格摘要、未写完的尾巴、数据范围）念出来 */
  function endAIResponse(fullText?: string) {
    if (_bargeInFlag) return
    transcripts.value = transcripts.value.map((t, i) =>
      i === _currentAILineIdx ? { ...t, isStreaming: false } : t
    )
    const tail = _segmenter.flush(fullText ?? '')
    if (tail) enqueueTTS(tail)
    _currentAILineIdx = -1
    // 朗读完回到待命
    if (_state.value !== 'error') updateState('listening')
  }

  // ===== 生命周期 =====

  async function startVoiceChat() {
    if (!isSupported) {
      const msg = '当前浏览器不支持语音输入（需要 Chrome/Edge）'
      updateState('error', msg)
      options.onError?.(msg)
      return
    }

    // 预加载 TTS voices
    window.speechSynthesis.getVoices()
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices()
    }

    transcripts.value = []
    interimText.value = ''
    _bargeInFlag = false
    _currentAILineIdx = -1
    _segmenter = createSpeechSegmenter()

    updateState('starting')
    try {
      await initAudio()
      await refreshDevices()
      updateState('listening')
      console.log('[useVoiceChat] ✅ 语音通话已启动')
    } catch (err: any) {
      console.error('[useVoiceChat] 初始化失败:', err)
      const msg = err.name === 'NotAllowedError'
        ? '需要麦克风权限才能使用语音通话，请在浏览器设置中允许。'
        : err.name === 'NotFoundError'
          ? '没有找到可用的麦克风设备。'
          : `语音引擎启动失败: ${err.message}`
      updateState('error', msg)
      options.onError?.(msg)
    }
  }

  async function hangUp() {
    cancelTTS()
    clearSilenceTimer()
    clearSttTimeout()
    safeAbortRecognition()
    destroyAudio()

    _bargeInFlag = false
    _currentAILineIdx = -1
    _segmenter = createSpeechSegmenter()
    interimText.value = ''
    updateState('idle')
    console.log('[useVoiceChat] 语音通话已挂断')
  }

  return {
    state: readonly(_state),
    stateLabel: computed(() => stateLabels[_state.value]),
    interimText: readonly(interimText),
    transcripts: readonly(transcripts),
    errorMessage: readonly(errorMessage),
    isSpeaking: readonly(isSpeaking),
    audioLevel: readonly(audioLevel),
    speechMuted: readonly(speechMuted),
    devices: readonly(devices),
    selectedDeviceId: readonly(selectedDeviceId),
    activeDeviceLabel: readonly(activeDeviceLabel),
    isSupported,
    buildSnapshot,
    startVoiceChat,
    hangUp,
    beginAIResponse,
    feedAIText,
    endAIResponse,
    setSpeechMuted,
    cancelSpeaking,
    refreshDevices,
    setDevice,
  }
}
