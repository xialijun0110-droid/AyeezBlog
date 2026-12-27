<script setup>
import { resumeNameLines } from '@/resume/navigation'
import ResumeCat from './ResumeCat.vue'
</script>

<template>
  <div class="resume-poster" data-no-trail>
    <div class="slogan">{{ $t(resumeNameLines[0]) }}<br>
      <span>{{ $t(resumeNameLines[1]) }}<svg aria-hidden="true" viewBox="0 0 240 17">
        <path fill="currentColor" d="M3 12Q80 -3 229 3C237 4 242 7 235 8Q103 6 8 16Q-3 17 3 12Z" />
      </svg></span>
    </div>
    <ResumeCat />
  </div>
</template>

<style scoped>
.resume-poster {
  position:absolute; inset:0; container-type:size;
  display:flex; align-items:center; justify-content:center; gap:7%;
  color:#211d18; background:color-mix(in srgb,#ffdc64,#ecc360 var(--theme-dark));
}
.slogan { font-size:min(6.4cqw,18cqh); font-weight:750; letter-spacing:-.035em; line-height:1.24; }
.slogan:lang(en) { font-size:min(4.65cqw,15cqh); white-space:nowrap; }
.resume-poster span { position:relative; }
.resume-poster svg { position:absolute; width:83%; left:0; bottom:-.27em; }
.resume-poster .resume-cat { width:min(44cqw,92cqh); }
@media (prefers-reduced-motion:no-preference) and (hover:hover) and (pointer:fine) {
  html:not([data-motion="off"],[data-motion="reduced"]) .resume-poster .resume-cat {
    transition:transform .32s var(--motion-out); transform-origin:center 80%;
  }
  .features:not(.works-grid) a:is(:hover,:focus-visible) .resume-poster .resume-cat { transform:translateY(-3px) rotate(1.5deg); }
}
</style>
