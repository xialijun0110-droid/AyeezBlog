<script setup>
import { useId } from 'vue'
defineProps({ night: Boolean })
const id = useId()
</script>

<template>
  <svg class="lake" :class="{ night }" viewBox="0 0 480 252" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient :id="id+'-sky'" x2="0" y2="1">
        <stop stop-color="var(--sky)"/><stop offset=".62" stop-color="var(--haze)"/><stop offset="1" stop-color="var(--water)"/>
      </linearGradient>
      <g :id="id+'-roof'" fill="var(--inkstone)">
        <path d="M-17 0Q-4 -1 0 -7Q4 -1 17 0L10 3H-10Z M-8 3H8V10H-8Z"/>
        <path d="M-5 5v3m5-3v3m5-3v3" stroke="#ffe6a1" stroke-width="1.5"/>
      </g>
      <path :id="id+'-bridge'" d="M-5 169Q46 168 82 153Q144 126 203 151Q240 167 288 169L292 176H190
        C179 140 110 140 99 176H-5Z" fill="var(--inkstone)" fill-rule="evenodd"/>
    </defs>
    <rect width="480" height="252" :fill="'url(#'+id+'-sky)'"/>
    <g data-moon>
      <circle cx="312" cy="81" r="63" fill="#fff5bf" opacity=".11"/>
      <circle cx="312" cy="81" r="49" fill="#fff5bf" opacity=".19"/>
      <circle cx="312" cy="81" r="36" fill="#fff6cb"/>
    </g>
    <g fill="var(--inkstone)">
      <path opacity=".14" d="M0 71L36 84L46 82L61 92L99 100L136 92L162 98L196 80L208 82L230 78L269 99L300 106L343 93L366 94L412 65L432 63L480 36V174H0Z"/>
      <path opacity=".18" d="M0 113L82 103L156 127L190 107L230 116L256 108L279 112L312 106L331 111L364 103L413 86L480 91V171H0Z"/>
      <path opacity=".33" d="M0 87L46 96L78 111L110 114Q130 130 167 132Q211 132 249 145L292 140L331 126L353 129L385 111L428 102L480 77V169H0Z"/>
      <path opacity=".65" d="M-2 130Q22 107 53 124Q82 116 110 132L146 139L190 152L241 158L279 171H0Z"/>
      <path d="M276 169L310 162L333 151L350 149L354 145L375 144L409 122L425 124L454 105L480 108V171H277Z" opacity=".62"/>
      <path d="M56 124H106L95 117H67Z M81 56V77" stroke="var(--inkstone)" stroke-width="2"/>
      <use v-for="i in 5" :key="i" :href="'#'+id+'-roof'" :transform="'translate(81 '+(63+i*10)+') scale('+(0.7+i*.11)+',1)'"/>
    </g>
    <g data-lines stroke="var(--gold)" stroke-width="1.6">
      <path pathLength="1" d="M0 87L46 96L78 111L110 114Q130 130 167 132Q211 132 249 145L292 140L331 126L353 129L385 111L428 102L480 77"/>
      <path pathLength="1" d="M0 169H480M78 172H283M305 174H480M42 182H97"/>
    </g>
    <g data-arch>
      <use :href="'#'+id+'-bridge'" transform="translate(0 352) scale(1 -1)" opacity=".28"/>
      <use :href="'#'+id+'-bridge'"/>
      <path d="M0 164Q46 163 82 148Q144 121 203 146Q240 162 285 164" stroke="var(--inkstone)" stroke-width="2"/>
      <path d="M-4 168Q46 167 82 152Q144 125 203 150Q240 166 288 168" stroke="var(--gold)" stroke-width="2" pathLength="1"/>
      <path d="M0 160v11m20-12v11m20-13v11m20-16v13m20-20v13m20-20v13m21-18v13m22-14v12m22-11v13m21-8v13m20-8v13m20-5v13m20-8v12m20-10v11" stroke="var(--inkstone)" stroke-width="2.5"/>
    </g>
    <g data-glints stroke="#fff0af">
      <path d="M292 182h42m-34 5h46m-59 6h29m-13 5h27m-5 7h23m-61 9h31m-18 7h21m-32 9h15m7 9h19" stroke-width="2.4"/>
      <path d="M10 180h33m-4 5h100m25-5h44m-21 4h63m-22 7h32m89-10h120m-70 8h81m-78 9h54M20 200h44m28-6h27m-11 8h81m-51 12h22m248 2h41M47 237h104m26-10h69m-51 13h28m123-8h55"/>
    </g>
    <g data-boat fill="var(--inkstone)">
      <path d="M306 209Q346 216 386 207L375 218H316Z M325 210Q331 192 339 197H357L366 210Z"/>
      <path d="M330 210Q336 188 344 210M348 201l4 9m2-9 5 9" stroke="var(--gold)"/>
      <path d="M373 209v-14h-5m-43 12-16-18m23 9-29 21" stroke="var(--inkstone)" stroke-width="2"/>
      <circle cx="321" cy="196" r="3"/><path d="M317 201l8-4 2 14h-10Z"/>
      <rect x="365" y="195" width="6" height="9" rx="2" fill="#ffbd47"/>
      <path d="M311 221h60m-44 4h26m24-3h11" stroke="var(--inkstone)" opacity=".5" stroke-width="2"/>
    </g>
    <g data-birds stroke="var(--inkstone)" stroke-width="2">
      <path d="M157 59q9-2 14 4 4-9 11-11m-3 22q7-3 11 1 1-6 7-9m-7-22q6-2 9 2 1-7 8-9"/>
    </g>
    <g fill="var(--inkstone)">
      <path d="M480 0H407Q416 18 385 50Q416 33 421 10L437 9Q428 39 414 58Q443 35 447 13L480 29Z"/>
      <path d="M392 17q-23 35-24 60 15-18 24-60m12 9q-18 42-17 60 15-24 17-60m17 15q-19 26-23 52 17-19 23-52m28-23q-18 53-17 72 16-21 17-72m15 6q-10 21-9 40 11-17 9-40"/>
      <path d="M0 213Q38 238 81 238L125 252H0Z M473 222L435 249L406 252H480V218Z"/>
      <path d="M12 228q15-32 13-40 6 13-6 40m8 1q16-28 32-31-13 10-26 33m0-3q21-16 53-15-31 6-42 20m384 19q10-23 31-33-15 16-24 33"/>
    </g>
  </svg>
</template>

<style scoped>
.lake {
  --sky:#eba34d; --haze:#ffe4a5; --water:#e1a755; --inkstone:#372d2a; --gold:#ffdf89;
  display:block; width:100%; height:100%;
}
.night { --sky:#182444; --haze:#748eac; --water:#28496b; --inkstone:#101d33; --gold:#ffe1a0; }
[data-lines] path, [data-arch] path[pathLength] { stroke-dasharray:1; }
</style>
