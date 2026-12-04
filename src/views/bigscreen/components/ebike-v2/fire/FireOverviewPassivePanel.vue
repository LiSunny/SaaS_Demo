<template>
  <EbikeV2Card title="隐患排查治理">
    <div class="hz">
      <!-- ===== 汇总：两组并排（本月排查任务 / 未闭环隐患） ===== -->
      <div class="hz__sums">
        <div
          v-for="s in HAZARD_SUMMARIES"
          :key="s.key"
          class="hz__sum"
          role="button"
          tabindex="0"
          :aria-label="`${s.name} ${s.count}${s.unit}。${s.hint}。${sumEntryLabel(s.key)}`"
          :title="`${s.name} ${s.count}${s.unit}：${s.hint}。${sumEntryLabel(s.key)}`"
          @click="onSumClick(s.key)"
          @keyup.enter="onSumClick(s.key)"
          @keyup.space="onSumClick(s.key)"
        >
          <div class="hz__sum-head">
            <img class="hz__sum-icon" :src="SUM_ICONS[s.icon]" alt="" />
            <span class="hz__sum-name">{{ s.name }}</span>
          </div>

          <div class="hz__sum-num-row">
            <span class="hz__sum-num" :class="{ 'is-abnormal': s.tone === 'abnormal' }">{{ s.count }}</span>
            <span class="hz__sum-unit">{{ s.unit }}</span>
          </div>

          <div class="hz__sum-items">
            <span v-for="it in s.items" :key="it.label" class="hz__sum-item">
              <span class="hz__sum-tag">{{ it.label }}</span>
              <span class="hz__sum-ratio">{{ it.ratio.toFixed(1) }}%</span>
            </span>
          </div>
        </div>
      </div>

      <div class="hz__divider" />

      <!-- ===== 未闭环隐患：分区标题 + 更多入口 ===== -->
      <div class="hz__section">
        <span class="hz__section-title">未闭环隐患</span>
        <button
          type="button"
          class="hz__more"
          title="查看全部未闭环隐患"
          @click="emit('openHazards')"
        >
          更多 ›
        </button>
      </div>

      <!-- ===== 隐患列表：2 行式（等级角标 + 标题 + 时间 / 位置） =====
           整条可点：点开隐患详情浮层。交互规格与右上「实时警情监控」卡一致
           （role=button + tabindex + 标题做真按钮 + 回车/空格触发）。 -->
      <div class="hz__list">
        <div
          v-for="r in visibleRows"
          :key="r.key"
          class="hz__row"
          role="button"
          tabindex="0"
          :aria-label="`查看隐患详情：${LEVEL_LABEL[r.level]} ${r.title}`"
          @click="emit('hazardClick', r)"
          @keyup.enter="emit('hazardClick', r)"
          @keyup.space="emit('hazardClick', r)"
        >
          <div class="hz__row-head">
            <span class="hz__row-lead">
              <span class="hz__badge" :class="`hz__badge--${r.level}`">{{ LEVEL_LABEL[r.level] }}</span>
              <button type="button" class="hz__row-title" @click.stop="emit('hazardClick', r)">
                {{ r.title }}
              </button>
            </span>
            <span class="hz__row-time">{{ r.time }}</span>
          </div>
          <span class="hz__row-loc">{{ r.location }}</span>
        </div>
      </div>
    </div>
  </EbikeV2Card>
</template>

<script setup lang="ts">
/**
 * 消防总览 · 隐患排查治理
 *
 * 版式按 Figma 80:4501（林业大学 · 大屏右下列「隐患排查治理」卡，521.86×462）
 * 2026-12-03 更新后的新稿重做：
 *
 *   头部    复用 EbikeV2Card 的标题栏（BigscreenSectionTitle heavy）：
 *           渐变底 + 左上双斜杠 + 右上三斜纹 + #A2CAFF 斜黑体 900 20px
 *   汇总区  两块并排（间距 6px，各占一半）：
 *            16×16 图标（设计稿原图导出）+ 名称 + 28px 数值 + 「个」
 *            （设计稿名称右侧的 13×13 ⓘ 已按要求去掉，口径说明与入口说明
 *              合并进整块的 title / aria-label，悬停与读屏仍可拿到）
 *            数值渐变：本月排查任务 #A5CEFF→#D0E4FC
 *                     未闭环隐患 #FF8080→#FFB3B3（异常红，见 .is-abnormal）
 *            每块下排两个子项：48×18 定宽标签盒 + 14px 占比（行高 15.4px）
 *   分隔线  1px
 *   分区标题 蓝色竖条 + 「未闭环隐患」15px + 右对齐「更多 ›」13px
 *            （设计稿写「未闭环隐患（近 5 条）」，按用户要求去掉条数描述 ——
 *              文案说 5 条、实际只渲染 4 条会自相矛盾）
 *   列表    单容器（无底色、圆角 4、内距 4px 6px、行间距 8）
 *            每条 2 行：① 等级角标 + 隐患描述 + 右对齐完整时间戳 ② 位置
 *            行间 1px 虚线（#234972，2-2 虚线）
 *            行盒均分列表高度：标题与位置之间 8px，位置行离虚线 8.4px
 *
 * 数据口径：演示值（../hazard/hazard-data.ts），与本页其它三张卡同一口径。
 *   隐患台账（M1）虽有实装 store，但种子数据挂在 enterprise 1，
 *   本演示账号属 enterprise 2，取不到数；排查任务（M1-7）后台仍是占位页。
 *   所以本卡不接后台，改读大屏自有的「隐患表 + 排查任务表」——
 *   两块汇总的数字全部由表统计得出（任务数 / 完成 / 未完成、隐患数 / 一般 / 重大），
 *   百分比也是算出来的，没有手写值。口径与配比写在 hazard-data.ts 的注释里。
 *
 * 等级角标按等级分色（新稿）：一般 #92DBFF（中性蓝，非异常）/ 重大 #FF8080（异常红）。
 *   这与全大屏「异常红 + 正常中性蓝」的口径一致，没有引入绿 / 橙第三色。
 *
 * 与设计稿的有意偏离（三处，都是「跨卡一致」优先于「照抄单张稿」）：
 *   1. 「个」用 L2 #93AFCC 而非设计稿的 #8FB0D8：它与右上卡的「件」是
 *      同一个角色（核心数值后的单位），同页同角色必须同色。
 *   2. 异常数值渐变用 #FF8080→#FFB3B3 而非设计稿的 #FF6969→#FF9999 ——
 *      #FF8080 是全大屏统一的异常红令牌，右上卡的异常 KPI 同一份；
 *      设计稿的 #FF6969 压卡片底实测仅 4.63:1，勉强过 AA 底线。
 *   3. 角标描边 0.5px 而非设计稿的 1px：0.5px 是全大屏角标的统一写法，
 *      改单张卡的描边粗细会让它与同页其它角标看着不是一套。
 *
 * 列表只显示 4 条：设计稿同样是 4 条，卡内高度只够排 4 行
 * （第 5 条要 258px，列表可用 218px）。条数不再写进标题，
 * 标题只留「未闭环隐患」，避免文案与实际渲染条数对不上。
 *
 * 与设计稿的实测比对（1920×1080，卡内相对坐标，含 40px 标题栏）：
 *   设计稿那套内距在 462px 的卡里把 4 条挤到贴死（行盒 47.9 / 内容 47，
 *   余量 0.9px），现按「收窄容器底部边距」的思路把约 30px 让给列表：
 *   卡尺寸     522×462（设计稿 521.86×462）
 *   汇总块     起点 x=13 / 264（设计稿 14 / 264），各宽 245（设计稿 246）
 *               纵向 51~157.4（设计稿 62~156）
 *   名称行     62~78（设计稿 65~78）
 *   数值行     86.8~126.4，数值墨迹 94.8~117.8（设计稿 96~115.5）
 *   子项行     138~156（设计稿 138~150.5）
 *   分隔线     165.4（设计稿 176）
 *   分区标题   174.4~191.2（设计稿 185.7~202.5）
 *   列表       起点 199.2、高 253.7（设计稿 起点 214）
 *   行盒       55.4（设计稿 48.45）—— 4 条均分，每条比设计稿多 7px 余量
 *   行内       标题→位置 8px、位置行离虚线 8.4px（设计稿 6px / 更紧）
 *   行间视觉   23.8px（收窄前 18.4px）
 *   末条底     距卡片底 13px（设计稿约 21px）
 *   子项横向   完成 14~｜82.8% 64~102｜未完成 136.5~｜17.2% 186.5~222
 *               （设计稿 16~｜65~101.5｜138~｜185~222）
 */
import { computed } from 'vue'
import EbikeV2Card from '../EbikeV2Card.vue'
import {
  HAZARD_SUMMARIES,
  HAZARD_ROWS,
  type HazardLevelKey,
  type HazardRow,
} from '../hazard/hazard-data'
import sumTask from '@/assets/bigscreen/ebike-v2/fire/sum-task.png'
import sumHazard from '@/assets/bigscreen/ebike-v2/fire/sum-hazard.png'

/**
 * 卡片的下钻入口（三个，全部是页内浮层，不跳路由）
 *
 *   openTasks    点汇总块「本月排查任务」→ 排查任务浮层
 *   openHazards  点汇总块「未闭环隐患」/ 点「更多 ›」→ 未闭环隐患全量浮层
 *   hazardClick  点列表行 → 隐患详情浮层
 *
 * 浮层本体挂在总览页（EbikeMonitorV2），与警情弹窗同一层级。
 */
const emit = defineEmits<{
  openTasks: []
  openHazards: []
  hazardClick: [row: HazardRow]
}>()

/** 汇总图标：直接用设计稿原图导出，不自绘 */
const SUM_ICONS: Record<string, string> = {
  task: sumTask,
  hazard: sumHazard,
}

/** 等级角标文案 */
const LEVEL_LABEL: Record<HazardLevelKey, string> = {
  general: '一般',
  major: '重大',
}

/** 卡片可见条数：与设计稿一致（4 条）。卡内高度只够排 4 行 —— 第 5 条要 258px，列表可用 218px */
const VISIBLE_ROWS = 4
const visibleRows = computed(() => HAZARD_ROWS.slice(0, VISIBLE_ROWS))

/**
 * 汇总块的下钻落点说明
 *
 * 原来只挂在 ⓘ 图标的 <title> 上，去掉 ⓘ 后并进整块的 title / aria-label，
 * 口径说明（s.hint）与入口说明一起给出去，信息不丢。
 */
function sumEntryLabel(key: string): string {
  return key === 'task' ? '查看本月排查任务明细' : '查看未闭环隐患明细'
}

/** 点汇总块：按 key 分派到对应浮层 */
function onSumClick(key: string) {
  if (key === 'task') emit('openTasks')
  else emit('openHazards')
}
</script>

<style lang="scss" scoped>
@use "@/styles/function.scss" as *;
@use "./fire-common.scss" as *;

/* 卡片内容区：设计稿 #80:4514 / #80:4515 —— 内距 10px 12px，块间距 10px。
   下内距 20px（设计稿内层 #80:4515 固定高 389.16，撑不满卡片体，
   底部留出约 21px；这里用 20px 让列表下沿落在设计稿的 CSS 440 处）。
   右上「实时警情监控」那份没有这条 —— 它的设计稿列表底只留 11.5px，
   两张卡的设计本来就不一样，不要互抄。 */
/* 卡片内容区。
 *
 * 内距与块间距都比设计稿收了一档（设计稿 #80:4514 / #80:4515：
 * 内距 10px 12px、块间距 10px、下内距 20px）—— 设计稿那套在 462px 高的卡里
 * 把 4 条记录挤到几乎贴死：行盒 47.9px、内容需求 47px，余量只剩 0.9px，
 * 标题贴着位置行、位置行贴着虚线。
 *
 * 现在把省下的约 30px 全给列表：
 *   块间距   10 → 8px      省 6px
 *   下内距   20 → 8px      省 12px
 *   指标块内距 12 → 8px    省 8px（汇总区两块同步收）
 *   列表内距  6 → 4px      省 4px
 * 列表可用区 215.7 → 245.7px，4 条记录每条分到 55.4px（原来 47.9px），
 * 余量 9.8px，位置行不再压着虚线。
 *
 * 底部内距收到 8px 后列表下沿离卡片底只剩 8px —— 卡片是玻璃底，
 * 底下是三维模型，留太厚反而像没排满。
 */
.hz {
  @include fire-panel;
  gap: vh(8);
  padding: vh(10) vw(12) vh(8);
}

/* ===== 汇总：两块并排 ===== */
.hz__sums {
  display: flex;
  gap: vw(6);
  align-items: stretch;
  flex-shrink: 0;
}

/* 单个指标块：块间距 8px（设计稿 EL-abf40868，无底色）
   内距 8px 2px —— 设计稿 12px，省下的 4px 给下方列表（见 .hz 的说明）。
   整块可点：点「本月排查任务」进任务浮层、点「未闭环隐患」进隐患浮层。
   入口提示用 hover 底色 + focus 框，不新增图标、不改版式。 */
.hz__sum {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: vh(8);
  padding: vh(8) vw(2);
  /* 设计稿给的是 10px 圆角，但该块无底色无描边，圆角不产生可见效果，
     仍按设计稿写上，后续给汇总块加底色时形状已经对 */
  border-radius: vw(10);
  cursor: pointer;
  transition: background 0.18s;
}

.hz__sum:hover {
  background: rgba(0, 84, 160, 0.18);
}

.hz__sum:focus-visible {
  outline: 1px solid rgba(96, 200, 255, 0.6);
  outline-offset: -1px;
}

/* 指标名行：图标 + 名称（间距 4px）
   设计稿名称右侧有个 13×13 的 ⓘ 说明图标，按要求已去掉：
   口径说明（hint）与入口说明（sumEntryLabel）合并进整块的
   title / aria-label —— 悬停与读屏都还在，版式不新增元素。 */
.hz__sum-head {
  display: flex;
  align-items: center;
  gap: vw(4);
  min-width: 0;
}

/* 汇总图标：设计稿 16×16 原图导出 */
.hz__sum-icon {
  flex-shrink: 0;
  width: vw(16);
  height: vw(16);
  object-fit: contain;
  display: block;
}

.hz__sum-name {
  @include fire-label(15);
  color: var(--fire-text-title);
  line-height: 1.12;
  white-space: nowrap;
}

/* 数值行：28px 渐变数值 + 「个」 */
.hz__sum-num-row {
  display: flex;
  align-items: baseline;
  gap: vw(8);
}

/**
 * 核心数值：28px 纵向渐变。
 * 声明色保留在 L0 白（脚本按声明色量对比度），视觉上叠一层渐变。
 * 行高 1.4143 = 设计稿 39.6px —— 行高决定块高，改它会让下方分隔线偏离设计稿。
 */
.hz__sum-num {
  @include fire-value(28);
  line-height: 1.4143;
  background: linear-gradient(180deg, #a5ceff 0%, #d0e4fc 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  font-variant-numeric: tabular-nums;
}

/**
 * 异常数值：「未闭环隐患」是异常计数，改用本页统一异常红渐变。
 *
 * 设计稿这一块是红渐变（#E5523F→#FF8080），实测 PNG 确认渐变方向为
 * 180deg（上深下浅）。暗端沿用 #FF8080 而非设计稿的 #E5523F ——
 * #E5523F 在卡片底色上实测仅 3.73:1，达不到 4.5:1 的 AA 底线；
 * 亮端 #FFB3B3 与右上卡异常 KPI 是同一份，两张卡的异常数值同色。
 *
 * 用 background-image 而不是 background：后者会把 background-clip 重置回
 * border-box，渐变铺满数字盒子，文字被 fill-color: transparent 吃掉。
 */
.hz__sum-num.is-abnormal {
  color: var(--fire-anomaly);
  background-image: linear-gradient(180deg, #ff8080 0%, #ffb3b3 100%);
}

/* 单位「个」：L2，与右上卡的「件」同角色同色 */
.hz__sum-unit {
  @include fire-label(16);
  font-weight: 700;
  color: var(--fire-text-label);
  flex-shrink: 0;
}

/* 子项行：两组并排（间距 4px），组内 标签 + 占比（间距 2px） */
.hz__sum-items {
  display: flex;
  gap: vw(4);
}

.hz__sum-item {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: vw(2);
}

/**
 * 标签：48×18 定宽盒，文字左对齐（设计稿 layout_c9411501）。
 * 用行高撑出 18px 的行盒，基线与同组的百分比自然对齐。
 *
 * 宽度用 min-width 而不是 width：设计稿的 48px 是按 1920 基准给的，
 * 而标签文字是 15px 固定字号（全大屏字号下限 14px，不随视口缩）。
 * 视口窄于 1920 时 vw(48) 会缩到 36px，「未完成」三个字放不下，
 * 文字会溢出盒子压到右侧百分比上（实测 1443 宽下「未完成17.2%」糊成一片）。
 * min-width 让盒子在放不下时自己撑到文字宽度，1920 下仍然是 48px。
 */
.hz__sum-tag {
  flex-shrink: 0;
  min-width: vw(48);
  line-height: vh(18);
  @include fire-label(15);
  /* 设计稿 #88A8CA：比 L2 标签色暗半档，与紧挨着的百分比拉开层次 */
  color: var(--fire-text-tag);
  white-space: nowrap;
}

.hz__sum-ratio {
  @include fire-label(14);
  font-family: 'Douyin Sans', 'Alibaba PuHuiTi', sans-serif;
  font-weight: 700;
  color: var(--fire-text-label);
  /* 行高 1.1 = 设计稿 15.4px（占比文字比标签盒矮，靠基线对齐） */
  line-height: 1.1;
  white-space: nowrap;
}

.hz__divider {
  @include fire-divider;
}

/* ===== 分区标题 + 更多入口 ===== */
.hz__section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: vw(8);
  flex-shrink: 0;
}

.hz__section-title {
  @include fire-section-title(15);
  /* 行高 1.12 = 设计稿 16.8px（style_baa99601），直接决定下方列表的落点 */
  line-height: 1.12;

  /* 设计稿竖条圆角 3px（3px 宽 → 圆头） */
  &::before {
    border-radius: 3px;
  }
}

/* 「更多 ›」：设计稿 #92DBFF，是可点入口，不占用文字色阶。
   字号 13px（设计稿 #80:4572 的 13px）—— 全大屏字号下限 10px，
   这里按设计稿走，不再抬到 14px。
   行高写死 1.2（16.8px）：不写的话默认 normal 会撑到 20px，
   把下面的列表整体压低 3px（设计稿列表起点 213.4）。 */
.hz__more {
  font-family: 'PingFang SC', 'Alibaba PuHuiTi', sans-serif;
  font-size: clamp(13px, calc(13 * var(--min-scale)), 13px);
  line-height: 1.2;
  color: #92dbff;
  white-space: nowrap;
  flex-shrink: 0;
  /* 复位浏览器默认按钮外观（原来是 span，改成 button 后要清掉） */
  padding: 0 vw(4);
  border: 0;
  background: transparent;
  cursor: pointer;
  border-radius: vw(4);
  transition: background 0.18s;
}

.hz__more:hover {
  background: rgba(0, 84, 160, 0.18);
}

.hz__more:focus-visible {
  outline: 1px solid rgba(96, 200, 255, 0.6);
  outline-offset: 1px;
}

/* ===== 隐患列表：单容器（设计稿 #80:4573） =====
   设计稿该容器 fills 为空 —— 列表不另铺一层底，靠行间 1px 虚线
   （#234972，2-2 虚线）与卡片玻璃底分隔。
   内距 4px 6px（设计稿 6px 四边，上下各收 2px 给行）、行间距 8。 */
.hz__list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: vh(8);
  padding: vh(4) vw(6);
  border-radius: vw(4);
  overflow: hidden;
}

/* 每条 2 行；行间虚线（设计稿 1px #234972，2-2 虚线）。
   flex:1 让 4 条均分列表高度 —— 大屏放大后列表容器变高，行不跟着撑开会
   在容器底部留一条空带。

   行内距对齐设计稿 EL-b1a548a3：上下 4px、标题与位置之间 8px
   （设计稿 6px，收一档后的列表有余量，正好用在这一处）。 */
.hz__row {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: vh(8);
  padding: vh(4) 0;
  border-bottom: 1px dashed #234972;
  /* 可点：点开隐患详情浮层 */
  cursor: pointer;
  transition: background 0.18s;
}

.hz__row:hover {
  background: rgba(0, 84, 160, 0.18);
}

.hz__row:focus-visible {
  outline: 1px solid rgba(96, 200, 255, 0.6);
  outline-offset: -1px;
}

.hz__row-head,
.hz__row-loc {
  flex-shrink: 0;
}

.hz__row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  /* 设计稿 EL-662650c3：左组与时间戳间距 16px */
  gap: vw(16);
  min-width: 0;
}

/* 左侧组（等级角标 + 隐患描述）：设计稿 EL-a202b2a8 间距 12px，
   组撑开占满剩余宽度，时间戳靠右（EL-662650c3 间距 16px）。 */
.hz__row-lead {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: vw(12);
  min-width: 0;
}

/* 等级角标：内距 2px 6px、圆角 4、1px 同色描边（设计稿 #80:4577 / #80:4585）
   底色分两层：先一层深蓝压住底色，再叠语义色径向渐变。
   只叠渐变的话，角标字压在自己那层浅色上实测不足 4.5:1。
   按等级分色：一般 = 中性蓝（非异常，不加深蓝垫，蓝字压浅蓝底已过 4.5:1），
   重大 = 异常红（加深蓝垫，红字压浅红底只有 4.31:1）。
   两色仍是「异常红 + 中性蓝」，没有第三个语义色。 */
.hz__badge {
  @include fire-badge(255, 128, 128, 0.16, 0.2, 2);
}

.hz__badge--general {
  @include fire-badge(146, 219, 255, 0.13, 0.16, 2, false);
}

/* 隐患描述：设计稿 #96BEE9，与 L2 标签色（#93afcc）几乎同值，走同一枚令牌 */
.hz__row-title {
  @include fire-label(13);
  color: var(--fire-text-label);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  /* 标题做成按钮（整行可点的键盘入口）：复位浏览器默认按钮外观 */
  padding: 0;
  border: 0;
  background: transparent;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

/* 时间戳：设计稿 #789ABF（--fire-text-meta） */
.hz__row-time {
  @include fire-sub(13);
  color: var(--fire-text-meta);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* 位置：行内辅助信息，比标题弱一级（设计稿同为 #789ABF） */
.hz__row-loc {
  @include fire-sub(13);
  color: var(--fire-text-meta);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
