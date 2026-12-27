<script setup>
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'
import drawing from '@/assets/imgs/west-lake-desk.webp'
import { motionEnabled } from '@/utils/motion'

const id = useId()
const paint = part => 'url(#' + id + '-' + part + ')'
const paper = '#' + id + '-print'
const desk = ref(null)
const lamp = ref(true)
const hello = ref(false)
const meteor = ref(false)
const steam = ref(false)
const ripples = ref([])
const maxRipples = 12
const initialQuietMs = 650
const scrollQuietMs = 240
let nextRippleId = 0
let observer, helloTimer, steamTimer, resumeTimer, resumeIdle, pauseFrame
let inView = true
let scrolling = false
let firstPlayAt
let layers
let playing

// 在根节点切换属性会让 SVG 中的静态路径、裁切和 use 实例一起重算样式。
// 仅暂停常驻动画，恢复时交还给主题和交互样式，点击产生的水纹独立播放。
function setPlaying(next) {
  if (playing === next) return
  playing = next
  for (const layer of layers) layer.style.animationPlayState = next ? '' : 'paused'
}

function cancelResume() {
  clearTimeout(resumeTimer)
  if (resumeIdle !== undefined) {
    window.cancelIdleCallback(resumeIdle)
    resumeIdle = undefined
  }
}

function play() {
  // 后台标签页的帧回调可能晚于恢复定时器，丢弃过期的暂停请求。
  cancelAnimationFrame(pauseFrame)
  pauseFrame = undefined
  resumeIdle = undefined
  setPlaying(true)
}

function resumeWhenIdle() {
  // 滚动结束后可能还要绘制新进入视口的卡片，优先把这一帧留给正文。
  if (window.requestIdleCallback) resumeIdle = window.requestIdleCallback(play, { timeout: 500 })
  else play()
}

// SVG 位移动画会逐帧触发布局。首屏先画静帧，滚动时停在当前帧。
function syncPlayback() {
  cancelResume()
  if (!inView || document.hidden) {
    scrolling = false
    setPlaying(false)
    meteor.value = false
    if (ripples.value.length) ripples.value = []
    return
  }
  // scroll 监听器可能还会读取页面位置。把暂停写入合并到绘制前，避免同步布局。
  if (pauseFrame === undefined && playing) {
    pauseFrame = requestAnimationFrame(() => {
      pauseFrame = undefined
      setPlaying(false)
    })
  }
  if (scrolling) return
  // 首次加载让出图片解码和首滑的时间，后续只需等滚动惯性结束。
  const delay = Math.max(scrollQuietMs, firstPlayAt - performance.now())
  resumeTimer = setTimeout(resumeWhenIdle, delay)
}

function onScroll() {
  if (scrolling || !inView || document.hidden || !motionEnabled()) return
  // 一次惯性滑动只暂停一次，旧浏览器仍用静默计时器判断结束。
  scrolling = 'onscrollend' in document
  syncPlayback()
}

function onScrollEnd() {
  if (!scrolling) return
  scrolling = false
  syncPlayback()
}

onMounted(() => {
  layers = desk.value.querySelectorAll(
    '.reflection,.stars,.shimmer,.wave,.skiff,.wisp,.caret,.line,.willow,.crossing,.flock,.breath,.nod,.fingers'
  )
  setPlaying(false)
  firstPlayAt = performance.now() + initialQuietMs
  if (window.IntersectionObserver) {
    observer = new IntersectionObserver(entries => {
      inView = entries.at(-1).isIntersecting
      syncPlayback()
    })
    observer.observe(desk.value)
  } else syncPlayback()
  document.addEventListener('visibilitychange', syncPlayback)
  document.addEventListener('scrollend', onScrollEnd)
  window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  observer?.disconnect()
  document.removeEventListener('visibilitychange', syncPlayback)
  document.removeEventListener('scrollend', onScrollEnd)
  window.removeEventListener('scroll', onScroll)
  cancelAnimationFrame(pauseFrame)
  cancelResume()
  clearTimeout(helloTimer)
  clearTimeout(steamTimer)
})

function greet() {
  clearTimeout(helloTimer)
  hello.value = true
  helloTimer = setTimeout(() => { hello.value = false }, 3200)
}

function shoot() {
  if (inView && !document.hidden && motionEnabled()) meteor.value = true
}

function warmCup() {
  clearTimeout(steamTimer)
  steam.value = true
  steamTimer = setTimeout(() => { steam.value = false }, 1700)
}

// 只在点击时计算落点。键盘触发时，涟漪出现在湖面中央。
function ripple(event) {
  // 只限制同时绘制的数量，连点不同落点时让已有水纹自然结束。
  if (!inView || document.hidden || ripples.value.length >= maxRipples || !motionEnabled()) return
  const { left, top, width, height } = desk.value.getBoundingClientRect()
  const x = event.detail ? (event.clientX - left) * 1536 / width : 672
  const y = event.detail ? (event.clientY - top) * 1024 / height : 459
  ripples.value.push({ x, y, id: ++nextRippleId })
}

function clearRipple(drop) {
  ripples.value = ripples.value.filter(item => item !== drop)
}

const stars = [[102,132],[170,201],[252,79],[353,123],[425,57],[537,94],[663,146],[735,48],[801,192],[869,87],[1316,77]]
</script>

<template>
  <div ref="desk" class="lake-desk" :class="{ lit: lamp, hello }" data-no-trail>
    <svg viewBox="0 0 1536 1024" role="img" :aria-label="$t('西湖边写代码的少年，窗外是小船、拱桥和远山')">
      <defs>
        <!-- 所有裁切都沿用同一张原画的坐标。夜色保留书签和柳叶的暖黄，纸色与全站同步。 -->
        <image :id="id" :href="drawing" width="1536" height="1024" fetchpriority="high" />
        <filter :id="id + '-night'" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
          <feColorMatrix values=".18 0 -1.02 0 .938
                                 .01 0 -.85 0 .938
                                -.53 0 -.29 0 .91
                                   0 0 0 1 0" />
        </filter>
        <g :id="id + '-print'">
          <g class="day-ink">
            <use :href="'#' + id" />
            <rect width="1536" height="1024" fill="#faf9f7" style="mix-blend-mode:multiply" />
          </g>
          <use :href="'#' + id" :filter="paint('night')" class="ink-night" />
        </g>
        <radialGradient :id="id + '-halo'">
          <stop stop-color="#ffdd82" stop-opacity=".84"/><stop offset="1" stop-color="#ffc451" stop-opacity="0"/>
        </radialGradient>
        <linearGradient :id="id + '-face'" x1="0" x2=".85" y1=".75" y2=".4">
          <stop stop-color="#ffda98" stop-opacity=".66"/><stop offset="1" stop-color="#ffcd85" stop-opacity="0"/>
        </linearGradient>
        <linearGradient :id="id + '-tail'" x1="0" y1="1" x2="1" y2="0">
          <stop stop-color="#fff3c7"/><stop offset="1" stop-color="#ffe6a1" stop-opacity="0"/>
        </linearGradient>
        <clipPath :id="id + '-sky'">
          <path d="M390 0H863V281L810 288L730 275L646 305L601 301L544 315L457 288L390 302Z"/>
        </clipPath>
        <clipPath :id="id + '-shore'">
          <path d="M0 185H408V291L426 295L456 290L539 318L582 310L603 300L644 280L840 255L930 292L1022 340V413H0ZM1226 290H1380V336H1226Z"/>
        </clipPath>
        <clipPath :id="id + '-boat'">
          <path d="M366 428H556V503H531L410 509L406 487L363 488Z"/>
        </clipPath>
        <clipPath :id="id + '-willow'">
          <path d="M1230 8H1536V467H1390L1381 376L1300 379L1327 321L1350 298L1263 279V124L1230 104Z"/>
        </clipPath>
        <!-- 头部在衣领处转动，肩部在衣服留白处与下半身重叠。 -->
        <clipPath :id="id + '-head'">
          <path d="M854 22H1250L1266 230L1248 311L1275 389L1174 395L1105 428L1020 426L955 370L947 315L863 291Z"/>
        </clipPath>
        <clipPath :id="id + '-shoulder'">
          <path d="M919 655L945 496L1020 428L1106 426L1176 393L1287 375L1370 432L1465 496V668L1328 641L1214 636L1060 602L982 638Z"/>
        </clipPath>
        <clipPath :id="id + '-desk'">
          <path clip-rule="evenodd" d="M0 433H69L99 414L180 338L202 314L215 247H290L309 323L351 337L389 372L397 393L390 430L275 465H152V532L390 515L465 510L727 496L758 538L901 623L979 619L1090 586L1234 623L1460 655L1536 715V1024H0ZM310 612H376V716H310Z"/>
        </clipPath>
        <clipPath :id="id + '-hand'">
          <path d="M616 779L634 717L682 692L735 695L780 737L797 768L765 809L724 798Z"/>
        </clipPath>
        <path :id="id + '-gull'" d="M-19 2Q-11 -4 0 -1Q7 -9 19 -8Q6 -5 2 4Q-8 -1 -19 2Z" fill="currentColor"/>
        <path :id="id + '-curl'" d="M347 710C320 683 371 671 344 637" fill="none" stroke="currentColor" stroke-width="3.7" stroke-linecap="round"/>
      </defs>

      <g class="hills">
        <g class="nightfall">
          <g class="stars" fill="#ffe4a0">
            <circle v-for="([x,y], i) in stars" :key="x" :cx="x" :cy="y" :r="i%3+1.6" />
            <path d="M210 105l3 12 12 3-12 3-3 12-3-12-12-3 12-3ZM780 104l3 14 13 3-13 3-3 14-3-14-13-3 13-3Z"/>
          </g>
          <g v-if="meteor" class="meteor" @animationend="meteor = false" @animationcancel="meteor = false">
            <path d="M-1 -4L166 -57L1 4Z" :fill="paint('tail')"/>
            <circle r="21" :fill="paint('halo')"/>
            <circle r="4.5" fill="#fff7d4"/>
          </g>
        </g>
        <g :clip-path="paint('sky')">
          <circle class="sun" cx="507" cy="256" r="81" fill="#ffce29"/>
          <g class="moon">
            <circle cx="534" cy="186" r="137" :fill="paint('halo')" opacity=".34"/>
            <path d="M556 125A65 65 0 1 0 597 202A56 56 0 0 1 556 125" fill="#ffe6a1"/>
          </g>
        </g>
        <g class="daylight">
          <g class="flock">
            <use :href="'#'+id+'-gull'" x="675" y="214"/>
            <use :href="'#'+id+'-gull'" x="724" y="169"/>
            <use :href="'#'+id+'-gull'" x="794" y="191"/>
          </g>
        </g>
        <use :href="paper" :clip-path="paint('shore')"/>
        <path d="M405 298Q446 285 464 290L538 315Q556 313 588 306" stroke="currentColor" fill="none" stroke-width="2.6"/>
        <g class="nightfall" fill="#ffcf58">
          <circle cx="364" cy="272" r="68" :fill="paint('halo')" opacity=".33"/>
          <path d="M349 248h7v5h-7zm12 0h6v5h-6zm11 0h6v5h-6zm-27 19h7v5h-7zm16 0h6v5h-6zm13 0h7v5h-7zm-28 20h9v6h-9zm14 0h8v6h-8zm13 0h8v6h-8z"/>
        </g>
      </g>

      <g class="lake">
        <g stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" opacity=".78">
          <path d="M22 417h62m-39 8h22m93-5h68m-33 9h24m-16 9h13m174-22h127m-110 5h35m92-5h63m-30 6h25m-18 8h11m-5 8h10m-6 9h5M680 416h87m51 0h115m15 0h43m-90 9h30m-26 10h14m-9 9h5"/>
          <path class="wave" d="M748 418l19 1m-15 6h18m-12 7h12m-8 8h18m-13 8h10m-5 12h7m31-43h18m-22 9h11m-17 6h23m-19 8h9m-18 7h15m-12 12h7"/>
          <path class="wave" d="M135 490l122-2m-59 12h131m-61 11h97m-80 8h35M771 528h82m-58-10h62m-22-9h78m12-13h45"/>
        </g>
        <g class="reflection" stroke-linecap="round" fill="none">
          <path d="M653 418h21m-32 8h45m-54 13h67m-48 12h26m-73 10h63m-44 23h55"/>
          <path class="shimmer" d="M650 433h24m-25 11h37m-44 8h38m-24 5h61m-76 13h57m-39 6h20"/>
        </g>
        <g class="crossing">
          <g class="skiff"><use :href="paper" :clip-path="paint('boat')"/></g>
        </g>
        <g v-for="drop in ripples" :key="drop.id" class="ripple" fill="none"
          @animationend="clearRipple(drop)" @animationcancel="clearRipple(drop)">
          <ellipse :cx="drop.x" :cy="drop.y" rx="65" ry="13" stroke="currentColor" stroke-width="2.5"/>
          <ellipse :cx="drop.x" :cy="drop.y" rx="48" ry="9" class="glints" stroke-width="5" stroke-dasharray="34 18 15 32"/>
        </g>
      </g>
      <g class="writer">
        <g class="breath">
          <g class="nod">
            <use :href="paper" :clip-path="paint('head')"/>
            <g class="ink-night">
              <!-- 夜色里保留黑发轮廓，让屏幕的暖光落在眼镜和脸颊上。 -->
              <path fill="#202124" d="M901 228Q943 121 1052 102Q1098 62 1121 104C1181 63 1288 165 1220 236L1214 318Q1170 319 1148 300L1087 248Q1050 211 1031 269L975 248L946 260L922 239L924 263Z"/>
              <path fill="none" stroke="#bab7b0" stroke-width="2.7" stroke-linecap="round" d="M925 219Q973 187 1005 135M990 152Q985 188 1041 218M1020 125Q1042 162 1101 159M1075 182Q1095 202 1151 204M1153 126Q1190 153 1185 190M1165 240Q1197 263 1208 303"/>
              <path :fill="paint('face')" d="M963 285L1037 258Q1044 227 1071 243L1108 316L1127 375L1082 369L1036 411L1022 405L983 346Z"/>
            </g>
          </g>
          <use :href="paper" :clip-path="paint('shoulder')"/>
        </g>
        <use :href="paper" :clip-path="paint('desk')"/>
        <path class="ink-night" fill="#242528" d="M1106 973Q1137 781 1218 772L1483 725Q1513 718 1496 769L1463 894L1438 906L1472 815Q1461 785 1445 822L1416 918L1210 957L1226 867Q1221 839 1199 866L1168 965Z"/>

        <!-- 以屏幕的透视画一层终端，避开键盘和双手。 -->
        <path fill="#121210" d="M402 534Q399 521 416 522L703 509Q716 507 719 522L776 701L764 717L730 701L678 700L631 754L479 777Z"/>
        <g transform="matrix(1 -.064 .295 1 435 545)" font-family="monospace" fill="#ffda51">
          <!-- 将等宽字符连同光标按步揭开，保留屏幕原有的透视。 -->
          <g class="message">
            <clipPath :id="id + '-typing'">
              <rect class="typing" x="6" y="78" width="228" height="44"/>
            </clipPath>
            <text x="6" y="112" font-size="31" font-weight="bold" textLength="228" lengthAdjust="spacingAndGlyphs"
              :clip-path="paint('typing')">Hello, World!</text>
            <path class="typing" d="M237 86V116" stroke="#fff" stroke-width="4"/>
          </g>
          <g class="code" stroke-linecap="round" stroke-width="8" fill="none">
            <path stroke="#ffcf26" d="M4 3H35M34 21H90M53 38H77M35 72H83M54 89H80"/>
            <path stroke="#f1f1ea" d="M51 3H120M93 38H180M53 55H126M87 89H126M55 107H158"/>
            <path stroke="#f1f1ea" stroke-width="3" stroke-dasharray="10 8" d="M11 19V199"/>
            <path class="line" stroke="#ffd735" d="M34 139H94"/>
            <path class="line second" stroke="#ffcf26" d="M52 156H73M52 173H104"/>
            <path class="line third" stroke="#fff" d="M87 156H175M51 190H119"/>
            <path class="caret" stroke="#fff" stroke-width="5" d="M132 182V196"/>
          </g>
        </g>
        <g class="fingers"><use :href="paper" :clip-path="paint('hand')"/></g>

        <g class="lamp-glow">
          <ellipse cx="380" cy="620" rx="172" ry="260" transform="rotate(-21 380 620)" :fill="paint('halo')" opacity=".33"/>
          <ellipse cx="355" cy="790" rx="295" ry="108" :fill="paint('halo')" opacity=".55"/>
          <circle cx="327" cy="425" r="119" :fill="paint('halo')" opacity=".52"/>
        </g>
        <ellipse class="bulb" cx="320" cy="418" rx="73" ry="12" transform="rotate(-23 320 418)"/>
        <g class="vapor" :class="{ warm: steam }">
          <g class="wisp">
            <use :href="'#'+id+'-curl'"/>
            <use :href="'#'+id+'-curl'" class="burst" x="14" y="-9"/>
          </g>
          <g class="wisp">
            <use :href="'#'+id+'-curl'" x="-11" y="1"/>
            <use :href="'#'+id+'-curl'" class="burst" x="5" y="-5"/>
          </g>
        </g>
      </g>
      <g class="willow"><use :href="paper" :clip-path="paint('willow')"/></g>
    </svg>
    <button type="button" class="moon-switch" :aria-label="$t('轻点月亮，划过一颗流星')" @click="shoot"/>
    <button type="button" class="light-switch" :aria-label="$t('书桌台灯')" :aria-pressed="lamp" @click="lamp = !lamp"/>
    <button type="button" class="water" :aria-label="$t('轻点湖面泛起涟漪')" @click="ripple"/>
    <button type="button" class="cup" :aria-label="$t('让咖啡冒热气')" @click="warmCup"/>
    <button type="button" class="laptop" :aria-label="$t('在电脑上显示 Hello, World!')" @click="greet"/>
  </div>
</template>

<style scoped>
.lake-desk { position:relative; color:var(--ink); aspect-ratio:3/2; min-width:0; contain:layout paint; }
svg { display:block; width:100%; height:auto; pointer-events:none; }
button {
  position:absolute; padding:0; min-width:34px; min-height:34px;
  border:none; border-radius:16%; background:transparent; touch-action:manipulation;
  -webkit-tap-highlight-color:transparent;
}
.moon-switch { display:none; left:34.7%; top:18%; translate:-50% -50%; width:11%; height:17%; border-radius:50%; }
.light-switch { left:13%; top:30%; width:13%; height:14%; }
.water { display:none; left:26%; bottom:51%; width:35%; height:9%; min-height:24px; }
.cup { left:19%; top:70%; width:9%; height:12%; }
.laptop { left:29%; top:50%; width:19%; height:20%; }
/* 仅在主题切换过程中叠印两层，日常播放时只绘制当前纸色。 */
html.dark:not([data-theme-changing]) .day-ink,
html:not(.dark, [data-theme-changing]) .ink-night { display:none; }
.ink-night { opacity:var(--theme-dark); }
.nightfall, .moon, .lamp-glow, .meteor { opacity:0; }
.moon { transform:translateY(150px); }
.bulb { fill:#59472b; }
.lit .bulb { fill:#ffdc4e; }
.lit .lamp-glow { opacity:.3; }
.reflection, .glints { stroke:#ffcc25; }
.reflection { stroke-width:3.5; }
html.dark .lake-desk {
  & .nightfall, & .moon, &.lit .lamp-glow { opacity:1; }
  & .moon { transform:translateY(0); }
  & .daylight, & .sun { opacity:0; }
  & .sun { transform:translateY(149px); }
  & .reflection, & .glints { stroke:#ffeab0; }
  & .reflection { transform:translateX(26px); }
  &.lit .bulb { fill:#fff0b6; }
}
.vapor { opacity:.68; }
.burst { opacity:0; }
.warm .burst { opacity:1; }
.hello .code, .message { opacity:0; }
.hello .message { opacity:1; }
.ripple { transform-box:fill-box; transform-origin:center; opacity:0; }

/* 主题色跟随全站，日月、窗灯在同一位置连续反向过渡，无需重建场景。 */
@media screen and (prefers-reduced-motion:no-preference) {
  html.dark:not([data-motion="off"],[data-motion="reduced"]) .lake-desk {
    & .moon-switch { display:block; }
    & .meteor { animation:shoot .85s ease-in-out both; }
  }
  html:not([data-motion="off"],[data-motion="reduced"]) .lake-desk {
    & .water { display:block; }
    & .sun, & .moon { transition:transform .64s cubic-bezier(.35,.08,.2,1), opacity .44s ease; }
    & .nightfall, & .daylight { transition:opacity .48s ease; }
    & .reflection { transition:stroke .46s, transform .64s ease-in-out; animation:glint 2.4s ease-in-out infinite alternate; }
    & .bulb { transition:fill .28s ease-out; }
    & .lamp-glow { transition:opacity .46s ease-in-out; }
    & .code, & .message { transition:opacity .16s ease-out; }
    &.hello .typing { animation:type .84s steps(13) .16s backwards; }
    & .burst { transition:opacity .38s ease-out; }
    & .warm .burst { transition-duration:.16s; }
    & .stars { animation:glint 5s ease-in-out infinite alternate; }
    & .shimmer, & .wave { animation:drift 3.7s ease-in-out infinite alternate; }
    & .wave:last-child { animation-delay:-2s; }
    & .skiff { animation:bob 3.8s ease-in-out infinite; }
    & .wisp { animation:rise 3.6s ease-in-out infinite; }
    & .wisp:nth-child(2) { animation-delay:-1.8s; }
    & .caret { animation:blink 1.2s ease-in-out infinite; }
    & .line { transform-box:fill-box; transform-origin:left; animation:write 8s linear infinite backwards; }
    & .second { animation-delay:.6s; }
    & .third { animation-delay:1.2s; }
    & .willow { transform-origin:1490px 15px; animation:sway 6.3s ease-in-out infinite alternate; }
    & .ripple { animation:rings 1.22s ease-out both; }
    @media (min-width:741px) {
      & .crossing { animation:row 63s -21s linear infinite; }
      & .flock { animation:fly 26s -9s linear infinite; }
      & .breath { animation:breathe 4.8s ease-in-out infinite; }
      & .nod { transform-origin:1130px 405px; animation:read 13s ease-in-out infinite; }
      & .fingers { transform-origin:746px 780px; animation:tap 3.4s ease-in-out infinite; }
    }
    &.hello .code * { animation-play-state:paused; }
  }
  html.dark .lake-desk .flock, html:not(.dark) .lake-desk .stars { animation-play-state:paused; }
}
@keyframes shoot {
  from { transform:translate(726px,25px); opacity:0; }
  18%, 68% { opacity:1; }
  to { transform:translate(238px,193px); opacity:0; }
}
@keyframes type { from { transform:translateX(-228px); } }
@keyframes glint { to { opacity:.52; } }
@keyframes drift { from { transform:translateX(-8px); } to { transform:translateX(12px); opacity:.48; } }
@keyframes bob { 50% { transform:translateY(3px); } }
@keyframes row {
  from { transform:translateX(-222px); opacity:0; }
  9%, 90% { opacity:1; }
  to { transform:translateX(444px); opacity:0; }
}
@keyframes fly {
  from { transform:translate(-285px, -58px); opacity:0; }
  15%, 65% { opacity:1; }
  to { transform:translate(145px, -144px); opacity:0; }
}
@keyframes rise {
  from { opacity:0; transform:translate(2px,5px); }
  32% { opacity:1; }
  to { opacity:0; transform:translate(-11px,-48px); }
}
@keyframes sway { from { transform:rotate(-1deg); } to { transform:rotate(1.8deg); } }
@keyframes breathe { 50% { transform:translateY(-2px); } }
@keyframes read { 16%, 34%, 85% { transform:none; } 25% { transform:rotate(-1.6deg); } 90% { transform:rotate(-.8deg); } }
@keyframes tap { 9%, 23%, 34%, 72%, 83% { transform:rotate(2.2deg); } 0%, 16%, 28%, 42%, 64%, 78%, 90% { transform:none; } }
@keyframes write {
  0%, 100% { transform:scaleX(0); opacity:0; }
  8%, 78% { transform:scaleX(1); opacity:1; }
  92% { transform:scaleX(1); opacity:0; }
}
@keyframes blink { 0%, 34%, 100% { opacity:1; } 56%, 78% { opacity:.08; } }
@keyframes rings { from { transform:scale(.08); opacity:0; } 9% { opacity:.8; } to { transform:scale(1); opacity:0; } }
</style>
