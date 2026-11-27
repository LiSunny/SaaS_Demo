import type { Request, Response, NextFunction } from 'express'
import * as authService from '../services/auth.service.js'
import * as smsService from '../services/sms.service.js'

/** 手机号格式校验 */
const PHONE_RE = /^1[3-9]\d{9}$/

/**
 * 取客户端 IP（频控用）
 * 未开启 trust proxy 时 req.ip 是直连地址，部署在反代后则优先取 X-Forwarded-For 首段
 */
function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim()
  }
  return req.ip || req.socket?.remoteAddress || ''
}

/**
 * POST /api/auth/login
 * Body: { phone: string, password: string }
 */
export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { phone, password } = req.body

    if (!phone || !password) {
      res.status(400).json({
        code: 400,
        message: '请输入手机号和密码',
        data: null,
      })
      return
    }

    const result = await authService.login({ phone, password })

    res.json({
      code: 0,
      message: '登录成功',
      data: result,
    })
  } catch (err) {
    next(err)
  }
}

/**
 * POST /api/auth/sms-code
 * Body: { phone: string }
 * 发送短信验证码（阿里云短信服务）
 */
export async function sendSmsCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { phone } = req.body

    if (!phone || !PHONE_RE.test(String(phone))) {
      res.status(400).json({
        code: 400,
        message: '请输入正确的手机号',
        data: null,
      })
      return
    }

    const result = await smsService.sendLoginCode(String(phone), getClientIp(req))

    res.json({
      code: 0,
      message: '验证码已发送',
      data: result,
    })
  } catch (err) {
    next(err)
  }
}

/**
 * POST /api/auth/login-by-code
 * Body: { phone: string, code: string }
 * 短信验证码登录（未注册手机号自动注册并放行）
 */
export async function loginBySmsCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { phone, code } = req.body

    if (!phone || !code) {
      res.status(400).json({
        code: 400,
        message: '请输入手机号和验证码',
        data: null,
      })
      return
    }

    if (!PHONE_RE.test(String(phone))) {
      res.status(400).json({
        code: 400,
        message: '请输入正确的手机号',
        data: null,
      })
      return
    }

    const result = await authService.loginBySmsCode(String(phone), String(code).trim())

    res.json({
      code: 0,
      message: result.isNewUser ? '注册成功，已为你登录' : '登录成功',
      data: result,
    })
  } catch (err) {
    next(err)
  }
}

/**
 * GET /api/auth/profile
 * 需登录
 */
export async function profile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await authService.getProfile(req.user!.id)

    res.json({
      code: 0,
      message: 'ok',
      data: user,
    })
  } catch (err) {
    next(err)
  }
}
