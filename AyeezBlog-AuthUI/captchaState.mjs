// 每个登录页独立持有验证码。请求、解码和计时器的生命周期仍由各页面控制。
export function createCaptchaState() {
  return {
    phase: 'empty',
    refreshId: 0,
    challenge: null,
    answer: '',
    cooldown: 0,
    retryAt: 0,

    get refreshing() {
      return this.phase === 'refreshing'
    },
    get retryLabel() {
      return Math.floor(this.cooldown / 60) + ':' + String(this.cooldown % 60).padStart(2, '0')
    },

    beginRefresh({ keepImage = false } = {}) {
      if (this.phase !== 'empty' && this.phase !== 'ready') return false
      this.refreshId++
      this.phase = 'refreshing'
      this.answer = ''
      if (!keepImage) this.challenge = null
      return true
    },
    isCurrent(id) {
      // 通行密钥可能先进入二次验证再返回登录，此时旧请求和新请求可能同时在途。
      return this.refreshing && id === this.refreshId
    },
    finishRefresh(next = this.challenge, id = this.refreshId) {
      if (!this.isCurrent(id)) return
      this.challenge = next
      this.phase = next ? 'ready' : 'empty'
    },

    clear() {
      this.challenge = null
      this.answer = ''
      if (this.phase !== 'cooldown') this.phase = 'empty'
    },
    reset() {
      // 登录与注册分别计数，切换时重查服务端锁定状态。
      this.clear()
      this.cooldown = this.retryAt = 0
      this.phase = 'empty'
    },
    lock(seconds) {
      this.clear()
      this.phase = 'cooldown'
      this.cooldown = seconds
      this.retryAt = Date.now() + seconds * 1000
    },
    tick() {
      if (this.phase !== 'cooldown') return false
      this.cooldown = Math.max(0, Math.ceil((this.retryAt - Date.now()) / 1000))
      if (this.cooldown) return false
      this.phase = 'empty'
      return true
    },
  }
}
