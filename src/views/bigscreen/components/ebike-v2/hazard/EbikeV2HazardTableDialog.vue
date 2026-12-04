<template>
  <Transition name="ht-slide">
    <div v-if="modelValue" class="ht__mask" @click.self="close">
      <section
        ref="drawerEl"
        class="ht"
        :class="`is-${variant}`"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        @click.stop
      >
        <!-- ===== 标题栏（设计稿 #241:2300：高 56、底 rgba(0,44,94,.9)） =====
             关闭 ✕ 只在**超宽抽屉**（渲染宽度 > 窗口一半）时出现：这么宽的抽屉
             盖住大半个屏，遮罩只剩窄窄一条，点外面关闭不好找，Esc 也不是每个
             值守员都会用。窄抽屉仍靠 Esc 与点遮罩（与隐患详情抽屉同一套口径）。 -->
        <header class="ht__head">
          <div class="ht__head-lead">
            <img class="ht__head-icon" :src="titleIcon" alt="" />
            <h3 class="ht__title">{{ title }}</h3>
          </div>
          <button
            v-if="isWide"
            type="button"
            class="ht__close"
            title="关闭"
            aria-label="关闭"
            @click="close"
          >
            <img :src="closeIcon" alt="" />
          </button>
        </header>

        <div class="ht__body">
          <!-- ===== 统计卡（设计稿「单个指标总分占比」#241:2671 / #241:2721） ===== -->
          <div class="ht__cards">
            <article v-for="c in cards" :key="c.key" class="ht__card">
              <div class="ht__card-main">
                <img class="ht__card-icon" :src="c.icon" alt="" />
                <div class="ht__card-meta">
                  <div class="ht__card-label">
                    <span>{{ c.label }}</span>
                    <img class="ht__card-tip" :src="attentionIcon" alt="" />
                  </div>
                  <div class="ht__card-value">
                    <span class="ht__card-num">{{ c.value }}</span>
                    <span class="ht__card-unit">{{ c.unit }}</span>
                  </div>
                </div>
              </div>

              <div class="ht__card-side">
                <FireDonut
                  class="ht__card-donut"
                  :segments="donutOf(c)"
                  :size="84"
                  :thickness="17.64"
                  :gap="0"
                />
                <div class="ht__card-legend">
                  <div v-for="s in c.segments" :key="s.label" class="ht__legend">
                    <i class="ht__legend-dot" :style="{ background: s.color }" />
                    <span class="ht__legend-label">{{ s.label }}</span>
                    <span class="ht__legend-ratio">{{ legendText(s) }}</span>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <!-- ===== 工具条 =====
               控件顺序由 variant 决定：排查任务（#245:4865）是「下拉 → 搜索 → 日期 → 查询」，
               未闭环隐患（#241:3143）是「搜索 → 下拉 → 日期 → 查询」。
               用 v-for 排而不是 CSS order —— DOM 顺序要跟视觉顺序一致，否则 Tab 键序会乱。 -->
          <div class="ht__toolbar">
            <div class="ht__toolbar-left">
              <template v-for="slot in toolbarSlots" :key="slot">
                <label v-if="slot === 'search'" class="ht__search">
                  <img class="ht__search-icon" :src="searchIcon" alt="" />
                  <input
                    v-model="keyword"
                    class="ht__search-input"
                    type="search"
                    :placeholder="searchPlaceholder"
                  />
                </label>

                <template v-else>
                  <div v-for="f in filters" :key="f.key" class="ht__filter-wrap">
                    <button
                      type="button"
                      class="ht__filter"
                      :title="f.label"
                      :aria-expanded="openFilter === f.key"
                      aria-haspopup="listbox"
                      @click="toggleFilter(f.key)"
                    >
                      <span>{{ filterValue(f) }}</span>
                      <img class="ht__caret" :src="chevronIcon" alt="" />
                    </button>

                    <div v-if="openFilter === f.key" class="ht__menu" role="listbox">
                      <button
                        v-for="opt in f.options"
                        :key="opt"
                        type="button"
                        role="option"
                        class="ht__menu-item"
                        :class="{ 'is-active': filterValue(f) === opt }"
                        :aria-selected="filterValue(f) === opt"
                        @click="pickFilter(f.key, opt)"
                      >
                        {{ opt }}
                      </button>
                    </div>
                  </div>
                </template>
              </template>

              <div class="ht__date">
                <el-date-picker
                  v-model="draftRange"
                  type="daterange"
                  unlink-panels
                  editable
                  clearable
                  range-separator="至"
                  start-placeholder="开始日期"
                  end-placeholder="结束日期"
                  value-format="YYYY-MM-DD"
                  :prefix-icon="variant === 'task' ? CalendarPrefix : undefined"
                  :popper-class="`bigscreen-el-date-panel ${POPPER_CLASS}`"
                />
              </div>

              <button type="button" class="ht__query" @click="onQuery">查询</button>
            </div>

            <button type="button" class="ht__export" @click="exportCsv">
              <img :src="exportIcon" alt="" />
              <span>批量导出</span>
            </button>
          </div>

          <!-- ===== 表格 =====
               表头底色画在 grid 容器上，容器宽度必须不小于全部列轨道之和：
               轨道一旦溢出容器，溢出的那截既没有底色也没有分隔线，
               表现为「表头一半有底色、一半没有」。 -->
          <div ref="tableEl" class="ht__table" :class="{ 'is-scrollable': canScrollX }">
            <div
              class="ht__thead"
              :style="{ gridTemplateColumns: gridTemplate, minWidth: gridMinWidth }"
            >
              <span
                v-for="c in columns"
                :key="c.key"
                class="ht__th"
                :class="[`is-${c.type ?? 'text'}`, { 'is-center': c.align === 'center' }]"
              >
                {{ c.label }}
              </span>
            </div>

            <div class="ht__tbody">
              <div
                v-for="(row, i) in pageRows"
                :key="i"
                class="ht__tr"
                :style="{ gridTemplateColumns: gridTemplate, minWidth: gridMinWidth }"
                role="button"
                tabindex="0"
                :aria-label="rowLabel(row)"
                title="查看详情"
                @click="emit('rowClick', row)"
                @keyup.enter="emit('rowClick', row)"
                @keyup.space="emit('rowClick', row)"
              >
                <span
                  v-for="c in columns"
                  :key="c.key"
                  class="ht__td"
                  :class="[
                    `is-${c.type ?? 'text'}`,
                    { 'is-center': c.align === 'center', 'is-secondary': c.tone === 'secondary' },
                  ]"
                  :title="c.type === 'action' ? undefined : row[c.key]"
                >
                  <button
                    v-if="c.type === 'action'"
                    type="button"
                    class="ht__act"
                    title="查看详情"
                    :aria-label="`查看 ${rowLabel(row)} 详情`"
                    @click.stop="emit('rowClick', row)"
                  >
                    <img :src="rowActionIcon" alt="" />
                  </button>
                  <span
                    v-else-if="c.type === 'pill'"
                    class="ht__pill"
                    :class="{ 'is-plain': !badgeColors[row[c.key]] }"
                    :style="pillStyle(row[c.key])"
                  >
                    {{ row[c.key] }}
                  </span>
                  <template v-else>{{ row[c.key] }}</template>
                </span>
              </div>

              <span v-if="!filteredRows.length" class="ht__empty">没有符合条件的记录</span>
            </div>
          </div>

          <!-- ===== 分页条（设计稿 #241:3283；版式与设备详情告警日志同一套 dd-pager） ===== -->
          <footer class="dd-pager ht__foot">
            <div class="dd-pager-left">
              <span class="dd-pager-label">每页显示</span>
              <el-select
                v-model="pageSize"
                class="dd-pagesize"
                :popper-class="`bigscreen-el-select-dropdown ${POPPER_CLASS}`"
              >
                <el-option v-for="s in PAGE_SIZES" :key="s" :label="`${s} 条`" :value="s" />
              </el-select>
              <span class="dd-pager-label">共 {{ filteredRows.length }} 条数据</span>
            </div>

            <div class="dd-pager-right">
              <button
                type="button"
                class="dd-pagebtn"
                :disabled="safePage <= 1"
                title="上一页"
                @click="goPage(safePage - 1)"
              >
                上一页
              </button>
              <button
                v-for="p in pageNumbers"
                :key="p"
                type="button"
                class="dd-pagenum"
                :class="{ 'is-active': p === safePage }"
                @click="goPage(p)"
              >
                {{ p }}
              </button>
              <button
                type="button"
                class="dd-pagebtn"
                :disabled="safePage >= totalPages"
                title="下一页"
                @click="goPage(safePage + 1)"
              >
                下一页
              </button>
            </div>
          </footer>
        </div>

        <!-- ===== 操作反馈（导出 / 查询回执） ===== -->
        <Transition name="ht-toast">
          <span v-if="toast" class="ht__toast">{{ toast }}</span>
        </Transition>
      </section>
    </div>
  </Transition>
</template>

<script setup lang="ts">
/**
 * 隐患排查治理 · 列表抽屉（未闭环隐患 / 排查任务共用）
 *
 * 版式按两份设计稿（都是 Figma「林业大学」）：
 *
 *   未闭环隐患  #241:2299「Dialog - 未闭环隐患」
 *   排查任务    #245:4784「Dialog - 隐患排查任务」（差异挂在 `.is-task` 变体上）
 *
 *   外壳    2026-12-04 按批注由居中弹窗改为右侧全高抽屉：1339 宽、底 #001E4A、
 *           左描边 rgba(120,190,255,.22)、左向投影，无圆角（与隐患详情抽屉同款）
 *   标题栏  #241:2300：高 56、底 rgba(0,44,94,.9)；22×22 线性图标 + 16px 粗标题；
 *           关闭 ✕ 只在**超宽**（渲染宽度 > 窗口一半）时出现在右上角 ——
 *           窄抽屉仍靠 Esc 与点遮罩关闭（与隐患详情抽屉同一套口径）
 *   统计卡  #241:2671 / #241:2721：两张并排，高 110、底 #002C5E、描边 #004671、
 *           圆角 10；48×48 图标 + 名称 + 24px 数值 + 单位；
 *           右侧 84px 环形图（环宽 17.64）+ 两行图例（色块 8×8 + 名称 + 数量/占比）
 *   工具条  #241:3143 / #245:4864：搜索 283 + 下拉 177 + 日期区间 380 + 查询 …… 批量导出
 *           （排查任务的下拉排在搜索前面，由 variant 决定）
 *   表格    表头底 #013E79、文字 16px #D4E3FF；数据行 12px 内距、底边线 #0C3464；
 *           等级 / 状态走胶囊角标；操作列 22×22 图标按钮
 *   分页条  #241:3283：每页显示 + 共 N 条数据；上一页 / 页码 / 下一页
 *
 * 为什么两个列表共用一个组件：列集、统计卡、筛选项、角标配色的差异全部落在
 * `hazard-dialog.ts` 的配置里，渲染逻辑只有一份 —— 两套各写一遍必然漂移。
 *
 * 约束：
 *   - 不跳路由、不开新标签：页内浮层（与右上警情卡同一套交互范式）。
 *   - 字号下限 10px（与 fire-common.scss 的 $fire-min-size 同口径）。
 *   - 浮层不 Teleport 到 body —— 大屏主题变量挂在 .ebike-v2 根节点上，
 *     传出去就取不到 var(--fire-*)，文字会静默回退成继承色。
 *     EP 的日期面板 / 下拉自身会 teleport，靠 POPPER_CLASS 在全局样式里抬层级。
 */
import { computed, h, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import FireDonut from '../fire/FireDonut.vue'
import { useAlarmPopup } from '../../common/alarm-popup'
import type {
  HazardDialogCard,
  HazardDialogCardSegment,
  HazardDialogColumn,
  HazardDialogFilter,
  HazardDialogVariant,
} from './hazard-dialog'
import defaultTitleIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-dialog-title.svg'
import attentionIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-attention.svg'
import searchIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-search.svg'
import chevronIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-chevron.svg'
import exportIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-export.svg'
import rowActionIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-row-action.svg'
import calendarIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-calendar.svg'
import closeIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-dialog-close.svg'

const props = withDefaults(
  defineProps<{
    /** 显隐 */
    modelValue: boolean
    /** 弹窗标题 */
    title: string
    /**
     * 版式变体：hazard = 未闭环隐患（设计稿 #241:2299）、task = 排查任务（#245:4784）。
     * 两份设计稿在工具条控件顺序、胶囊、单元格行高、图例行高、卡片数值色、
     * 日期区间图标上不同，差异都挂在 `.is-task` 上，不动共用样式。
     */
    variant?: HazardDialogVariant
    /** 顶部统计卡（两张） */
    cards: HazardDialogCard[]
    /** 列集 */
    columns: HazardDialogColumn[]
    /** 筛选项（设计稿只留一个下拉） */
    filters: HazardDialogFilter[]
    /** 表格行 */
    rows: Record<string, string>[]
    /** 胶囊角标配色：单元格文案 → 语义色；没有命中就走中性胶囊 */
    badgeColors: Record<string, string>
    /** 日期区间筛的是哪一列 */
    dateField: string
    /** 搜索框命中哪些列 */
    searchFields: string[]
    /** 搜索框占位文案 */
    searchPlaceholder?: string
    /**
     * 标题栏图标（22×22）。
     *
     * 不传就用隐患那份原图。实时警情浮层传警灯图标（`alarm/alarm-dialog.ts`）——
     * 标题图标原先写死成隐患的，别的模块复用时语义不对。
     */
    titleIcon?: string
    /**
     * 打开时要预置的筛选值（维度 key → 选项文案）。
     *
     * 实时警情浮层从一级卡的 4 个 KPI 卡进来时按警情类型预筛
     * （点火警就看火警那几行）。只在打开那一刻应用一次，之后用户自己改筛选
     * 不受它影响；不传就是全部。
     */
    initialFilters?: Record<string, string>
  }>(),
  { variant: 'hazard', searchPlaceholder: '搜索', titleIcon: defaultTitleIcon },
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  rowClick: [row: Record<string, string>]
}>()

/**
 * 排查任务日期区间的前缀图标（设计稿 #245:4877「Calendar-three」20×20）。
 *
 * EP 的 `prefix-icon` 只接组件不接 URL，所以包一层函数式组件把设计稿原图塞进去；
 * 未闭环隐患弹窗不传，沿用 EP 自带的日历图标。
 */
const CalendarPrefix = () => h('img', { src: calendarIcon, alt: '', class: 'ht__date-icon' })

/**
 * 工具条控件的渲染顺序。
 *
 * 排查任务（#245:4865）下拉在前，未闭环隐患（#241:3143）搜索在前。
 * 顺序走 v-for 而不是 CSS `order`：DOM 顺序必须跟视觉顺序一致，否则 Tab 键序是乱的。
 */
const toolbarSlots = computed<Array<'search' | 'filter'>>(() =>
  props.variant === 'task' ? ['filter', 'search'] : ['search', 'filter'],
)

/** 每页条数可选值 */
const PAGE_SIZES = [10, 20, 50]

/**
 * 弹窗内 EP 浮层的专属 class。
 *
 * 弹窗遮罩是 z-index 10040，而 EP 的 popper 默认从 2000 起递增且 teleport 到 body，
 * 不抬层级的话日期面板 / 每页条数下拉会被整块弹窗盖住。规则写在
 * `styles/bigscreen-ep.scss` 的 `.hz-popper`。
 */
const POPPER_CLASS = 'hz-popper'

/** 自适应列的最小宽（设计稿 px）：完整时间戳「2026-11-12 13:45:56」在 14px 下约 148px + 左右内距 */
const FLEX_MIN_WIDTH = 172

/**
 * 自适应列的 px 下限（不缩放）：字号有 10px 下限，1280 视口下时间戳仍要 116px，
 * 而 172 按比例缩到 114.7 —— 差 1px 就会被省略号吃掉。
 */
const FLEX_MIN_PX = 120

/** 全局警情弹窗是否开着 —— 开着时 Esc 让给它（见 onKeydown） */
const { visible: alarmPopupVisible } = useAlarmPopup()

function close() {
  emit('update:modelValue', false)
}

/* ============================================================
 * 统计卡
 * ============================================================ */

/** 卡片分段 → FireDonut 的入参 */
function donutOf(card: HazardDialogCard) {
  return card.segments.map((s) => ({ value: s.ratio, color: s.color }))
}

/** 占比文案：12.5% */
function ratioText(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`
}

/**
 * 图例右侧文案：给了 `count` 显示数量，否则显示占比。
 *
 * 设计稿两种都有 —— 排查任务卡 1 是数量（已完成 12 / 未完成 25），
 * 卡 2 与隐患卡是占比（12.5%）。
 */
function legendText(s: HazardDialogCardSegment): string {
  return s.count === undefined ? ratioText(s.ratio) : String(s.count)
}

/* ============================================================
 * 筛选
 * ============================================================ */

/** 各维度的当前取值（未选时取第一项「全部」） */
const filterValues = ref<Record<string, string>>({})

/** 关键词 */
const keyword = ref('')

/** 当前展开的下拉 key */
const openFilter = ref('')

/** 日期区间：draft 是面板上的值，点「查询」才落到 applied */
const draftRange = ref<[string, string] | null>(null)
const appliedRange = ref<[string, string] | null>(null)

function filterValue(f: HazardDialogFilter): string {
  return filterValues.value[f.key] ?? f.options[0]
}

function toggleFilter(key: string) {
  openFilter.value = openFilter.value === key ? '' : key
}

function pickFilter(key: string, value: string) {
  filterValues.value = { ...filterValues.value, [key]: value }
  openFilter.value = ''
  page.value = 1
}

/** 'YYYY-MM-DD' → 当天 00:00:00 的时间戳 */
function startOfDay(s: string): number {
  return new Date(s.replace(/-/g, '/')).getTime()
}

/** 'YYYY-MM-DD' → 当天 23:59:59 的时间戳 */
function endOfDay(s: string): number {
  return startOfDay(s) + 86_399_999
}

/** 行里的时间串 → 时间戳；「—」这类占位取不到值返回 null */
function timeOf(s: string | undefined): number | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null
  const at = new Date(s.replace(/-/g, '/')).getTime()
  return Number.isNaN(at) ? null : at
}

/** 数据自身的时间跨度：打开时日期区间默认落在数据范围内，不会一开就空表 */
function dataRange(): [string, string] | null {
  const dates = props.rows
    .map((r) => (r[props.dateField] ?? '').slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
  if (!dates.length) return null
  return [dates[0], dates[dates.length - 1]]
}

/**
 * 真实过滤：下拉 AND 日期区间 AND 关键词。
 *
 * 「全部」项按维度各自的 allLabel 判定 —— 不同维度的「全部」文案不一样
 * （全部等级 / 全部状态），不能拿一个统一的 'all' 去比。
 */
const filteredRows = computed(() => {
  const kw = keyword.value.trim()
  const range = appliedRange.value
  const fromAt = range ? startOfDay(range[0]) : null
  const toAt = range ? endOfDay(range[1]) : null

  return props.rows.filter((row) => {
    for (const f of props.filters) {
      const picked = filterValues.value[f.key] ?? f.options[0]
      if (picked === f.allLabel) continue
      if (row[f.key] !== picked) return false
    }

    if (fromAt !== null && toAt !== null) {
      const at = timeOf(row[props.dateField])
      if (at === null || at < fromAt || at > toAt) return false
    }

    if (kw) {
      const hit = props.searchFields.some((k) => (row[k] ?? '').includes(kw))
      if (!hit) return false
    }

    return true
  })
})

/** 查询：把面板上的日期区间落下去，回到第一页并给回执 */
function onQuery() {
  const r = draftRange.value
  appliedRange.value = r && r[0] && r[1] ? [r[0], r[1]] : null
  page.value = 1
  flash(`已按当前条件查询，共 ${filteredRows.value.length} 条`)
}

/* ============================================================
 * 分页
 * ============================================================ */

const page = ref(1)
const pageSize = ref(10)

const totalPages = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / pageSize.value)))

/** 越界时收敛页码 */
const safePage = computed(() => Math.min(Math.max(1, page.value), totalPages.value))

const pageRows = computed(() => {
  const start = (safePage.value - 1) * pageSize.value
  return filteredRows.value.slice(start, start + pageSize.value)
})

/** 页码按钮：最多 5 个，中间固定当前页 */
const pageNumbers = computed(() => {
  const total = totalPages.value
  const cur = safePage.value
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1)
  const start = Math.min(Math.max(1, cur - 2), total - 4)
  return Array.from({ length: 5 }, (_, i) => start + i)
})

function goPage(p: number) {
  page.value = Math.min(Math.max(1, p), totalPages.value)
}

/* ============================================================
 * 表格
 * ============================================================ */

/**
 * 列宽模板：给了 `width` 的列按设计稿固定宽排，不给的列填满剩余宽度。
 *
 * 宽度用**视口单位**而不是固定 px —— 弹窗本体是 `vw(1339)` 随视口缩放的，
 * 列宽却写死 px，两者不同步：视口一窄（1920 → 1440），弹窗缩到 1005px 而列仍
 * 要 1279px，表格横向溢出、容器被迫横向滚动。
 *
 * 横向溢出还有个连带后果：表头底色画在 grid 容器上，容器只有视口内那一段宽，
 * 溢出到容器外的列轨道**不染色**，于是出现"表头一半有底色、一半没有"的断层。
 *
 * 改成视口单位后，列宽与弹窗同比缩放，字号走 `--min-scale` 也是同比缩放，
 * 时间戳既不会被压扁截断，也不再需要横向滚动。
 */
const DESIGN_WIDTH = 1920
const DESIGN_HEIGHT = 1080

/**
 * 设计稿 px → 与字号同口径的缩放单位。
 *
 * 字号走 `--min-scale`（= min(100vw/1920, 100vh/1080)），字号下限锁 10px。
 * 列宽若只跟 vw 走，视口变矮时字号被 10px 下限托住、列宽却继续按 vw 缩，
 * 两者比例失配 → 文字被省略号截断。列宽与字号用同一个缩放因子，比例才恒定。
 */
function toScaledWidth(px: number): string {
  return `calc(${px} * min(100vw / ${DESIGN_WIDTH}, 100vh / ${DESIGN_HEIGHT}))`
}

/**
 * 单列轨道：给了 `width` 的列按设计稿固定宽排（可带不缩放的 px 下限），
 * 不给的列填满剩余宽度。
 *
 * `minWidth` 是给胶囊列兜底用的：字号有 10px 下限、列宽却继续按视口缩，
 * 1920 → 1440 时「超期未整改」这类 5 字胶囊会装不进缩到 73px 的列。
 */
function trackOf(c: HazardDialogColumn): string {
  if (!c.width) {
    return `minmax(max(${toScaledWidth(FLEX_MIN_WIDTH)}, ${FLEX_MIN_PX}px), 1fr)`
  }
  const scaled = toScaledWidth(c.width)
  return c.minWidth ? `max(${scaled}, ${c.minWidth}px)` : scaled
}

/** 各列最小宽之和：grid 容器的 min-width 用它，保证轨道全部落在容器内 */
const gridMinWidth = computed(
  () =>
    `calc(${props.columns
      .map((c) =>
        c.width
          ? trackOf(c)
          : `max(${toScaledWidth(FLEX_MIN_WIDTH)}, ${FLEX_MIN_PX}px)`,
      )
      .join(' + ')})`,
)

const gridTemplate = computed(() => props.columns.map(trackOf).join(' '))

/** 行读屏标签：取前两列有值的文字 */
function rowLabel(row: Record<string, string>): string {  return props.columns
    .filter((c) => c.type !== 'action')
    .slice(0, 2)
    .map((c) => row[c.key] ?? '')
    .join(' ')
    .trim()
}

/** #RRGGBB → rgba(r, g, b, a) */
function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/**
 * 胶囊角标的配色（设计稿 #241:3193：1px 描边 + 径向渐变底 + 同色文字）。
 *
 * 命中 `badgeColors` 走语义色（等级：一般橙 / 重大红；异常状态红），
 * 没命中走中性胶囊，不占语义色。
 */
function pillStyle(value: string): Record<string, string> | undefined {
  const color = props.badgeColors[value]
  if (!color) return undefined
  return {
    borderColor: color,
    color,
    background: `radial-gradient(circle at 50% 50%, ${withAlpha(color, 0.13)} 0%, ${withAlpha(color, 0.16)} 68%, ${withAlpha(color, 0.13)} 100%)`,
  }
}

/* ============================================================
 * 批量导出
 * ============================================================ */

/** 导出当前筛选结果（不是当前页）为 CSV */
function exportCsv() {
  const cols = props.columns.filter((c) => c.type !== 'action')
  const rows = filteredRows.value
  if (!rows.length) {
    flash('当前条件下没有可导出的记录')
    return
  }

  const head = cols.map((c) => c.label)
  const body = rows.map((r) => cols.map((c) => r[c.key] ?? ''))
  const csv = [head, ...body]
    .map((line) => line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n')

  // BOM：Excel 打开中文 CSV 需要它，否则中文乱码
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${props.title}.csv`
  a.click()
  URL.revokeObjectURL(url)
  flash(`已导出 ${rows.length} 条记录`)
}

/* ============================================================
 * 操作反馈
 * ============================================================ */

const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

function flash(text: string) {
  toast.value = text
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
    toastTimer = null
  }, 2600)
}

/* ============================================================
 * 表格是否可横滚（决定吸右的操作列要不要给遮挡提示）
 * ============================================================ */

/**
 * 表格比容器宽时，吸右的「操作」列会盖住右侧列的一部分，
 * 这时给操作列加一道左侧阴影作为「下面还有内容」的提示；不可横滚时不加。
 *
 * 两张表按设计稿收敛列集后都不再溢出（任务表固定列合计 1028 + 自适应时间列
 * 落在 1305 的内容区里），这段逻辑留作列集再变宽时的兜底。
 */
const tableEl = ref<HTMLElement | null>(null)
const canScrollX = ref(false)
let tableObserver: ResizeObserver | null = null

function measureTable() {
  const el = tableEl.value
  canScrollX.value = !!el && el.scrollWidth > el.clientWidth + 1
}

/**
 * 抽屉是否超宽：渲染宽度 > 窗口宽度的一半
 *
 * 用**实测**而不是判断 `vw(1339)` 这类设计值 —— 抽屉有 `max-width: 100vw`、
 * 字号还有 10px 下限，实际渲染宽度未必等于设计值；规则说的是"超过窗口一半"，
 * 那就按窗口量。超宽时右上角给关闭按钮（见模板标题栏）。
 */
const drawerEl = ref<HTMLElement | null>(null)
const isWide = ref(false)

function measureWide() {
  const el = drawerEl.value
  isWide.value = !!el && el.getBoundingClientRect().width > window.innerWidth / 2
}

/** 打开 / 换列 / 换页后重新量一次，并盯住容器尺寸变化 */
function watchTable() {
  nextTick(() => {
    measureTable()
    measureWide()
    if (tableEl.value && tableObserver) tableObserver.observe(tableEl.value)
  })
}

/* ============================================================
 * 生命周期
 * ============================================================ */

/** 点击面板外关闭下拉 */
function onDocClick(e: MouseEvent) {
  if (!openFilter.value) return
  const t = e.target as HTMLElement
  if (!t.closest('.ht__filter-wrap')) openFilter.value = ''
}

/**
 * Esc 关闭浮层
 *
 * 上层还有警情弹窗时不响应：那个弹窗由全局宿主（StandaloneLayout 里的
 * BigscreenAlarmHost）渲染，与本浮层同为 z-index 10040、DOM 靠后所以盖在
 * 上面，Esc 只该关最上面那层。
 *
 * 两者的监听位置不同 —— 本浮层挂在 `document`、警情弹窗挂在 `window`，
 * 冒泡顺序是 document 先于 window；本浮层若在这里 `stopPropagation()`，
 * 事件就到不了弹窗的 window 监听器，弹窗永远关不掉。所以有上层弹窗时
 * 直接 return，既不关自己也不拦事件。
 */
function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !props.modelValue) return
  if (alarmPopupVisible.value) return
  e.stopPropagation()
  close()
}

// 切换显示时重置分页与筛选：上次留下的筛选词会让下次打开"莫名其妙少了几条"。
// 每页条数也一并回到 10 —— 两个列表共用一个实例，隐患表改成 20 条后
// 再开任务表会带着 20 条过去，看着像串了数据。
// `initialFilters` 在重置之后落一次（KPI 卡点进来按警情类型预筛），只认
// 当前筛选项里真实存在的维度和选项，传来一个不存在的值不会把表筛空。
watch(
  () => props.modelValue,
  (v) => {
    if (!v) return
    page.value = 1
    pageSize.value = PAGE_SIZES[0]
    keyword.value = ''
    const preset: Record<string, string> = {}
    for (const f of props.filters) {
      const picked = props.initialFilters?.[f.key]
      if (picked && f.options.includes(picked)) preset[f.key] = picked
    }
    filterValues.value = preset
    openFilter.value = ''
    appliedRange.value = dataRange()
    draftRange.value = appliedRange.value ? [...appliedRange.value] : null
    toast.value = ''
    watchTable()
  },
)

// 搜索词是实时生效的，变了就回到第一页
watch(keyword, () => {
  page.value = 1
})

// 行数 / 列集变了，表格宽度跟着变，重新量
watch([pageRows, () => props.columns], () => {
  watchTable()
})

onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeydown)
  // 抽屉宽度跟着视口走（vw），窗口变了要重新量「是否超宽」
  window.addEventListener('resize', measureWide)
  if (typeof ResizeObserver !== 'undefined') {
    tableObserver = new ResizeObserver(() => measureTable())
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', measureWide)
  if (toastTimer) clearTimeout(toastTimer)
  tableObserver?.disconnect()
  tableObserver = null
})
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;
@use "../device-detail/device-detail-common.scss" as *;

/**
 * 设计稿字号 → 与全屏同口径的缩放字号（下限 10px，与 fire-common 的 $fire-min-size 一致）。
 * 模板里用不了 SCSS 的 vw()，这里统一走 var(--min-scale)。
 */
@function hz-size($size) {
  @return clamp(10px, calc(#{$size} * var(--min-scale)), #{$size}px);
}

/* ===== 遮罩（与警情弹窗同一套径向遮罩；抽屉贴右缘） ===== */
.ht__mask {
  position: fixed;
  inset: 0;
  z-index: 10040;
  display: flex;
  align-items: stretch;
  justify-content: flex-end;
  background: radial-gradient(circle at 50% 50%, rgba(0, 13, 52, 0.21) 0%, rgba(0, 13, 52, 0.52) 100%);
}

/* ===== 抽屉本体（设计稿 #241:2299 的 1339 宽内容区，改为右侧全高抽屉） =====
   2026-12-04 按批注由居中弹窗改为抽屉：贴右缘、通高、无圆角、左向投影，
   外壳与隐患详情抽屉（#248:6615）一致。
   **不带红色光晕与红色阴影** —— 那是事件（警情）弹窗专属，
   隐患排查不是事件，带红晕会被误读成"这里着火了"。 */
.ht {
  position: relative;
  width: vw(1339);
  max-width: 100vw;
  height: 100%;
  display: flex;
  flex-direction: column;
  border-left: 1px solid rgba(120, 190, 255, 0.22);
  background: #001e4a;
  box-shadow: vw(-18) 0 vw(44) rgba(16, 36, 58, 0.24);
  overflow: hidden;
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

/* 与隐患详情抽屉同一套入场：从右侧滑入 */
.ht-slide-enter-active,
.ht-slide-leave-active {
  transition: transform 0.24s ease, opacity 0.24s ease;
}

.ht-slide-enter-from,
.ht-slide-leave-to {
  opacity: 0;

  .ht {
    transform: translateX(4%);
  }
}

/* ===== 标题栏：设计稿 #241:2300 ===== */
.ht__head {
  flex-shrink: 0;
  height: vh(56);
  padding: 0 vw(16);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(16);
  background: rgba(0, 44, 94, 0.9);
}

.ht__head-lead {
  display: flex;
  align-items: center;
  gap: vw(8);
  min-width: 0;
}

.ht__head-icon {
  flex-shrink: 0;
  width: min(vw(22), vh(22));
  height: min(vw(22), vh(22));
  display: block;
}

.ht__title {
  margin: 0;
  font-size: hz-size(16);
  font-weight: 700;
  line-height: 1.2;
  color: #cfe4ff;
  white-space: nowrap;
}

/**
 * 关闭按钮（右上角，仅超宽抽屉出现）
 *
 * 形制与警情弹窗的 `.ad__close` 同一套：24×24 图标按钮、无边框无底色、
 * 常态 0.85 不透明度，hover 提亮并微放大。图标用本模块已有的
 * `hazard-dialog-close.svg`（24×24 线性白 ✕，与 `common/alarm-close.svg` 同形）。
 */
.ht__close {
  flex-shrink: 0;
  width: min(vw(24), vh(24));
  height: min(vw(24), vh(24));
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  opacity: 0.85;
  transition: opacity 0.18s, transform 0.18s;

  img {
    width: 100%;
    height: 100%;
    display: block;
  }

  &:hover {
    opacity: 1;
    transform: scale(1.06);
  }

  &:focus-visible {
    outline: 1px solid rgba(96, 200, 255, 0.6);
    outline-offset: 2px;
  }
}

/* ===== 主体：设计稿 #241:3311（内距 16） ===== */
.ht__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: vh(16) vw(16);
}

/* ===== 统计卡：设计稿「单个指标总分占比」 ===== */
.ht__cards {
  flex-shrink: 0;
  display: flex;
  align-items: stretch;
  gap: vw(16);
}

.ht__card {
  flex: 1 1 0;
  min-width: 0;
  height: vh(110);
  padding: vh(12) vw(12);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(8);
  border: 1px solid #004671;
  border-radius: vw(10);
  background: #002c5e;
  box-sizing: border-box;
}

.ht__card-main {
  display: flex;
  align-items: center;
  gap: vw(8);
  min-width: 0;
}

.ht__card-icon {
  flex-shrink: 0;
  width: min(vw(48), vh(48));
  height: min(vw(48), vh(48));
  display: block;
}

.ht__card-meta {
  display: flex;
  flex-direction: column;
  gap: vh(8);
  min-width: 0;
}

.ht__card-label {
  display: flex;
  align-items: center;
  gap: vw(4);
  font-size: hz-size(14);
  line-height: 1.2;
  color: #cfe4ff;
  white-space: nowrap;
}

.ht__card-tip {
  flex-shrink: 0;
  width: min(vw(12), vh(12));
  height: min(vw(12), vh(12));
  display: block;
}

.ht__card-value {
  display: flex;
  align-items: baseline;
  gap: vw(8);
}

/* 数值渐变（设计稿 #A5CEFF→#D0E4FC）。
   用 background-image 而不是 background：后者会把 background-clip 重置回
   border-box，渐变铺满数字盒子，文字被 fill-color: transparent 吃掉。 */
.ht__card-num {
  font-family: 'Douyin Sans', 'Alibaba PuHuiTi', sans-serif;
  font-weight: 700;
  font-size: hz-size(24);
  line-height: 1.1;
  background-image: linear-gradient(180deg, #a5ceff 0%, #d0e4fc 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  font-variant-numeric: tabular-nums;
}

.ht__card-unit {
  font-size: hz-size(10);
  line-height: 1;
  color: #edf6ff;
}

.ht__card-side {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: vw(16);
}

/* FireDonut 的 width/height 是属性（84），这里用 CSS 覆盖成随视口缩放 */
.ht__card-donut {
  width: min(vw(84), vh(84));
  height: min(vw(84), vh(84));
}

/* 图例列：设计稿 91px。改成按内容撑开（min-width 保住设计稿宽度）——
   设计稿的 91px 装不下「预期未完成 26.7%」这类 5 字标签（12px 下约 115px），
   写死 width 会让文字顶出卡片描边。 */
.ht__card-legend {
  flex: 0 0 auto;
  min-width: vw(91);
  padding-top: vh(4);
  display: flex;
  flex-direction: column;
  gap: vh(4);
}

.ht__legend {
  display: flex;
  align-items: center;
  gap: vw(6);
  white-space: nowrap;
}

.ht__legend-dot {
  flex-shrink: 0;
  width: min(vw(8), vh(8));
  height: min(vw(8), vh(8));
  border-radius: vw(2);
}

.ht__legend-label {
  font-size: hz-size(12);
  line-height: 1.2;
  color: #88a8ca;
}

.ht__legend-ratio {
  font-family: 'Douyin Sans', 'Alibaba PuHuiTi', sans-serif;
  font-weight: 700;
  font-size: hz-size(12);
  line-height: 1.2;
  color: #b4d9ff;
}

/* ===== 工具条：设计稿 #241:3143 ===== */
.ht__toolbar {
  position: relative;
  z-index: 5;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(12);
  padding: vh(16) 0;
}

.ht__toolbar-left {
  display: flex;
  align-items: center;
  gap: vw(12);
  padding-right: vw(20);
  min-width: 0;
}

/* 搜索框：设计稿 #241:3145（283×36，描边 #1A4573，圆角 8，占位「描述/位置」） */
.ht__search {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: vw(12);
  width: vw(283);
  height: vh(36);
  padding: 0 vw(12);
  border: 1px solid #1a4573;
  border-radius: vw(8);
  background: transparent;
  box-sizing: border-box;
}

.ht__search-icon {
  flex-shrink: 0;
  width: min(vw(16), vh(16));
  height: min(vw(16), vh(16));
  display: block;
}

.ht__search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: #a9c9ea;
  font-family: inherit;
  font-size: hz-size(16);
  line-height: 1.2;

  &::placeholder {
    color: #a9c9ea;
  }

  &::-webkit-search-decoration,
  &::-webkit-search-cancel-button {
    display: none;
  }
}

/* 筛选下拉：设计稿 #241:3150（177×36） */
.ht__filter-wrap {
  position: relative;
  flex-shrink: 0;
}

.ht__filter {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(8);
  width: vw(177);
  height: vh(36);
  padding: 0 vw(12);
  border: 1px solid #1a4573;
  border-radius: vw(8);
  background: transparent;
  color: #a9c9ea;
  font-family: inherit;
  font-size: hz-size(16);
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  box-sizing: border-box;
  transition: border-color 0.15s, color 0.15s;

  &:hover {
    border-color: #3678e3;
    color: #cfe4ff;
  }
}

.ht__caret {
  flex-shrink: 0;
  width: min(vw(16), vh(16));
  height: min(vw(16), vh(16));
  display: block;
}

.ht__menu {
  position: absolute;
  top: calc(100% + vh(6));
  left: 0;
  z-index: 20;
  min-width: vw(177);
  max-height: vh(280);
  overflow-y: auto;
  padding: vh(4) 0;
  border: 1px solid rgba(120, 190, 255, 0.18);
  border-radius: vw(4);
  background: rgba(22, 70, 145, 0.97);
  box-shadow: 0 vh(6) vh(18) rgba(0, 10, 30, 0.45);
}

.ht__menu-item {
  display: block;
  width: 100%;
  padding: vh(7) vw(12);
  border: none;
  background: transparent;
  color: #a9c9ea;
  font-family: inherit;
  font-size: hz-size(14);
  line-height: 1.2;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    background: rgba(0, 152, 230, 0.12);
  }

  &.is-active {
    background: rgba(0, 134, 228, 0.55);
    color: #ffffff;
  }
}

/* 日期区间：设计稿 #241:3155（380×36，描边 #1A4573，圆角 8）
   不复用 device-detail 的 .dd-date：那套日期文字是 #F2FBFF、分隔符 14px，
   设计稿这里是 #A9C9EA / 16px，按设计稿取值。 */
.ht__date {
  flex: 0 0 auto;
  width: vw(380);
  min-width: 320px;
}

.ht__date :deep(.el-date-editor) {
  width: 100%;
  flex: none;
  height: vh(36);
  padding: 0 vw(12);
  background: transparent;
  border: 1px solid #1a4573;
  border-radius: vw(8);
  box-shadow: none;
  box-sizing: border-box;
}

.ht__date :deep(.el-range-input) {
  width: auto;
  flex: 1;
  font-size: 16px;
  color: #a9c9ea;
}

.ht__date :deep(input.el-range-input) {
  width: 100%;
}

.ht__date :deep(.el-range-separator) {
  width: auto;
  flex: 0 0 auto;
  padding: 0 vw(8);
  color: #7ea6d6;
  font-size: 16px;
}

.ht__date :deep(.el-range__icon) {
  color: #7ea6d6;
}

/* 排查任务的日历图标：设计稿 #245:4877 是 20×20 的线性日历，替换 EP 自带那枚 */
.ht__date :deep(.ht__date-icon) {
  display: block;
  width: min(vw(20), vh(20));
  height: min(vw(20), vh(20));
}

/* 查询：设计稿 #241:3171（高 36，内距 8/18，底 rgba(0,134,228,.9)） */
.ht__query {
  flex-shrink: 0;
  height: vh(36);
  padding: 0 vw(18);
  border: none;
  border-radius: vw(8);
  background: rgba(0, 134, 228, 0.9);
  color: #ffffff;
  font-family: inherit;
  font-size: hz-size(16);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s;

  &:hover {
    background: rgba(0, 134, 228, 1);
  }
}

/* 批量导出：设计稿 #241:3172（线框蓝 + 20×20 导出图标） */
.ht__export {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: vw(10);
  height: vh(36);
  padding: 0 vw(12);
  border: 1px solid #3678e3;
  border-radius: vw(8);
  background: rgba(54, 120, 227, 0.1);
  color: #ffffff;
  font-family: inherit;
  font-size: hz-size(14);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;

  img {
    width: min(vw(20), vh(20));
    height: min(vw(20), vh(20));
    display: block;
  }

  &:hover {
    background: rgba(54, 120, 227, 0.22);
    border-color: #63a9ff;
  }
}

/* ===== 表格：设计稿 #241:3174 ===== */
.ht__table {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.ht__thead {
  position: sticky;
  top: 0;
  z-index: 2;
  display: grid;
  gap: 0;
  background: #013e79;
  border-top: 1px solid rgba(120, 190, 255, 0.18);
  border-bottom: 1px solid rgba(120, 190, 255, 0.18);
}

.ht__th {
  padding: vh(10) vw(12);
  font-size: hz-size(16);
  font-weight: 500;
  line-height: 1.2;
  color: #d4e3ff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.is-center {
    text-align: center;
  }
}

.ht__tbody {
  display: flex;
  flex-direction: column;
}

.ht__tr {
  display: grid;
  gap: 0;
  border-bottom: 1px solid #0c3464;
  cursor: pointer;
  transition: background 0.18s;

  &:hover {
    background: rgba(0, 84, 160, 0.18);
  }

  &:focus-visible {
    outline: 1px solid rgba(96, 200, 255, 0.6);
    outline-offset: -1px;
  }
}

/* 数据行：设计稿 #241:3192（12px 内距 + 14px/20px 文字 → 行高 44） */
.ht__td {
  padding: vh(12) vw(12);
  font-size: hz-size(14);
  line-height: 20px;
  color: #a9c9ea;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.is-secondary {
    color: #93afcc;
  }

  /* 文字单元格用 block：flex 容器上的 text-overflow 不会作用到匿名文本项 */
  &.is-text {
    display: block;
  }

  &.is-pill,
  &.is-action {
    display: flex;
    align-items: center;
  }

  &.is-center {
    justify-content: center;
  }
}

/* 操作列横向吸在右侧：排查任务表（1430）比弹窗内容区（1305）宽，
   不吸的话「操作」列会被推到可视区外、看不出还能横滚。
   隐患表不溢出，吸顶不产生任何视觉差异。 */
.ht__th.is-action {
  position: sticky;
  right: 0;
  z-index: 3;
  background: #013e79;
}

.ht__td.is-action {
  position: sticky;
  right: 0;
  background: #001e4a;
}

.ht__tr:hover .ht__td.is-action {
  background: #00285a;
}

/* 表格可横滚时，吸右的操作列会盖住右侧列的一部分，加一道左侧阴影作为
   「下面还有内容」的提示；不可横滚时不加，版式与设计稿一致。 */
.ht__table.is-scrollable .ht__th.is-action,
.ht__table.is-scrollable .ht__td.is-action {
  box-shadow: -10px 0 12px -8px rgba(0, 8, 24, 0.9);
}

/* 胶囊角标：设计稿 #241:3193（内距 2/6、圆角 4、1px 描边 + 径向渐变底、10px 文字） */
.ht__pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: vh(2) vw(6);
  border: 1px solid rgba(120, 190, 255, 0.28);
  border-radius: vw(4);
  background: rgba(120, 190, 255, 0.08);
  color: #a9c9ea;
  font-size: hz-size(10);
  line-height: 1.2;
  white-space: nowrap;
}

/* 操作列按钮：设计稿 #241:3209（22×22，圆角 2，内含 16×16 图标） */
.ht__act {  flex-shrink: 0;
  width: min(vw(22), vh(22));
  height: min(vw(22), vh(22));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: vw(2);
  background: transparent;
  cursor: pointer;
  transition: background 0.15s;

  img {
    width: min(vw(16), vh(16));
    height: min(vw(16), vh(16));
    display: block;
  }

  &:hover {
    background: rgba(54, 120, 227, 0.24);
  }
}

.ht__empty {
  padding: vh(40) 0;
  text-align: center;
  font-size: hz-size(14);
  color: #5077a7;
}

/* ===== 分页条：版式走 dd-pager（与设备详情告警日志同一套），只改内距贴合设计稿 ===== */
.ht__foot {
  flex-shrink: 0;
  padding: vh(12) 0 0;
}

/* 每页条数下拉：设计稿 #245:5008 是 82×36 装「10 条」。
   视口一窄，宽度按 vw 缩到 55px 而字号被 10px 下限托住，文字就被截成「1..」——
   给一个不随视口缩放的 px 下限把文案保住。 */
.ht__foot .dd-pagesize {
  min-width: 82px;
}

/* ===== 操作反馈 ===== */
.ht__toast {
  position: absolute;
  left: 50%;
  bottom: vh(64);
  transform: translateX(-50%);
  z-index: 30;
  padding: vh(9) vw(18);
  border: 1px solid rgba(96, 200, 255, 0.5);
  border-radius: vw(3);
  background: rgba(0, 44, 94, 0.96);
  color: #cfe4ff;
  font-size: hz-size(14);
  letter-spacing: 1px;
  white-space: nowrap;
  pointer-events: none;
}

.ht-toast-enter-active,
.ht-toast-leave-active {
  transition: opacity 0.24s, transform 0.24s;
}

.ht-toast-enter-from,
.ht-toast-leave-to {
  opacity: 0;
  transform: translate(-50%, vh(6));
}

/* ============================================================
 * 排查任务变体（设计稿 #245:4784「Dialog - 隐患排查任务」）
 *
 * 只覆盖与未闭环隐患弹窗（#241:2299）不同的那几处，两个弹窗共用一个组件，
 * 共用样式一改两边一起变 —— 差异必须挂在这个变体上。
 * ============================================================ */

/* 卡片数值：任务弹窗是纯白 #FFFFFF，隐患弹窗是 #A5CEFF→#D0E4FC 渐变 */
.ht.is-task .ht__card-num {
  background-image: none;
  -webkit-text-fill-color: #ffffff;
  color: #ffffff;
}

/* 图例：设计稿 12px 字配 28.8px 行高（2.4 倍），两行图例在卡片里拉开 */
.ht.is-task .ht__legend-label,
.ht.is-task .ht__legend-ratio {
  line-height: 2.4;
}

/* 数据行：设计稿 14px / 16.8px 行高 → 行高 40（隐患弹窗是 14px / 20px → 44） */
.ht.is-task .ht__td {
  line-height: 16.8px;
}

/* 状态胶囊：设计稿 #245:5031 —— 12px 文字，中性态走 #92DBFF 描边 + 同色文字 + 径向淡底。
   异常态（逾期完成 / 预期未完成）由 badgeColors 走 #E5523F，不受这里影响。 */
.ht.is-task .ht__pill {
  border-color: #92dbff;
  background: radial-gradient(
    circle at 50% 50%,
    rgba(146, 219, 255, 0.13) 0%,
    rgba(146, 219, 255, 0.16) 68%,
    rgba(146, 219, 255, 0.13) 100%
  );
  color: #92dbff;
  font-size: hz-size(12);
}
</style>
