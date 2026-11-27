<template>
  <div class="alarm-detail" :class="{ 'is-narrow': isNarrow }">
    <!-- 顶部：返回 -->
    <div class="ad-top">
      <button class="ad-back" type="button" @click="goBack">
        <ChevronLeft :size="18" />
        <span>返回</span>
      </button>
      <span class="ad-top__title">告警详情</span>
    </div>

    <div v-loading="loading" class="ad-body">
      <template v-if="alarm">
        <!-- 概览 -->
        <div class="ad-hero">
          <div class="ad-hero__point">{{ alarm.point }}</div>
          <div class="ad-hero__tags">
            <span class="lv" :class="alarmLevelClass(alarm.level)">{{ alarm.level }}</span>
            <span class="m-tag">{{ alarm.type }}</span>
            <span class="m-tag">{{ alarm.status }}</span>
          </div>
        </div>

        <!-- 告警信息 -->
        <section class="ad-card">
          <h3 class="ad-card__title">告警信息</h3>
          <div class="ad-rows">
            <div class="ad-row">
              <span class="ad-k">点位</span>
              <span class="ad-v">{{ alarm.point || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">类型</span>
              <span class="ad-v">{{ alarm.type || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">等级</span>
              <span class="ad-v">{{ alarm.level || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">状态</span>
              <span class="ad-v">{{ alarm.status || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">发生时间</span>
              <span class="ad-v">{{ fmtTime(alarm.occurredAt, false, true) }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">录入时间</span>
              <span class="ad-v">{{ fmtTime(alarm.createdAt, false, true) }}</span>
            </div>
          </div>
        </section>

        <!-- 设备信息 -->
        <section class="ad-card">
          <h3 class="ad-card__title">设备信息</h3>
          <div class="ad-rows">
            <div class="ad-row">
              <span class="ad-k">设备名称</span>
              <span class="ad-v">{{ alarm.device?.name || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">设备类型</span>
              <span class="ad-v">{{ alarm.device?.type || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">设备状态</span>
              <span class="ad-v">
                <span v-if="alarm.device" class="ds" :class="deviceStatusClass(alarm.device.status)">
                  {{ alarm.device.status }}
                </span>
                <template v-else>—</template>
              </span>
            </div>
            <div class="ad-row">
              <span class="ad-k">安装位置</span>
              <span class="ad-v">{{ alarm.device?.location || '—' }}</span>
            </div>
          </div>
        </section>

        <!-- 所属企业 -->
        <section class="ad-card">
          <h3 class="ad-card__title">所属企业</h3>
          <div class="ad-rows">
            <div class="ad-row">
              <span class="ad-k">企业名称</span>
              <span class="ad-v">{{ alarm.enterprise?.name || alarm.enterpriseName || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">联系人</span>
              <span class="ad-v">{{ alarm.enterprise?.contactName || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">联系电话</span>
              <span class="ad-v">{{ alarm.enterprise?.contactPhone || '—' }}</span>
            </div>
            <div class="ad-row">
              <span class="ad-k">所在区域</span>
              <span class="ad-v">{{ alarm.enterprise?.region || alarm.enterprise?.address || '—' }}</span>
            </div>
          </div>
        </section>

        <!-- 推送入口（窄屏吸底，宽屏在内容末尾） -->
        <div class="ad-foot">
          <el-button type="primary" size="large" class="ad-push" :loading="pushing" @click="pushToScreen">
            推送大屏
          </el-button>
          <p class="ad-foot__hint">推送后 <code>/landing/ebike-v2</code> 大屏将自动弹出该条警情弹窗</p>
        </div>
      </template>

      <el-empty v-else-if="!loading" description="告警不存在或已被删除" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus/es/components/message/index.mjs'
import 'element-plus/es/components/message/style/css.mjs'
import { ChevronLeft } from 'lucide-vue-next'
import { getAlarmById, pushAlarm, type AlarmDetail } from '@/api/test-data'
import { useViewport } from '@/composables/useViewport'
import { alarmLevelClass, deviceStatusClass, fmtTime } from '@/utils/alarm-display'

const route = useRoute()
const router = useRouter()
const { isNarrow } = useViewport()

const alarm = ref<AlarmDetail | null>(null)
const loading = ref(false)
const pushing = ref(false)

/** 路由上的告警 id */
const alarmId = computed(() => {
  const raw = route.params.id
  const n = Number(Array.isArray(raw) ? raw[0] : raw)
  return Number.isFinite(n) ? n : 0
})

async function load() {
  if (!alarmId.value) return
  loading.value = true
  try {
    alarm.value = await getAlarmById(alarmId.value)
  } catch {
    alarm.value = null
  } finally {
    loading.value = false
  }
}

function goBack() {
  // 有来源就回来源；直接输 URL 进入时回列表页
  if (window.history.state?.back) router.back()
  else router.replace('/test-data')
}

/** 把这条告警推送到大屏（不新建记录） */
async function pushToScreen() {
  if (pushing.value || !alarm.value) return
  pushing.value = true
  try {
    await pushAlarm(alarm.value.id)
    ElMessage.success('已推送，大屏将自动弹出警情')
  } finally {
    pushing.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.alarm-detail {
  min-height: 100vh;
  padding: 16px 16px 32px;
  background: #f5f7fb;
  box-sizing: border-box;
}

/* ===== 顶部返回条 ===== */
.ad-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}
.ad-back {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 6px 10px 6px 6px;
  border: none;
  border-radius: 8px;
  background: #fff;
  color: #334155;
  font-size: 14px;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}
.ad-back:active {
  background: #f1f5f9;
}
.ad-top__title {
  font-size: 16px;
  font-weight: 600;
  color: #1e293b;
}

/* ===== 概览 ===== */
.ad-hero {
  padding: 14px 16px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid #e2e8f0;
  margin-bottom: 12px;
}
.ad-hero__point {
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
  color: #0f172a;
  word-break: break-all;
}
.ad-hero__tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 10px;
}

/* ===== 信息卡片 ===== */
.ad-card {
  padding: 12px 16px 14px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid #e2e8f0;
  margin-bottom: 12px;
}
.ad-card__title {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: #0f172a;
}
.ad-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ad-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  font-size: 14px;
  line-height: 1.5;
}
.ad-k {
  flex: none;
  width: 76px;
  color: #94a3b8;
}
.ad-v {
  flex: 1;
  min-width: 0;
  color: #1e293b;
  word-break: break-all;
}

/* ===== 标签（与列表页同一套类名口径） ===== */
.lv {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  background: #f1f5f9;
  color: #475569;
}
.lv-high {
  background: #fee2e2;
  color: #b91c1c;
}
.lv-mid {
  background: #fef3c7;
  color: #92400e;
}
.ds {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
}
.ds-on {
  background: #dcfce7;
  color: #1e7a45;
}
.ds-off {
  background: #f1f5f9;
  color: #475569;
}
.ds-fault {
  background: #fef3c7;
  color: #92400e;
}
.m-tag {
  padding: 2px 8px;
  border-radius: 4px;
  background: #f1f5f9;
  color: #475569;
  font-size: 12px;
}

/* ===== 推送入口 ===== */
.ad-foot {
  margin-top: 4px;
  text-align: center;
}
.ad-push {
  width: 100%;
  max-width: 420px;
  height: 46px;
  font-size: 16px;
  border-radius: 10px;
}
.ad-foot__hint {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: #94a3b8;
}
.ad-foot__hint code {
  padding: 1px 6px;
  border-radius: 3px;
  background: #e2e8f0;
  color: #475569;
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 11px;
}

/* ===== 窄屏：推送按钮吸底 ===== */
.alarm-detail.is-narrow {
  padding: 12px 12px 0;
}
.alarm-detail.is-narrow .ad-body {
  padding-bottom: 96px;
}
.alarm-detail.is-narrow .ad-foot {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom));
  background: #fff;
  border-top: 1px solid #e2e8f0;
  box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.05);
}
.alarm-detail.is-narrow .ad-push {
  max-width: none;
}
.alarm-detail.is-narrow .ad-foot__hint {
  display: none;
}
</style>
