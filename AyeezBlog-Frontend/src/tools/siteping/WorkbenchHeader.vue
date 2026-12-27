<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { websiteAddress } from './task.js'
import PingIcon from './PingIcon.vue'

const props = defineProps({
  sources: Array,
  site: Number,
  tool: String,
  hideMarks: Boolean,
  collapsed: Boolean,
  locked: Boolean,
})
const emit = defineEmits(['site', 'web', 'tool', 'toggle', 'hide', 'import', 'tray'])
const current = computed(() => props.sources[props.site])
const header = ref(null)
const tray = ref('')
const close = ref(null)
const address = ref('')
const invalid = ref(false)
function openWebsite() {
  let url
  try {
    url = websiteAddress(address.value)
    if (url.origin === location.origin && url.pathname.replace(/\/+$/, '') === location.pathname.replace(/\/+$/, '')) throw Error()
  } catch {
    invalid.value = true
    return
  }
  emit('web', url.href)
  open('')
}
const labels = { switch: '切换网站', help: '如何标注其他网站', import: '导入网页截图' }
const eyeLabel = computed(() => (props.hideMarks ? '显示标注' : '隐藏标注'))
const panelLabel = computed(() => (props.collapsed ? '展开标注栏' : '收起标注栏'))
function open(name) {
  if (props.locked) return
  tray.value = name === tray.value ? '' : name
}
watch(tray, async (name, previous) => {
  invalid.value = false
  address.value = ''
  emit('tray', !!name)
  await nextTick()
  if (name) close.value?.focus({ preventScroll: true })
  else header.value?.querySelector('#sp-' + previous)?.focus({ preventScroll: true })
})
function select(i) {
  if (i !== props.site) emit('site', i)
  open('')
}
function fileSelected(event) {
  emit('import', event.target.files[0])
  event.target.value = ''
}
defineExpose({ dismiss: () => open('') })
let observer
onMounted(() => {
  observer = new ResizeObserver(() => {
    const root = header.value?.parentElement
    if (root) root.style.setProperty('--head-height', header.value.offsetHeight + 'px')
  })
  observer.observe(header.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <header ref="header" class="top">
    <div class="crumb">
      <h1 class="word"><svg viewBox="0 0 32 32" width="28" height="28" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M16 1.2a14 14 0 0 0-14 14V30h14a14.4 14.4 0 0 0 0-28.8ZM9.3 16a6.7 6.7 0 1 1 13.4 0 6.7 6.7 0 0 1-13.4 0Z"/><circle cx="16" cy="16" r="3.25"/></svg><span>SitePing</span></h1>
      <span class="division"></span>
      <button class="flats" id="sp-switch" :disabled="locked" :aria-expanded="tray==='switch'" aria-controls="sp-tray" :aria-label="$t('切换网站')" :title="current.name" @click="open('switch')">
        <span class="name">{{ current.name }}</span><PingIcon v-if="!locked" name="down" />
      </button>
    </div>
    <div v-if="!current.live" class="dock edit-only">
      <div class="group" id="sp-tools" role="group" :aria-label="$t('标注工具')" :style="{ '--shift':tool==='pick'?'0%':'100%' }">
        <button id="sp-pick" :hidden="current.shot" :aria-label="$t('点选元素')" :aria-pressed="tool==='pick'" :title="$t('点选元素  V')" aria-keyshortcuts="V" @click="emit('tool','pick')"><PingIcon name="cursor" />{{ $t('点选') }}</button>
        <button id="sp-box" :aria-label="$t('框选区域')" :aria-pressed="tool==='box'" :title="$t('框选区域  R')" aria-keyshortcuts="R" @click="emit('tool','box')"><PingIcon name="box" />{{ $t('框选') }}</button>
      </div>
      <span class="sep"></span>
      <button class="eyes" id="sp-eye" :aria-label="$t(eyeLabel)" :aria-pressed="hideMarks" :title="$t(eyeLabel)+'  H'" aria-keyshortcuts="H" @click="emit('hide')"><PingIcon :name="hideMarks?'eyeoff':'eye'" /></button>
    </div>
    <div class="head-actions">
      <span class="mode-badge">{{ current.live ? $t('网站预览') : current.shot ? $t('截图标注') : $t('演示模式') }}</span>
      <button v-if="!locked" class="plain" id="sp-import" aria-controls="sp-tray" :aria-expanded="tray==='import'" @click="open('import')"><span><PingIcon name="upload" /></span>{{ $t('导入截图') }}</button>
      <button v-if="!locked" class="quiet" id="sp-help" :aria-label="$t('如何标注其他网站')" :title="$t('如何标注其他网站')" aria-controls="sp-tray" :aria-expanded="tray==='help'" @click="open('help')"><PingIcon name="help" /></button>
      <span v-if="!current.live" class="sep edit-only"></span>
      <button v-if="!current.live" class="quiet edit-only" id="sp-toggle-panel" aria-controls="sp-inspector" :aria-label="$t(panelLabel)" :title="$t(panelLabel)" :aria-expanded="!collapsed" @click="emit('toggle')"><PingIcon name="panel" /></button>
    </div>
  </header>
  <Transition name="sp-fade"><div v-if="tray" id="sp-shade" @click="open('')"></div></Transition>
  <Transition name="sp-tray">
    <section v-if="tray" id="sp-tray" class="tray" data-lenis-prevent :data-pane="tray" aria-labelledby="sp-label">
      <div class="flex"><h3 id="sp-label" class="section-title grow">{{ $t(labels[tray]) }}</h3>
        <button ref="close" class="quiet" :aria-label="$t('关闭')" @click="open('')"><PingIcon name="x" /></button>
      </div>
      <form v-if="tray==='switch'" class="site-address" @submit.prevent="openWebsite">
        <div class="flex">
          <input id="sp-address" v-model="address" :aria-label="$t('网站地址')" inputmode="url" :placeholder="$t('网址或 localhost:端口')" maxlength="4096"
            autocomplete="off" autocapitalize="off" spellcheck="false" :aria-invalid="invalid" @input="invalid=false">
          <button id="sp-open-web" class="solid" :disabled="!address.trim()">{{ $t('打开') }}</button>
        </div>
        <p v-if="invalid" class="warning" role="alert">{{ $t('请输入有效的 HTTP 或 HTTPS 网站地址，不含账号密码，并避开工作台自身。') }}</p>
        <p v-else class="muted">{{ $t('打开你的网站，截取页面后即可框选标注。') }}</p>
      </form>
      <div v-if="tray!=='import'" class="choices">
        <button v-for="(item,i) of sources" :key="i" class="plain" :aria-pressed="i===site" @click="select(i)">
          <span class="sitepic" :class="{c:i===1,u:item.shot}"><PingIcon :name="item.logo" /></span>
          <span class="grow"><b>{{ item.name }}</b><small class="muted">{{ item.shot ? $t('本地截图 · ')+item.width+' × '+item.height : item.live ? item.url.split(/[?#]/)[0] : item.url }}</small></span>
          <PingIcon v-if="site===i" name="tick" />
        </button>
      </div>
      <div v-if="tray==='help'" class="smnote"><strong>{{ $t('示例站点') }}</strong>　{{ $t('点选网页元素，或拖动框选一块区域。手机上也可以依次轻点两个对角。') }}</div>
      <template v-if="tray!=='switch'">
        <div class="import-box">
          <PingIcon name="image" />
          <p><b>{{ $t('标注其他网站') }}</b></p>
          <p class="muted">{{ $t('在目标网页截屏，拖到这里或粘贴。导入和标注都在本地完成，请先遮住敏感信息。') }}</p>
          <div class="import-buttons">
            <label class="solid uploader"><PingIcon name="upload" />{{ $t('选择网页截图') }}<input type="file" accept="image/png,image/jpeg,image/webp" id="sp-file" :aria-label="$t('选择网页截图')" @change="fileSelected"></label>
            <button class="plain" id="sp-demo" @click="emit('import',null,true)"><PingIcon name="image" />{{ $t('用博客作品页试试') }}</button>
          </div>
          <p class="muted">{{ $t('PNG、JPG、WebP · 最大 15 MB') }}</p>
        </div>
        <div class="muted">{{ $t('点击左上角网站名可输入网址。若网站不允许嵌入，可在新标签页打开后截取。截图支持框选，离开工作台前请保存标注图和任务。') }}</div>
      </template>
    </section>
  </Transition>
</template>

<style scoped>
#sp-tray .site-address { display: grid; gap: 7px; padding: 3px 0 12px; border-bottom: 1px solid var(--line); }
#sp-tray .site-address button { align-self: stretch; }
</style>
