<script setup>
import { t } from '@/i18n/index.js'
import { toolProject } from '@/tools/projects'
import { usePosterMotion } from '@/usePosterMotion'
import { hasProjectPage as hasPage, isFeaturedTool } from '@/utils/projectShowcase'
import ProjectArt from './ProjectArt.vue'
import '@/assets/css/project-glass.css'

const props = defineProps({
  cards: Array, label: String, topics: Array, covers: Array,
  compact: Boolean, home: Boolean, resume: Boolean, staticTools: Boolean
})
const emit = defineEmits(['notes'])

const posterEvents = usePosterMotion()

// 仅翻译内置工具的界面标签，后台配置的同名作品保持原文。
function toolLabel(item, value) {
  return item.kind && toolProject(item.kind) ? t(value) : value
}

function labels(item) {
  return props.resume ? item.techStack : item.tags || item.techStack
}

function link(item) {
  if (item.kind === 'wave') return { href: item.path, onClick: event => emit('notes', event) }
  return item.path.startsWith('/') ? { to: item.path } : { href: item.path, target: '_blank', rel: 'noopener noreferrer' }
}
</script>
<template>
  <div class="features" :class="{ compact, 'resume-cards': resume }" :aria-label="label">
    <div v-for="(item,index) in cards" :key="index + item.path" class="tile project-glass" :class="{ featured: item.action }"
      v-on="item.kind === 'ai-skills' || item.kind === 'fault-lab' || item.kind === 'siteping' || (!item.kind && item.icon === 'resume') ? posterEvents : {}"
      :data-no-trail="compact || (staticTools && isFeaturedTool(item)) ? '' : null">
      <component :is="hasPage(item) || item.path.startsWith('/') ? 'router-link' : 'a'" class="main-link"
        v-bind="hasPage(item) ? {to:'/projects/'+item.projectKey} : link(item)">
      <ProjectArt :cover="item.cover" :kind="item.path === '/' ? 'notebook' : item.kind" :icon="item.icon" :topics="topics" :covers="covers"
        :static-tool="staticTools && isFeaturedTool(item)" />
      <div class="caption">
        <strong :role="resume ? 'heading' : undefined" :aria-level="resume ? 3 : undefined">{{ toolLabel(item, item.name) }}</strong>
        <p v-if="item.description">{{ item.description }}</p>
        <ul v-if="labels(item)?.length" :aria-label="!resume && item.tags && item.path !== '/' ? $t('功能') : $t('技术栈')">
          <li v-for="tag in labels(item)" :key="tag">{{ toolLabel(item, tag) }}</li>
        </ul><span v-if="!hasPage(item)" class="glass-arrow" aria-hidden="true">↗</span>
      </div>
      </component>
      <component v-if="hasPage(item) && !(home && item.path === '/')" :is="item.path.startsWith('/') ? 'router-link' : 'a'"
        class="direct" v-bind="link(item)" :aria-label="toolLabel(item, item.action) || $t('直接访问 ') + toolLabel(item, item.name)"
        :title="toolLabel(item, item.action) || $t('在线体验')">{{ toolLabel(item, item.action) }} ↗</component>
      <span v-else-if="home && item.path === '/'" aria-hidden="true" class="direct hint">{{ $t('项目详情 ↗') }}</span>
    </div>
  </div>
</template>
<style scoped>
.caption ul { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 12px 0 0; padding: 0; }
.caption li { color: var(--quiet); background: var(--track); border-radius: 6px; font-size: 12px; padding: 3px 8px; }
.features { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; }
.features .tile { position:relative; }
.features:not(.compact, .works-grid) {
  & .tile { grid-column:span 5; }
  & .tile:is(:nth-child(4n+1), :nth-child(4n)) { grid-column:span 7; }
  & .tile:last-child:nth-child(odd) { grid-column:1/-1; }
}
.main-link { height:100%; display:flex; flex-direction:column; }
.main-link:focus-visible { outline-offset:-3px; }
.direct { position:absolute; right:12px; bottom:16px; width:44px; height:44px; display:grid; place-items:center; font-size:20px; border-radius:50%; }
.direct.hint { pointer-events:none; }
.direct:is(:hover,:focus-visible) { background:var(--track); }
.caption { padding: 0 54px 22px 24px; position: relative; margin-top: auto; }
.caption strong { font-size: 20px; font-weight: 550; }
.caption p { margin-top: 4px; font-size: 14px; }
.caption span { position: absolute; right: 20px; bottom: 20px; }
/* 两个独立链接共享标题行，键盘和鼠标都可以分别进入详情或直接体验。 */
.tile.featured { display:grid; grid-template-rows:auto 1fr; }
.featured .main-link { display:grid; grid-area:1 / 1 / 3 / 2; grid-template-rows:subgrid; height:auto; }
.featured .caption { margin-top:0; padding:18px 24px 22px; display:flex; flex-direction:column; }
.featured strong { padding-right:88px; }
.featured p { margin-bottom:12px; }
.featured ul { margin-top:auto; }
.featured .direct {
  grid-area:2 / 1; place-self:start end; position:relative; inset:auto; margin:12px 12px 0 0;
  height:44px; width:auto; padding:0 12px; font-size:14px; font-weight:550; border-radius:9px;
}
.features.compact { grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr)); }
.compact .caption { margin-top:0; padding:4px 18px 18px; text-wrap:pretty; }
.compact .caption strong { display:block; padding-right:32px; font-size:18px; }
.compact .caption span { right:18px; top:2px; bottom:auto; }
.compact .tile:has(.direct) .caption { padding-right:54px; }
/* 首页、个人简历和作品页共用等宽项目网格。 */
.works-grid { grid-template-columns:repeat(3,minmax(0,1fr)); --card-inset:clamp(14px,5cqi,22px); }
.works-grid .tile { min-width:0; container:work-card / inline-size; }
.works-grid .art { height:clamp(136px,56cqi,240px); }
.works-grid .featured strong { font-size:clamp(17px,6cqi,20px); line-height:1.5; }
.works-grid .featured .caption { padding:16px var(--card-inset) var(--card-inset); }
.works-grid .featured .direct { margin:7px var(--card-inset) 0 0; }
.works-grid .main-link, .works-grid .direct { text-decoration:none; }
.works-grid .caption p { line-height:1.65; }
.works-grid .caption ul { gap:5px; }
.works-grid .caption li { padding-inline:clamp(4px,1.5cqi,8px); }
/* 桌面正文在 1024px 起收窄，按实际卡宽给操作入口留出独立一行。 */
@container work-card (width < 260px) {
  .works-grid .featured strong { padding-right:0; }
  .works-grid .featured .direct { grid-row:3; margin-block:0 4px; }
  .works-grid .featured .caption { padding-bottom:4px; }
}
@media(max-width:740px) {
  .features { display: flex; flex-direction: column; gap: 12px; }
  .caption { padding: 0 46px 16px 18px; }
  .caption strong { font-size: 18px; }
  .direct { right:6px; bottom:10px; }
  .featured .caption { padding:14px 18px 18px; }
  .featured .direct { margin:6px 6px 0 0; }
}
/* 开源精选沿用原来的错列网格和封面高度，单张项目仍然占满整行。 */
@media screen {
  .features {
    --glow:var(--spot);
    --track:color-mix(in srgb, var(--ink) 5%, transparent);
    gap:clamp(16px,1.5vw,24px);
  }
  .features .tile:has(.art.ai-skills) { --glow:#6edabe; }
  .features .tile:has(.art.fault-lab) { --glow:#ff9964; }
  .features .tile:has(.art.siteping) { --glow:#67a9ff; }
  .features .art { margin:6px 6px 0; border-radius:19px; background-color:var(--wash); overflow:hidden; }
  .main-link { border-radius:inherit; }
  .features a:is(:hover,:focus-visible) { color:var(--note); }
  /* 首页和作品页的正文行高不同，工具卡片的标签和按钮统一使用首页行高。 */
  .works-grid .tile[data-no-trail] { line-height:1.6; }
  .features .tile[data-no-trail] :deep(:is(.custom-cover, .fallback)) { animation:none; scale:none; }
  .features:not(.compact) .tile:not(.featured) .caption { padding:16px 54px var(--card-inset, 20px) var(--card-inset, 20px); }
  .features .caption p { color:color-mix(in srgb, var(--quiet) 85%, var(--ink)); }
  .works-grid .caption p { margin:4px 0 12px; }
  /* 站内工具只保留中性玻璃和原图，卡片与插画底层都不叠加主题色。 */
  .features.compact { --glow-strength:0%; --card-filter:blur(16px); }
  .compact .art { background-color:transparent; }
  .compact .art.nodes { mask-image:none; }
  .compact .caption { padding-top:14px; }
  .compact .caption span { top:14px; }
  .features .direct { background:transparent; isolation:isolate; }
  .features .featured .direct {
    border-radius:99px;
    padding-inline:10px;
    font-size:13px;
  }
  .direct::before {
    content:'';
    position:absolute;
    inset:5px;
    z-index:-1;
    border-radius:inherit;
  }
  .featured .direct::before { inset:6px 0; }
}
/* 打印共用同一份项目内容，隐藏装饰和快捷操作，保留项目链接与完整技术栈。 */
@media print {
  .resume-cards, .resume-cards .tile, .resume-cards .main-link { display:block; height:auto; }
  .resume-cards .tile { container-type:normal; break-inside:avoid; }
  .resume-cards .tile + .tile { border-top:1px solid var(--thin); margin-top:10px; padding-top:10px; }
  .resume-cards .art, .resume-cards .tile .direct, .resume-cards .caption span { display:none; }
  .resume-cards .tile .caption { display:block; padding:0; }
  .resume-cards .caption strong { font-size:11pt; font-weight:600; padding:0; }
  .resume-cards .caption p { margin:2px 0 0; font-size:10.5pt; color:var(--ink); }
  .resume-cards .caption ul { display:block; margin-top:2px; }
  .resume-cards .caption li { display:inline; padding:0; background:none; font-size:9pt; }
  .resume-cards .caption li + li::before { content:' · '; }
}
</style>
