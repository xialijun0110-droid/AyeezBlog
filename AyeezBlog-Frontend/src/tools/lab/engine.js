import { notes } from './notes.js'

// 时钟以毫秒为单位。正常、故障和修复沿用同一串请求，只改变故障参数或处理策略。
const definitions = [
  {
    id: 'vue',
    name: 'Vue 搜索结果错乱',
    level: '入门',
    time: 5,
    tag: '前端',
    topic: '异步竞态',
    summary: '搜索框里明明是「vue」，列表却跳回了「v」的结果。哪次请求覆盖了它？',
    learn: '对照两次搜索的发出与返回顺序，判断谁应该更新页面。',
    slider: '首次请求延迟',
    unit: 'ms',
    range: [300, 1000, 20, 600],
    desc: '两次输入相隔 80 ms。让第一个请求变慢，第二个请求仍耗时 120 ms。',
    culprit: 1,
    order: [2, 0, 1],
    focus: 3,
    names: ['输入框', '搜索接口', '收到响应', '结果列表'],
    icons: ['search', 'cloud', 'arrows-exchange', 'list'],
    aliases: '异步 乱序 浏览器 防抖 竞态',
    chart: '搜索请求时序',
    metric: 3,
    strategy: { language: 'JavaScript', simulate: browser, duration: (p) => p + 60 }
  },
  {
    id: 'java',
    name: 'Java 连接池耗尽',
    level: '进阶',
    time: 8,
    tag: '后端',
    topic: '连接池',
    summary: 'SQL 只跑了 20 ms，接口却频繁超时。数据库连接到底去哪了？',
    learn: '区分连接占用时间和 SQL 耗时，拆解排队与超时。',
    slider: '远程调用耗时',
    unit: 'ms',
    range: [300, 900, 50, 500],
    desc: '每秒 50 个请求，共 8 条连接。查询耗时 20 ms，等连接超过 180 ms 就超时。',
    culprit: 2,
    order: [1, 2, 0],
    focus: 1,
    names: ['请求入口', '连接池', '数据库', '远程服务'],
    icons: ['api', 'plug-connected', 'database', 'cloud'],
    aliases: '慢查询 数据库 超时 HikariCP',
    chart: '池内连接与排队请求',
    metric: 2,
    strategy: { language: 'Java', simulate: poolLab, duration: (p) => 1400 + 20 + p }
  },
  {
    id: 'redis',
    name: 'Redis 缓存击穿',
    level: '挑战',
    time: 10,
    tag: '缓存',
    topic: '热点数据',
    summary: '一个热门商品的缓存刚过期，数据库负载瞬间飙升。怎样挡住这波请求？',
    learn: '观察缓存回填前的并发请求，理解按键合并回源。',
    slider: '热点请求速率',
    unit: '次/秒',
    range: [600, 1800, 200, 1000],
    desc: '连续 200 ms 访问同一商品。数据库可并行处理 50 次查询，单次耗时 100 ms。',
    culprit: 0,
    order: [0, 2, 1],
    focus: 2,
    names: ['商品请求', 'Redis', '回源查询', 'MySQL'],
    icons: ['world', 'stack-2', 'arrows-exchange', 'database'],
    aliases: '数据库 回源 热键',
    chart: '数据库并发与排队请求',
    metric: 1,
    strategy: { language: '伪代码', simulate: cacheLab, duration: (p) => Math.ceil(p / 500) * 100 + 100 }
  }
]

// 场景按 ID 选择策略。展示数据不携带函数，恢复进度时只计算时长，不重建请求明细。
const scenarios = Object.fromEntries(definitions.map(({ id, strategy }) => [id, strategy]))
export const labs = definitions.map(({ strategy, ...lab }, i) => ({
  ...lab,
  number: '0' + (i + 1),
  language: strategy.language,
  ...notes[lab.id]
}))

const m = (label, value, unit = '', bad = false) => ({ label, value, unit, bad })
const count = (rows, fn) => rows.reduce((n, r) => n + Number(fn(r)), 0)
const peak = (rows, fn) => rows.reduce((n, r) => Math.max(n, fn(r)), 0)
const event = (at, text, level = 'INFO') => ({ at, text, level })
const fmt = (v) => v.toLocaleString('en-US')
// 只在界面读取回放帧时翻译动态文案，计算、进度恢复和离线测试沿用原始数据。
const original = text => text

function browser(p, phase, total) {
  const first = phase === 'base' ? 60 : p,
    fixed = phase === 'fixed'
  const logs = [
    event(0, '发出 #1　GET /search?q=v'),
    event(80, '发出 #2　GET /search?q=vue'),
    event(200, '#2 返回 200 · 列表更新为「vue」')
  ]
  if (phase === 'base') logs.push(event(first, '#1 返回 200 · 列表更新为「v」'))
  else if (fixed) logs.push(event(first, '#1 返回 200 · 请求序号已过期，忽略结果', 'OK'))
  else logs.push(event(first, '#1 返回 200 · 列表又被更新为「v」', 'WARN'))
  const frame = (t, translate = original) => {
    const wrong = phase === 'fault' && t >= first
    const current = t < 80 ? 'v' : 'vue'
    const shown = wrong ? 'v' : t >= 200 ? 'vue' : t >= first ? 'v' : '—'
    const received = Number(t >= first) + Number(t >= 200),
      sent = t < 80 ? 1 : 2
    return {
      metrics: [
        m('当前输入', current),
        m('列表内容', shown, '', wrong),
        m('已返回', received, ' / 2'),
        m('过期写入', +wrong, '次', wrong)
      ],
      stats: [current, translate(sent + ' 次', String(sent)), translate(received + ' 次', String(received)), shown],
      detail: [
        t < 80 ? '用户输入了 v' : '用户已把关键词改为 vue',
        translate(sent + ' 个在途或已完成的搜索请求', `Search requests sent so far · ${sent}`),
        translate(received + ' 个响应已经返回，接口均成功', `Successful responses received · ${received}`),
        shown === '—' ? '等待响应' : translate('当前列表对应「' + shown + '」', `Showing results for “${shown}”`)
      ]
    }
  }
  const trace = [
    ['#1 · v', '0 ms', first + ' ms', fixed ? '丢弃旧结果' : '写入 v'],
    ['#2 · vue', '80 ms', '200 ms', '写入 vue']
  ]
  return { total, frame, logs, cols: ['请求', '发出', '返回', '处理'], trace, first }
}

// 为每个到达的请求分配最早可用的连接，包括还没开始的排队任务。
function reserve(pool, arrive, cost, limit = Infinity) {
  const first = Math.min(...pool),
    start = Math.max(first, arrive)
  if (start - arrive > limit) return null
  pool[pool.indexOf(first)] = start + cost
  return start
}
function poolLab(p, phase, total) {
  const duration = phase === 'base' ? 40 : p
  const held = 20 + (phase === 'fixed' ? 0 : duration),
    pool = Array(8).fill(0)
  const jobs = Array.from({ length: 60 }, (_, i) => {
    const a = i * 20,
      s = reserve(pool, a, held, 180)
    if (s === null) return { id: i + 1, a, s, waitEnd: a + 180, end: a + 180 }
    return { id: i + 1, a, s, waitEnd: s, release: s + held, end: s + 20 + duration }
  })
  const lines = sample(jobs, total)
  const first = jobs[0],
    waiting = jobs.find((r) => r.waitEnd > r.a),
    timeout = jobs.find((r) => r.s === null)
  const logs = [event(0, '#1 取得连接 · 池容量 8'), event(20, '#1 SQL 完成 · 只读查询耗时 20 ms')]
  const release = event(first.release, '#1 归还连接 · 持有 ' + held + ' ms', phase === 'fixed' ? 'OK' : 'INFO')
  if (phase === 'fixed') logs.push(release)
  logs.push(event(20, '#1 开始调用下游'), event(first.end, '#1 下游返回 · 调用耗时 ' + duration + ' ms'))
  if (phase !== 'fixed') logs.push(release)
  if (waiting) logs.push(event(waiting.a, '8 条连接全部占用 · #' + waiting.id + ' 开始排队', 'WARN'))
  if (timeout) logs.push(event(timeout.end, '#' + timeout.id + ' 等待 180 ms · 获取连接超时', 'ERROR'))
  const missed = count(jobs, (r) => r.s === null)
  logs.push(
    event(
      peak(jobs, (r) => r.end),
      '共 60 个请求 · ' + missed + ' 次获取连接超时',
      missed ? 'WARN' : 'OK'
    )
  )
  function frame(t, translate = original) {
    const visible = lines.filter((r) => r.t <= t)
    const a = peak(visible, (r) => r.active),
      q = peak(visible, (r) => r.queued)
    const err = count(jobs, (r) => r.s === null && r.end <= t)
    const sent = count(jobs, (r) => r.a <= t),
      done = count(jobs, (r) => r.s !== null && r.end <= t)
    const instant = visible.at(-1)
    const elapsed = Math.floor(t),
      heldMs = Math.min(elapsed, held)
    return {
      metrics: [
        m('占用峰值', a, ' / 8', a === 8),
        m('排队峰值', q, '个', q > 0),
        m('获取超时', err, '次', err > 0),
        m('连接持有', heldMs, 'ms', heldMs > 160)
      ],
      stats: [translate(sent + ' 次', String(sent)), translate('峰值 ', 'Peak ') + a + '/8', '20 ms', Math.min(duration, Math.max(0, elapsed - 20)) + ' ms'],
      detail: [
        translate(`按 20 ms 间隔发出请求，已发出 ${sent} 次`, `Requests sent at 20 ms intervals · ${sent}`),
        translate(`此刻有 ${instant.active} 条连接在使用，另有 ${instant.queued} 个请求排队`, `Active connections · ${instant.active}. Queued requests · ${instant.queued}.`),
        '只读查询耗时始终为 20 ms',
        translate(`下游已完成 ${done} 次调用，获取连接超时的请求未进入下游`, `Completed calls · ${done}. Requests that timed out in the pool never reached this service.`)
      ]
    }
  }
  return {
    total,
    frame,
    lines,
    logs,
    cols: ['请求', '发出', '获取连接', '归还连接', '结果'],
    trace: jobs.map((j) => [
      '#' + j.id,
      j.a + ' ms',
      j.s === null ? '超时' : j.s + ' ms',
      j.s === null ? '—' : j.release + ' ms',
      j.s === null ? '等待 180 ms' : j.end - j.a + ' ms'
    ]),
    jobs
  }
}
function cacheLab(p, phase, total) {
  const pool = Array(50).fill(0),
    n = p / 5
  const jobs = Array.from({ length: n }, (_, i) => {
    const a = (i * 1000) / p,
      miss = phase !== 'base' && a < 100
    if (!miss) return { a, end: a + 2, kind: '缓存命中' }
    if (phase === 'fixed' && i !== 0) return { a, end: 100, kind: '共享结果', miss }
    const s = reserve(pool, a, 100)
    return { a, s, waitEnd: s, release: s + 100, end: s + 100, kind: '独立查库', miss }
  })
  const readers = jobs.filter((j) => j.s != null),
    lines = sample(readers, total)
  const logs = [event(0, '商品 item:42 · ' + fmt(p) + ' 次/秒，持续 200 ms')]
  if (phase === 'base') logs.push(event(2, 'item:42 命中缓存 · 2 ms'))
  else {
    logs.push(event(0, 'item:42 已过期 · #1 发起查库', 'WARN'))
    if (phase === 'fixed') logs.push(event(1000 / p, '同键请求正在刷新 · #2 等待共享结果'))
    else logs.push(event(1000 / p, 'item:42 再次未命中 · #2 也发起查库', 'WARN'))
    const queued = readers.find((r) => r.s > r.a)
    if (queued) logs.push(event(queued.a, '数据库并发达到 50 · 后续查库排队', 'ERROR'))
    logs.push(
      event(
        100,
        '#1 已回填缓存 · ' +
          (phase === 'fixed' ? '唤醒 ' + (p / 10 - 1) + ' 个等待者' : '还有 ' + (p / 10 - 1) + ' 个重复查库任务')
      )
    )
  }
  logs.push(
    event(
      peak(jobs, (r) => r.end),
      '请求完成 · 共执行 ' + readers.length + ' 次数据库查询',
      phase === 'fault' ? 'WARN' : 'OK'
    )
  )
  function frame(t, translate = original) {
    const now = jobs.filter((r) => r.a <= t)
    const misses = count(now, (r) => !!r.miss),
      queries = count(now, (r) => r.s != null)
    const visible = lines.filter((r) => r.t <= t),
      q = peak(visible, (r) => r.queued)
    const longest = Math.round(peak(now, (r) => Math.min(t, r.end) - r.a)),
      a = peak(visible, (r) => r.active)
    return {
      metrics: [
        m('缓存未命中', misses, '次'),
        m('回源任务', queries, '次', queries > 1),
        m('排队峰值', q, '个', q > 0),
        m('最长耗时', longest, 'ms', longest > 100)
      ],
      stats: [
        translate(now.length + ' 次', String(now.length)),
        translate(misses + ' 次未命中', `${misses} ${misses === 1 ? 'miss' : 'misses'}`),
        translate(queries + ' 次', String(queries)),
        translate('峰值 ', 'Peak ') + a + '/50'
      ],
      detail: [
        '所有请求都在读取 item:42',
        translate(`已命中 ${now.length - misses} 次，未命中 ${misses} 次`, `Hits · ${now.length - misses}. Misses · ${misses}.`),
        translate(`已提交 ${queries} 次查库任务，含排队中的任务`, `Queries submitted, including queued requests · ${queries}`),
        translate(`目前有 ${visible.at(-1).active} 次查库在执行，峰值排队 ${q} 次`, `Active queries · ${visible.at(-1).active}. Peak queue · ${q}.`)
      ]
    }
  }
  const ms = (t) => Math.round(t * 10) / 10 + ' ms'
  return {
    total,
    lines,
    logs,
    frame,
    cols: ['请求', '到达', '处理', '响应耗时'],
    trace: jobs.map((j, i) => ['#' + (i + 1), ms(j.a), j.kind, ms(j.end - j.a)]),
    jobs
  }
}
// 使用真实入队、开始与释放时间采样，同一毫秒先释放再分配。
function sample(rows, total) {
  return Array.from(new Set([0, total, ...rows.flatMap((r) => [r.a, r.waitEnd, r.release].filter((t) => t != null))]))
    .sort((a, b) => a - b)
    .map((t) => ({
      t,
      active: count(rows, (r) => r.s != null && r.s <= t && r.release > t),
      queued: count(rows, (r) => r.a <= t && r.waitEnd > t)
    }))
}

export function simulate(id, p, phase) {
  const scenario = scenarios[id]
  const run = scenario.simulate(p, phase, scenario.duration(p))
  run.logs.sort((a, b) => a.at - b.at)
  run.result = run.frame(run.total).metrics
  return run
}

export function metricUnit(unit, translate = original) {
  return unit === '次' || unit === '个' ? translate(unit, '') : unit
}

export function formatMetric({ value, unit: rawUnit }, translate = original) {
  const unit = metricUnit(rawUnit, translate)
  return String(value) + (unit ? ' ' + unit.trim() : '')
}

export function searchLabs(query, translate = original) {
  const words = query.toLowerCase().trim().split(/\s+/)
  return labs.filter((lab) => {
    const fields = [lab.name, lab.tag, lab.topic, lab.summary, lab.level, lab.aliases, ...lab.names]
    const text = fields.concat(fields.map(field => translate(field)))
      .join(' ')
      .toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

export function newRun(lab, value = lab.range[3]) {
  return {
    value,
    phase: 'base',
    time: scenarios[lab.id].duration(value),
    playing: false,
    speed: 1,
    diagnosed: false,
    hint: false,
    hintOpen: false,
    pick: null,
    rejected: false,
    misses: 0,
    attempt: null,
    watched: false,
    completed: false
  }
}

// 请求列表只展示截至游标时刻的结果，避免把尚未发生的响应、超时提前透露。
export function traceAt(run, time) {
  const result = []
  for (const [i, row] of run.trace.entries()) {
    const job = run.jobs?.[i]
    if (time < (job?.a ?? (i === 0 ? 0 : 80))) break
    const cells = [...row]
    if (!job) {
      if (time < (i === 0 ? run.first : 200)) {
        cells[2] = '—'
        cells[3] = '在途'
      }
    } else if (job.kind) {
      if (job.end > time) cells[3] = '等待中'
    } else {
      if (job.end > time) cells[4] = '处理中'
      if (job.waitEnd > time) cells[2] = '排队中'
      if (job.release > time) cells[3] = '—'
    }
    result.push(cells)
  }
  return result
}
