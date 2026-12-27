import test from 'node:test'
import assert from 'node:assert/strict'
import { labs, newRun, simulate, traceAt } from '../src/tools/lab/engine.js'
import { restoreProgress } from '../src/tools/lab/progress.js'

const phases = ['base', 'fault', 'fixed']

test('实验顺序、默认参数和三个阶段的最终指标保持一致', () => {
  const expected = [
    ['vue', 'JavaScript', 600, 1, [['vue', 'vue', 2, 0], ['vue', 'v', 2, 1], ['vue', 'vue', 2, 0]]],
    ['java', 'Java', 500, 2, [[3, 0, 0, 60], [8, 9, 36, 520], [1, 0, 0, 20]]],
    ['redis', '伪代码', 1000, 0, [[0, 0, 0, 2], [100, 100, 50, 150], [100, 1, 0, 100]]]
  ]
  const actual = labs.map((lab) => {
    const { value } = newRun(lab)
    const results = phases.map((phase) => simulate(lab.id, value, phase).result.map((metric) => metric.value))
    return [lab.id, lab.language, value, lab.culprit, results]
  })
  assert.deepEqual(actual, expected)
})

test('每档参数共用同一回放终点，历史记录可恢复，越界进度被忽略', () => {
  const durations = {
    vue: (value) => value + 60,
    java: (value) => value + 1420,
    redis: (value) => Math.ceil(value / 500) * 100 + 100
  }
  for (const { id, range } of labs) {
    const [min, max, step] = range
    for (let value = min; value <= max; value += step) {
      const time = durations[id](value)
      for (const phase of phases) {
        const run = simulate(id, value, phase)
        assert.equal(run.total, time)
        assert.deepEqual(traceAt(run, time), run.trace)
        const saved = { value, phase, time, watched: phase !== 'base', diagnosed: phase === 'fixed', completed: phase === 'fixed' }
        const restore = (record) => restoreProgress({ records: { [id]: record } }).records[id]
        assert.equal(restore(saved).time, time)
        assert.equal(restore({ ...saved, time: time + 1 }), undefined)
      }
    }
  }
})

test('回放途中不会提前展示尚未到达的请求或尚未发生的结果', () => {
  const search = simulate('vue', 600, 'fault')
  assert.deepEqual(traceAt(search, 79), [['#1 · v', '0 ms', '—', '在途']])
  assert.equal(traceAt(search, 200)[1][3], '写入 vue')
  assert.equal(traceAt(search, 599)[0][3], '在途')
  assert.equal(traceAt(search, 600)[0][3], '写入 v')

  const pool = simulate('java', 500, 'fault')
  assert.deepEqual(traceAt(pool, 160)[8], ['#9', '160 ms', '排队中', '—', '处理中'])
  assert.equal(traceAt(pool, 340)[8][2], '超时')
  const cache = simulate('redis', 1000, 'fixed')
  assert.equal(traceAt(cache, 99)[1][3], '等待中')
  assert.equal(traceAt(cache, 100)[1][3], '99 ms')
})
