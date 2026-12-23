export async function api(path, data) {
  const response = await fetch('/api/auth/' + path, {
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
