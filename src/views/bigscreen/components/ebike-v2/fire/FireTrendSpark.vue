<template>
  <svg
    class="spark"
    :viewBox="`0 0 ${W} ${H}`"
    preserveAspectRatio="none"
    role="img"
    :aria-label="ariaLabel"
  >
    <defs>
      <!-- 面积渐变：底部 #002857 → 顶部 #004C94（设计稿 94:9962 导出实测） -->
      <linearGradient :id="gid" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#002857" />
        <stop offset="1" stop-color="#004C94" />
      </linearGradient>
      <!-- 越限区面积：异常红压暗一档，与蓝色面积同一明度档，贴着不刺眼 -->
      <linearGradient :id="`${gid}-alert`" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#3a1526" />
        <stop offset="1" stop-color="#9c3340" />
      </linearGradient>
      <!-- 裁剪区：阈值线以下（越限区） -->
      <clipPath :id="`${gid}-below`">
        <rect
          x="0"
          :y="thresholdY ?? H"
          :width="W"
          :height="thresholdY != null ? H - thresholdY : 0"
        />
      </clipPath>
    </defs>

    <path v-if="areaPath" :d="areaPath" :fill="`url(#${gid})`" />
    <path
      v-if="linePath"
      :d="linePath"
      fill="none"
      stroke="#6facdc"
      stroke-width="1"
      stroke-linecap="round"
      vector-effect="non-scaling-stroke"
    />

    <!-- 越限区面积：把曲线夹到阈值线上再沿阈值线闭合，得到的正好是
         "曲线跌到线以下"的那一块；曲线全在线上时面积为 0，不画。 -->
    <path v-if="alertAreaPath" :d="alertAreaPath" :fill="`url(#${gid}-alert)`" />
    <!-- 越限段曲线：同一条路径裁剪到阈值线以下，只有跌破的那几段变红 -->
    <path
      v-if="thresholdY != null && linePath"
      :d="linePath"
      :clip-path="`url(#${gid}-below)`"
      fill="none"
      stroke="#ff8080"
      stroke-width="1"
      stroke-linecap="round"
      vector-effect="non-scaling-stroke"
    />

    <!-- 低限阈值线：中性蓝虚线，贯穿整宽 -->
    <line
      v-if="thresholdY != null"
      class="spark__threshold"
      x1="0.5"
      :y1="thresholdY"
      :x2="W - 0.5"
      :y2="thresholdY"
    />
  </svg>
</template>

<script setup lang="ts">
/**
 * 消防总览 · 迷你趋势面积图
 *
 * 设计稿 94:9962 / 94:9963 / 94:9967 的结构：一条平滑曲线 + 曲线下方渐变填充
 * + 一条贯穿整宽的阈值虚线，画布 292×66（曲线占上 53.5px，填充一直到底部 65.5px）。
 *
 * 阈值线的三条约定（2026-12-04 用户定）：
 *   1. 垂直居中 —— 阈值是约定值（液位 70% 预警、最不利点规范约定值），
 *      线固定在画布垂直中线，不随数据、不随量程跑。曲线按"相对阈值偏离多少"
 *      等比例落位：在线上就是高于阈值，在线下就是低于阈值，偏离多远就是多远。
 *   2. 不用异常红 —— 红色在本项目是异常专用色，阈值是"参考线"不是"告警"。
 *      线用中性蓝；红色只出现在曲线真正跌到线以下的那一段（裁剪区实现）。
 *   3. 不传 threshold 就不画线（泵房指标卡等没有阈值的场景）。
 *
 * 为什么自己画而不是用 ECharts：
 *   - 设计稿里这三个图就是"纯曲线 + 面积"：没有坐标轴、没有图例、没有 tooltip，
 *     用 ECharts 要把这些默认组件全关掉，只剩 series —— 等于只用它画一条 path。
 *   - 尺寸只有 291×65，一次 ECharts 实例要挂 grid/axis/动画/canvas 上下文，
 *     而大屏是 3s 刷新周期 + 三维模型持续动画，三个实例的 setOption/resize
 *     是白付的开销；SVG 只是一串 path 字符串，每轮重算一次，成本可忽略。
 *   - 颜色走固定值（设计稿配色），跟着主题切换不需要重新 setOption。
 *   - 与本项目既有做法一致：组态画面（EbikeV2SceneCanvas）也是自绘 SVG。
 *
 * 什么时候该换成 ECharts：要 tooltip 读某个时刻的精确值、要坐标轴刻度、
 * 要多序列对比或时间轴缩放 —— 那时它才划算。
 */
import { computed, useId } from 'vue'

/** 画布尺寸（与设计稿导出的 SVG 一致） */
const W = 292
const H = 66
/** 曲线带的上下沿（无阈值时用） */
const Y_TOP = 0.5
const Y_BOTTOM = 53.5
/** 面积填充的底边 */
const Y_AREA = 65.5
/**
 * 阈值线的固定高度：画布垂直中线。
 *
 * 中线到曲线带上沿 32.5px，往下同样 32.5px 正好落在面积底边 Y_AREA ——
 * 整张图就是一块"以阈值为中心、上下等宽"的空间，阈值线天然居中，
 * 上下两侧用同一个比例尺，偏离阈值多远在视觉上就是多远。
 */
const Y_MID = H / 2

const props = defineProps<{
  /** 趋势序列（24 个点） */
  series: number[]
  /** 低限阈值（与 series 同单位）：画成贯穿整宽、垂直居中的中性虚线。不传则不画线。 */
  threshold?: number
  /**
   * 固定纵轴值域 [min, max]（与 series 同单位），仅在没传 threshold 时生效。
   *
   * 传了 threshold 就以阈值居中为准（见 Y_MID），这个值域不再参与定位；
   * 给了就按它画，不给则按数据自适应 —— 用于没有阈值概念的调用方。
   */
  domain?: [number, number]
  /** 无障碍标签（读屏用） */
  ariaLabel?: string
}>()

/** 渐变 id 必须每实例唯一，否则同页多个图会互相覆盖 */
const gid = `fire-trend-spark-${useId()}`

/** 有效阈值（没传或非数字都视为无阈值） */
const threshold = computed(() => {
  const t = props.threshold
  return t != null && Number.isFinite(t) ? t : null
})

/**
 * 纵轴映射，两种模式：
 *   centered —— 有阈值：以阈值为锚点垂直居中，span 取"数据离阈值最远有多远"，
 *              上下同比例尺；线永远在中线，曲线只反映相对阈值的偏离。
 *   band     —— 无阈值：固定值域优先，否则按数据自适应，铺满曲线带。
 */
type Scale =
  | { kind: 'centered'; thr: number; span: number }
  | { kind: 'band'; min: number; max: number }

const scale = computed<Scale | null>(() => {
  const s = props.series.filter((v) => Number.isFinite(v))
  if (s.length < 2) return null
  const thr = threshold.value
  if (thr != null) {
    const far = Math.max(...s.map((v) => Math.abs(v - thr)))
    // 数据全等于阈值时没有偏离可缩放，给 1 的兜底跨度避免除零
    return { kind: 'centered', thr, span: far > 0 ? far : 1 }
  }
  const d = props.domain
  if (d && Number.isFinite(d[0]) && Number.isFinite(d[1]) && d[1] > d[0]) {
    return { kind: 'band', min: d[0], max: d[1] }
  }
  const min = Math.min(...s)
  const max = Math.max(...s)
  return { kind: 'band', min, max: max > min ? max : min + 1 }
})

/** 数值 → 画布 y；越出范围的两端夹住，避免画出画布外 */
function yOf(v: number, sc: Scale): number {
  if (sc.kind === 'centered') {
    const y = Y_MID - ((v - sc.thr) / sc.span) * (Y_MID - Y_TOP)
    return Math.min(Y_AREA, Math.max(Y_TOP, y))
  }
  const t = (v - sc.min) / (sc.max - sc.min)
  const y = Y_BOTTOM - t * (Y_BOTTOM - Y_TOP)
  return Math.min(Y_BOTTOM, Math.max(Y_TOP, y))
}

/** 数据 → 画布坐标点 */
const points = computed(() => {
  const sc = scale.value
  if (!sc) return []
  const s = props.series.filter((v) => Number.isFinite(v))
  const x0 = 0.5
  const x1 = W - 0.5
  const step = (x1 - x0) / (s.length - 1)
  return s.map((v, i) => ({ x: x0 + step * i, y: yOf(v, sc) }))
})

/** 阈值线的 y：恒为画布垂直中线；无阈值时为 null */
const thresholdY = computed(() => (threshold.value != null && scale.value ? Y_MID : null))

/**
 * Catmull-Rom 转三次贝塞尔：过点且切线连续，比折线自然，比样条省。
 * 控制点取前后邻点的 1/6 偏移量。
 */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return ''
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
  }
  return d
}

const linePath = computed(() => smoothPath(points.value))

/** 面积：曲线 + 右侧落到底边 + 底边 + 左侧回到起点 */
const areaPath = computed(() => {
  const pts = points.value
  if (pts.length < 2) return ''
  const line = smoothPath(pts)
  const last = pts[pts.length - 1]
  const first = pts[0]
  return `${line} L ${last.x.toFixed(2)} ${Y_AREA} L ${first.x.toFixed(2)} ${Y_AREA} Z`
})

/**
 * 越限区面积：曲线与阈值线之间、曲线在线下的那一块。
 *
 * 做法：把每个采样点的 y 夹成 max(y, 阈值线 y) —— 线以上的点被压到线上，
 * 线以下的点保持原样；再沿阈值线闭合。闭合出来的区域正是"跌到线以下"的
 * 那一块，曲线全在线上时厚度为 0，直接不画。
 *
 * 不能用"整块面积 ∩ 线以下裁剪区"：整块面积本来就铺满曲线下方，
 * 与"线以下"相交后是线下一整条横带 —— 曲线全在线上时也会常驻一条红带。
 */
const alertAreaPath = computed(() => {
  const y = thresholdY.value
  const pts = points.value
  if (y == null || pts.length < 2) return ''
  if (!pts.some((p) => p.y > y + 0.01)) return ''
  const clamped = pts.map((p) => ({ x: p.x, y: Math.max(p.y, y) }))
  const line = smoothPath(clamped)
  const last = clamped[clamped.length - 1]
  const first = clamped[0]
  return `${line} L ${last.x.toFixed(2)} ${y.toFixed(2)} L ${first.x.toFixed(2)} ${y.toFixed(2)} Z`
})
</script>

<style lang="scss" scoped>
/* 尺寸由外层布局给（设计稿 291×65），这里只兜底 */
.spark {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

/* 阈值虚线：中性蓝 #8FB0D8（L3 辅助说明色）、2px 实 2px 空、1px 线宽。
   不用红 —— 红色只留给"已经越限"的那一段曲线。
   non-scaling-stroke 让线宽与虚线段长按屏幕像素算，不随 viewBox 拉伸变形。 */
.spark__threshold {
  stroke: #8fb0d8;
  stroke-width: 1;
  stroke-dasharray: 2 2;
  vector-effect: non-scaling-stroke;
}
</style>
