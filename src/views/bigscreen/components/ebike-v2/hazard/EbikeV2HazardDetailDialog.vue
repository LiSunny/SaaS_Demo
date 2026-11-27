<template>
  <Transition name="hd-fade">
    <div v-if="modelValue && hazard" class="hd__mask" @click.self="close">
      <section class="hd" role="dialog" aria-modal="true" aria-label="隐患详情" @click.stop>
        <!-- ===== 标题栏：等级角标 + 标题 + 编号 + 状态 ===== -->
        <header class="hd__head">
          <div class="hd__head-lead">
            <ShieldAlert class="hd__head-icon" :size="22" :stroke-width="1.8" />
            <span class="hd__badge">{{ levelText }}</span>
            <h3 class="hd__title">{{ hazard.summary }}</h3>
            <span class="hd__code">{{ hazard.code }}</span>
            <span class="hd__status" :class="{ 'is-abnormal': isAbnormalStatus }">
              {{ statusText }}
            </span>
          </div>
          <button type="button" class="hd__close" title="关闭" aria-label="关闭" @click="close">
            <img :src="closeIcon" alt="" />
          </button>
        </header>

        <div class="hd__sep" />

        <!-- ===== 主体：左列（信息 + 时间线）/ 右列（描述整改 + 照片） ===== -->
        <div class="hd__body">
          <div class="hd__col hd__col--left">
            <!-- 隐患信息 -->
            <section class="hd__card">
              <div class="hd__card-head">
                <i class="hd__card-bar" />
                <span class="hd__card-title">隐患信息</span>
              </div>
              <div class="hd__fields">
                <div v-for="f in infoFields" :key="f.label" class="hd__row">
                  <span class="hd__label">{{ f.label }}</span>
                  <span class="hd__value" :class="{ 'is-abnormal': f.abnormal }">{{ f.value }}</span>
                </div>
              </div>
            </section>

            <!-- 流转时间线 -->
            <section class="hd__card hd__card--timeline">
              <div class="hd__card-head">
                <i class="hd__card-bar" />
                <span class="hd__card-title">流转时间线</span>
              </div>
              <div class="hd__timeline">
                <div v-for="(n, i) in hazard.timeline" :key="n.label + i" class="hd__tl">
                  <i class="hd__tl-line" />
                  <div class="hd__tl-item" :class="{ 'is-current': n.current }">
                    <div class="hd__tl-head">
                      <span class="hd__tl-label">{{ n.label }}</span>
                      <span class="hd__tl-operator">{{ n.operator }}</span>
                    </div>
                    <div class="hd__tl-time">
                      <span>开始 {{ n.startedAt }}</span>
                      <span v-if="n.finishedAt">完成 {{ n.finishedAt }}</span>
                      <span v-else class="hd__tl-pending">未完成</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div class="hd__col hd__col--right">
            <!-- 描述与整改 -->
            <section class="hd__card hd__card--stroke">
              <div class="hd__card-head">
                <i class="hd__card-bar" />
                <span class="hd__card-title">隐患描述与整改</span>
              </div>
              <div class="hd__blocks">
                <div class="hd__block">
                  <span class="hd__block-label">隐患描述</span>
                  <p class="hd__block-text">{{ hazard.description }}</p>
                </div>
                <div class="hd__block">
                  <span class="hd__block-label">整改措施</span>
                  <p class="hd__block-text">{{ hazard.rectification ?? '—' }}</p>
                </div>
                <div class="hd__block">
                  <span class="hd__block-label">验收意见</span>
                  <p class="hd__block-text">{{ hazard.acceptanceConclusion ?? '—' }}</p>
                </div>
              </div>
              <div class="hd__fields">
                <div class="hd__row">
                  <span class="hd__label">验收人</span>
                  <span class="hd__value">{{ hazard.acceptanceBy ?? '—' }}</span>
                </div>
                <div class="hd__row">
                  <span class="hd__label">闭环时间</span>
                  <span class="hd__value">{{ hazard.closedAt ?? '—' }}</span>
                </div>
              </div>
            </section>

            <!-- 现场照片 -->
            <section class="hd__card hd__card--stroke">
              <div class="hd__card-head">
                <i class="hd__card-bar" />
                <span class="hd__card-title">现场照片</span>
              </div>
              <div v-if="hazard.photos.length" class="hd__photos">
                <img v-for="p in hazard.photos" :key="p" class="hd__photo" :src="p" alt="现场照片" />
              </div>
              <div v-else class="hd__photo-empty">暂无现场照片</div>
            </section>
          </div>
        </div>
      </section>
    </div>
  </Transition>
</template>

<script setup lang="ts">
/**
 * 隐患详情浮层（只读）
 *
 * 版式与「实时警情弹窗」（common/BigscreenAlarmDialog.vue）同一套外壳：
 * 径向遮罩 + 居中弹窗 + 标题栏 + 分隔线 + 左右两列卡片。
 *
 * 只读，不做操作：大屏是值守视角，不是作业台 —— 核实 / 派单 / 销号
 * 留在后台隐患台账（当前后台详情页本身还是 M1-5 待实现的占位）。
 *
 * 字段与后台隐患台账对齐（src/types/hazard.ts 的 HazardDetail）：
 * 隐患信息 / 描述 / 整改措施 / 验收意见 / 验收人 / 闭环时间 / 照片 / 流转时间线。
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { ShieldAlert } from 'lucide-vue-next'
import { HAZARD_STATUS_LABEL, type BigscreenHazard } from './hazard-data'
import closeIcon from '@/assets/bigscreen/common/alarm-close.svg'

const props = defineProps<{
  /** 显隐 */
  modelValue: boolean
  /** 隐患记录；null 表示无数据（浮层不显示） */
  hazard: BigscreenHazard | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

function close() {
  emit('update:modelValue', false)
}

/** 等级文案 */
const levelText = computed(() => (props.hazard?.level === 'major' ? '重大' : '一般'))

/** 状态文案 */
const statusText = computed(() =>
  props.hazard ? HAZARD_STATUS_LABEL[props.hazard.status] : '',
)

/** 状态是否异常：超期未整改 / 已驳回走异常红 */
const isAbnormalStatus = computed(
  () => props.hazard?.status === 'overdue' || props.hazard?.status === 'rejected',
)

/** 隐患信息字段（挂牌与超期用异常红） */
const infoFields = computed(() => {
  const h = props.hazard
  if (!h) return []
  return [
    { label: '隐患编号', value: h.code },
    { label: '隐患类型', value: h.types.join('、') },
    { label: '发现时间', value: h.foundAt },
    { label: '隐患位置', value: h.location },
    { label: '上报人', value: h.reporter },
    { label: '上报来源', value: h.source },
    { label: '责任人', value: h.owner },
    { label: '整改期限', value: h.dueAt, abnormal: h.status === 'overdue' },
    { label: '是否挂牌', value: h.flagged ? '已挂牌' : '未挂牌', abnormal: h.flagged },
  ]
})

/** Esc 关闭 */
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.modelValue) {
    e.stopPropagation()
    close()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;
@use "../fire/fire-common.scss" as *;

/* ===== 遮罩 ===== */
.hd__mask {
  position: fixed;
  inset: 0;
  z-index: 10041;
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
.hd {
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

.hd-fade-enter-active,
.hd-fade-leave-active {
  transition: opacity 0.2s ease;
}

.hd-fade-enter-from,
.hd-fade-leave-to {
  opacity: 0;
}

/* ===== 标题栏 ===== */
.hd__head {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(16);
  padding: vh(16) vw(16);
  background: rgba(4, 21, 51, 0.9);
}

.hd__head-lead {
  display: flex;
  align-items: center;
  gap: vw(10);
  min-width: 0;
}

.hd__head-icon {
  flex-shrink: 0;
  color: var(--fire-text-title);
}

/* 等级角标：统一异常红（全页角标只留一个红） */
.hd__badge {
  @include fire-badge(255, 128, 128, 0.13, 0.16);
}

.hd__title {
  margin: 0;
  @include fire-label(16);
  font-weight: 700;
  color: var(--fire-text-hero);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hd__code {
  @include fire-sub(14);
  color: var(--fire-text-dim);
  white-space: nowrap;
}

.hd__status {
  @include fire-label(14);
  color: var(--fire-text-bright);
  white-space: nowrap;
}

.hd__status.is-abnormal {
  color: var(--fire-anomaly);
}

.hd__close {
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
.hd__sep {
  flex-shrink: 0;
  height: 1px;
  margin: 0 vw(20);
  background: rgba(120, 190, 255, 0.16);
}

/* ===== 主体 ===== */
.hd__body {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: stretch;
  gap: vw(12);
  padding: vh(16) vw(16);
  background: rgba(4, 21, 51, 0.9);
  overflow: auto;
}

.hd__col {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: vh(16);
}

/* ===== 卡片 ===== */
.hd__card {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: vh(10);
  padding: vh(12) vw(12);
  border-radius: vw(4);
  background: rgba(0, 44, 94, 0.72);
}

/* 带描边的两张卡：inset 阴影而不是 border —— border 会把卡片撑大 2px */
.hd__card--stroke {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
}

.hd__card-head {
  display: flex;
  align-items: center;
  gap: vw(8);
}

.hd__card-bar {
  width: vw(3);
  height: vh(11);
  border-radius: 1px;
  background: rgba(0, 152, 230, 0.65);
}

.hd__card-title {
  @include fire-label(15);
  color: var(--fire-text-title);
}

/* ===== 字段行 ===== */
.hd__fields {
  display: flex;
  flex-direction: column;
  gap: vh(7);
}

.hd__row {
  display: grid;
  grid-template-columns: vw(96) 1fr;
  gap: vw(8);
  align-items: baseline;
}

.hd__label {
  @include fire-sub(14);
  color: var(--fire-text-dim);
  white-space: nowrap;
}

.hd__value {
  @include fire-label(14);
  color: var(--fire-text-bright);
  word-break: break-all;
}

.hd__value.is-abnormal {
  color: var(--fire-anomaly);
}

/* ===== 描述 / 整改 / 验收 ===== */
.hd__blocks {
  display: flex;
  flex-direction: column;
  gap: vh(10);
}

.hd__block {
  display: flex;
  flex-direction: column;
  gap: vh(4);
}

.hd__block-label {
  @include fire-sub(14);
  color: var(--fire-text-dim);
}

.hd__block-text {
  margin: 0;
  @include fire-label(14);
  color: var(--fire-text-bright);
  line-height: 1.5;
}

/* ===== 流转时间线 ===== */
.hd__timeline {
  display: flex;
  flex-direction: column;
}

.hd__tl {
  position: relative;
  padding-left: vw(20);
  padding-bottom: vh(12);

  &:last-child {
    padding-bottom: 0;
  }
}

/* 竖线：最后一个节点不画到底 */
.hd__tl-line {
  position: absolute;
  left: vw(4);
  top: vh(10);
  bottom: 0;
  width: 1px;
  background: rgba(120, 190, 255, 0.22);
}

.hd__tl:last-child .hd__tl-line {
  display: none;
}

.hd__tl-item {
  position: relative;
}

/* 节点圆点 */
.hd__tl-item::before {
  content: '';
  position: absolute;
  left: vw(-19);
  top: vh(6);
  width: vw(9);
  height: vw(9);
  border-radius: 50%;
  border: 1px solid rgba(120, 190, 255, 0.5);
  background: #041533;
}

/* 当前节点：异常红实心 + 光晕 */
.hd__tl-item.is-current::before {
  border-color: var(--fire-anomaly);
  background: var(--fire-anomaly);
  box-shadow: 0 0 vw(8) rgba(255, 128, 128, 0.75);
}

.hd__tl-head {
  display: flex;
  align-items: baseline;
  gap: vw(10);
}

.hd__tl-label {
  @include fire-label(14);
  color: var(--fire-text-bright);
}

.hd__tl-item.is-current .hd__tl-label {
  color: var(--fire-anomaly);
}

.hd__tl-operator {
  @include fire-sub(14);
  color: var(--fire-text-dim);
}

.hd__tl-time {
  display: flex;
  align-items: baseline;
  gap: vw(14);
  margin-top: vh(3);
  @include fire-sub(14);
  color: var(--fire-text-dim);
  font-variant-numeric: tabular-nums;
}

/* 未完成的节点：红色提示 */
.hd__tl-pending {
  color: var(--fire-anomaly);
}

/* ===== 照片 ===== */
.hd__photos {
  display: flex;
  flex-wrap: wrap;
  gap: vw(10);
}

.hd__photo {
  width: vw(140);
  height: vw(100);
  object-fit: cover;
  border-radius: vw(4);
  border: 1px solid var(--fire-chip-border);
}

.hd__photo-empty {
  @include fire-sub(14);
  color: var(--fire-text-dim);
}
</style>
