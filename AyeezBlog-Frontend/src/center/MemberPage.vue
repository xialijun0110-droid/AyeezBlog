<script setup>
import { watch, ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { marks } from '@/assets/portfolioMarks'
import PageBack from '@/components/PageBack.vue'
import { center, article, member, useAction } from './member'
import { home, isPublicId, publicName } from './publicMember'
import Avatar from './Avatar.vue'
const route = useRoute()
const publicId = computed(() => route.params.name)
const person = ref()
const { busy, run, error, status } = useAction()
const links = { website: '个人网站', github: 'GitHub', gitee: 'Gitee', juejin: '掘金', bilibili: '哔哩哔哩' }
const skills = computed(() => [
  ...new Set(
    (person.value?.details.skills || '')
      .split(/[,，]/)
      .map((v) => v.trim())
      .filter(Boolean),
  ),
])
// 公开主页始终重新读取经过可见性过滤的数据，不直接展示账号私有字段。
let request = 0
const loading = ref(false)
async function load() {
  const current = ++request
  const id = publicId.value
  if (person.value?.publicId !== id) person.value = null
  loading.value = true
  status.value = error.value = ''
  try {
    if (!isPublicId(id)) throw new Error('主页未公开')
    const data = await center('u/' + id)
    if (current !== request) return
    if (data?.publicId !== id) throw new Error('主页未公开')
    person.value = data
  } catch (e) {
    if (current !== request) return
    person.value = null
    error.value = e.message
  } finally {
    if (current === request) loading.value = false
  }
}
watch([publicId, () => {
  const user = member.value
  if (!user || user.publicId !== publicId.value) return null
  return [user.nickname, user.avatar, user.cover, user.details, user.prefs.public, user.prefs.social,
    user.prefs.favorites, user.prefs.online, user.prefs.follow]
}], load, { immediate: true })
function follow() {
  const target = person.value
  run(async () => {
    await center('follow', { name: target.publicId, on: target.following ? '0' : '1' })
    target.following = !target.following
  })
}
function copy() {
  const link = new URL(home(person.value.publicId), location.origin)
  run(() => navigator.clipboard.writeText(link.href), '主页链接已复制')
}
</script>
<template>
  <div class="mc homepage page-width">
    <PageBack />
    <p v-if="error" role="alert">{{ $t(error) }} <button @click="load">{{ $t('重试') }}</button></p>
    <article v-if="person" class="panel">
      <img v-if="person.cover" class="backdrop" :src="person.cover" alt="" />
      <div class="row">
        <Avatar :user="person" :size="80" /><small
          >MEMBER / {{ String(person.joined || '').slice(0, 10) }}</small
        >
      </div>
      <h1>{{ publicName(person.nickname) }}</h1>
      <small v-if="Number(person.online)">{{ $t('在线') }}</small>
      <p>{{ [person.details.job, person.details.location].filter(Boolean).join(' · ') }}</p>
      <p>{{ person.details.bio }}</p>
      <div class="actions">
        <span class="skill" v-for="s in skills" :key="s"
          ><svg v-if="Object.hasOwn(marks, s)" viewBox="0 0 32 32" width="18" height="18" fill="currentColor">
            <use :href="'#' + marks[s]" /></svg
          >{{ s }}</span
        >
      </div>
      <div class="actions">
        <template v-for="(label, key) in links" :key="key">
          <a
            v-if="person.details[key]"
            :href="person.details[key]"
            rel="nofollow noopener noreferrer ugc"
            target="_blank"
            >{{ $t(label) }} ↗</a
          >
        </template>
      </div>
      <div class="actions">
        <button
          v-if="!person.mine && (person.followable || person.following)"
          class="primary"
          :disabled="busy"
          @click="follow"
        >
          {{ person.following ? $t('取消关注') : $t('关注') }}
        </button>
        <button @click="copy">{{ $t('分享主页') }}</button><small role="status">{{ $t(status) }}</small>
      </div>
      <template v-if="person.favorites">
        <h2>{{ $t('公开收藏') }}</h2>
        <router-link class="line" v-for="p in person.favorites" :key="p.id" :to="article(p.id)"
          >{{ p.title }} ↗</router-link
        >
        <p v-if="!person.favorites.length">{{ $t('暂无收藏') }}</p>
      </template>
    </article>
    <div v-else-if="loading" class="member-loading" role="status">{{ $t('正在加载主页…') }}</div>
    <router-link to="/account">{{ $t('我的账号 ↗') }}</router-link>
  </div>
</template>
<style scoped>
.homepage {
  margin-block: 12px clamp(20px, 5vw, 50px);
}
.backdrop {
  aspect-ratio: 3;
  width: 100%;
  border-radius: 12px;
}
.backdrop + .row {
  margin-top: -36px;
  padding-left: 18px;
  align-items: end;
}
.skill {
  background: var(--wash);
  padding: 5px 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: 99px;
}
</style>
