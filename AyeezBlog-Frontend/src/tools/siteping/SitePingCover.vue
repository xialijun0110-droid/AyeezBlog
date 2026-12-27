<script setup>
defineProps({ detail: Boolean })
</script>

<template>
  <div class="tool-poster siteping" :class="{ expanded: detail }" aria-hidden="true" data-no-trail>
    <div v-if="detail" class="slogan">
      {{ $t('圈出问题，') }}<br>
      <span>{{ $t('说清改法。') }}<svg viewBox="0 0 240 17">
        <path fill="currentColor" d="M3 12Q80 -3 229 3C237 4 242 7 235 8Q103 6 8 16Q-3 17 3 12Z" />
      </svg></span>
    </div>
    <svg class="illustration" viewBox="0 0 960 640" focusable="false" fill="#ffefd0"
      stroke="currentColor" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">
      <g transform="rotate(-5 442 328)">
        <rect x="133" y="151" width="636" height="412" rx="49" fill="currentColor" />
        <rect x="121" y="130" width="636" height="412" rx="49" />
        <path fill="#ffbc08" d="M121 224V179Q121 130 170 130H708Q757 130 757 179V224Z" />
        <g fill="currentColor" stroke="none">
          <circle cx="175" cy="178" r="15" />
          <circle cx="223" cy="178" r="15" />
          <circle cx="271" cy="178" r="15" />
        </g>
        <path d="M633 178h71" />
        <!-- 预览图里的雪山与工作台默认的徒步页面相呼应。 -->
        <g stroke-width="10">
          <circle cx="212" cy="303" r="37" fill="#ffbc08" />
          <path fill="currentColor" d="M168 467L289 281Q303 260 317 281L365 357L387 329Q400 313 412 335L471 467Z" />
          <path d="M222 384L289 281Q303 260 317 281L361 351L318 337L293 366L272 351Z" />
          <path d="M343 388L387 329Q400 313 412 335L444 406L398 375L384 392L370 380Z" />
        </g>
        <path stroke-width="26" d="M515 297H697" />
        <path stroke-width="17" d="M511 348H684M511 386H646" />
        <rect x="503" y="427" width="157" height="53" rx="25" stroke-width="10" fill="#ffbc08" />
        <rect class="selection" x="481" y="259" width="245" height="155" rx="8"
          stroke="#2866ed" stroke-width="9" fill="#2866ed" fill-opacity=".16" />
      </g>
      <path stroke-width="13" d="M76 144L42 118M131 102L111 61M803 291L858 271M814 338L852 343" />
      <path fill="#ffbc08" stroke-width="10" d="M822 55Q826 108 879 120Q826 124 811 172Q806 126 756 111Q813 107 822 55Z" />
      <g class="pin">
        <path fill="#2866ed" d="M404 262Q398 250 393 163C386 91 433 36 506 34C573 31 624 79 626 146C628 213 580 261 512 263Q417 269 404 262Z" />
        <path d="M477 119L512 94V204M482 204H542" fill="none" stroke="#fff9e9" stroke-width="29" />
      </g>
      <g class="pointer">
        <path fill="currentColor" d="M626 405L828 473L776 498L848 561L787 623L713 557L683 603Z" />
        <path d="M611 382Q607 366 624 372L837 452Q850 458 834 465L760 483L836 558L777 613L705 535L680 595Q672 609 667 590Z" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.tool-poster.siteping {
  position:absolute; inset:0; container-type:size; display:flex; align-items:center; justify-content:center;
  background:color-mix(in srgb,#b9dafe,#91b9e8 var(--theme-dark)); color:#281f18; gap:5%;
}
.illustration { width:min(90cqw,135cqh); height:90cqh; overflow:visible; pointer-events:none; }
.expanded .illustration { width:min(38cqw,104cqh); height:80cqh; }
.slogan {
  font-size:min(5cqw,15cqh); font-weight:750; letter-spacing:-.035em; line-height:1.24;
  position:relative; left:clamp(0px,60px - 15.5cqw,5cqw);
}
.slogan span { position:relative; }
.slogan svg { position:absolute; width:83%; left:0; bottom:-.27em; }
.selection { opacity:0; transform-origin:481px 259px; }
@media screen and (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"],[data-motion="reduced"]) :is(
    .works-grid .tile:is(:hover,:has(:focus-visible)) .art[data-playing],
    .works-grid .art[data-preview], .expanded:hover, .gallery:has(:focus-visible) .expanded
  ) .illustration {
    /* 指针依次移动到旋转后选框的左上和右下角，框选结束再落下编号。 */
    & .pointer { animation:mark 1.2s ease-in-out; }
    & .selection { animation:select-area 1.2s ease-in-out; }
    & .pin { transform-origin:404px 262px; animation:drop-pin 1.2s ease-out; }
  }
}
@keyframes mark {
  24% { transform:translate(-137px,-126px); }
  58%,74% { transform:translate(121px,7px); }
}
@keyframes select-area {
  0%,24% { opacity:1; transform:scale(0); }
  58%,80% { opacity:1; transform:scale(1); }
  100% { opacity:0; }
}
@keyframes drop-pin {
  14%,58% { scale:0; }
  75% { scale:1.12; }
  85% { scale:.96; }
}
@media (prefers-reduced-motion:no-preference) and (hover:hover) and (pointer:fine) {
  html:not([data-motion="off"],[data-motion="reduced"]) .illustration {
    & .pin {
      transform-origin:404px 262px;
      transform:scale(calc(1 + var(--poster-active, 0) * .09));
      transition:transform .36s var(--motion-pop);
    }
    & .pointer {
      transform:translate(calc(var(--tool-x, 0) * 44px - var(--poster-active, 0) * 26px),
        calc(var(--tool-y, 0) * 36px - var(--poster-active, 0) * 20px));
      transition:transform .26s var(--motion-out);
    }
  }
  :is(.works-grid .tile:is(:hover,:has(:focus-visible)), .expanded:hover, .gallery:has(:focus-visible)) .illustration {
    --poster-active:1;
  }
}
</style>
