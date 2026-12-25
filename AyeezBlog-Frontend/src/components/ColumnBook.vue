<script setup>
defineProps({ name: String })
// 按比例生成山脊等高线，专栏标题始终使用真实文字。
const paths = Array.from({length:37}, (_, i) => {
  const points = []
  for (let x = -4; x <= 208; x += 2) {
    const peak = 85 * Math.exp(-Math.abs(x - 126 - 9 * Math.sin(i/5)) / 48)
    const ripple = 5*Math.sin(x/15 + i/7) + 2*Math.sin(x/5 + i/3) + Math.sin(x*4 + i/8)
    const y = 86 + 3.6*i - peak*(1 - i/58) + ripple
    points.push(x + ',' + y.toFixed(1))
  }
  return 'M' + points.join(' ')
})
</script>
<template>
  <div class="scene" aria-hidden="true">
    <div class="book">
      <div class="pages"></div>
      <div class="spine"><img src="/mark.svg" alt="">{{ name }}</div>
      <div class="cover">
        <img src="/mark.svg" alt="">
        <b :class="{ long:name.length>12 }">{{ name }}</b>
        <svg viewBox="0 0 200 154" fill="none" stroke="currentColor" stroke-width=".82">
          <path v-for="d in paths" :key="d" :d="d" />
        </svg>
      </div>
    </div>
  </div>
</template>
<style scoped>
.scene { position:relative; width:1em; height:1.32em; perspective:5em; font-size:clamp(168px,15.6vw,242px); margin:0 auto; }
.scene::before { content:''; position:absolute; height:16%; width:173%; bottom:-5%; left:-48%; border-radius:50%; background:radial-gradient(ellipse,#0008,transparent 69%); transform:rotate(-3deg); filter:blur(4px); }
.book { position:absolute; inset:0; transform-style:preserve-3d; transform:rotateX(-10deg) rotateY(28deg) rotateZ(-4deg); }
.cover,.spine,.pages { position:absolute; inset:0; background-color:#16382e; border-radius:.018em; }
.cover,.spine { overflow:hidden; color:#f8f6e8; border:1px solid #9dbe9f50; background-image:linear-gradient(110deg,#adc8a01f,transparent 50%,#0004),repeating-linear-gradient(85deg,#fff1 0,transparent 1px 3px),repeating-linear-gradient(5deg,#0001 0,transparent 1px 3px); }
.cover { box-shadow:inset .019em 0 .023em #0009, inset .03em 0 .008em #ffffff21, inset 0 -.015em .04em #0005; }
.spine { width:22%; transform-origin:left; transform:rotateY(-90deg) translateX(-100%); background-color:#11261f; box-shadow:inset .01em 0 .03em #000a; writing-mode:vertical-rl; display:flex; align-items:center; padding-top:.95em; gap:1.3em; font-size:.075em; white-space:nowrap; }
.pages { height:16.65%; transform-origin:top; transform:rotateX(90deg) translateY(-100%); border:.012em solid #233e31; background:repeating-linear-gradient(#f4f0db 0,#c1bfa9 1px,#f5f0d6 2px); }
img { display:block; filter:grayscale(1); mix-blend-mode:screen; }
.cover img { width:12%; margin:10% 0 0 14%; }
.spine img { width:62%; }
b { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; overflow:hidden; margin:8% 9% 0 14%; font-size:.154em; line-height:1.15; overflow-wrap:anywhere; letter-spacing:-.03em; }
b.long { font-size:.114em; }
svg { position:absolute; bottom:-3%; left:0; width:100%; color:#a2d7be; }
@media(max-width:650px){.scene{font-size:clamp(105px,31vw,150px)}}
</style>
