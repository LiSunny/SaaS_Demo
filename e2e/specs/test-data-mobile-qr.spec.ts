/**
 * /test-data 移动端查看 + 页面内嵌二维码
 *
 * 覆盖三条主线：
 * - 地址全自动生成：本地环境用服务端探测到的局域网 IPv4 + 当前页面端口；
 *   正式环境用当前域名（不在本地体现，故断言「地址不含 localhost 且端口跟随当前页面」）
 * - 二维码是真实 SVG 矩阵（不是占位图）
 * - 同一路由窄屏自动切移动布局：表格 → 只读卡片列表 + 底部悬浮「发告警」
 *
 * 注意：/test-data 是免登录公开页，无需登录态。
 */
import { test, expect, type Page } from '@playwright/test'

const API = `http://localhost:${process.env.E2E_API_PORT ?? '3202'}`
const FE = process.env.E2E_BASE_URL ?? 'http://localhost:3200'

/** 桌面视口 */
const DESKTOP = { width: 1440, height: 900 }
/** 手机视口（iPhone 14 级别） */
const MOBILE = { width: 390, height: 844 }

/** 自建记录统一前缀：收尾只删带此前缀的记录，绝不碰库里其它数据 */
const PREFIX = 'E2E移动发告警-'

/** 取一个可用企业（id + 名称） */
async function firstEnterprise(page: Page): Promise<{ id: number; name: string }> {
  const res = await page.request.get(`${API}/api/test-data/enterprises`)
  const body = await res.json()
  const list = body?.data ?? []
  if (!list.length) throw new Error('没有可用企业，无法造告警')
  return { id: list[0].id, name: list[0].name }
}

/**
 * 收尾清理：只删除本次自建（带统一前缀）的告警。
 *
 * 不做任何「按 id 全删」或「按条件宽匹配删除」的动作，避免误删共享库里的既有数据。
 */
async function cleanupCreatedAlarms(page: Page) {
  const res = await page.request.get(`${API}/api/test-data/alarms?keyword=${encodeURIComponent(PREFIX)}&size=100`)
  const body = await res.json()
  const list = body?.data?.data ?? []
  for (const a of list) {
    if (typeof a?.point === 'string' && a.point.startsWith(PREFIX)) {
      await page.request.delete(`${API}/api/test-data/alarms/${a.id}`)
    }
  }
}

/** 种子企业用户（非平台角色，可访问业务域路由） */
const USER = { phone: '13300001111', password: 'admin123!@#' }

/**
 * 通过 API 写登录态，跳过登录页
 *
 * 大屏页 `/landing/ebike-v2` 需要登录态才能渲染（未登录会被路由守卫弹回登录页）。
 */
async function login(page: Page) {
  const res = await page.request.post(`${API}/api/auth/login`, { data: USER })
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

/** 取当前 SSE 订阅者数量 */
async function subscriberCount(page: Page): Promise<number> {
  const res = await page.request.get(`${API}/api/alarm-push/subscribers`)
  const body = await res.json()
  return Number(body?.data?.count ?? -1)
}

/**
 * 把「当前选中的企业」设成指定企业
 *
 * 大屏按当前登录用户当前选中的企业匹配告警：企业一致才弹窗。
 * 顶栏切换器写的就是这个 localStorage 键，测试直接写同口径。
 */
async function selectCurrentEnterprise(page: Page, enterpriseId: number): Promise<void> {
  await page.evaluate((id) => {
    localStorage.setItem('demo-enterprise-id', String(id))
    localStorage.setItem('demo-position-name', 'org-admin')
  }, enterpriseId)
}

/** 按点位查告警，拿它所属的企业 id */
async function enterpriseIdOfPoint(page: Page, point: string): Promise<number> {
  const res = await page.request.get(`${API}/api/test-data/alarms?keyword=${encodeURIComponent(point)}`)
  const body = await res.json()
  const list = body?.data?.data ?? []
  const hit = list.find((a: any) => a.point === point)
  if (!hit) throw new Error(`没查到告警「${point}」`)
  return Number(hit.enterpriseId)
}

test.describe('/test-data 移动端 + 二维码', () => {
  test('服务端：局域网地址端点返回非回环 IPv4', async ({ page }) => {
    const res = await page.request.get(`${API}/api/test-data/network-addresses`)
    expect(res.ok()).toBeTruthy()
    const body = await res.json()
    const list: string[] = body?.data?.addresses ?? []

    expect(Array.isArray(list)).toBeTruthy()
    expect(list.length).toBeGreaterThan(0)
    for (const ip of list) {
      expect(ip).toMatch(/^\d+\.\d+\.\d+\.\d+$/)
      expect(ip).not.toMatch(/^127\./) // 排除回环
      expect(ip).not.toMatch(/^169\.254\./) // 排除链路本地
    }
  })

  test('局域网地址真实可达（手机扫到就能打开）', async ({ page }) => {
    const res = await page.request.get(`${API}/api/test-data/network-addresses`)
    const ips: string[] = (await res.json())?.data?.addresses ?? []
    expect(ips.length).toBeGreaterThan(0)

    const fePort = new URL(FE).port
    // 用局域网 IP 直接访问前端页面：这就是手机扫码后要走的那条链路
    const target = `http://${ips[0]}:${fePort}/test-data`
    const r = await page.request.get(target, { timeout: 10000 })
    expect(r.ok()).toBeTruthy()
    expect(await r.text()).toContain('id="app"')
  })

  test('桌面端：二维码是真实 SVG 矩阵，地址自动生成（局域网 IP + 当前页面端口）', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto(`${FE}/test-data`)
    await expect(page.locator('.test-data-page')).toBeVisible()

    // 取服务端探测到的首个局域网 IP，后面用来比对二维码地址
    const res = await page.request.get(`${API}/api/test-data/network-addresses`)
    const ips: string[] = (await res.json())?.data?.addresses ?? []
    expect(ips.length).toBeGreaterThan(0)

    await page.getByRole('button', { name: '手机扫码查看' }).click()
    const dialog = page.locator('.el-dialog').filter({ hasText: '手机扫码查看告警' })
    await expect(dialog).toBeVisible()

    // 真实二维码：SVG 里有位矩阵 path
    await expect(dialog.locator('.qr-code svg')).toBeVisible({ timeout: 10000 })
    expect(await dialog.locator('.qr-code svg path').count()).toBeGreaterThan(0)

    // 地址全自动生成：局域网 IP + 当前页面端口 + /test-data
    const addr = (await dialog.locator('.qr-addr').innerText()).trim()
    expect(addr).toMatch(/^https?:\/\//)
    expect(addr).toContain('/test-data')
    expect(addr).not.toContain('localhost')
    expect(addr).toContain(ips[0])
    const fePort = new URL(FE).port
    if (fePort) expect(addr).toContain(`:${fePort}`)
  })

  test('二维码可被扫描：解码结果 == 目标页面地址', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto(`${FE}/test-data`)
    await expect(page.locator('.test-data-page')).toBeVisible()

    await page.getByRole('button', { name: '手机扫码查看' }).click()
    const dialog = page.locator('.el-dialog').filter({ hasText: '手机扫码查看告警' })
    await expect(dialog.locator('.qr-code svg')).toBeVisible({ timeout: 10000 })

    const addr = (await dialog.locator('.qr-addr').innerText()).trim()

    // 浏览器内置条码识别（Chrome 83+）：把页面上的 SVG 二维码画进 canvas 后解码，
    // 验证「扫码得到的东西」确实是目标地址 —— 这比断言 DOM 存在更接近真实使用。
    const supported = await page.evaluate(() => typeof (window as any).BarcodeDetector === 'function')
    test.skip(!supported, '当前浏览器不支持 BarcodeDetector，无法做解码校验')

    const decoded = await page.evaluate(async () => {
      const svgEl = document.querySelector('.qr-code svg') as SVGElement
      const svgText = new XMLSerializer().serializeToString(svgEl)
      const img = new Image()
      img.width = 400
      img.height = 400
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('SVG 转图片失败'))
        img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgText)))}`
      })
      const canvas = document.createElement('canvas')
      canvas.width = 400
      canvas.height = 400
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, 400, 400)
      ctx.drawImage(img, 0, 0, 400, 400)
      const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] })
      const results = await detector.detect(canvas)
      return results?.[0]?.rawValue ?? ''
    })

    expect(decoded).toBe(addr)
  })

  test('用内网 IP 访问时：二维码地址直接取当前 origin（正式环境同款逻辑）', async ({ page }) => {
    const res = await page.request.get(`${API}/api/test-data/network-addresses`)
    const ips: string[] = (await res.json())?.data?.addresses ?? []
    expect(ips.length).toBeGreaterThan(0)

    const fePort = new URL(FE).port
    const lanUrl = `http://${ips[0]}:${fePort}/test-data`

    // 用内网 IP 打开页面（等价于「当前域名手机已直达」的情形 = 正式环境）
    await page.setViewportSize(DESKTOP)
    await page.goto(lanUrl)
    await expect(page.locator('.test-data-page')).toBeVisible()

    await page.getByRole('button', { name: '手机扫码查看' }).click()
    const dialog = page.locator('.el-dialog').filter({ hasText: '手机扫码查看告警' })
    await expect(dialog.locator('.qr-code svg')).toBeVisible({ timeout: 10000 })

    // 不再二次拼装，直接就是当前 origin + 路径
    const addr = (await dialog.locator('.qr-addr').innerText()).trim()
    expect(addr).toBe(lanUrl)
  })

  test('窄屏：同一路由自动切移动布局（只读卡片 + 悬浮发送按钮）', async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await page.goto(`${FE}/test-data`)
    await expect(page.locator('.test-data-page')).toBeVisible()

    // 移动布局生效
    await expect(page.locator('.m-cards--alarms')).toBeVisible()
    await expect(page.locator('.m-card').first()).toBeVisible({ timeout: 10000 })

    // 桌面表格不再渲染
    await expect(page.locator('.el-table')).toHaveCount(0)

    // 只读：不出现编辑 / 删除入口
    await expect(page.getByRole('button', { name: '编辑' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '删除' })).toHaveCount(0)

    // 推送入口不在列表页（只在详情页）
    await expect(page.getByRole('button', { name: '推送大屏' })).toHaveCount(0)
    // 卡片可点，带进入详情的箭头
    await expect(page.locator('.m-card__arrow').first()).toBeVisible()

    // 手机上不需要扫自己：桌面专属的扫码入口不渲染
    await expect(page.getByRole('button', { name: '手机扫码查看' })).toHaveCount(0)

    // 底部悬浮「发告警」
    await expect(page.locator('.m-fab')).toBeVisible()
    await expect(page.locator('.m-fab')).toContainText('发告警')
  })

  test('窄屏：点卡片进详情页 → 详情页点「推送大屏」→ 大屏自动弹窗', async ({ browser }) => {
    const context = await browser.newContext()

    // 手机端：列表 → 详情 → 推送（先确定要推送哪条告警、它属于哪个企业）
    const mobile = await context.newPage()
    await mobile.setViewportSize(MOBILE)
    await mobile.goto(`${FE}/test-data`)
    await expect(mobile.locator('.m-cards--alarms')).toBeVisible()
    await expect(mobile.getByRole('button', { name: '推送大屏' })).toHaveCount(0)

    const point = (await mobile.locator('.m-card__title').first().innerText()).trim()
    const alarmEnterpriseId = await enterpriseIdOfPoint(mobile, point)

    // 大屏页（桌面视口，订阅 SSE）：当前选中企业 = 这条告警所属企业，才会弹窗
    const screen = await context.newPage()
    await screen.setViewportSize(DESKTOP)
    await login(screen)
    await selectCurrentEnterprise(screen, alarmEnterpriseId)
    await screen.goto(`${FE}/landing/ebike-v2`)
    await expect(screen.locator('.ebike-v2').first()).toBeVisible()
    await expect.poll(() => subscriberCount(screen), { timeout: 15000 }).toBeGreaterThan(0)

    // 点第一条卡片 → 进详情页
    await mobile.locator('.m-card').first().click()
    await expect(mobile).toHaveURL(/\/test-data\/alarm\/\d+/)
    await expect(mobile.locator('.ad-hero__point')).toHaveText(point)
    // 详情页展示告警 / 设备 / 企业三块信息
    await expect(mobile.locator('.ad-card')).toHaveCount(3)
    await expect(mobile.getByText('发生时间')).toBeVisible()

    // 详情页点「推送大屏」
    const push = mobile.getByRole('button', { name: '推送大屏' })
    await expect(push).toBeVisible()
    await push.click()
    await expect(mobile.getByText(/已推送/).first()).toBeVisible({ timeout: 10000 })

    // 大屏随即自动弹窗 —— 手机上点一下，大屏就出警情
    const dialog = screen.locator('.ad__mask')
    await expect(dialog).toBeVisible({ timeout: 15000 })
    await expect(dialog.locator('.ad__title')).toHaveText(/发生/)

    // 返回回到列表
    await mobile.locator('.ad-back').click()
    await expect(mobile).toHaveURL(/\/test-data$/)

    await context.close()
  })

  test('桌面端：列表页操作列仍保留「推送大屏」（只有 App 改成详情页入口）', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto(`${FE}/test-data`)
    await expect(page.locator('.el-table').first()).toBeVisible()
    await expect(page.getByRole('button', { name: '推送大屏' }).first()).toBeVisible()
  })

  test('窄屏：底部悬浮按钮可快速发告警并落库', async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await page.goto(`${FE}/test-data`)
    await expect(page.locator('.m-fab')).toBeVisible()

    const ent = await firstEnterprise(page)
    const point = `${PREFIX}${Date.now()}`

    await page.locator('.m-fab').click()
    const dialog = page.locator('.el-dialog').filter({ hasText: '新增告警' })
    await expect(dialog).toBeVisible()

    await dialog.getByLabel('点位').fill(point)

    // 企业下拉（filterable）：popper 会 teleport 到 body 且预渲染多份同名 dropdown，
    // 必须挑当前可见的那一份
    const entItem = dialog.locator('.el-form-item').filter({ has: page.getByText('所属企业', { exact: true }) })
    await entItem.locator('.el-select__caret').first().click({ force: true })
    await page.waitForTimeout(500)
    const picked = await page.evaluate((entName: string) => {
      const pops = Array.from(document.querySelectorAll('.el-select-dropdown')) as HTMLElement[]
      const visible = pops.filter((p) => p.offsetParent !== null && p.getAttribute('aria-hidden') !== 'true')
      const target = visible[visible.length - 1] ?? pops[pops.length - 1]
      const items = Array.from(target.querySelectorAll('.el-select-dropdown__item'))
      const hit = items.find((i) => (i.textContent || '').trim() === entName) ?? items[0]
      if (!hit) return false
      hit.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      return true
    }, ent.name)
    expect(picked).toBeTruthy()
    await page.waitForTimeout(400)

    await dialog.getByRole('button', { name: /保存/ }).click()
    await expect(page.getByText(/保存成功/).first()).toBeVisible({ timeout: 10000 })

    // 确实落库了
    const after = await page.request.get(`${API}/api/test-data/alarms?keyword=${encodeURIComponent(point)}`)
    const list = (await after.json())?.data?.data ?? []
    expect(list.some((a: any) => a.point === point)).toBeTruthy()

    // 收尾：只删本次自建的记录
    await cleanupCreatedAlarms(page)
  })
})
