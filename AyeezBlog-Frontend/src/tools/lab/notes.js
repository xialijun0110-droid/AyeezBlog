export const notes = {
  vue: {
    goal: '连续输入 v 和 vue，找出列表为什么会跳回 v 的搜索结果。',
    hint: '把每个关键词的请求发出、响应到达和列表更新排在同一条时间线上。',
    question: '输入框停在 vue，列表为什么又显示了 v 的结果？',
    choices: ['输入框没有发出 vue 请求', '较早发出的请求最后更新了列表', '服务端给 vue 请求返回了 v 的内容'],
    feedback: [
      '先在请求记录里找 vue。如果它已经发出，就继续跟踪它的响应。',
      'vue 的结果先显示，随后 v 的响应也写入了列表，覆盖了新结果。',
      '分别对照请求词和响应内容，再看看哪个响应最后一次改动了列表。'
    ],
    fixes: [
      { label: '只接收最新请求的结果', reason: '发起搜索时递增序号。响应到达后，只有序号仍是最新的请求才能更新列表。' },
      { label: '缩短请求超时时间', reason: '超时前仍可能发生乱序，还可能把正常的慢请求误判为失败。' },
      { label: '只给输入框加防抖', reason: '防抖能减少请求数。两次输入间隔超过防抖时间时，在途请求仍可能重叠。' }
    ],
    before: `async function search(keyword) {
  const rows = await api.search(keyword)
  results.value = rows
}`,
    after: `let latest = 0
async function search(keyword) {
  const id = ++latest
  const rows = await api.search(keyword)
  if (id === latest) results.value = rows
}`,
    insight: '并发搜索时，用输入顺序决定谁能更新页面。',
    tradeoff: '序号检查不会取消已发出的请求。清空输入时也要使旧序号失效，错误提示和加载状态同样要核对序号。'
  },
  java: {
    goal: '接口变慢，获取数据库连接的请求开始排队。找出连接被占用在哪一步。',
    hint: '对齐查询结束、远程调用结束和连接归还的时间，看看哪个阶段占得最久。',
    question: '查询很快就结束了，连接池为什么还会耗尽？',
    choices: ['慢查询长期占用连接', '每次请求都忘了归还连接', '等待远程响应时仍占着连接'],
    feedback: [
      '检查 SQL 的执行耗时。它只能解释连接占用的一部分，留意查询结束之后的时间。',
      '跟踪一次完整请求。如果结束时有归还记录，就要继续检查连接何时才被释放。',
      '远程调用在连接的使用范围内。下游响应越慢，已完成查询的请求就越久无法归还连接。'
    ],
    fixes: [
      {
        label: '查询结束即归还连接',
        reason: '在连接范围内完整读取数据并关闭连接，随后再调用远程服务，让其他请求可以继续查询。'
      },
      { label: '只增加连接池容量', reason: '扩容能暂时减少排队，但每个请求仍在空占连接，还会增加数据库的并发压力。' },
      { label: '延长获取连接的超时', reason: '请求能等得更久，但连接归还速度没有提高，等待中的请求可能继续积压。' }
    ],
    before: `try (Connection db = pool.getConnection()) {
    Item item = loadItem(db, id);
    return remote.enrich(item);
}`,
    after: `Item item;
try (Connection db = pool.getConnection()) {
    item = loadItem(db, id);
}
return remote.enrich(item);`,
    insight: '排查连接池耗尽，既要看查询花了多久，也要看连接何时归还。',
    tradeoff: '这里是独立只读查询，数据已完整取出。若外层事务仍绑定连接，需先检查事务边界和一致性要求。'
  },
  redis: {
    goal: '热门商品缓存失效后，数据库查询突然增多。找出这些查询为什么集中出现。',
    hint: '按商品键分组查看未命中记录，数一数首次写回缓存前发起了多少次查询。',
    question: '缓存失效的短时间内，是什么让数据库压力陡增？',
    choices: ['同一个热键未命中，多次并发查库', '大批不同的商品键同时过期', '反复查询数据库中不存在的商品'],
    feedback: [
      '热门商品的缓存过期后，首个查询还没写回结果，后续请求就各自查了一次数据库。',
      '大批不同键集中失效会造成缓存雪崩。先检查本次请求涉及多少个不同的键。',
      '查不到商品时要考虑缓存穿透。这里可以查到商品，重点观察缓存写回之前的请求。'
    ],
    fixes: [
      { label: '按商品键合并回源', reason: '同一键只让一个请求查库并写回缓存，其他并发请求等待它完成，共用这次结果。' },
      { label: '只延长缓存有效期', reason: '延长有效期会推迟下一次过期。热键一旦失效，多个请求仍会同时回源。' },
      { label: '为各商品随机设置过期时间', reason: '错开不同键的过期时间可以分散压力，却无法合并同一热键的并发查询。' }
    ],
    before: `value = cache.get(key)
if value is not None:
    return value
value = db.read(key)
cache.set(key, value, ttl)
return value`,
    after: `def refresh():
    value = cache.get(key)
    if value is None:
        value = db.read(key)
        cache.set(key, value, ttl)
    return value

v = cache.get(key)
return v if v is not None else merge(key, refresh)`,
    insight: '热键失效时，让并发请求共享一次查询，避免反复读取同一份数据。',
    tradeoff: '进程内合并只覆盖单个实例。多实例需要评估跨实例协调，并为等待者设置超时和失败处理。'
  }
}
