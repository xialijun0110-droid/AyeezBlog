<script setup>
import { ref } from 'vue'
import { ElMessage, ElUpload } from 'element-plus'
import { uploadQiniuImage } from '@/api'
const props = defineProps({
  folder: { type: String, required: true },
  label: { type: String, default: '上传图片' },
})
const emit = defineEmits(['uploaded'])
const busy = ref(false)
defineExpose({ busy })
async function upload({ file }) {
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 8388608 || !file.size) {
    ElMessage.warning('请选择 8 MB 以内的 PNG 或 JPG 图片')
    return
  }
  busy.value = true
  try {
    const { url } = await uploadQiniuImage(file, props.folder)
    emit('uploaded', url)
  } catch (e) {
    ElMessage.error(e.message || '图片上传失败')
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <el-upload
    class="media-upload"
    action="#"
    accept="image/jpeg,image/png"
    :show-file-list="false"
    :http-request="upload"
    :disabled="busy"
  >
    <el-button size="small" :loading="busy">{{ label }}</el-button>
  </el-upload>
</template>
<style scoped>
.media-upload {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
}
</style>
