import request from '@/utils/request'

export interface LoginParams {
  phone: string
  password: string
}

export interface LoginResult {
  token: string
  /** 验证码登录时为 true：本次是首次用该手机号、自动注册出来的账号 */
  isNewUser?: boolean
  user: {
    id: number
    phone: string
    realName: string
    email: string
    status: number
    systemRole: string | null
    position?: string | null  // 岗位 key（非系统角色用户）
    groups?: string[]         // 企业使用群体（导航分组）
    enterpriseName?: string | null // 所在企业名称
  }
}

export interface SendSmsCodeResult {
  /** 验证码有效期（秒） */
  expireSeconds: number
  /** 建议的再次发送间隔（秒） */
  resendAfter: number
}

/**
 * 用户登录（手机号 + 密码）
 * POST /api/auth/login
 */
export async function loginApi(params: LoginParams): Promise<LoginResult> {
  const res = await request.post('/auth/login', params)
  return (res as any).data
}

/**
 * 发送短信验证码
 * POST /api/auth/sms-code
 */
export async function sendSmsCodeApi(phone: string): Promise<SendSmsCodeResult> {
  const res = await request.post('/auth/sms-code', { phone })
  return (res as any).data
}

/**
 * 验证码登录（手机号 + 短信验证码）
 * 未注册手机号会自动注册并放行
 * POST /api/auth/login-by-code
 */
export async function loginBySmsCodeApi(phone: string, code: string): Promise<LoginResult> {
  const res = await request.post('/auth/login-by-code', { phone, code })
  return (res as any).data
}
