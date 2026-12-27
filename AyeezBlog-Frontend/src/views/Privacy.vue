<template>
  <div class="privacy-page">
    <div class="privacy-inner page-width">
      <section class="hero">
        <h1 class="hero-title">PRIVACY POLICY</h1>
        <p class="hero-subtitle">{{ $site.displayName }} {{ $t('· 数据使用说明') }}</p>
      </section>
      <section class="section-card">
        <h2 class="section-title">{{ $t('访问与阅读') }}</h2>
        <p v-if="$site.analytics">{{ $t('浏览器使用本地随机标识统计访问人数。文章页另记录单次阅读标识、来源域名、文章和页面可见时长，供站长分析热门内容。') }}</p>
        <p v-else>{{ $t('当前未开启站点访问与阅读统计。') }}</p>
      </section>
      <section class="section-card">
        <h2 class="section-title">{{ $t('个人中心') }}</h2>
        <p>{{ $t('头像、昵称和站内评论会公开展示。使用 GitHub 头像时浏览器会请求 GitHub 的图片服务。个人主页、社交链接、收藏、在线状态和阅读进度记录默认关闭，可以在个人设置中调整。') }}</p>
        <p>{{ $t('私人笔记仅供本人查看。知识库默认在本站检索，单独确认使用 AI 后，问题和匹配片段才会发送到所配置的模型。通行密钥仅保存公钥等验证资料。') }}</p>
      </section>
      <section class="section-card">
        <h2 class="section-title">{{ $t('搜索与模型服务') }}</h2>
        <p>{{ $t('全文搜索在本站处理。启用语义搜索或问答后，提交的问题和匹配的文章片段可能被发送至站长选择的模型服务。请不要输入个人隐私信息。') }}</p>
        <p v-if="$site.comments">{{ $t('评论由 Twikoo 提供。提交评论时，填写的内容及联系方式将发送至该服务。') }}</p>
      </section>
    </div>
  </div>
</template>

<script setup>
// 纯静态页面，无逻辑
</script>

<style scoped>
.privacy-page {
  width: 100%;
  min-height: calc(100vh - 68px);
  padding-block: 20px;
  box-sizing: border-box;
  color: var(--ink);
  display: flex;
  justify-content: center;
  background: var(--paper);
}

.hero {
  padding: 22px 18px;
  border-radius: 16px;
  border: 1px solid var(--rule);
  background: var(--base);
  box-shadow: none;
}

.hero-title {
  margin: 0;
  font-family: var(--mono);
  font-size: 42px;
  line-height: 1.05;
  letter-spacing: 0.06em;
  font-family: var(--serif);
  font-weight: 700;
  color: var(--ink);
}

.hero-subtitle {
  margin: 10px 0 0;
  font-size: 15px;
  color: var(--quiet);
}

.section-card {
  margin-top: 18px;
  padding: 20px 18px;
  border-radius: 16px;
  border: 1px solid var(--rule);
  background: var(--base);
  box-shadow: none;
}

.section-title {
  margin: 0 0 12px;
  font-family: var(--mono);
  font-size: 26px;
  letter-spacing: 0.09em;
  font-family: var(--serif);
  font-weight: 700;
  color: var(--ink);
}

.muted {
  margin: 0;
  line-height: 1.75;
  color: var(--quiet);
}

.muted a,
.section-card a {
  color: var(--note);
  text-decoration: none;
}

.muted a:hover,
.section-card a:hover {
  text-decoration: underline;
}

.section-card code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--wash);
  font-size: 0.9em;
}

.info-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 12px;
}

.info-list li {
  line-height: 1.75;
  color: var(--quiet);
  padding-left: 14px;
  position: relative;
}

.info-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.7em;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--tint);
  box-shadow: none;
}

@media (max-width: 768px) {
  .privacy-page {
    padding-block: 12px;
  }

  .hero-title {
    font-size: 32px;
  }

  .section-card {
    padding: 16px 14px;
  }
}
</style>
