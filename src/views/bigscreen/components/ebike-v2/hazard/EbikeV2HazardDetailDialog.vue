<template>
  <Transition name="hd-slide">
    <div v-if="modelValue && hazard" class="hd__mask" @click.self="close">
      <aside class="hd" role="dialog" aria-modal="true" aria-label="隐患详情" @click.stop>
        <!-- ===== 顶栏：返回隐患列表 + 上一条 / 下一条（设计稿 #248:6616） =====
             关闭入口只留「返回隐患列表」与 Esc / 点遮罩，不再放 ✕ ——
             值守场景下抽屉是逐条翻看的，切换比关闭更常用。 -->
        <header class="hd__top">
          <button type="button" class="hd__back" @click="back">← 返回隐患列表</button>
          <div class="hd__switch">
            <button
              type="button"
              class="hd__switch-btn"
              :disabled="!prevHazard"
              :title="prevHazard ? `上一条：${prevHazard.summary}` : '已经是第一条'"
              @click="select(prevHazard)"
            >
              上一条
            </button>
            <button
              type="button"
              class="hd__switch-btn"
              :disabled="!nextHazard"
              :title="nextHazard ? `下一条：${nextHazard.summary}` : '已经是最后一条'"
              @click="select(nextHazard)"
            >
              下一条
            </button>
          </div>
        </header>

        <div ref="bodyRef" class="hd__body">
          <!-- ===== 标题行：状态标签 + 隐患标题 + 超期角标（设计稿 #248:6625） ===== -->
          <div class="hd__title-row">
            <div class="hd__title-lead">
              <span class="hd__status">
                <i class="hd__status-dot" />
                {{ statusText }}
              </span>
              <h3 class="hd__title">{{ hazard.summary }}</h3>
            </div>
            <span v-if="showOverdueTag" class="hd__overdue">
              <img class="hd__overdue-icon" :src="overdueIcon" alt="" />
              超期未整改
            </span>
          </div>

          <!-- ===== 隐患详情：两行三列（设计稿 #248:6909） ===== -->
          <section class="hd__sec">
            <h4 class="hd__sec-title">隐患详情</h4>
            <div class="hd__grid">
              <div v-for="f in infoFields" :key="f.label" class="hd__cell">
                <span class="hd__cell-label">{{ f.label }}</span>
                <span class="hd__cell-value" :class="{ 'is-major': f.major }">{{ f.value }}</span>
              </div>
            </div>
          </section>

          <!-- ===== 整改详情：信息卡 + 整改前后照片（设计稿 #248:7018） ===== -->
          <section class="hd__sec">
            <h4 class="hd__sec-title">整改详情</h4>

            <div class="hd__rect">
              <div class="hd__grid hd__grid--two">
                <div class="hd__cell">
                  <span class="hd__cell-label">整改责任人</span>
                  <span class="hd__cell-value">{{ hazard.owner }}</span>
                </div>
                <div class="hd__cell">
                  <span class="hd__cell-label">整改倒计时</span>
                  <span class="hd__cell-value" :class="{ 'is-major': countdown.overdue }">
                    {{ countdown.text }}
                  </span>
                </div>
              </div>
              <div class="hd__cell">
                <span class="hd__cell-label">验收结论</span>
                <span class="hd__cell-value">{{ hazard.acceptanceConclusion ?? '----' }}</span>
              </div>
            </div>

            <div class="hd__photos">
              <figure class="hd__photo">
                <span class="hd__photo-tag">整改前</span>
                <img
                  v-if="hazard.beforePhoto"
                  class="hd__photo-img"
                  :src="hazard.beforePhoto"
                  alt="整改前现场照片"
                />
                <div v-else class="hd__photo-empty">
                  <span>整改前照片待上传</span>
                </div>
                <figcaption v-if="hazard.beforePhoto && hazard.beforePhotoNote" class="hd__photo-note">
                  {{ hazard.beforePhotoNote }}
                </figcaption>
              </figure>

              <figure class="hd__photo hd__photo--after">
                <span class="hd__photo-tag">整改后</span>
                <img
                  v-if="hazard.afterPhoto"
                  class="hd__photo-img"
                  :src="hazard.afterPhoto"
                  alt="整改后现场照片"
                />
                <div v-else class="hd__photo-empty">
                  <span>整改后照片待上传</span>
                </div>
                <figcaption v-if="hazard.afterPhoto && hazard.afterPhotoNote" class="hd__photo-note">
                  {{ hazard.afterPhotoNote }}
                </figcaption>
              </figure>
            </div>
          </section>

          <!-- ===== 整改时间线（设计稿 #248:6697） ===== -->
          <section class="hd__sec">
            <h4 class="hd__sec-title">整改时间线</h4>
            <div class="hd__timeline" :class="{ 'is-single': hazard.timeline.length < 2 }">
              <div
                v-for="(n, i) in hazard.timeline"
                :key="n.label + i"
                class="hd__node"
                :class="{ 'is-current': n.current }"
              >
                <div class="hd__node-meta">
                  <span class="hd__meta">
                    <em class="hd__meta-label">开始</em>
                    <span class="hd__meta-value">{{ n.startedAt }}</span>
                  </span>
                  <span class="hd__meta">
                    <em class="hd__meta-label">完成</em>
                    <span class="hd__meta-value">{{ n.finishedAt ?? '未完成' }}</span>
                  </span>
                  <span class="hd__meta">
                    <em class="hd__meta-label">操作人</em>
                    <span class="hd__meta-value">{{ n.operator }}</span>
                  </span>
                </div>
                <div class="hd__node-title">{{ n.label }}</div>
                <div class="hd__node-detail">
                  <template v-for="(part, pi) in detailParts(n)" :key="pi">
                    <span v-if="part.chip" class="hd__chip">{{ part.text }}</span>
                    <span v-else>{{ part.text }}</span>
                  </template>
                </div>
                <i class="hd__node-dot">
                  <img v-if="!n.current" class="hd__node-check" :src="checkIcon" alt="" />
                </i>
              </div>
            </div>
          </section>
        </div>
      </aside>
    </div>
  </Transition>
</template>

<script setup lang="ts">
/**
 * 隐患详情抽屉（只读）
 *
 * 版式照 Figma「林业大学」节点 248:6615「隐患详情抽屉页」：
 * 720 宽右侧抽屉 → 返回栏 → 状态标签 + 标题 + 超期角标 → 隐患详情（两行三列）
 * → 整改详情（信息卡 + 整改前后照片）→ 整改时间线。
 *
 * 顶栏在设计稿基础上按 2026-12-04 的批注调整：去掉关闭 ✕，换成
 * 「上一条 / 下一条」—— 值守逐条翻看隐患，切换比关闭更常用；
 * 关闭仍走「返回隐患列表」、Esc 与点遮罩。
 *
 * 只读，不做操作：大屏是值守视角，不是作业台 —— 核实 / 派单 / 销号
 * 留在后台隐患台账。
 *
 * 数据来自 `hazard-data.ts` 的 `BigscreenHazard`，字段与设计稿一一对应；
 * 设计稿不展示的字段不在类型里，也不在这里兜底造数据。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  HAZARDS,
  HAZARD_STATUS_LABEL,
  isOpenHazard,
  isOverdueHazard,
  rectifyCountdown,
  type BigscreenHazard,
  type HazardTimelineNode,
} from './hazard-data'
import overdueIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-detail-overdue.svg'
import checkIcon from '@/assets/bigscreen/ebike-v2/hazard/hazard-detail-check.svg'

const props = defineProps<{
  /** 显隐 */
  modelValue: boolean
  /** 隐患记录；null 表示无数据（抽屉不显示） */
  hazard: BigscreenHazard | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  /** 点「返回隐患列表」：由父级重新打开未闭环隐患列表 */
  back: []
  /** 点「上一条 / 下一条」：切换到相邻隐患（传 key，由父级决定怎么存） */
  select: [key: string]
}>()

function close() {
  emit('update:modelValue', false)
}

function back() {
  emit('back')
}

function select(h: BigscreenHazard | null) {
  if (h) emit('select', h.key)
}

/**
 * 上一条 / 下一条：在未闭环隐患里按列表顺序取相邻项。
 *
 * 顺序与「未闭环隐患」列表浮层一致（同一个 `HAZARDS` 过滤出未闭环，
 * 数组本身按发现时间倒序），所以在抽屉里翻到的顺序就是列表里看到的顺序。
 */
const openHazards = HAZARDS.filter(isOpenHazard)
const currentIndex = computed(() => openHazards.findIndex((h) => h.key === props.hazard?.key))
const prevHazard = computed(() =>
  currentIndex.value > 0 ? openHazards[currentIndex.value - 1] : null,
)
const nextHazard = computed(() =>
  currentIndex.value >= 0 && currentIndex.value < openHazards.length - 1
    ? openHazards[currentIndex.value + 1]
    : null,
)

/** 切换隐患后回到顶部：翻到下一条时不该停在上一条的滚动位置 */
const bodyRef = ref<HTMLElement | null>(null)
watch(
  () => props.hazard?.key,
  () => {
    if (bodyRef.value) bodyRef.value.scrollTop = 0
  },
)

/** 状态文案（与列表浮层的「整改状态」列同一份口径） */
const statusText = computed(() => (props.hazard ? HAZARD_STATUS_LABEL[props.hazard.status] : ''))

/** 整改倒计时：已超期 N 天 / 剩余 N 天 / 今日到期 / 已完成整改 / — */
const countdown = computed(() =>
  props.hazard ? rectifyCountdown(props.hazard) : { text: '—', overdue: false },
)

/**
 * 超期角标：倒计时已超期就挂；状态本身已经是「超期未整改」时不再重复挂一枚。
 */
const showOverdueTag = computed(
  () => !!props.hazard && props.hazard.status !== 'overdue' && isOverdueHazard(props.hazard),
)

/**
 * 隐患详情六格（设计稿两行三列）。
 *
 * 设计稿第二行中间那格是「隐患位置」的重复（组件模板复用留下的），
 * 这里放真正缺的「隐患类型」—— 版式照设计稿，字段不照抄它的重复。
 */
const infoFields = computed(() => {
  const h = props.hazard
  if (!h) return []
  return [
    { label: '隐患编号', value: h.code, major: false },
    { label: '隐患位置', value: h.location, major: false },
    { label: '隐患等级', value: h.level === 'major' ? '重大隐患' : '一般隐患', major: h.level === 'major' },
    { label: '上报人', value: h.reporter, major: false },
    { label: '隐患类型', value: h.types.join('、'), major: false },
    { label: '发现时间', value: h.foundAt, major: false },
  ]
})

/** 节点说明按高亮人名切成三段：前文 + 胶囊 + 后文 */
function detailParts(n: HazardTimelineNode): Array<{ text: string; chip?: boolean }> {
  if (!n.assignee) return [{ text: n.detail }]
  const at = n.detail.indexOf(n.assignee)
  if (at < 0) return [{ text: n.detail }]
  return [
    { text: n.detail.slice(0, at) },
    { text: n.assignee, chip: true },
    { text: n.detail.slice(at + n.assignee.length) },
  ]
}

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

/**
 * 设计稿字号 → 与全屏同口径的缩放字号（下限 10px，与列表浮层一致）。
 * 模板里用不了 SCSS 的 vw()，这里统一走 var(--min-scale)。
 */
@function hd-size($size) {
  @return clamp(10px, calc(#{$size} * var(--min-scale)), #{$size}px);
}

/* ===== 遮罩 ===== */
.hd__mask {
  position: fixed;
  inset: 0;
  z-index: 10041;
  display: flex;
  justify-content: flex-end;
  background: radial-gradient(circle at 50% 50%, rgba(0, 13, 52, 0.21) 0%, rgba(0, 13, 52, 0.52) 100%);
}

/* ===== 抽屉本体（设计稿 #248:6615：720 宽、底 #001E4A、描边、左向投影） ===== */
.hd {
  width: vw(720);
  max-width: 100vw;
  height: 100%;
  display: flex;
  flex-direction: column;
  border-left: 1px solid rgba(120, 190, 255, 0.22);
  background: #001e4a;
  box-shadow: vw(-18) 0 vw(44) rgba(16, 36, 58, 0.24);
  font-family: 'Alibaba PuHuiTi', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.hd-slide-enter-active,
.hd-slide-leave-active {
  transition: transform 0.24s ease, opacity 0.24s ease;
}

.hd-slide-enter-from,
.hd-slide-leave-to {
  opacity: 0;

  .hd {
    transform: translateX(4%);
  }
}

/* ===== 顶栏（设计稿 #248:6616：内距 18/24、底 rgba(0,44,94,.9)、下描边） ===== */
.hd__top {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: vh(18) vw(24);
  background: rgba(0, 44, 94, 0.9);
  border-bottom: 1px solid rgba(120, 190, 255, 0.22);
}

.hd__back {
  padding: 0;
  border: 0;
  background: transparent;
  font-family: inherit;
  font-size: hd-size(14);
  font-weight: 500;
  line-height: 1.6;
  letter-spacing: -0.0107em;
  color: #a9c9ea;
  cursor: pointer;
  transition: color 0.18s;

  &:hover {
    color: #f2fbff;
  }
}

/* 上一条 / 下一条：与「返回隐患列表」同一档字号与色，描边用抽屉自身的浅蓝线 */
.hd__switch {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: vw(8);
}

.hd__switch-btn {
  padding: vw(3) vw(10);
  border: 1px solid rgba(120, 190, 255, 0.22);
  border-radius: vw(4);
  background: transparent;
  font-family: inherit;
  font-size: hd-size(14);
  font-weight: 500;
  line-height: 1.6;
  color: #a9c9ea;
  cursor: pointer;
  transition: color 0.18s, border-color 0.18s, background 0.18s;

  &:hover:not(:disabled) {
    border-color: rgba(120, 190, 255, 0.5);
    background: rgba(120, 190, 255, 0.1);
    color: #f2fbff;
  }

  /* 首条 / 末条：置灰不可点，不静默无响应 */
  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
}

/* ===== 主体（设计稿 #248:6624：内距 20/24、间距 16） ===== */
.hd__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: vh(16);
  padding: vh(20) vw(24);
  overflow-y: auto;
}

/* ===== 标题行（设计稿 #248:6625：高 48） ===== */
.hd__title-row {
  flex-shrink: 0;
  min-height: vh(48);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(26);
}

.hd__title-lead {
  display: flex;
  align-items: center;
  gap: vw(10);
  min-width: 0;
}

/* 状态标签：蓝点 + 蓝字 + 浅描边（设计稿 tag/small #248:6793） */
.hd__status {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: vw(8);
  padding: vw(2) vw(6);
  border: 1px solid #ddedff;
  border-radius: vw(4);
  font-size: hd-size(12);
  line-height: 1.6;
  color: #3678e3;
  white-space: nowrap;
}

.hd__status-dot {
  width: vw(12);
  height: vw(12);
  border-radius: 50%;
  background: #3678e3;
}

.hd__title {
  margin: 0;
  font-size: hd-size(16);
  font-weight: 700;
  line-height: 1.2;
  color: #f2fbff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 超期角标：异常红（设计稿 #248:6632） */
.hd__overdue {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: vw(6);
  padding: vw(2) vw(6);
  border: 1px solid var(--fire-anomaly, #ff8080);
  border-radius: vw(3.36);
  background: radial-gradient(
    circle at 50% 50%,
    rgba(255, 128, 128, 0.16) 0%,
    rgba(255, 128, 128, 0.2) 68%,
    rgba(255, 128, 128, 0.16) 100%
  );
  font-size: hd-size(12);
  line-height: 1.2;
  letter-spacing: 0.0833em;
  color: var(--fire-anomaly, #ff8080);
  white-space: nowrap;
}

.hd__overdue-icon {
  width: vw(14);
  height: vw(14);
  display: block;
}

/* ===== 分区 ===== */
.hd__sec {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: vh(16);
}

.hd__sec-title {
  margin: 0;
  font-size: hd-size(14);
  font-weight: 400;
  line-height: 1.6;
  letter-spacing: -0.0107em;
  color: #a9c9ea;
}

/* ===== 字段格（设计稿 EL-81e9eac5：标签 + 值，高 44） ===== */
.hd__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: vh(12) vw(12);
}

.hd__grid--two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.hd__cell {
  min-width: 0;
  min-height: vh(44);
  display: flex;
  flex-direction: column;
  gap: vw(2);
}

.hd__cell-label {
  font-size: hd-size(12);
  line-height: 1.6;
  color: #789abf;
  white-space: nowrap;
}

.hd__cell-value {
  font-size: hd-size(14);
  line-height: 1.2;
  color: #f2fbff;
  word-break: break-all;
}

/* 重大隐患 / 已超期：设计稿的等级红 */
.hd__cell-value.is-major {
  color: #e5523f;
}

/* ===== 整改详情卡（设计稿 #248:6670：底 #002C5E、描边 #004671、圆角 10、内距 12） ===== */
.hd__rect {
  display: flex;
  flex-direction: column;
  gap: vh(8);
  padding: vw(12);
  border: 1px solid #004671;
  border-radius: vw(10);
  background: #002c5e;
}

/* ===== 整改前后照片（设计稿 #248:6682） ===== */
.hd__photos {
  display: flex;
  gap: vw(12);
}

.hd__photo {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: vw(206);
  margin: 0;
  border: 1px solid #004671;
  border-radius: vw(8);
  background: #2a2f38;
  overflow: hidden;
}

.hd__photo--after {
  background: #012552;
}

.hd__photo-img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

/* 照片空态：与设计稿「整改后照片待上传」同款深底占位 */
.hd__photo-empty {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #081c34;
  font-size: hd-size(12);
  line-height: 1.6;
  color: #9aa3af;
  opacity: 0.8;
}

/* 左上角「整改前 / 整改后」标签（设计稿 #248:6687） */
.hd__photo-tag {
  position: absolute;
  top: vw(9);
  left: vw(9);
  z-index: 1;
  padding: vw(2) vw(8);
  border-radius: vw(4);
  background: rgba(0, 0, 0, 0.6);
  font-size: hd-size(11);
  line-height: 1.6;
  letter-spacing: 0.0059em;
  color: #ffffff;
}

/* 底部说明条（设计稿 #248:6685「现场原状」） */
.hd__photo-note {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: vw(5) vw(10);
  background: rgba(0, 0, 0, 0.6);
  font-size: hd-size(11);
  line-height: 1.6;
  letter-spacing: 0.0059em;
  color: #ffffff;
}

/* ===== 整改时间线（设计稿 #248:6697：左内距 24、竖线 2px #00346E） ===== */
.hd__timeline {
  position: relative;
  display: flex;
  flex-direction: column;
  padding-left: vw(24);
}

/* 竖线：从首节点圆点中心贯穿到容器底（设计稿 y=14 起） */
.hd__timeline::before {
  content: '';
  position: absolute;
  left: vw(7);
  top: vw(14);
  bottom: 0;
  width: vw(2);
  background: #00346e;
}

/* 只有一个节点时不画竖线：没有"流转"，挂一根空线会误导 */
.hd__timeline.is-single::before {
  display: none;
}

.hd__node {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: vw(4);
  padding-bottom: vh(20);

  &:last-child {
    padding-bottom: 0;
  }
}

/* 节点圆点：完成 = 绿底白边 + 对勾；当前 = 蓝底 + 外光晕（设计稿 #248:6700 / #248:7078） */
.hd__node-dot {
  position: absolute;
  left: vw(-23);
  top: vw(4);
  width: vw(14);
  height: vw(14);
  display: flex;
  align-items: center;
  justify-content: center;
  border: vw(2) solid #ffffff;
  border-radius: 50%;
  background: #1f9d55;
  box-shadow: 0 0 0 vw(1) rgba(31, 157, 85, 0.4);
}

.hd__node.is-current .hd__node-dot {
  background: #0088ca;
  box-shadow: 0 0 0 vw(2.68) rgba(0, 136, 202, 0.4);
}

.hd__node-check {
  width: vw(9);
  height: vw(9);
  display: block;
}

/* 节点元信息行：开始 / 完成 / 操作人 */
.hd__node-meta {
  display: flex;
  align-items: center;
  gap: vw(16);
  min-height: vh(19);
}

.hd__meta {
  display: inline-flex;
  align-items: center;
  gap: vw(4);
  white-space: nowrap;
}

.hd__meta-label {
  font-style: normal;
  font-size: hd-size(12);
  line-height: 1.6;
  color: #789abf;
}

.hd__meta-value {
  font-size: hd-size(12);
  font-weight: 500;
  line-height: 1.6;
  color: #a9c9ea;
  font-variant-numeric: tabular-nums;
}

.hd__node-title {
  font-size: hd-size(14);
  line-height: 1.6;
  letter-spacing: -0.0107em;
  color: #d4e3ff;
}

.hd__node-detail {
  font-size: hd-size(13);
  line-height: 1.5;
  letter-spacing: -0.0059em;
  color: #96bee9;
}

/* 说明里被指派人的深底胶囊（设计稿 #248:7047） */
.hd__chip {
  display: inline-block;
  margin: 0 vw(2);
  padding: 0 vw(4);
  border-radius: vw(6);
  background: #0c3464;
  font-size: hd-size(12);
  line-height: 1.6;
  letter-spacing: -0.0063em;
  color: #96bee9;
}
</style>
