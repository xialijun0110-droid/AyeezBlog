<script setup>
import { ref, reactive, computed, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ToolIcon from '../ToolIcon.vue'
import SkillCatalog from './SkillCatalog.vue'
import SkillDetail from './SkillDetail.vue'
import SkillEditor from './SkillEditor.vue'
import SkillImport from './SkillImport.vue'
import { skills } from './examples.js'
import { base, createLibrary, restoreLibrary, mineTabs, removeSkill } from './library.js'
import { useMineHistory } from './useMineHistory.js'

const { storage } = defineProps({ storage: { type: Object, required: true } })
const { warning, saving } = storage
const cloud = storage.uid > 0
const library = reactive({ ...createLibrary(), ...restoreLibrary(storage.initial) })

// 页码随当前工作区保留，不写入账号。搜索词和排序由所有列表共用。
watch([() => library.query, () => library.sort], () => { library.pages = {} })
watch(() => library.category, () => { library.pages.discover = 1 })

// 搜索词、最近查看记录和未确认的导入内容只在页面内使用。
function persist() {
  return storage.save({ favorites: library.favorites, own: library.own })
}

const route = useRoute()
const router = useRouter()
useMineHistory(route, library)
const section = computed(() => route.params.section || 'discover')
const catalog = computed(() => ['discover', 'mine'].includes(section.value))
const source = computed(() => [section.value, route.params.source || route.params.id].includes('mine') ? 'mine' : 'discover')
const importing = ref(false)
const imported = ref()
const current = computed(() => {
  if (section.value === 'import') return imported.value
  if (['skill', 'edit', 'template'].includes(section.value)) {
    return [...library.own, ...skills].find(skill => skill.id === route.params.id)
  }
})
const editing = computed(() => {
  if (section.value === 'create') return true
  if (!current.value) return false
  if (section.value === 'edit') return current.value.private
  return section.value === 'import' || (section.value === 'template' && !current.value.private)
})
const back = computed(() => {
  if (catalog.value) return { to: '/projects', label: '返回作品页' }
  if (editing.value && ['template', 'edit'].includes(section.value)) {
    return { to: base + '/skill/' + current.value.id + '/' + source.value, label: '技能详情' }
  }
  return source.value === 'mine' ? { to: base + '/mine', label: '我的技能' } : { to: base, label: '技能广场' }
})

function returnToSource(event) {
  if (catalog.value || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  // 从列表进详情时退回原条目，交给路由恢复滚动；直达详情时仍用链接兜底。
  const previous = router.options.history.state?.back
  if (typeof previous !== 'string' || previous.split(/[?#]/)[0] !== back.value.to) return
  event.preventDefault()
  router.back()
}

watch(() => route.path, () => {
  importing.value = false
  if (section.value !== 'import') imported.value = undefined
  if (section.value === 'skill' && current.value) {
    const id = current.value.id
    library.recent = [id, ...library.recent.filter(key => key !== id)].slice(0, 20)
  }
}, { immediate: true })

const message = ref('')
let timer
onBeforeUnmount(() => clearTimeout(timer))
function notify(text) {
  clearTimeout(timer)
  message.value = text
  timer = setTimeout(() => { message.value = '' }, 2500)
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    notify('已复制到剪贴板')
  } catch {
    notify('无法访问剪贴板，请选中文字后复制')
  }
}
async function favorite(id) {
  const saved = library.favorites.includes(id)
  if (saved) library.favorites = library.favorites.filter(key => key !== id)
  else library.favorites.unshift(id)
  if (await persist()) notify(saved ? '已取消收藏' : '已收藏到「我的技能」')
  else notify(warning.value)
}
function openImport(data) {
  importing.value = false
  imported.value = data
  router.push(base + '/import/' + source.value)
}
async function showOwn(text) {
  library.mineTab = mineTabs[1]
  if (editing.value) library.pages[library.mineTab] = 1
  library.query = ''
  router.replace(base + '/mine')
  notify(await persist() ? text : '更改只在本页生效，请在刷新前导出需要保留的技能。')
}
function remove() {
  removeSkill(library, current.value)
  showOwn('已移除私有技能')
}
</script>

<template>
  <div class="skill-tool page-width">
    <router-link :to="back.to" class="back" :replace="!catalog" @click.capture="returnToSource"><ToolIcon n="chevron-left" :s="16" />{{ $t(back.label) }}</router-link>
    <p v-if="warning" class="error" role="alert">{{$t(warning)}} {{$t('请在刷新前导出需要保留的技能。')}} <button v-if="storage.canRetry" class="bare" @click="storage.retry()">{{$t('重新同步')}}</button></p>
    <!-- 在本次工作区内复用列表及热门搜索，切换账号时随父组件一起释放。 -->
    <KeepAlive>
      <SkillCatalog v-if="catalog" :cloud="cloud" :library="library" :personal="section === 'mine'" @favorite="favorite" @copy="copy" @import="importing = true" />
    </KeepAlive>
    <div v-if="!catalog" class="subpage">
      <SkillDetail v-if="section === 'skill' && current" :key="route.path" :skill="current" :source="source" :cloud="cloud"
        :favorite="library.favorites.includes(current.id)" @favorite="favorite" @copy="copy" @remove="remove" @notify="notify" />
      <SkillEditor v-else-if="editing" :key="route.path" :mode="section" :data="current" :cloud="cloud" :library="library"
        @save="showOwn(cloud ? '技能已同步到当前账号' : '技能已保存到当前浏览器')" @copy="copy" />
      <div v-else class="empty">
        <ToolIcon n="folder-open" :s="42" />
        <h2>{{$t('没有找到这个技能')}}</h2>
        <p>{{ cloud ? $t('请确认是否登录了保存技能的账号') : $t('请在保存技能的浏览器中打开') }}{{$t('，尚未保存的导入内容需重新导入。')}}</p>
        <router-link :to="base" class="btn">{{$t('返回技能广场')}}</router-link>
      </div>
    </div>
    <SkillImport v-if="importing" @close="importing = false" @import="openImport" />
    <div v-if="saving || message" role="status" class="snack">{{ saving ? $t('正在同步到账号…') : $t(message) }}</div>
  </div>
</template>

<style src="./skills.css"></style>
