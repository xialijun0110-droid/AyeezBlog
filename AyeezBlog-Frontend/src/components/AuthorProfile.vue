<script setup>
import { computed, onBeforeMount, onBeforeUnmount, ref, watch } from 'vue'
import { site, sectionEnabled } from '@/studio'
import { aboutLinks, shortBio, publicContact } from '@/utils/authorProfile'
import { categories } from '@/utils/journey'
import { useRecentJourney } from '@/useRecentJourney'
import { useSkills } from '@/useSkills'
import { featuredProjects } from '@/utils/projectShowcase'
import SkillList from './SkillList.vue'
import Icon from './ReadingIcon.vue'
import AuthorNow from './AuthorNow.vue'
import AuthorWork from './AuthorWork.vue'
import DeveloperCard from './DeveloperCard.vue'
import ProjectCards from './ProjectCards.vue'

const props = defineProps({ resume: Boolean })
const profile = computed(() => site.profile || {})
const name = computed(() => (props.resume && profile.value.resumeName) || site.displayOwner || site.displayName)
const intro = computed(() => props.resume ? profile.value.summary || shortBio(site.bio) : site.bio)
const contact = computed(() => publicContact(profile.value))
const projects = computed(() => site.menu.includes('projects') ? featuredProjects(site.showcase.cards) : [])
const links = computed(() => aboutLinks(site.menu))
const { entries, journeyLoading, journeyFailed, loadJourney } = useRecentJourney({
  reusePreview: true,
  restoring: Boolean(history.state?.skillReturn),
})
const showJourney = ref(false)
const skillList = ref(null)

// 小屏保留原来的个人导航，只有桌面介绍页需要读取经历摘要。
if (!props.resume && site.menu.includes('about') && !site.offline) {
  const desktop = matchMedia('(width > 780px)')
  function syncJourney() {
    showJourney.value = desktop.matches
    if (desktop.matches) loadJourney()
  }
  // 路由恢复滚动位置前，首帧就按上次的经历摘要排版。
  onBeforeMount(() => {
    syncJourney()
    desktop.addEventListener('change', syncJourney)
  })
  onBeforeUnmount(() => desktop.removeEventListener('change', syncJourney))
  // 转屏后经历摘要可能晚于首帧才返回，缓存刷新也可能改变列表高度。
  watch([entries, journeyLoading, journeyFailed], () => {
    if (showJourney.value && !journeyLoading.value) skillList.value?.checkFocus()
  }, { flush: 'post' })
}

const showWork = sectionEnabled('authorWork')
const { skills, posts, topics, loading, failed, reload } = useSkills({ showWork })
</script>

<template>
  <div class="profile page-width" :class="{ 'personal-resume': resume }">
    <header class="overview">
      <div class="identity">
        <img v-if="!resume && site.logo && site.logo !== '/mark.svg'" class="portrait" :src="site.logo" width="108" height="108"
          alt="" @error="$event.target.hidden = true">
        <div class="label">{{ resume ? $t('个人简历') : $t('关于我') }}</div>
        <h1>{{ name }}</h1>
        <div v-if="resume && profile.role" class="role">{{ profile.role }}</div>
        <p v-if="intro">{{ intro }}</p>
        <p v-if="!resume && profile.about">{{ profile.about }}</p>
        <p v-if="site.offline" role="alert">{{ $t('站点信息加载失败，请稍后重试。') }}</p>
      </div>
      <nav v-if="contact || site.github" :aria-label="$t('联系方式')">
        <a v-if="contact" class="email" :href="contact.href">{{ contact.email }}</a>
        <a v-if="site.github" class="github" :href="'https://github.com/' + site.github" target="_blank" rel="noopener">
          <svg viewBox="0 0 32 32" width="18" height="18" fill="currentColor" aria-hidden="true"><use href="#tech-2" /></svg>
          GitHub <span class="handle">/ {{ site.github }}</span><span aria-hidden="true">↗</span>
        </a>
      </nav>
      <DeveloperCard v-if="!resume && !site.offline && site.menu.includes('about')" class="postcard" :brand="site.name" />
    </header>

    <section v-if="showJourney" class="detail history">
      <h2>{{ $t('我的经历') }}</h2>
      <div>
        <p v-if="journeyLoading" class="motion-loading" role="status">{{ $t('正在读取经历…') }}</p>
        <p v-else-if="journeyFailed" role="alert">{{ $t('经历暂时无法加载。') }}<button type="button" @click="loadJourney">{{ $t('重新加载') }}</button></p>
        <ol v-else-if="entries.length">
          <li v-for="(entry, index) in entries" :key="index">
            <time :datetime="entry.date">{{ entry.date.replace('-', '.') }}</time>
            <router-link :to="{ name: 'Journey', query: { type: entry.category } }">{{ $t(categories[entry.category]) }}</router-link>
            <span>{{ entry.title }}</span>
          </li>
        </ol>
        <p v-else-if="site.experience">{{ site.experience }}</p>
        <div class="life">
          <router-link to="/journey">{{ $t('全部经历') }} <Icon name="right" /></router-link>
          <router-link v-for="link in links" :key="link.name" :to="{ name: link.name }">{{ $t(link.label) }} <Icon name="right" /></router-link>
        </div>
      </div>
    </section>
    <AuthorNow v-if="!resume" />
    <section v-if="resume && site.experience" class="detail">
      <h2>{{ $t('工作经历') }}</h2>
      <p>{{ site.experience }}</p>
    </section>
    <section v-if="skills.length" class="detail">
      <h2>{{ resume ? $t('专业技能') : $t('我的技术栈') }}</h2>
      <div class="skill-stack">
        <SkillList ref="skillList" :skills="skills" :loading="loading" />
        <p v-if="failed && !showWork" class="skill-error" role="alert">
          {{ $t('相关文章暂时无法加载。') }}<button type="button" @click="reload">{{ $t('重试') }}</button>
        </p>
      </div>
    </section>
    <section v-if="resume && (site.cases || projects.length)" class="detail">
      <h2>{{ site.cases ? $t('项目案例') : $t('精选项目') }}</h2>
      <p v-if="site.cases">{{ site.cases }}</p>
      <ProjectCards v-else class="works-grid" :cards="projects" :label="$t('精选项目')" resume />
    </section>
    <AuthorWork v-if="showWork" :resume="resume" :posts="posts" :topics="topics"
      :loading="loading" :failed="failed" @retry="reload" />
    <section v-if="!resume && (site.menu.includes('talks') || site.menu.includes('albums'))" class="detail">
      <h2>{{ $t('代码之外') }}</h2>
      <div class="life">
        <router-link v-if="site.menu.includes('talks')" to="/talks">{{ $t('生活随笔') }} <Icon name="right" /></router-link>
        <router-link v-if="site.menu.includes('albums')" to="/albums">{{ $t('摄影相册') }} <Icon name="right" /></router-link>
      </div>
    </section>
    <slot />
  </div>
</template>

<style scoped>
.profile {
  --columns: 20% minmax(0, 1fr);
  overflow-wrap: anywhere;
  padding-block: var(--author-gap) 28px;
}
.overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 26px;
  padding-bottom: clamp(28px, 4vw, 48px);
}
.label { display: none; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; color: var(--quiet); }
.label::before { content: ''; width: 28px; height: 4px; border-radius: 2px; background: var(--spot); }
h1 { margin: 0; font-size: var(--author-title); line-height: 1.3; letter-spacing: -.035em; }
p { margin: 0; font-size: 16px; line-height: 1.9; white-space: pre-wrap; }
.identity p { margin-top: 18px; max-width: 42em; color: var(--quiet); }
.portrait { float: right; margin: 0 0 12px 16px; border-radius: 50%; object-fit: cover; }
.postcard { grid-column: 2; grid-row: 1 / span 2; align-self: center; }
.overview:has(.postcard) nav { grid-column: 1; }
.role { margin-top: 10px; font-size: clamp(19px, 2vw, 24px); font-weight: 550; }
.life { display: flex; gap: 0 24px; flex-wrap: wrap; margin-block: -10px; }
.life a { text-decoration: none; display: inline-block; padding-block: 10px; }
.life svg { vertical-align: middle; }
.life a:is(:hover,:focus-visible) { color: var(--note); }
.history ol { margin: 0; padding: 0; list-style: none; }
.history li { display: grid; grid-template-columns: 6em 6em minmax(0, 1fr); align-items: baseline; line-height: 1.9; font-size: 16px; }
.history li + li { margin-top: 10px; }
.history time, .history li a { font-size: 14px; color: var(--quiet); font-variant-numeric: tabular-nums; }
.history li a { justify-self: start; text-decoration: none; }
.history li a:is(:hover,:focus-visible) { color: var(--note); }
.history button { background: none; border: 0; text-decoration: underline; }
.history :is(ol,p) + .life { margin-top: 8px; }
nav { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 4px clamp(16px, 2.5vw, 30px); }
nav a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  text-decoration: none;
  font-weight: 550;
}
nav a:is(:hover,:focus-visible) { text-decoration: underline; }
.github, .email { max-width: 100%; }
.email { font-weight: 450; }
.github svg { flex-shrink: 0; }
.handle { display: none; }
.detail, .profile :deep(.work) {
  display: grid;
  grid-template-columns: var(--columns);
  align-items: baseline;
  gap: 24px;
  margin: 0;
  padding-block: 30px;
  border-top: 1px solid var(--rule);
}
h2, .profile :deep(.work h2) { margin: 0; font-weight: 650; font-family: inherit; font-size: 20px; line-height: 1.5; }
.skill-stack { container-type: inline-size; }
.skill-error { margin-top: 12px; }
.skill-error button { background: none; border: 0; text-decoration: underline; }
.personal-resume .identity { grid-column: 1 / -1; }
@media screen {
  .personal-resume .works-grid { grid-column: 1 / -1; }
}
.profile :deep(.work:empty) { display: none; }
.profile :deep(.work > p) { grid-column: 1 / -1; margin: 0; }
.profile :deep(.work h2) { display: block; }
.profile :deep(.work h2 a) { display: block; margin-top: 8px; color: var(--quiet); }
.profile :deep(.work h2 a:is(:hover,:focus-visible)) { color: var(--note); }
.profile :deep(.work .topics) { gap: 0 20px; margin-block: -9px; }
.profile :deep(.work .topics a) { padding: 10px 0; min-height: 44px; border: 0; border-radius: 0; background: none; }
.profile :deep(.work .topics small) { color: var(--quiet); }
.profile :deep(.rows a) { padding-inline: 0; border-color: var(--thin); border-bottom-style: solid; }
.profile :deep(.rows a:first-child) { padding-top: 0; }
.profile :deep(.rows a:last-child) { padding-bottom: 0; border-bottom: 0; }
@media screen and (max-width: 720px) {
  .profile { --columns: minmax(0, 1fr); }
  .detail, .profile :deep(.work) { gap: 14px; padding-block: 24px; }
  .profile :deep(.work h2) { display: flex; align-items: center; }
  .profile :deep(.work h2 a) { margin-top: 0; padding-block: 11px; }
  .profile :deep(.work h2 + .rows) { margin-top: -4px; }
  .identity .portrait { width: 52px; height: 52px; margin: 0; grid-column: 2; grid-row: 1; }
  .postcard { grid-column: 1 / -1; grid-row: auto; }
  .overview:has(.postcard) nav { grid-column: 1 / -1; }
  .overview { gap: 12px; }
  .identity { display: contents; }
  .identity > * { grid-column: 1; }
  .identity h1 { align-self: center; }
  .identity p { grid-column: 1 / -1; margin: 4px 0; }
  .role { margin-top: 0; }
  .personal-resume nav { font-size: 14px; }
}
@media print {
  .label { display: flex; }
  :global(html:has(.personal-resume)) { color-scheme: light; background: white; }
  :global(.app-root:has(.personal-resume) .blog-header),
  :global(.app-root:has(.personal-resume) .site-footer),
  .personal-resume .github span:last-child, .personal-resume nav svg,
  .personal-resume :deep(.work:has(> p)), .personal-resume :deep(.work h2 a) { display: none; }
  .personal-resume {
    --ink: #191918;
    --quiet: #393937;
    --rule: #d4d3d1;
    --thin: var(--rule);
    --columns: 17% minmax(0, 1fr);
    width: 100%;
    padding: 0;
    color: var(--ink);
    background: white;
    font-size: 10pt;
  }
  .personal-resume .overview { gap: 8px; padding-bottom: 12px; }
  .personal-resume .github, .personal-resume .email { margin: 0; min-height: auto; }
  .personal-resume .role { font-size: 13pt; margin-top: 3px; }
  .personal-resume .identity p { margin-top: 6px; }
  .personal-resume .handle { display: inline; }
  .personal-resume h1 { font-size: 24pt; margin-top: 6px; }
  .personal-resume h2, .personal-resume :deep(.work h2) { font-size: 12pt; break-after: avoid; }
  .personal-resume p { font-size: 10.5pt; line-height: 1.65; }
  .skill-error { display: none; }
  .detail, .personal-resume :deep(.work) { gap: 12px; padding-block: 12px; }
  .personal-resume :deep(.rows a) { break-inside: avoid; }
}
</style>
