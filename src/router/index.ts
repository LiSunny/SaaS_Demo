import { createRouter, createWebHistory } from 'vue-router'

/**
 * 路由配置
 *
 * ⚠️ meta.topMenu 已弃用（侧栏主导航不再依赖顶部菜单过滤）。
 * 保留字段仅为向后兼容，新路由无需设置。
 *
 * 路由路径兼容一览（新增域首页可放占位页，后续 /demo-scaffold 填充）：
 *   /device     → 设备管理域首页（跳转式入口）
 *   /iot        → IOT 域首页（跳转式入口）
 *   /platform   → 平台配置域首页（跳转式入口）
 *   /admin      → 系统管理域首页（跳转式入口）
 */

const DefaultLayout = () => import('@/layouts/DefaultLayout.vue')

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to, _from, _savedPosition) {
    if (to.hash) {
      return { el: to.hash }
    }
    return { top: 0 }
  },
  routes: [
    // ===== 对外门户页（无布局，独立页面，无需登录） =====
    {
      path: '/portal',
      name: 'Portal',
      component: () => import('@/views/portal/PortalPage.vue'),
      meta: { standalone: true },
    },
    // 行业专题页
    {
      path: '/portal/campus',
      name: 'IndustryCampus',
      component: () => import('@/views/portal/IndustryCampus.vue'),
      meta: { standalone: true },
    },
    {
      path: '/portal/industry',
      name: 'IndustryIndustry',
      component: () => import('@/views/portal/IndustryIndustry.vue'),
      meta: { standalone: true },
    },
    {
      path: '/portal/merchant',
      name: 'IndustryMerchant',
      component: () => import('@/views/portal/IndustryMerchant.vue'),
      meta: { standalone: true },
    },
    {
      path: '/portal/hotwork',
      name: 'IndustryHotWork',
      component: () => import('@/views/portal/IndustryHotWork.vue'),
      meta: { standalone: true },
    },
    // 案例详情页
    {
      path: '/portal/case/:slug',
      name: 'CaseDetail',
      component: () => import('@/views/portal/CaseDetail.vue'),
      meta: { standalone: true },
    },
    // 大屏静态预览页
    {
      path: '/portal/preview/:type',
      name: 'BigscreenPreview',
      component: () => import('@/views/portal/BigscreenPreview.vue'),
      meta: { standalone: true },
    },
    // 小尼平安介绍页
    {
      path: '/portal/agent-intro',
      name: 'AgentIntro',
      component: () => import('@/views/portal/AgentIntro.vue'),
      meta: { standalone: true },
    },

    // ===== 登录页（无布局，独立页面） =====
    {
      path: '/login',
      name: 'Login',
      component: () => import('@/views/auth/Login.vue'),
      meta: { standalone: true },
    },

    // ===== 小尼平安独立工作台（全屏深色三栏，需登录，无布局） =====
    {
      path: '/agent',
      name: 'AgentWorkbench',
      component: () => import('@/views/agent/AgentWorkbench.vue'),
      meta: { standalone: true },
    },

    // ===== 智能音响终端（浏览器端语音终端，需登录，无布局） =====
    // 语音只是交互方式，对话内核与 /agent 完全一致（同一套工具与数据范围过滤）
    {
      path: '/voice',
      name: 'VoiceTerminal',
      component: () => import('@/views/voice/VoiceTerminalPage.vue'),
      meta: { standalone: true },
    },

    // ===== 测试数据管理（免登录独立页，Agent 数据链测试工具） =====
    {
      path: '/test-data',
      name: 'TestDataList',
      component: () => import('@/views/testdata/TestDataPage.vue'),
      meta: { standalone: true },
    },
    // 告警详情（移动端从列表点进来；推送入口放在详情页，列表页不放按钮）
    {
      path: '/test-data/alarm/:id',
      name: 'TestDataAlarmDetail',
      component: () => import('@/views/testdata/TestDataAlarmDetail.vue'),
      meta: { standalone: true },
    },

    // ===== 全屏可视化大屏首页 =====
    {
      path: '/',
      component: () => import('@/layouts/StandaloneLayout.vue'),
      children: [
        // 根路径统一进工作台（登录后的默认落点）。
        // 大屏首页改由 /landing 进入：顶栏大屏按钮（window.open）与导航「监管大屏」都指向该路径。
        { path: '', redirect: '/workbench' },
        { path: 'landing', name: 'BigscreenLanding', component: () => import('@/views/bigscreen/BigscreenLanding.vue') },
        { path: 'landing/street-detail', name: 'StreetDetail', component: () => import('@/views/bigscreen/StreetDetailPage.vue') },
        { path: 'landing/fire-control', name: 'FireControlDetail', component: () => import('@/views/bigscreen/FireControlPage.vue') },
        { path: 'landing/campus', name: 'BigscreenCampus', component: () => import('@/views/bigscreen/CampusBigscreen.vue') },
        { path: 'gongmao', name: 'BigscreenGongmao', component: () => import('@/views/bigscreen/BigscreenGongmao.vue') },
        { path: 'enterprise-cockpit', name: 'EnterpriseCockpit', component: () => import('@/views/bigscreen/EnterpriseCockpit.vue') },
        { path: 'resumption-bigscreen', name: 'BigscreenResumption', component: () => import('@/views/bigscreen/BigscreenResumption.vue') },
        { path: 'landing/ebike', name: 'BigscreenEbike', component: () => import('@/views/bigscreen/EbikeMonitor.vue') },
        { path: 'landing/ebike-v2', name: 'BigscreenEbikeV2', component: () => import('@/views/bigscreen/EbikeMonitorV2.vue') },
        // 二级专题页：水泵房场景监控（入口 = 总览页「消防用水监控」卡的「水箱液位」行）
        { path: 'landing/ebike-v2/pump-room', name: 'BigscreenEbikeV2PumpRoom', component: () => import('@/views/bigscreen/EbikeV2PumpRoomPage.vue') },
        { path: 'landing/campus-monitor', name: 'BigscreenCampusMonitor', component: () => import('@/views/bigscreen/CampusMonitorBigscreen.vue') },
        { path: 'landing/linking', name: 'BigscreenLinking', component: () => import('@/views/bigscreen/LinkingPlatform.vue') },
        { path: 'landing/linking/sub/:mod', name: 'BigscreenLinkingSub', component: () => import('@/views/bigscreen/linking-subsystem/SubsystemLayout.vue') },
        { path: 'landing/linking/responsibility', name: 'BigscreenLinkingResponsibility', component: () => import('@/views/bigscreen/linking-subsystem/ResponsibilityBigscreen.vue') },

      ],
    },

    // ===== 工作台 =====
    {
      path: '/workbench',
      component: DefaultLayout,
      children: [
        { path: '', name: 'Workbench', component: () => import('@/views/workbench/Workbench.vue') },
        // 隐患排查治理介绍页（主菜单"隐患排查治理"分组首项）
        { path: 'hazard-intro', name: 'HazardIntro', component: () => import('@/views/hazard/HazardIntro.vue') },
      ],
    },

    // ===== 消息通知（顶栏消息入口的唯一落点，不进侧栏菜单） =====
    // 与「值守与应急›通知」（/unit/notifications 占位页）是两套功能，此处是全局消息中心
    // 消息详情不占独立路由：顶栏点击 → 抽屉内切详情态；列表页点行 → 抽屉展示详情
    {
      path: '/notifications',
      component: DefaultLayout,
      children: [
        { path: '', name: 'NotificationCenter', component: () => import('@/views/notification/NotificationList.vue') },
      ],
    },

    // ===== 流程管理/工单管理（原系统管理路由，路径不变） =====
    {
      path: '/system',
      component: DefaultLayout,
      children: [
        { path: 'dashboard', name: 'SystemDashboard', component: () => import('@/views/system/Dashboard.vue') },
        { path: 'template', name: 'WorkflowTemplateList', component: () => import('@/views/workflow/TemplateList.vue') },
        { path: 'template/config/:id?', name: 'WorkflowTemplateConfig', component: () => import('@/views/workflow/TemplateConfig.vue'), meta: { hidden: true } },
        { path: 'monitor', name: 'WorkOrderMonitor', component: () => import('@/views/workflow/WorkOrderMonitor.vue') },
        { path: 'order/:id', name: 'WorkOrderDetail', component: () => import('@/views/workflow/WorkOrderDetail.vue'), meta: { hidden: true } },
      ],
    },

    // ===== 维保管理 =====
    {
      path: '/maintenance',
      component: DefaultLayout,
      children: [
        { path: 'plans', name: 'MaintenancePlanList', component: () => import('@/views/maintenance/PlanList.vue') },
        { path: 'plans/detail/:id', name: 'MaintenancePlanDetail', component: () => import('@/views/maintenance/PlanDetail.vue'), meta: { hidden: true } },
      ],
    },

    // ===== 隐患排查治理（M1 隐患排查 / M2 整改闭环 / M3 制度与计划 / M4 报表与统计） =====
    {
      path: '/unit/hazards',
      component: DefaultLayout,
      children: [
        { path: '', name: 'HazardList', component: () => import('@/views/hazard/HazardList.vue') },
        // 占位页：兄弟菜单按子功能编号 M1-1 / M1-7 / M2-6 / M3-x / M4-x 等编号，
        // 由 HazardPlaceholder.vue 按 route.name 读取 src/views/hazard/hazard-pages.ts 配置渲染
        { path: 'report',             name: 'HazardReport',           component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'tasks',              name: 'HazardTasks',            component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'board',              name: 'HazardRectifyBoard',     component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'system',             name: 'HazardRuleSystem',       component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'plan',               name: 'HazardInspectionPlan',   component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'checklist',          name: 'HazardChecklist',        component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'dashboard',          name: 'HazardDashboard',        component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'reports',            name: 'HazardPeriodicReport',   component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'reports/internal',   name: 'HazardReportInternal',   component: () => import('@/views/hazard/HazardPlaceholder.vue') },
        { path: 'reports/regulator',  name: 'HazardReportRegulator',  component: () => import('@/views/hazard/HazardPlaceholder.vue') },
      ],
    },

    // ===== 巡查检查（菜单名称与层级对齐平台「巡查检查」模块） =====
    {
      path: '/unit/patrol',
      component: DefaultLayout,
      children: [
        // 占位页：按 route.name 读取 src/views/patrol/patrol-pages.ts 配置渲染
        { path: '', name: 'PatrolHome', component: () => import('@/views/patrol/PatrolPlaceholder.vue') },
        { path: 'tasks', name: 'PatrolTaskList', component: () => import('@/views/patrol/PatrolPlaceholder.vue') },
        { path: 'forms', name: 'PatrolFormList', component: () => import('@/views/patrol/PatrolPlaceholder.vue') },
        { path: 'locations', name: 'PatrolLocationList', component: () => import('@/views/patrol/PatrolPlaceholder.vue') },
        { path: 'plans', name: 'PatrolPlanList', component: () => import('@/views/patrol/PatrolPlaceholder.vue') },
        { path: 'abnormal', name: 'PatrolAbnormalList', component: () => import('@/views/patrol/PatrolPlaceholder.vue') },
        { path: 'reports', name: 'PatrolReportList', component: () => import('@/views/patrol/PatrolPlaceholder.vue') },
        { path: 'notices', name: 'PatrolNoticeList', component: () => import('@/views/patrol/PatrolPlaceholder.vue') },
      ],
    },

    // ===== 设备设施管理（菜单名称与层级对齐平台「设备管理」模块） =====
    {
      path: '/device-facility',
      component: DefaultLayout,
      children: [
        // 真实页：复用设备台账与保养计划组件
        { path: 'ledger', name: 'DeviceFacilityLedger', component: () => import('@/views/device/DeviceList.vue') },
        { path: 'maintenance/plans', name: 'DeviceFacilityMaintenancePlans', component: () => import('@/views/maintenance/PlanList.vue') },
        // 占位页：按 route.name 读取 src/views/device-facility/facility-pages.ts 配置渲染
        { path: 'maintenance/standard', name: 'DeviceFacilityMaintenanceStandard', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'maintenance/tasks', name: 'DeviceFacilityMaintenanceTasks', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'maintenance/records', name: 'DeviceFacilityMaintenanceRecords', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'monitor/status', name: 'DeviceFacilityMonitorStatus', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'monitor/scene', name: 'DeviceFacilityMonitorScene', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        // 真实页：消防水系统监测（垂直三段：核心数据 / 组态 / 报警记录）
        { path: 'monitor/fire-water', name: 'DeviceFacilityMonitorFireWater', component: () => import('@/views/subsystem/FireWaterMonitor.vue') },
        { path: 'monitor/fire-gas', name: 'DeviceFacilityMonitorFireGas', component: () => import('@/views/subsystem/GasExtinguishMonitor.vue') },
        { path: 'monitor/fire-smoke', name: 'DeviceFacilityMonitorFireSmoke', component: () => import('@/views/subsystem/SmokeExhaustMonitor.vue') },
        { path: 'report/alarm', name: 'DeviceFacilityReportAlarm', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'report/device', name: 'DeviceFacilityReportDevice', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'log/event', name: 'DeviceFacilityLogEvent', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'rule/custom-event', name: 'DeviceFacilityRuleCustomEvent', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'rule/plan-point', name: 'DeviceFacilityRulePlanPoint', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'rule/data-fetch', name: 'DeviceFacilityRuleDataFetch', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'rule/data-push', name: 'DeviceFacilityRuleDataPush', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        { path: 'rule/strategy', name: 'DeviceFacilityRuleStrategy', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
        // 真实页：组态配置（画面列表 + 编辑器）与图元管理（编辑器内入口）
        { path: 'rule/scene-config', name: 'DeviceFacilityRuleSceneConfig', component: () => import('@/views/device-facility/SceneConfigList.vue') },
        { path: 'rule/scene-config/:id/editor', name: 'DeviceFacilityRuleSceneEditor', component: () => import('@/views/device-facility/SceneEditor.vue') },
        { path: 'rule/symbol-library', name: 'DeviceFacilityRuleSymbolLibrary', component: () => import('@/views/device-facility/SymbolLibraryPage.vue') },
        { path: 'notify/alarm-push', name: 'DeviceFacilityNotifyAlarmPush', component: () => import('@/views/device-facility/DeviceFacilityPlaceholder.vue') },
      ],
    },

    // ===== 安全概览（原「安全管理›安全概览」升为一级菜单） =====
    {
      path: '/unit',
      component: DefaultLayout,
      children: [
        { path: 'dashboard', name: 'OverviewSituation', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'data', name: 'OverviewData', component: () => import('@/views/shared/ModulePlaceholder.vue') },
      ],
    },

    // ===== 值守与应急（值守 / 告警 / 应急 / 通知） =====
    {
      path: '/unit/duty',
      component: DefaultLayout,
      children: [
        { path: '', name: 'DutyHome', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'schedule', name: 'DutySchedule', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'records', name: 'DutyRecords', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'checkin', name: 'DutyCheckin', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'handover', name: 'DutyHandover', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'emergency/plans', name: 'DutyEmergencyPlans', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'emergency/supplies', name: 'DutyEmergencySupplies', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'emergency/incidents', name: 'DutyEmergencyIncidents', component: () => import('@/views/shared/ModulePlaceholder.vue') },
      ],
    },
    {
      path: '/unit/alarms',
      component: DefaultLayout,
      children: [
        { path: '', name: 'AlarmList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'records', name: 'AlarmRecords', component: () => import('@/views/shared/ModulePlaceholder.vue') },
      ],
    },
    {
      path: '/unit/notifications',
      component: DefaultLayout,
      children: [
        { path: '', name: 'NotificationList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
      ],
    },

    // ===== 培训与演练 =====
    {
      path: '/unit/training',
      component: DefaultLayout,
      children: [
        { path: '', name: 'TrainingHome', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'plans', name: 'TrainingPlanList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'records', name: 'TrainingRecordList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'exams', name: 'TrainingExamList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'knowledge', name: 'TrainingKnowledgeList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'drills/plans', name: 'DrillPlanList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'drills', name: 'DrillRecordList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'drills/evaluations', name: 'DrillEvaluationList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
      ],
    },

    // ===== 消防维保（业主视角） =====
    {
      path: '/unit/maintenance',
      component: DefaultLayout,
      children: [
        { path: '', name: 'MaintHome', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'contracts', name: 'MaintContractList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'plans', name: 'MaintPlanList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'tasks', name: 'MaintTaskList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'records', name: 'MaintRecordList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'reports', name: 'MaintReportList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'ledger', name: 'MaintLedgerList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'standards', name: 'MaintStandardList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'faults', name: 'MaintFaultList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'todo', name: 'MaintTodoList', component: () => import('@/views/shared/ModulePlaceholder.vue') },
      ],
    },

    // ===== 特种作业管理 =====
    {
      path: '/unit/special-work',
      component: DefaultLayout,
      children: [
        { path: '', name: 'SpecialWorkHome', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'hot-work', name: 'SpecialWorkHot', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'welding', name: 'SpecialWorkWelding', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'height', name: 'SpecialWorkHeight', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'confined-space', name: 'SpecialWorkConfined', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'temp-power', name: 'SpecialWorkPower', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'applications', name: 'SpecialWorkApply', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'approvals', name: 'SpecialWorkApprove', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'watch', name: 'SpecialWorkWatch', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'records', name: 'SpecialWorkRecord', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'personnel', name: 'SpecialWorkPersonnel', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'certificates', name: 'SpecialWorkCert', component: () => import('@/views/shared/ModulePlaceholder.vue') },
      ],
    },

    // ===== 安全档案 =====
    {
      path: '/unit/safety-archive',
      component: DefaultLayout,
      children: [
        { path: '', name: 'ArchiveHome', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'unit', name: 'ArchiveUnit', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'facility', name: 'ArchiveFacility', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'policy', name: 'ArchivePolicy', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'plan', name: 'ArchivePlan', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'license', name: 'ArchiveLicense', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'ledger', name: 'ArchiveLedger', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'records', name: 'ArchiveRecord', component: () => import('@/views/shared/ModulePlaceholder.vue') },
        { path: 'borrow', name: 'ArchiveBorrow', component: () => import('@/views/shared/ModulePlaceholder.vue') },
      ],
    },

    // ===== 项目管理（运营商侧：项目档案 / 项目详情 / 三个台账） =====
    // 需求依据 docs/项目管理/product-design.md
    {
      path: '/projects',
      component: DefaultLayout,
      children: [
        { path: '', name: 'ProjectArchive', component: () => import('@/views/operator-project/ProjectList.vue') },
        { path: ':id', name: 'ProjectDetail', component: () => import('@/views/operator-project/ProjectDetail.vue'), meta: { hidden: true } },
      ],
    },
    {
      path: '/managed',
      component: DefaultLayout,
      children: [
        { path: 'key-units', name: 'ManagedKeyUnits', component: () => import('@/views/operator-project/ManagedUnitList.vue'), props: { kind: 'enterprise' } },
        { path: 'families', name: 'ManagedFamilies', component: () => import('@/views/operator-project/ManagedUnitList.vue'), props: { kind: 'family' } },
        { path: 'small-venues', name: 'ManagedSmallVenues', component: () => import('@/views/operator-project/ManagedUnitList.vue'), props: { kind: 'venue' } },
      ],
    },

    // ===== 跳转式域首页（>10 模块的大域，占位页，后续填充） =====
    {
      path: '/device',
      component: DefaultLayout,
      children: [
        { path: '', name: 'DeviceOverview', component: () => import('@/views/device/Overview.vue') },
        { path: 'list', name: 'DeviceList', component: () => import('@/views/device/DeviceList.vue') },
      ],
    },
    {
      path: '/iot',
      component: DefaultLayout,
      children: [
        { path: '', name: 'IotOverview', component: () => import('@/views/iot/Overview.vue') },
      ],
    },

    // ===== 智慧消防 · 子系统实时状态监测（历史路径，兼容旧链接） =====
    // 三系统监测页已迁至 /device-facility/monitor/*，旧路径重定向过去
    {
      path: '/fire',
      component: DefaultLayout,
      children: [
        { path: 'pipeline', redirect: '/device-facility/monitor/fire-water' },
        { path: 'gas', redirect: '/device-facility/monitor/fire-gas' },
        { path: 'smoke', redirect: '/device-facility/monitor/fire-smoke' },
        // 组态总览无菜单入口，仅保留 URL 可达
        { path: 'pipeline/topology', name: 'FirePipelineTopology', component: () => import('@/views/subsystem/PipelineTopology.vue') },
      ],
    },
    {
      path: '/platform',
      component: DefaultLayout,
      children: [
        { path: '', name: 'PlatformOverview', component: () => import('@/views/platform/Overview.vue') },
      ],
    },
    {
      path: '/admin',
      component: DefaultLayout,
      children: [
        { path: '', name: 'AdminOverview', component: () => import('@/views/admin/Overview.vue') },
        { path: 'enterpriseManagement/index', name: 'EnterpriseList', component: () => import('@/views/admin/EnterpriseList.vue') },
        { path: 'enterpriseManagement/detail', name: 'EnterpriseDetail', component: () => import('@/views/admin/EnterpriseDetail.vue'), meta: { hidden: true } },
        { path: 'users', name: 'UserList', component: () => import('@/views/admin/UserList.vue') },
        { path: 'positions', name: 'PositionList', component: () => import('@/views/admin/PositionList.vue') },
        { path: 'bigscreens', name: 'BigscreenList', component: () => import('@/views/admin/BigscreenList.vue') },
      ],
    },

    // ===== 企业管理（M1 企业用户管理） =====
    {
      path: '/enterprise',
      component: DefaultLayout,
      children: [
        { path: 'members', name: 'EnterpriseMembers', component: () => import('@/views/enterprise/Members.vue') },
        { path: 'positions', name: 'EnterprisePositions', component: () => import('@/views/enterprise/PositionManage.vue') },
      ],
    },

    // ===== 复工复产管理 =====
    {
      path: '/resumption',
      component: DefaultLayout,
      children: [
        { path: '', name: 'ResumptionPlanList', component: () => import('@/views/resumption/PlanList.vue') },
        { path: ':id', name: 'ResumptionPlanDetail', component: () => import('@/views/resumption/PlanDetail.vue'), meta: { hidden: true } },
      ],
    },

    // ===== 协同工作（社会单位 — 待办/已办/发起；流程编排/协同监控复用 /system/*） =====
    {
      path: '/collab/task',
      component: DefaultLayout,
      children: [
        { path: 'pending', name: 'CollabTaskPending', component: () => import('@/views/collab/CollabTaskPending.vue') },
        { path: 'completed', name: 'CollabTaskCompleted', component: () => import('@/views/collab/CollabTaskCompleted.vue') },
        { path: 'started', name: 'CollabTaskStarted', component: () => import('@/views/collab/CollabTaskStarted.vue') },
      ],
    },

    // ===== 兼容重定向（/workflow/* → /system/*；/collab/flow/* → /system/*） =====
    {
      path: '/workflow',
      redirect: '/system/template',
    },
    { path: '/workflow/template', redirect: '/system/template' },
    { path: '/workflow/template/config/:id?', redirect: to => ({ path: to.params.id ? `/system/template/config/${to.params.id}` : '/system/template/config', query: to.query }) },
    { path: '/workflow/monitor', redirect: '/system/monitor' },
    { path: '/workflow/order/:id', redirect: to => `/system/order/${to.params.id}` },
    { path: '/collab/flow/template', redirect: '/system/template' },
    { path: '/collab/flow/monitor', redirect: '/system/monitor' },

    // ===== 兼容重定向（社会单位侧占位「项目管理」→ 运营商侧「项目运营」） =====
    // 两个分组是同一功能定位，占位分组已下线，旧链接统一指向实装的项目档案页。
    { path: '/unit/projects', redirect: '/projects' },
    { path: '/unit/projects/:pathMatch(.*)*', redirect: '/projects' },
  ],
})

// ===== 全局路由守卫 =====
router.beforeEach((to) => {
  const token = localStorage.getItem('auth_token')
  const isPublicPage = to.path === '/login' || to.path.startsWith('/portal') || to.path.startsWith('/test-data') || to.path === '/agent'

  if (!token && !isPublicPage) {
    // from=guard：标记该 redirect 来自路由守卫，登录后回跳用户原本要去的页面。
    // 无此标记的 redirect（地址栏残留 / 手工输入）登录后统一进工作台，见 Login.vue。
    return { path: '/login', query: { redirect: to.fullPath, from: 'guard' } }
  }

  // 已登录访问登录页 → 跳转工作台
  if (token && to.path === '/login') {
    return { path: '/workbench' }
  }

  // 系统角色路由保护
  const systemRole = localStorage.getItem('system-role')
  const isAdminRoute = to.path.startsWith('/admin')
  const isBusinessRoute = to.path.startsWith('/system/monitor')
    || to.path.startsWith('/system/order')
    || to.path.startsWith('/system/dashboard')
    || to.path.startsWith('/maintenance')
    || to.path.startsWith('/device')
    || to.path.startsWith('/iot')
    || to.path.startsWith('/fire')

  if (systemRole && isBusinessRoute) {
    // 系统角色用户不能访问业务域路由
    return { path: '/workbench' }
  }

  // 系统角色用户访问根路由（大屏）→ 工作台（校园大屏 POC 期间放行）
  if (systemRole && (to.path === '/' || to.path.startsWith('/gongmao'))
    && !to.path.startsWith('/landing/campus')
  ) {
    return { path: '/workbench' }
  }

  if (!systemRole && isAdminRoute) {
    // 普通用户不能访问管理路由
    return { path: '/workbench' }
  }
})

export default router
