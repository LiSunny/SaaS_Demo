<template>
  <EbikeV2Card title="实时警情监控">
    <div class="alp">
      <!-- ===== KPI：2 行 × 2 列（设计稿 #102:10164） =====
           整块可点：点某个计数进二级列表浮层并按该档位预筛（设计稿审核 C3
           遗留的「更多 › 去向」在这里落地）。ⓘ 仍是独立按钮，只出说明气泡，
           不触发跳转（@click.stop / @keyup.stop）。 -->
      <div class="alp__kpis">
        <div v-for="(row, i) in kpiRows" :key="i" class="alp__kpi-row">
          <div
            v-for="c in row"
            :key="c.key"
            class="alp__kpi"
            role="button"
            tabindex="0"
            :aria-label="`查看${c.label}警情列表`"
            @click="emit('openKpi', c)"
            @keyup.enter="emit('openKpi', c)"
            @keyup.space="emit('openKpi', c)"
          >
            <div class="alp__kpi-line">
              <img class="alp__kpi-icon" :src="KPI_ICONS[c.icon]" alt="" />
              <div class="alp__kpi-text">
                <div class="alp__kpi-name">
                  {{ c.label }}
                  <button
                    type="button"
                    class="alp__kpi-info"
                    :aria-label="`${c.label}说明：${c.tipDesc}`"
                    @click.stop
                    @keyup.stop
                    @mouseenter="showTip(c, $event)"
                    @mouseleave="hideTip"
                    @focus="showTip(c, $event)"
                    @blur="hideTip"
                  >
                    <img :src="iconInfo" alt="" />
                  </button>
                </div>
                <div class="alp__kpi-num-row">
                  <span class="alp__kpi-num" :class="{ 'is-abnormal': c.tone === 'abnormal' }">
                    {{ c.count }}
                  </span>
                  <span class="alp__kpi-unit">件</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="alp__divider" />

      <!-- ===== 分区标题 + 更多入口（设计稿 #80:4894） ===== -->
      <div class="alp__section">
        <span class="alp__section-title">实时警情</span>
        <button type="button" class="alp__more" @click="emit('openMore')">更多 ›</button>
      </div>

      <!-- ===== 警情列表（设计稿 #80:4899）：图标 + 事件名/地点 + 右侧时间 =====
           整条可点：点开警情弹窗看警情详情（设计稿 200:1296）。
           行本身可聚焦，键盘 / 读屏也有入口。 -->
      <div class="alp__list">
        <div
          v-for="r in visibleRows"
          :key="r.key"
          class="alp__row"
          role="button"
          tabindex="0"
          :aria-label="`查看警情详情：${r.badge} ${r.title}`"
          @click="emit('alarmClick', r)"
          @keyup.enter="emit('alarmClick', r)"
          @keyup.space="emit('alarmClick', r)"
        >
          <img class="alp__row-icon" :src="ROW_ICONS[r.icon]" alt="" />
          <div class="alp__row-main">
            <span class="alp__row-title">{{ r.title }}</span>
            <span class="alp__row-loc">{{ r.location }}</span>
          </div>
          <span class="alp__row-time">{{ r.time }}</span>
        </div>
      </div>
    </div>

    <!-- ===== ⓘ 说明气泡（设计稿 226:1273，180×69）=====
         气泡组件是两张卡共用的（设备状态监控卡用的是 268×84 那版），
         Teleport 到 body 的理由见 FireInfoTip.vue。 -->
    <FireInfoTip
      :anchor="tipAnchor"
      :title="tipTitle"
      :desc="tipDesc"
      :width="180"
      :height="69"
      :bg="tipBg"
      @dismiss="tipAnchor = null"
    />
  </EbikeV2Card>
</template>

<script setup lang="ts">
/**
 * 消防总览 · 实时警情监控
 *
 * 版式 100% 按 Figma 设计稿 Section 80:4812（522 宽，右列两张卡等分各 482 高）：
 *
 *   标题栏    高 40，BigscreenSectionTitle 已按设计稿实现（#A2CAFF / 字重 900）
 *   内容区    #80:4826：内距 10px 12px，块间距 12px
 *   KPI 区    #102:10164：两行，行间距 8；每行两张等宽卡，卡间距 10
 *             单卡 EL-a340e622：内距 4px 12px、圆角 10、块间距 8
 *             卡内一行 EL-12e2d7a9：46×46 图标 + 文本列（间距 12）
 *             文本列：名称行（15px/16.8 + 13×13 ⓘ，间距 4）
 *                    数值行（28px 数值 + 「件」，基线对齐，间距 8）
 *   分隔线    1px rgba(120,190,255,0.16)
 *   分区标题  3×11 竖条 + 「实时警情」15px + 右对齐「更多 ›」13px
 *   列表      #80:4899：内距 6px、圆角 6px、无底色
 *             条目 EL-d2ca2351：24×24 图标 + 事件名/地点两行 + 右侧时间，间距 16
 *             条目间 1px 虚线 rgba(101,154,199,0.24)，2-2；最后一条不画
 *
 * 说明气泡按设计稿 226:1273（180×69，底 #0F325E，尖角在左侧）：
 *   ⓘ hover / focus 时显示在 ⓘ 右侧；右侧放不下时整体翻到 ⓘ 左侧，
 *   背景水平镜像（尖角换到右侧），文案不变。
 *
 * 与设计稿的差异只有一处，且是数据层面：设计稿的 4 条示例警情
 * （欠压故障 / 真实火警 / 漏电流预警 / 屏蔽，地点「港南二中…」）与计数
 * 12 / 0 / 0 / 12 是占位文案，本卡沿用 fire-mock.ts 的项目演示数据
 * （与警情弹窗 alarm-dialog-data.ts 的 a1~a5 一一联动，单位仍是林业大学雄安校区）。
 * 因此列表当前只会出现「预警 / 故障」两种图标；火警与屏蔽图标已随类型接好，
 * 数据里出现这两档时自动显示。
 */
import { computed, ref } from 'vue'
import EbikeV2Card from '../EbikeV2Card.vue'
import FireInfoTip from './FireInfoTip.vue'
import { ALARM_COUNTS, ALARM_ROWS } from './fire-mock'
import type { AlarmIcon, AlarmKpi, AlarmRow } from './fire-mock'
import kpiFire from '@/assets/bigscreen/ebike-v2/fire/alarm/kpi-fire.svg'
import kpiWarn from '@/assets/bigscreen/ebike-v2/fire/alarm/kpi-warn.svg'
import kpiFault from '@/assets/bigscreen/ebike-v2/fire/alarm/kpi-fault.svg'
import kpiShield from '@/assets/bigscreen/ebike-v2/fire/alarm/kpi-shield.svg'
import rowFire from '@/assets/bigscreen/ebike-v2/fire/alarm/row-fire.svg'
import rowWarn from '@/assets/bigscreen/ebike-v2/fire/alarm/row-warn.svg'
import rowFault from '@/assets/bigscreen/ebike-v2/fire/alarm/row-fault.svg'
import rowShield from '@/assets/bigscreen/ebike-v2/fire/alarm/row-shield.svg'
import iconInfo from '@/assets/bigscreen/ebike-v2/fire/alarm/icon-info.svg'
import tipBg from '@/assets/bigscreen/ebike-v2/fire/alarm/tip-bg.svg'

/**
 * 卡片上的三个出口
 *
 *   点警情行        → 警情弹窗（设计稿 200:1296），由总览页弹出
 *   点「更多 ›」    → 警情全量列表浮层（不带预筛）
 *   点某个 KPI 计数 → 同一个浮层，按该档位预筛
 *
 * 列表浮层与警情弹窗的渲染都在总览页（EbikeMonitorV2）：浮层内容配置在
 * `alarm/alarm-dialog.ts`，弹窗内容按警情 key 从 `alarm-dialog-data.ts` 取。
 */
const emit = defineEmits<{
  alarmClick: [row: AlarmRow]
  /** 打开警情全量列表浮层（不带预筛） */
  openMore: []
  /** 打开警情全量列表浮层，并按该 KPI 的档位预筛 */
  openKpi: [kpi: AlarmKpi]
}>()

/**
 * KPI 图标：直接用设计稿原图导出（46×46，含外框与内框两层描边），不自绘。
 */
const KPI_ICONS: Record<AlarmIcon, string> = {
  fire: kpiFire,
  warn: kpiWarn,
  fault: kpiFault,
  shield: kpiShield,
}

/** 列表图标：设计稿原图导出（24×24，颜色即档位色） */
const ROW_ICONS: Record<AlarmIcon, string> = {
  fire: rowFire,
  warn: rowWarn,
  fault: rowFault,
  shield: rowShield,
}

/** KPI 每行两张：火警 / 预警（上）、故障 / 屏蔽（下） */
const kpiRows = computed(() => {
  const rows: AlarmKpi[][] = []
  for (let i = 0; i < ALARM_COUNTS.length; i += 2) rows.push(ALARM_COUNTS.slice(i, i + 2))
  return rows
})

/** 卡片可见条数：与设计稿一致（4 条） */
const VISIBLE_ROWS = 4
const visibleRows = computed(() => ALARM_ROWS.slice(0, VISIBLE_ROWS))

/* ============================================================
 * ⓘ 说明气泡
 * 定位与渲染都在共用的 FireInfoTip 里，这里只记「哪个 ⓘ 正在显示」
 * ============================================================ */

const tipAnchor = ref<HTMLElement | null>(null)
const tipKpi = ref<AlarmKpi | null>(null)
const tipTitle = computed(() => tipKpi.value?.tipTitle ?? '')
const tipDesc = computed(() => tipKpi.value?.tipDesc ?? '')

function showTip(c: AlarmKpi, ev: Event) {
  tipKpi.value = c
  tipAnchor.value = (ev.currentTarget as HTMLElement | null) ?? null
}

function hideTip() {
  tipAnchor.value = null
}
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;

/* 卡片内容区：设计稿 #80:4826 —— 内距 10px 12px，块间距 12px */
.alp {
  display: flex;
  flex-direction: column;
  gap: vh(12);
  height: 100%;
  min-height: 0;
  padding: vh(10) vw(12);
  overflow: hidden;
}

/* ===== KPI：2 行 × 2 列（行间距 8、卡间距 10） ===== */
.alp__kpis {
  display: flex;
  flex-direction: column;
  gap: vh(8);
  flex-shrink: 0;
}

.alp__kpi-row {
  display: flex;
  align-items: center;
  gap: vw(10);
}

/* 单个 KPI：内距 4px 12px、圆角 10（设计稿无底色，只作排版）
   整块是二级列表的入口：可点、可聚焦，hover / focus 才给底色与描边，
   平时与设计稿一致（无底色）。 */
.alp__kpi {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: vh(8);
  padding: vh(4) vw(12);
  border-radius: vw(10);
  cursor: pointer;
  transition: background 0.18s;
}

.alp__kpi:hover {
  background: rgba(0, 84, 160, 0.18);
}

.alp__kpi:focus-visible {
  outline: 1px solid rgba(96, 200, 255, 0.6);
  outline-offset: -1px;
}

.alp__kpi-line {
  display: flex;
  align-items: center;
  gap: vw(12);
  min-width: 0;
}

/* 图标：设计稿 46×46 原图导出，框与字形都在图里，不再另画外框 */
.alp__kpi-icon {
  flex-shrink: 0;
  width: min(vw(46), vh(46));
  height: min(vw(46), vh(46));
  display: block;
}

.alp__kpi-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: vh(8);
}

/* 指标名 + ⓘ 说明入口（设计稿 15px / 行高 16.8px / #CFE4FF） */
.alp__kpi-name {
  display: flex;
  align-items: center;
  gap: vw(4);
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(10px, calc(15 * var(--min-scale)), 15px);
  line-height: vh(16.8);
  color: #cfe4ff;
  white-space: nowrap;
}

/* ⓘ：设计稿 13×13 原图导出。按钮只做可聚焦载体，外观完全交给图 */
.alp__kpi-info {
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

/* 数值 + 单位（基线对齐，间距 8） */
.alp__kpi-num-row {
  display: flex;
  align-items: baseline;
  gap: vw(8);
}

/**
 * 核心数值：28px Douyin Sans Bold，行高 39.6px（设计稿 style_c168aa08）。
 * 纵向渐变：非异常 #A5CEFF→#D0E4FC，异常 #E5523F→#FF8080（设计稿原值）。
 */
.alp__kpi-num {
  font-family: 'Douyin Sans', 'Alibaba PuHuiTi', sans-serif;
  font-weight: 700;
  font-size: clamp(10px, calc(28 * var(--min-scale)), 28px);
  line-height: vh(39.6);
  background-image: linear-gradient(180deg, #a5ceff 0%, #d0e4fc 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  font-variant-numeric: tabular-nums;
}

.alp__kpi-num.is-abnormal {
  background-image: linear-gradient(180deg, #e5523f 0%, #ff8080 100%);
}

/* 单位「件」：设计稿 EL-d2f7d528 —— 20×21 的固定框、文字居中、
   14px / 行高 28.8px / 字距 0.005em / #CBE4FF。
   固定 20 宽是设计稿的取法：数值右缘到「件」字面的实际间距是 8 + (20−14)/2 = 11px，
   不给宽度的话只有 8px。 */
.alp__kpi-unit {
  flex-shrink: 0;
  width: vw(20);
  text-align: center;
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(10px, calc(14 * var(--min-scale)), 14px);
  line-height: vh(28.8);
  letter-spacing: 0.005em;
  color: #cbe4ff;
}

.alp__divider {
  height: 1px;
  flex-shrink: 0;
  background: rgba(120, 190, 255, 0.16);
}

/* ===== 分区标题 + 更多入口 ===== */
.alp__section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(8);
  flex-shrink: 0;
}

.alp__section-title {
  display: flex;
  align-items: center;
  gap: vw(6);
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(10px, calc(15 * var(--min-scale)), 15px);
  line-height: vh(16.8);
  color: #cfe4ff;
  white-space: nowrap;

  /* 竖条：设计稿 3×11、圆角 3px */
  &::before {
    content: '';
    flex-shrink: 0;
    width: vw(3);
    height: vh(11);
    border-radius: 3px;
    background: rgba(0, 152, 230, 0.65);
  }
}

/* 「更多 ›」：设计稿 #222:827 —— PingFang SC 13px / #92DBFF
   现在是入口按钮：外观与原来的纯文字一致（去掉按钮默认的边框 / 底色 / 内距），
   只多出可点与可聚焦。 */
.alp__more {
  flex-shrink: 0;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: 'PingFang SC', 'Alibaba PuHuiTi', sans-serif;
  font-size: clamp(10px, calc(13 * var(--min-scale)), 13px);
  line-height: vh(16.8);
  color: #92dbff;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    color: #c8ecff;
  }

  &:focus-visible {
    outline: 1px solid rgba(96, 200, 255, 0.6);
    outline-offset: 2px;
  }
}

/* ===== 警情列表（设计稿 #80:4899）：内距 6px、圆角 6px、无底色 ===== */
.alp__list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: vh(6);
  border-radius: vw(6);
  overflow: hidden;
}

/**
 * 条目：设计稿 EL-d2ca2351 —— 图标 + 两行文本 + 时间，间距 16。
 * flex:1 让 4 条均分列表净高；行间只有 1px 虚线（2-2），无额外间距。
 */
.alp__row {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  align-items: center;
  gap: vw(16);
  border-bottom: 1px dashed rgba(101, 154, 199, 0.24);
  /* 可点：点开警情弹窗看详情 */
  cursor: pointer;
  transition: background 0.18s;
}

/* 最后一条不画虚线（设计稿渲染结果如此） */
.alp__row:last-child {
  border-bottom: 0;
}

.alp__row:hover {
  background: rgba(0, 84, 160, 0.18);
}

.alp__row:focus-visible {
  outline: 1px solid rgba(96, 200, 255, 0.6);
  outline-offset: -1px;
}

.alp__row-icon {
  flex-shrink: 0;
  width: min(vw(24), vh(24));
  height: min(vw(24), vh(24));
  display: block;
}

/* 事件与地点（设计稿 EL-282affcf）：纵向居中、行间距 2 */
.alp__row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: vh(2);
}

/* 事件名：设计稿 13px / #96BEE9 */
.alp__row-title {
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(10px, calc(13 * var(--min-scale)), 13px);
  line-height: vh(20);
  color: #96bee9;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 地点：设计稿 13px / #789ABF / 行高 18 */
.alp__row-loc {
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(10px, calc(13 * var(--min-scale)), 13px);
  line-height: vh(18);
  color: #789abf;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 时间：设计稿 13px / #96BEE9 */
.alp__row-time {
  flex-shrink: 0;
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: clamp(10px, calc(13 * var(--min-scale)), 13px);
  line-height: vh(20);
  color: #96bee9;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* ⓘ 说明气泡的样式在共用的 FireInfoTip.vue 里，本卡不再另写一份 */
</style>
