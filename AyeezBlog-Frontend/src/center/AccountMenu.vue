<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../../../AyeezBlog-AuthUI/authRequest.js'
import { member, unread, refreshMember, useMessageStream } from './member'
import Avatar from './Avatar.vue'

const entries = [
  { label: '个人设置', to: '/account', icon: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0' },
  { label: '我的书架', to: '/account?tab=library', icon: 'M4 4v16M8 4v16M12 7v13M15 4l5 16' },
  { label: '消息中心', to: '/account?tab=inbox', icon: 'M3 6q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2ZM3 6l9 7 9-7', inbox: true },
  { label: '登录与安全', to: '/account?tab=security', icon: 'M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5ZM9 12l2 2 4-5' },
]
const menu = ref(null),
  error = ref('')
const route = useRoute()
useMessageStream()
function close(e) {
  if (menu.value && !menu.value.contains(e?.target)) menu.value.open = false
}
watch(
  () => route.fullPath,
  () => close(),
)
async function exit() {
  try {
    await api('logout', {})
    location.assign('/')
  } catch (e) {
    error.value = e.message
  }
}
onMounted(async () => {
  document.addEventListener('click', close)
  try {
    if (route.name !== 'Account' && await api('me')) await refreshMember()
  } catch (e) {
    error.value = e.message
  }
})
onBeforeUnmount(() => document.removeEventListener('click', close))
</script>
<template>
  <details v-if="member" ref="menu" class="member-menu" @keydown.esc="close()">
    <summary :aria-label="'个人中心，未读 ' + unread">
      <Avatar :user="member" :size="30" /><i v-if="unread"></i>
    </summary>
    <div class="panel" @click="close()">
      <div class="identity">
        <Avatar :user="member" :size="34" />
        <strong :title="member.nickname || member.username">{{ member.nickname || member.username }}</strong>
      </div>
      <router-link v-for="entry in entries" :key="entry.to" :to="entry.to">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="entry.icon" /></svg>
        {{ entry.label }}
        <b v-if="entry.inbox && unread">{{ unread }}</b>
      </router-link>
      <hr />
      <button type="button" @click="exit">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M10 12h11m-5-5 5 5-5 5" /></svg>
        退出登录
      </button>
      <small role="alert" v-if="error">{{ error }}</small>
    </div>
  </details>
</template>
<style scoped>
.member-menu {
  position: relative;
  flex: none;
}
summary {
  display: flex;
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
i {
  position: absolute;
  right: -2px;
  top: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ed6349;
  border: 2px solid var(--paper);
}
.panel {
  position: absolute;
  right: 0;
  top: 42px;
  z-index: 55;
  width: min(180px, 100vw - 32px);
  max-height: calc(100dvh - 80px);
  overflow: auto;
  padding: 7px;
  background: var(--base);
  box-shadow: 0 6px 12px #00000008, 0 16px 42px #0002;
  border: 1px solid var(--rule);
  border-radius: 16px;
  font-size: 14px;
}
.identity, a, button {
  display: flex;
  align-items: center;
  gap: 11px;
}
.identity {
  margin: 0 7px 5px;
  padding: 7px 4px 13px;
  border-bottom: 1px solid var(--rule);
}
strong {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 15px;
}
a, button {
  width: 100%;
  min-height: 40px;
  padding: 6px 11px;
  border-radius: 9px;
  border: 0;
  font: inherit;
  text-decoration: none;
  color: var(--ink);
  background: transparent;
}
svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
a svg {
  color: var(--quiet);
}
b {
  margin-left: auto;
  padding: 0 6px;
  min-width: 19px;
  text-align: center;
  border-radius: 20px;
  font-size: 12px;
  line-height: 19px;
  color: white;
  background: #c03d2c;
}
hr {
  margin: 5px 7px;
  border: 0;
  border-top: 1px solid var(--rule);
}
a:is(:hover, :focus-visible) {
  background: var(--wash);
}
button, small {
  color: var(--danger);
}
button:is(:hover, :focus-visible) {
  background: color-mix(in srgb, var(--danger) 8%, transparent);
}
small {
  display: block;
  padding: 6px 11px;
  white-space: normal;
  overflow-wrap: anywhere;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) details[open] .panel {
    animation: reveal 150ms ease-out;
  }
}
@keyframes reveal {
  from { opacity: 0; transform: translateY(-6px); }
}
</style>
