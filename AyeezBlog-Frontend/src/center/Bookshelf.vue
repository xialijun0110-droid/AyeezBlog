<script setup>
import CountedInput from './CountedInput.vue'
import MemberToast from './MemberToast.vue'
import MemberPrompt from './MemberPrompt.vue'
import { computed, ref, onMounted } from 'vue'
import { center, settings, article, allowed, useAction, stamp } from './member'
import { home, isPublicId, publicName } from './publicMember'
const { busy, error, run } = useAction()
const tabs = {
  saved: '收藏',
  later: '稍后读',
  liked: '点赞',
  visited: '历史',
  notes: '笔记',
  comments: '评论',
  following: '关注',
  knowledge: '知识库',
}
const tab = ref('saved'),
  data = ref(),
  folder = ref(''),
  query = ref(''),
  notice = ref(''),
  result = ref()
const folders = computed(() => [
  ...new Set(data.value.items.filter((i) => i.saved).map((i) => i.folder || '默认收藏')),
])
const showColumns = computed(() => tab.value === 'saved' && !folder.value && data.value?.columns?.length)
const list = computed(() => {
  const key = tab.value
  if (!data.value) return []
  return (
    data.value[key] ||
    data.value.items
      .filter(
        (x) => x[key] && (key !== 'saved' || !folder.value || (x.folder || '默认收藏') === folder.value),
      )
      .sort((a, b) => b[key] - a[key])
  )
})
async function load() {
  data.value = await center('library')
  if (!folders.value.includes(folder.value)) folder.value = ''
}
onMounted(() => run(load))
function change(key, body) {
  run(async () => {
    await center(key, body)
    await load()
  })
}
function remove(x) {
  if (!confirm('确认从' + tabs[tab.value] + '中移除此项？')) return
  if (tab.value === 'following') change('follow', { name: x.publicId, on: '0' })
  else if (['comments', 'notes'].includes(tab.value))
    change(tab.value.slice(0, -1), { action: 'delete', id: String(x.id) })
  else change('item', { action: tab.value, on: '0', post: x.id })
}
const moving = ref(null)
function move(name) {
  const post = moving.value.id
  moving.value = null
  change('item', { action: 'saved', post, on: '1', folder: name })
}
function clear() {
  if (confirm('清空所有阅读历史、进度和阅读时长？收藏、笔记和评论将保留。')) change('clear', {})
}
function search(ai = false) {
  notice.value = ''
  if (
    !query.value.trim() ||
    (ai && !confirm('将此次搜索内容与匹配的笔记和文章片段发送给站点已配置的模型，可能产生费用。是否继续？'))
  )
    return
  result.value = null
  run(async () => {
    result.value = await center('knowledge', { query: query.value, confirm: ai ? '1' : '0' })
    if (!ai && tab.value === 'knowledge' && result.value.sources.length) {
      notice.value = `搜索成功，找到 ${result.value.sources.length} 条结果`
    }
  })
}
</script>
<template>
  <section class="panel bookshelf">
    <MemberToast v-model="notice" />
    <div class="segments shelf-tabs" role="group" aria-label="书架分类">
      <button
        v-for="(name, key) in tabs"
        :key="key"
        :aria-pressed="tab === key"
        @click="
          tab = key;
          notice = '';
          error = ''
        "
      >
        {{ name }}
      </button>
    </div>
    <p v-if="error" role="alert">{{ error }} <button v-if="!data" @click="run(load)">重试</button></p>
    <div v-if="busy && !data" class="member-loading" role="status">正在加载书架…</div>
    <p v-else-if="busy">正在处理…</p>
    <fieldset v-if="data" :disabled="busy">
      <template v-if="tab === 'knowledge'">
        <form class="settings-group" @submit.prevent="search()">
          <CountedInput v-model="query" label="搜索收藏文章和私人笔记" :limit="200" required type="search" @input="notice = ''" />
          <div class="actions">
            <button class="primary" :disabled="!query.trim()">本站检索</button>
            <button v-if="allowed('assistant')" type="button" :disabled="!query.trim()" @click="search(true)">使用 AI 问答 ↗</button>
          </div>
          <small>默认仅在本站检索。使用模型前会再次确认。</small>
        </form>
        <template v-if="result"
          ><p v-if="result.answer">{{ result.answer }}</p>
          <p v-if="!result.sources.length" role="status">没有匹配的内容</p>
          <div v-for="(s, i) in result.sources" :key="i" class="search-hit settings-group">
            <router-link :to="article(s.id)">{{ s.title }} ↗</router-link>
            <p>{{ s.snippet }}</p>
          </div>
        </template>
      </template>
      <template v-else>
        <div v-if="showColumns" class="settings-group saved-columns">
          <div class="line" v-for="volume in data.columns" :key="volume.slug">
            <router-link :to="'/columns/' + volume.slug">专栏 · {{ volume.name }} ↗</router-link>
            <button @click="change('column',{ slug: volume.slug, on: '0' })">取消收藏</button>
          </div>
        </div>
        <div class="row shelf-heading">
          <Transition name="member-title">
            <h2 :key="tab">{{ showColumns ? '收藏文章' : tabs[tab] }} <span>{{ list.length }}</span></h2>
          </Transition>
          <label v-if="tab === 'saved' && folders.length">
            收藏夹
            <select v-model="folder">
              <option value="">全部收藏夹</option>
              <option v-for="f in folders" :key="f">{{ f }}</option>
            </select>
          </label>
          <div class="row" v-if="tab === 'visited'">
            <router-link to="/account?tab=preferences"
              >{{ settings.history === '1' ? '管理记录偏好' : '开启阅读记录' }} ↗</router-link>
            <button v-if="list.length" @click="clear">清空历史</button>
          </div>
        </div>
        <div v-if="list.length" class="settings-group">
          <div class="line item-row" v-for="x in list" :key="x.id || x.publicId">
            <span class="item-symbol" :class="tab" aria-hidden="true"></span>
            <div class="item-copy">
              <template v-if="tab === 'following'">
                <router-link v-if="isPublicId(x.publicId)" :to="home(x.publicId)">{{ publicName(x.nickname) }} ↗</router-link>
                <span v-else>{{ publicName(x.nickname) }}</span>
              </template>
              <router-link v-else :to="article(x.postId || x.id)">{{ x.title }} ↗</router-link>
              <small v-if="x[tab]">
                {{ stamp(x[tab]) }}<span v-if="tab === 'saved'"> · {{ x.folder || '默认收藏' }}</span>
              </small>
              <div v-if="x.visited && x.progress != null" class="reading-progress">
                <progress :value="x.progress" max="100" aria-label="阅读进度" />
                <small>已读 {{ x.progress }}%</small>
              </div>
              <blockquote v-if="x.excerpt">{{ x.excerpt }}</blockquote>
              <p v-if="x.body">{{ x.body }}</p>
            </div>
            <div v-if="tab !== 'visited'" class="actions">
              <button v-if="tab === 'saved'" @click="moving = x">移动</button>
              <button :disabled="tab === 'following' && !isPublicId(x.publicId)" @click="remove(x)">{{ tab === 'following' ? '取消关注' : '移除' }}</button>
            </div>
          </div>
        </div>
        <div v-else-if="!busy && !error && !showColumns" class="settings-group center-empty">
          <span aria-hidden="true"></span>
          暂无{{ tabs[tab] }}
          <router-link to="/archive">浏览文章 ↗</router-link>
        </div>
      </template>
      <MemberPrompt v-if="moving" label="收藏夹名称" :limit="40" :initial="moving.folder || '默认收藏'"
        @cancel="moving = null" @confirm="move" />
    </fieldset>
  </section>
</template>

<style scoped>
.saved-columns { margin-bottom: 18px; overflow-wrap:anywhere; }
.workspace .bookshelf .shelf-heading h2 { margin: 0; }
.shelf-heading h2 span { font-size: 14px; font-weight: 500; color: var(--secondary); margin-left: 4px; }
.shelf-heading { margin-bottom: 12px; }
.workspace .shelf-heading label {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  color: var(--secondary);
  min-width: 0;
}
.workspace .shelf-heading label select { width: auto; max-width: 43cqi; margin: 0; padding: 7px 10px; }
.workspace .item-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; }
.item-row .item-symbol { align-self: start; --symbol-color: #ce741b; --symbol-icon: url('@fortawesome/fontawesome-free/svgs/solid/bookmark.svg'); }
.item-symbol.visited, .center-empty span { --symbol-icon: url('@fortawesome/fontawesome-free/svgs/solid/book-open.svg'); }
.item-symbol.later { --symbol-icon: url('@fortawesome/fontawesome-free/svgs/solid/clock.svg'); }
.item-symbol.liked { --symbol-icon: url('@fortawesome/fontawesome-free/svgs/solid/heart.svg'); }
.item-symbol.following { --symbol-icon: url('@fortawesome/fontawesome-free/svgs/solid/user.svg'); }
.item-symbol.notes, .item-symbol.comments { --symbol-icon: url('@fortawesome/fontawesome-free/svgs/solid/file-lines.svg'); }
.reading-progress { display: flex; align-items: center; gap: 10px; margin-top: 4px; }
.reading-progress small { white-space: nowrap; }
progress { width: min(140px, 50%); height: 5px; border: none; appearance: none; accent-color: var(--spot); }
progress::-webkit-progress-bar { border-radius: 5px; background: var(--hairline); }
progress::-webkit-progress-value { border-radius: 5px; background: var(--spot); }
.search-hit { margin-top: 14px; }
@container (max-width: 570px) {
  .workspace .segments.shelf-tabs { grid-auto-flow: row; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .workspace .segments.shelf-tabs button[aria-pressed] { font-size: 13px; }
  .workspace .item-row { grid-template-columns: auto minmax(0, 1fr); gap: 10px; }
  .workspace .item-row .actions { grid-column: 2; justify-content: end; }
}
</style>
