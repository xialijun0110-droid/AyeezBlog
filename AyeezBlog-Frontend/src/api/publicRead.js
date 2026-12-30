// Railway 空闲后 Java 和数据库可能先后唤醒。只重试幂等读取，写入、统计和 AI 请求不重放。
export async function publicRead(send) {
  const deadline = Date.now() + 30000
  for (let attempt = 0; ; attempt++) {
    try {
      return await send(Math.min(22000, Math.max(1, deadline - Date.now())))
    } catch (error) {
      // axios 与 fetch 的状态码及超时错误格式不同。明确的 4xx 和主动取消不重试。
      const status = error.response?.status ?? error.status
      const networkError = !status && (error instanceof TypeError || error.name === 'TimeoutError' ||
        ['ECONNABORTED', 'ETIMEDOUT', 'ERR_NETWORK'].includes(error.code))
      const transient = [502, 503, 504].includes(status) ||
        (attempt === 0 && (status === 500 || networkError))
      const delay = Math.min(600 * 2 ** attempt, 5000)
      if (!transient || attempt >= 7 || deadline - Date.now() < delay + 1000) throw error
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }
}
