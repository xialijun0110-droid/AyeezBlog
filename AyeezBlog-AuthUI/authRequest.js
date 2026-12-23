// 只替换请求副本，保留原始表单供浏览器密码管理器使用。
export async function encryptPassword(path, data) {
  if (!globalThis.crypto?.subtle) throw new Error('密码加密需要 HTTPS 或 localhost，请使用安全连接')
  const { publicKey, challenge } = await api('password-key')
  if (!publicKey || !challenge) throw new Error('无法获取密码加密凭证，请刷新后重试')
  try {
    const key = await crypto.subtle.importKey(
      'spki', Uint8Array.from(atob(publicKey), c => c.charCodeAt(0)),
      { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt'],
    )
    const utf8 = new TextEncoder()
    const label = utf8.encode(path + ':' + challenge)
    const encrypted = await crypto.subtle.encrypt({ name: 'RSA-OAEP', label }, key, utf8.encode(data.password))
    return { ...data, password: challenge + '.' + btoa(String.fromCharCode(...new Uint8Array(encrypted))) }
  } catch {
    throw new Error('密码加密失败，请刷新后重试')
  }
}

export async function api(path, data) {
  const endpoint = '/auth/' + path
  if (data && Object.hasOwn(data, 'password')) data = await encryptPassword(endpoint, data)
  const response = await fetch('/api' + endpoint, {
    method: data ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Ayeez-Admin-Request': '1' },
    body: data ? JSON.stringify(data) : undefined,
  })
  if (path === 'me' && response.status === 401) return null
  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const failure = new Error(result.message || '认证服务暂不可用，请稍后再试')
    if (response.status === 429 && result.retryAfter > 0) failure.retryAfter = Number(result.retryAfter)
    throw failure
  }
  return result
}
