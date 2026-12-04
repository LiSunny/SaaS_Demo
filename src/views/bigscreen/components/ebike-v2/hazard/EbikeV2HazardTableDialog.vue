<template>
  <Transition name="ht-fade">
    <div v-if="modelValue" class="ht__mask" @click.self="close">
      <section class="ht" role="dialog" aria-modal="true" :aria-label="title" @click.stop>
        <!-- ===== 标题栏 ===== -->
        <header class="ht__head">
          <div class="ht__head-lead">
            <component :is="titleIcon" class="ht__head-icon" :size="22" :stroke-width="1.8" />
            <h3 class="ht__title">{{ title }}</h3>
          </div>
          <button type="button" class="ht__close" title="关闭" aria-label="关闭" @click="close">
            <img :src="closeIcon" alt="" />
          </button>
        </header>

        <div class="ht__sep" />

        <!-- ===== 统计条 ===== -->
        <div class="ht__stats">
          <div v-for="s in stats" :key="s.label" class="ht__stat">
            <span class="ht__stat-label">{{ s.label }}</span>
            <span class="ht__stat-value" :class="{ 'is-abnormal': s.tone === 'abnormal' }">
              {{ s.value }}
            </span>
          </div>
        </div>

        <!-- ===== 工具条：筛选 + 搜索 + 查询 ===== -->
        <div class="ht__toolbar">
          <div v-for="f in filters" :key="f.key" class="ht__filter-wrap">
            <button
              type="button"
              class="ht__filter"
              :title="f.label"
              :aria-expanded="openFilter === f.key"
              aria-haspopup="listbox"
              @click="toggleFilter(f.key)"
            >
              {{ filterValue(f) }}
              <ChevronDown class="ht__caret" :size="16" :stroke-width="1.8" />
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

          <label class="ht__search">
            <Search class="ht__search-icon" :size="16" :stroke-width="1.8" />
            <input
              v-model="keyword"
              class="ht__search-input"
              type="search"
              :placeholder="searchPlaceholder"
            />
          </label>

          <button type="button" class="ht__query" @click="onQuery">查询</button>
        </div>

        <!-- ===== 表格 ===== -->
        <!-- 表头底色画在 grid 容器上，容器宽度必须不小于全部列轨道之和：
             轨道一旦溢出容器，溢出的那截既没有底色也没有分隔线，
             表现为「表头一半有底色、一半没有」。 -->
        <div class="ht__table" :style="{ minWidth: gridMinWidth }">
          <div
            class="ht__thead"
            :style="{ gridTemplateColumns: gridTemplate, minWidth: gridMinWidth }"
          >
            <span v-for="c in columns" :key="c.key" class="ht__th">{{ c.label }}</span>
          </div>

          <div class="ht__tbody">
            <div
              v-for="(row, i) in pageRows"
              :key="i"
              class="ht__tr"
              :style="{ gridTemplateColumns: gridTemplate, minWidth: gridMinWidth }"
              role="button"
              tabindex="0"
              :aria-label="`${row.code} ${row.summary ?? ''}`"
              :title="'查看详情'"
              @click="emit('rowClick', row)"
              @keyup.enter="emit('rowClick', row)"
              @keyup.space="emit('rowClick', row)"
            >
              <span
                v-for="c in columns"
                :key="c.key"
                class="ht__td"
                :class="[`is-${c.type ?? 'text'}`, { 'is-abnormal': isAbnormal(c, row) }]"
                :title="row[c.key]"
              >
                <span v-if="c.type === 'status' || c.type === 'badge'" class="ht__pill">
                  {{ row[c.key] }}
                </span>
                <template v-else>{{ row[c.key] }}</template>
              </span>
            </div>

            <span v-if="!filteredRows.length" class="ht__empty">没有符合条件的记录</span>
          </div>
        </div>

        <!-- ===== 分页条 ===== -->
        <footer class="ht__foot">
          <div class="ht__foot-left">
            <span class="ht__foot-label">共 {{ filteredRows.length }} 条</span>
            <div class="ht__sizes">
              <button
                v-for="s in PAGE_SIZES"
                :key="s"
                type="button"
                class="ht__size"
                :class="{ 'is-active': pageSize === s }"
                @click="setPageSize(s)"
              >
                {{ s }} 条
              </button>
            </div>
          </div>

          <div class="ht__pager">
            <button type="button" class="ht__pg" :disabled="safePage <= 1" @click="goPage(safePage - 1)">
              上一页
            </button>
            <button
              v-for="p in pageNumbers"
              :key="p"
              type="button"
              class="ht__pg"
              :class="{ 'is-active': p === safePage }"
              @click="goPage(p)"
            >
              {{ p }}
            </button>
            <button
              type="button"
              class="ht__pg"
              :disabled="safePage >= totalPages"
              @click="goPage(safePage + 1)"
            >
              下一页
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<script setup lang="ts">
/**
 * 隐患排查治理 · 列表浮层（未闭环隐患 / 排查任务共用）
 *
 * 版式与「实时警情弹窗」（common/BigscreenAlarmDialog.vue）同一套外壳：
 * 径向遮罩 + 居中弹窗 + 标题栏 + 分隔线 + 主体。弹窗不放进 EbikeV2Card，
 * 卡片式外壳会和总览页的四张卡叠在一起，看着像卡中卡。
 *
 * 为什么两个列表共用一个组件：列集与筛选项差异全部落在 `hazard-dialog.ts`
 * 的配置里，渲染逻辑（筛选条 / 表格 / 分页 / 行点击）只有一份 ——
 * 两套各写一遍必然漂移。
 *
 * 约束：
 *   - 不跳路由、不开新标签：页内浮层（与右上警情卡同一套交互范式）。
 *   - 异常统一一个红：状态值落在 `abnormalValues` 里才走异常红，其余走中性色阶。
 *   - 字号下限 14px（fire-common.scss 的 $fire-min-size）。
 *   - 浮层不 Teleport 到 body —— 大屏主题变量挂在 .ebike-v2 根节点上，
 *     传出去就取不到 var(--fire-*)，文字会静默回退成继承色。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronDown, ClipboardList, Search } from 'lucide-vue-next'
import type { HazardDialogColumn, HazardDialogFilter, HazardDialogStat } from './hazard-dialog'
import closeIcon from '@/assets/bigscreen/common/alarm-close.svg'

const props = withDefaults(
  defineProps<{
    /** 显隐 */
    modelValue: boolean
    /** 弹窗标题 */
    title: string
    /** 顶部统计条 */
    stats: HazardDialogStat[]
    /** 列集 */
    columns: HazardDialogColumn[]
    /** 筛选项 */
    filters: HazardDialogFilter[]
    /** 表格行 */
    rows: Record<string, string>[]
    /** 走异常红的状态值 */
    abnormalValues: string[]
    /** 搜索框占位文案 */
    searchPlaceholder?: string
  }>(),
  { searchPlaceholder: '搜索' },
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  rowClick: [row: Record<string, string>]
}>()

/** 每页条数可选值 */
const PAGE_SIZES = [10, 20, 50]

/** 标题图标：线性图标走项目图标库（lucide） */
const titleIcon = ClipboardList

function close() {
  emit('update:modelValue', false)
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

/**
 * 真实过滤：多维度 AND 关系。
 *
 * 「全部」项按维度各自的 allLabel 判定 —— 不同维度的「全部」文案不一样
 * （全部等级 / 全部状态 / 全部责任人），不能拿一个统一的 'all' 去比。
 */
const filteredRows = computed(() => {
  const kw = keyword.value.trim()
  return props.rows.filter((row) => {
    for (const f of props.filters) {
      const picked = filterValues.value[f.key] ?? f.options[0]
      if (picked === f.allLabel) continue
      if (row[f.key] !== picked) return false
    }
    if (kw) {
      const hit = props.columns.some((c) => (row[c.key] ?? '').includes(kw))
      if (!hit) return false
    }
    return true
  })
})

/** 查询：回到第一页（筛选与搜索本就是实时生效的） */
function onQuery() {
  page.value = 1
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

function setPageSize(s: number) {
  pageSize.value = s
  page.value = 1
}

/* ============================================================
 * 表格
 * ============================================================ */

/**
 * 列宽模板：`minmax(最小宽, 占比fr)`；给了 `fixed` 的列按固定宽排。
 *
 * 最小宽用**视口单位**而不是固定 px —— 弹窗本体是 `vw(1340)` 随视口缩放的，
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

/** 各列最小宽之和：grid 容器的 min-width 用它，保证轨道全部落在容器内 */
const gridMinWidth = computed(() =>
  toScaledWidth(props.columns.reduce((sum, c) => sum + (c.fixed ?? c.minWidth), 0)),
)

const gridTemplate = computed(() =>
  props.columns
    .map((c) =>
      c.fixed
        ? toScaledWidth(c.fixed)
        : `minmax(${toScaledWidth(c.minWidth)}, ${c.flex}fr)`,
    )
    .join(' '),
)

/** 该单元格是否走异常红：列级 tone 优先，其次看状态值是否在异常值集合里 */
function isAbnormal(c: HazardDialogColumn, row: Record<string, string>): boolean {
  if (c.tone) return c.tone === 'abnormal'
  if (c.type !== 'status' && c.type !== 'badge') return false
  return props.abnormalValues.includes(row[c.key])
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

/** Esc 关闭浮层 */
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.modelValue) {
    e.stopPropagation()
    close()
  }
}

// 切换显示时重置分页与筛选：上次留下的筛选词会让下次打开"莫名其妙少了几条"
watch(
  () => props.modelValue,
  (v) => {
    if (!v) return
    page.value = 1
    keyword.value = ''
    filterValues.value = {}
    openFilter.value = ''
  },
)

onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;
@use "../fire/fire-common.scss" as *;

/* ===== 遮罩（与警情弹窗同一套径向遮罩） ===== */
.ht__mask {
  position: fixed;
  inset: 0;
  z-index: 10040;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 50%, rgba(0, 13, 52, 0.21) 0%, rgba(0, 13, 52, 0.52) 100%);
}

/* ===== 弹窗本体 =====
   外壳按大屏非事件浮层的同一套规范（报告预览 / 设备抽屉）：
   蓝色细边框 + 深色投影。
   **不带红色光晕与红色阴影** —— 那是事件（警情）弹窗专属，
   隐患排查不是事件，带红晕会被误读成"这里着火了"。
*/
.ht {
  width: vw(1340);
  max-width: calc(100vw - vw(40));
  max-height: calc(100vh - vh(80));
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(120, 190, 255, 0.22);
  border-radius: vw(6);
  background: #000d34;
  box-shadow: 0 vh(12) vh(40) rgba(0, 8, 24, 0.55);
  overflow: hidden;
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.ht-fade-enter-active,
.ht-fade-leave-active {
  transition: opacity 0.2s ease;
}

.ht-fade-enter-from,
.ht-fade-leave-to {
  opacity: 0;
}

/* ===== 标题栏 ===== */
.ht__head {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(16);
  padding: vh(16) vw(16);
  background: rgba(4, 21, 51, 0.9);
}

.ht__head-lead {
  display: flex;
  align-items: center;
  gap: vw(8);
  min-width: 0;
}

/* 标题图标：中性色（事件红是警情弹窗专属，隐患浮层不占用） */
.ht__head-icon {
  flex-shrink: 0;
  color: var(--fire-text-title);
}

.ht__title {
  margin: 0;
  @include fire-label(16);
  font-weight: 700;
  color: var(--fire-text-title);
  white-space: nowrap;
}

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
}

/* ===== 分隔线 ===== */
.ht__sep {
  flex-shrink: 0;
  height: 1px;
  margin: 0 vw(20);
  background: rgba(120, 190, 255, 0.16);
}

/* ===== 统计条 ===== */
.ht__stats {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: vw(28);
  padding: vh(14) vw(20) vh(10);
}

.ht__stat {
  display: flex;
  align-items: baseline;
  gap: vw(8);
}

.ht__stat-label {
  @include fire-label(14);
  color: var(--fire-text-label);
  white-space: nowrap;
}

.ht__stat-value {
  @include fire-value(24);
  color: var(--fire-text-hero);
  font-variant-numeric: tabular-nums;
}

/* 异常计数走本页统一异常红 */
.ht__stat-value.is-abnormal {
  color: var(--fire-anomaly);
}

/* ===== 工具条 ===== */
.ht__toolbar {
  position: relative;
  z-index: 5;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: vw(12);
  padding: vh(6) vw(20) vh(12);
}

.ht__filter-wrap {
  position: relative;
  flex-shrink: 0;
}

.ht__filter {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(8);
  width: vw(160);
  height: vh(34);
  padding: 0 vw(12);
  border: 1px solid var(--fire-input-line);
  border-radius: vw(8);
  background: transparent;
  color: var(--fire-text-label);
  @include fire-label(14);
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;

  &:hover {
    border-color: var(--fire-btn-primary);
    color: var(--fire-text-hero);
  }
}

.ht__caret {
  flex-shrink: 0;
  opacity: 0.5;
  color: var(--fire-text-label);
}

.ht__menu {
  position: absolute;
  top: calc(100% + vh(6));
  left: 0;
  z-index: 20;
  min-width: vw(160);
  max-height: vh(280);
  overflow-y: auto;
  padding: vh(4) 0;
  border: 1px solid var(--fire-chip-border);
  border-radius: vw(4);
  background: var(--fire-menu-bg);
  box-shadow: 0 vh(6) vh(18) rgba(0, 10, 30, 0.45);
}

.ht__menu-item {
  display: block;
  width: 100%;
  padding: vh(7) vw(12);
  border: none;
  background: transparent;
  color: var(--fire-text-bright);
  @include fire-label(14);
  text-align: left;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    background: var(--fire-chip);
  }

  &.is-active {
    background: var(--fire-hover-blue);
    color: var(--fire-text-hero);
  }
}

/* 搜索框 */
.ht__search {
  display: inline-flex;
  align-items: center;
  gap: vw(8);
  width: vw(220);
  height: vh(34);
  margin-left: auto;
  padding: 0 vw(12);
  border: 1px solid var(--fire-input-line);
  border-radius: vw(8);
  background: transparent;
  flex-shrink: 0;
}

.ht__search-icon {
  flex-shrink: 0;
  color: var(--fire-text-dim);
}

.ht__search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--fire-text-title);
  @include fire-label(14);

  &::placeholder {
    color: var(--fire-text-label);
  }

  &::-webkit-search-decoration,
  &::-webkit-search-cancel-button {
    display: none;
  }
}

.ht__query {
  flex-shrink: 0;
  height: vh(34);
  padding: 0 vw(18);
  border: none;
  border-radius: vw(8);
  background: var(--fire-btn-primary);
  color: var(--fire-text-hero);
  @include fire-label(14);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s;
}

/* ===== 表格 ===== */
.ht__table {
  flex: 1;
  min-height: 0;
  margin: 0 vw(20);
  overflow: auto;
  border-top: 1px solid var(--fire-table-head-bg);
}

.ht__thead {
  position: sticky;
  top: 0;
  z-index: 2;
  display: grid;
  gap: 0;
  background: var(--fire-table-head-bg);
  box-shadow: 0 1px 0 var(--fire-table-line);
}

.ht__th {
  padding: vh(10) vw(10);
  @include fire-label(14);
  color: var(--fire-table-head-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ht__tbody {
  display: flex;
  flex-direction: column;
}

.ht__tr {
  display: grid;
  gap: 0;
  border-bottom: 1px solid var(--fire-table-line);
  cursor: pointer;
  transition: background 0.18s;

  &:hover {
    background: var(--fire-row-hover);
  }

  &:focus-visible {
    outline: 1px solid rgba(96, 200, 255, 0.6);
    outline-offset: -1px;
  }
}

.ht__td {
  display: flex;
  align-items: center;
  padding: vh(9) vw(10);
  @include fire-label(14);
  color: var(--fire-text-label);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 状态 / 角标：胶囊 */
.ht__pill {
  display: inline-flex;
  align-items: center;
  padding: vh(3) vw(8);
  border-radius: vw(4);
  border: 1px solid var(--fire-chip-border);
  background: var(--fire-chip);
  color: var(--fire-text-bright);
  @include fire-label(14);
  white-space: nowrap;
}

/* 异常状态：红字红边 */
.ht__td.is-abnormal .ht__pill {
  border-color: rgba(255, 128, 128, 0.55);
  background: rgba(255, 128, 128, 0.14);
  color: var(--fire-anomaly);
}

/**
 * 等级角标：与卡片上的等级角标同一套（fire-badge 渐变红）。
 *
 * 卡片上的隐患等级一律红（用户 2026-11-02 定：全页角标只留一个红，
 * 等级差异由角标文案承担），浮层若用中性色胶囊就与卡片不是一套东西。
 */
.ht__td.is-badge .ht__pill {
  @include fire-badge(255, 128, 128, 0.13, 0.16);
}

.ht__empty {
  padding: vh(40) 0;
  text-align: center;
  @include fire-sub(14);
  color: var(--fire-text-dim);
}

/* ===== 分页条 ===== */
.ht__foot {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(16);
  padding: vh(12) vw(20);
}

.ht__foot-left {
  display: flex;
  align-items: center;
  gap: vw(12);
}

.ht__foot-label {
  @include fire-sub(14);
  color: var(--fire-text-label);
}

/* 每页条数：自绘按钮组，不用 el-select（EP 深色主题要额外覆盖） */
.ht__sizes {
  display: inline-flex;
  gap: vw(6);
}

.ht__size {
  padding: vh(3) vw(10);
  border: 1px solid var(--fire-input-line);
  border-radius: vw(4);
  background: transparent;
  color: var(--fire-text-label);
  @include fire-label(14);
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    border-color: var(--fire-btn-primary);
    color: var(--fire-text-hero);
  }

  &.is-active {
    border-color: var(--fire-btn-primary);
    background: var(--fire-hover-blue);
    color: var(--fire-text-hero);
  }
}

.ht__pager {
  display: inline-flex;
  align-items: center;
  gap: vw(6);
}

.ht__pg {
  min-width: vw(64);
  padding: vh(4) vw(10);
  border: 1px solid var(--fire-input-line);
  border-radius: vw(4);
  background: transparent;
  color: var(--fire-text-label);
  @include fire-label(14);
  white-space: nowrap;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: var(--fire-btn-primary);
    color: var(--fire-text-hero);
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &.is-active {
    border-color: var(--fire-btn-primary);
    background: var(--fire-btn-primary);
    color: var(--fire-text-hero);
  }
}
</style>
