<script setup>
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import PingIcon from './PingIcon.vue'
import { local, canSend } from './localConnection.js'

const SiteBinding = import.meta.env.DEV && local ? defineAsyncComponent(() => import('./SiteBinding.vue')) : null
const binding = ref(false)

const props = defineProps({
  source: { type: Object, required: true },
  list: { type: Array, required: true },
  active: Number, hover: Number, editing: Boolean, canUndo: Boolean, warning: String, previewing: Boolean
})
const emit = defineEmits([
  'choose', 'edit', 'hover', 'note', 'scope', 'finish', 'cancel', 'remove', 'undo',
  'preview', 'copy', 'send', 'direct', 'project'
])
const scopes = ['仅电脑端', '仅手机端', '全部设备']
const icons = ['pc', 'phone', 'devices']
const examples = {
  'add-to-trip': '把「加入行程」改成「加入我的行程」，按钮圆角调到 12px，保留原来的颜色和点击逻辑。',
  'order-coffee': '把「加入购物袋」改成「加入购物车」，按钮圆角改成 16px。',
  'hero-title': '把「雨崩 · 冰湖徒步线」改成「雨崩冰湖一日徒步」。',
  scenery: '封面图圆角调到 18px。',
  'product-shot': '商品主图圆角调到 24px。',
  price: '价格的字号调到 28px，金额不变。',
  favorite: '收藏图标向左移动 8px。',
  'mobile-open': '把菜单图标向左移动 6px。'
}
const manual = computed(() => props.source.shot && !props.source.example)
const direct = computed(() => canSend(props.source))
const note = computed({
  get: () => props.list[props.active]?.note ?? '',
  set: value => emit('note', value)
})
const inspector = ref(null)
const project = ref(null)
const more = ref(null)
const actions = ref(null)
const menuOpen = ref(false)

function fillExample(item) {
  note.value = item.box
    ? '调整框选区域内元素的间距，避免文字与按钮挤在一起。'
    : examples[item.id] || '将「' + item.title + '」向右移动 6px，保持其他元素不动。'
  focusNote()
}

async function focusNote() {
  await nextTick()
  const input = inspector.value?.querySelector('#sp-note')
  if (!input || !props.editing) return
  input.focus({ preventScroll: true })
  // 窄屏时清单位于画布下方，定位到整条标注，让编辑框和完成按钮同时可见。
  const stacked = inspector.value.closest('#sp-workbench').clientWidth <= 690
  input.closest('.thread').scrollIntoView({ block: stacked ? 'center' : 'nearest' })
}

async function focusProject() {
  await nextTick()
  project.value?.focus()
}
defineExpose({ focusNote, focusProject })

function select(index) {
  const item = props.list[index]
  if (!item) return
  emit(item.note.trim() ? 'choose' : 'edit', index)
}

function cycle(step) {
  const size = props.list.length
  if (size > 1) select((props.active + step + size) % size)
}

async function endEdit(action) {
  emit(action)
  await nextTick()
  if (props.editing) return
  const selector = action === 'remove' ? '#sp-undo' : '.thread.active .row-main'
  inspector.value?.querySelector(selector)?.focus({ preventScroll: true })
}

function keyboard(event) {
  if (event.isComposing) return
  if (event.key === 'Escape') {
    if (menuOpen.value) {
      menuOpen.value = false
      more.value.focus()
    } else if (props.editing) endEdit('cancel')
    else return
    event.stopPropagation()
  } else if (event.target.id === 'sp-note' && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    endEdit('finish')
  }
}

function closeOutside(event) {
  if (!more.value?.contains(event.target) && !actions.value?.contains(event.target)) menuOpen.value = false
}

watch(menuOpen, (open, _, onCleanup) => {
  if (!open) return
  actions.value.querySelector('button').focus({ preventScroll: true })
  document.addEventListener('click', closeOutside)
  document.addEventListener('focusin', closeOutside)
  onCleanup(() => {
    document.removeEventListener('click', closeOutside)
    document.removeEventListener('focusin', closeOutside)
  })
}, { flush: 'post' })

function quickAction(analyze) {
  menuOpen.value = false
  more.value.focus({ preventScroll: true })
  if (analyze) emit('send', true)
  else emit('copy')
}
</script>

<template>
  <aside id="sp-inspector" ref="inspector" class="editor" :aria-label="$t('标注清单')" @keydown="keyboard">
    <div class="flex inspector-head">
      <h3 class="section-title">{{ $t('标注') }}</h3>
      <span id="sp-total" class="amount" aria-live="polite" aria-atomic="true"
        :aria-label="list.length + $t(' 条标注', list.length === 1 ? ' annotation' : ' annotations')">{{ list.length }}</span>
      <span class="grow"></span>
      <button id="sp-undo" class="quiet" :hidden="!canUndo" :aria-label="$t('撤销删除')" :title="$t('撤销删除')" @click="endEdit('undo')">
        <PingIcon name="undo" />{{ $t('撤销', 'Undo') }}
      </button>
      <div id="sp-navmarks" class="flex" :hidden="list.length < 2">
        <button id="sp-prev" class="quiet" :aria-label="$t('上一条标注')" :title="$t('上一条')" @click="cycle(-1)"><PingIcon name="up" /></button>
        <button id="sp-next" class="quiet" :aria-label="$t('下一条标注')" :title="$t('下一条')" @click="cycle(1)"><PingIcon name="down" /></button>
      </div>
    </div>
    <div id="sp-items" class="items" :hidden="!list.length">
      <TransitionGroup name="sp-list">
        <div v-for="(item, i) in list" :key="item.uid" class="thread"
          :class="{ active: i === active, writing: editing && i === active, peek: hover === i }"
          @pointerenter="emit('hover', i)" @pointerleave="emit('hover', -1)">
          <button class="row-main" :aria-pressed="active === i"
            :aria-label="$t(`标注 ${i + 1}，${item.title}，${scopes[item.scope]}。`, `Annotation ${i + 1}, ${$t(item.title)}, ${$t(scopes[item.scope])}. `) + (item.note.trim() || $t('待填写'))"
            @click="i === active && !editing ? emit('edit', i) : select(i)">
            <span class="bubble">{{ i + 1 }}</span>
            <span class="row-body">
              <strong>{{ $t(item.title) }}</strong>
              <span class="row-note">{{ item.note.trim() || $t('待填写修改要求') }}</span>
              <span class="row-meta"><PingIcon :name="icons[item.scope]" />{{ $t(scopes[item.scope]) }}</span>
            </span>
          </button>
          <button class="row-pencil" :hidden="editing && active === i" :title="$t('编辑标注')"
            :aria-label="$t(`编辑第 ${i + 1} 条标注`, `Edit annotation ${i + 1}`)" @click="emit('edit', i)"><PingIcon name="pencil" /></button>
          <div v-if="i === active && editing" id="sp-composer">
            <div class="coords"><PingIcon name="code" /><span id="sp-location" class="mono">{{ item.locate }}</span></div>
            <div class="note-wrap">
              <textarea id="sp-note" v-model="note" data-lenis-prevent maxlength="400" rows="3" :placeholder="$t('希望这里怎么改？')"
                :aria-label="$t('修改要求')" aria-describedby="sp-len"></textarea>
              <div class="text-tools">
                <button id="sp-example" class="quiet" :hidden="!!note.trim()" @click="fillExample(item)">{{ $t('填入示例要求') }}</button>
                <span class="grow"></span><span id="sp-len" class="muted">{{ note.length }} / 400</span>
              </div>
            </div>
            <div class="range" role="group" :aria-label="$t('修改范围')" :style="{ '--shift': item.scope * 100 + '%' }">
              <button v-for="(scope, index) in scopes" :key="scope" :data-scope="index"
                :aria-pressed="item.scope === index" @click="emit('scope', index)">{{ $t(scope) }}</button>
            </div>
            <div class="flex edit-end">
              <button id="sp-delete" class="quiet remove" :aria-label="$t('删除标注 ') + (i + 1)"
                :title="$t('删除标注')" @click="endEdit('remove')"><PingIcon name="bin" /></button>
              <span class="grow"></span>
              <button id="sp-finish" class="primary" @click="endEdit('finish')">{{ $t('完成') }}</button>
            </div>
          </div>
        </div>
      </TransitionGroup>
    </div>
    <div id="sp-none" class="empty" :hidden="!!list.length">
      <PingIcon name="box" /><b>{{ $t('添加第一条标注') }}</b>
      <span id="sp-emptyhint">{{ source.shot ? $t('在截图上框选一个区域。') : $t('点选网页元素，或框选需要调整的区域。') }}</span>
    </div>
    <div class="bottom">
      <div class="project-row">
        <PingIcon name="folder" class="repo" /><b id="sp-project">{{ direct ? $t('本机项目') : $t(source.project) || $t('目标项目') }}</b>
        <span id="sp-match" hidden>{{ manual ? (source.project ? $t('手动选择') : $t('未匹配')) : $t('自动匹配') }}</span>
        <span class="grow"></span>
        <button id="sp-create" class="quiet" :disabled="!list.length || binding" @click="emit('preview')">{{ $t('任务预览') }}<PingIcon name="out" /></button>
      </div>
      <SiteBinding v-if="direct && SiteBinding" :url="source.url" :disabled="previewing" @busy="binding=$event" />
      <div v-else id="sp-manual" class="field project-select" :hidden="!manual">
        <select id="sp-projects" ref="project" :aria-label="$t('手动选择模拟项目')" aria-describedby="sp-prj-help"
          :value="source.project || ''" @change="emit('project', $event.target.value)">
          <option value="">{{ $t('请选择目标项目') }}</option>
          <option>TrailWeb</option><option>ShopWeb</option><option>AyeezBlog</option><option value="其他项目">{{ $t('其他项目') }}</option>
        </select>
        <span id="sp-prj-help" class="muted">{{ $t('为这张截图选择模拟项目。') }}</span>
      </div>
      <div id="sp-warn" class="warning" :hidden="!warning" role="alert">{{ warning }}</div>
      <div class="delivery">
        <button id="sp-send" class="primary" :disabled="!list.length || binding" @click="direct ? emit('direct') : emit('send', false)">
          <PingIcon name="terminal" />{{ $t('发送给 Codex') }}
        </button>
        <button id="sp-more" ref="more" class="primary" aria-controls="sp-actions" :aria-expanded="menuOpen"
          :aria-label="$t('更多任务操作')" :title="$t('更多操作')" :disabled="!list.length || binding" @click="menuOpen = !menuOpen">
          <PingIcon name="down" />
        </button>
        <div id="sp-actions" ref="actions" :hidden="!menuOpen">
          <button id="sp-analyze" class="quiet" :disabled="!list.length" @click="quickAction(true)"><PingIcon name="scan" />{{ $t('只分析') }}</button>
          <button id="sp-quickcopy" class="quiet" :disabled="!list.length" @click="quickAction(false)"><PingIcon name="copy" />{{ $t('复制任务') }}</button>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"],[data-motion="reduced"]) #sp-items .sp-list-move {
    transition:transform .185s ease-out, background .16s;
  }
  html:not([data-motion="off"],[data-motion="reduced"]) #sp-inspector :is(#sp-composer, #sp-actions:not([hidden])) {
    animation:sp-reveal .17s ease-out;
  }
}
@keyframes sp-reveal { from { opacity:.3; transform:translateY(5px); } }
</style>
