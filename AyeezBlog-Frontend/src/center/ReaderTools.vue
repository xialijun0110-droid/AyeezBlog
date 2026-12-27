<script setup>
import { t } from '../i18n/index.js'
import { nextTick, onMounted, onBeforeUnmount, ref, computed } from 'vue'
import { center, stamp, member, useAction } from './member'
import { home, isPublicId, commentAuthor } from './publicMember'
import Avatar from './Avatar.vue'
import Icon from '@/components/ReadingIcon.vue'
import { getLenis } from '@/plugins/smoothScroll'
const props = defineProps({ id: String, fromColumn: Boolean })
const actions = computed(() => [
  ['liked', 'heart', t('点赞', 'Like'), t('已赞')],
  ['later', 'clock', t('稍后读'), t('已加入稍后读')],
  ['saved', 'bookmark', t('收藏', 'Bookmark'), t('已收藏', 'Bookmarked')],
])
const { busy, error, run } = useAction()
const progressError = '阅读进度未同步 · '
const displayError = computed(() => error.value?.startsWith(progressError)
  ? t('阅读进度未同步') + ' · ' + t(error.value.slice(progressError.length))
  : t(error.value))
const data = ref(),
  folder = ref(''),
  editing = ref(),
  note = ref(''),
  excerpt = ref(''),
  draft = ref(''),
  parent = ref(),
  open = ref(false)
const available = (key) => data.value?.features[key] !== '0'
const resumeAt = ref(0)
let timer,
  started = false,
  live = true,
  last = 0,
  seconds = 0,
  progress = 0
const body = () => document.querySelector('.post-content')
const discussion = ref(false)
async function load() {
  const result = await center('post?id=' + encodeURIComponent(props.id))
  if (!live) return
  data.value = result
  folder.value = result.item.folder || ''
  if (!started) {
    started = true
    resumeAt.value = result.item.progress || 0
    if (result.history) {
      if (props.fromColumn && resumeAt.value > 0 && resumeAt.value < 100) {
        await nextTick()
        if (!live) return
        resume()
      }
      last = Date.now()
      timer = setInterval(tick, 1000)
      document.addEventListener('visibilitychange', visibility)
    }
    if (result.signedIn && available('notes')) document.addEventListener('selectionchange', select)
  }
  await nextTick()
  if (live) highlight()
}
onMounted(async () => {
  discussion.value = !!document.getElementById('member-discussion')
  try {
    const res = await fetch('/api/auth/options')
    if (res.ok && (await res.json()).issuer && live) await run(load)
  } catch (e) {
    error.value = e.message
  }
})
function commit() {
  if (!seconds || !data.value?.history) return
  const count = Math.min(seconds, 60)
  seconds = 0
  center('item', { post: props.id, action: 'progress', progress: String(progress), seconds: String(count) })
    .then((r) => {
      if (r.stored === false) clearInterval(timer)
    })
    .catch((e) => {
      if (live) error.value = progressError + e.message
    })
}
function visibility() {
  last = Date.now()
  if (document.hidden) commit()
}
function tick() {
  const now = Date.now(),
    elapsed = Math.min(2, Math.round((now - last) / 1000))
  last = now
  if (document.hidden) return
  const reader = document.querySelector('.reader-content-scroller')
  const box = (reader?.querySelector('.reader-post-content') || body())?.getBoundingClientRect()
  const viewport = reader?.getBoundingClientRect() || { top: 0, bottom: innerHeight }
  if (!box || box.height < 1 || box.bottom <= viewport.top || box.top >= viewport.bottom) return
  seconds += elapsed
  progress = Math.max(
    resumeAt.value,
    Math.min(100, Math.round((100 * (viewport.bottom - box.top)) / box.height)),
  )
  if (seconds >= 15) commit()
}
function resume() {
  const box = body().getBoundingClientRect()
  const target = scrollY + box.top + (box.height * resumeAt.value) / 100 - innerHeight + 64
  if (getLenis()) getLenis().scrollTo(Math.max(0, target))
  else window.scrollTo(0, Math.max(0, target))
  resumeAt.value = 0
}
onBeforeUnmount(() => {
  live = false
  clearInterval(timer)
  commit()
  document.removeEventListener('selectionchange', select)
  document.removeEventListener('visibilitychange', visibility)
  window.CSS?.highlights?.delete('member-quote')
})
function select() {
  const s = window.getSelection()
  if (
    !s?.rangeCount ||
    s.isCollapsed ||
    !body()?.contains(s.getRangeAt(0).commonAncestorContainer) ||
    editing.value
  )
    return
  excerpt.value = s.toString().trim().slice(0, 1000)
}
// 原文由 Markdown 渲染，使用 Range 保持 DOM 和复制代码等既有事件不变。
function highlight() {
  if (!window.CSS?.highlights || !window.Highlight) return
  // 访客、纯文字笔记或删除最后一段摘录时，无需遍历整篇文章。
  if (!data.value.notes.some(item => item.excerpt)) {
    CSS.highlights.delete('member-quote')
    return
  }
  const root = body()
  if (!root) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  let all = '',
    node
  while ((node = walker.nextNode())) {
    nodes.push([node, all.length])
    all += node.data
  }
  const ranges = []
  for (const item of data.value.notes) {
    if (!item.excerpt) continue
    const start = all.indexOf(item.excerpt)
    if (start < 0) continue
    const end = start + item.excerpt.length
    const a = nodes.find(([n, i]) => i + n.length > start),
      b = nodes.find(([n, i]) => i + n.length >= end)
    if (!a || !b) continue
    const range = new Range()
    range.setStart(a[0], start - a[1])
    range.setEnd(b[0], end - b[1])
    ranges.push(range)
  }
  CSS.highlights.set('member-quote', new Highlight(...ranges))
}
function edit(item) {
  editing.value = item
  note.value = item?.body || ''
  excerpt.value = item?.excerpt || ''
}
function change(path, values, after) {
  run(async () => {
    await center(path, { post: props.id, ...values })
    if (!live) return
    after?.()
    await load()
  })
}
function toggle(action) {
  change('item', { action, on: data.value.item[action] ? '0' : '1', folder: folder.value.trim() })
}
function remove(type, id) {
  if (confirm(t('确认删除这条内容？')))
    change(type, { action: 'delete', id: String(id) }, () => {
      if (type === 'note') edit()
    })
}
const noteInput = ref(null)
async function capture() {
  open.value = true
  await nextTick()
  noteInput.value?.focus()
}
defineExpose({ reloadNotes: () => run(load) })
const reply = computed(() => (parent.value ? t('回复 ') + commentAuthor(parent.value, member.value).displayName : t('发表站内评论')))
</script>
<template>
  <div class="mc">
    <p v-if="error" role="alert">{{ displayError }} <button @click="run(load)">{{ $t('重试') }}</button></p>
    <fieldset v-if="data?.signedIn" :disabled="busy">
      <div class="actions">
        <template v-if="available('library')">
          <button v-for="[action, icon, label, selected] in actions" :key="action" class="reader-action"
            :aria-pressed="!!data.item[action]" @click="toggle(action)">
            <Transition name="reader-mark">
              <Icon :key="data.item[action] ? 'on' : 'off'" :class="action"
                :name="action === 'later' && data.item.later ? 'check' : icon" />
            </Transition>
            <span>{{ data.item[action] ? selected : label }}<template v-if="action === 'liked'"> · {{ data.likes }}</template></span>
          </button>
          <label v-if="!data.item.saved" class="folder-field">
            <input v-model="folder" maxlength="40" :aria-label="$t('收藏夹名称')" :placeholder="$t('默认收藏')" />
            <span class="input-count">{{ folder.length }} / 40</span>
          </label>
        </template>
        <button v-if="available('notes')" :aria-expanded="open" @click="open = !open">
          {{ $t('私人笔记 ·') }} {{ data.notes.length }}
        </button>
        <button v-if="data.history && resumeAt > 0 && resumeAt < 100" class="primary" @click="resume">
          {{ $t('继续阅读') }} {{ resumeAt }}%
        </button>
      </div>
      <button class="capture" v-if="excerpt && !open" @click="capture">{{ $t('保存划线到笔记') }}</button>
      <section ref="editor" v-show="open" class="panel reader-notes">
        <small>{{ $t('选中正文即可摘录，最多 1000 字，仅自己可见。') }}</small>
        <blockquote v-if="excerpt">{{ excerpt }}</blockquote>
        <div class="reader-count">{{ $t('笔记') }}<span class="input-count">{{ note.length }} / 4000</span></div>
        <textarea
          ref="noteInput" :aria-label="$t('笔记')"
          v-model="note"
          maxlength="4000"
          rows="3"
          :placeholder="$t('记下想法…')"
        ></textarea>
        <div class="actions">
          <button
            class="primary"
            :disabled="!note.trim() && !excerpt"
            @click="
              change('note', { id: editing ? String(editing.id) : '', body: note.trim(), excerpt }, () => edit())
            "
          >
            {{ editing ? $t('更新笔记') : $t('保存笔记') }}
          </button>
          <button @click="edit()">{{ $t('清空') }}</button>
        </div>
        <div class="line" v-for="n in data.notes" :key="n.id">
          <div>
            <blockquote v-if="n.excerpt">{{ n.excerpt }}</blockquote>
            {{ n.body }}
          </div>
          <div class="actions">
            <button @click="edit(n)">{{ $t('编辑') }}</button><button @click="remove('note', n.id)">{{ $t('删除') }}</button>
          </div>
        </div>
      </section>
    </fieldset>
    <p v-else-if="data && available('library')">
      <router-link to="/account">{{ $t('登录后收藏、点赞或稍后阅读 ↗') }}</router-link>
    </p>
    <Teleport v-if="discussion && data && available('comments')" to="#member-discussion">
      <section class="mc">
        <fieldset class="panel" :disabled="busy">
          <h2>{{ $t('站内讨论') }}</h2>
          <form
            v-if="data.signedIn"
            @submit.prevent="
              change('comment', { body: draft.trim(), parent: parent ? String(parent.id) : '' }, () => {
                draft = ''
                parent = null
              })
            "
          >
            <label>
              <span class="reader-count">{{ reply }}<span class="input-count">{{ draft.length }} / 1000</span></span>
              <textarea
                ref="input"
                v-model="draft"
                maxlength="1000"
                required
                rows="3"
                :placeholder="$t('分享你的观点，评论将公开展示')"
              ></textarea>
            </label>
            <div class="actions">
              <button class="primary" :disabled="!draft.trim()">{{ $t('发送') }}</button
              ><button v-if="parent" type="button" @click="parent = null">{{ $t('取消回复') }}</button>
            </div>
          </form>
          <router-link v-else to="/account">{{ $t('登录后参与讨论 ↗') }}</router-link>
          <p v-if="error" role="alert">{{ displayError }}</p>
          <p v-if="!data.comments.length">{{ $t('还没有站内评论。') }}</p>
          <div class="line" v-for="c in data.comments" :key="c.id">
            <div>
              <router-link v-if="Number(c.publicPage) && isPublicId(c.publicId)" :to="home(c.publicId)"
                ><Avatar :user="commentAuthor(c, member)" :size="26" /> {{ commentAuthor(c, member).displayName }}</router-link
              >
              <strong v-else><Avatar :user="commentAuthor(c, member)" :size="26" /> {{ commentAuthor(c, member).displayName }}</strong>
              <small>{{ stamp(c.created) }} {{ c.replyTo ? $t(' · 回复 ') + c.replyTo : '' }}</small>
              <p>{{ c.body }}</p>
            </div>
            <div v-if="data.signedIn" class="actions">
              <button
                @click="
                  parent = c;
                  $refs.input.focus()
                "
              >
                {{ $t('回复') }}
              </button>
              <button v-if="Number(c.mine)" @click="remove('comment', c.id)">{{ $t('删除') }}</button>
            </div>
          </div>
        </fieldset>
      </section>
    </Teleport>
  </div>
</template>
<style scoped>
.mc .reader-action {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding-inline: 10px;
  font-variant-numeric: tabular-nums;
}
.reader-action[aria-pressed="true"] :is(.liked, .saved) { fill: currentColor; }
.reader-mark-leave-active { display: none; }
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .reader-action {
    transition: color .14s, border-color .14s, background-color .14s;
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .reader-action[aria-pressed="true"] .reader-mark-enter-active {
    animation: reader-mark .32s var(--motion-out, ease-out);
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .mc :is(.reader-notes, .capture) {
    animation: reader-reveal .18s var(--motion-out, ease-out);
  }
}
@keyframes reader-mark {
  from { transform: scale(.8); }
  42% { transform: scale(1.24) rotate(-8deg); }
  72% { transform: scale(.96); }
}
@keyframes reader-reveal {
  from { opacity: 0; translate: 0 5px; }
}
.reader-count, .mc .actions .folder-field {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.reader-count { margin-top: 10px; }
.mc .actions .folder-field { min-width: 0; margin: 0; }
.mc .actions .folder-field input:not([hidden]):not([type=checkbox]):not([type=range]) {
  min-width: 0;
  max-width: 140px;
  margin: 0;
}

.mc .capture {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--ink);
  color: var(--paper);
  z-index: 48;
}
</style>
