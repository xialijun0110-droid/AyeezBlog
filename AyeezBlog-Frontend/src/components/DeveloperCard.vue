<script setup>
import Icon from './ReadingIcon.vue'

defineProps({ brand: String })
</script>

<template>
  <router-link class="card" :to="{ name: 'resume' }" data-no-trail>
    <span class="sheet">
      <span class="brand"><Icon name="code" /><span>{{ brand }}</span></span>
      <svg class="lake" viewBox="0 0 280 120" fill="none" stroke="currentColor" stroke-width="1.5"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <!-- 月影沿用站点日夜色板，切换主题时不必更换插图。 -->
        <circle cx="154" cy="33" r="19" fill="var(--spot)" stroke="none" />
        <path class="moon" d="M164 10a16 16 0 0 0 13 29A21 21 0 0 0 164 10" stroke="none" />
        <path opacity=".55" d="M103 28q6-3 10 3 4-7 11-5m-34 13q5-2 8 2 2-4 7-4M191 24v9m-4-5h8" />
        <path opacity=".6" d="M2 70q16-12 24-10t31 9m19 1c25-2 30-20 47-13 45 18 47-16 71-8s27 14 44 8l40-13" />
        <path d="M55 63V52h22v10m-28-12q15-2 17-8 4 6 17 8l-4 2H53zM58 46v-8h16v8M52 36q10 0 14-9 5 8 14 9l-5 2H57zM66 27V16" />
        <path stroke="var(--note)" stroke-width="2.5" d="M63 41v2m6-2v2m-9 12v2m6-2v2m6-2v2" />
        <path d="M2 80q16 0 30-8c9-5 31-15 42-11s21 14 46 16m-92 2q20-4 27-10m11-1q15-1 26 8M5 81h150m-84 5H29" />
        <path d="M147 81c39-2 48-22 70-22 26 0 28 19 61 20m-111 2h27c9-22 38-22 45 0h35m-105 5h23m46-1h24" />
        <path d="M183 72v5m11-11v6m11-11v5m12-7v5m11-3v5m13 1v6m11-1v5" />
        <g class="boat">
          <path d="M67 96q26 4 57-1l-10 7H79z" fill="currentColor" />
          <path d="M80 96q0-10 10-10h9q10 0 10 10m-20 1q-1-8-5-8m19 7q-1-9-6-10m15 8 18-10" />
          <path d="M88 92h10" stroke="var(--spot)" stroke-width="4" />
        </g>
        <path d="M14 101h23m9-7h9m3 9h10m11 5h19m7-1h11m-30 6h26m27-5h14m40-15h18m-7 9h34m-13-4h35m-7 10h14" opacity=".65" />
        <path d="M139 87h31m-25 5h19m-25 6h9m8 0h20m-26 5h13" stroke="var(--spot)" stroke-width="2.8" />
      </svg>
      <span class="open">{{ $t('个人简历') }} <Icon name="right" /></span>
    </span>
  </router-link>
</template>

<style scoped>
.card {
  position: relative;
  display: block;
  width: clamp(205px, 21vw, 296px);
  border-radius: 13px;
  color: var(--ink);
  text-decoration: none;
  isolation: isolate;
}
.sheet, .card::before { border-radius: inherit; border: 1px solid var(--rule); }
.card::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 2px;
  transform: translate(-4px, 4px) rotate(-4deg);
  background: color-mix(in srgb, var(--spot) 72%, var(--base));
}
.sheet { display: grid; grid-template-columns: minmax(0, 1fr); padding: 14px 18px 12px; background: var(--base); transform: rotate(2deg); }
.brand, .open { display: flex; align-items: center; gap: 8px; min-width: 0; }
.brand { font: 700 16px/1.4 var(--mono); }
.brand svg { flex-shrink: 0; color: var(--note); }
.brand span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lake { display: block; width: 100%; margin: 5px 0 10px; }
.moon { fill: var(--base); opacity: var(--theme-dark); }
.open { padding-top: 10px; justify-content: space-between; border-top: 1px dashed var(--rule); font-size: 14px; font-weight: 600; }
.card:is(:hover, :focus-visible) .open { color: var(--note); }
@media screen and (max-width: 720px) {
  .card { width: 100%; }
  .card::before { transform: translate(-2px, 3px) rotate(-1deg); }
  .sheet { transform: none; grid-template-columns: minmax(0, 1fr) min(52%, 186px); column-gap: 12px; }
  .open { border: 0; justify-content: flex-start; }
  .lake { grid-column: 2; grid-row: 1 / 3; margin: 0; align-self: center; }
}
@media screen and (prefers-reduced-motion: no-preference) {
  html:not([data-motion=off], [data-motion=reduced]) .card {
    & .sheet { transition: transform .3s var(--motion-pop); }
    & .boat { transition: transform .55s var(--motion-out); }
    &:focus-visible .boat { transform: translateX(12px); }
    &:focus-visible .sheet { transform: translateY(-3px); }
    @media (hover: hover) and (pointer: fine) {
      &:hover .boat { transform: translateX(12px); }
      &:hover .sheet { transform: translateY(-3px); }
    }
    &:active .sheet { transform: translateY(1px); }
  }
}
@media print { .card { display: none; } }
</style>
