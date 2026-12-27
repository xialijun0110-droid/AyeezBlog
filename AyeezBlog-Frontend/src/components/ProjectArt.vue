<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import PostCover from './PostCover.vue'
import ResumeProjectCover from './ResumeProjectCover.vue'
import ToolProjectCover from '@/tools/ToolProjectCover.vue'
import paper from '@/assets/imgs/project-paper.webp'
import { motionEnabled } from '@/utils/motion'

const props = defineProps({ cover: String, kind: String, topics: Array, covers: Array, icon: String, staticTool: Boolean })
const failedCover = ref(false)
watch(() => props.cover, () => { failedCover.value = false })
const art = ref(null)
let observer
onMounted(() => {
  // 桌面工具只响应悬停和键盘聚焦。触屏没有悬停，封面进入视口时演示一次，不接管点击。
  if (props.staticTool || !window.IntersectionObserver) {
    art.value.setAttribute('data-playing', '')
    if (window.IntersectionObserver && !props.cover && matchMedia('(hover: none)').matches && motionEnabled()) {
      observer = new IntersectionObserver(entries => {
        if (entries.at(-1).intersectionRatio < .55) return
        observer.disconnect()
        if (motionEnabled()) art.value?.setAttribute('data-preview', '')
      }, { threshold: .55 })
      observer.observe(art.value)
    }
    return
  }
  observer = new IntersectionObserver(entries => {
    art.value?.toggleAttribute('data-playing', entries.at(-1).isIntersecting)
  })
  observer.observe(art.value)
})
onBeforeUnmount(() => observer?.disconnect())

// 站内工具的线束插画用两组交叉曲线绘制。
const threads = computed(() => Array.from({ length: 42 }, (_, i) => {
  const t = i / 41
  return 'M0 ' + (80 + 42*t) + ' C95 ' + (-110 + 300*t) + ' 125 ' + (315 - 340*t) +
    ' 248 ' + (118 - 45*t) + ' S395 ' + (2 + 248*t) + ' 500 ' + (92 - 32*t)
}))
</script>

<template>
  <div ref="art" aria-hidden="true" class="art" :class="cover && !failedCover ? 'custom' : kind">
    <PostCover v-if="cover && !failedCover" class="custom-cover" :src="cover" @error="failedCover = true" />
    <ToolProjectCover v-else-if="kind === 'ai-skills' || kind === 'fault-lab' || kind === 'siteping'" :kind="kind" />
    <img v-else-if="kind === 'notebook'" class="notebook-image" src="@/assets/imgs/notebook.webp" alt="" loading="lazy">
    <ResumeProjectCover v-else-if="!kind && icon === 'resume'" />
    <template v-else-if="kind === 'paper'">
      <img v-for="n in 3" :key="n" :src="paper" alt="" :style="{ '--layer': 3 - n }">
    </template>
    <svg v-else-if="kind === 'wave'" viewBox="0 0 500 200" fill="none" stroke="currentColor" stroke-width=".72">
      <path v-for="(d,i) in threads" :key="i" :d="d" />
    </svg>
    <svg v-else-if="kind === 'nodes'" viewBox="0 0 440 220">
      <g v-for="(label,i) in topics" :key="label">
        <g fill="none" :stroke="['#d38c6a','#a4aaa9','#709dd1'][i]">
          <path :d="'M112 110 C190 110 160 '+(46+64*i)+' 244 '+(46+64*i)" />
          <path class="pulse" pathLength="100" stroke-width="3" stroke-linecap="round"
            :style="{animationDelay: -i+'s'}" :d="'M112 110 C190 110 160 '+(46+64*i)+' 244 '+(46+64*i)" />
        </g>
        <rect x="244" :y="23+64*i" width="172" height="46" rx="11"/>
        <text x="262" :y="52+64*i" fill="currentColor" font-size="16">#　{{ label.length > 11 ? label.slice(0,10)+'…' : label }}</text>
      </g>
      <rect x="31" y="69" width="82" height="82" rx="18"/>
      <path d="M53 104Q64 85 73 110T92 120M56 128L88 92" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>
    </svg>
    <div v-else-if="kind === 'gallery' && covers.length" class="film">
      <div v-for="(src,i) in covers" :key="src" :style="{ '--pos': i - (covers.length - 1)/2 }">
        <PostCover :src="src" @error="$event.target.hidden = true" />
      </div>
    </div>
    <img v-else class="fallback" :src="'/trail/design/'+icon+'.png'" alt="">
  </div>
</template>
<style scoped>
.notebook-image { position:absolute; width:100%; height:100%; object-fit:cover; }
.art { position: relative; height: clamp(180px, 17vw, 250px); display: grid; place-items: center; isolation: isolate; }
.custom { overflow: hidden; margin-bottom: 18px; }
.featured .custom { margin-bottom:0; }
.compact .art { height:clamp(126px,12vw,162px); overflow:hidden; }
.compact .paper img { width:min(62%,230px); }
.custom-cover { position: absolute; width: 100%; height: 100%; object-fit: cover; animation: drift 14s ease-in-out alternate infinite; transition: scale .5s; }
.art:not([data-playing]) * { animation-play-state: paused !important; }
.art > svg { width: 92%; height: 92%; position: absolute; }
.paper { container-type:size; }
.paper img {
  position: absolute; width: min(65%, 420px); top: calc(8% + 12% * var(--layer));
  transform: rotate(calc(12deg - 5deg * var(--layer))) scaleY(.86);
  filter: brightness(calc(1 - .18 * var(--layer))) drop-shadow(0 12px 9px #0005);
  transition: transform .5s ease, filter .2s ease;
  animation: float 6s ease-in-out infinite;
  animation-delay: calc(-.85s * var(--layer));
}
html.dark .paper img { filter: brightness(calc(1 - .31 * var(--layer))) drop-shadow(0 14px 9px #000b); }
.nodes { background: radial-gradient(circle, var(--hair) .75px, transparent 1px) center / 15px 15px; mask-image: linear-gradient(transparent, black 20% 80%, transparent); }
.nodes rect { fill: var(--panel); stroke: var(--hair); }
.pulse { stroke-dasharray: 5 110; animation: flow 3.8s linear infinite; }
.wave svg { color: var(--quiet); }
.film { position: absolute; inset: 0 6%; display: flex; align-items: center; justify-content: center; gap: 4px; perspective: 650px; }
.film div {
  width: 19%; height: 64%; overflow: hidden; background: var(--track);
  transform: rotateY(calc(var(--pos) * -14deg)) scaleY(calc(1 + var(--pos) * var(--pos) * .08));
  transition: transform .6s;
}
.film img {
  width: 100%; height: 100%; object-fit: cover; filter: grayscale(1); transition: filter .6s;
  animation: drift 10s ease-in-out alternate infinite; animation-delay: calc(var(--pos) * 2s - 5s);
}
a:is(:hover,:focus-visible) .film img { filter: grayscale(0); }
@media (prefers-reduced-motion:no-preference) and (hover:hover) and (pointer:fine) {
  html:not([data-motion=off],[data-motion=reduced]) a:is(:hover,:focus-visible) {
    & .custom-cover { scale:1.04; }
    /* 保持纸张展开距离，位移不参与布局，也不覆盖独立的上下浮动。 */
    & .paper img {
      transform: translateY(calc((var(--layer) - 1) * 4cqh)) rotate(calc(12deg - 5deg * var(--layer))) scaleY(.86);
    }
    & .film div { transform: rotateY(0) scaleY(1.12); }
  }
}
.fallback { height: 58%; position: absolute; animation: float 5s ease-in-out infinite; }
@keyframes float { 50% { translate: 0 -7px; } }
@keyframes flow { to { stroke-dashoffset: -115; } }
@keyframes drift { from { transform: scale(1.12) translateX(-4%); } to { transform: scale(1.12) translateX(4%); } }
@media (max-width: 740px) {
  .art { height: clamp(160px, 50vw, 230px); }
  .paper img { width: min(72%, 360px); }
}
</style>
