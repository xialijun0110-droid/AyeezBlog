<script setup>
import { ref } from 'vue'
import ToolIcon from '../ToolIcon.vue'
import SkillBadge from './SkillBadge.vue'
import SkillDialog from './SkillDialog.vue'
import SkillMenu from './SkillMenu.vue'
import MarkdownPreview from './MarkdownPreview.vue'
import { contentOf, downloadSkill } from './workshop.js'
import { base } from './library.js'

const props = defineProps({ cloud: Boolean, skill: Object, source: String, favorite: Boolean })
const emit = defineEmits(['copy', 'favorite', 'remove', 'notify'])
const tab = ref('使用说明')
const confirmDelete = ref(false)
const tabs = props.skill.private ? ['使用说明', 'SKILL.md', '版本记录'] : ['使用说明', '效果示例', 'SKILL.md', '版本记录']
const examples = [['输入示例', 'input', 'file-text'], ['预期输出', 'output', 'sparkles']]

function download(format) {
  try {
    downloadSkill(props.skill, format)
  } catch {
    emit('notify', '无法下载，请检查文件内容或浏览器设置。')
  }
}
</script>

<template>
  <section class="overview">
    <div class="row">
      <div class="identity">
        <SkillBadge :id="skill.id" big /><div><h1>{{ skill.name }}</h1><small>{{ skill.github?.slug ?? skill.id }}</small></div>
      </div>
      <div class="actions">
        <button class="btn" :class="{ chosen: favorite }" :aria-pressed="favorite" @click="$emit('favorite', skill.id)">
          <ToolIcon :n="favorite ? 'saved' : 'bookmark'" />{{ favorite ? $t('已收藏') : $t('收藏','Save') }}
        </button>
        <button class="btn" @click="$emit('copy', contentOf(skill))"><ToolIcon n="copy" :s="17" />{{$t('复制技能')}}</button>
        <SkillMenu :label="$t('下载技能')" primary>
          <template #trigger><ToolIcon n="download" />{{$t('下载技能')}}</template>
          <button @click="download('zip')"><ToolIcon n="file-zip" />{{$t('技能包 .zip')}}</button>
          <button @click="download('md')"><ToolIcon n="file-text" />SKILL.md</button>
        </SkillMenu>
      </div>
    </div>
    <p>{{ skill.desc }}</p>
    <div class="tags">
      <span v-for="tag in new Set([skill.cat, ...skill.tags])" :key="tag">{{ skill.private || tag === skill.cat ? $t(tag) : tag }}</span>
    </div>
  </section>
  <div class="workspace-bar reader">
    <div class="tabs" role="group" :aria-label="$t('技能详情')">
      <button v-for="t in tabs" :key="t" :aria-pressed="tab === t" @click="tab = t">{{ $t(t) }}</button>
    </div>
  </div>
  <div v-if="tab === '效果示例'" class="examples">
    <section v-for="[title, field, icon] in examples" :key="title" class="surface">
      <div class="row">
        <h2><ToolIcon :n="icon" :s="20" />{{ $t(title) }}</h2>
        <button class="bare" :aria-label="$t('复制', 'Copy ') + $t(title)" @click="$emit('copy', skill[field])"><ToolIcon n="copy" :s="16" />{{$t('复制')}}</button>
      </div>
      <pre>{{ skill[field] }}</pre>
    </section>
    <p class="example-note">{{$t('以上是内置示例，未调用 AI 模型。')}}</p>
  </div>
  <div v-else class="detail-layout">
    <div>
      <div v-if="tab === '使用说明'" class="usage">
        <h2>{{$t('这个技能会做什么？')}}</h2>
        <MarkdownPreview v-if="skill.private" :source="skill.body" />
        <ol v-else class="steps">
          <li v-for="(step, i) in skill.steps" :key="i"><b>{{ i + 1 }}</b><span>{{ step }}</span></li>
        </ol>
        <h2>{{$t('怎么使用？')}}</h2>
        <p>{{$t('下载技能包，解压后将')}} <code>{{ skill.github?.slug ?? skill.id }}</code> {{$t('文件夹放到支持 SKILL.md 的 AI 工具的技能目录中。也可以复制技能全文，和任务材料一起发给 AI。')}}</p>
        <p v-if="skill.github">{{$t('ZIP 包含 GitHub 原版技能、许可证和来源。复制或单独下载的 SKILL.md 使用中文描述，保留英文正文和许可声明。')}}</p>
        <div v-if="skill.input" class="sample">
          <div class="row">
            <strong>{{$t('试试这个输入')}}</strong>
            <button class="bare" @click="$emit('copy', skill.input)"><ToolIcon n="copy" :s="16" />{{$t('复制示例')}}</button>
          </div>
          <pre>{{ skill.input }}</pre>
        </div>
      </div>
      <div v-else-if="tab === 'SKILL.md'" class="surface code">
        <div class="row">
          <span class="bare"><ToolIcon n="file-text" />SKILL.md</span>
          <button class="bare" @click="$emit('copy', contentOf(skill))"><ToolIcon n="copy" :s="16" />{{$t('复制全文')}}</button>
        </div>
        <pre>{{ contentOf(skill) }}</pre>
      </div>
      <div v-else-if="skill.private" class="releases">
        <div v-for="(date, i) in skill.history" :key="i">
          <h2>{{ $t(`第 ${skill.history.length - i} 版`, `Version ${skill.history.length - i}`) }}<small>{{ date }}</small></h2>
          <p>{{ $t(i === skill.history.length - 1 ? '创建私有技能。' : '更新私有技能。') }}</p>
        </div>
      </div>
      <div v-else-if="skill.github" class="releases">
        <h2>{{$t('GitHub 收录版本')}}</h2>
        <p>{{$t('来自')}} {{ skill.github.repo }} {{$t('的提交')}} <code>{{ skill.github.revision.slice(0, 7) }}</code>{{$t('。中文介绍和效果示例由本站编写。')}}</p>
      </div>
      <div v-else class="releases"><h2>{{$t('第 1 版')}}</h2><p>{{$t('内置示例，包含执行步骤、输入示例和预期输出。')}}</p></div>
    </div>
    <aside class="surface info">
      <h3>{{$t('技能信息')}}</h3>
      <dl>
        <template v-if="skill.github">
          <dt>{{$t('作者')}}</dt><dd>{{ skill.github.author }}</dd>
          <dt>{{$t('来源')}}</dt><dd><a :href="skill.github.url" target="_blank" rel="noopener noreferrer">GitHub ↗</a></dd>
          <dt>{{$t('许可')}}</dt><dd>{{ skill.github.license }}</dd>
          <dt>{{$t('版本')}}</dt><dd>{{ skill.github.revision.slice(0, 7) }}</dd>
        </template>
        <template v-else>
          <dt>{{$t('来源')}}</dt><dd>{{ skill.private ? $t('我的技能') : $t('内置示例') }}</dd>
          <dt>{{$t('版本')}}</dt><dd>{{ $t(`第 ${skill.history?.length || 1} 版`, `Version ${skill.history?.length || 1}`) }}</dd>
        </template>
        <dt>{{$t('文件')}}</dt><dd>SKILL.md</dd>
        <template v-if="skill.private"><dt>{{$t('保存范围')}}</dt><dd>{{ cloud ? $t('当前账号', 'Current account') : $t('当前浏览器') }}</dd></template>
      </dl>
      <router-link class="btn" :to="base + (skill.private ? '/edit/' : '/template/') + skill.id + '/' + source">
        <ToolIcon :n="skill.private ? 'edit' : 'files'" />{{ skill.private ? $t('编辑技能') : $t('用作模板') }}
      </router-link>
      <button v-if="skill.private" class="bare danger" @click="confirmDelete = true"><ToolIcon n="trash" :s="16" />{{$t('删除私有技能')}}</button>
    </aside>
  </div>
  <SkillDialog v-if="confirmDelete" :title="$t('删除这个私有技能？')" @close="confirmDelete = false">
    <p>{{ $t(`从${cloud ? '当前账号' : '当前浏览器'}移除「${skill.name}」后无法恢复。技能广场里的原版不受影响。`,
      `Removing “${skill.name}” from ${cloud ? 'your account' : 'this browser'} cannot be undone. The original in the skill library will remain available.`) }}</p>
    <div class="actions bottom">
      <button class="btn" @click="confirmDelete = false">{{$t('取消')}}</button>
      <button class="btn danger" @click="$emit('remove')">{{$t('确认删除')}}</button>
    </div>
  </SkillDialog>
</template>
