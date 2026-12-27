<script setup>
import { locale, t } from '../i18n/index.js'
import { computed, watch, ref, nextTick, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  member,
  refreshMember,
  clearMember,
  unread,
  messages, messageTotal, inboxPage, inboxTarget, inboxSize, selectInbox, inboxLoading, inboxError,
  center,
  inbox,
  stamp,
  article,
  settings,
  allowed,
  useAction,
} from './member'
import { home } from './publicMember'
import { getLenis } from '@/plugins/smoothScroll'
import { motionEnabled } from '@/utils/motion'
import { eventLabel } from './accountEvents'
import Avatar from './Avatar.vue'
import EditProfile from './EditProfile.vue'
import Preferences from './Preferences.vue'
import Bookshelf from './Bookshelf.vue'
import Activity from './Activity.vue'
import AccessPanel from './AccessPanel.vue'

const props = defineProps({ profile: Object, adminHref: String, recovery: Boolean, attention: Boolean })
const route = useRoute()
const router = useRouter()
const { busy, error, run } = useAction()
const tabs = {
  profile: '个人资料',
  library: '我的书架',
  inbox: '消息中心',
  activity: '年度足迹',
  preferences: '阅读与隐私',
  security: '登录与安全',
  access: '开发者与数据',
}
const icons = {
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
  library: 'M4 4v16M8 4v16M12 7v13M15 4l5 16',
  inbox: 'M3 6q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2ZM3 6l9 7 9-7',
  activity: 'M4 20V9m5 11V4m6 16v-7m5 7V7',
  preferences: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  security: 'M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5ZM9 12l2 2 4-5',
  access: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
}
const menu = computed(() => !Object.hasOwn(tabs, route.query.tab) && route.hash !== '#grants')
function backToMenu() {
  // 从菜单进入时直接退回，直达子页时替换当前记录，避免返回后又跳进同一子页。
  if (router.options.history.state?.back === '/account') router.back()
  else router.replace('/account')
}
function scrollToTop() {
  const scroll = getLenis()
  if (scroll) scroll.scrollTo(0, { immediate: true })
  else window.scrollTo(0, 0)
}
watch([() => route.query.tab, () => route.hash], () => {
  if (!route.hash) scrollToTop()
}, { flush: 'post' })
const tab = computed(() =>
  route.hash === '#grants' ? 'security' : Object.hasOwn(tabs, route.query.tab) ? route.query.tab : 'profile',
)
const ready = computed(() => member.value && props.profile?.id === member.value.id)
const publicPage = computed(() => ready.value && settings.value.public === '1' && allowed('pages') && home(member.value.publicId))
const load = () => run(refreshMember)
watch(
  () => props.profile?.id,
  (id, previous) => {
    // 首次挂载时 /me 尚未返回，不清空导航栏已经加载的同账号资料。
    if (!id && !previous) return
    if (member.value && id !== member.value.id) clearMember()
    if (id && !props.recovery) load()
  },
  { immediate: true },
)
watch(() => props.recovery, active => { if (!active && props.profile) load() })
const onlyUnread = ref(true)
const messageList = ref(null)
const page = computed(() => inboxLoading.value ? inboxTarget.value : inboxPage.value)
const pages = computed(() => Math.ceil((onlyUnread.value ? unread.value : messageTotal.value) / inboxSize))
watch(tab, (t) => {
  error.value = ''
  onlyUnread.value = true
  selectInbox(t === 'inbox' ? true : null)
}, { immediate: true })
onBeforeUnmount(() => { if (tab.value === 'inbox') selectInbox(null) })
function filterMessages(value) {
  onlyUnread.value = value
  selectInbox(value)
}
function changePage(next) {
  selectInbox(onlyUnread.value, next)
}
watch(inboxPage, async (next, previous, onCleanup) => {
  const list = messageList.value
  if (!list || !messages.value.length) return
  // 更新 DOM 前保留已展示的高度，避免末页消息较少时分页栏和滚动位置一起上跳。
  const before = list.getBoundingClientRect().height
  list.style.minHeight = before + 'px'
  if (!motionEnabled() || !list.animate) return
  await nextTick()
  const after = list.getBoundingClientRect().height
  const frames = {
    transform: [`translateX(${next > previous ? 6 : -6}px)`, 'none'],
    opacity: [.88, 1],
  }
  if (after > before) frames.height = [before + 'px', after + 'px']
  const motion = list.animate(frames, { duration: 160, easing: 'cubic-bezier(.2,.75,.25,1)' })
  onCleanup(() => motion.cancel())
})
const messageGroups = computed(() => {
  const groups = new Map()
  for (const item of messages.value) {
    const day = item.stamp ? new Date(Number(item.stamp) * 1000).toLocaleDateString(locale.value) : t('其他')
    if (!groups.has(day)) groups.set(day, [])
    groups.get(day).push(item)
  }
  return groups
})
// 只翻译系统通知的固定前缀，保留文章标题和应用名称。
function messageTitle(item) {
  if (item.item.startsWith('event-')) return eventLabel(item.title)
  if (item.item.startsWith('notice-')) {
    return item.postId && item.title === '你的评论收到了一条回复' ? t(item.title) : item.title
  }
  return item.title?.replace(/^(文章更新|收藏更新|已授权应用)(?= · )/, title => t(title))
}
function mark(item) {
  run(async () => {
    await center('read', { item })
    await inbox()
  })
}
</script>
<template>
  <!-- 授权回调从会话检查到资料就绪共用同一加载画面，失败时仍显示重试入口。 -->
  <slot v-if="$slots.loading && !recovery && !ready && (!profile || busy)" name="loading" />
  <slot v-else-if="recovery || !profile" />
  <div v-else class="member-space mc page-width" :class="{ 'show-menu': menu }">
    <aside>
      <h1 class="mobile-title">{{ $t('个人中心') }}</h1>
      <div class="who">
        <Avatar :user="member || profile" :size="46" />
        <div>
          <strong>{{ member?.nickname || profile.username }}</strong
          ><small>@{{ profile.username }}</small>
        </div>
      </div>
      <router-link v-if="attention" class="mobile-title" to="/account?tab=security">{{ $t('请查看账号安全提示 ↗') }}</router-link>
      <p v-if="error" class="mobile-title" role="alert">{{ $t(error) }} <button @click="load">{{ $t('重试') }}</button></p>
      <nav :aria-label="$t('个人中心')">
        <router-link
          v-for="(label, key) in tabs"
          :key="key"
          :to="{ path: '/account', query: { tab: key } }"
          :class="['menu-item', key]"
          :aria-current="key === tab ? 'page' : null"
        >
          <span class="menu-symbol" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path :d="icons[key]" /></svg>
          </span>
          {{ $t(label) }} <b v-if="key === 'inbox' && unread">{{ unread }}</b>
        </router-link>
        <router-link class="menu-item library" to="/tools/resume/mine">
          <span class="menu-symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5zM9 11h6M9 15h5"/></svg></span>
          {{ $t('我的简历') }}
        </router-link>
        <a v-if="ready && adminHref" class="menu-item admin" :href="adminHref">
          <span class="menu-symbol" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z"/></svg>
          </span>
          {{ $t('进入后台管理') }}
        </a>
        <router-link v-if="publicPage" class="visit-home" :to="publicPage"
          ><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6m0-6L9 15m1-10H5a1 1 0 0 0-1 1v13q0 1 1 1h13q1 0 1-1v-5"/></svg>
          {{ $t('查看主页') }}</router-link
        >
      </nav>
    </aside>
    <div class="workspace" :data-tab="tab">
      <a class="center-back" href="/account" @click.exact.prevent="backToMenu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>{{ $t('个人中心') }}</a>
      <header class="row">
        <Transition name="member-title"><h1 :key="tab">{{ $t(tabs[tab]) }}</h1></Transition>
        <template v-if="ready && tab === 'profile'">
          <router-link v-if="publicPage" :to="publicPage">{{ $t('预览主页 ↗') }}</router-link>
          <router-link v-else-if="settings.public !== '1'" to="/account?tab=preferences">{{ $t('主页未公开 · 设置可见范围 ↗') }}</router-link>
        </template>
      </header>
      <p v-if="error" role="alert">{{ $t(error) }} <button @click="load">{{ $t('重试') }}</button></p>
      <p v-if="attention && tab !== 'security'">
        <router-link to="/account?tab=security">{{ $t('请查看账号安全提示 ↗') }}</router-link>
      </p>
      <div v-if="!ready && busy" class="member-loading" role="status">{{ $t('正在读取个人设置…') }}</div>
      <template v-if="ready">
        <EditProfile v-if="tab === 'profile'" :admin="Number(profile.role) === 1" />
        <Bookshelf v-if="tab === 'library'" />
        <Activity v-if="tab === 'activity'" />
        <Preferences v-if="tab === 'preferences'" />
        <section v-if="tab === 'inbox'" class="panel inbox-panel">
          <div class="row inbox-tools">
            <label><input type="checkbox" role="switch" :checked="onlyUnread" @change="filterMessages($event.target.checked)" />{{ $t('只看未读') }} <b>{{ unread }}</b></label>
            <button :disabled="busy || !unread" @click="mark('all')">{{ $t('全部已读') }}</button>
          </div>
          <div v-if="(busy || inboxLoading) && !messages.length" class="member-loading" role="status">{{ $t('正在读取消息…') }}</div>
          <p v-else-if="inboxError" role="alert">{{ $t(inboxError) }} <button @click="changePage(inboxTarget)">{{ $t('重试') }}</button></p>
          <div v-else-if="!messages.length && !error" class="settings-group center-empty">
            <span aria-hidden="true"></span>{{ $t(onlyUnread ? '暂无未读消息' : '暂无消息') }}
            <button v-if="onlyUnread && messageTotal" @click="filterMessages(false)">{{ $t('查看全部消息') }}</button>
          </div>
          <div v-if="messages.length" ref="messageList" class="inbox-list" :aria-busy="inboxLoading">
            <section v-for="[day, items] in messageGroups" :key="day" class="message-group">
              <h2>{{ day }}</h2>
              <div class="settings-group">
                <div class="line item-row" v-for="m in items" :key="m.item" :class="{ unread: !Number(m.seen) }">
                  <span class="item-symbol" :data-kind="m.item.split('-')[0]" aria-hidden="true"></span>
                  <div class="item-copy">
                    <router-link v-if="m.postId" :to="article(m.postId)" @click="mark(m.item)">{{ messageTitle(m) }} ↗</router-link>
                    <span v-else :title="m.item.startsWith('event-') ? m.title : undefined">{{ messageTitle(m) }}</span>
                    <small>
                      {{ m.item.startsWith('event-') ? $t('账号活动') : m.item.startsWith('grant-') ? $t('应用授权') : m.postId ? $t('文章动态') : $t('站内通知') }}
                      · {{ m.stamp ? stamp(m.stamp).split(' ').pop() : '—' }}
                    </small>
                  </div>
                  <button v-if="!Number(m.seen)" :disabled="busy" @click="mark(m.item)">{{ $t('标为已读') }}</button>
                </div>
              </div>
            </section>
          </div>
          <nav v-if="pages > 1" class="inbox-pages" :aria-label="$t('消息分页')">
            <button :disabled="page === 1" @click="changePage(page - 1)">{{ $t('上一页') }}</button>
            <select :aria-label="$t('选择消息页码')" :value="page" @change="changePage(Number($event.target.value))">
              <option v-for="n in pages" :key="n" :value="n">{{ n }} / {{ pages }}</option>
            </select>
            <button :disabled="page === pages" @click="changePage(page + 1)">{{ $t('下一页') }}</button>
            <span v-if="inboxLoading && messages.length && page !== inboxPage" class="motion-loading" role="status" :aria-label="$t('正在翻页')">
              <span class="motion-busy" aria-hidden="true"></span>
            </span>
          </nav>
        </section>
        <AccessPanel
          v-if="tab === 'access' || tab === 'security'"
          :key="tab"
          :security="tab === 'security'"
          :profile="profile"
        />
      </template>
      <slot v-if="tab === 'security' || (!ready && !busy)" />
    </div>
  </div>
</template>
