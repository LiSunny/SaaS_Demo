<template>
  <div class="test-data-page" :class="{ 'is-narrow': isNarrow }">
    <div class="page-header">
      <div class="page-header__text">
        <h2>测试数据管理</h2>
        <span class="page-desc">Agent 数据链测试工具：告警 / 隐患 / 设备 数据的查看与录入（免登录，仅本地 Demo 开放）</span>
      </div>
      <el-button v-if="!isNarrow" class="qr-entry" @click="openQrDialog">
        <Smartphone :size="16" />
        手机扫码查看
      </el-button>
    </div>
    <div class="page-tip">
      告警推送到大屏有两条路径：新增告警时勾选「推送到大屏」，或对列表里已有的告警点
      <b>「推送大屏」</b>（桌面端在操作列，手机端在告警详情页）。服务端会通过 SSE 实时通知
      <code>/landing/ebike-v2</code>，该页随即自动弹出警情弹窗（无需刷新）。
    </div>

    <el-tabs v-model="activeTab" class="data-tabs" @tab-change="onTabChange">
      <!-- ===== 告警 ===== -->
      <el-tab-pane label="告警" name="alarms">
        <div class="filter-bar">
          <el-input v-model="alarms.q.keyword" placeholder="点位关键词" clearable class="fi-kw" @keyup.enter="loadAlarms(1)" />
          <el-select v-model="alarms.q.enterpriseId" placeholder="所属企业" clearable filterable class="fi-ent">
            <el-option v-for="e in enterprises" :key="e.id" :label="e.name" :value="e.id" />
          </el-select>
          <el-select v-model="alarms.q.status" placeholder="状态" clearable class="fi-st">
            <el-option v-for="s in ALARM_STATUS" :key="s" :label="s" :value="s" />
          </el-select>
          <el-button type="primary" @click="loadAlarms(1)">查询</el-button>
          <el-button @click="resetFilter('alarms')">重置</el-button>
          <div class="spacer" />
          <el-button v-if="!isNarrow" type="primary" plain @click="openAlarmDialog()">新增告警</el-button>
        </div>
        <!-- 窄屏：卡片列表（点卡片进详情页，推送入口在详情页） -->
        <div v-if="isNarrow" v-loading="alarms.loading" class="m-cards m-cards--alarms">
          <div
            v-for="row in alarms.list"
            :key="row.id"
            class="m-card m-card--link"
            @click="goAlarmDetail(row)"
          >
            <div class="m-card__head">
              <span class="m-card__title">{{ row.point }}</span>
              <span class="m-card__arrow"><ChevronRight :size="16" /></span>
            </div>
            <div class="m-card__tags">
              <span class="lv" :class="alarmLevelClass(row.level)">{{ row.level }}</span>
              <span class="m-tag">{{ row.type }}</span>
              <span class="m-tag">{{ row.status }}</span>
            </div>
            <div class="m-card__meta">
              <span class="m-card__k">所属企业</span>
              <span class="m-card__v">{{ row.enterpriseName || '—' }}</span>
              <span class="m-card__k">发生时间</span>
              <span class="m-card__v">{{ fmtTime(row.occurredAt) }}</span>
            </div>
          </div>
          <el-empty v-if="!alarms.loading && !alarms.list.length" description="暂无告警数据" :image-size="80" />
        </div>
        <!-- 宽屏：表格 -->
        <el-table v-else :data="alarms.list" v-loading="alarms.loading" border stripe>
          <el-table-column prop="point" label="点位" min-width="180" />
          <el-table-column prop="type" label="类型" width="110" />
          <el-table-column prop="level" label="等级" width="90">
            <template #default="{ row }"><span :class="alarmLevelClass(row.level)">{{ row.level }}</span></template>
          </el-table-column>
          <el-table-column prop="status" label="状态" width="90" />
          <el-table-column prop="enterpriseName" label="所属企业" min-width="140" />
          <el-table-column prop="occurredAt" label="发生时间" width="150">
            <template #default="{ row }">{{ fmtTime(row.occurredAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="200" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openAlarmDialog(row)">编辑</el-button>
              <el-button
                link
                type="success"
                :loading="pushingId === row.id"
                title="把这条告警推送到大屏，大屏将自动弹出警情弹窗"
                @click="pushAlarmToScreen(row)"
              >
                推送大屏
              </el-button>
              <el-button link type="danger" @click="removeAlarm(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-model:current-page="alarms.q.page"
          :page-size="alarms.q.size"
          :total="alarms.total"
          :layout="isNarrow ? 'prev, pager, next' : 'total, prev, pager, next'"
          class="fi-pager"
          @current-change="loadAlarms()"
        />
      </el-tab-pane>

      <!-- ===== 隐患 ===== -->
      <el-tab-pane label="隐患" name="hazards">
        <div class="filter-bar">
          <el-input v-model="hazards.q.keyword" placeholder="位置关键词" clearable class="fi-kw" @keyup.enter="loadHazards(1)" />
          <el-select v-model="hazards.q.enterpriseId" placeholder="所属企业" clearable filterable class="fi-ent">
            <el-option v-for="e in enterprises" :key="e.id" :label="e.name" :value="e.id" />
          </el-select>
          <el-select v-model="hazards.q.status" placeholder="整改状态" clearable class="fi-st">
            <el-option v-for="s in HAZARD_STATUS" :key="s" :label="s" :value="s" />
          </el-select>
          <el-button type="primary" @click="loadHazards(1)">查询</el-button>
          <el-button @click="resetFilter('hazards')">重置</el-button>
          <div class="spacer" />
          <el-button v-if="!isNarrow" type="primary" plain @click="openHazardDialog()">新增隐患</el-button>
        </div>
        <!-- 窄屏：卡片列表（只读） -->
        <div v-if="isNarrow" v-loading="hazards.loading" class="m-cards m-cards--hazards">
          <div v-for="row in hazards.list" :key="row.id" class="m-card">
            <div class="m-card__head">
              <span class="m-card__title">{{ row.location }}</span>
              <span class="lv" :class="alarmLevelClass(row.level)">{{ row.level }}</span>
            </div>
            <div class="m-card__tags">
              <span class="m-tag">{{ row.category }}</span>
              <span class="m-tag">{{ row.status }}</span>
            </div>
            <div class="m-card__meta">
              <span class="m-card__k">所属企业</span>
              <span class="m-card__v">{{ row.enterpriseName || '—' }}</span>
              <span class="m-card__k">发现日期</span>
              <span class="m-card__v">{{ fmtTime(row.foundAt, true) }}</span>
            </div>
          </div>
          <el-empty v-if="!hazards.loading && !hazards.list.length" description="暂无隐患数据" :image-size="80" />
        </div>
        <!-- 宽屏：表格 -->
        <el-table v-else :data="hazards.list" v-loading="hazards.loading" border stripe>
          <el-table-column prop="location" label="位置" min-width="180" />
          <el-table-column prop="category" label="类别" width="110" />
          <el-table-column prop="level" label="等级" width="90">
            <template #default="{ row }"><span :class="alarmLevelClass(row.level)">{{ row.level }}</span></template>
          </el-table-column>
          <el-table-column prop="status" label="整改状态" width="100" />
          <el-table-column prop="enterpriseName" label="所属企业" min-width="140" />
          <el-table-column prop="foundAt" label="发现日期" width="130">
            <template #default="{ row }">{{ fmtTime(row.foundAt, true) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="130" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openHazardDialog(row)">编辑</el-button>
              <el-button link type="danger" @click="removeHazard(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-model:current-page="hazards.q.page"
          :page-size="hazards.q.size"
          :total="hazards.total"
          :layout="isNarrow ? 'prev, pager, next' : 'total, prev, pager, next'"
          class="fi-pager"
          @current-change="loadHazards()"
        />
      </el-tab-pane>

      <!-- ===== 设备 ===== -->
      <el-tab-pane label="设备" name="devices">
        <div class="filter-bar">
          <el-input v-model="devices.q.keyword" placeholder="设备名称关键词" clearable class="fi-kw" @keyup.enter="loadDevices(1)" />
          <el-select v-model="devices.q.enterpriseId" placeholder="所属企业" clearable filterable class="fi-ent">
            <el-option v-for="e in enterprises" :key="e.id" :label="e.name" :value="e.id" />
          </el-select>
          <el-select v-model="devices.q.status" placeholder="状态" clearable class="fi-st">
            <el-option v-for="s in DEVICE_STATUS" :key="s" :label="s" :value="s" />
          </el-select>
          <el-button type="primary" @click="loadDevices(1)">查询</el-button>
          <el-button @click="resetFilter('devices')">重置</el-button>
          <div class="spacer" />
          <el-button v-if="!isNarrow" type="primary" plain @click="openDeviceDialog()">新增设备</el-button>
        </div>
        <!-- 窄屏：卡片列表（只读） -->
        <div v-if="isNarrow" v-loading="devices.loading" class="m-cards m-cards--devices">
          <div v-for="row in devices.list" :key="row.id" class="m-card">
            <div class="m-card__head">
              <span class="m-card__title">{{ row.name }}</span>
              <span class="ds" :class="deviceStatusClass(row.status)">{{ row.status }}</span>
            </div>
            <div class="m-card__tags">
              <span class="m-tag">{{ row.type }}</span>
            </div>
            <div class="m-card__meta">
              <span class="m-card__k">所属企业</span>
              <span class="m-card__v">{{ row.enterpriseName || '—' }}</span>
              <span class="m-card__k">位置</span>
              <span class="m-card__v">{{ row.location || '—' }}</span>
            </div>
          </div>
          <el-empty v-if="!devices.loading && !devices.list.length" description="暂无设备数据" :image-size="80" />
        </div>
        <!-- 宽屏：表格 -->
        <el-table v-else :data="devices.list" v-loading="devices.loading" border stripe>
          <el-table-column prop="name" label="设备名称" min-width="180" />
          <el-table-column prop="type" label="类型" width="100" />
          <el-table-column prop="status" label="状态" width="90">
            <template #default="{ row }"><span :class="deviceStatusClass(row.status)">{{ row.status }}</span></template>
          </el-table-column>
          <el-table-column prop="location" label="位置" min-width="130" />
          <el-table-column prop="enterpriseName" label="所属企业" min-width="140" />
          <el-table-column label="操作" width="130" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openDeviceDialog(row)">编辑</el-button>
              <el-button link type="danger" @click="removeDevice(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-model:current-page="devices.q.page"
          :page-size="devices.q.size"
          :total="devices.total"
          :layout="isNarrow ? 'prev, pager, next' : 'total, prev, pager, next'"
          class="fi-pager"
          @current-change="loadDevices()"
        />
      </el-tab-pane>
    </el-tabs>

    <!-- ===== 手机扫码弹窗 ===== -->
    <el-dialog v-model="qrDialog.visible" title="手机扫码查看告警" width="400px" align-center>
      <div class="qr-box">
        <QrCode :text="shareCurrent" :size="200" />
        <div class="qr-addr" :title="shareCurrent">{{ shareCurrent }}</div>
        <div class="qr-actions">
          <el-button size="small" @click="copyShareAddress">复制地址</el-button>
          <el-select
            v-if="shareCandidates.length > 1"
            :model-value="shareCurrent"
            size="small"
            class="qr-switch"
            placeholder="切换地址"
            @change="onPickAddress"
          >
            <el-option v-for="c in shareCandidates" :key="c" :label="c" :value="c" />
          </el-select>
        </div>
        <div v-if="shareFailed" class="qr-warn">
          未探测到局域网 IPv4，二维码指向当前访问地址。手机扫码打不开时，请确认手机与本机连的是同一个 WiFi，
          或改用下面候选地址中的其它项。
        </div>
        <div class="qr-hint">
          扫码后打开的是同一个 <code>/test-data</code> 页面：手机端为只读列表，底部悬浮按钮可快速发告警。
        </div>
      </div>
    </el-dialog>

    <!-- ===== 告警弹窗 ===== -->
    <el-dialog
      v-model="alarmDialog.visible"
      :title="alarmDialog.form.id ? '编辑告警' : '新增告警'"
      :width="isNarrow ? '92%' : '520px'"
      :top="isNarrow ? '6vh' : '15vh'"
      :close-on-click-modal="false"
    >
      <el-form label-width="90px" :label-position="isNarrow ? 'top' : 'right'">
        <el-form-item label="点位" required>
          <el-input v-model="alarmDialog.form.point" placeholder="如：教学楼烟感 A-101" />
        </el-form-item>
        <el-form-item label="类型" required>
          <el-select v-model="alarmDialog.form.type" class="full">
            <el-option v-for="t in ALARM_TYPES" :key="t" :label="t" :value="t" />
          </el-select>
        </el-form-item>
        <el-form-item label="等级" required>
          <el-select v-model="alarmDialog.form.level" class="full">
            <el-option v-for="l in ALARM_LEVELS" :key="l" :label="l" :value="l" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态" required>
          <el-select v-model="alarmDialog.form.status" class="full">
            <el-option v-for="s in ALARM_STATUS" :key="s" :label="s" :value="s" />
          </el-select>
        </el-form-item>
        <el-form-item label="发生时间" required>
          <el-date-picker v-model="alarmDialog.form.occurredAt" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" class="full" placeholder="选择时间" />
        </el-form-item>
        <el-form-item label="所属企业" required>
          <el-select v-model="alarmDialog.form.enterpriseId" filterable class="full" placeholder="选择企业">
            <el-option v-for="e in enterprises" :key="e.id" :label="e.name" :value="e.id" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="!alarmDialog.form.id" label="推送到大屏">
          <el-checkbox v-model="alarmDialog.form.pushToScreen" class="push-check">
            落库后立即推送到大屏，EbikeMonitorV2 自动弹出警情弹窗
          </el-checkbox>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="alarmDialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="alarmDialog.saving" @click="saveAlarm">
          {{ alarmDialog.form.id ? '保存' : (alarmDialog.form.pushToScreen ? '保存并推送大屏' : '保存') }}
        </el-button>
      </template>
    </el-dialog>

    <!-- ===== 隐患弹窗 ===== -->
    <el-dialog
      v-model="hazardDialog.visible"
      :title="hazardDialog.form.id ? '编辑隐患' : '新增隐患'"
      :width="isNarrow ? '92%' : '520px'"
      :top="isNarrow ? '6vh' : '15vh'"
      :close-on-click-modal="false"
    >
      <el-form label-width="90px" :label-position="isNarrow ? 'top' : 'right'">
        <el-form-item label="位置" required>
          <el-input v-model="hazardDialog.form.location" placeholder="如：教学楼 1F 灭火器箱" />
        </el-form-item>
        <el-form-item label="类别" required>
          <el-select v-model="hazardDialog.form.category" class="full">
            <el-option v-for="c in HAZARD_CATEGORIES" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="等级" required>
          <el-select v-model="hazardDialog.form.level" class="full">
            <el-option v-for="l in HAZARD_LEVELS" :key="l" :label="l" :value="l" />
          </el-select>
        </el-form-item>
        <el-form-item label="整改状态" required>
          <el-select v-model="hazardDialog.form.status" class="full">
            <el-option v-for="s in HAZARD_STATUS" :key="s" :label="s" :value="s" />
          </el-select>
        </el-form-item>
        <el-form-item label="发现日期" required>
          <el-date-picker v-model="hazardDialog.form.foundAt" type="date" value-format="YYYY-MM-DD" class="full" placeholder="选择日期" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="hazardDialog.form.description" type="textarea" :rows="2" placeholder="可选" />
        </el-form-item>
        <el-form-item label="所属企业" required>
          <el-select v-model="hazardDialog.form.enterpriseId" filterable class="full" placeholder="选择企业">
            <el-option v-for="e in enterprises" :key="e.id" :label="e.name" :value="e.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="hazardDialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="hazardDialog.saving" @click="saveHazard">保存</el-button>
      </template>
    </el-dialog>

    <!-- ===== 设备弹窗 ===== -->
    <el-dialog
      v-model="deviceDialog.visible"
      :title="deviceDialog.form.id ? '编辑设备' : '新增设备'"
      :width="isNarrow ? '92%' : '520px'"
      :top="isNarrow ? '6vh' : '15vh'"
      :close-on-click-modal="false"
    >
      <el-form label-width="90px" :label-position="isNarrow ? 'top' : 'right'">
        <el-form-item label="设备名称" required>
          <el-input v-model="deviceDialog.form.name" placeholder="如：教学楼烟感 A-101" />
        </el-form-item>
        <el-form-item label="类型" required>
          <el-select v-model="deviceDialog.form.type" class="full">
            <el-option v-for="t in DEVICE_TYPES" :key="t" :label="t" :value="t" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态" required>
          <el-select v-model="deviceDialog.form.status" class="full">
            <el-option v-for="s in DEVICE_STATUS" :key="s" :label="s" :value="s" />
          </el-select>
        </el-form-item>
        <el-form-item label="位置">
          <el-input v-model="deviceDialog.form.location" placeholder="可选" />
        </el-form-item>
        <el-form-item label="所属企业" required>
          <el-select v-model="deviceDialog.form.enterpriseId" filterable class="full" placeholder="选择企业">
            <el-option v-for="e in enterprises" :key="e.id" :label="e.name" :value="e.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="deviceDialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="deviceDialog.saving" @click="saveDevice">保存</el-button>
      </template>
    </el-dialog>

    <!-- 窄屏：底部悬浮「发告警」快捷入口 -->
    <button v-if="isNarrow" type="button" class="m-fab" @click="openAlarmDialog()">
      <Send :size="18" />
      <span>发告警</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus/es/components/message/index.mjs'
import 'element-plus/es/components/message/style/css.mjs'
import { ElMessageBox } from 'element-plus/es/components/message-box/index.mjs'
import 'element-plus/es/components/message-box/style/css.mjs'
import { Send, Smartphone, ChevronRight } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import QrCode from '@/components/business/QrCode.vue'
import { useViewport } from '@/composables/useViewport'
import { useShareAddress } from '@/composables/useShareAddress'
import { alarmLevelClass, deviceStatusClass, fmtTime } from '@/utils/alarm-display'
import {
  getEnterprises,
  getAlarms,
  createAlarm,
  updateAlarm,
  deleteAlarm,
  pushAlarm,
  getHazards,
  createHazard,
  updateHazard,
  deleteHazard,
  getDevices,
  createDevice,
  updateDevice,
  deleteDevice,
} from '@/api/test-data'

const ALARM_TYPES = ['火警', '电气故障', '烟感预警', '燃气预警']
const ALARM_LEVELS = ['紧急', '重要', '一般']
const ALARM_STATUS = ['未处理', '已处理']
const HAZARD_CATEGORIES = ['消防设施', '消防通道', '燃气安全', '电气安全']
const HAZARD_LEVELS = ['重大', '重要', '一般']
const HAZARD_STATUS = ['未整改', '整改中', '已整改']
const DEVICE_TYPES = ['烟感', '电气', '摄像头', '燃气', '手动']
const DEVICE_STATUS = ['在线', '离线', '故障']

const activeTab = ref('alarms')
const enterprises = ref<{ id: number; name: string }[]>([])

const makeQuery = () => ({ page: 1, size: 10, keyword: '', enterpriseId: undefined as number | undefined, status: '' })

const alarms = reactive({ q: makeQuery(), list: [] as any[], total: 0, loading: false })
const hazards = reactive({ q: makeQuery(), list: [] as any[], total: 0, loading: false })
const devices = reactive({ q: makeQuery(), list: [] as any[], total: 0, loading: false })

async function loadAlarms(page?: number) {
  if (page) alarms.q.page = page
  alarms.loading = true
  try {
    const r = await getAlarms({ ...alarms.q, status: alarms.q.status || undefined })
    alarms.list = r.data
    alarms.total = r.total
  } finally {
    alarms.loading = false
  }
}
async function loadHazards(page?: number) {
  if (page) hazards.q.page = page
  hazards.loading = true
  try {
    const r = await getHazards({ ...hazards.q, status: hazards.q.status || undefined })
    hazards.list = r.data
    hazards.total = r.total
  } finally {
    hazards.loading = false
  }
}
async function loadDevices(page?: number) {
  if (page) devices.q.page = page
  devices.loading = true
  try {
    const r = await getDevices({ ...devices.q, status: devices.q.status || undefined })
    devices.list = r.data
    devices.total = r.total
  } finally {
    devices.loading = false
  }
}

function resetFilter(kind: 'alarms' | 'hazards' | 'devices') {
  const sec = kind === 'alarms' ? alarms : kind === 'hazards' ? hazards : devices
  sec.q = makeQuery()
  if (kind === 'alarms') loadAlarms(1)
  else if (kind === 'hazards') loadHazards(1)
  else loadDevices(1)
}

/** Tab 切换：首次进入该 Tab 才加载对应数据 */
function onTabChange(name: string | number) {
  if (name === 'hazards' && hazards.total === 0 && hazards.list.length === 0) loadHazards()
  else if (name === 'devices' && devices.total === 0 && devices.list.length === 0) loadDevices()
  else if (name === 'alarms' && alarms.total === 0 && alarms.list.length === 0) loadAlarms()
}

// ===== 告警弹窗 =====
const alarmDialog = reactive({
  visible: false,
  saving: false,
  form: {} as any,
})
function openAlarmDialog(row?: any) {
  alarmDialog.form = row
    ? { ...row }
    : {
        id: 0,
        point: '',
        type: '火警',
        level: '一般',
        status: '未处理',
        occurredAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        enterpriseId: undefined,
        // 默认勾选：新增告警即触发大屏弹窗，符合「触发页」用途
        pushToScreen: true,
      }
  alarmDialog.visible = true
}
async function saveAlarm() {
  const f = alarmDialog.form
  if (!f.point || !f.enterpriseId) return ElMessage.warning('请填写点位和所属企业')
  alarmDialog.saving = true
  try {
    const payload = { point: f.point, type: f.type, level: f.level, status: f.status, occurredAt: f.occurredAt, enterpriseId: f.enterpriseId }
    if (f.id) {
      // 编辑不推送：改历史告警不该让大屏弹窗
      await updateAlarm(f.id, payload)
      ElMessage.success('保存成功')
    } else {
      await createAlarm({ ...payload, pushToScreen: f.pushToScreen !== false })
      ElMessage.success(f.pushToScreen !== false ? '保存成功，已推送到大屏' : '保存成功')
    }
    alarmDialog.visible = false
    loadAlarms()
  } finally {
    alarmDialog.saving = false
  }
}
async function removeAlarm(row: any) {
  await ElMessageBox.confirm(`确认删除告警「${row.point}」？`, '提示', { type: 'warning' })
  await deleteAlarm(row.id)
  ElMessage.success('已删除')
  loadAlarms()
}

/**
 * 把一条已有告警推送到大屏
 *
 * 不新建记录：服务端按 id 广播，SSE 推给大屏后大屏自动弹出警情弹窗。
 * 用于反复演示同一批告警 —— 不用每次都新增一条。
 */
const pushingId = ref<number | null>(null)
async function pushAlarmToScreen(row: any) {
  if (pushingId.value !== null) return
  pushingId.value = row.id
  try {
    await pushAlarm(row.id)
    ElMessage.success('已推送，大屏将自动弹出警情')
  } finally {
    pushingId.value = null
  }
}

// ===== 隐患弹窗 =====
const hazardDialog = reactive({
  visible: false,
  saving: false,
  form: {} as any,
})
function openHazardDialog(row?: any) {
  hazardDialog.form = row
    ? { ...row }
    : { id: 0, location: '', category: '消防设施', level: '一般', status: '未整改', foundAt: new Date().toISOString().slice(0, 10), description: '', enterpriseId: undefined }
  hazardDialog.visible = true
}
async function saveHazard() {
  const f = hazardDialog.form
  if (!f.location || !f.enterpriseId) return ElMessage.warning('请填写位置和所属企业')
  hazardDialog.saving = true
  try {
    const payload = { location: f.location, category: f.category, level: f.level, status: f.status, foundAt: f.foundAt, description: f.description || '', enterpriseId: f.enterpriseId }
    if (f.id) await updateHazard(f.id, payload)
    else await createHazard(payload)
    ElMessage.success('保存成功')
    hazardDialog.visible = false
    loadHazards()
  } finally {
    hazardDialog.saving = false
  }
}
async function removeHazard(row: any) {
  await ElMessageBox.confirm(`确认删除隐患「${row.location}」？`, '提示', { type: 'warning' })
  await deleteHazard(row.id)
  ElMessage.success('已删除')
  loadHazards()
}

// ===== 设备弹窗 =====
const deviceDialog = reactive({
  visible: false,
  saving: false,
  form: {} as any,
})
function openDeviceDialog(row?: any) {
  deviceDialog.form = row
    ? { ...row }
    : { id: 0, name: '', type: '烟感', status: '在线', location: '', enterpriseId: undefined }
  deviceDialog.visible = true
}
async function saveDevice() {
  const f = deviceDialog.form
  if (!f.name || !f.enterpriseId) return ElMessage.warning('请填写设备名称和所属企业')
  deviceDialog.saving = true
  try {
    const payload = { name: f.name, type: f.type, status: f.status, location: f.location || '', enterpriseId: f.enterpriseId }
    if (f.id) await updateDevice(f.id, payload)
    else await createDevice(payload)
    ElMessage.success('保存成功')
    deviceDialog.visible = false
    loadDevices()
  } finally {
    deviceDialog.saving = false
  }
}
async function removeDevice(row: any) {
  await ElMessageBox.confirm(`确认删除设备「${row.name}」？`, '提示', { type: 'warning' })
  await deleteDevice(row.id)
  ElMessage.success('已删除')
  loadDevices()
}

// ===== 移动端适配 =====
// 同一路由 /test-data，窄屏（<768px，与项目既有约定一致）自动切移动布局：
// 表格 → 只读卡片列表；唯一可写入口是底部悬浮的「发告警」按钮。
const { isNarrow } = useViewport()

// ===== 手机扫码 =====
// 地址全自动生成，无需手工填：
//   本地开发（当前是 localhost）→ 用服务端探测到的局域网 IPv4 + 当前页面端口
//   正式环境 / 内网 IP 访问   → 直接用当前 origin（当前域名）
const qrDialog = reactive({ visible: false })
const {
  candidates: shareCandidates,
  current: shareCurrent,
  failed: shareFailed,
  load: loadShareAddress,
  pick: pickShareAddress,
} = useShareAddress('/test-data')

async function openQrDialog() {
  qrDialog.visible = true
  await loadShareAddress()
}
function onPickAddress(url: string) {
  pickShareAddress(url)
}
async function copyShareAddress() {
  const text = shareCurrent.value
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('地址已复制')
    return
  } catch {
    /* 非安全上下文下 clipboard API 不可用，走兜底 */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
    ElMessage.success('地址已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选中地址复制')
  }
}

// ===== 移动端：进详情页 =====
// 移动端列表页不放推送按钮，推送入口在详情页（桌面端列表页保持原样不变）
const router = useRouter()
function goAlarmDetail(row: any) {
  router.push(`/test-data/alarm/${row.id}`)
}

// ===== 展示辅助 =====
onMounted(async () => {
  enterprises.value = await getEnterprises()
  loadAlarms()
  // 预生成扫码地址：点开弹窗时直接有码，不用等
  loadShareAddress()
})
</script>

<style scoped>
.test-data-page {
  padding: 24px;
  min-height: 100vh;
  background: #f5f7fb;
  box-sizing: border-box;
}
.page-header {
  margin-bottom: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.page-header__text {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}
.page-header h2 {
  margin: 0;
  font-size: 20px;
  color: #1e293b;
}
.qr-entry {
  flex: none;
}
.qr-entry :deep(span) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.page-desc {
  font-size: 13px;
  color: #64748b;
}
.page-tip {
  margin-bottom: 16px;
  padding: 10px 14px;
  border-radius: 6px;
  border: 1px solid #dbe4f0;
  background: #eef4ff;
  font-size: 13px;
  line-height: 1.7;
  color: #475569;
}
.page-tip code {
  padding: 1px 6px;
  border-radius: 3px;
  background: #dbe7ff;
  color: #2563eb;
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 12px;
}
.data-tabs {
  background: #fff;
  border-radius: 8px;
  padding: 8px 16px 16px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}
.filter-bar {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 12px;
}
.fi-kw {
  width: 200px;
}
.fi-ent {
  width: 180px;
}
.fi-st {
  width: 120px;
}
.spacer {
  flex: 1;
}
.fi-pager {
  margin-top: 12px;
  justify-content: flex-end;
}
.full {
  width: 100%;
}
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

/* ===== 手机扫码弹窗 ===== */
.qr-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
.qr-addr {
  max-width: 100%;
  padding: 6px 10px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #334155;
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 12px;
  word-break: break-all;
  text-align: center;
}
.qr-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
}
.qr-switch {
  width: 220px;
}
.qr-warn {
  width: 100%;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid #ffe0a3;
  background: #fff7e6;
  color: #b45309;
  font-size: 12px;
  line-height: 1.6;
  text-align: left;
}
.qr-hint {
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: #64748b;
  text-align: left;
}
.qr-hint code {
  padding: 1px 6px;
  border-radius: 3px;
  background: #dbe7ff;
  color: #2563eb;
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 11px;
}

/* ===== 窄屏：卡片列表（只读） ===== */
.m-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 80px;
}
.m-card {
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}
.m-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}
.m-card__title {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  color: #1e293b;
  word-break: break-all;
}
/* 可点击进入详情页的卡片 */
.m-card--link {
  cursor: pointer;
}
.m-card--link:active {
  background: #f8fafc;
}
.m-card__arrow {
  flex: none;
  display: inline-flex;
  align-items: center;
  color: #cbd5e1;
}
.m-card__tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.m-tag {
  padding: 2px 8px;
  border-radius: 4px;
  background: #f1f5f9;
  color: #475569;
  font-size: 12px;
}
.m-card__meta {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 10px;
  font-size: 13px;
  color: #334155;
}
.m-card__k {
  color: #94a3b8;
}
.m-card__v {
  word-break: break-all;
}

/* ===== 窄屏：底部悬浮「发告警」 ===== */
.m-fab {
  position: fixed;
  right: 16px;
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 12px 18px;
  border: none;
  border-radius: 999px;
  background: var(--el-color-primary, #2563eb);
  color: #fff;
  font-size: 15px;
  font-weight: 500;
  box-shadow: 0 6px 18px rgba(37, 99, 235, 0.35);
  cursor: pointer;
}
.m-fab:active {
  transform: scale(0.97);
}

/* ===== 移动端适配（<768px，与 useViewport 阈值一致） ===== */
@media (max-width: 767px) {
  .test-data-page {
    padding: 12px 12px 88px;
  }
  .page-header h2 {
    font-size: 18px;
  }
  .page-desc {
    font-size: 12px;
    line-height: 1.6;
  }
  .page-tip {
    padding: 8px 10px;
    font-size: 12px;
  }
  .data-tabs {
    padding: 4px 10px 12px;
  }
  .filter-bar {
    flex-wrap: wrap;
    gap: 8px;
  }
  .fi-kw,
  .fi-ent,
  .fi-st {
    width: 100%;
  }
  .spacer {
    display: none;
  }
  .fi-pager {
    justify-content: center;
  }
  /* Element Plus 的 checkbox 是 inline-flex + 不换行，窄屏下说明文字会被截断 */
  .push-check {
    height: auto;
    align-items: flex-start;
    white-space: normal;
  }
  .push-check :deep(.el-checkbox__label) {
    white-space: normal;
    line-height: 1.5;
  }
}
</style>
