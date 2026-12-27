import test from 'node:test'
import assert from 'node:assert/strict'
import { AnalysisError, ReviewSession } from '../scripts/siteping-session.mjs'

const project = { root: '/demo' }
const originals = [{ path: 'demo.js', text: 'export const count = 1\n' }]
const edit = { path: 'demo.js', before: 'count = 1', after: 'count = 2' }
const plan = { summary: '更新计数', checks: ['检查显示'], edits: [edit] }
const tenMinutes = 600_000

function createSession(t) {
  const close = t.mock.fn()
  const session = new ReviewSession(() => session.close(), close)
  t.after(() => session.close())
  session.start()
  return { session, close }
}

test('确认仅允许提交一次编号，待写入内容与预览设置来自本机快照', t => {
  const { session, close } = createSession(t)
  const preview = { url: 'http://localhost:5173' }
  session.beginPlan()
  const { approval, files } = session.review(JSON.stringify(plan), project, originals, preview)
  assert.deepEqual(files, [{ path: 'demo.js', edits: [{ before: edit.before, after: edit.after, line: 1 }] }])
  assert.equal(session.consume({ approval: 'wrong' }), null)
  assert.equal(session.consume({ approval, project: 'other' }), null)
  assert.equal(session.state, 'review')
  const accepted = session.consume({ approval })
  assert.equal(accepted.project, project)
  assert.equal(accepted.preview, preview)
  assert.equal(accepted.originals[0].text, 'export const count = 1\n')
  assert.equal(accepted.changes[0].text, 'export const count = 2\n')
  assert.equal(session.state, 'closed')
  assert.equal(close.mock.callCount(), 1)
  assert.equal(session.consume({ approval }), null)
})

test('生成期间暂停配对计时，方案生成后重新计算十分钟，截止时刻禁止确认', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { session, close } = createSession(t)
  t.mock.timers.tick(tenMinutes - 1)
  session.beginPlan()
  t.mock.timers.tick(5000)
  assert.equal(session.state, 'planning')
  const { approval, expiresAt } = session.review(JSON.stringify(plan), project, originals)
  assert.equal(expiresAt, Date.now() + tenMinutes)
  t.mock.timers.tick(tenMinutes - 1)
  assert.equal(session.state, 'review')
  t.mock.timers.setTime(expiresAt)
  assert.equal(session.consume({ approval }), null)
  t.mock.timers.tick(0)
  assert.equal(close.mock.callCount(), 1)
})

test('无修改方案直接结束，断开连接后迟到的结果不能重开会话', t => {
  const { session, close } = createSession(t)
  session.beginPlan()
  const empty = session.review(JSON.stringify({ ...plan, edits: [] }), project, originals)
  assert.deepEqual(empty, { summary: plan.summary, checks: plan.checks, files: [] })
  assert.equal(session.state, 'closed')
  session.close()
  assert.equal(close.mock.callCount(), 1)
  assert.throws(() => session.beginPlan(), AnalysisError)
  assert.throws(() => session.review(JSON.stringify(plan), project, originals), AnalysisError)
})

test('拒绝格式错误的方案和未选择文件，均不产生待确认内容', t => {
  const { session } = createSession(t)
  session.beginPlan()
  assert.throws(() => session.review('invalid', project, originals), AnalysisError)
  assert.throws(() => session.review(JSON.stringify(plan), project, []), /未选择的文件/)
  assert.equal(session.consume({}), null)
})
