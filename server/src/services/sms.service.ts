import crypto from 'crypto'
import { $OpenApiUtil } from '@alicloud/openapi-core'
import * as dysms from '@alicloud/dysmsapi20170525'
import db from '../config/db.js'
import { smsConfig, isSmsConfigured } from '../config/sms.js'

/**
 * 阿里云短信 SDK 客户端类
 *
 * ⚠️ 该包是 CJS（package.json main = dist/client.js，且 exports.default = Client），
 * 在 tsx/ESM 运行时下 `import Dysmsapi from '...'` 拿到的是 module.exports 对象而不是类，
 * 直接 `new Dysmsapi()` 会抛 "Dysmsapi is not a constructor"（tsc 类型检查却能通过）。
 * 客户端类实际挂在 default.default 上，这里做一层兼容取值。
 */
const Dysmsapi: typeof dysms.default = (dysms as any).default?.default ?? (dysms as any).default

/** 登录场景标识 */
const SCENE_LOGIN = 'login'

export interface SendCodeResult {
  /** 验证码有效期（秒） */
  expireSeconds: number
  /** 建议的再次发送间隔（秒） */
  resendAfter: number
}

/**
 * 生成数字验证码
 * 用 crypto.randomInt 而非 Math.random —— 后者可预测，不适合做一次性凭证
 */
function generateCode(length: number): string {
  let code = ''
  for (let i = 0; i < length; i++) {
    code += crypto.randomInt(0, 10).toString()
  }
  return code
}

let client: InstanceType<typeof Dysmsapi> | null = null

/** 懒初始化短信客户端，避免未配置时启动报错 */
function getClient(): InstanceType<typeof Dysmsapi> {
  if (!client) {
    if (!isSmsConfigured()) {
      throw Object.assign(new Error('短信服务未配置，无法发送验证码'), { statusCode: 500 })
    }
    client = new Dysmsapi(new $OpenApiUtil.Config({
      accessKeyId: smsConfig.accessKeyId,
      accessKeySecret: smsConfig.accessKeySecret,
      endpoint: smsConfig.endpoint,
    }))
  }
  return client
}

/**
 * 通过阿里云短信服务下发验证码
 * 失败时抛 5xx，并把 SDK 的错误码/信息带出来，便于定位（签名未审核、模板不存在等）
 */
async function callSendSms(phone: string, code: string): Promise<string> {
  const request = new dysms.SendSmsRequest()
  request.phoneNumbers = phone
  request.signName = smsConfig.signName
  request.templateCode = smsConfig.templateCode
  // 模板参数：约定模板里用 ${code} 占位
  request.templateParam = JSON.stringify({ code })

  try {
    const response = await getClient().sendSms(request)
    const body = response.body
    if (body?.code !== 'OK') {
      throw Object.assign(
        new Error(`短信发送失败：${body?.message || body?.code || '未知错误'}`),
        { statusCode: 502 },
      )
    }
    return body?.bizId || ''
  } catch (err: any) {
    if (err?.statusCode) throw err
    throw Object.assign(
      new Error(`短信发送失败：${err?.message || '阿里云接口异常'}`),
      { statusCode: 502 },
    )
  }
}

/**
 * 发送登录验证码
 *
 * 顺序：先落库再发送。发送失败会删掉刚落库那条记录，
 * 避免出现「短信到了但库里没有」导致用户永远验不过。
 */
export async function sendLoginCode(phone: string, requestIp = ''): Promise<SendCodeResult> {
  if (!isSmsConfigured()) {
    throw Object.assign(new Error('短信服务未配置，无法发送验证码'), { statusCode: 500 })
  }

  const now = new Date()

  // ① 同一手机号最小发送间隔
  const latest = await db.smsVerificationCode.findFirst({
    where: { phone, scene: SCENE_LOGIN },
    orderBy: { createdAt: 'desc' },
  })
  if (latest) {
    const elapsed = (now.getTime() - latest.createdAt.getTime()) / 1000
    if (elapsed < smsConfig.resendIntervalSeconds) {
      const wait = Math.ceil(smsConfig.resendIntervalSeconds - elapsed)
      throw Object.assign(new Error(`操作过于频繁，请 ${wait} 秒后再试`), { statusCode: 429 })
    }
  }

  // ② 同一手机号 24 小时发送上限
  const dayStart = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const phoneCount = await db.smsVerificationCode.count({
    where: { phone, scene: SCENE_LOGIN, createdAt: { gte: dayStart } },
  })
  if (phoneCount >= smsConfig.maxPerPhonePerDay) {
    throw Object.assign(new Error('今日验证码发送次数已达上限，请明天再试'), { statusCode: 429 })
  }

  // ③ 同一 IP 每小时发送上限（防刷）
  if (requestIp) {
    const hourStart = new Date(now.getTime() - 60 * 60 * 1000)
    const ipCount = await db.smsVerificationCode.count({
      where: { requestIp, scene: SCENE_LOGIN, createdAt: { gte: hourStart } },
    })
    if (ipCount >= smsConfig.maxPerIpPerHour) {
      throw Object.assign(new Error('当前网络发送过于频繁，请稍后再试'), { statusCode: 429 })
    }
  }

  const code = generateCode(smsConfig.codeLength)
  const expiresAt = new Date(now.getTime() + smsConfig.expireSeconds * 1000)

  const record = await db.smsVerificationCode.create({
    data: {
      phone,
      code,
      scene: SCENE_LOGIN,
      status: 1,
      expiresAt,
      requestIp,
    },
  })

  let bizId = ''
  try {
    bizId = await callSendSms(phone, code)
  } catch (err) {
    // 发送失败 → 作废这条记录，用户可立即重试
    await db.smsVerificationCode.update({
      where: { id: record.id },
      data: { status: 0 },
    })
    throw err
  }

  await db.smsVerificationCode.update({
    where: { id: record.id },
    data: { bizId },
  })

  return {
    expireSeconds: smsConfig.expireSeconds,
    resendAfter: smsConfig.resendIntervalSeconds,
  }
}

/**
 * 校验登录验证码
 * 校验通过即作废（一次性使用）；连续错误超过上限直接作废，要求重新获取
 */
export async function verifyLoginCode(phone: string, code: string): Promise<void> {
  const record = await db.smsVerificationCode.findFirst({
    where: { phone, scene: SCENE_LOGIN, status: 1 },
    orderBy: { createdAt: 'desc' },
  })

  if (!record) {
    throw Object.assign(new Error('验证码不存在或已失效，请重新获取'), { statusCode: 400 })
  }

  if (record.expiresAt.getTime() < Date.now()) {
    await db.smsVerificationCode.update({ where: { id: record.id }, data: { status: 0 } })
    throw Object.assign(new Error('验证码已过期，请重新获取'), { statusCode: 400 })
  }

  if (record.attempts >= smsConfig.maxAttempts) {
    await db.smsVerificationCode.update({ where: { id: record.id }, data: { status: 0 } })
    throw Object.assign(new Error('验证码错误次数过多，请重新获取'), { statusCode: 429 })
  }

  if (record.code !== code) {
    await db.smsVerificationCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    })
    const left = smsConfig.maxAttempts - record.attempts - 1
    throw Object.assign(
      new Error(left > 0 ? `验证码不正确，还可尝试 ${left} 次` : '验证码不正确，请重新获取'),
      { statusCode: 400 },
    )
  }

  // 通过 → 立即作废，防止重放
  await db.smsVerificationCode.update({
    where: { id: record.id },
    data: { status: 0, usedAt: new Date() },
  })
}

/**
 * 清理过期验证码（可选维护任务，避免历史数据无限增长）
 */
export async function purgeExpiredCodes(olderThanDays = 7): Promise<number> {
  const before = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000)
  const result = await db.smsVerificationCode.deleteMany({
    where: { createdAt: { lt: before } },
  })
  return result.count
}
