<template>
  <EbikeV2Card title="消防用水监控">
    <div class="wm">
      <!-- ===== 三项指标：图标 + 名称ⓘ + 数值 + 24h 迷你趋势 ===== -->
      <div
        v-for="m in metrics"
        :key="m.key"
        class="wm__metric"
        :class="{ 'wm__metric--entry': m.key === 'tank' }"
        :role="m.key === 'tank' ? 'button' : undefined"
        :tabindex="m.key === 'tank' ? 0 : undefined"
        :title="m.key === 'tank' ? '点击进入泵房场景监控' : undefined"
        :aria-label="m.key === 'tank' ? '水箱液位，点击进入泵房场景监控' : undefined"
        @click="m.key === 'tank' && goPumpRoom()"
        @keydown.enter="m.key === 'tank' && goPumpRoom()"
      >
        <!-- 图标：设计稿 48.72×47.96 原图导出。
             原先叠在图标右下角的「下钻箭头徽标」已按用户要求去除
             （2026-11-03）：它是手写 SVG，与项目「禁止手写 SVG」的规矩冲突，
             压在图标上也压观感。整块下钻能力保留，改由 hover 底色 + 焦点框
             + 原生 tooltip 承担提示；图标直接作为 flex 子元素，横向排布
             （图标 48.72 + 文字列 126 + 趋势图 291 = 497.8）不变。 -->
        <img class="wm__icon" :src="METRIC_ICON" alt="" />
        <div class="wm__text">
          <div class="wm__name">
            <span class="wm__name-text">{{ m.name }}</span>
            <!-- ⓘ 说明角标：设计稿 94:9858 原图导出（13×13，#8CBEF5），
                 替换掉原先手写的 SVG —— 项目规矩是装饰元素一律用设计稿素材。 -->
            <img class="wm__info" :src="INFO_ICON" :title="m.hint" alt="" />
          </div>
          <div class="wm__value">
            <span class="wm__num" :class="{ 'is-abnormal': m.abnormal }">{{ m.value }}</span>
            <span class="wm__unit">{{ m.unit }}</span>
          </div>
        </div>
        <FireTrendSpark
          class="wm__chart"
          :series="m.trend"
          :threshold="m.threshold"
          :aria-label="`${m.name} 24 小时趋势`"
        />
      </div>

      <div class="wm__divider" />

      <!-- ===== 最近警情：分区标题 + 更多入口 ===== -->
      <div class="wm__section">
        <span class="wm__section-title">最近警情</span>
        <span class="wm__more">更多 ›</span>
      </div>

      <!-- ===== 警情列表：单行三列（设计稿 94:9921）=====
           每条一行：事件类型（定宽）+ 位置（占满）+ 时间（右对齐 120px），
           13px #96BEE9，行高 26px，行间 3px，每行底部 1px 虚线（#234972，2-2）。
           整行可点：点开警情弹窗看警情详情。 -->
      <div class="wm__list" :style="{ '--wm-type-w': typeColWidth }">
        <div
          v-for="r in visibleRows"
          :key="r.key"
          class="wm__item"
          role="button"
          tabindex="0"
          :aria-label="`查看警情详情：${r.badge} ${r.title}，${r.location}，${r.time}`"
          @click="emit('alarmClick', r)"
          @keyup.enter="emit('alarmClick', r)"
          @keyup.space="emit('alarmClick', r)"
        >
          <span class="wm__item-title">{{ r.title }}</span>
          <span class="wm__item-loc">{{ r.location }}</span>
          <span class="wm__item-time">{{ r.time }}</span>
        </div>
      </div>
    </div>
  </EbikeV2Card>
</template>

<script setup lang="ts">
/**
 * 消防总览 · 消防用水监控
 *
 * 版式按 Figma 94:9824 左上卡（设计稿 521.8×462）：
 *
 *   三行指标  每行：48.72×47.96 图标（设计稿原图导出）+ 名称(ⓘ 13×13 原图)
 *                + 28px 数值 + 单位，右侧一张 291×65 的 24h 迷你趋势面积图
 *                （曲线 + 面积 + 一条低限阈值虚线）
 *                图标 48.72 + 间距 16 + 文字列 126 + 间距 16 + 图 291 = 497.8
 *                正好铺满卡内容区（521.8 − 12×2）
 *   分隔线    1px
 *   分区标题  蓝色竖条 + 「最近警情」15px + 右对齐「更多 ›」12px
 *   列表      单容器（圆角 4、内距 6px 8px、行距 3px，设计稿无底色）
 *             每条一行三列：事件类型（定宽）+ 位置（占满）+ 时间（右对齐 120px），
 *             三列同 13px #96BEE9；行高 26px，每行底部 1px 虚线（#234972，2-2）
 *             列表区 125px 正好放 4 条
 *
 * 数值与趋势口径见 water-metrics.ts：全部复用平台绑定表
 * （config/firewater-scene.ts）与点位解析，与组态画面、消防水系统监测页一致。
 * 迷你趋势图自己画 SVG 而不是接 ECharts，理由见 FireTrendSpark.vue。
 *
 * 警情列表用 WATER_ALARM_ROWS（fire-mock.ts）：只挂水系统自己的告警，
 * 右侧「实时警情监控」卡的跨系统列表是另一份 ALARM_ROWS，两者不混用。
 *
 * 与设计稿的有意偏离：
 *   1. 数值红色渐变的暗端用 #FF8080 而非设计稿的 #E5523F ——
 *      #E5523F 在卡片底色上实测仅 3.73:1，达不到 4.5:1 的 AA 底线。
 *   2. 单位「%」「MPa」用 L2 #93AFCC 而非设计稿的 #8FB0D8：它与右上卡的
 *      「件」、右下卡的「个」是同一个角色（核心数值后的单位），同页同角色同色。
 *   3. 列表第一列按最长标题定宽（见 typeColWidth），设计稿是固定 68px：
 *      设计稿样例「欠压故障」只有 4 个字，现有 mock 标题最长 8 个字，
 *      照 68px 排会截断；标题短时仍是设计稿的 68px。
 *   4. 趋势图的阈值虚线取档案里的低限（液位 2 m = 20%、压力 0.1 MPa），
 *      并把阈值并入纵轴值域 —— 演示数据都在正常工作区间内，不并入值域
 *      这条线会落在图外。设计稿的虚线是静态图，没有标注含义。
 *   5. 警情档位（预警 / 故障）不再在列表里显示：设计稿三列没有档位位，
 *      档位仍留在数据里，点击整行弹出的警情详情仍会用到。
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import { useSubsystemStore } from '@/stores/subsystem'
import EbikeV2Card from '../EbikeV2Card.vue'
import FireTrendSpark from './FireTrendSpark.vue'
import { WATER_ALARM_ROWS } from './fire-mock'
import type { AlarmRow } from './fire-mock'
import { buildWaterMetrics } from './water-metrics'
import metricGauge from '@/assets/bigscreen/ebike-v2/fire/metric-gauge.png'
import metricInfo from '@/assets/bigscreen/ebike-v2/fire/metric-info.svg'

/**
 * 点击警情 → 由总览页弹出警情弹窗（设计稿 200:1296）
 *
 * 弹窗本体在总览页（EbikeMonitorV2）持有，内容按警情 key 从
 * alarm-dialog-data.ts 取（水系统警情走 WATER_ALARM_DETAILS）。
 */
const emit = defineEmits<{
  alarmClick: [row: AlarmRow]
}>()

const router = useRouter()
const route = useRoute()

/**
 * 下钻到「水泵房场景监控」二级专题页
 *
 * 只保留 bigscreenId：大屏记录上下文不能丢。
 */
function goPumpRoom() {
  router.push({
    path: '/landing/ebike-v2/pump-room',
    query: route.query.bigscreenId ? { bigscreenId: route.query.bigscreenId } : {},
  })
}

/** 指标图标：设计稿原图导出，三行共用同一枚（设计稿 94:9841 / 9866 / 9891 同素材） */
const METRIC_ICON = metricGauge

/** ⓘ 说明角标：设计稿 94:9858 原图导出（13×13） */
const INFO_ICON = metricInfo

/**
 * 设备档案与实时点位
 *
 * 数值与趋势都来自平台档案的实时点位，与「设备设施管理 › 运行监控 ›
 * 消防水系统」页同一套绑定与汇总口径。
 */
const subsystem = useSubsystemStore()
const { points } = storeToRefs(subsystem)

/** 三项指标（含数值、单位、异常态、24h 趋势） */
const metrics = computed(() => buildWaterMetrics(points.value, subsystem.getRuntime))

/** 警情列表可见条数：与设计稿一致（列表区 125px 正好放 4 条 26px 行 + 3px 行距） */
const VISIBLE_ROWS = 4

/**
 * 警情列表：水系统专用（消防管网监控档案里的部件）
 *
 * 不用通用的 ALARM_ROWS —— 那份是跨系统总览（给右侧「实时警情监控」卡用），
 * 里面有燃气预警、烟感误报这些非水系统告警，挂在水系统卡下会让值班员误读。
 */
const visibleRows = computed(() => WATER_ALARM_ROWS.slice(0, VISIBLE_ROWS))

/**
 * 第一列（事件类型）定宽：设计稿是固定 68px（样例「欠压故障」4 个字），
 * 而现有 mock 的标题最长 8 个字（「末端试水装置启动」），照 68px 排会被截断。
 * 这里按可见行里最长标题的字数定宽（中文 1 字 = 1em），并以设计稿的 68px
 * （≈5.2em @13px）为下限：标题短时仍是设计稿宽度，标题长时三列照样对齐、
 * 不截断。em 跟着字号走，视口缩放时列宽与文字同步。
 */
const typeColWidth = computed(() => {
  const longest = Math.max(...visibleRows.value.map((r) => [...r.title].length))
  return `${Math.max(longest, 5.2)}em`
})

onMounted(() => {
  subsystem.loadSubsystem('pipeline')
})

onBeforeUnmount(() => {
  // 与消防水系统监测页同一套生命周期：页面离开即停刷新
  subsystem.stopTimer()
})
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;
@use "./fire-common.scss" as *;

/* 卡片内容区：设计稿 #94:9838 —— 内距 10px 12px，块间距 8px */
.wm {
  @include fire-panel;
  gap: vh(8);
}

/* ===== 单行指标 ===== */
.wm__metric {
  display: flex;
  align-items: center;
  gap: vw(16);
  padding-top: vh(8);
  flex-shrink: 0;
}

/* 指标图标：设计稿 48.72×47.96 原图导出 */
.wm__icon {
  flex-shrink: 0;
  width: vw(48.72);
  height: vh(47.96);
  object-fit: contain;
  display: block;
}

/* 文字列：定宽 126px（设计稿 EL-526b07b3） */
.wm__text {
  flex-shrink: 0;
  width: vw(126);
  display: flex;
  flex-direction: column;
  gap: vh(8);
}

/* 指标名 + ⓘ 说明角标 */
.wm__name {
  display: flex;
  align-items: center;
  gap: vw(4);
  white-space: nowrap;
}

/* ===== 入口行（水箱液位）=====
   水箱液位行可点击下钻到「水泵房场景监控」专题页。
   箭头徽标已按用户要求去除（2026-11-03），下钻提示改由 hover 底色 +
   焦点框 + 原生 tooltip（title）承担：不动卡片横向排布，也不新增图标。 */
.wm__metric--entry {
  position: relative;
  cursor: pointer;
  border-radius: vw(4);
  transition: background 0.15s;
}

.wm__metric--entry:hover {
  background: rgba(0, 84, 160, 0.28);
}

.wm__metric--entry:focus-visible {
  outline: 1px solid rgba(96, 200, 255, 0.6);
  outline-offset: 1px;
}

.wm__name-text {
  @include fire-label(15);
  color: var(--fire-text-title);
  line-height: 1.12;
}

.wm__info {
  flex-shrink: 0;
  width: 13px;
  height: 13px;
  display: block;
}

/* 数值行：高 40px（设计稿 EL-f5d9400b），基线对齐 */
.wm__value {
  height: vh(40);
  display: flex;
  align-items: baseline;
  gap: vw(8);
}

/**
 * 核心数值：28px 纵向渐变。
 * 声明色保留在 L0 白（脚本按声明色量对比度），视觉上叠一层渐变。
 * 行高 1.4143 = 设计稿 39.6px —— 行高决定行高，与设计稿逐像素对齐。
 */
.wm__num {
  @include fire-value(28);
  line-height: 1.4143;
  background: linear-gradient(180deg, #a5ceff 0%, #d0e4fc 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  font-variant-numeric: tabular-nums;
}

/* 异常数值：换成异常红渐变（暗端即本页统一异常红 #FF8080）。
   用 background-image 而不是 background —— 后者会把 background-clip 重置回
   border-box，渐变会铺满整个数字的盒子，文字被 fill-color: transparent 吃掉。 */
.wm__num.is-abnormal {
  color: var(--fire-anomaly);
  background-image: linear-gradient(180deg, #ff8080 0%, #ffb3b3 100%);
}

.wm__unit {
  @include fire-label(16);
  color: var(--fire-text-label);
  flex-shrink: 0;
}

/* 迷你趋势图：291×65（设计稿 EL-81a1193a） */
.wm__chart {
  flex: 1;
  min-width: 0;
  height: vh(65);
}

.wm__divider {
  @include fire-divider;
}

/* ===== 分区标题 + 更多入口 ===== */
.wm__section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(8);
  flex-shrink: 0;
}

.wm__section-title {
  @include fire-section-title(15);
  /* 行高 1.12 = 设计稿 16.8px（style_baa99601） */
  line-height: 1.12;

  /* 设计稿竖条圆角 3px（3px 宽 → 圆头） */
  &::before {
    border-radius: 3px;
  }
}

/* 「更多 ›」：设计稿 #92DBFF / 12px，是可点入口，不占用文字色阶。
   行高写死 1.2：不写默认 normal 会撑到 20px，把下方列表压低。 */
.wm__more {
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(10px, calc(12 * var(--min-scale)), 12px);
  line-height: 1.2;
  color: #92dbff;
  white-space: nowrap;
  flex-shrink: 0;
}

/* ===== 警情列表：单容器（设计稿 #94:9921）=====
   内距 6px 8px、行距 3px、圆角 4px；设计稿这个容器没有底色，透出卡片玻璃底。 */
.wm__list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: vh(3);
  padding: vh(6) vw(8);
  border-radius: vw(4);
  overflow: hidden;
}

/* 每条一行：定高 26px（设计稿 EL-f6144359），行底 1px 虚线（#234972，2-2）。
   设计稿的 6px 上下内距在定高 26px 下等价于"文字垂直居中"，这里直接用
   align-items: center 表达，避免内距把内容盒压到 14px 裁字。
   flex: 0 1 —— 空间够就是 26px；本卡实际比设计稿矮 2px（列表区 123 vs 125）时
   允许每行让出不到 1px，行底虚线不会被容器裁掉；min-height 兜住文字所需高度。 */
.wm__item {
  flex: 0 1 vh(26);
  min-height: vh(22);
  display: flex;
  align-items: center;
  gap: vw(8);
  border-bottom: 1px dashed #234972;
  /* 可点：点开警情弹窗看详情 */
  cursor: pointer;
  transition: background 0.18s;
}

.wm__item:hover {
  background: rgba(0, 84, 160, 0.18);
}

.wm__item:focus-visible {
  outline: 1px solid rgba(96, 200, 255, 0.6);
  outline-offset: -1px;
}

/* 三列同字号同色（设计稿 13px #96BEE9）：事件类型 / 位置 / 时间 */
.wm__item-title,
.wm__item-loc,
.wm__item-time {
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(10px, calc(13 * var(--min-scale)), 13px);
  line-height: 1.2;
  color: var(--fire-text-list);
  white-space: nowrap;
}

/* 第一列：定宽（--wm-type-w 由脚本按最长标题算，见 typeColWidth） */
.wm__item-title {
  flex: 0 0 var(--wm-type-w, vw(68));
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 第二列：占满剩余宽度，过长才省略 */
.wm__item-loc {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 第三列：定宽 120px 右对齐（设计稿 EL-64c77385） */
.wm__item-time {
  flex: 0 0 vw(120);
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
