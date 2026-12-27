<script setup>
import MemberToast from './MemberToast.vue'
import { computed, reactive, watch } from 'vue'
import { rememberTheme, settings, saveSettings, theme, useAction } from './member'
const parts = {
  theme: ['明暗主题', { system: '跟随系统', light: '浅色', dark: '深色' }],
  layout: ['文章排列', { three: '三列卡片', two: '两列卡片', list: '列表' }],
  trail: ['鼠标拖尾', { DESIGN: '设计', SKILL: '技术', PRISM: '渐变', OFF: '关闭' }],
  motion: ['界面动画', { full: '标准', reduced: '减少', off: '关闭' }],
  width: ['正文宽度', { 640: '紧凑', 760: '标准', 920: '宽屏' }],
  font: ['正文字体', { system: '系统字体', serif: '宋体', mono: '等宽' }],
  code: ['代码主题', { github: 'GitHub', dracula: 'Dracula', onedark: 'One Dark' }],
  accent: [
    '强调色',
    { default: '站点默认', '#ffda51': '向日葵', '#99e8b5': '薄荷绿', '#a6ceff': '晴空蓝', '#ccbdff': '紫藤' },
  ],
}
const groups = {
  个人主页: {
    public: '公开个人主页',
    social: '公开社交链接',
    favorites: '公开收藏的文章',
    online: '展示最近 5 分钟在线状态',
    follow: '允许其他用户关注',
  },
  阅读记录: { history: '同步阅读进度、历史与阅读时长' },
  站内通知: { news: '新文章和内容更新', updates: '收藏文章更新', interactions: '点赞和回复' },
}
const defaults = {
  layout: 'three',
  trail: localStorage.getItem('xia-home-trail') || 'DESIGN',
  motion: 'full',
  width: '760',
  font: 'system',
  code: 'github',
  accent: 'default',
  size: '17',
  updates: '1',
  interactions: '1',
}
const current = computed(() => ({ ...settings.value, theme: theme.value }))
const values = reactive({ ...defaults, ...current.value })
watch(current, (next, previous) => {
  for (const key of Object.keys(next)) {
    if (String(values[key]) === String(previous[key] ?? defaults[key])) values[key] = next[key]
  }
})
const { busy, error, status, run } = useAction()
function save() {
  const patch = { ...values, size: String(values.size) }
  // 只改字号等其他偏好时，避免把本机主题写回账号。
  if (patch.theme === theme.value) delete patch.theme
  run(async () => {
    await saveSettings(patch)
    if (patch.theme) rememberTheme(patch.theme)
  }, '偏好已保存')
}
</script>
<template>
  <form @submit.prevent="save">
    <fieldset :disabled="busy">
      <section class="panel">
        <h2>{{ $t('外观和排版') }}</h2>
        <div class="pairs">
          <label v-for="([title, options], key) in parts" :key="key"
            >{{ $t(title) }}
            <select v-model="values[key]">
              <option v-for="(name, k) in options" :key="k" :value="k">{{ name === '关闭' ? $t(name, 'Off') : $t(name) }}</option>
            </select>
          </label>
        </div>
        <label
          >{{ $t('正文字号 ·') }} {{ values.size }} px<input type="range" min="14" max="24" v-model="values.size"
        /></label>
        <div
          class="sample"
          :style="{
            fontFamily: values.font === 'system' ? 'system-ui' : 'var(--' + values.font + ')',
            fontSize: values.size + 'px',
            borderColor: values.accent === 'default' ? 'var(--spot)' : values.accent,
          }"
        >
          {{ $t('在代码与生活之间，留下一点思考。') }}
        </div>
        <small>{{ $t('手机上始终单列。减少或关闭动画也会停用拖尾。') }}</small>
      </section>
      <section class="panel" v-for="(group, title) in groups" :key="title">
        <h2>{{ $t(title) }}</h2>
        <label class="line" v-for="(name, key) in group" :key="key"
          >{{ $t(name) }}
          <input
            type="checkbox"
            role="switch"
            v-model="values[key]"
            true-value="1"
            false-value="0"
            :disabled="key !== 'public' && !!group.public && values.public !== '1'"
          />
        </label>
        <small v-if="group.public"
          >{{ $t('公开后，访客可看到用户名、头像、封面、职业、所在城市、简介、技能与加入日期。笔记和邮箱始终私密。') }}</small
        >
        <small v-if="group.history">{{ $t('关闭后停止记录。已有记录可在「我的书架」中清空。') }}</small>
        <small v-if="group.news">{{ $t('安全提醒与站点公告始终保留。') }}</small>
      </section>
      <div class="actions">
        <button class="primary">{{ $t('保存偏好') }}</button>
        <span role="alert" v-if="error">{{ $t(error) }}</span>
      </div>
    </fieldset>
  </form>
  <MemberToast v-model="status" />
</template>
<style scoped>
input[type=range] { accent-color: var(--spot); }
.sample {
  padding: 14px;
  border-left: 3px solid;
  border-radius: 0 10px 10px 0;
  background: var(--wash);
  margin: 12px 0;
}
</style>
