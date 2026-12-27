<script setup>
import { nextTick, reactive, ref, watch } from 'vue'
import { member, center, useAction, applyMemberChange, refreshSiteProfile } from './member'
import MemberToast from './MemberToast.vue'
import AvatarEditor from './AvatarEditor.vue'
const props = defineProps({ admin: Boolean })
const fields = { nickname: '昵称', job: '职业', location: '所在城市', skills: '技能标签（逗号分隔）' }
const limits = { nickname: 40, job: 40, location: 40, skills: 180, bio: 300, link: 240 }
const links = { website: '个人网站', github: 'GitHub', gitee: 'Gitee', juejin: '掘金', bilibili: '哔哩哔哩' }
const saved = () => ({ nickname: member.value?.nickname || '', ...member.value?.details })
const form = reactive(saved())
// 其他页面保存后只替换未编辑的字段，保留本页草稿。
watch(saved, (next, previous) => {
  for (const key of Object.keys(next)) {
    if (form[key] === previous[key]) form[key] = next[key]
  }
})
const { busy, error, status, run } = useAction()
const part = ref('基本信息')
async function save(event) {
  const editor = event.currentTarget
  // 两栏共用一次保存，先显示无效链接所在的分栏再触发浏览器校验。
  if (editor.querySelector('.social-links input:invalid')) {
    part.value = '社交链接'
    await nextTick()
  }
  if (!editor.reportValidity()) return
  run(async () => {
    const { id, nickname, details } = await center('profile', form)
    applyMemberChange(id, { nickname, details })
    if (props.admin) await refreshSiteProfile()
  }, props.admin ? '个人资料已保存，站长介绍已同步' : '个人资料已保存')
}
</script>
<template>
  <section class="panel profile-media settings-group" :aria-label="$t('个人形象')">
    <AvatarEditor kind="cover" />
    <AvatarEditor kind="avatar" />
    <small>{{ $t('图片单独保存。头像和昵称会随站内评论展示，移除头像后显示首字。') }}</small>
  </section>
  <form class="panel profile-fields" novalidate @submit.prevent="save">
    <fieldset :disabled="busy">
      <div class="segments" role="group" :aria-label="$t('编辑资料')">
        <button v-for="name in ['基本信息', '社交链接']" :key="name" type="button"
          :aria-pressed="part === name" @click="part = name">{{ $t(name) }}</button>
      </div>
      <div v-show="part === '基本信息'" class="settings-group" :aria-label="$t('基本信息')">
        <div class="pairs">
          <label v-for="(label, k) in fields" :key="k">
            <span>{{ $t(label) }}</span>
            <small>{{ form[k]?.length || 0 }} / {{ limits[k] }}</small>
            <input
              v-model="form[k]"
              @change="form[k] = form[k].trim()"
              :placeholder="k === 'nickname' ? member.username : ''"
              :maxlength="limits[k]"
            />
          </label>
        </div>
        <label class="bio">
          <span>{{ $t('个人简介', 'Bio') }}</span>
          <small>{{ form.bio?.length || 0 }} / {{ limits.bio }}</small>
          <textarea v-model="form.bio" :maxlength="limits.bio" rows="3" :placeholder="$t('写下你正在研究的事…')"></textarea>
        </label>
        <small>{{ $t('修改昵称不会改变登录用户名') }}</small>
      </div>
      <div v-show="part === '社交链接'" class="settings-group social-links" :aria-label="$t('社交链接')">
        <label v-for="(label, k) in links" :key="k" class="line">
          <span><i :class="k" aria-hidden="true"></i>{{ $t(label) }}</span>
          <input v-model.trim="form[k]" type="url" pattern="https://.+" :maxlength="limits.link" placeholder="https://" />
          <small>{{ form[k]?.length || 0 }} / {{ limits.link }}</small>
        </label>
      </div>
      <p role="alert" v-if="error">{{ $t(error) }}</p>
      <div class="actions profile-save">
        <small v-if="admin">{{ $t('保存后，昵称、简介和技能将公开显示在站长介绍中。') }}</small>
        <button class="primary">{{ busy ? $t('保存中…') : $t('保存资料') }}</button>
      </div>
    </fieldset>
  </form>
  <MemberToast v-model="status" />
</template>

<style scoped>
.workspace .panel.profile-media.settings-group { padding: 0; }
.profile-media > small { padding: 0 20px 16px; }
.profile-fields .pairs { gap: 16px 22px; }
.workspace .profile-fields .pairs label { margin: 0; }
.workspace .profile-fields .pairs input:not([hidden]):not([type=checkbox]) { margin-bottom: 0; }
.workspace .profile-fields .pairs label,
.workspace .profile-fields .bio {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: 8px;
}
.workspace .profile-fields .bio { margin-top: 16px; }
.profile-fields label small {
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  justify-self: end;
}
.pairs input,
.bio textarea { grid-column: 1 / -1; }
.workspace .social-links .line {
  display: grid;
  grid-template-columns: minmax(120px, 24%) minmax(0, 1fr) 9ch;
  padding-block: 10px;
}
.workspace .social-links .line input[type=url]:not([hidden]) { margin: 0; }
.social-links span { display: flex; align-items: center; gap: 10px; }
.social-links i {
  width: 17px;
  height: 17px;
  background: var(--secondary);
  mask: var(--icon, url('@fortawesome/fontawesome-free/svgs/solid/link.svg')) center/contain no-repeat;
}
.website { --icon: url('@fortawesome/fontawesome-free/svgs/solid/globe.svg'); }
.github { --icon: url('@fortawesome/fontawesome-free/svgs/brands/github.svg'); }
.bilibili { --icon: url('@fortawesome/fontawesome-free/svgs/brands/bilibili.svg'); }
@container (max-width: 520px) {
  .profile-media > small { padding: 0 14px 14px; }
  .profile-fields .pairs { grid-template-columns: 1fr; }
  .workspace .social-links .line { grid-template-columns: 1fr auto; }
  .social-links input { grid-column: 1 / -1; grid-row: 2; }
  .profile-save button { width: 100%; }
}
</style>
