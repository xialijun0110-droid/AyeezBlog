<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { motionEnabled } from '@/utils/motion'

defineProps({ eager: Boolean })

const cat = ref(null)
const eyes = ref(null)
const loaded = ref(false)
const line = ref('')
const phrases = ['喵，看到你啦！', '写下你的闪光点！', '给你盖个爪印！', '下一程，加油呀！']
const mouse = window.matchMedia('(min-width: 769px) and (any-hover: hover) and (any-pointer: fine)')
let observer, frame, timer, pointer, next = 0

function speak() {
  line.value = phrases[next]
  next = (next + 1) % phrases.length
}

function hush() {
  clearInterval(timer)
  line.value = ''
}

function rest() {
  if (!pointer) return
  window.removeEventListener('scroll', rest)
  cancelAnimationFrame(frame)
  frame = null
  pointer = null
  eyes.value?.style.removeProperty('opacity')
  hush()
}

function follow() {
  frame = null
  if (!motionEnabled()) return rest()
  const { left, top, width, height } = cat.value.getBoundingClientRect()
  if (!width || !height) return rest()
  const x = (pointer.x - left) / width
  const y = (pointer.y - top) / height
  // 以原图两眼的中点为原点，限制瞳孔在眼白内移动，靠近时平滑回正。
  const dx = x - 792 / 1254
  const dy = y - 340 / 1254
  const distance = Math.max(.18, Math.hypot(dx, dy))
  eyes.value.style.setProperty('--look-x', 27 * dx / distance + 'px')
  eyes.value.style.setProperty('--look-y', 29 * dy / distance + 'px')
  eyes.value.style.opacity = '1'

  // 简历介绍页有覆盖整张海报的链接，按插画范围判断悬停，不拦截链接。
  if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
    if (!line.value) {
      speak()
      timer = setInterval(speak, 3600)
    }
  } else if (line.value) hush()
}

function move(event) {
  if (event.pointerType !== 'mouse' || !loaded.value || !mouse.matches) return
  // 只有眼睛正在跟随鼠标时，下一次滚动才需要复位。
  if (!pointer) window.addEventListener('scroll', rest, { passive: true })
  pointer = { x: event.clientX, y: event.clientY }
  frame ??= requestAnimationFrame(follow)
}

function listen(visible) {
  if (visible && cat.value) {
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('blur', rest)
    document.documentElement.addEventListener('pointerleave', rest)
  } else {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('blur', rest)
    document.documentElement.removeEventListener('pointerleave', rest)
    rest()
  }
}

onMounted(() => {
  if (window.IntersectionObserver) {
    observer = new IntersectionObserver(entries => listen(entries.at(-1).isIntersecting))
    observer.observe(cat.value)
  } else listen(true)
  mouse.addEventListener('change', rest)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  mouse.removeEventListener('change', rest)
  listen(false)
})
</script>

<template>
  <div ref="cat" class="resume-cat" aria-hidden="true">
    <div class="portrait" :class="{ ready: loaded }">
      <img src="@/assets/imgs/resume-cat.webp" width="1254" height="1254" alt=""
        :loading="eager ? 'eager' : 'lazy'" :fetchpriority="eager ? 'high' : 'low'"
        decoding="async" @load="loaded = true">
      <!-- 按原图的笔迹逐行移开纸色遮罩，书写结束后恢复原图纹理。 -->
      <svg class="writing" viewBox="0 0 1254 1254" fill="none" stroke="#fff2dd" stroke-linecap="round" stroke-width="32">
        <path pathLength="1" d="M316 755L705 703" />
        <path pathLength="1" d="M319 797L746 748" />
        <path pathLength="1" d="M333 873L595 839" stroke-width="42" />
        <path pathLength="1" d="M333 921L728 875" />
        <path pathLength="1" d="M346 1000L627 967" />
        <path pathLength="1" d="M350 1045L625 1009" />
      </svg>
      <svg ref="eyes" class="eyes" viewBox="0 0 1254 1254" fill="#fff2dd">
        <path d="M664 349C644 313 668 250 717 243C763 237 777 289 757 334C742 370 696 389 664 349Z" />
        <path d="M819 407C805 362 855 297 902 310C945 322 935 375 901 411C875 441 832 446 819 407Z" />
        <g class="pupils">
          <g v-for="pos in ['translate(711 308)', 'translate(873 372)']" :key="pos" :transform="pos">
            <ellipse rx="21" ry="34" transform="rotate(22)" fill="#211d18" />
            <circle cx="-3" cy="-15" r="5" />
          </g>
        </g>
        <g class="wink" transform="rotate(35 873 372)">
          <ellipse cx="873" cy="372" rx="55" ry="76" fill="#211d18" />
          <path d="M842 382Q871 349 904 380" fill="none" stroke="#fff2dd" stroke-width="12" stroke-linecap="round" />
        </g>
      </svg>
    </div>
    <Transition name="meow">
      <span v-if="line" class="bubble">{{ $t(line) }}</span>
    </Transition>
  </div>
</template>

<style scoped>
.resume-cat { position:relative; width:100%; aspect-ratio:1; pointer-events:none; container-type:inline-size; }
img, .eyes { display:block; width:100%; height:auto; }
.writing { display:none; position:absolute; inset:0; width:100%; }
/* 眼白直接盖住原画的静态瞳孔，只让新瞳孔做过渡，避免出现重影。 */
.eyes { position:absolute; inset:0; opacity:0; }
.pupils { transform:translate(var(--look-x, -26px), var(--look-y, 24px)); transition:transform .09s ease-out; }
.wink { display:none; }
.bubble {
  position:absolute; top:3%; right:86%; white-space:nowrap;
  padding:.46em .9em; color:#211d18; background:#fff6df;
  border:2px solid currentColor; border-radius:1.45em 1.55em 1.25em 1.6em;
  box-shadow:0 2px 0 #211d18; font:650 clamp(12px, 6cqw, 17px)/1.3 system-ui,sans-serif;
  transform:rotate(-4deg); transform-origin:90% 90%;
}
.resume-intro .bubble { top:-18px; right:74%; font-size:clamp(12px, 3.8cqw, 17px); }
.cat-poster .resume-poster .bubble { right:94%; }
.works-grid .bubble {
  top:calc(50% - 42cqh);
  padding:.3em .7em;
  font-size:clamp(10px, 11cqw, 14px);
}
.bubble::after {
  content:''; position:absolute; right:12%; bottom:-.42em; width:.66em; height:.66em;
  background:inherit; border:solid currentColor; border-width:0 2px 2px 0;
  transform:skewX(22deg) rotate(45deg);
}
.meow-enter-active, .meow-leave-active { transition:opacity .16s, transform .22s var(--motion-pop); }
.meow-enter-from, .meow-leave-to { opacity:0; transform:rotate(-9deg) scale(.75); }
/* 只移动图层，保留猫咪命中范围和气泡的定位基准。 */
@media screen and (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"],[data-motion="reduced"]) :is(.works-grid, .cat-poster) .portrait {
    --peek:var(--poster-active, 0);
    position:relative;
    transform-origin:50% 85%;
    transform:translate(calc(var(--tool-x, 0) * 8px), calc(-3% * var(--peek) + var(--tool-y, 0) * 4px))
      rotate(calc(-3deg * var(--peek) + var(--tool-x, 0) * 5deg));
    transition:transform .36s var(--motion-pop), scale .22s var(--motion-out);
    /* 沿纸张右侧分出尾巴，避开下方的签名，在尾根留少量重叠。 */
    &.ready img {
      position:relative;
      clip-path:polygon(0 0,100% 0,100% 43%,90% 43%,85.2% 50%,85.2% 62%,76% 73%,
        78.5% 80.7%,82% 80.7%,88% 77.5%,100% 74%,100% 100%,0 100%);
    }
    &.ready::before {
      content:'';
      position:absolute;
      inset:0;
      background:url('@/assets/imgs/resume-cat.webp') center/contain no-repeat;
      clip-path:polygon(90% 43%,100% 43%,100% 74%,88% 77.5%,82% 80.7%,
        77.5% 80.7%,75% 73%,85.2% 62%,85.2% 50%);
      transform-origin:77% 77%;
      transform:rotate(calc(12deg * var(--peek) + var(--tool-x, 0) * 10deg));
      transition:transform .48s cubic-bezier(.2,1.6,.4,1);
    }
  }
  html:not([data-motion="off"],[data-motion="reduced"]) :is(.works-grid .tile, .cat-poster):active .portrait {
    scale:.96;
    transition-duration:.09s;
  }
  .cat-poster:has(:focus-visible) .portrait { --poster-active:1; }
  html:not([data-motion="off"],[data-motion="reduced"]) .works-grid .art[data-preview] .portrait.ready {
    animation:peek .76s var(--motion-out);
  }
  html:not([data-motion="off"],[data-motion="reduced"]) .works-grid :is(
    .tile:is(:hover,:has(:focus-visible)) .art[data-playing], .art[data-preview]
  ) .portrait.ready .writing {
    display:block;
    & path { stroke-dasharray:1 2; animation:write .2s var(--motion-out) both; }
    & path:nth-child(2) { animation-delay:.12s; }
    & path:nth-child(3) { animation-delay:.24s; }
    & path:nth-child(4) { animation-delay:.36s; }
    & path:nth-child(5) { animation-delay:.48s; }
    & path:nth-child(6) { animation-delay:.6s; }
  }
  @media (hover:hover) and (pointer:fine) {
    html:not([data-motion="off"],[data-motion="reduced"]) :is(
      .works-grid .tile:is(:hover,:has(:focus-visible)) .art[data-playing],
      .cat-poster:is(:hover,:has(:focus-visible))
    ) .portrait.ready {
      --poster-active:1;
      & .eyes { opacity:1; }
      & .wink { display:inline; animation:wink .34s .16s ease-in-out both; }
    }
  }
}
@keyframes peek { 45% { translate:0 -4%; rotate:-3deg; } }
@keyframes write { to { stroke-dashoffset:-1.1; } }
@keyframes wink {
  0%,100% { clip-path:inset(0 0 100%) fill-box; }
  34%,62% { clip-path:inset(0) fill-box; }
}
@media (prefers-reduced-motion:reduce) {
  .eyes, .bubble { display:none; }
}
html:is([data-motion="off"],[data-motion="reduced"]) :is(.eyes,.bubble) { display:none; }
</style>
