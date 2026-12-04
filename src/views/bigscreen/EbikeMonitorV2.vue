<template>
  <div
    class="ebike-v2"
    :class="{ 'ebike-v2--clean': cleanMode }"
    :style="{ '--bigscreen-page-bg': BIGSCREEN_PAGE_BG }"
  >
    <!-- ===== 最低层级：校园三维模型（全屏铺底，仅总览页需要） ===== -->
    <EbikeV2CampusModel v-if="!activePage" ref="campusRef" />

    <!-- ===== 大标题（浮于模型之上） ===== -->
    <EbikeV2Header v-show="!cleanMode" :active-index="activeNavIndex" @select="handleNavSelect" />

    <!-- ===== 导航页：实时警情 / 系统监测 / 消防档案 / 运行报告 ===== -->
    <component :is="activePage" v-if="activePage" />

    <!-- ===== 左右两列模块（浮于模型之上，中间留空展示模型） ===== -->
    <main v-else v-show="!cleanMode" class="ebike-v2__content">
      <div class="ebike-v2__cols">
        <!-- 左列：消防用水监控（上）/ 设备状态监控（下），顺序按设计稿 70:313 -->
        <div class="col col--left">
          <FireOverviewWaterMonitorPanel
            class="col__item col__item--top"
            @alarm-click="openAlarm"
          />
          <FireOverviewIntegrityPanel class="col__item col__item--bottom" />
        </div>

        <!-- 右列：实时警情监控（上）/ 隐患排查治理（下） -->
        <div class="col col--right">
          <FireOverviewAlarmPanel
            class="col__item col__item--top"
            @alarm-click="openAlarm"
            @open-more="openAlarmTable()"
            @open-kpi="onAlarmKpi"
          />
          <FireOverviewPassivePanel
            class="col__item col__item--bottom"
            @open-tasks="openTaskDialog"
            @open-hazards="openHazardDialog"
            @hazard-click="openHazardDetail"
          />
        </div>

        <!-- 模型区悬浮控件：设计稿把两枚控件分置模型区两端 ——
             左缘：场景光线切换（胶囊）+ 全屏查看入口（图标+文字）；
             右缘：建筑导航。
             两组顶边与左右模块列顶边齐平。 -->
        <div class="ebike-v2__scene-tools">
          <EbikeV2TimeSwitch />
          <EbikeV2CleanToggle :active="cleanMode" @toggle="toggleClean" />
        </div>
        <div class="ebike-v2__scene-tools-right">
          <EbikeV2PoiToggle />
        </div>
      </div>
    </main>

    <!-- ===== 全屏查看：右下角退出入口（Esc 同效） ===== -->
    <EbikeV2CleanToggle v-if="cleanMode" floating active @toggle="toggleClean" />

    <!-- ===== 小尼平安：页内浮层（不跳转路由，深色工作台直接嵌在本页） ===== -->
    <EbikeV2AgentPanel v-if="agentOpen" @close="closeAgent" />

    <!-- ===== 警情弹窗由公共宿主渲染（StandaloneLayout 里的 BigscreenAlarmHost） ===== -->

    <!-- ===== 隐患排查治理：列表浮层（未闭环隐患 / 排查任务共用一个组件） ===== -->
    <EbikeV2HazardTableDialog
      v-model="tableOpen"
      v-bind="tableConfig"
      @row-click="onTableRowClick"
    />

    <!-- ===== 隐患详情抽屉（只读，含整改前后照片与整改时间线） ===== -->
    <EbikeV2HazardDetailDialog
      v-model="hazardDetailOpen"
      :hazard="currentHazard"
      @back="backToHazardList"
      @select="onHazardDetailSelect"
    />

    <!-- ===== 核实处置反馈 ===== -->
    <Transition name="toast">
      <div v-if="toast" class="ebike-v2__toast">{{ toast }}</div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import './components/ebike-v2/ebike-v2-fonts.css'
import EbikeV2Header from './components/ebike-v2/EbikeV2Header.vue'
import EbikeV2CampusModel from './components/ebike-v2/EbikeV2CampusModel.vue'
import FireOverviewAlarmPanel from './components/ebike-v2/fire/FireOverviewAlarmPanel.vue'
import FireOverviewIntegrityPanel from './components/ebike-v2/fire/FireOverviewIntegrityPanel.vue'
import FireOverviewWaterMonitorPanel from './components/ebike-v2/fire/FireOverviewWaterMonitorPanel.vue'
import FireOverviewPassivePanel from './components/ebike-v2/fire/FireOverviewPassivePanel.vue'
import EbikeV2TimeSwitch from './components/ebike-v2/EbikeV2TimeSwitch.vue'
import EbikeV2PoiToggle from './components/ebike-v2/EbikeV2PoiToggle.vue'
import EbikeV2CleanToggle from './components/ebike-v2/EbikeV2CleanToggle.vue'
import EbikeV2AgentPanel from './components/ebike-v2/EbikeV2AgentPanel.vue'
import EbikeV2HazardTableDialog from './components/ebike-v2/hazard/EbikeV2HazardTableDialog.vue'
import EbikeV2HazardDetailDialog from './components/ebike-v2/hazard/EbikeV2HazardDetailDialog.vue'
import {
  HAZARD_BADGE_COLORS,
  HAZARD_DATE_FIELD,
  HAZARD_LIST_COLUMNS,
  HAZARD_LIST_FILTERS,
  HAZARD_LIST_ROWS,
  HAZARD_SEARCH_FIELDS,
  TASK_BADGE_COLORS,
  TASK_DATE_FIELD,
  TASK_LIST_COLUMNS,
  TASK_LIST_FILTERS,
  TASK_LIST_ROWS,
  TASK_SEARCH_FIELDS,
  hazardListCards,
  taskListCards,
} from './components/ebike-v2/hazard/hazard-dialog'
import type {
  HazardDialogCard,
  HazardDialogColumn,
  HazardDialogFilter,
} from './components/ebike-v2/hazard/hazard-dialog'
import {
  ALARM_BADGE_COLORS,
  ALARM_DATE_FIELD,
  ALARM_DIALOG_TITLE,
  ALARM_DIALOG_TITLE_ICON,
  ALARM_LIST_COLUMNS,
  ALARM_LIST_FILTERS,
  ALARM_LIST_ROWS,
  ALARM_SEARCH_FIELDS,
  alarmFilterOfKpi,
  alarmListCards,
  alarmRowOf,
} from './components/ebike-v2/alarm/alarm-dialog'
import { hazardOf, type HazardRow } from './components/ebike-v2/hazard/hazard-data'
import EbikeV2RealTimeAlarm from './components/ebike-v2/pages/EbikeV2RealTimeAlarm.vue'
import EbikeV2SystemMonitor from './components/ebike-v2/pages/EbikeV2SystemMonitor.vue'
import EbikeV2FireArchive from './components/ebike-v2/pages/EbikeV2FireArchive.vue'
import EbikeV2OperationReport from './components/ebike-v2/pages/EbikeV2OperationReport.vue'
import { BIGSCREEN_PAGE_BG } from './components/ebike-v2/campusTheme'
import { detailOf } from './components/ebike-v2/fire/alarm-dialog-data'
import type { AlarmConfirmPayload } from './components/common/alarm-dialog-data'
import {
  closeAlarmPopup,
  setAlarmConfirmHandler,
  showAlarmPopup,
} from './components/common/alarm-popup'
import type { AlarmKpi, AlarmRow } from './components/ebike-v2/fire/fire-mock'
import { provideCampusModel, type CampusModelApi } from './components/ebike-v2/useCampusModel'

/** 模型实例：模型区悬浮控件（建筑导航 / 昼夜切换）通过 provide/inject 取用 */
const campusRef = ref<CampusModelApi | null>(null)
provideCampusModel(campusRef)

/** ===== 顶栏导航 ===== */
const activeNavIndex = ref(0)
const agentOpen = ref(false)

/**
 * 导航下标 → 页面组件
 *
 * 下标 0（校园总览）与 5（小尼平安）不在此表：总览是本页默认内容，
 * 助手是页内浮层，都不占独立页面。
 */
const NAV_PAGES: Record<number, Component> = {
  1: EbikeV2RealTimeAlarm,
  2: EbikeV2SystemMonitor,
  3: EbikeV2FireArchive,
  4: EbikeV2OperationReport,
}

/** 当前导航页组件；为空表示停在总览页 */
const activePage = computed(() => NAV_PAGES[activeNavIndex.value] ?? null)

/** 打开助手前的导航项：关闭助手后回退到该项，保持大屏上下文 */
let navIndexBeforeAgent = 0

function handleNavSelect(item: { key?: string }, index: number) {
  if (item.key === 'agent') {
    // 再次点击同一项 = 收起助手浮层
    if (agentOpen.value) {
      closeAgent()
      return
    }
    navIndexBeforeAgent = activeNavIndex.value
    agentOpen.value = true
    activeNavIndex.value = index
    return
  }
  // 切换到其他导航项：关闭助手浮层
  agentOpen.value = false
  activeNavIndex.value = index
}

function closeAgent() {
  agentOpen.value = false
  activeNavIndex.value = navIndexBeforeAgent
}

/**
 * ===== 警情弹窗（设计稿 200:1296） =====
 *
 * 弹窗本体由公共宿主 BigscreenAlarmHost 渲染（挂在 StandaloneLayout，
 * 全项目大屏共用一个实例）：手动点行与 SSE 推送写同一份弹窗状态，
 * 不会出现两层遮罩叠加。跨系统警情与水系统警情各走各的详情表，
 * 两张卡的内容不会串。
 */
function openAlarm(row: AlarmRow) {
  showAlarmPopup(detailOf(row))
}

/**
 * ===== 告警实时推送（SSE） =====
 *
 * 服务端有新告警落库时主动推来一条通知，本页据此拉详情并自动弹窗。
 * 订阅与「当前选中企业」匹配由公共宿主（StandaloneLayout 里的
 * BigscreenAlarmHost）负责，本页只管弹窗内容与处置反馈。
 */

/** 核实处置反馈 */
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

/** 顶部反馈条（警情核实与占位入口共用一套） */
function showToast(text: string) {
  toast.value = text
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 2600)
}

function onAlarmConfirm(payload: AlarmConfirmPayload) {
  showToast(`${payload.content}已核实处置：${payload.handle}`)
}

/**
 * ===== 列表浮层：隐患排查治理 + 实时警情监控 =====
 *
 * 隐患排查治理的三个入口都在右下角那张卡上（FireOverviewPassivePanel）：
 *   点「本月排查任务」汇总块 → 排查任务浮层
 *   点「未闭环隐患」汇总块 / 点「更多 ›」→ 未闭环隐患浮层
 *   点列表行 → 隐患详情浮层
 *
 * 实时警情监控的入口在右上那张卡上（FireOverviewAlarmPanel）：
 *   点「更多 ›」→ 警情全量列表浮层
 *   点 4 个 KPI 计数 → 同一个浮层，按该档位预筛
 *   点列表行 → 警情弹窗（浮层保持打开）
 *
 * 浮层本体挂在总览页，与警情弹窗同一层级：
 * 不跳路由、不开新标签 —— 值守场景不能把人带离大屏。
 */
const tableOpen = ref(false)
const tableKind = ref<'hazard' | 'task' | 'alarm'>('hazard')
/** 实时警情浮层的预筛（来自 4 个 KPI 卡）；只在 alarm 这一档生效 */
const alarmPreset = ref<Record<string, string>>({})

/** 列表浮层组件的入参（不含 v-model） */
interface TableDialogConfig {
  title: string
  variant: 'hazard' | 'task'
  cards: HazardDialogCard[]
  columns: HazardDialogColumn[]
  filters: HazardDialogFilter[]
  rows: Record<string, string>[]
  badgeColors: Record<string, string>
  dateField: string
  searchFields: string[]
  searchPlaceholder: string
  titleIcon?: string
  initialFilters?: Record<string, string>
}

/**
 * 列表浮层配置：未闭环隐患、排查任务、实时警情三张表共用同一个渲染组件，
 * 差异全部落在各自的配置里（统计卡 / 列 / 筛选 / 角标配色 / 日期字段 /
 * 搜索字段 / 版式变体）。
 *
 * 排查任务按设计稿 #245:4784「Dialog - 隐患排查任务」：标题、搜索占位、
 * 工具条控件顺序（下拉在前）与任务版式变体都取自设计稿；数值仍是 mock 统计值。
 * 实时警情没有设计稿，版式照隐患浮层范式（`alarm/alarm-dialog.ts`）。
 */
const tableConfig = computed<TableDialogConfig>(() => {
  if (tableKind.value === 'task') {
    return {
      title: '隐患排查任务',
      variant: 'task',
      cards: taskListCards(),
      columns: TASK_LIST_COLUMNS,
      filters: TASK_LIST_FILTERS,
      rows: TASK_LIST_ROWS,
      badgeColors: TASK_BADGE_COLORS,
      dateField: TASK_DATE_FIELD,
      searchFields: TASK_SEARCH_FIELDS,
      searchPlaceholder: '任务名称/计划名称',
    }
  }
  if (tableKind.value === 'alarm') {
    return {
      title: ALARM_DIALOG_TITLE,
      variant: 'hazard',
      cards: alarmListCards(),
      columns: ALARM_LIST_COLUMNS,
      filters: ALARM_LIST_FILTERS,
      rows: ALARM_LIST_ROWS,
      badgeColors: ALARM_BADGE_COLORS,
      dateField: ALARM_DATE_FIELD,
      searchFields: ALARM_SEARCH_FIELDS,
      searchPlaceholder: '内容/设备/位置',
      titleIcon: ALARM_DIALOG_TITLE_ICON,
      initialFilters: alarmPreset.value,
    }
  }
  return {
    title: '未闭环隐患',
    variant: 'hazard',
    cards: hazardListCards(),
    columns: HAZARD_LIST_COLUMNS,
    filters: HAZARD_LIST_FILTERS,
    rows: HAZARD_LIST_ROWS,
    badgeColors: HAZARD_BADGE_COLORS,
    dateField: HAZARD_DATE_FIELD,
    searchFields: HAZARD_SEARCH_FIELDS,
    searchPlaceholder: '描述/位置',
  }
})

/** 隐患详情抽屉 */
const hazardDetailOpen = ref(false)
const hazardDetailKey = ref('')

/**
 * 抽屉顶栏「返回隐患列表」：关掉抽屉、回到未闭环隐患列表浮层。
 *
 * 设计稿的抽屉顶栏是「← 返回隐患列表」而不是「关闭」—— 详情是从列表行点进来的，
 * 返回就该回到列表，而不是直接把人丢回总览。
 */
function backToHazardList() {
  hazardDetailOpen.value = false
  tableKind.value = 'hazard'
  tableOpen.value = true
}

/** 抽屉顶栏「上一条 / 下一条」：换成相邻隐患，抽屉保持打开 */
function onHazardDetailSelect(key: string) {
  hazardDetailKey.value = key
}

/** 当前详情对象（按 key 取，取不到就不显示） */
const currentHazard = computed(() => hazardOf(hazardDetailKey.value) ?? null)

/** 打开未闭环隐患浮层 */
function openHazardDialog() {
  tableKind.value = 'hazard'
  hazardDetailOpen.value = false
  tableOpen.value = true
}

/** 打开排查任务浮层 */
function openTaskDialog() {
  tableKind.value = 'task'
  hazardDetailOpen.value = false
  tableOpen.value = true
}

/**
 * 打开实时警情列表浮层（右上「实时警情监控」卡的二级页）
 *
 * `preset` 来自 4 个 KPI 卡：点哪个计数就按哪个档位预筛；「更多 ›」不传，
 * 看全量。预筛值在打开之前落定 —— 浮层在打开那一刻读一次 `initialFilters`。
 */
function openAlarmTable(preset?: Record<string, string>) {
  tableKind.value = 'alarm'
  alarmPreset.value = preset ?? {}
  hazardDetailOpen.value = false
  tableOpen.value = true
}

/** 点 KPI 计数 → 按该档位预筛打开列表 */
function onAlarmKpi(kpi: AlarmKpi) {
  openAlarmTable(alarmFilterOfKpi(kpi.key))
}

/**
 * 点卡片上的隐患行 → 详情浮层。
 *
 * 同时关掉列表浮层：两个浮层不叠着开，Esc 才只关最上面那层。
 */
function openHazardDetail(row: HazardRow) {
  hazardDetailKey.value = row.key
  tableOpen.value = false
  hazardDetailOpen.value = true
}

/**
 * 列表浮层里的行点击。
 *
 * 警情行 → 警情弹窗，列表浮层**保持打开**：弹窗由全局宿主渲染，与浮层同为
 *   z-index 10040、DOM 靠后所以盖在浮层上面；关掉弹窗就回到列表，不用重新
 *   从卡片进来。Esc 由浮层让给弹窗（见组件 onKeydown），一次只关最上面那层。
 * 隐患行 → 详情浮层（两个浮层不叠着开）；任务行 → 任务详情页本轮不做，
 * 给明示反馈，不静默无响应（用户会以为是自己点歪了）。
 */
function onTableRowClick(row: Record<string, string>) {
  if (tableKind.value === 'alarm') {
    const alarm = alarmRowOf(row.alarmKey)
    if (alarm) openAlarm(alarm)
    else showToast('未找到该条警情的详情')
    return
  }
  if (tableKind.value === 'hazard') {
    const h = hazardOf(row.hazardKey)
    if (h) {
      hazardDetailKey.value = h.key
      tableOpen.value = false
      hazardDetailOpen.value = true
      return
    }
  }
  showToast('演示数据，任务详情页暂未实装')
}

/** ===== 全屏查看（内部 cleanMode）：只留三维模型 ===== */

/** 全屏态：隐藏顶栏、左右模块列与悬浮控件组，只保留三维模型 */
const cleanMode = ref(false)

function toggleClean() {
  cleanMode.value = !cleanMode.value
  if (!cleanMode.value) return
  // 进入全屏：收起助手浮层与建筑导航面板，画面上不留任何浮层
  agentOpen.value = false
  closeAlarmPopup()
  tableOpen.value = false
  hazardDetailOpen.value = false
  campusRef.value?.togglePoiPanel(false)
}

/** Esc 退出清屏 */
function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !cleanMode.value) return
  cleanMode.value = false
}

/**
 * 全局悬浮小尼机器人挂在 StandaloneLayout 里（Teleport 到 body），
 * 组件样式够不到它；用 body 类跨层隐藏。
 */
watch(cleanMode, (v) => {
  document.body.classList.toggle('ebike-clean-mode', v)
})

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  // 警情弹窗的处置反馈走本页的顶部反馈条（宿主在没有页面回调时才兜底）
  setAlarmConfirmHandler(onAlarmConfirm)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.classList.remove('ebike-clean-mode')
  setAlarmConfirmHandler(null)
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;
@use "./components/ebike-v2/fire/fire-common.scss" as fire;

.ebike-v2 {
  position: relative;
  width: 100vw; height: 100vh;
  overflow: hidden;
  /* 大屏整体底色：所有 tab 共用（campusTheme.ts 的 BIGSCREEN_PAGE_BG 单一来源）。
     变量由模板上的内联 style 注入，这里只消费不改值。 */
  background: var(--bigscreen-page-bg, #000d34);
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  /* 消防面板的主题变量：文字色阶 + 异常红，各面板与内联 style 共用同一份 */
  @include fire.fire-theme;
}

/* 两列模块；容器整体不吃指针事件，中间留空处可交互三维模型 */
.ebike-v2__content {
  position: absolute;
  top: vh(86); left: 0; right: 0; bottom: vh(16);
  z-index: 10;
  display: flex;
  flex-direction: column;
  padding: 0 vw(16);
  pointer-events: none;
}

/* 两列 */
.ebike-v2__cols {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  justify-content: space-between;
}

/* 模型区悬浮控件组（场景光线切换 + 清屏入口）。
   两枚控件贴在模型区左缘（绝对 x=561 = 左列右缘 538 + 23），纵向堆叠、间距 8；
   建筑导航另置模型区右缘（右缘 1362 = 右列左缘 1382 − 20）。
   本组 left 的定位基准是列容器（`.ebike-v2__cols`，自身左缘 x=16），
   故 561 − 16 = 545；右组用 right 锚右缘，不受该基准影响。
   两组都挂在两列容器上：top:0 即两列顶边，与右列首卡「消防设备完好率」顶边对齐，
   状态条高度变化时无需改数值。 */
.ebike-v2__scene-tools {
  position: absolute;
  top: 0;
  left: vw(545);
  z-index: 11;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  /* 两枚控件尺寸已固定 px（见 EbikeV2TimeSwitch / EbikeV2CleanToggle），
     间距同样固定 8px；用 vh(8) 会随视口高度缩放（1443→7、2560→10），
     与固定尺寸的控件对不上。 */
  gap: 8px;
  pointer-events: auto;
}

/* 模型区右缘：建筑导航。
   锚按钮右缘而非左缘 —— 按钮宽是内容驱动的（字号有 14px 下限，视口变窄时
   按钮不会等比缩），锚右缘才能让按钮与下方弹窗在任意视口都同宽对齐。
   右缘 1362 = 右列左缘 1382 − 20。 */
.ebike-v2__scene-tools-right {
  position: absolute;
  top: 0;
  right: calc(vw(522) + vw(20));
  z-index: 11;
  display: flex;
  pointer-events: auto;
}

.col {
  display: flex; flex-direction: column; gap: vh(16);
  min-height: 0;
  flex-shrink: 0;
  pointer-events: auto;
}

/* 列宽：左右等宽 522（x=16→538 / 1382→1904），模型可视区 = 538→1382（844）。
   比例 1 : φ : 1 —— 单列宽 522，模型区 844 = 522 × φ（φ=1.618），两侧对称。
   设计稿 70:313 原为左 468 / 模型 1024 / 右 396；此处按用户定的黄金分割口径重分。 */
.col--left { width: vw(522); }
.col--right { width: vw(522); }

/* 卡片高度：左列按设计稿 70:387 的固定值 —— 「消防用水监控」462 / 「设备状态监控」500。
   右列在设计稿里两张都是 fill（#80:4812 与 #80:4501 都没有固定高度），
   实际渲染是等分：(980 内容高 − 16 间距) / 2 = 482。
   右列原先照抄了左列的 500 / 462，与设计稿不符，按等分还原。 */
.col__item { min-height: 0; }
.col--left .col__item--top { flex: 48 1 0; }
.col--left .col__item--bottom { flex: 52 1 0; }
.col--right .col__item--top { flex: 1 1 0; }
.col--right .col__item--bottom { flex: 1 1 0; }

/* ===== 核实处置反馈（与实时警情页同一套 toast 样式） ===== */
.ebike-v2__toast {
  position: fixed;
  left: 50%;
  top: vh(84);
  transform: translateX(-50%);
  z-index: 10045;
  padding: vh(9) vw(18);
  border: 1px solid rgba(96, 200, 255, 0.5);
  border-radius: vw(3);
  background: rgba(0, 44, 94, 0.96);
  color: #cfe4ff;
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', sans-serif;
  font-size: 14px;
  letter-spacing: 1px;
  pointer-events: none;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.24s, transform 0.24s;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -8px);
}
</style>

<!-- 清屏态：全局悬浮小尼机器人挂在 StandaloneLayout（Teleport 到 body），
     scoped 样式够不到，改由 body 类跨层隐藏。 -->
<style lang="scss">
body.ebike-clean-mode .agent-floating-chat {
  display: none !important;
}
</style>
