/**
 * speech-text.ts — 把 Agent 回复的 Markdown/HTML 压成能直接念出来的中文
 *
 * 为什么需要这一层：
 * Agent 的回复是给人「看」的 —— 带表格、加粗标记、HTML 数据范围脚注。
 * 直接丢给 SpeechSynthesis 会把 `|`、`**`、`#` 这些符号念出来，
 * 表格更是完全无法朗读（一行念成「竖线竖线竖线」）。
 * 这里做三件事：
 *   1. 表格 → 叙述句（只念前 N 条，其余用总数概括）
 *   2. Markdown 标记 / HTML 标签 → 去掉
 *   3. 时间戳、列名 → 口语化（「2026-11-25 10:32」→「11月25日 10点32分」）
 *
 * 增量朗读还需要「稳定边界」概念：流式输出时文本会持续增长，
 * 只能朗读已经写完、不会再被改写的部分（见 createSpeechSegmenter）。
 */

/** 语音里最多念出的表格数据行数，其余用总数概括 —— 50 条念完没法听 */
const MAX_TABLE_ROWS = 3

/**
 * 表头列名 → 口语化前缀
 * 命中则念成「前缀 + 值」，否则退回「列名 + 值」
 */
const COLUMN_SPEECH_PREFIX: Record<string, string> = {
  '时间': '发生在',
  '发生时间': '发生在',
  '发现时间': '发现于',
  '创建时间': '创建于',
  '点位': '位置',
  '位置': '位置',
  '地点': '位置',
  '类型': '类型',
  '类别': '类别',
  '等级': '等级',
  '状态': '状态',
  '企业': '所属企业',
  '所属企业': '所属企业',
  '名称': '名称',
  '设备名称': '设备',
  '工单号': '工单号',
  '标题': '标题',
  '处理人': '处理人',
  '行业': '行业',
  '地区': '地区',
  '数量': '数量',
}

/** 去掉 HTML 标签，保留标签内文字 */
function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '')
}

/**
 * 是否表格行
 *
 * 支持两种分隔符：
 *   - 竖线：Agent 工具返回的 Markdown 表格
 *   - 制表符：从别处粘贴进来的表格（Excel / 网页复制常见）
 * 只认竖线会漏掉后者，漏判的代价是整张表被当散文念出来（用户听到一串竖线）。
 */
function isTableRow(line: string): boolean {
  const t = line.trim()
  if (t.length < 2) return false
  if (t.startsWith('|') && t.endsWith('|')) return true
  // 制表符分隔：至少 2 个才算表格行（单 tab 可能是普通文本里的缩进）
  return (t.match(/\t/g) || []).length >= 2
}

/** 是否表格分隔行（|---|---|） */
function isTableSeparator(line: string): boolean {
  const t = line.trim()
  if (!isTableRow(t)) return false
  return /^[\s|:-]+$/.test(t) && t.includes('-')
}

/** 拆分表格行为单元格数组 */
function parseTableRow(line: string): string[] {
  const t = line.trim()
  if (t.includes('\t')) return t.split('\t').map(s => s.trim())
  return t.replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim())
}

/**
 * 时间戳口语化
 * '2026-11-25 10:32' → '11月25日 10点32分'
 */
function speakTime(raw: string): string {
  const m = raw.match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/)
  if (!m) return raw
  const [, , mm, dd, hh, mi] = m
  const date = `${Number(mm)}月${Number(dd)}日`
  if (!hh) return date
  return `${date} ${Number(hh)}点${mi}分`
}

/** 单元格值口语化：时间戳转中文，去掉多余占位 */
function speakValue(raw: string): string {
  if (!raw) return ''
  let v = raw.trim()
  if (!v || v === '-' || v === '未填写' || v === '未分类') return v === '-' ? '' : v
  const t = speakTime(v)
  if (t !== v) return t
  return v
}

/**
 * 数据范围脚注 → 口播文案
 *
 * 原文：「数据范围：XX中学 及 2 家直接下级/辖区企业（未包含下级的下级；如需包含全部层级，请说「全部下级」）」
 * 括号里那段是给屏幕看的操作提示，念出来又长又绕，只留范围主体。
 */
function speakScopeNote(raw: string): string {
  let s = raw.trim()
  // 去掉括号内的补充说明（可能有多组括号）
  s = s.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '')
  s = s.replace(/\s+/g, ' ').trim()
  if (!s) return ''
  return s
}

/**
 * 单个表格行 → 叙述短语
 * 例：| 第八教学楼3层 | 火警 | 紧急 | 未处理 | XX中学 |
 *   → '位置 第八教学楼3层，类型 火警，等级 紧急，状态 未处理，所属企业 XX中学'
 */
function speakTableRow(cells: string[], header: string[]): string {
  const parts: string[] = []
  cells.forEach((cell, i) => {
    const val = speakValue(cell)
    if (!val) return
    const key = (header[i] || '').trim()
    const prefix = COLUMN_SPEECH_PREFIX[key]
    if (prefix) parts.push(`${prefix}${val}`)
    else if (key) parts.push(`${key} ${val}`)
    else parts.push(val)
  })
  return parts.join('，')
}

/**
 * 补句末标点
 *
 * TTS 遇到没有结束标点的句子会与下一句连读（「共3条告警第1条…」），
 * 补上句号才能让每句之间有自然停顿。
 */
function ensureStop(text: string): string {
  const t = text.trim()
  if (!t) return ''
  return /[。！？!?；;：:，,、]$/.test(t) ? t : t + '。'
}

/** 去掉 Markdown 标记：加粗、斜体、标题、代码、行内链接 */
function stripMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')  // [文字](链接) → 文字
    .replace(/\*\*([^*]*)\*\*/g, '$1')          // **加粗**
    .replace(/\*([^*]*)\*/g, '$1')              // *斜体*
    .replace(/`([^`]*)`/g, '$1')                // `代码`
    .replace(/^#{1,6}\s*/gm, '')               // # 标题
    .replace(/^\s*[-*+]\s+/gm, '')             // - 列表符号
    .replace(/^\s*>\s?/gm, '')                 // > 引用
    .trim()
}

/**
 * 纯文本化（显示用）
 *
 * 与 toSpeechText 的区别：这里只去标记、不改写内容，
 * 用于「转写区」这类要把 AI 原话显示出来的地方 ——
 * 屏幕上不该看到裸露的 `**` 和 `|`。
 */
export function toPlainText(markdown: string): string {
  if (!markdown) return ''
  const noScope = markdown.replace(/<div class="scope-note"[^>]*>[\s\S]*?<\/div>/g, '')
  const noTags = stripTags(noScope)
  return noTags
    .split('\n')
    .filter(line => !isTableSeparator(line))
    .map(line => stripMarkdown(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * 主入口：Markdown/HTML → 一段可直接朗读的纯文本
 *
 * 注意：这是「整段」版本，用于流结束后一次性朗读。
 * 流式增量朗读请用 createSpeechSegmenter()。
 */
export function toSpeechText(markdown: string): string {
  if (!markdown) return ''

  // 1. 摘出数据范围脚注，单独口播（放最后）
  let scopeText = ''
  const scopeMatch = markdown.match(/<div class="scope-note"[^>]*>([\s\S]*?)<\/div>/)
  if (scopeMatch) {
    scopeText = speakScopeNote(stripTags(scopeMatch[1]))
  }
  const body = stripTags(
    markdown.replace(/<div class="scope-note"[^>]*>[\s\S]*?<\/div>/g, ''),
  )

  // 2. 按行扫描，把连续的表格行聚成块
  const lines = body.split('\n')
  const chunks: string[] = []
  let tableHeader: string[] = []
  let tableRows: string[][] = []
  let inTable = false

  const flushTable = () => {
    if (!inTable) return
    inTable = false
    if (tableRows.length === 0) { tableHeader = []; tableRows = []; return }

    const spoken = tableRows
      .slice(0, MAX_TABLE_ROWS)
      .map(cells => speakTableRow(cells, tableHeader))

    const parts: string[] = []
    spoken.forEach((s, i) => {
      if (s) parts.push(`第${i + 1}条，${s}`)
    })
    const rest = tableRows.length - spoken.length
    if (rest > 0) parts.push(`另有${rest}条，详见工作台`)

    tableHeader = []
    tableRows = []
    if (parts.length) chunks.push(parts.join('。') + '。')
  }

  for (const rawLine of lines) {
    if (isTableSeparator(rawLine)) continue

    if (isTableRow(rawLine)) {
      const cells = parseTableRow(rawLine)
      if (!inTable) {
        // 表格块的第一行是表头
        inTable = true
        tableHeader = cells
        tableRows = []
      } else {
        tableRows.push(cells)
      }
      continue
    }

    flushTable()

    const text = stripMarkdown(rawLine)
    if (text) chunks.push(ensureStop(text))
  }
  flushTable()

  // 3. 拼接 + 收尾
  let out = chunks.join('\n').replace(/\n{2,}/g, '\n').trim()
  if (scopeText) {
    out = out ? `${out}\n${scopeText}` : scopeText
  }
  return out
}

/**
 * 句子切分：按中文句末标点切
 */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[。！？!?；;])/)
    .map(s => s.trim())
    .filter(Boolean)
}

/**
 * 增量朗读分段器
 *
 * 解决的问题：流式输出时文本会持续增长，怎么判断哪一段「已经写完、不会再变」？
 * 答案：LLM 按行输出，一行以 '\n' 结束即代表该行写完。
 * 所以只朗读「以换行结束的完整行」+ 表格块在流结束时统一处理。
 *
 * 用法：
 *   const seg = createSpeechSegmenter()
 *   seg.push(partialText)  → 返回本轮可朗读的句子数组
 *   seg.flush()             → 返回流结束后剩余内容（主要是表格）的口播文本
 */
export interface SpeechSegmenter {
  /** 喂入当前完整文本（每次流式更新都喂全量），返回可立即朗读的句子 */
  push(fullText: string): string[]
  /** 流结束，吐出剩余内容（表格摘要 + 未写完的尾巴） */
  flush(fullText: string): string
}

export function createSpeechSegmenter(): SpeechSegmenter {
  // 已处理的完整行数量
  let processedLines = 0
  // 累积中的表格块
  let tableHeader: string[] = []
  let tableRows: string[][] = []
  let inTable = false

  const flushTable = (): string[] => {
    if (!inTable) return []
    inTable = false
    const out: string[] = []
    if (tableRows.length > 0) {
      const spoken = tableRows
        .slice(0, MAX_TABLE_ROWS)
        .map(cells => speakTableRow(cells, tableHeader))
      const parts: string[] = []
      spoken.forEach((s, i) => {
        if (s) parts.push(`第${i + 1}条，${s}`)
      })
      const rest = tableRows.length - spoken.length
      if (rest > 0) parts.push(`另有${rest}条，详见工作台`)
      if (parts.length) out.push(parts.join('。') + '。')
    }
    tableHeader = []
    tableRows = []
    return out
  }

  return {
    push(fullText: string): string[] {
      if (!fullText) return []
      const lines = fullText.split('\n')
      // 只有以 '\n' 结束的行才算「写完」。
      // 最后一段没有换行 → 还在写，留到 flush。
      const completeCount = lines.length - 1
      if (completeCount <= processedLines) return []

      const newLines = lines.slice(processedLines, completeCount)
      processedLines = completeCount

      const sayable: string[] = []

      for (const rawLine of newLines) {
        if (isTableSeparator(rawLine)) continue

        if (isTableRow(rawLine)) {
          const cells = parseTableRow(rawLine)
          if (!inTable) {
            inTable = true
            tableHeader = cells
            tableRows = []
          } else {
            tableRows.push(cells)
          }
          continue
        }

        // 表格块结束 → 表格内容留到 flush（表头此时才确定）
        if (inTable) flushTable()

        const text = stripMarkdown(rawLine)
        if (text) sayable.push(ensureStop(text))
      }

      return sayable
    },

    flush(fullText: string): string {
      const tail: string[] = []
      tail.push(...flushTable())
      // 未以换行结束的尾巴（LLM 正在写的那句）
      const lines = (fullText || '').split('\n')
      const rest = stripMarkdown(lines.slice(processedLines).join('\n')).trim()
      if (rest) tail.push(rest)
      return tail.join('').trim()
    },
  }
}
