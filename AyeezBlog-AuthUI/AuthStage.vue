<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mountGalaxy } from './galaxy.js'
import { brandLabel } from './brand.js'

const props = defineProps({ appearance: Object, subtitle: String, title: String, admin: Boolean, signup: Boolean, failure: [String, Boolean] })
const label = computed(() => brandLabel(props.appearance?.name))
const canvas = ref(null)
const panel = ref(null)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let galaxy, shake
function motionEnabled() {
  return !reducedMotion.matches &&
    !['off', 'reduced'].includes(document.documentElement.dataset.motion)
}
onMounted(() => { if (canvas.value) galaxy = mountGalaxy(canvas.value) })
onBeforeUnmount(() => {
  shake?.cancel()
  galaxy?.destroy()
})
watch(() => props.failure, failed => {
  if (!failed || !motionEnabled()) return shake?.cancel()
  // 连续校验失败只播放一次，独立的 translate 不覆盖表单切换的旋转。
  if (shake?.playState === 'running') return
  shake = panel.value?.animate?.([0, -6, 5, -3, 2, 0].map(x => ({
    translate: x + 'px',
    borderColor: x ? 'var(--danger)' : 'var(--field-line)',
  })), 310)
})
function celebrate() {
  shake?.cancel()
  if (!props.appearance) return galaxy?.celebrate()
  if (motionEnabled()) {
    panel.value?.animate?.([{ opacity: 1 }, { opacity: 0, transform: 'scale(.96)' }], {
      duration: 380, delay: 240, easing: 'ease-in',
    })
  }
  return props.appearance.celebrate()
}
defineExpose({ celebrate })
</script>

<template>
  <section class="xia-auth" :class="{ 'account-glass': appearance }">
    <canvas v-if="!appearance" ref="canvas" aria-hidden="true" />
    <div v-if="appearance" class="login-brand">
      <strong>
        <img :src="appearance.logo" :alt="label ? '' : appearance.name" />
        {{ label }}
      </strong>
      <p>{{ appearance.tagline }}</p>
    </div>
    <Transition name="turn" mode="out-in">
      <article :key="signup" ref="panel" class="auth-panel">
        <header>
          <div v-if="appearance" class="glass-mark"><img :src="appearance.logo" alt="" /></div>
          <span v-else>{{ admin ? 'ADMIN' : 'ACCOUNT' }}</span>
          <h1>{{ title }}</h1>
          <p v-if="subtitle">{{ subtitle }}</p>
        </header>
        <slot />
      </article>
    </Transition>
  </section>
</template>

<style scoped>
.xia-auth {
  --field-line: color-mix(in srgb, var(--ink) 22%, transparent);
  --header-height: 64px;
  isolation: isolate;
  overflow-anchor: none;
  position: relative;
  display: grid;
  grid-template-columns: minmax(0,1fr);
  place-items: center;
  min-height: calc(100svh - var(--header-height));
  padding: clamp(18px, 4svh, 50px) 18px clamp(84px, 18svh, 200px);
  perspective: 1400px;
  color: var(--ink);
  font-size: 15px;
  overflow-wrap: anywhere;
  overflow: clip;
}
canvas { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; }
.auth-panel {
  width: min(100%, 440px);
  border-radius: 25px;
  padding: 28px 34px 24px;
  background: linear-gradient(140deg, color-mix(in srgb, var(--ink) 4%, transparent), transparent 38%),
    color-mix(in srgb, var(--base) 79%, transparent);
  border: 1px solid var(--field-line);
  box-shadow: inset 0 1px 0 #ffffff1a, 0 12px 25px #13110c0a, 0 2px 6px #13110c05;
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
}
header { text-align: center; margin: 0 0 30px; }
header span {
  display: inline-block;
  font: 500 12px/1.25 var(--mono);
  letter-spacing: .13em;
  color: var(--ink);
  border: 1px solid var(--field-line);
  border-radius: 18px;
  padding: 4px 14px;
}
h1 { font: 700 clamp(32px, 4vw, 42px)/1.25 var(--serif); margin: 14px 0 0; letter-spacing: .01em; }
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) {
    & .turn-enter-active, & .turn-leave-active {
      transition: transform .21s ease-out, opacity .2s;
      backface-visibility: hidden;
    }
    & .turn-leave-active { transition-timing-function: ease-in; }
    & .turn-leave-to { transform: rotateY(-89deg); opacity: .2; }
    & .turn-enter-from { transform: rotateY(89deg); opacity: .2; }
  }
}
@media (max-width: 600px) {
  .xia-auth { --header-height: 55px; padding-inline: 5%; padding-bottom: 21svh; }
  .auth-panel { padding: 22px 6% 18px; border-radius: 20px; }
  header { margin-bottom: 26px; }
  h1 { font-size: clamp(31px, 9vw, 39px); }
}
@media (min-width: 601px) and (min-height: 701px) and (max-height: 790px) {
  .xia-auth { padding-block: 16px clamp(106px, 15svh, 120px); }
  .auth-panel { padding-block: 20px 14px; }
  header { margin-bottom: 24px; }
  h1 { font-size: 38px; margin-top: 9px; }
}
@media (max-width: 360px), (max-height: 700px) {
  .auth-panel { padding: 18px 16px 14px; }
  header { margin-bottom: 22px; }
  h1 { margin-top: 8px; font-size: 30px; }
  .xia-auth { padding-top: 12px; padding-bottom: 96px; }
}
</style>

<style>
/* 两个入口共用的表单规则限定在登录区域，避免影响登录后的安全中心。 */
.xia-auth fieldset { border: 0; padding: 0; min-width: 0; margin: 0; }
.xia-auth form { display: grid; grid-template-columns: minmax(0,1fr); gap: 18px; }
.xia-auth button { cursor: pointer; font: inherit; }
.xia-auth button:disabled { opacity: .58; cursor: not-allowed; }
.xia-auth svg {
  width: 19px;
  height: 19px;
  stroke: currentColor;
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.65;
}
.xia-auth .cta, .xia-auth .provider {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  height: 48px;
  width: 100%;
  font-size: 16px;
  font-weight: 650;
  border-radius: 12px;
  transition: transform .2s, background-color .2s;
}
.xia-auth .cta {
  background: var(--spot);
  color: var(--spot-ink, #191918);
  border: 0;
  margin-top: 1px;
  font-size: 18px;
}
.xia-auth .cta::after { content: '→'; line-height: 1; font-size: 23px; transition: transform .2s; }
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .xia-auth .cta:hover:enabled::after {
    transform: translateX(4px);
  }
}
html[data-theme-changing] .xia-auth :is(.cta, .provider) { transition-property: transform; }
.xia-auth .provider {
  border: 1px solid var(--field-line);
  background: transparent;
  color: var(--ink);
  margin-top: 16px;
}
.xia-auth .provider:hover:enabled { background: var(--wash); }
.xia-auth .alternate { text-align: center; margin-top: 16px; }
.xia-auth .alternate a, .xia-auth .alternate button {
  color: var(--ink);
  border: none;
  background: none;
  font-weight: 600;
  padding: 0 3px;
  min-height: 44px;
  line-height: 44px;
  display: inline-block;
  text-decoration: underline 2px var(--spot);
  text-underline-offset: 7px;
}
.xia-auth .alternate :is(button,a):hover { color: var(--note); }
.xia-auth [role=alert] { color: var(--danger); margin: 0; font-size: 14px; }
@media (max-height: 700px), (max-width: 400px) {
  .xia-auth form { gap: 15px; }
  .xia-auth .alternate { margin-top: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .xia-auth *, .xia-auth *::after { transition: none !important; animation: none !important; }
}
</style>
