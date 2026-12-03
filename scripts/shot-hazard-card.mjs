/**
 * 隐患排查治理卡（ebike-v2 右下列）截图 + 几何测量
 *
 * 用法: node scripts/shot-hazard-card.mjs <输出png路径> [视口宽]
 * 默认输出 docs/design/figma/hazard-card-actual-1920.png，视口 1920×1080
 *
 * 测量的坐标是「卡内相对坐标」（含 40px 标题栏），与
 * FireOverviewPassivePanel.vue 注释里的设计稿实测表逐项对照。
 */
import { chromium } from '@playwright/test'

const OUT = process.argv[2] ?? 'docs/design/figma/hazard-card-actual-1920.png'
const VW = Number(process.argv[3] ?? 1920)
const API = process.env.E2E_API ?? 'http://localhost:3201'
const BASE = process.env.E2E_BASE ?? 'http://localhost:3200'
const USER = { phone: '13200002345', password: 'admin123!@#' }

const res = await fetch(`${API}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(USER),
})
const body = await res.json()
if (!body?.data?.token) {
  console.error('登录失败:', JSON.stringify(body).slice(0, 300))
  process.exit(1)
}
const { token, user } = body.data

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: VW, height: 1080 } })

await page.goto(BASE)
await page.evaluate(
  ({ token, user }) => {
    localStorage.setItem('auth_token', token)
    localStorage.setItem('auth_user', JSON.stringify(user))
  },
  { token, user },
)
await page.goto(`${BASE}/landing/ebike-v2?bigscreenId=20`, { waitUntil: 'domcontentloaded' })
await page
  .waitForFunction(() => !document.querySelector('.campus-layer__loading'), undefined, { timeout: 90000 })
  .catch(() => {})
await page.waitForTimeout(1500)

const card = page
  .locator('section.v2-card')
  .filter({ has: page.locator('.section-title .title-text', { hasText: '隐患排查治理' }) })
  .first()

await card.waitFor({ state: 'visible', timeout: 20000 })

const m = await card.evaluate((el) => {
  const q = (s) => el.querySelector(s)
  const box = el.getBoundingClientRect()
  const rel = (r) => ({
    x: +(r.left - box.left).toFixed(1),
    y: +(r.top - box.top).toFixed(1),
    w: +r.width.toFixed(1),
    h: +r.height.toFixed(1),
  })
  const cs = (sel, prop) => {
    const n = q(sel)
    return n ? getComputedStyle(n)[prop] : null
  }
  const rows = [...el.querySelectorAll('.hz__row')].map((r) => {
    const rb = r.getBoundingClientRect()
    const title = r.querySelector('.hz__row-title')
    const loc = r.querySelector('.hz__row-loc')
    const time = r.querySelector('.hz__row-time')
    const badge = r.querySelector('.hz__badge')
    return {
      row: rel(rb),
      badge: badge ? badge.textContent.trim() : null,
      badgeColor: badge ? getComputedStyle(badge).color : null,
      badgeBg: badge ? getComputedStyle(badge).backgroundImage.slice(0, 90) : null,
      badgeH: badge ? +badge.getBoundingClientRect().height.toFixed(1) : null,
      titleFont: title ? getComputedStyle(title).fontSize : null,
      titleColor: title ? getComputedStyle(title).color : null,
      timeColor: time ? getComputedStyle(time).color : null,
      locColor: loc ? getComputedStyle(loc).color : null,
    }
  })
  const sums = [...el.querySelectorAll('.hz__sum')].map((s) => {
    const sb = s.getBoundingClientRect()
    return {
      box: rel(sb),
      name: s.querySelector('.hz__sum-name')?.textContent.trim(),
      nameColor: cs('.hz__sum-name', 'color'),
      num: s.querySelector('.hz__sum-num')?.textContent.trim(),
      numFont: s.querySelector('.hz__sum-num')
        ? getComputedStyle(s.querySelector('.hz__sum-num')).fontSize
        : null,
      unit: s.querySelector('.hz__sum-unit')?.textContent.trim(),
      unitColor: cs('.hz__sum-unit', 'color'),
      tags: [...s.querySelectorAll('.hz__sum-tag')].map((t) => ({
        text: t.textContent.trim(),
        color: getComputedStyle(t).color,
        w: +t.getBoundingClientRect().width.toFixed(1),
      })),
      ratios: [...s.querySelectorAll('.hz__sum-ratio')].map((t) => ({
        text: t.textContent.trim(),
        color: getComputedStyle(t).color,
        font: getComputedStyle(t).fontSize,
      })),
    }
  })
  const list = q('.hz__list')
  const sectionTitle = q('.hz__section-title')
  return {
    card: { w: +box.width.toFixed(1), h: +box.height.toFixed(1) },
    sums,
    divider: rel(q('.hz__divider').getBoundingClientRect()),
    sectionTitle: {
      box: rel(sectionTitle.getBoundingClientRect()),
      text: sectionTitle.textContent.trim(),
      color: getComputedStyle(sectionTitle).color,
      font: getComputedStyle(sectionTitle).fontSize,
    },
    more: {
      text: q('.hz__more')?.textContent.trim(),
      color: cs('.hz__more', 'color'),
      font: cs('.hz__more', 'fontSize'),
    },
    list: {
      box: rel(list.getBoundingClientRect()),
      padding: getComputedStyle(list).padding,
      gap: getComputedStyle(list).gap,
      background: getComputedStyle(list).backgroundColor,
    },
    rows,
    listOverflow: list.scrollHeight - list.clientHeight,
    cardOverflow: el.scrollHeight - el.clientHeight,
  }
})

await card.screenshot({ path: OUT })
console.log(JSON.stringify(m, null, 2))
console.log(`\n截图已保存: ${OUT}`)

await browser.close()
