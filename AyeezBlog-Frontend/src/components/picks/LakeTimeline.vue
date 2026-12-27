<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { motionEnabled } from '@/utils/motion'
import { settings } from '@/center/member'
import LakeScene from './LakeScene.vue'

const scene = ref(null)
const progress = ref(100)
const playing = ref(false)
const status = ref('idle')
const preference = matchMedia('(prefers-reduced-motion: reduce)')
const animated = ref(motionEnabled())
const visible = ref(false)
let timeline, observer
// 暂时离屏只暂停引擎，保留播放意图。手动暂停、拖动和自然结束才取消续播。
let playRequested = true

const label = computed(() => {
  if (status.value === 'failed') return '重新加载'
  if (playing.value) return '暂停'
  return progress.value >= 100 ? '重新播放' : '播放'
})

async function load() {
  if (status.value === 'loading') return
  status.value = 'loading'
  try {
    // 只有进入演示区才下载引擎。插画、推荐语及源码链接都能独立展示。
    const { createTimeline } = await import('animejs/timeline')
    if (!scene.value || timeline) return
    const layers = selector => scene.value.querySelectorAll(selector)
    timeline = createTimeline({
      autoplay: false,
      defaults: { ease: 'outCubic' },
      onUpdate: anim => { progress.value = Math.floor(anim.progress * 1000) / 10 },
      onComplete: () => {
        progress.value = 100
        playRequested = false
        playing.value = false
      },
    })
    timeline
      .add(layers('[data-lines] path'), { strokeDashoffset: [1, 0], duration: 1150 }, 0)
      .add(layers('[data-arch]'), { opacity: [0, 1], duration: 650 }, 350)
      .add(layers('[data-arch] path[pathLength]'), { strokeDashoffset: [1, 0], duration: 920 }, 450)
      .add(layers('[data-moon]'), { translateY: [95, 0], opacity: [0, 1], duration: 1800 }, 500)
      .add(layers('[data-glints]'), { opacity: [0, 1], duration: 800 }, 950)
      .add(layers('[data-birds]'), { translateX: [60, 0], opacity: [0, 1], duration: 1550 }, 980)
      .add(layers('[data-boat]'), { translateX: [-190, 0], opacity: [0, 1], duration: 2300, ease: 'inOutSine' }, 1080)
    // 加载期间可能已离屏。先保留完整插画，静默定位不触发自然结束回调。
    timeline.seek(timeline.duration, true)
    status.value = 'ready'
    sync()
  } catch (error) {
    if (!scene.value) return
    console.error('西湖动画加载失败', error)
    timeline?.revert()
    timeline = null
    status.value = 'failed'
  }
}

function pause() {
  timeline?.pause()
  playing.value = false
}

function toggle() {
  if (!visible.value || document.hidden || !motionEnabled()) return
  if (!timeline) return load()
  playRequested = !playing.value
  sync()
}

function scrub(event) {
  playRequested = false
  pause()
  progress.value = Number(event.target.value)
  timeline.seek(timeline.duration * progress.value / 100)
}

function sync() {
  if (!scene.value) return
  animated.value = motionEnabled()
  if (!animated.value) {
    pause()
    if (timeline) {
      playRequested = false
      timeline.seek(timeline.duration, true)
      progress.value = 100
    }
  } else if (!visible.value || document.hidden || !playRequested) {
    pause()
  } else if (timeline) {
    if (playing.value) return
    if (progress.value >= 100) {
      progress.value = 0
      timeline.restart()
    } else timeline.play()
    playing.value = true
  } else if (status.value !== 'failed') {
    load()
  }
}

watch(() => settings.value.motion, sync, { flush: 'post' })
onMounted(() => {
  if (window.IntersectionObserver) {
    // 矮窗口里可能只能看见部分插画，完全离屏时再暂停。
    observer = new IntersectionObserver(entries => {
      visible.value = entries.at(-1).isIntersecting
      sync()
    })
    observer.observe(scene.value)
  } else {
    visible.value = true
    sync()
  }
  preference.addEventListener('change', sync)
  document.addEventListener('visibilitychange', sync)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  preference.removeEventListener('change', sync)
  document.removeEventListener('visibilitychange', sync)
  timeline?.revert()
})
</script>

<template>
  <div>
    <div ref="scene" class="demo" role="img" :aria-label="$t('西湖月升，远山、拱桥和湖面上的一叶小舟')">
      <LakeScene />
    </div>
    <div class="demo-controls">
      <span v-if="!animated">{{ $t('已按动效偏好展示静态画面') }}</span>
      <template v-else>
        <button type="button" @click="toggle" :disabled="!visible || status === 'loading' || status === 'idle'">
          <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="currentColor">
            <path v-if="playing" d="M4 3h4v14H4zm8 0h4v14h-4z"/>
            <path v-else-if="progress >= 100" d="M3 8a7.3 7.3 0 1 1 .2 5M3 3v5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            <path v-else d="M4 2l14 8-14 8Z"/>
          </svg>{{ $t(label) }}
        </button>
        <input v-if="status === 'ready'" type="range" min="0" max="100" :value="progress" :aria-label="$t('西湖动画进度')"
          :style="{ '--played': progress+'%' }" @input="scrub" />
        <span v-else-if="status === 'failed'" role="alert">{{ $t('动画加载失败') }}</span>
        <span v-else role="status">{{ $t('加载动画中…') }}</span>
      </template>
    </div>
  </div>
</template>

<style scoped>
.demo-controls { color:var(--quiet); font-size:13px; }
.demo-controls button { display:flex; align-items:center; gap:7px; min-width:82px; min-height:44px; font-weight:550; }
button:disabled { opacity:.52; cursor:not-allowed; }
button:enabled:is(:hover,:focus-visible) { color:var(--note); }
input {
  flex:1; min-width:0; height:40px; margin:0 5px;
  appearance:none; cursor:pointer; accent-color:var(--note);
  background:linear-gradient(to right,var(--note) var(--played),var(--rule) var(--played)) center/100% 3px no-repeat;
}
input::-webkit-slider-thumb { appearance:none; width:13px; height:13px; background:var(--note); border-radius:50%; }
</style>
