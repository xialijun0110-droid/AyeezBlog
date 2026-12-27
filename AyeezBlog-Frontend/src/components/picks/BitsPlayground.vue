<script setup>
import { t } from '@/i18n/index.js'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { settings } from '@/center/member'
import { motionEnabled } from '@/utils/motion'
import { usePosterMotion } from '@/usePosterMotion'
import PixelTransition from '@/components/PixelTransition.vue'
import LakeScene from './LakeScene.vue'

const id = useId()
const modes = ['聚光卡片', '像素切换', '模糊文字']
const mode = ref(0)
const night = ref(false)
const lit = ref(false)
const replay = ref(0)
const phrases = ['在西湖边写代码', '写完代码逛西湖']
const phrase = ref(phrases[0])
const preference = matchMedia('(prefers-reduced-motion: reduce)')
const animated = ref(motionEnabled())
const poster = usePosterMotion()
const instruction = computed(() => {
  if (mode.value === 1) return night.value ? '切到白天' : '切到夜晚'
  if (mode.value === 2) return animated.value ? '重新播放' : '换一句'
  return lit.value ? '调暗光线' : '点亮卡片'
})
const label = computed(() => [modes[mode.value], mode.value === 2 && phrase.value, instruction.value].filter(Boolean).map(value => t(value)).join(t('，', ', ')))

function syncMotion() {
  animated.value = motionEnabled()
}
watch(() => settings.value.motion, syncMotion, { flush: 'post' })
onMounted(() => preference.addEventListener('change', syncMotion))
onBeforeUnmount(() => preference.removeEventListener('change', syncMotion))

function interact() {
  if (mode.value === 1) night.value = !night.value
  else if (mode.value === 2) {
    if (animated.value) replay.value++
    else phrase.value = phrase.value === phrases[0] ? phrases[1] : phrases[0]
  } else lit.value = !lit.value
}
</script>

<template>
  <div>
    <button type="button" class="demo" :class="{ lit: mode === 0 && lit }"
      :aria-label="label" @click="interact" v-on="mode === 0 ? poster : {}">
      <template v-if="mode === 0">
        <span class="spotlight" />
        <svg viewBox="0 0 480 252" width="100%" height="100%" aria-hidden="true" fill="none" stroke-linejoin="round">
          <defs>
            <linearGradient :id="id+'-jade'" x1="0" x2="1" y1="0" y2="1">
              <stop stop-color="#b1ffd9"/><stop offset="1" stop-color="#4bba97"/>
            </linearGradient>
            <path :id="id+'-slab'" d="M142 85Q132 80 142 75L230 32Q240 27 250 32L338 75Q348 80 338 85L250 128Q240 133 230 128Z"/>
          </defs>
          <g stroke="#b5fce0" opacity=".36" stroke-dasharray="3 5">
            <path d="M24 135L266 16M456 135L214 16M24 105L207 195M456 105L273 195M240 8V204"/>
          </g>
          <g stroke="#b8ffdc" stroke-width="1.4">
            <use :href="'#'+id+'-slab'" y="64" fill="#175950" opacity=".6"/>
            <use :href="'#'+id+'-slab'" y="56" fill="#296357"/>
            <use :href="'#'+id+'-slab'" y="36" fill="#216c60"/>
            <use :href="'#'+id+'-slab'" y="28" fill="#58b498"/>
            <g class="top">
              <use :href="'#'+id+'-slab'" y="8" fill="#489d85"/>
              <use :href="'#'+id+'-slab'" :fill="'url(#'+id+'-jade)'"/>
              <path d="M188 63H211L240 92L269 63H292L240 111Z" fill="#155048" stroke="none"/>
              <path d="M211 63H230L240 73L250 63H269L240 92Z" fill="#273c41" stroke="none"/>
            </g>
          </g>
          <path fill="#ffe5a2" d="M117 64l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z M360 133l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/>
          <circle cx="109" cy="150" r="4" fill="#86dfbf"/><circle cx="367" cy="66" r="3" fill="#a7efdb"/>
        </svg>
      </template>
      <PixelTransition v-else-if="mode === 1" :active="night" v-slot="{ second }">
        <LakeScene :night="second" />
      </PixelTransition>
      <span v-else :key="replay" class="words" aria-hidden="true">
        <span v-for="(char,i) in $t(phrase)" :key="i" :style="{ '--i':i }">{{ char }}</span>
      </span>
      <span class="hint">{{ $t(instruction) }}</span>
    </button>
    <div class="demo-controls" role="group" :aria-label="$t('Vue Bits 演示')">
      <button v-for="(title, i) in modes" :key="title" type="button" :aria-pressed="mode === i"
        @click="mode === i ? interact() : mode = i">{{ $t(title) }}</button>
    </div>
  </div>
</template>

<style scoped>
button.demo {
  background:
    radial-gradient(#cbfae738 .85px, transparent 1px) center/13px 13px,
    radial-gradient(ellipse at top, #226458, #103632 92%);
  color:#ecfff8;
}
.demo svg { display:block; position:relative; }
.spotlight {
  position:absolute; inset:-50%; opacity:.48;
  background:radial-gradient(ellipse 26% 44% at 50% 50%, #aaffdcc4, transparent);
  transform:translate(calc(50% * var(--tool-x,0)), calc(50% * var(--tool-y,0)));
}
.demo:is(:hover,:focus-visible) .spotlight { opacity:.78; }
.demo.lit .spotlight { opacity:1; background:radial-gradient(ellipse 35% 56%, #fff6b9, #9effbf75 55%, transparent); }
.lit .top { transform:translateY(-13px); }
.hint {
  position:absolute; left:50%; bottom:6%; transform:translateX(-50%); line-height:1.4;
  padding:4px 12px; border-radius:16px; color:white; background:#0d2427db; font-size:12px;
}
.words { display:flex; justify-content:center; font:600 clamp(21px,2.7vw,42px) var(--serif); letter-spacing:.04em; }
.demo-controls button { flex:1; min-height:40px; border-radius:12px; font-weight:500; font-size:clamp(13px,1.24vw,14px); }
.demo-controls button:is(:hover,:focus-visible) { background:var(--wash); }
.demo-controls button[aria-pressed=true] { color:var(--note); background:var(--tint); font-weight:600; }
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion=off],[data-motion=reduced]) {
    & .top { transition:transform .32s var(--motion-pop); }
    & .spotlight { transition:transform .14s ease-out, opacity .18s; }
    & .words span { animation:focus-in .6s var(--motion-out) calc(70ms * var(--i)) backwards; }
  }
}
@keyframes focus-in { from { opacity:.18; filter:blur(8px); translate:0 9px; } }
.words:lang(en) { white-space: pre; font-size: clamp(16px, 4vw, 30px); }
</style>
