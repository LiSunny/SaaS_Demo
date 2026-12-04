<template>
  <EbikeV2Card title="设备状态监控">
    <div class="iip">
      <!-- ===== 总体块：图标 + 标题(ⓘ) + 完好率数值 + 状态环 ===== -->
      <div class="iip__total">
        <div class="iip__total-row">
          <!-- 设计稿 #80:4950「组合 4」48.72×47.95：六边形文档徽标 -->
          <span class="iip__emblem">
            <img src="@/assets/bigscreen/ebike-v2/fire/fire-state-hexagon.png" alt="" />
          </span>

          <div class="iip__total-text">
            <div class="iip__total-title">
              完好率
              <button
                type="button"
                class="iip__info"
                :aria-label="`完好率说明：${RATE_TIP.desc}`"
                @mouseenter="tipAnchor = $event.currentTarget as HTMLElement"
                @mouseleave="tipAnchor = null"
                @focus="tipAnchor = $event.currentTarget as HTMLElement"
                @blur="tipAnchor = null"
              >
                <img :src="iconInfo" alt="" />
              </button>
            </div>
            <div class="iip__total-value">
              <span
                class="iip__value-num"
                :class="{ 'iip__value-num--abnormal': overallAbnormal }"
              >
                {{ DEVICE_OVERALL.rate.toFixed(1) }}
              </span>
              <span class="iip__unit">%</span>
            </div>
          </div>

          <!-- 状态分布环（设计稿 #226:1314）：故障 → 离线 → 正常 -->
          <span class="iip__ring">
            <FireDonut :segments="donutSegments" :size="64" :thickness="10" :gap="0" />
          </span>
        </div>

        <!-- 状态图例（设计稿 #80:4975）：一行两项，左离线右故障 -->
        <div class="iip__legend">
          <span v-for="d in OVERALL_LEGEND" :key="d.key" class="iip__legend-item">
            <span class="iip__legend-label">
              <i class="iip__legend-dot" :style="{ background: d.color }" />{{ d.label }}
            </span>
            <b>{{ (d.ratio * 100).toFixed(1) }}%</b>
          </span>
        </div>
      </div>

      <div class="iip__divider" />

      <!-- ===== 分区标题 + 更多入口（设计稿 #80:6056） ===== -->
      <div class="iip__section">
        <span class="iip__section-title">各系统状态详情</span>
        <span class="iip__more">更多 ›</span>
      </div>

      <!-- ===== 9 个系统：每页 8 个（2 列 4 行），横向分页、5 秒自动轮播 ===== -->
      <div
        class="iip__systems"
        role="group"
        aria-label="各系统状态详情，可左右翻页"
        tabindex="0"
        @mouseenter="pause"
        @mouseleave="resume"
        @wheel="onWheel"
        @keydown="onKeydown"
      >
        <div class="iip__track" :style="{ transform: `translateX(-${page * 100}%)` }">
          <div v-for="(rows, pi) in pages" :key="pi" class="iip__page">
            <div v-for="(row, ri) in rows" :key="ri" class="iip__sys-row">
              <div v-for="r in row" :key="r.key" class="iip__sys">
                <div class="iip__sys-head">
                  <img class="iip__sys-icon" :src="SYS_ICONS[r.icon]" alt="" />
                  <span class="iip__sys-name" :title="r.name">{{ r.name }}</span>
                  <!-- 设计稿第一行右侧没有台数；只有尚未建档案的系统标「待接入」 -->
                  <span v-if="r.pending" class="iip__sys-pending">待接入</span>
                </div>
                <div class="iip__sys-foot">
                  <span class="iip__sys-label">完好率</span>
                  <span class="iip__sys-bar">
                    <i v-if="!r.pending" :style="{ width: normalWidth(r) }" />
                  </span>
                  <span class="iip__sys-rate" :class="{ 'is-pending': r.pending }">
                    {{ r.pending ? '—' : `${r.rate.toFixed(1)}%` }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ⓘ 说明气泡（设计稿 #226:1328，268×84），与实时警情卡共用同一个组件 -->
    <FireInfoTip
      :anchor="tipAnchor"
      :title="RATE_TIP.title"
      :desc="RATE_TIP.desc"
      :width="268"
      :height="84"
      :bg="tipBg"
      @dismiss="tipAnchor = null"
    />
  </EbikeV2Card>
</template>

<script setup lang="ts">
/**
 * 消防总览 · 设备状态监控
 *
 * 版式按 Figma 设计稿 Section 80:4933（522×500，2026-12-04 新稿）：
 *
 *   总体块  #80:4948：六边形徽标 48.72×47.95 + 「完好率」(ⓘ) + 数值 36px + 状态环 64×64
 *           图例 #80:4975：一行两项（离线 | 故障），色块 10×10 + 名称 15px + 右对齐百分比 16px
 *   分隔线  1px rgba(120,190,255,.16)
 *   分区    4×12 竖条 + 「各系统状态详情」15px + 右对齐「更多 ›」12px
 *   8 系统  2 列 4 行卡片（底 rgba(0,31,60,.5)、描边 1px #002C51、圆角 4、内距 8、行距 8）
 *           每格两行：① 14×14 图标 + 系统全称 14px（设计稿右侧没有台数）
 *                     ② 「完好率」14px + 占比条 4px + 右对齐百分比 14px
 *           用户 2026-12-04 追加第 9 个「可燃气体监控」：一屏放不下，按 8 个一页
 *           横向分页、5 秒自动轮播、悬停暂停（详见下方「分页轮播」段）
 *
 * 数值口径：完好率 =（总数 − 故障 − 离线）/ 总数，由 `fire-mock.ts` 算出，不手写百分比；
 * 状态环与图例用同一口径的三态分布（正常 / 故障 / 离线），三项之和恒为 100%。
 *
 * 与设计稿的偏离（均有理由，勿"顺手改回去"）：
 *   1. 5 个尚未建档案的系统不编数据：进度条留空、百分比写「—」、名称后标「待接入」。
 *      设计稿 8 格全是 98.0%，那是占位值；本卡沿用项目"不用 mock 数字冒充"的规则。
 *      第 9 个「可燃气体监控」平台也没有档案，同样标「待接入」。
 *   2. 完好率低于目标时主数值转异常红（设计稿只有蓝渐变一种态）。
 *   3. 环与图例的故障橙 / 离线灰按设计稿取色，与本页「异常统一一个红」的旧口径不同 ——
 *      用户 2026-12-04 明确要求本卡照最新设计稿。
 *   4. 「可燃气体监控」不在设计稿里，图标取项目图标库 lucide 的 flame（线性、描边与颜色已对齐）。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import EbikeV2Card from '../EbikeV2Card.vue'
import FireDonut from './FireDonut.vue'
import FireInfoTip from './FireInfoTip.vue'
import {
  DEVICE_OVERALL,
  OVERALL_DIST,
  OVERALL_LEGEND,
  RATE_TARGET,
  SYSTEM_ROWS,
  type SystemRow,
} from './fire-mock'
import iconInfo from '@/assets/bigscreen/ebike-v2/fire/integrity/info-icon.svg'
import tipBg from '@/assets/bigscreen/ebike-v2/fire/integrity/tip-bg.svg'
import sysWater from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-water.svg'
import sysGas from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-gas.svg'
import sysSmoke from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-smoke.svg'
import sysAlarm from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-alarm.svg'
import sysDoor from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-door.svg'
import sysEvac from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-evac.svg'
import sysPower from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-power.svg'
import sysElec from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-elec.svg'
import sysCombustible from '@/assets/bigscreen/ebike-v2/fire/integrity/sys-combustible.svg'

/** 系统图标：设计稿原图导出（14×14 线性，#A0BDD8），不自绘 */
const SYS_ICONS: Record<string, string> = {
  water: sysWater,
  gas: sysGas,
  smoke: sysSmoke,
  alarm: sysAlarm,
  door: sysDoor,
  evac: sysEvac,
  power: sysPower,
  elec: sysElec,
  /** 设计稿没有可燃气体素材，取项目图标库 lucide 的 flame（同为线性，描边与颜色已对齐） */
  combustible: sysCombustible,
}

/** ⓘ 说明气泡文案（设计稿 #226:1333 / #226:1348） */
const RATE_TIP = {
  title: '设备完好率',
  desc: '完好率 = 正常设备数 ÷ 设备总数 × 100%；故障、离线设备均不计入正常',
}

const tipAnchor = ref<HTMLElement | null>(null)

/** 总体完好率是否达标：达标为正常，低于目标即异常（同一个红） */
const overallAbnormal = computed(() => DEVICE_OVERALL.rate < RATE_TARGET)

/** 环形图分段：故障 → 离线 → 正常（设计稿 #226:1314 的排列） */
const donutSegments = computed(() =>
  OVERALL_DIST.filter((d) => d.count > 0).map((d) => ({ value: d.ratio, color: d.color })),
)

/** 9 个系统按 2 列切成 5 行（4 行满 + 1 行只有可燃气体监控），再按 8 个一页分组 */
const sysRows = computed(() => {
  const rows: SystemRow[][] = []
  for (let i = 0; i < SYSTEM_ROWS.length; i += 2) rows.push(SYSTEM_ROWS.slice(i, i + 2))
  return rows
})

/** 系统行占比条：只画正常占比，其余留空 */
function normalWidth(r: SystemRow): string {
  if (!r.total) return '0%'
  return `${((r.normal / r.total) * 100).toFixed(2)}%`
}

/* ============================================================
 * 分页轮播
 *
 * 9 个系统一屏放不下（设计稿是 2 列 4 行 = 8 格），按 8 个一页横向分页：
 *   第 1 页 8 个，第 2 页 1 个（可燃气体监控）
 * 每 5 秒自动切到下一页，鼠标悬停时暂停；横向滚轮 / 左右方向键可手动翻页。
 * 只有一页时不启动定时器，也不响应翻页。
 * ============================================================ */

/** 每页 8 个（2 列 × 4 行），与设计稿 80:4933 的版式一致 */
const PAGE_SIZE = 8
const AUTOPLAY_MS = 5000

const pages = computed<SystemRow[][][]>(() => {
  const out: SystemRow[][][] = []
  for (let i = 0; i < sysRows.value.length; i += PAGE_SIZE / 2) {
    out.push(sysRows.value.slice(i, i + PAGE_SIZE / 2))
  }
  return out
})
const pageCount = computed(() => pages.value.length)
const page = ref(0)

/** 系统开了「减少动态效果」时不自动轮播，仍可手动翻页 */
const reduceMotion =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

let timer: number | undefined
let hovered = false

function stop() {
  if (timer !== undefined) {
    window.clearInterval(timer)
    timer = undefined
  }
}

function start() {
  stop()
  if (reduceMotion || pageCount.value < 2 || hovered) return
  timer = window.setInterval(() => go(1), AUTOPLAY_MS)
}

function go(delta: number) {
  if (pageCount.value < 2) return
  page.value = (page.value + delta + pageCount.value) % pageCount.value
}

/** 悬停暂停：值班员正在看某一页时不打断 */
function pause() {
  hovered = true
  stop()
}

function resume() {
  hovered = false
  start()
}

/** 横向滚轮 / 触控板横滑翻页；纵向滚轮不拦（大屏本身不滚动，但别误触） */
let wheelLock = false
function onWheel(ev: WheelEvent) {
  if (Math.abs(ev.deltaX) <= Math.abs(ev.deltaY)) return
  if (Math.abs(ev.deltaX) < 12 || wheelLock) return
  wheelLock = true
  go(ev.deltaX > 0 ? 1 : -1)
  window.setTimeout(() => (wheelLock = false), 500)
}

function onKeydown(ev: KeyboardEvent) {
  if (ev.key === 'ArrowRight') go(1)
  else if (ev.key === 'ArrowLeft') go(-1)
}

onMounted(start)
onBeforeUnmount(stop)
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;
@use "./fire-common.scss" as *;

/* 卡片内容区：设计稿 #80:4947 —— 内距 10px 12px，块间距 12px */
.iip {
  @include fire-panel;
  gap: vh(12);
}

/* ===== 总体块：设计稿 #80:4948（内距 8px 12px 0、间距 8、圆角 8，无底色） ===== */
.iip__total {
  display: flex;
  flex-direction: column;
  gap: vh(8);
  flex-shrink: 0;
  padding: vh(8) vw(12) 0;
  border-radius: vw(8);
}

.iip__total-row {
  display: flex;
  align-items: center;
  gap: vw(16);
}

/* 六边形文档徽标：设计稿 #80:4950「组合 4」48.72×47.95（略宽于高，按设计稿比例） */
.iip__emblem {
  flex-shrink: 0;
  width: vw(48.72);
  height: vh(47.95);
  display: flex;
  align-items: center;
  justify-content: center;

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
}

/* 状态分布环：设计稿 64×64、环宽 10，贴内容右缘 */
.iip__ring {
  flex-shrink: 0;
  width: min(vw(64), vh(64));
  height: min(vw(64), vh(64));
  display: block;

  :deep(svg) {
    width: 100%;
    height: 100%;
  }
}

.iip__total-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: vh(8);
}

/* 「完好率」：设计稿 #80:4966 —— 15px / 行高 16.8 / #CFE4FF */
.iip__total-title {
  display: flex;
  align-items: center;
  gap: vw(4);
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(#{$fire-min-size}px, calc(15 * var(--min-scale)), 15px);
  line-height: vh(16.8);
  color: #cfe4ff;
  white-space: nowrap;
}

/* ⓘ：设计稿 #80:4967 13×13 原图导出。按钮只做可聚焦载体，外观完全交给图 */
.iip__info {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: min(vw(13), vh(13));
  height: min(vw(13), vh(13));
  padding: 0;
  border: 0;
  background: transparent;
  cursor: help;

  img {
    width: 100%;
    height: 100%;
    display: block;
  }

  &:focus-visible {
    outline: 1px solid rgba(96, 200, 255, 0.6);
    outline-offset: 2px;
  }
}

/* 主数值：设计稿 #80:4972 —— 36px Douyin Sans Bold / 行高 39.6 /
   纵向渐变 #A5CEFF→#D0E4FC；百分号另取 16px #8FB0D8。 */
.iip__total-value {
  display: flex;
  align-items: baseline;
  gap: vw(2);
}

.iip__value-num {
  font-family: 'Douyin Sans', 'Alibaba PuHuiTi', sans-serif;
  font-weight: 700;
  font-size: clamp(#{$fire-min-size}px, calc(36 * var(--min-scale)), 36px);
  line-height: vh(39.6);
  background-image: linear-gradient(180deg, #a5ceff 0%, #d0e4fc 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  font-variant-numeric: tabular-nums;
}

/* 异常态：红渐变（暗端即本页统一异常红 #FF8080） */
.iip__value-num--abnormal {
  background-image: linear-gradient(180deg, #ff8080 0%, #ffb3b3 100%);
}

/* 百分号：设计稿 ts2 —— 16px / #8FB0D8 */
.iip__unit {
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(#{$fire-min-size}px, calc(16 * var(--min-scale)), 16px);
  line-height: vh(16.8);
  color: #8fb0d8;
}

/* ===== 状态图例：设计稿 #80:4975（一行两项、列距 25、内距 4px 0） ===== */
.iip__legend {
  display: flex;
  align-items: center;
  gap: vw(25);
}

.iip__legend-item {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(6);
  padding: vh(4) 0;
}

.iip__legend-label {
  display: flex;
  align-items: center;
  gap: vw(4);
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(#{$fire-min-size}px, calc(15 * var(--min-scale)), 15px);
  line-height: vh(16.8);
  color: #88a8ca;
  white-space: nowrap;
}

/* 色块：设计稿 10×10、圆角 2 */
.iip__legend-dot {
  width: vw(10);
  height: vw(10);
  border-radius: vw(2);
  flex-shrink: 0;
}

/* 百分比：设计稿 style_814a1a79 —— Douyin Sans Bold 16px / 行高 16.8 / #93AFCC */
.iip__legend-item b {
  font-family: 'Douyin Sans', 'Alibaba PuHuiTi', sans-serif;
  font-weight: 700;
  font-size: clamp(#{$fire-min-size}px, calc(16 * var(--min-scale)), 16px);
  line-height: vh(16.8);
  color: #93afcc;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.iip__divider {
  @include fire-divider;
}

/* ===== 分区标题 + 更多入口（设计稿 #80:6056） ===== */
.iip__section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(8);
  flex-shrink: 0;
}

/* 标题：设计稿 #80:6059 —— 15px / #C8DCEF；竖条 4×12、圆角 3 */
.iip__section-title {
  display: flex;
  align-items: center;
  gap: vw(6);
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(#{$fire-min-size}px, calc(15 * var(--min-scale)), 15px);
  line-height: vh(16.8);
  color: #c8dcef;
  white-space: nowrap;

  &::before {
    content: '';
    flex-shrink: 0;
    width: vw(4);
    height: vh(12);
    border-radius: 3px;
    background: rgba(0, 152, 230, 0.65);
  }
}

/* 「更多 ›」：设计稿 #80:6060 —— PingFang SC 12px / #92DBFF */
.iip__more {
  font-family: 'PingFang SC', 'Alibaba PuHuiTi', sans-serif;
  font-size: clamp(#{$fire-min-size}px, calc(12 * var(--min-scale)), 12px);
  line-height: vh(16.8);
  color: #92dbff;
  white-space: nowrap;
  flex-shrink: 0;
}

/* ===== 系统列表：设计稿 #80:4998（2 列 4 行、行距 8），9 个系统按 8 个一页横向分页 ===== */
.iip__systems {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  /* 键盘可聚焦：左右方向键翻页 */
  outline: none;

  &:focus-visible {
    outline: 1px solid rgba(96, 200, 255, 0.6);
    outline-offset: 2px;
  }
}

/* 横向轨道：一页占满一屏宽度，translateX 整屏切换 */
.iip__track {
  display: flex;
  height: 100%;
  transition: transform 0.5s ease;
}

.iip__page {
  flex: 0 0 100%;
  min-width: 0;
  /* 固定 4 行 × 2 列的网格：某一页系统不足 8 个时（目前第 2 页只有 1 个），
     空位就是空位 —— 卡片留在第几行第几列就占第几行第几列，尺寸与满页完全一致，
     不会被拉伸、也不会被居中。 */
  display: grid;
  grid-template-rows: repeat(4, 1fr);
  gap: vh(8);
}

.iip__sys-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: vw(8);
  min-height: 0;
}

/* 单个系统卡：设计稿 #80:5000 / #80:5016（EL-80c4b725）
   底 rgba(0,31,60,.5)、描边 1px #002C51、圆角 4、内距 8、行距 8。
   描边不是装饰：卡底与卡片玻璃底只差一档，没有这条 1px 边，
   8 个卡会糊成一片，看不出是 8 个独立条目。 */
.iip__sys {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: vh(8);
  padding: vh(8) vw(8);
  border: 1px solid #002c51;
  border-radius: vw(4);
  background: rgba(0, 31, 60, 0.5);
  overflow: hidden;
}

/* 第 1 行：图标 + 系统全称 */
.iip__sys-head {
  display: flex;
  align-items: center;
  gap: vw(4);
  min-width: 0;
}

/* 图标：设计稿 14×14 原图（#A0BDD8），颜色在图里，不随状态变 */
.iip__sys-icon {
  flex-shrink: 0;
  width: min(vw(14), vh(14));
  height: min(vw(14), vh(14));
  display: block;
}

/* 系统名：设计稿 style_84ce3ed3 —— 14px / 行高 16.8 / #A0BDD8 */
.iip__sys-name {
  flex: 1;
  min-width: 0;
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(#{$fire-min-size}px, calc(14 * var(--min-scale)), 14px);
  line-height: vh(16.8);
  color: #a0bdd8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 「待接入」：设计稿第一行右侧没有台数，未建档案的系统在这里标一下 */
.iip__sys-pending {
  flex-shrink: 0;
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(#{$fire-min-size}px, calc(12 * var(--min-scale)), 12px);
  line-height: vh(16.8);
  color: var(--fire-text-dim);
  white-space: nowrap;
}

/* 第 2 行：「完好率」+ 占比条 + 右对齐百分比 */
.iip__sys-foot {
  display: flex;
  align-items: center;
  gap: vw(7);
  min-width: 0;
}

/* 「完好率」小标签：设计稿 #80:5010 —— 14px / #7AA0C0 */
.iip__sys-label {
  flex-shrink: 0;
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(#{$fire-min-size}px, calc(14 * var(--min-scale)), 14px);
  line-height: vh(16.8);
  color: #7aa0c0;
  white-space: nowrap;
}

/* 占比条：设计稿 #80:5011 —— 4px 高、圆角 2、轨道 #4B667E、填充 #5F96D4 */
.iip__sys-bar {
  flex: 1;
  min-width: 0;
  height: vh(4);
  border-radius: vh(2);
  background: var(--fire-bar-track);
  overflow: hidden;
  display: flex;

  i {
    height: 100%;
    flex-shrink: 0;
    background: var(--fire-state-normal);
  }
}

/* 系统行完好率：设计稿 #80:5015 —— Douyin Sans Bold 14px / 行高 15.4 / #C8E0F5 */
.iip__sys-rate {
  min-width: vw(44);
  flex-shrink: 0;
  text-align: right;
  font-family: 'Douyin Sans', 'Alibaba PuHuiTi', sans-serif;
  font-weight: 700;
  font-size: clamp(#{$fire-min-size}px, calc(14 * var(--min-scale)), 14px);
  line-height: vh(15.4);
  color: #c8e0f5;
  font-variant-numeric: tabular-nums;

  /* 待接入：无数据，弱化到最弱辅助色 */
  &.is-pending {
    font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
    font-weight: 400;
    color: var(--fire-text-dim);
  }
}
</style>
