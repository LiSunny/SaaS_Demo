<template>
  <!-- Teleport 到 body：气泡比 ⓘ 宽得多，卡片自身 overflow:hidden 会把它裁掉 -->
  <Teleport to="body">
    <div
      v-if="pos"
      class="fire-tip"
      :class="{ 'is-flipped': pos.flipped }"
      :style="{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        width: `${tipW}px`,
        minHeight: `${tipH}px`,
      }"
      role="tooltip"
    >
      <img class="fire-tip__bg" :src="bg" alt="" />
      <div class="fire-tip__body">
        <p class="fire-tip__title">{{ title }}</p>
        <p class="fire-tip__desc">{{ desc }}</p>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * ⓘ 说明气泡（消防总览页共用）
 *
 * 样式只有一套，设计稿里两个气泡的差别只有尺寸：
 *   实时警情卡  #226:1273  180×69  「待处置火警」等 4 条
 *   设备状态卡  #226:1328  268×84  「设备完好率」
 * 两者底色都是 #0F325E、圆角 8、尖角在左侧 y≈16.5、内容框左 17 右 8 上下 8，
 * 标题 14px/600/#CFE4FF、正文 12px/#789ABF —— 所以做成一个组件，尺寸由调用方给，
 * 不在两张卡里各写一份（两份必然漂移）。
 *
 * 用法：
 *   <button @mouseenter="anchor = $event.currentTarget" @mouseleave="anchor = null">
 *   <FireInfoTip :anchor="anchor" :title="..." :desc="..." :width="268" :height="84" :bg="tipBg" />
 *
 * anchor 传 null 即收起。坐标按 ⓘ 的真实位置算，尺寸按 1920×1080 基准换算，
 * 任意视口下尖角都落在 ⓘ 上；右侧放不下时整体翻到 ⓘ 左侧，背景水平镜像。
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'

const props = withDefaults(
  defineProps<{
    /** 触发元素（ⓘ 按钮）；null = 不显示 */
    anchor: HTMLElement | null
    title: string
    desc: string
    /** 气泡宽高（设计 px，1920×1080 基准） */
    width: number
    height: number
    /** 气泡背景图（含左侧尖角） */
    bg: string
    /** 气泡与 ⓘ 的间距（设计 px） */
    gap?: number
  }>(),
  { gap: 4 },
)

/** 两个设计稿气泡的尖角都在左侧 y=8.48~24.48，中心 16.48 */
const ARROW_Y = 16.48

/** 设计 px → 真实像素：与 CSS 里的 vw()/vh() 同一套 1920/1080 基准 */
const scaleW = () => window.innerWidth / 1920
const scaleH = () => window.innerHeight / 1080

const tipW = computed(() => props.width * scaleW())
const tipH = computed(() => props.height * scaleH())

const pos = computed(() => {
  const el = props.anchor
  if (!el) return null
  const r = el.getBoundingClientRect()
  const w = scaleW()
  const gap = props.gap * w
  let left = r.right + gap
  let flipped = false
  // ⓘ 贴着视口右缘时气泡向右会出屏 —— 翻到左侧
  if (left + tipW.value > window.innerWidth - 8 * w) {
    flipped = true
    left = r.left - gap - tipW.value
  }
  return {
    left,
    top: r.top + r.height / 2 - ARROW_Y * scaleH(),
    flipped,
  }
})

/** Esc 收起：键盘用户不需要把鼠标移开 */
function onKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape') emit('dismiss')
}
const emit = defineEmits<{ dismiss: [] }>()

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;

.fire-tip {
  position: fixed;
  z-index: 10050;
  pointer-events: none;
}

/* 背景：圆角 8 的气泡，尖角在左侧 y≈16.5 */
.fire-tip__bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

/* 翻到 ⓘ 左侧时把背景水平镜像，尖角换到右侧 */
.fire-tip.is-flipped .fire-tip__bg {
  transform: scaleX(-1);
}

/* 内容框：设计稿 x=17 y=8 —— 左 17（尖角 8 + 9）、右 8、上下各 8 */
.fire-tip__body {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: vh(6);
  padding: vh(8) vw(8) vh(8) vw(17);
}

.fire-tip.is-flipped .fire-tip__body {
  padding: vh(8) vw(17) vh(8) vw(8);
}

.fire-tip__title {
  margin: 0;
  font-family: 'PingFang SC', 'Alibaba PuHuiTi', sans-serif;
  font-weight: 600;
  font-size: clamp(10px, calc(14 * var(--min-scale)), 14px);
  line-height: vh(20);
  color: #cfe4ff;
}

.fire-tip__desc {
  margin: 0;
  font-family: 'PingFang SC', 'Alibaba PuHuiTi', sans-serif;
  font-size: clamp(10px, calc(12 * var(--min-scale)), 12px);
  line-height: vh(18);
  color: #789abf;
}
</style>
