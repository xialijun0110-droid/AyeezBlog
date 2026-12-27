import { locale, t } from '../i18n/index.js'
const events = {
  'source:new': '检测到新的登录网络',
  'device:new': '新浏览器或设备登录',
  'login:failed': '登录失败',
  'mfa:failed': '二次验证失败',
  'mfa:reset': '已重置二次验证',
  'password:change': '已修改密码',
  'password:reset': '已重置密码',
  'passkey:add': '已绑定通行密钥',
  'passkey:remove': '已移除通行密钥',
  'token:create': '已创建个人令牌',
  'token:remove': '个人令牌已撤销',
  'site:profile': '已同步站长介绍',
  'bind:github': '已绑定 GitHub',
  'bind:google': '已绑定 Google',
  'social:failed': '第三方登录失败',
  'registration:true': '已开放注册',
  'registration:false': '已关闭注册',
}
const methods = {
  password: '密码', totp: '验证器', passkey: '通行密钥', email: '邮箱验证码',
  recovery: '恢复码', github: 'GitHub', google: 'Google', register: '账号注册',
}
const operations = {
  setup: '设置验证器', enable: '启用验证器', disable: '关闭验证器', regenerate: '生成新恢复码',
  password: '修改密码', bind: '绑定邮箱', unbind: '解除第三方绑定', device: '下线设备', grant: '撤销应用授权',
}
export function methodLabel(value) {
  return String(value || '').split('+').map(key => key === 'passkey' ? t('通行密钥', 'Passkey') : t(methods[key] || '其他方式')).join(' + ')
}
export function eventLabel(value) {
  if (Object.hasOwn(events, value)) return t(events[value])
  const [type, detail] = String(value).split(':')
  if (type === 'login') {
    const method = methodLabel(detail)
    return t(method + '登录成功', 'Signed in with ' + method)
  }
  if (type === 'attempt' || type === 'security') {
    const attempt = type === 'attempt'
    const operation = operations[detail] || (attempt ? '变更安全设置' : '更新安全设置')
    return t((attempt ? '请求' : '已') + operation, (attempt ? 'Requested · ' : 'Completed · ') + t(operation))
  }
  if (type === 'permission') return t('更新权限设置')
  if (type === 'members' || type === 'account') return t('账号管理操作')
  return t('账号活动')
}

// 审计记录的 UTC DATETIME 不带偏移量，消息接口则返回 Unix 秒。
export function eventTime(value) {
  if (!value) return '—'
  const date = new Date(/^\d{4}-\d\d-\d\dT[\d:.]+$/.test(value) ? value + 'Z' : value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(locale.value, { hour12: false })
}

// 仅用于展示，不根据浏览器标识判断设备身份或登录权限。
export function deviceLabel(agent) {
  const ua = agent || ''
  const systems = [
    [/iPhone/i, 'iPhone'], [/iPad/i, 'iPad'], [/Android/i, 'Android'],
    [/Windows/i, 'Windows'], [/Macintosh|Mac OS|macOS/i, 'macOS'], [/CrOS/i, 'ChromeOS'], [/Linux/i, 'Linux'],
  ]
  const browsers = [
    [/Edg(?:e|A|iOS)?\//i, 'Edge'], [/OPR\//i, 'Opera'], [/Firefox|FxiOS/i, 'Firefox'],
    [/Chrome|CriOS/i, 'Chrome'], [/Safari/i, 'Safari'],
  ]
  const system = systems.find(([pattern]) => pattern.test(ua))?.[1]
  const browser = browsers.find(([pattern]) => pattern.test(ua))?.[1]
  return [browser, system].filter(Boolean).join(' · ') || t('其他设备')
}
