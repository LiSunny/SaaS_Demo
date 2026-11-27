/**
 * 查询阿里云短信服务下当前账号的签名与模板（只读，不发送任何短信）
 *
 * 用法：
 *   SMS_ACCESS_KEY_ID=xxx SMS_ACCESS_KEY_SECRET=yyy npx tsx scripts/query-sms-signs.ts
 *
 * 目的：为登录验证码登录定位已审核通过的 SignName / TemplateCode，
 *      避免人工到控制台翻找。脚本只调用查询类接口（QuerySmsSign / QuerySmsTemplate）。
 */
import { $OpenApiUtil } from '@alicloud/openapi-core'
import * as dysms from '@alicloud/dysmsapi20170525'

/** 与 sms.service.ts 相同的 CJS/ESM 兼容取值 */
const Dysmsapi: any = (dysms as any).default?.default ?? (dysms as any).default

const accessKeyId = process.env.SMS_ACCESS_KEY_ID || ''
const accessKeySecret = process.env.SMS_ACCESS_KEY_SECRET || ''

if (!accessKeyId || !accessKeySecret) {
  console.error('缺少 SMS_ACCESS_KEY_ID / SMS_ACCESS_KEY_SECRET')
  process.exit(1)
}

const client = new Dysmsapi(
  new $OpenApiUtil.Config({
    accessKeyId,
    accessKeySecret,
    endpoint: process.env.SMS_ENDPOINT || 'dysmsapi.aliyuncs.com',
  }),
)

/** 查询已审核通过的签名 */
async function listSigns() {
  try {
    const request = new dysms.QuerySmsSignRequest()
    request.pageSize = 50
    request.currentPage = 1
    request.signStatus = 'APPROVED'
    const res = await client.querySmsSign(request)
    const body: any = res.body
    const list = body?.smsSignList?.smsSign || []
    console.log('=== 已审核通过的签名 ===')
    console.log('code=' + body?.code + ' msg=' + body?.message + ' 共 ' + list.length + ' 条')
    for (const s of list) {
      console.log(`  签名: ${s.signName}  用途: ${s.sceneType || '-'}  状态: ${s.signStatus || '-'}`)
    }
  } catch (err: any) {
    console.error('查询签名失败:', err?.message || err?.data?.Message || err?.code)
  }
}

/** 查询已审核通过的模板 */
async function listTemplates() {
  try {
    const request = new dysms.QuerySmsTemplateRequest()
    request.pageSize = 50
    request.currentPage = 1
    request.templateStatus = 'APPROVED'
    const res = await client.querySmsTemplate(request)
    const body: any = res.body
    const list = body?.smsTemplateList?.smsTemplate || []
    console.log('=== 已审核通过的模板 ===')
    console.log('code=' + body?.code + ' msg=' + body?.message + ' 共 ' + list.length + ' 条')
    for (const t of list) {
      console.log(`  模板Code: ${t.templateCode}  名称: ${t.templateName || '-'}`)
      console.log(`    内容: ${t.templateContent || '-'}`)
      console.log(`    变量: ${t.templateParams || '-'}`)
    }
  } catch (err: any) {
    console.error('查询模板失败:', err?.message || err?.data?.Message || err?.code)
  }
}

await listSigns()
await listTemplates()
