<script setup>
import { defineAsyncComponent, useId } from 'vue'
import skillsArt from '@/assets/imgs/ai-skills-drawer.webp'
import labArt from '@/assets/imgs/fault-lab-debug.webp'

const SitePingCover = defineAsyncComponent(() => import('./siteping/SitePingCover.vue'))
defineProps({ kind: String, detail: Boolean })
const id = useId()
const source = '#' + id
const clip = name => `url(#${id}-${name})`
</script>

<template>
  <SitePingCover v-if="kind === 'siteping'" :detail="detail" />
  <div v-else class="tool-poster" :class="[kind, { expanded: detail }]" aria-hidden="true" data-no-trail>
    <div v-if="detail || kind === 'fault-lab'" class="slogan">
      {{ kind === 'ai-skills' ? $t('整理技能，') : $t('找出问题，') }}<br>
      <span>{{ kind === 'ai-skills' ? $t('随时复用。') : $t('亲手修好。') }}<svg viewBox="0 0 240 17">
        <path fill="currentColor" d="M3 12Q80 -3 229 3C237 4 242 7 235 8Q103 6 8 16Q-3 17 3 12Z" />
      </svg></span>
    </div>
    <!-- 按原图的 960 × 640 坐标分层，复用同一张插画。纸张底端藏在抽屉前沿后面。 -->
    <svg class="illustration" viewBox="0 0 960 640" focusable="false">
      <defs>
        <image :id="id" :href="kind === 'ai-skills' ? skillsArt : labArt" width="960" height="640" />
      </defs>
      <template v-if="kind === 'ai-skills'">
        <defs>
          <clipPath :id="id + '-drawer'">
            <path d="M94 356H170L217 325L241 355Q250 338 274 341Q287 317 319 321Q328 298 355 302L446 309Q452 288 476 293L529 295Q548 295 550 319L656 328Q690 329 684 371L741 335L766 287L849 289V640H94Z" />
          </clipPath>
          <clipPath :id="id + '-spark'"><path d="M175 0H317V91L177 109ZM646 0H806V117L646 97Z" /></clipPath>
        </defs>
        <path fill="#291e16" d="M164 365L222 328L767 295L814 320L590 451Z" />
        <g fill="#ffefd0" stroke="#291e16" stroke-width="10" stroke-linejoin="round">
          <g class="sheet left">
            <path d="M260 389L148 209Q131 179 164 168L191 158Q185 135 207 128L249 112Q267 104 281 126L342 103Q361 96 372 126L425 381Z" />
            <path d="M206 213L301 179M229 249L304 222M245 286L311 262" stroke-width="17" stroke-linecap="round" />
          </g>
          <g class="sheet right">
            <path d="M488 373L570 146Q580 105 625 122L674 135Q688 110 705 116L754 130Q779 136 770 162L796 170Q827 180 812 211L713 393Z" />
            <circle cx="720" cy="203" r="30" fill="#ffb900" stroke-width="5" />
            <path d="M571 279L644 207Q651 200 655 209L682 267L704 251Q713 244 717 256L739 312Z" stroke-width="8" />
            <path fill="#291e16" stroke="none" d="M568 280L601 249L633 240L642 254L655 244L681 265L677 278L708 269L733 289L740 314Z" />
          </g>
          <g class="sheet code">
            <path d="M364 364L323 100Q319 68 351 67L391 65Q394 32 416 31L493 28Q514 27 522 59L561 57Q594 56 589 92Q571 203 521 367Z" />
            <path class="brackets" pathLength="1" d="M417 143L369 175L416 217M481 116L441 238M505 142L548 175L497 217" fill="none" stroke-width="19" stroke-linecap="round" />
          </g>
        </g>
        <use class="drawer" :href="source" :clip-path="clip('drawer')" />
        <use class="spark" :href="source" :clip-path="clip('spark')" />
      </template>
      <template v-else>
        <defs>
          <clipPath :id="id + '-monitor'">
            <path d="M0 0H625L637 125L674 183Q573 178 514 257L488 349Q491 476 652 491L696 480V640H0V428H158L190 248V120H0Z" />
          </clipPath>
          <clipPath :id="id + '-lens'">
            <path d="M494 349C490 260 551 183 642 180C732 175 798 256 798 346L897 599L828 639L697 481Q590 534 522 440Q494 402 494 349Z" />
            <path d="M740 395L891 552L891 627H811L688 476Z" />
          </clipPath>
          <clipPath :id="id + '-bolt'"><path d="M630 0H847V180H684L634 103Z" /></clipPath>
        </defs>
        <!-- 扳手柄伸到显示器后面，转动时保持外壳边缘不动。 -->
        <path class="wrench" fill="#fff0d1" stroke="#241b15" stroke-width="12" stroke-linejoin="round"
          d="M190 429L101 308Q48 304 41 255Q37 225 66 199L91 244L133 227L108 167Q152 164 172 201Q193 240 155 278L226 417Z" />
        <use :href="source" :clip-path="clip('monitor')" />
        <!-- 补全镜片后被遮住的屏幕，波形在镜片下方通过。 -->
        <path fill="#ffb900" stroke="#241b15" stroke-width="7" d="M606 141Q673 136 678 211L693 488L535 495" />
        <path fill="#fff0d1" stroke="#241b15" stroke-width="7" d="M291 326C290 212 296 190 365 182Q461 171 574 172Q632 169 638 224L649 401Q652 458 603 461Q452 479 348 473C293 469 293 442 291 326Z" />
        <path fill="#281d17" d="M301 330C299 228 306 206 364 198Q453 185 571 185Q619 182 623 222L635 403Q638 445 600 447Q459 461 347 456Q299 455 301 330Z" />
        <g class="signal" fill="none" stroke="#ffba00" stroke-width="17" stroke-linejoin="round">
          <path :id="id + '-pulse'" pathLength="1" d="M303 350L349 349L365 292L387 407L417 232L444 391L468 309L478 342H570" />
          <use class="scan" :href="source + '-pulse'" stroke="#fff4bb" stroke-dasharray=".2 1" />
        </g>
        <use class="lens" :href="source" :clip-path="clip('lens')" />
        <use class="bolt" :href="source" :clip-path="clip('bolt')" />
      </template>
    </svg>
  </div>
</template>

<style scoped>
.tool-poster {
  position:absolute; inset:0; container-type:size; display:flex;
  align-items:center; justify-content:center; gap:5%; color:#211d18;
  background:color-mix(in srgb,#ffc4a5,#efa180 var(--theme-dark));
}
.ai-skills { gap:7%; background:color-mix(in srgb,#bde6d8,#9bcfbd var(--theme-dark)); }
.slogan { font-size:min(6.55cqw,18cqh); font-weight:750; letter-spacing:-.035em; line-height:1.24; }
span { position:relative; }
.slogan svg { position:absolute; width:83%; left:0; bottom:-.27em; }
.illustration { width:min(51cqw,106cqh); height:88cqh; overflow:visible; pointer-events:none; }
.ai-skills .illustration { width:min(83cqw,132cqh); height:90cqh; }
.expanded .illustration { width:min(38cqw,104cqh); height:80cqh; }
.expanded .slogan {
  font-size:min(5cqw,15cqh);
  /* 窄屏给左侧轮播按钮留出间距，不改变按钮和插画的位置。 */
  position:relative;
  left:clamp(0px, 60px - 15.5cqw, 5cqw);
}
.slogan:lang(en) { font-size:min(5.45cqw,16cqh); white-space:nowrap; }
.expanded .slogan:lang(en) { font-size:min(4.1cqw,14cqh); }
.scan { opacity:0; }
@media screen and (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"],[data-motion="reduced"]) :is(.works-grid, .tool-poster.expanded) .illustration {
    --open:var(--poster-active, 0);
    transform:translate(calc(var(--tool-x, 0) * 8px), calc(var(--tool-y, 0) * 5px));
    transition:transform .32s var(--motion-out), scale .22s var(--motion-out);
    & .sheet {
      transform-origin:450px 370px;
      transition:transform .4s var(--motion-pop);
    }
    & .left { transform:translateY(calc(-38px * var(--open))) rotate(calc(-6deg * var(--open))); }
    & .right {
      transform:translateY(calc(-36px * var(--open))) rotate(calc(6deg * var(--open)));
      transition-delay:calc(45ms * var(--open));
    }
    & .code {
      translate:calc(var(--tool-x, 0) * 24px) 0;
      transform:translateY(calc(-30px * var(--open)));
      transition:translate .32s var(--motion-out), transform .4s var(--motion-pop) calc(80ms * var(--open));
    }
    & .lens {
      transform-origin:642px 342px;
      transform:translate(calc(-32px * var(--open) + var(--tool-x, 0) * 48px),calc(-15px * var(--open) + var(--tool-y, 0) * 46px)) rotate(calc(-5deg * var(--open)));
      transition:transform .4s var(--motion-out);
    }
    & .signal {
      transform-origin:400px 346px;
      transform:scaleY(calc(1 + var(--open) * .15));
      transition:transform .35s var(--motion-pop);
    }
    & .wrench { transform-origin:175px 375px; }
  }
  html:not([data-motion="off"],[data-motion="reduced"]) :is(.works-grid .tile, .tool-poster.expanded):active .illustration {
    scale:.97;
    transition-duration:.09s;
  }
  .gallery:has(:focus-visible) .expanded .illustration { --poster-active:1; }
  @media (hover:hover) and (pointer:fine) {
    .tool-poster.expanded:hover .illustration { --poster-active:1; }
  }
  html:not([data-motion="off"],[data-motion="reduced"]) .works-grid .art[data-preview] .sheet {
    animation:lift .74s var(--motion-out);
    &.right { animation-delay:.05s; }
    &.code { animation-delay:.1s; }
  }
  html:not([data-motion="off"],[data-motion="reduced"]) :is(
    .works-grid .tile:is(:hover,:has(:focus-visible)) .art[data-playing],
    .works-grid .art[data-preview], .tool-poster.expanded:hover, .gallery:has(:focus-visible) .expanded
  ) .illustration {
    & .drawer { animation:pull .64s var(--motion-out); }
    & .brackets { stroke-dasharray:1; animation:draw .48s .1s ease-out backwards; }
    & .spark { animation:twinkle .5s .08s ease-out; }
    & .signal { animation:beat .86s ease-in-out 2; }
    & .scan { animation:sweep .86s ease-in-out 2; }
    & .wrench { animation:repair .86s var(--motion-out); }
    & .bolt { animation:twinkle .36s ease-out; }
  }
}
@keyframes lift { 45% { translate:0 -34px; } }
@keyframes pull { 40% { translate:0 15px; } }
@keyframes draw { from { stroke-dashoffset:1; } }
@keyframes repair {
  30% { transform:rotate(-12deg); }
  55% { transform:rotate(3deg); }
  75% { transform:rotate(-6deg); }
}
@keyframes beat {
  28% { scale:1 .85; }
  48% { scale:1 1.08; }
  65% { scale:1 .96; }
}
@keyframes sweep {
  from { stroke-dashoffset:.2; }
  25%,75% { opacity:1; }
  to { stroke-dashoffset:-1; }
}
@keyframes twinkle {
  45% { transform:translateY(-10px); filter:brightness(1.4) drop-shadow(0 0 12px #fff4ad); }
}
</style>
