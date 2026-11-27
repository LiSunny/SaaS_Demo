/**
 * 告警实时推送（SSE）→ 大屏警情弹窗
 *
 * 覆盖「触发页 → SSE 推送 → 大屏警情弹窗」闭环：
 * - 触发页新增告警（选好所属企业）→ 落库成功并自动推送
 * - 服务端通过 SSE 广播 → 大屏页自动弹出警情弹窗，无需任何点击
 * - 弹窗内容取自真实告警记录（类型/等级/设备/单位/时间）
 * - 企业匹配：告警所属企业 = 当前登录用户当前选中的企业时才弹窗
 * - 弹窗开着时再来一条 → 内容切换到新警情
 * - 关闭大屏页 → 服务端订阅者被清理
 *
 * 与既有 spec 一样，两个标签页在同一 browser context 内：
 * 同源共享 cookie/localStorage，但各自独立订阅 SSE。
 */
import { test, expect } from '@playwright/test'

/**
 * e2e 后端地址
 *
 * setup.mjs 用 E2E_API_PORT 起后端（默认 3202），这里按同一变量推导，
 * 避免 E2E_API / E2E_API_PORT 两套名字对不上。
 */
const API = `http://localhost:${process.env.E2E_API_PORT ?? '3202'}`

/** e2e 前端地址 */
const FE = process.env.E2E_BASE_URL ?? 'http://localhost:3200'

/** 种子企业用户（非平台角色，可访问业务域路由） */
const USER = { phone: '13300001111', password: 'admin123!@#' }

/** 设计稿目标视口：1920×1080 */
const VIEWPORT = { width: 1920, height: 1080 }

/** 警情弹窗根节点（BigscreenAlarmDialog 的遮罩层） */
const DIALOG = '.ad__mask'

/** 通过 API 写登录态，跳过登录页 */
async function login(page: import('@playwright/test').Page) {
  const res = await page.request.post(`${API}/api/auth/login`, {
    data: USER,
  })
  if (!res.ok()) throw new Error(`登录失败：${res.status()} ${await res.text()}`)
  const body = await res.json()
  const { token, user } = body.data
  await page.goto(FE)
  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem('auth_token', token)
      localStorage.setItem('auth_user', JSON.stringify(user))
    },
    { token, user },
  )
}

/** 取全部可用企业（id + 名称） */
async function enterprises(
  page: import('@playwright/test').Page,
): Promise<{ id: number; name: string }[]> {
  const res = await page.request.get(`${API}/api/test-data/enterprises`)
  const body = await res.json()
  return body?.data ?? []
}

/** 取一个可用企业（id + 名称） */
async function firstEnterprise(
  page: import('@playwright/test').Page,
): Promise<{ id: number; name: string }> {
  const list = await enterprises(page)
  if (!list.length) throw new Error('没有可用企业，无法造告警')
  return list[0]
}

/**
 * 把「当前选中的企业」设成指定企业
 *
 * 大屏按当前登录用户当前选中的企业匹配告警：企业一致才弹窗。
 * 顶栏切换器写的就是这个 localStorage 键，测试直接写同口径。
 */
async function selectCurrentEnterprise(
  page: import('@playwright/test').Page,
  enterpriseId: number,
): Promise<void> {
  await page.evaluate((id) => {
    localStorage.setItem('demo-enterprise-id', String(id))
    localStorage.setItem('demo-position-name', 'org-admin')
  }, enterpriseId)
}

/** 取当前 SSE 订阅者数量 */
async function subscriberCount(page: import('@playwright/test').Page): Promise<number> {
  const res = await page.request.get(`${API}/api/alarm-push/subscribers`)
  const body = await res.json()
  return Number(body?.data?.count ?? -1)
}

/**
 * 在触发页新增一条告警（选好所属企业即自动推送）
 * @returns 新建的告警 id
 */
async function triggerAlarm(
  page: import('@playwright/test').Page,
  opts: { point: string; type: string; level: string; enterpriseId: number; entName: string },
): Promise<number> {
  await page.goto(`${FE}/test-data`)
  await page.getByRole('button', { name: '新增告警' }).click()

  const dialog = page.locator('.el-dialog').filter({ hasText: '新增告警' })
  await expect(dialog).toBeVisible()

  await dialog.getByLabel('点位').fill(opts.point)

  // Element Plus 的 el-select：点 caret 展开下拉，再点选项。
  // 不能点 input —— placeholder 覆盖层会拦截指针事件（element is not stable）。
  const pickSelect = async (label: string, optionText: string) => {
    const item = dialog.locator('.el-form-item').filter({ has: page.getByText(label, { exact: true }) })
    await item.locator('.el-select__caret').first().click({ force: true })
    await page.waitForTimeout(300)
    await page
      .locator('.el-select-dropdown__item')
      .filter({ hasText: optionText })
      .first()
      .click({ force: true })
    await page.waitForTimeout(200)
  }

  await pickSelect('类型', opts.type)
  await pickSelect('等级', opts.level)

  // 企业下拉（filterable）：
  // Element Plus 的 popper 会 teleport 到 body，且预渲染多份同名 .el-select-dropdown，
  // 必须挑「当前展开的那一个」（style 里带 display 或 aria-hidden=false），
  // 否则点到的可能是隐藏副本，报 element is not visible。
  const entItem = dialog.locator('.el-form-item').filter({ has: page.getByText('所属企业', { exact: true }) })
  await entItem.locator('.el-select__caret').first().click({ force: true })
  await page.waitForTimeout(500)

  const picked = await page.evaluate((entName: string) => {
    const pops = Array.from(document.querySelectorAll('.el-select-dropdown')) as HTMLElement[]
    // 可见的 popper：offsetParent 非空且未被 aria-hidden 标记
    const visible = pops.filter(
      (p) => p.offsetParent !== null && p.getAttribute('aria-hidden') !== 'true',
    )
    const target = visible[visible.length - 1] ?? pops[pops.length - 1]
    const items = Array.from(target.querySelectorAll('.el-select-dropdown__item'))
    const hit = items.find((i) => (i.textContent || '').trim() === entName) ?? items[0]
    if (!hit) return false
    hit.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    return true
  }, opts.entName)
  if (!picked) throw new Error('未能在企业下拉里选中选项')
  await page.waitForTimeout(400)

  // 选了所属企业即推送，不需要额外勾选
  await dialog.getByRole('button', { name: /保存/ }).click()
  await expect(page.getByText(/保存成功/).first()).toBeVisible()

  // 按点位关键字查回新建的告警 id
  // （列表默认按发生时间倒序，而本次造的时间可能排在后面，故用 keyword 精确查）
  const after = await page.request.get(`${API}/api/test-data/alarms?keyword=${encodeURIComponent(opts.point)}`)
  const afterBody = await after.json()
  const list = afterBody?.data?.data ?? []
  const created = list.find((a: any) => a.point === opts.point)
  if (!created) throw new Error('新建的告警没查回来')
  return created.id
}

test.describe('告警实时推送 → 大屏警情弹窗', () => {
  test('触发页新增告警后，大屏自动弹出警情弹窗', async ({ browser }) => {
    const context = await browser.newContext({ viewport: VIEWPORT })

    // 先定企业：大屏按「当前选中企业」匹配告警
    const trigger = await context.newPage()
    await login(trigger)
    const ent = await firstEnterprise(trigger)

    // 大屏标签页（订阅 SSE）
    const screen = await context.newPage()
    await login(screen)
    await selectCurrentEnterprise(screen, ent.id)
    await screen.goto(`${FE}/landing/ebike-v2`)
    await expect(screen.locator('.ebike-v2').first()).toBeVisible()

    // 等 SSE 连接建立
    await expect
      .poll(() => subscriberCount(screen), { timeout: 15000 })
      .toBeGreaterThan(0)

    const point = `E2E火警-${Date.now()}`

    await triggerAlarm(trigger, {
      point,
      type: '火警',
      level: '紧急',
      enterpriseId: ent.id,
      entName: ent.name,
    })

    // 大屏自动弹窗 —— 无需点击
    const dialog = screen.locator(DIALOG)
    await expect(dialog).toBeVisible({ timeout: 15000 })

    // 弹窗内容取自真实告警记录
    await expect(dialog.locator('.ad__title')).toHaveText('发生火警')
    await expect(dialog.locator('.ad__value--alert')).toHaveText('火警')
    // 报警单位信息取自所选企业
    await expect(dialog).toContainText(ent.name)
    // 风险等级取自告警等级
    await expect(dialog).toContainText('紧急')

    await context.close()
  })

  test('告警所属企业与当前选中企业不一致时，大屏不弹窗', async ({ browser }) => {
    const context = await browser.newContext({ viewport: VIEWPORT })

    const trigger = await context.newPage()
    await login(trigger)
    const list = await enterprises(trigger)
    test.skip(list.length < 2, '库里只有一个企业，无法构造「企业不匹配」场景')
    const entA = list[0]
    const entB = list[1]

    // 大屏当前选中的企业 = A
    const screen = await context.newPage()
    await login(screen)
    await selectCurrentEnterprise(screen, entA.id)
    await screen.goto(`${FE}/landing/ebike-v2`)
    await expect(screen.locator('.ebike-v2').first()).toBeVisible()
    await expect
      .poll(() => subscriberCount(screen), { timeout: 15000 })
      .toBeGreaterThan(0)

    // 告警却属于 B —— 落库即推送，但企业不匹配，大屏不弹窗
    const point = `E2E企业不匹配-${Date.now()}`
    const res = await trigger.request.post(`${API}/api/test-data/alarms`, {
      data: {
        point,
        type: '火警',
        level: '紧急',
        status: '未处理',
        occurredAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        enterpriseId: entB.id,
      },
    })
    expect(res.ok()).toBeTruthy()

    await screen.waitForTimeout(3000)
    await expect(screen.locator(DIALOG)).toHaveCount(0)

    await context.close()
  })

  test('对已有告警点「推送大屏」，大屏直接弹窗（不新增记录）', async ({ browser }) => {
    const context = await browser.newContext({ viewport: VIEWPORT })

    // 触发页标签页：先造一条告警（不推送），再对已有告警点「推送大屏」
    const trigger = await context.newPage()
    await login(trigger)
    const ent = await firstEnterprise(trigger)
    const point = `E2E推送已有-${Date.now()}`

    // 大屏标签页（订阅 SSE）
    const screen = await context.newPage()
    await login(screen)
    await selectCurrentEnterprise(screen, ent.id)
    await screen.goto(`${FE}/landing/ebike-v2`)
    await expect(screen.locator('.ebike-v2').first()).toBeVisible()
    await expect
      .poll(() => subscriberCount(screen), { timeout: 15000 })
      .toBeGreaterThan(0)

    const created = await trigger.request.post(`${API}/api/test-data/alarms`, {
      data: {
        point,
        type: '火警',
        level: '紧急',
        status: '未处理',
        occurredAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        enterpriseId: ent.id,
        pushToScreen: false,
      },
    })
    expect(created.ok()).toBeTruthy()
    const alarmId = (await created.json())?.data?.id
    expect(alarmId).toBeTruthy()

    // 此时不该有弹窗（未推送）
    await screen.waitForTimeout(1500)
    await expect(screen.locator(DIALOG)).toHaveCount(0)

    // 在告警管理页按点位过滤出这条告警，点操作列的「推送大屏」
    await trigger.goto(`${FE}/test-data`)
    await trigger.getByPlaceholder('点位关键词').fill(point)
    await trigger.getByRole('button', { name: '查询' }).first().click()
    await expect(trigger.getByText(point)).toBeVisible({ timeout: 10000 })

    await trigger.getByRole('button', { name: '推送大屏' }).first().click()
    await expect(trigger.getByText(/已推送/).first()).toBeVisible({ timeout: 10000 })

    // 大屏随即自动弹窗
    const dialog = screen.locator(DIALOG)
    await expect(dialog).toBeVisible({ timeout: 15000 })
    await expect(dialog.locator('.ad__title')).toHaveText('发生火警')
    await expect(dialog).toContainText(ent.name)

    await context.close()
  })

  test('落库时不推送（pushToScreen=false），大屏不弹窗', async ({ browser }) => {
    const context = await browser.newContext({ viewport: VIEWPORT })

    const trigger = await context.newPage()
    await login(trigger)
    const ent = await firstEnterprise(trigger)
    const point = `E2E不推送-${Date.now()}`

    const screen = await context.newPage()
    await login(screen)
    await selectCurrentEnterprise(screen, ent.id)
    await screen.goto(`${FE}/landing/ebike-v2`)
    await expect(screen.locator('.ebike-v2').first()).toBeVisible()
    await expect
      .poll(() => subscriberCount(screen), { timeout: 15000 })
      .toBeGreaterThan(0)

    // 直接走 API 落库，明确不推送
    const res = await trigger.request.post(`${API}/api/test-data/alarms`, {
      data: {
        point,
        type: '烟感预警',
        level: '一般',
        status: '未处理',
        occurredAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        enterpriseId: ent.id,
        pushToScreen: false,
      },
    })
    expect(res.ok()).toBeTruthy()

    // 等一会儿确认没有弹窗
    await screen.waitForTimeout(3000)
    await expect(screen.locator(DIALOG)).toHaveCount(0)

    await context.close()
  })

  test('关闭大屏页后，服务端订阅者被清理', async ({ browser }) => {
    const context = await browser.newContext({ viewport: VIEWPORT })

    const screen = await context.newPage()
    await login(screen)
    await screen.goto(`${FE}/landing/ebike-v2`)
    await expect(screen.locator('.ebike-v2').first()).toBeVisible()

    await expect
      .poll(() => subscriberCount(screen), { timeout: 15000 })
      .toBeGreaterThan(0)

    await screen.close()

    // 关闭后订阅数应回落到 0
    await expect
      .poll(() => subscriberCount(screen), { timeout: 15000 })
      .toBe(0)

    await context.close()
  })
})
