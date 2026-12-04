/**
 * 综合复核：两个浮层 × 多个视口
 *   - 表格是否横向滚动
 *   - 文字是否被省略号截断（列出列名与内容）
 *   - 弹窗本体是否溢出
 *
 * 用法: node scripts/verify-hazard-both.mjs [视口宽...]
 */
import { chromium } from '@playwright/test'

const API = process.env.E2E_API ?? 'http://localhost:3201'
const BASE = process.env.E2E_BASE ?? 'http://localhost:3200'
const USER = { phone: '13200002345', password: 'admin123!@#' }
const widths = process.argv.slice(2).map(Number).filter(Boolean)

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

for (const vw of widths.length ? widths : [1920, 1600, 1440, 1366, 1280]) {
  const page = await browser.newPage({ viewport: { width: vw, height: 1080 } })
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
  await page.waitForTimeout(1200)

  for (const [name, title] of [
    ['排查任务', '查看本月排查任务明细'],
    ['未闭环隐患', '查看未闭环隐患明细'],
  ]) {
    await page.getByTitle(title).first().click()
    await page.waitForSelector('.ht__thead', { timeout: 10000 })
    await page.waitForTimeout(450)

    const r = await page.evaluate(() => {
      const t = document.querySelector('.ht__table')
      const d = document.querySelector('.ht')
      // 按表头列名归组，报告哪些列被截断
      const heads = [...document.querySelectorAll('.ht__th')].map((e) => e.textContent.trim())
      const clipped = {}
      document.querySelectorAll('.ht__tr').forEach((tr) => {
        [...tr.querySelectorAll('.ht__td')].forEach((td, i) => {
          if (td.scrollWidth > td.clientWidth + 1) {
            const key = heads[i] ?? `#${i}`
            clipped[key] = (clipped[key] ?? 0) + 1
          }
        })
      })
      return {
        cols: heads.length,
        client: t.clientWidth,
        scroll: t.scrollWidth,
        dClient: d.clientWidth,
        dScroll: d.scrollWidth,
        clipped,
      }
    })

    const clippedTxt = Object.entries(r.clipped)
      .map(([k, v]) => `${k}×${v}`)
      .join(' ')

    console.log(
      `${String(vw).padStart(5)}px · ${name.padEnd(6)} 列=${r.cols} 表格(${r.client}/${r.scroll}) 滚动=${r.scroll > r.client} ` +
        `弹窗溢出=${r.dScroll > r.dClient} 截断列=[${clippedTxt || '无'}]`,
    )

    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }

  await page.close()
}

await browser.close()
