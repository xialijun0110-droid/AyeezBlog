<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'
import { site, studio } from '@/studio'
import { member, center, allowed } from '@/center/member'
import { getLenis } from '@/plugins/smoothScroll'
import Icon from './ReadingIcon.vue'

const props = defineProps({ id:String, open:Boolean })
const emit = defineEmits(['close','noted'])
const dialog = ref(null)
const input = ref(null)
const history = ref(null)
const question = ref('')
const selected = shallowRef(null)
const turns = ref([])
const busy = ref(false)
const issue = ref('')
const narrow = matchMedia('(max-width: 900px)')
const article = () => document.querySelector('.post-main .post-content')
const hasCode = ref(false)
const active = computed(() => site.publicAi && !busy.value)
const markdown = new MarkdownIt({ html:false, breaks:true, linkify:false })
const headings = 'h1,h2,h3,h4,h5,h6'
const label = { summary:'总结全文', code:'解释代码', ask:'提问' }
let alive = true
const highlight = range => {
  if (!window.CSS?.highlights || !window.Highlight) return
  if (range) CSS.highlights.set('assistant-selection',new Highlight(range))
  else CSS.highlights.delete('assistant-selection')
}
function selectText() {
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  if (!article()?.contains(range.commonAncestorContainer)) return
  const text = selection.toString().trim()
  if (!text) return
  selected.value = { text:text.slice(0,1000), range:range.cloneRange(), truncated:text.length>1000 }
  if (props.open) highlight(selected.value.range)
}
function clearQuote() {
  selected.value = null
  highlight(null)
}
function pickCode() {
  const blocks = [...article().querySelectorAll('pre code')]
  const block = blocks.find(node => {
    const box = node.getBoundingClientRect()
    return box.top < innerHeight && box.bottom > 70
  }) || blocks[0]
  if (!block) return null
  const range = document.createRange()
  range.selectNodeContents(block)
  const text = block.textContent.trim()
  return { text:text.slice(0,1000), range, truncated:text.length>1000 }
}
function show() {
  if (!props.open) return
  const el = dialog.value
  if (el.open) el.close()
  if (narrow.matches) el.showModal()
  else el.show()
  highlight(selected.value?.range)
  hasCode.value = !!article()?.querySelector('pre code')
}
// 在本轮 DOM 更新后同步开合，确保父组件 nextTick 测量目录时助手已释放占位。
watch(() => props.open, open => {
  if (open) show()
  else {
    dialog.value.close()
    highlight(null)
  }
}, { flush:'post' })
onMounted(() => {
  selectText()
  document.addEventListener('selectionchange', selectText)
  narrow.addEventListener('change', show)
  if (props.open) show()
})
onBeforeUnmount(() => {
  alive = false
  document.removeEventListener('selectionchange',selectText)
  narrow.removeEventListener('change', show)
  highlight(null)
  dialog.value?.close()
})

function reset() {
  if (busy.value) return
  turns.value = []
  question.value = ''
  issue.value = ''
  clearQuote()
  input.value?.focus()
}
function original(quote, heading) {
  const root = article()
  const nodes = [...root.querySelectorAll(headings)]
  const start = quote?.range.startContainer
  const node = start?.nodeType===3 ? start.parentElement : start
  const section = node ? nodes.filter(h => h.contains(node) || (h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)).at(-1)
    : nodes.find(h => h.textContent.trim()===heading)
  return { node:node || section || root, label:section?.textContent, fallback:node?'所选片段':'文章开头' }
}
async function locate(turn) {
  if (narrow.matches) emit('close')
  await nextTick()
  const range = turn.quote?.range
  const node = turn.source.node
  if (!node.isConnected) return
  if (range) highlight(range)
  const offset = range ? Math.min(innerHeight * 0.45, 420) : 100
  const top = scrollY + (range || node).getBoundingClientRect().top - offset
  if (getLenis()) getLenis().scrollTo(Math.max(0,top))
  else window.scrollTo({top:Math.max(0,top),behavior:'auto'})
}
async function bottom() {
  await nextTick()
  if (history.value) history.value.scrollTop = history.value.scrollHeight
}
async function ask(action) {
  if (!active.value) return
  const text = action==='ask' ? question.value.trim() : label[action]
  if (!text) return
  const quote = action==='summary' ? null : selected.value || (action==='code' ? pickCode() : null)
  if (action==='code' && !quote) { issue.value = '请在正文中选中需要解释的代码'; return }
  const last = turns.value.at(-1)
  const previous = action==='ask' && last?.answer ? (last.text+'\n'+last.answer).slice(0,2000) : ''
  busy.value = true
  issue.value = ''
  highlight(quote?.range)
  turns.value.push({ text, quote, action })
  const turn = turns.value.at(-1)
  if (action==='ask') question.value = ''
  selected.value = null
  bottom()
  try {
    const result = await studio('reading-assistant', {
      postId:props.id, action, question:action==='ask'?text:'', excerpt:quote?.text || '', previous
    })
    if (!alive) return
    if (!result?.answer?.trim()) throw new Error('未收到回答，请重试')
    turn.answer = result.answer
    turn.sampled = result.sampled
    turn.source = original(quote,result.heading)
    // 只允许基本排版，禁用模型返回的图片、链接、表单和事件属性。
    turn.html = DOMPurify.sanitize(markdown.render(result.answer), {
      ALLOWED_TAGS:['p','strong','em','ul','ol','li','pre','code','br','blockquote','h2','h3','h4'], ALLOWED_ATTR:[]
    })
  } catch (e) {
    turns.value.pop()
    selected.value = quote
    if (action==='ask') question.value = text
    issue.value = e.message || '暂时无法回答，请重试'
  } finally {
    busy.value = false
    bottom()
  }
}
async function copy(turn) {
  try { await navigator.clipboard.writeText(turn.answer); turn.feedback = '已复制' }
  catch { turn.feedback = '请选中回答后手动复制' }
}
async function note(turn) {
  if (turn.saving || turn.saved) return
  turn.saving = true
  turn.feedback = ''
  try {
    const body = turn.text + '\n\n' + turn.answer
    if (body.length > 4000) throw new Error('回答超过笔记长度限制，请复制后分段保存')
    await center('note',{post:props.id, body, excerpt:turn.quote?.text || ''})
    turn.saved = true
    emit('noted')
  } catch (e) { turn.feedback = e.message || '保存失败' }
  finally { turn.saving = false }
}
function sendKey(e) {
  if (e.key==='Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    ask('ask')
  }
}
</script>

<template>
  <dialog ref="dialog" class="assistant" data-lenis-prevent :aria-label="$t('AI 阅读助手')" @cancel.prevent="emit('close')"
    @keydown.esc.prevent="emit('close')">
    <header>
      <strong><i>✦</i> {{ $t('AI 阅读助手') }}</strong>
      <button :aria-label="$t('新对话')" :title="$t('新对话')" :disabled="busy" @click="reset"><Icon name="plus" /></button>
      <button :aria-label="$t('关闭阅读助手')" @click="emit('close')"><Icon name="close" /></button>
    </header>
    <div class="quick">
      <button :disabled="!active" @click="ask('summary')"><Icon name="file" />{{ $t('总结全文') }}</button>
      <button :disabled="!active || (!selected && !hasCode)" @click="ask('code')"><Icon name="code" />{{ $t('解释代码') }}</button>
    </div>
    <div class="history" ref="history" role="log" :aria-label="$t('阅读问答')">
      <div v-if="!turns.length" class="hint">
        <i>✦</i>
        <strong>{{ site.publicAi ? $t('想了解文章的哪一部分？') : $t('站长暂未开放 AI 服务') }}</strong>
        <p v-if="site.publicAi">{{ $t('选中正文或代码提问，也可以直接总结全文。提问时会将文章内容、问题和上轮问答发送给站点配置的模型。') }}</p>
        <p v-else>{{ $t('开启后可总结文章、解释代码或针对原文提问。') }}</p>
      </div>
      <section v-for="(turn,index) in turns" :key="index">
        <div class="question">
          <pre v-if="turn.quote">{{ turn.quote.text }}</pre>
          <small v-if="turn.quote?.truncated">{{ $t('已截取前 1000 字') }}</small>
          {{ turn.action === 'ask' ? turn.text : $t(turn.text) }}
        </div>
        <strong class="by"><i>✦</i> {{ $t('AI 阅读助手') }}</strong>
        <p v-if="!turn.answer" class="waiting" role="status">{{ $t('正在阅读文章…') }}</p>
        <template v-else>
          <div class="answer" v-html="turn.html"></div>
          <small v-if="turn.sampled">{{ $t('长文已节选，回答基于部分原文。') }}</small>
          <button class="source" @click="locate(turn)"><Icon name="book" />{{ $t('原文 ·') }} {{ turn.source.label || $t(turn.source.fallback) }} ↗</button>
          <div class="tools">
            <button :title="$t('复制回答')" :aria-label="$t('复制回答')" @click="copy(turn)"><Icon name="copy" /></button>
            <router-link v-if="!member" to="/account"><Icon name="bookmark" />{{ $t('登录后保存笔记') }}</router-link>
            <button v-else-if="allowed('notes')" :disabled="turn.saving || turn.saved" @click="note(turn)">
              <Icon :name="turn.saved?'check':'bookmark'" />{{ turn.saved?$t('已保存'):turn.saving?$t('保存中…'):$t('保存到笔记') }}
            </button>
            <small role="status"><span v-if="turn.feedback">{{ $t(turn.feedback) }}</span></small>
          </div>
        </template>
      </section>
      <p v-if="issue" role="alert">{{ $t(issue) }}</p>
    </div>
    <form @submit.prevent="ask('ask')">
      <div v-if="selected" class="quote">
        <span>{{ selected.truncated?$t('已截取前 1000 字 · '):'' }}{{ selected.text }}</span>
        <button :aria-label="$t('移除选区')" @click="clearQuote" type="button"><Icon name="close" /></button>
      </div>
      <div class="entry">
        <textarea v-model="question" rows="1" maxlength="500" ref="input" :aria-label="$t('针对本文提问')"
          :placeholder="$t('针对本文提问…')" :disabled="!active" @keydown="sendKey"></textarea>
        <button class="send" :aria-label="$t('发送问题')" :disabled="!active || !question.trim()"><Icon name="send" /></button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.assistant {
  position:sticky; inset:88px auto auto; margin:0; flex:0 0 36.5%; min-width:334px; max-width:480px;
  height:calc(100dvh - 116px); max-height:930px; border:1px solid var(--hair); border-radius:18px;
  background:var(--panel); color:var(--ink); padding:0 20px 18px; font:15px/1.7 -apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;
  overflow:hidden; overflow-wrap:anywhere; overscroll-behavior:contain;
}
.assistant[open] { display:flex; flex-direction:column; }
.assistant::backdrop { background:#0006; }
header,button,.tools,.entry,strong,.quote,.tools a { display:flex; align-items:center; gap:10px; }
header,.quick,form { flex:none; }
header { gap:0; height:64px; border-bottom:1px solid var(--hair); }
header strong { margin-right:auto; font-size:18px; }
i { color:var(--note); font:1.35em/1 system-ui; }
button,.tools a { color:inherit; background:none; padding:0; border:none; justify-content:center; min-width:36px; min-height:38px; border-radius:8px; text-decoration:none; }
button:hover:not(:disabled),.tools a:hover { background:var(--track); }
button svg { flex:none; }
.quick { display:grid; grid-template-columns:1fr 1fr; padding:18px 0; gap:14px; }
.quick button,.source,form { border:1px solid var(--hair); border-radius:9px; }
.quick button { min-height:44px; font-size:14px; }
.history { flex:1; min-height:0; overflow:auto; scrollbar-width:thin; padding:4px 2px 18px; }
.question { margin-left:auto; padding:13px 16px; width:fit-content; max-width:90%; background:var(--track); border-radius:15px 15px 3px 15px; white-space:pre-wrap; }
.question pre,.quote { font:13px/1.55 var(--mono); background:color-mix(in srgb,var(--ink) 6%, transparent); border-radius:7px; margin:0 0 7px; white-space:pre-wrap; overflow-wrap:anywhere; padding:7px 10px; max-height:120px; overflow:auto; }
.by { margin:22px 0 12px; font-size:14px; }
.answer :deep(p),.answer :deep(pre) { margin:8px 0; }
.answer :deep(pre) { padding:12px; background:var(--track); border-radius:8px; overflow:auto; }
.answer :deep(code) { font:13px/1.6 var(--mono); }
.answer :deep(:is(ul,ol)) { padding-left:21px; }
.source { width:100%; font-size:13px; margin-top:18px; text-align:left; justify-content:flex-start; padding:6px 12px; }
.tools { font-size:13px; color:var(--quiet); margin:8px 0 24px; flex-wrap:wrap; }
.hint { text-align:center; margin:clamp(10px,9vh,90px) auto 0; max-width:300px; }
.hint i { font-size:32px; }
.hint strong { justify-content:center; margin-top:10px; font-size:17px; }
.hint p,small { font-size:13px; color:var(--quiet); }
[role=alert] { color:var(--danger); }
form { padding:8px; background:color-mix(in srgb,var(--ink) 2%, transparent); border-radius:14px; }
form:focus-within { border-color:var(--note); }
.quote { justify-content:space-between; padding:0 0 0 9px; }
.quote span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
textarea { background:none; border:none; flex:1; min-width:0; padding:6px; font:inherit; outline:none; field-sizing:content; resize:none; max-height:110px; }
.send { min-width:36px; min-height:36px; border-radius:50%; background:var(--spot); color:var(--spot-ink,#191918); }
.send:hover:not(:disabled) { background:var(--spot); filter:brightness(1.05); }
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .assistant[open] {
    animation: assistant-enter .23s var(--motion-out, ease-out);
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .assistant::backdrop {
    animation: assistant-shade .18s ease-out;
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .by:has(+ .waiting) i {
    animation: assistant-reading 1.2s ease-in-out infinite;
  }
  html:not([data-motion="off"], [data-motion="reduced"]) .tools [role="status"] span {
    display: inline-block;
    animation: assistant-enter .16s var(--motion-out, ease-out);
    --assistant-from: 0 3px;
  }
}
@keyframes assistant-enter { from { opacity:0; translate:var(--assistant-from, 12px 0); } }
@keyframes assistant-shade { from { opacity:0; } }
@keyframes assistant-reading { 50% { opacity:.55; transform:rotate(24deg) scale(.88); } }
@media(max-width:900px) {
  .assistant { --assistant-from:0 18px; }
  .assistant { position:fixed; inset:auto 0 0; margin:0 auto; width:100%; max-width:650px; min-width:0; height:min(85dvh,810px); padding:0 14px calc(12px + env(safe-area-inset-bottom)); border-radius:20px 20px 0 0; }
  header { height:54px; }
  .quick { padding:12px 0; gap:9px; }
  .entry { font-size:16px; }
  :global(html:has(.assistant:modal)) { overflow:hidden; }
}
</style>
