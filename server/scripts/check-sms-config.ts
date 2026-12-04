/**
 * 本地开发环境的短信配置自检（不发短信，只确认配置能被正确加载）
 *
 * 运行：cd server && npx tsx scripts/check-sms-config.ts
 */
import { isSmsConfigured, smsConfig } from '../src/config/sms.js'

console.log('短信配置自检')
console.log('  AK 已配置:', Boolean(smsConfig.accessKeyId))
console.log('  Secret 已配置:', Boolean(smsConfig.accessKeySecret))
console.log('  签名:', smsConfig.signName || '(空)')
console.log('  模板:', smsConfig.templateCode || '(空)')
console.log('  endpoint:', smsConfig.endpoint)
console.log('  有效期:', smsConfig.expireSeconds, 's | 重发间隔:', smsConfig.resendIntervalSeconds, 's')
console.log('  配置完整性:', isSmsConfigured() ? '✅ 齐全，可正常发送' : '❌ 缺项，发送接口会返回 500「短信服务未配置」')
