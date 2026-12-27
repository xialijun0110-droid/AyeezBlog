<script setup>
import { ref } from 'vue'
import ToolIcon from '../ToolIcon.vue'
import SkillDialog from './SkillDialog.vue'
import { importLimit, parseSkill } from './workshop.js'

const emit = defineEmits(['close', 'import'])
const raw = ref('')
const error = ref('')
const loading = ref(false)

async function read(file) {
  if (!file || loading.value) return
  raw.value = ''
  error.value = ''
  if (!/\.md$/i.test(file.name) || file.size > importLimit) {
    error.value = '请选择不超过 150 KB 的 Markdown 文件。'
    return
  }
  loading.value = true
  try {
    raw.value = await file.text()
  } catch {
    error.value = '读取失败，请重新选择文件。'
  } finally {
    loading.value = false
  }
}

function submit() {
  try {
    emit('import', parseSkill(raw.value))
  } catch (e) {
    error.value = e.message
  }
}
</script>

<template>
  <SkillDialog :title="$t('导入技能')" @close="$emit('close')">
    <p>{{$t('选择或粘贴 SKILL.md。仅在本页读取英文标识、描述和正文，忽略其他元数据。')}}</p>
    <label class="drop" @dragover.prevent @drop.prevent="read($event.dataTransfer.files[0])">
      <input type="file" accept=".md" :disabled="loading" @change="read($event.target.files[0])" />
      <ToolIcon n="file-import" :s="24" />{{ loading ? $t('正在读取…') : $t('选择文件或拖到这里') }}
    </label>
    <textarea v-model="raw" rows="7" :aria-label="$t('粘贴 SKILL.md')" :disabled="loading"
      :placeholder="$t('---\nname: weekly-report\ndescription: 根据工作记录整理周报\n---\n\n## 执行步骤')"
      @input="error = ''"></textarea>
    <p v-if="error" class="error" role="alert">{{$t(error)}}</p>
    <div class="actions bottom">
      <button class="btn" @click="$emit('close')">{{$t('取消')}}</button>
      <button class="btn primary" :disabled="!raw.trim() || loading" @click="submit">{{$t('继续编辑')}}<ToolIcon n="arrow-right" :s="16" /></button>
    </div>
  </SkillDialog>
</template>
