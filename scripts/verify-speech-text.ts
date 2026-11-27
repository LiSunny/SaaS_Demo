/**
 * verify-speech-text.ts — 语音文本清洗模块的自检脚本
 *
 * 为什么要自检：语音播报读的是「清洗后的口语文本」，
 * 清洗错了用户听到的就是「共 3 条告警 竖线 第八教学楼 3 层」这种机器噪音。
 * 这类问题在界面上看不出来，只能靠断言守住。
 *
 * 运行：npm run verify:speech
 */
import { toSpeechText, toPlainText, createSpeechSegmenter } from '../src/utils/speech-text'

let failed = 0
let passed = 0

function check(name: string, actual: string, expected: string) {
  if (actual === expected) {
    passed++
    console.log(`  ✅ ${name}`)
  } else {
    failed++
    console.log(`  ❌ ${name}`)
    console.log(`     期望：${expected}`)
    console.log(`     实际：${actual}`)
  }
}

function checkIncludes(name: string, actual: string, fragment: string) {
  if (actual.includes(fragment)) {
    passed++
    console.log(`  ✅ ${name}`)
  } else {
    failed++
    console.log(`  ❌ ${name}`)
    console.log(`     应包含：${fragment}`)
    console.log(`     实际：${actual}`)
  }
}

function checkNotIncludes(name: string, actual: string, fragment: string) {
  if (!actual.includes(fragment)) {
    passed++
    console.log(`  ✅ ${name}`)
  } else {
    failed++
    console.log(`  ❌ ${name}`)
    console.log(`     不应包含：${fragment}`)
    console.log(`     实际：${actual}`)
  }
}

console.log('\n=== 1. 告警表格 → 叙述句 ===')

const alarmTable = `**共 3 条告警**

| 时间 | 点位 | 类型 | 等级 | 状态 | 企业 |
|------|------|------|------|------|------|
| 2026-11-25 10:32 | 第八教学楼3层 | 火警 | 紧急 | 未处理 | 明德中学 |
| 2026-11-25 09:15 | 实验楼配电间 | 电气故障 | 重要 | 未处理 | 明德中学 |
| 2026-11-24 22:40 | 食堂后厨 | 烟感预警 | 一般 | 已处理 | 明德中学 |`

const alarmSpeech = toSpeechText(alarmTable)
checkIncludes('时间转口语', alarmSpeech, '11月25日 10点32分')
checkIncludes('列名转前缀', alarmSpeech, '位置第八教学楼3层')
checkIncludes('等级保留', alarmSpeech, '等级紧急')
checkIncludes('企业列', alarmSpeech, '所属企业明德中学')
checkNotIncludes('不念竖线', alarmSpeech, '|')
checkNotIncludes('不念加粗标记', alarmSpeech, '**')
checkNotIncludes('不念表头', alarmSpeech, '点位 |')

console.log('\n=== 2. 数据范围脚注 → 口播 ===')

const withScope = `${alarmTable}

<div class="scope-note"><svg width="14" height="14"></svg><span>数据范围：明德中学 及 2 家直接下级/辖区企业（未包含下级的下级；如需包含全部层级，请说「全部下级」）</span></div>`

const scopeSpeech = toSpeechText(withScope)
checkIncludes('保留范围主体', scopeSpeech, '数据范围：明德中学 及 2 家直接下级/辖区企业')
checkNotIncludes('去掉括号说明', scopeSpeech, '未包含下级的下级')
checkNotIncludes('去掉 html 标签', scopeSpeech, '<')
checkNotIncludes('去掉 svg', scopeSpeech, 'svg')

console.log('\n=== 3. 超长表格只念前几条 ===')

const manyRows = [
  '**共 6 条告警**',
  '',
  '| 时间 | 点位 | 类型 | 等级 | 状态 | 企业 |',
  '|------|------|------|------|------|------|',
  ...Array.from({ length: 6 }, (_, i) => `| 2026-11-2${i % 9} 10:32 | 位置${i + 1} | 火警 | 紧急 | 未处理 | 明德中学 |`),
].join('\n')

const manySpeech = toSpeechText(manyRows)
checkIncludes('念出前三条', manySpeech, '第1条')
checkIncludes('概括其余', manySpeech, '另有3条')

console.log('\n=== 4. Markdown 标记清理 ===')

const markdown = `### 今日概览

- **共 12 个租户**
- 行业分类见 \`DIM_B\``
const mdSpeech = toSpeechText(markdown)
checkNotIncludes('去标题符号', mdSpeech, '#')
checkNotIncludes('去列表符号', mdSpeech, '- ')
checkNotIncludes('去加粗', mdSpeech, '**')
checkNotIncludes('去反引号', mdSpeech, '`')
checkIncludes('保留正文', mdSpeech, '今日概览')
checkIncludes('保留数量', mdSpeech, '共 12 个租户')

console.log('\n=== 5. 增量分段器：不重复、不漏 ===')

const seg = createSpeechSegmenter()
const stream = [
  '好的，我来查一下。\n',
  '好的，我来查一下。\n共 3 条告警。\n',
  '好的，我来查一下。\n共 3 条告警。\n| 时间 | 点位 |\n|------|------|\n',
  '好的，我来查一下。\n共 3 条告警。\n| 时间 | 点位 |\n|------|------|\n| 2026-11-25 10:32 | 第八教学楼3层 |\n',
]

const spoken: string[] = []
for (const chunk of stream) {
  spoken.push(...seg.push(chunk))
}
const tail = seg.flush(stream[stream.length - 1])

const all = [...spoken, tail]
check('散文只念一次', spoken.filter(s => s.includes('好的，我来查一下')).length, 1)
check('统计句被念到', spoken.filter(s => s.includes('共 3 条告警')).length, 1)
checkIncludes('表格在收尾时转叙述', tail, '第1条')
checkNotIncludes('表格不以竖线朗读', tail, '|')
checkNotIncludes('表头不被念', all.join(''), '点位')

console.log('\n=== 6. 边界情况 ===')
check('空输入', toSpeechText(''), '')
check('纯空白', toSpeechText('   \n  '), '')
check('无表格的普通文本（自动补句号）', toSpeechText('好的'), '好的。')

const seg2 = createSpeechSegmenter()
check('分段器空输入', seg2.push('').length, 0)
check('分段器 flush 空', seg2.flush(''), '')

console.log('\n=== 7. 制表符分隔的表格（从 Excel 粘贴） ===')

const tabTable = [
  '共 2 条告警',
  '时间\t点位\t等级\t状态',
  '2026-08-19 10:25\t教学楼烟感\t紧急\t未处理',
  '2026-08-19 10:26\t食堂电气\t重要\t未处理',
].join('\n')
const tabSpeech = toSpeechText(tabTable)
checkIncludes('tab 表格转叙述', tabSpeech, '第1条')
checkIncludes('tab 表格取到值', tabSpeech, '教学楼烟感')
checkNotIncludes('tab 表格不念表头', tabSpeech, '点位')

console.log('\n=== 8. 转写区纯文本（显示用，不改写内容） ===')

const plain = toPlainText(alarmTable)
checkNotIncludes('去加粗标记', plain, '**')
checkNotIncludes('去表格分隔行', plain, '|------|')
checkIncludes('保留表格内容', plain, '第八教学楼3层')
checkIncludes('保留表头', plain, '点位')

const plainScope = toPlainText(withScope)
checkNotIncludes('去掉范围脚注 div', plainScope, '<')
checkNotIncludes('去掉范围脚注文字', plainScope, '数据范围')

check('空输入', toPlainText(''), '')

console.log(`\n=== 结果：${passed} 通过 / ${failed} 失败 ===\n`)
process.exit(failed > 0 ? 1 : 0)
