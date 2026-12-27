<script setup>
import { computed } from 'vue'
import { site } from '@/studio'
import { currentNotes } from '@/utils/authorProfile'
import Icon from './ReadingIcon.vue'

defineProps({ compact: Boolean })
const notes = computed(() => currentNotes(site.profile))
</script>

<template>
  <section v-if="notes.length" class="now" :class="{ compact }">
    <div>
      <h2>{{ $t('最近在做什么') }}</h2>
      <time v-if="site.profile.nowUpdated" :datetime="site.profile.nowUpdated">
        {{ $t('更新于') }} {{ site.profile.nowUpdated.replaceAll('-', '.') }}
      </time>
    </div>
    <div>
      <ul>
        <li v-for="(note, index) in compact ? notes.slice(0, 3) : notes" :key="index">{{ note }}</li>
      </ul>
      <router-link v-if="compact && notes.length > 3" to="/about">{{ $t('查看全部近况') }} <Icon name="right" /></router-link>
    </div>
  </section>
</template>

<style scoped>
.now {
  display:grid; grid-template-columns:var(--columns, 24% minmax(0, 1fr)); align-items:baseline; gap:24px;
  border-top:1px solid var(--rule); padding-block:30px;
}
h2 { margin:0; font-size:20px; line-height:1.5; font-weight:650; }
.compact h2 { font-size:clamp(22px,2.2vw,28px); letter-spacing:-.03em; }
time { display:block; margin-top:6px; font-size:13px; color:var(--quiet); font-variant-numeric:tabular-nums; }
ul { margin:0; padding:0; list-style:none; }
li { position:relative; line-height:1.85; padding-left:21px; }
li + li { margin-top:8px; }
li::before { content:''; position:absolute; top:.7em; left:0; background:var(--spot); width:8px; height:8px; border-radius:50%; }
a { display:inline-flex; align-items:center; min-height:44px; gap:3px; font-size:14px; margin-left:21px; text-decoration:none; color:var(--quiet); }
a:hover { color:var(--ink); }
@media (max-width:740px) {
  .now { grid-template-columns:minmax(0,1fr); padding-block:24px; gap:14px; }
  .now > div:first-child { display:flex; align-items:baseline; flex-wrap:wrap; gap:4px 16px; }
  time { font-size:12px; margin:0; }
  li { font-size:15px; }
}
</style>
