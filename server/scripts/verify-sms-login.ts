/**
 * 验证码登录链路自测脚本
 *
 * 覆盖：
 *   1. 配置检查（AK/SK + 签名 + 模板是否齐全）
 *   2. 阿里云发送链路（用配置好的 AK 真实发起一次，能验证到阿里云侧返回）
 *   3. 验证码校验逻辑（正确 / 错误 / 过期 / 错误次数超限）
 *   4. 验证码登录 + 未注册手机号自动注册
 *
 * 运行：cd server && npx tsx scripts/verify-sms-login.ts
 *
 * 安全约定：只创建带 TEST 前缀的临时手机号数据，收尾只删自己造的数据，
 * 不碰库里的真实用户（与 E2E 同一条底线）。
 */
import db from '../src/config/db.js'
import { isSmsConfigured, smsConfig } from '../src/config/sms.js'
import * as smsService from '../src/services/sms.service.js'
import * as authService from '../src/services/auth.service.js'

/**
 * 测试用手机号（收尾会删除自己创建的那条）
 * 可通过环境变量 TEST_PHONE 覆盖，默认用保留测试号段 19999990001
 */
const TEST_PHONE = process.env.TEST_PHONE || '19999990001'

/** 打印分节标题 */
function section(title: string): void {
  console.log(`\n========== ${title} ==========`)
}

/** 打印步骤结果 */
function step(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

async function main(): Promise<void> {
  console.log('验证码登录链路自测')
  console.log(`数据库：${process.env.DATABASE_URL || '(默认)'}`)
  console.log(`短信配置：AK=${smsConfig.accessKeyId ? '已配置' : '未配置'} / 签名=${smsConfig.signName || '未配置'} / 模板=${smsConfig.templateCode || '未配置'}`)

  // ---------- 1. 配置检查 ----------
  section('1. 配置检查')
  const configured = isSmsConfigured()
  step('短信配置完整性', configured, configured ? '齐全' : '缺少 AK/SK、签名或模板（发送接口会返回 500「短信服务未配置」）')

  // ---------- 2. 发送链路 ----------
  section('2. 阿里云发送链路')
  try {
    const res = await smsService.sendLoginCode(TEST_PHONE, '127.0.0.1')
    step('SendSms 调用', true, `已下发，有效期 ${res.expireSeconds}s，建议 ${res.resendAfter}s 后重发`)
  } catch (err: any) {
    // 未配置 AK 时是本地拦截（500），配置了但密钥/签名/模板有问题时会带上阿里云返回信息
    const detail = err?.message || String(err)
    step('SendSms 调用', false, detail)
    console.log('   （配置齐全时这里应成功；未配置时属预期失败）')
  }

  // ---------- 3. 验证码校验逻辑 ----------
  section('3. 验证码校验逻辑')

  // 清理上一轮残留
  await db.smsVerificationCode.deleteMany({ where: { phone: TEST_PHONE } })

  const makeRecord = async (code: string, expiresInMs: number) => {
    return db.smsVerificationCode.create({
      data: {
        phone: TEST_PHONE,
        code,
        scene: 'login',
        status: 1,
        expiresAt: new Date(Date.now() + expiresInMs),
        requestIp: '127.0.0.1',
      },
    })
  }

  // 3.1 正确验证码
  await makeRecord('123456', 5 * 60 * 1000)
  try {
    await smsService.verifyLoginCode(TEST_PHONE, '123456')
    step('正确验证码 → 校验通过', true)
  } catch (err: any) {
    step('正确验证码 → 校验通过', false, err?.message)
  }

  // 3.2 一次性：同码再次校验应失败
  try {
    await smsService.verifyLoginCode(TEST_PHONE, '123456')
    step('验证码一次性（重复使用被拒）', false, '第二次仍通过，说明未作废')
  } catch (err: any) {
    step('验证码一次性（重复使用被拒）', true, err?.message)
  }

  // 3.3 错误验证码 + 剩余次数提示
  await makeRecord('654321', 5 * 60 * 1000)
  try {
    await smsService.verifyLoginCode(TEST_PHONE, '000000')
    step('错误验证码被拒', false, '竟然通过了')
  } catch (err: any) {
    step('错误验证码被拒', true, err?.message)
  }

  // 3.4 过期验证码
  await makeRecord('111111', -1000)
  try {
    await smsService.verifyLoginCode(TEST_PHONE, '111111')
    step('过期验证码被拒', false, '竟然通过了')
  } catch (err: any) {
    step('过期验证码被拒', true, err?.message)
  }

  // 3.5 错误次数超限
  await makeRecord('222222', 5 * 60 * 1000)
  for (let i = 0; i < smsConfig.maxAttempts; i++) {
    try { await smsService.verifyLoginCode(TEST_PHONE, '999999') } catch { /* 预期失败 */ }
  }
  try {
    await smsService.verifyLoginCode(TEST_PHONE, '222222')
    step('错误次数超限后作废', false, '超限后仍可用正确码通过')
  } catch (err: any) {
    step('错误次数超限后作废', true, err?.message)
  }

  // 3.6 频控：60 秒内重复发送被拒
  await db.smsVerificationCode.deleteMany({ where: { phone: TEST_PHONE } })
  await db.smsVerificationCode.create({
    data: {
      phone: TEST_PHONE, code: '333333', scene: 'login', status: 1,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000), requestIp: '127.0.0.1',
    },
  })
  try {
    await smsService.sendLoginCode(TEST_PHONE, '127.0.0.1')
    step('60 秒内重复发送被拒', false, '未触发频控')
  } catch (err: any) {
    step('60 秒内重复发送被拒', true, err?.message)
  }

  // ---------- 4. 验证码登录 + 自动注册 ----------
  section('4. 验证码登录 + 自动注册')
  await db.smsVerificationCode.deleteMany({ where: { phone: TEST_PHONE } })
  const existed = await db.user.findUnique({ where: { phone: TEST_PHONE } })
  console.log(`   测试手机号 ${TEST_PHONE} 原本${existed ? '已存在（不会自动注册）' : '不存在（应自动注册）'}`)

  await makeRecord('246810', 5 * 60 * 1000)
  try {
    const result = await authService.loginBySmsCode(TEST_PHONE, '246810')
    step('验证码登录', Boolean(result?.token), `isNewUser=${result?.isNewUser}，realName=${result?.user?.realName}`)
    const created = await db.user.findUnique({ where: { phone: TEST_PHONE } })
    step('自动注册落库', !!created, created ? `id=${created.id}，status=${created.status}，systemRole=${created.systemRole}` : '用户未落库')
  } catch (err: any) {
    step('验证码登录', false, err?.message)
  }

  // ---------- 5. 密码登录不受影响 ----------
  section('5. 密码登录回归')
  try {
    const res = await authService.login({ phone: '13800000000', password: 'admin123' })
    step('密码登录（默认管理员）', Boolean(res?.token), 'token 已签发')
  } catch (err: any) {
    step('密码登录（默认管理员）', false, err?.message)
  }

  // ---------- 6. 清理自建测试数据 ----------
  section('6. 清理自建测试数据')
  const deletedCodes = await db.smsVerificationCode.deleteMany({ where: { phone: TEST_PHONE } })
  console.log(`   已删除测试验证码 ${deletedCodes.count} 条`)
  if (!existed) {
    // 只删本脚本新建的账号（手机号是本脚本专用测试号）
    const deletedUser = await db.user.deleteMany({ where: { phone: TEST_PHONE } })
    console.log(`   已删除自动注册的测试用户 ${deletedUser.count} 条`)
  } else {
    console.log('   测试手机号原本就存在，未删除用户')
  }

  await db.$disconnect()
}

main().catch(async (err) => {
  console.error('自测脚本异常：', err)
  await db.$disconnect()
  process.exit(1)
})
