/**
 * 像素级校验：表头底色是否整行连续（无断层）+ 是否出现横向滚动
 *
 * 关键场景：横向滚到最右 —— 断层只有在滚动后才暴露（用户截图即滚动状态）。
 *
 * 用法: node scripts/verify-hazard-header.mjs [视口宽...]
 */
import { chromium } from '@playwright/test'
import zlib from 'node:zlib'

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

/** 解 PNG → 像素（支持 colorType 0/2/4/6，8bit，非隔行） */
function decodePng(buf) {
  let pos = 8
  let w = 0
  let h = 0
  let colorType = 6
  const idat = []
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString('ascii', pos + 4, pos + 8)
    const data = buf.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      colorType = data[9]
    } else if (type === 'IDAT') idat.push(data)
    pos += 12 + len
  }
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType]
  if (!channels) throw new Error(`不支持的 PNG colorType=${colorType}`)
  const bpp = channels
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = w * bpp
  const out = Buffer.alloc(h * stride)
  let rp = 0
  for (let y = 0; y < h; y++) {
    const filter = raw[rp++]
    const line = raw.subarray(rp, rp + stride)
    rp += stride
    const cur = out.subarray(y * stride, (y + 1) * stride)
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride)
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0
      const b = prev[x]
      const c = x >= bpp ? prev[x - bpp] : 0
      let v = line[x]
      if (filter === 1) v += a
      else if (filter === 2) v += b
      else if (filter === 3) v += (a + b) >> 1
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      cur[x] = v & 0xff
    }
  }
  return { w, h, channels, data: out }
}

const browser = await chromium.launch({ channel: 'chrome' })

for (const vw of widths.length ? widths : [1920, 1440, 1280]) {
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
  await page.getByTitle('查看本月排查任务明细').click()
  await page.waitForSelector('.ht__thead', { timeout: 10000 })
  await page.waitForTimeout(500)

  const before = await page.evaluate(() => {
    const t = document.querySelector('.ht__table')
    return { tableClient: t.clientWidth, tableScroll: t.scrollWidth }
  })

  // 关键场景：横向滚到最右（用户截图即滚动状态），未染色区会暴露在视野里
  await page.evaluate(() => {
    const t = document.querySelector('.ht__table')
    t.scrollLeft = t.scrollWidth
  })
  await page.waitForTimeout(400)

  // 滚动后重新取几何：表头随内容横向移动，矩形位置会变
  const geom = await page.evaluate(() => {
    const t = document.querySelector('.ht__table')
    const th = document.querySelector('.ht__thead')
    const ths = [...document.querySelectorAll('.ht__th')]
    const tr = t.getBoundingClientRect()
    const hr = th.getBoundingClientRect()
    const lastTh = ths[ths.length - 1].getBoundingClientRect()
    return {
      thead: { x: hr.left, y: hr.top, w: hr.width, h: hr.height },
      // 最后一个表头格的右缘 = 轨道实际占到的位置
      tracksRight: lastTh.right,
      tableBox: { left: tr.left, right: tr.right, top: tr.top },
      dpr: window.devicePixelRatio,
    }
  })

  const shot = await page.screenshot()
  const img = decodePng(shot)
  const px = (x, y) => {
    const i = (y * img.w + x) * img.channels
    return [img.data[i], img.data[i + 1], img.data[i + 2]]
  }

  // 取表头顶部 2px（表头文字只占中间，顶部是纯底色），沿 x 扫描找底色连续段
  const y = Math.round((geom.thead.y + 2) * geom.dpr)
  const isHead = ([r, g, b]) =>
    Math.abs(r - 0) < 26 && Math.abs(g - 53) < 30 && Math.abs(b - 105) < 34

  // 视野范围：表格可见区 ∩ 轨道实际占用区
  const from = Math.max(
    Math.round(geom.tableBox.left * geom.dpr),
    Math.round(geom.thead.x * geom.dpr),
    0,
  )
  const to = Math.min(
    Math.round(geom.tableBox.right * geom.dpr),
    Math.round(geom.tracksRight * geom.dpr),
    img.w,
  )

  const gapRuns = []
  let runStart = -1
  for (let x = from; x < to; x++) {
    const hit = isHead(px(x, y))
    if (!hit) {
      if (runStart < 0) runStart = x
    } else if (runStart >= 0) {
      gapRuns.push([runStart, x - 1])
      runStart = -1
    }
  }
  if (runStart >= 0) gapRuns.push([runStart, to - 1])

  // 只统计"连续 ≥ 30px 的空档"（一列的宽度量级；偶发像素不算）
  const realGaps = gapRuns.filter(([a, b]) => b - a >= 30)

  console.log(`\n===== 视口 ${vw}px（已横向滚到最右）=====`)
  console.log(
    `表格 client=${before.tableClient} scroll=${before.tableScroll} → 横向滚动=${before.tableScroll > before.tableClient}`,
  )
  console.log(
    `采样区间 [${from}, ${to})  底色空档(≥30px)=${realGaps.length} 处 ${JSON.stringify(realGaps.slice(0, 5))}`,
  )
  console.log(
    realGaps.length === 0
      ? '✅ 表头底色整行连续，无断层'
      : '❌ 表头有底色断层（未染色的列轨道暴露）',
  )

  await page.close()
}

await browser.close()
