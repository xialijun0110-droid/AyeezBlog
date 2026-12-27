<script setup>
import Icon from '@/components/ReadingIcon.vue'
import PageBack from '@/components/PageBack.vue'
import ResumeCat from '@/components/ResumeCat.vue'
import { resumeName, resumeNameLines } from '@/resume/navigation'
import { useCompactNav } from '@/useCompactNav'
import { usePosterMotion } from '@/usePosterMotion'

const compact = useCompactNav()
const posterEvents = usePosterMotion()
</script>

<template>
  <!-- 制作链接覆盖整张海报，返回入口需要在卡片外独立接收点击。 -->
  <div v-if="compact" class="intro-back page-width" data-no-trail><PageBack /></div>
  <article class="resume-intro page-width cat-poster" data-no-trail v-on="posterEvents">
    <div class="poster">
      <div class="intro-copy">
        <h1>
          {{ $t(resumeNameLines[0]) }}<br />
          <span>{{ $t(resumeNameLines[1]) }}<svg aria-hidden="true" viewBox="0 0 240 17">
            <path fill="currentColor" d="M3 12Q80 -3 229 3C237 4 242 7 235 8Q103 6 8 16Q-3 17 3 12Z" />
          </svg></span>
        </h1>
        <p>{{$t('挑个模板，写下你的经历。')}}<br />{{$t('随时预览，换模板也不用重填。')}}</p>
        <router-link :to="{ name: 'ResumeHome' }" target="_blank" rel="noopener"
          :aria-label="$t(`开始制作简历，打开「${resumeName}」（新标签页）`, 'Open the resume builder in a new tab')">
          {{$t('开始制作简历')}} <Icon name="send" />
        </router-link>
      </div>
      <ResumeCat eager />
    </div>
    <ul>
      <li><Icon name="edit" />{{$t('表单编辑')}}</li>
      <li><Icon name="code" />Markdown</li>
      <li><Icon name="magic" />{{$t('AI 润色')}}</li>
      <li><Icon name="download" />{{$t('PDF 导出')}}</li>
    </ul>
  </article>
</template>

<style scoped>
.intro-back { padding-top: clamp(8px, 2vh, 24px); }
.resume-intro {
  --print: #211d18;
  --stock: color-mix(in srgb, #ffdc64, #ecc360 var(--theme-dark));
  --stub: color-mix(in srgb, #fffbef, #20201e var(--theme-dark));
  position: relative;
  isolation: isolate;
  overflow: hidden;
  margin-block: clamp(8px, 2vh, 24px) clamp(32px, 6vh, 76px);
  border-radius: 24px;
  color: var(--print);
  background: var(--stub);
  box-shadow: 0 16px 40px -28px #50300045;
}
.intro-back + .resume-intro { margin-top: 0; }
.poster {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  align-items: center;
  padding: clamp(24px, 3vw, 36px) 5% clamp(24px, 3vw, 36px) 7%;
  background: var(--stock);
  border-bottom: 2px dashed #211d1852;
}
h1 {
  font-size: clamp(40px, 6.2vw, 64px);
  font-weight: 750;
  letter-spacing: -.035em;
  line-height: 1.24;
  margin: 0;
}
:lang(en) h1 { font-size: clamp(28px, 4.4vw, 52px); }
h1 span { position: relative; }
h1 svg { position: absolute; width: 83%; left: 0; bottom: -.27em; }
p { font-size: clamp(16px, 1.7vw, 18px); line-height: 1.8; margin: 1.9em 0 1.5em; }
a {
  display: inline-flex;
  align-items: center;
  gap: 20px;
  padding: 0 24px;
  min-height: 52px;
  border-radius: 99px;
  background: var(--print);
  color: #fff;
  font-size: 16px;
  font-weight: 600;
  text-decoration: none;
  touch-action: manipulation;
}
/* 保留链接原生的键盘和新窗口操作，整张卡片都能点击。 */
a::after { content: ''; position: absolute; inset: 0; z-index: 1; }
a:focus-visible { outline: 3px solid var(--print); outline-offset: 4px; }
a svg { transform: rotate(45deg); }
ul {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  margin: 0;
  padding: 28px 3%;
  list-style: none;
  color: var(--ink);
}
ul::before, ul::after {
  content: '';
  position: absolute;
  top: -12px;
  width: 11px;
  height: 22px;
  background: var(--paper);
}
ul::before { left: 0; border-radius: 0 11px 11px 0; }
ul::after { right: 0; border-radius: 11px 0 0 11px; }
li { display: flex; justify-content: center; align-items: center; gap: 10px; font-weight: 550; }
li + li { border-left: 1px solid var(--rule); }
li svg { font-size: 18px; }
@media (hover: hover) {
  .resume-intro:hover a { box-shadow: 0 6px 16px #42280030; }
}
a:active { background: #40382e; }
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .resume-intro {
    & a { transition: box-shadow .18s, background-color .14s; }
    & a svg { transition: transform .22s var(--motion-pop); }
    & h1 svg { transform-origin: left; transition: transform .26s var(--motion-pop); }
    &:has(a:focus-visible) a svg { transform: translate(3px, -3px) rotate(30deg); }
    @media (hover: hover) and (pointer: fine) {
      &:hover h1 svg { transform: scaleX(1.08); }
      &:hover a svg { transform: translate(3px, -3px) rotate(30deg); }
    }
    & a:active svg { transform: translate(1px, -1px) scale(.86) rotate(30deg); }
  }
}
@media (max-width: 680px) {
  .resume-intro { margin-bottom: 22px; border-radius: 18px; }
  .poster { grid-template-columns: minmax(0, 1fr); text-align: center; padding: 32px 12px 18px; }
  h1 { font-size: clamp(35px, 10.5vw, 48px); padding-left: .45em; }
  :lang(en) h1 { font-size: clamp(25px, 8vw, 44px); padding-left: 0; }
  p { font-size: 15px; margin: 1.65em 0 1.2em; }
  a { min-height: 46px; font-size: 15px; gap: 14px; padding: 0 20px; }
  .poster .resume-cat { width: min(72%, 264px); margin: 22px auto 0; }
  ul { padding: 18px 2%; }
  li { flex-direction: column; gap: 5px; font-size: 12px; }
  li svg { font-size: 17px; }
}
</style>
