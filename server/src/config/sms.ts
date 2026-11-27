import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// 与 config/env.ts 一致：加载 server/.env（config/sms.ts 可能先于 env.ts 被 import）
dotenv.config({ path: resolve(__dirname, '../../.env') })

/**
 * 阿里云短信服务配置（验证码登录）
 *
 * 单独一套 AK/SK（SMS_ACCESS_KEY_*），不复用 OSS 的那把 ——
 * OSS 的 AK 只有存储权限，短信要 dysmsapi 权限，权限最小化也更好审计。
 * 配置缺失时 isSmsConfigured() 返回 false，发送接口直接报「短信服务未配置」。
 */
export const smsConfig = {
  /** 阿里云 AccessKeyId（短信权限的 RAM 用户） */
  accessKeyId: process.env.SMS_ACCESS_KEY_ID || '',
  /** 阿里云 AccessKeySecret */
  accessKeySecret: process.env.SMS_ACCESS_KEY_SECRET || '',
  /** 短信签名（SignName，需已审核通过） */
  signName: process.env.SMS_SIGN_NAME || '',
  /** 验证码模板 Code（TemplateCode，需已审核通过，模板参数含 ${code}） */
  templateCode: process.env.SMS_TEMPLATE_CODE || '',
  /** 接入地址：国内短信走中心接入点 */
  endpoint: process.env.SMS_ENDPOINT || 'dysmsapi.aliyuncs.com',

  /** 验证码位数 */
  codeLength: parseInt(process.env.SMS_CODE_LENGTH || '6', 10),
  /** 验证码有效期（秒） */
  expireSeconds: parseInt(process.env.SMS_CODE_EXPIRE_SECONDS || '300', 10),
  /** 同一手机号两次发送的最小间隔（秒） */
  resendIntervalSeconds: parseInt(process.env.SMS_RESEND_INTERVAL_SECONDS || '60', 10),
  /** 单个验证码最多允许的校验失败次数 */
  maxAttempts: parseInt(process.env.SMS_MAX_ATTEMPTS || '5', 10),
  /** 同一手机号 24 小时内最多发送次数 */
  maxPerPhonePerDay: parseInt(process.env.SMS_MAX_PER_PHONE_PER_DAY || '10', 10),
  /** 同一 IP 每小时最多发送次数 */
  maxPerIpPerHour: parseInt(process.env.SMS_MAX_PER_IP_PER_HOUR || '20', 10),
}

/** 短信服务配置是否完整（AK/SK + 签名 + 模板缺一不可） */
export function isSmsConfigured(): boolean {
  return !!(
    smsConfig.accessKeyId
    && smsConfig.accessKeySecret
    && smsConfig.signName
    && smsConfig.templateCode
  )
}
