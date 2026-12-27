<template>
  <div class="links">
    <div class="links-inner page-width">
      <div class="links-header">
        <div class="links-tagline section-label">LINKS</div>
        <h1 class="links-title-gradient">{{ $t($route.meta.title) }}</h1>
      </div>
      <p class="links-subtitle">{{ $t(`这里是${$site.displayOwner} 的友链小角落，欢迎互相串门。`, `Welcome to ${$site.displayOwner}’s collection of friends’ websites.`) }}</p>
      <p v-if="loadingLinks" class="links-status">{{ $t('友链加载中...') }}</p>
      <p v-else-if="linksError" class="links-status links-status-error">{{ $t(linksError) }}</p>

      <!-- 友链列表（按分组展示） -->
      <div v-for="(group, gIndex) in friendGroups" :key="gIndex" class="links-group">
        <h2 class="group-title">{{ group.class_name }}</h2>
        <p class="group-desc" v-if="group.class_desc">{{ group.class_desc }}</p>

        <div class="links-grid">
          <a v-for="(site, index) in group.link_list" :key="site.link || index" v-reveal class="link-card" :href="site.link"
            target="_blank" rel="noopener">
            <div class="link-card-header">
              <img class="link-avatar" :src="site.avatar" :alt="site.name" @error="useDefaultAvatar(site)" />
              <div class="link-meta">
                <h2 class="link-name">{{ site.name }}</h2>
                <p class="link-descr">
                  {{ site.descr || $t('这个站长有点酷，还没写简介~') }}
                </p>
              </div>
            </div>
          </a>
        </div>
      </div>

      <!-- 友链说明 & 格式 -->
      <div class="links-rules">
        <h2 class="rules-title">{{ $t('想交换友链吗？') }}</h2>
        <p>
          {{ $t('想交换友链的可以在下方') }}
          <span class="highlight">{{ $t('友链评论区') }}</span>
          {{ $t('底下留言哦！') }}
        </p>
        <p class="rules-subtitle">{{ $t('请先确保以下几点：') }}</p>
        <ul>
          <li>
            {{ $t('你已经将') }}
            <span class="highlight">{{ $site.displayName }}</span>
            {{ $t('添加至贵站友链') }}
          </li>
          <li>
            {{ $t('你的网站内容') }}
            <span class="highlight">{{ $t('符合中国大陆法律法规') }}</span>
          </li>
          <li>
            {{ $t('你的网站可以在') }}
            <span class="highlight">{{ $t('1 分钟内加载完成首屏') }}</span>
          </li>
          <li>
            {{ $t('在你的网站里面') }}
            <span class="highlight">{{ $t('加上我的友链') }}</span>
          </li>
        </ul>

        <h3 class="rules-subtitle-strong">{{ $t('我的友链信息：') }}</h3>
        <pre class="links-code">
- name: {{ $site.displayName }}
  link: {{ siteLink }}
  avatar: {{ $site.logo || siteLink + '/mark.svg' }}
  descr: {{ $site.bio }}
        </pre>

        <h3 class="rules-subtitle-strong">{{ $t('你可以按这个格式留言：') }}</h3>
        <pre class="links-code">
{{ $t('- name: //[网站标题]\n  link: //[网站网址]\n  avatar: //[头像链接]\n  descr: //[一句话简介]\n  siteshot:') }}
        </pre>

        <p class="links-tip">
          {{ $t('你的友链会在我看到信息的下次更新加上哦~ 如果发现我遗漏了可以戳戳我~') }}
        </p>
      </div>

      <!-- 友链评论区 -->
      <div class="comment-card">
        <h2 class="comment-title">{{ $t('友链评论区') }}</h2>
        <TwikooEmbed v-if="!loadingLinks" id="tlinkcomment" path="/link" />
      </div>
    </div>
  </div>
</template>

<script>
import TwikooEmbed from '@/components/TwikooEmbed.vue';
import { fetchLinks } from '@/api';
import { reveal } from '@/utils/motion';
import defaultLinkAvatar from '@/assets/imgs/link-avatar-placeholder.png';

export default {
  directives: { reveal },
  components: { TwikooEmbed },
  name: 'Links',
  data() {
    return {
      siteLink: location.origin,
      friendGroups: [],
      loadingLinks: false,
      linksError: ''
    };
  },
  created() {
    this.loadLinks();
  },
  methods: {
    useDefaultAvatar(site) {
      site.avatar = defaultLinkAvatar;
    },
    async loadLinks() {
      this.loadingLinks = true;
      this.linksError = '';
      try {
        const res = await fetchLinks();
        if (res && res.code === 200 && Array.isArray(res.data)) {
          this.friendGroups = res.data.map((group) => ({
            class_name: group.class_name ?? group.className ?? '',
            class_desc: group.class_desc ?? group.classDesc ?? '',
            link_list: Array.isArray(group.link_list ?? group.linkList)
              ? (group.link_list ?? group.linkList).map((site) => ({
                name: site.name ?? '',
                link: site.link ?? '',
                avatar: (typeof site.avatar === 'string' && site.avatar.trim()) || defaultLinkAvatar,
                descr: site.descr ?? ''
              }))
              : []
          }));
        } else {
          this.friendGroups = [];
          this.linksError = '友链数据暂时不可用，请稍后再试。';
        }
      } catch (e) {
        this.friendGroups = [];
        this.linksError = '友链加载失败，请稍后刷新重试。';
        console.error('获取友链列表失败', e);
      } finally {
        this.loadingLinks = false;
      }
    }
  }
};
</script>

<style scoped>
.links {
  padding-block: 20px;
  width: 100%;
  box-sizing: border-box;
  color: var(--ink);
  background: var(--paper);
  display: flex;
  justify-content: center;
}

.links-header {
  font-family: var(--mono);
  margin-bottom: 8px;
}

.links-tagline {
  font-size: 12px;
  letter-spacing: 2px;
  color: var(--quiet);
}

.links-title-gradient {
  font-size: 46px;
  letter-spacing: 6px;
  font-family: var(--serif);
  font-weight: 700;
  color: var(--ink);
}

.links-subtitle {
  margin-bottom: 24px;
  color: var(--quiet);
}

.links-status {
  margin: 0 0 20px;
  color: var(--quiet);
}

.links-status-error {
  color: var(--danger);
}

.links-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  gap: 16px;
  margin-bottom: 32px;
}

.link-card {
  position: relative;
  text-decoration: none;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 16px;
  border-radius: 10px;
  background: linear-gradient(135deg,
      rgba(108, 171, 106, 0.3),
      rgba(42, 184, 73, 0.6));
  border: 2px solid var(--rule);
  box-shadow:
    inset 0 0 10px rgba(255, 255, 255, 0.15),
    0 4px 15px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  overflow: hidden;
  transition: transform .2s var(--motion-pop), border-color .18s, box-shadow .18s;
}

.link-card:is(:hover, :focus-visible) {
  transform: translateY(-2px);
  border-color: var(--note);
  box-shadow: none;
}
.link-card:active { transform: scale(.99); }

.link-card-header {
  display: flex;
  align-items: center;
  gap: 12px;
  /* margin-bottom: 12px; */
}

.link-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--rule);
}

.link-meta {
  overflow-wrap: anywhere;
  overflow: hidden;
}

.link-name {
  color: var(--ink);
  font-size: 1.1rem;
  margin: 0 0 4px 0;
}

.link-descr {
  margin: 0;
  font-size: 0.9rem;
  color: var(--quiet);
  white-space: normal;
  text-overflow: clip;
  overflow: visible;
}

.links-rules {
  margin-top: 24px;
  margin-bottom: 24px;
  padding: 16px 18px;
  background-color: var(--base);
  border-radius: 10px;
  border: 1px solid var(--rule);
  font-size: 0.95rem;
}

.rules-title {
  margin-top: 0;
  margin-bottom: 6px;
  font-size: 1.2rem;
  color: var(--ink);
}

.rules-subtitle {
  margin: 4px 0;
  color: var(--quiet);
}

.rules-subtitle-strong {
  margin: 10px 0 4px;
  font-size: 1.05rem;
  color: var(--ink);
}

.links-rules ul {
  padding-left: 1.2em;
  margin: 8px 0 16px;
}

.links-rules li {
  margin: 4px 0;
}

.highlight {
  color: var(--note);
  font-weight: 600;
}

.links-code {
  background-color: var(--base);
  border-radius: 6px;
  padding: 10px 12px;
  font-family: 'Courier New', monospace;
  font-size: 0.85rem;
  white-space: pre;
  overflow-x: auto;
  border: 1px solid var(--rule);
  margin-bottom: 12px;
}

.links-tip {
  margin-top: 4px;
  color: var(--quiet);
}

.comment-card {
  background-color: var(--base);
  border-radius: 10px;
  padding: 20px;
  box-shadow: none;
  border: 1px solid var(--rule);
  margin-top: 24px;
}

.comment-title {
  margin-top: 0;
  margin-bottom: 10px;
}

#tlinkcomment {
  color: var(--ink);
}
</style>
