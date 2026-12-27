<script setup>
import { computed, onMounted, ref } from 'vue'
import { site, sectionEnabled, studio } from '../studio'
import ShareLink from '@/components/ShareLink.vue'
import { getTwikooEnvId } from '@/utils/twikoo'

const comments = getTwikooEnvId()
const codes = ref(null)
const failed = ref(false)
const selected = ref(null)
const viewer = ref(null)
const author = computed(() => site.displayOwner || site.displayName)
const channels = { wechat: '微信支付', alipay: '支付宝' }
const payments = computed(() => Object.entries(channels)
  .filter(([id]) => codes.value?.[id]?.enabled)
  .map(([id, name]) => ({ id, name, ...codes.value[id] })))

async function load() {
  failed.value = false
  try {
    codes.value = await studio('support-codes')
  } catch {
    failed.value = true
  }
}
function enlarge(payment) {
  selected.value = payment
  viewer.value.showModal()
}
onMounted(load)
</script>

<template>
  <section class="support page-width">
    <header class="intro">
      <span class="section-label">SUPPORT</span>
      <h1>{{ $t('感谢支持') }}</h1>
      <p>{{ site.showcase.supportText }}</p>
      <nav :aria-label="$t('作者与作品')">
        <a v-if="site.github" :href="'https://github.com/' + site.github" title="GitHub" aria-label="GitHub"
          target="_blank" rel="noopener"><i class="github" /></a>
        <router-link to="/archive" :title="$t('文章归档')" :aria-label="$t('文章归档')"><i class="articles" /></router-link>
        <router-link v-if="site.menu.includes('projects')" to="/projects" :title="$t('项目')" :aria-label="$t('项目')"><i class="projects" /></router-link>
        <router-link to="/open-source" :title="$t('我的开源')" :aria-label="$t('我的开源')"><i class="source" /></router-link>
        <router-link v-if="site.menu.includes('about')" to="/about" :title="$t('关于我')" :aria-label="$t('关于我')"><i class="about" /></router-link>
      </nav>
    </header>

    <div class="author">
      <img :src="site.logo || '/mark.svg'" alt="" width="72" height="72">
      <p>{{ $t('我是') }} <strong>{{ author }}</strong>{{ $t('。', '. ') }}{{ site.bio && site.bio !== '技术笔记与开源项目' ? site.bio
        : $t('我喜欢做小工具，也喜欢把开发中遇到的问题和解决办法写下来。这里放着我的技术笔记、开源项目，还有一些生活随笔。', 'I build small tools and write about the problems I run into and how I solve them. Here you’ll find my technical notes, open source projects and occasional journal entries.') }}</p>
    </div>

    <section class="panel">
      <h2>{{ $t('🎉 支持作者') }}</h2>
      <p v-if="payments.length">{{ $t('如果文章或项目对你有帮助，欢迎请我喝杯咖啡。') }}</p>
      <p v-if="failed" role="alert">{{ $t('收款码暂时无法加载。') }}<button type="button" @click="load">{{ $t('重新加载') }}</button></p>
      <p v-else-if="!codes" role="status">{{ $t('正在加载收款码…') }}</p>
      <ul v-else-if="payments.length" class="payments" data-no-trail :aria-label="$t('扫码支持作者')">
        <li v-for="payment in payments" :key="payment.id">
          <button class="code" type="button" :aria-label="$t('查看', 'View ') + $t(payment.name) + $t('收款码原图')" @click="enlarge(payment)">
            <svg :viewBox="payment.viewBox" role="img" :aria-label="$t(payment.name) + $t('收款码')">
              <image :href="payment.image" :width="payment.width" :height="payment.height" />
            </svg>
          </button>
          <a :href="payment.image" :download="$t(payment.name) + $t('收款码.') + (payment.image.startsWith('data:image/png') ? 'png' : 'jpg')"
             :aria-label="$t('保存', 'Save ') + $t(payment.name) + $t('收款码')" :title="$t('保存收款码')">{{ $t(payment.name) }} <i class="download" /></a>
        </li>
      </ul>
      <img v-if="site.showcase.supportImage" class="extra" data-no-trail :src="site.showcase.supportImage" :alt="$t('支持作者')" referrerpolicy="no-referrer">
      <a v-if="site.showcase.supportUrl" :href="site.showcase.supportUrl" target="_blank" rel="noopener noreferrer">
        {{ site.showcase.supportLabel }} ↗
      </a>
      <div class="thanks">
        <h3>{{ $t('💌 感谢每一位支持者') }}</h3>
        <p>{{ $t('谢谢你的阅读、分享和反馈。') }}</p>
        <router-link v-if="comments" to="/comments">{{ $t('给我留言 ↗') }}</router-link>
      </div>
    </section>

    <div class="links">
      <div v-if="sectionEnabled('sharing')"><strong>{{ $t('分享') }} {{ site.displayName }}</strong><ShareLink path="/" /></div>
      <router-link v-if="sectionEnabled('sharing')" to="/archive">{{ $t('挑一篇文章分享') }} <span>{{ $t('浏览文章 ↗') }}</span></router-link>
      <a v-if="site.github" :href="'https://github.com/'+site.github" target="_blank" rel="noopener">{{ $t('在 GitHub 关注我') }} <span>@{{ site.github }} ↗</span></a>
      <router-link to="/open-source">{{ $t('支持开源作者') }} <span>{{ $t('项目仓库 ↗') }}</span></router-link>
    </div>

    <dialog ref="viewer" data-no-trail :aria-label="$t('收款码原图')" @click.self="viewer.close()" @close="selected = null">
      <template v-if="selected">
        <button type="button" :aria-label="$t('关闭原图')" @click="viewer.close()">×</button>
        <img :src="selected.image" :alt="$t(selected.name) + $t('收款码原图')">
      </template>
    </dialog>
  </section>
</template>

<style scoped>
.support { margin-block:32px 52px; overflow-wrap:anywhere; }
.intro { text-align:center; border-bottom:1px dashed var(--rule); padding-bottom:32px; }
h1 { font:700 clamp(42px,6vw,62px)/1.2 'STKaiti','Kaiti SC',var(--serif); margin:clamp(30px,5vw,56px) auto 28px; }
p { margin:0; line-height:1.85; }
.intro p { white-space:pre-wrap; color:var(--quiet); font-size:14px; max-width:470px; margin:auto; }
nav { display:flex; width:fit-content; margin:29px auto 0; padding:0 10px 11px; border-bottom:1px dashed var(--rule); }
nav a { display:grid; place-items:center; width:42px; height:40px; color:var(--quiet); }
nav a:hover,nav a:focus-visible { color:var(--ink); }
@media (hover:hover) and (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .support {
    & i { transition:transform .2s var(--motion-pop); }
    & nav a:is(:hover,:focus-visible) i { transform:translateY(-2px) scale(1.1); }
    & .payments a:is(:hover,:focus-visible) i { transform:translateY(2px); }
    & nav a:active i { transform:scale(.92); }
  }
}
i { display:inline-block; vertical-align:middle; width:20px; height:20px; background:currentColor; mask:var(--icon) center/contain no-repeat; }
.github { --icon:url('@fortawesome/fontawesome-free/svgs/brands/github.svg'); }
.articles { --icon:url('@fortawesome/fontawesome-free/svgs/regular/newspaper.svg'); }
.projects { --icon:url('@fortawesome/fontawesome-free/svgs/solid/code.svg'); }
.source { --icon:url('@fortawesome/fontawesome-free/svgs/solid/code-branch.svg'); }
.about { --icon:url('@fortawesome/fontawesome-free/svgs/regular/user.svg'); }
.author { margin:clamp(32px,5vw,60px) 0 24px; font-size:16px; }
.author img { display:block; border-radius:50%; object-fit:cover; margin-bottom:28px; }
.panel { text-align:center; border:1px dashed var(--rule); border-radius:16px; padding:38px 16px 28px; }
h2 { font-size:clamp(24px,4vw,30px); margin:0 0 12px; }
.payments { display:flex; justify-content:center; flex-wrap:wrap; gap:18px 44px; list-style:none; padding:0; margin:28px auto 0; }
.payments li { width:min(100%,240px); }
.code { width:100%; display:block; padding:6%; background:white; border:0; cursor:zoom-in; }
.code svg { display:block; width:100%; aspect-ratio:1; overflow:hidden; }
.payments a { display:inline-block; padding:9px; text-decoration:none; }
.download { width:13px; height:13px; margin-left:2px; color:var(--quiet); --icon:url('@fortawesome/fontawesome-free/svgs/solid/download.svg'); }
.extra { display:block; max-width:min(100%,260px); margin:16px auto; }
.thanks { margin-top:28px; border-top:1px dashed var(--rule); padding-top:22px; }
h3 { margin:0 0 10px; font-size:20px; }
.thanks p,.links span { font-size:14px; color:var(--quiet); }
.links { margin-top:40px; }
.links > * { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; text-decoration:none; padding:18px 4px; border-bottom:1px dashed var(--rule); gap:10px; }
dialog { border:none; border-radius:12px; padding:0; background:white; }
dialog::backdrop { background:#000a; }
dialog img { display:block; max-width:88vw; max-height:85dvh; object-fit:contain; }
dialog button { position:absolute; right:8px; top:8px; border:none; border-radius:50%; background:#191918cc; color:white; width:36px; height:36px; font-size:24px; }
@media(max-width:600px) {
  .author img { width:52px; height:52px; margin-bottom:16px; }
  .author { font-size:15px; }
  .panel { padding-top:24px; }
}
</style>
