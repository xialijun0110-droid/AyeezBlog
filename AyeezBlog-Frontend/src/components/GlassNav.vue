<script setup>
import { onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { createNavLens } from '../utils/navLens'

const props = defineProps({ disabled: Boolean, pendingLink: HTMLAnchorElement })
const route = useRoute()
const nav = ref(null)
const glass = ref(null)
const hover = matchMedia('(hover: hover)')
let lens, resize, previewLink, frame

// 路由、插槽和焦点在同一帧内可能连续变化，只测量一次最终位置。
function queueAlignment() {
  frame ??= requestAnimationFrame(() => {
    frame = null
    alignMarker()
  })
}

// 只跟随导航的直接子链接，折叠菜单和账号下拉项不参与。
function alignMarker(instant = false) {
  const el = nav.value
  if (!el || !lens) return
  const visibleLink = link => link?.parentElement === el && link.offsetWidth ? link : null
  const link = el.querySelector(':scope > a:focus-visible') ||
    (hover.matches && visibleLink(previewLink)) ||
    visibleLink(props.pendingLink) ||
    el.querySelector(':scope > a:is(.router-link-exact-active, .active, .chosen)')
  if (props.disabled || !link?.offsetWidth) return lens.hide()
  const gap = parseFloat(getComputedStyle(el).columnGap)
  // 网格单元格可能比标签宽。选中层随文字定宽，保留整格的点击范围。
  const label = link.querySelector('[data-nav-label]') || link
  const width = Math.min(link.offsetWidth + gap, label.offsetWidth + 26)
  lens.move(link.offsetLeft + link.offsetWidth / 2, width, instant)
}

function preview(event) {
  // 经过链接间隙时保持上一个目标，进入其他控件或离开导航才归位。
  if (event.target === nav.value) return
  const link = event.target.closest('a')
  const next = event.pointerType !== 'touch' && link?.parentElement === nav.value ? link : null
  if (next === previewLink) return
  previewLink = next
  alignMarker()
}

function endPreview() {
  previewLink = null
  alignMarker()
}

onMounted(() => {
  lens = createNavLens(glass.value)
  resize = new ResizeObserver(() => alignMarker(true))
  // 平板布局通过左右内边距居中，内容宽度不变时也要重新定位。
  resize.observe(nav.value, { box: 'border-box' })
  alignMarker(true)
})
watch(() => route.fullPath, queueAlignment, { flush: 'post' })
onUpdated(queueAlignment)
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  lens.hide()
  resize.disconnect()
})
</script>

<template>
  <nav ref="nav" @pointerover="preview" @pointerleave="endPreview"
    @focusin="queueAlignment" @focusout="queueAlignment">
    <span ref="glass" class="nav-glass" aria-hidden="true" hidden></span>
    <slot />
  </nav>
</template>

<style scoped>
nav {
  position: relative;
  isolation: isolate;
}
/* 玻璃与文字各自独立，切换、按下和吸顶都不挪动链接。 */
.nav-glass {
  position: absolute;
  z-index: -1;
  pointer-events: none;
  top: 50%;
  left: 0;
  height: 38px;
  border-radius: 99px;
  background: linear-gradient(162deg,
      color-mix(in srgb, #ffffffcf, #ffffff21 var(--theme-dark)),
      color-mix(in srgb, #ffffff29, transparent var(--theme-dark)) 60%,
      color-mix(in srgb, #ffffff70, #ffffff08 var(--theme-dark))),
    color-mix(in srgb, var(--spot) calc(21% - .11 * var(--theme-dark)), var(--base) calc(60% - .02 * var(--theme-dark)));
  box-shadow:
    inset 0 1px 1px color-mix(in srgb, #fff, #ffffff45 var(--theme-dark)),
    inset 0 -1px 2px color-mix(in srgb, #8c651524, #ffffff12 var(--theme-dark)),
    0 0 0 1px color-mix(in srgb, #80662a1c, #ffffff14 var(--theme-dark)),
    0 3px 9px -3px color-mix(in srgb, #583d142e, #0006 var(--theme-dark));
  overflow: hidden;
}
.nav-glass::before, .nav-glass::after {
  content: '';
  position: absolute;
}
.nav-glass::before {
  inset: 0;
  background: linear-gradient(115deg, transparent 25%, #fff3 49%, transparent 70%);
}
.nav-glass::after {
  inset: auto 34% 3px;
  height: 2px;
  background: var(--spot);
  border-radius: 2px;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .nav-glass {
    /* 按下只影响 scale，避免点击时把尚未完成的滑动也缩短到 90ms。 */
    transition: translate var(--slide-time) cubic-bezier(.27, .4, .24, 1) -8ms,
      transform var(--slide-time) var(--motion-out) -8ms,
      scale var(--press-time, .24s) var(--motion-pop);
    /* 断点变化时也要取消同一帧焦点更新刚触发的位移。 */
    &[data-instant] { transition-property: scale; }
  }
  html:not([data-motion="off"], [data-motion="reduced"]) nav:has(> a:active) .nav-glass {
    scale: .96 .94;
    --press-time: .09s;
  }
}
</style>
