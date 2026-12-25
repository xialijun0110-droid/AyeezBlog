<template>
  <div class="about-anime-page page-card">
    <div class="page-toolbar">
      <el-button native-type="button" @click="goCardsView">卡片视图排序</el-button>
      <el-button type="primary" native-type="button" :loading="loading" :disabled="busy" @click="onRefreshClick">刷新</el-button>
      <el-button type="success" native-type="button" :disabled="busy" @click="openAddDialog">新增追番项</el-button>
      <el-button
        type="warning"
        native-type="button"
        :disabled="!sortDirty || busy"
        :loading="savingOrder"
        @click="saveOrder"
      >
        保存排序
      </el-button>
      <span class="toolbar-hint">
        上移/下移只改本页顺序，不会请求接口；完成后请点「保存排序」写入数据库（单次请求 + 单条批量 SQL）
      </span>
    </div>

    <div class="table-wrap">
      <el-table v-loading="loading" :data="list" row-key="id" stripe style="width: 100%;">
        <template #empty>{{ loading ? '加载中…' : loadFailed ? '加载失败，请刷新重试' : '暂无追番项' }}</template>
        <el-table-column label="预览" width="100">
          <template #default="scope">
            <el-image
              v-if="scope.row.imageUrl"
              :src="mediaCardUrl(scope.row.imageUrl)"
              loading="lazy"
              decoding="async"
              fit="cover"
              style="width: 56px; height: 78px; border-radius: 6px;"
              :preview-src-list="[scope.row.imageUrl]"
              preview-teleported
            />
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="顺序" width="72">
          <template #default="scope">{{ scope.$index }}</template>
        </el-table-column>
        <el-table-column prop="imageUrl" label="图片 URL" min-width="220" show-overflow-tooltip />
        <el-table-column prop="title" label="标题" width="140" show-overflow-tooltip />
        <el-table-column prop="linkUrl" label="跳转链接" min-width="160" show-overflow-tooltip />
        <el-table-column label="排序" width="200">
          <template #default="scope">
            <el-button
              native-type="button"
              size="small"
              :disabled="busy || scope.$index === 0"
              @click.stop.prevent="moveUp(scope.$index)"
            >
              上移
            </el-button>
            <el-button
              native-type="button"
              size="small"
              :disabled="busy || scope.$index === list.length - 1"
              @click.stop.prevent="moveDown(scope.$index)"
            >
              下移
            </el-button>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160">
          <template #default="scope">
            <div class="row-actions">
              <el-button native-type="button" size="small" type="primary" :disabled="busy" @click.stop="openEditDialog(scope.row)">
                编辑
              </el-button>
              <el-button native-type="button" size="small" type="danger" :disabled="busy" @click.stop="removeRow(scope.row)">
                删除
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog :title="isEdit ? '编辑追番项' : '新增追番项'" v-model="dialogVisible" width="560px">
      <el-form :model="form" label-width="96px" @submit.prevent>
        <el-form-item label="图片 URL" required>
          <MediaUpload folder="anime" @uploaded="form.imageUrl = $event" />
          <el-input v-model="form.imageUrl" type="textarea" :rows="2" placeholder="完整图片地址，如七牛外链" />
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="form.title" placeholder="可选，用于悬停提示" />
        </el-form-item>
        <el-form-item label="跳转链接">
          <el-input v-model="form.linkUrl" placeholder="可选，有则点击新标签页打开" />
        </el-form-item>
        <el-form-item v-if="isEdit" label="展示顺序">
          <span class="form-readonly-hint">请在表格中使用上移/下移，然后点击工具栏「保存排序」写入数据库</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button native-type="button" @click="dialogVisible = false">取消</el-button>
        <el-button native-type="button" type="primary" :loading="submitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script>
import { ElImage, ElTable, ElTableColumn } from 'element-plus'
import MediaUpload from '@/components/MediaUpload.vue'
import { mediaCardUrl } from '@/utils/mediaCardUrl'
import { useAnimeOrder } from './animeOrder'
import { addAboutAnime, deleteAboutAnime, updateAboutAnime } from '@/api'

export default {
  components: { ElImage, ElTable, ElTableColumn, MediaUpload },
  name: 'AboutAnime',
  setup: useAnimeOrder,
  data() {
    return {
      dialogVisible: false,
      isEdit: false,
      form: {
        id: null,
        imageUrl: '',
        title: '',
        linkUrl: ''
      }
    }
  },
  methods: {
    mediaCardUrl,
    goCardsView() {
      this.$router.push('/about-anime/cards')
    },
    openAddDialog() {
      this.isEdit = false
      this.form = {
        id: null,
        imageUrl: '',
        title: '',
        linkUrl: ''
      }
      this.dialogVisible = true
    },
    openEditDialog(row) {
      this.isEdit = true
      this.form = {
        id: row.id,
        imageUrl: row.imageUrl || '',
        title: row.title || '',
        linkUrl: row.linkUrl || ''
      }
      this.dialogVisible = true
    },
    async submitForm() {
      if (this.busy) return
      if (!this.form.imageUrl || !String(this.form.imageUrl).trim()) {
        this.$message.warning('请填写图片 URL')
        return
      }
      this.submitting = true
      try {
        if (this.isEdit) {
          await updateAboutAnime({
            id: this.form.id,
            imageUrl: this.form.imageUrl.trim(),
            title: this.form.title || null,
            linkUrl: this.form.linkUrl || null
          })
          this.$message.success('更新成功')
        } else {
          await addAboutAnime({
            imageUrl: this.form.imageUrl.trim(),
            title: this.form.title || null,
            linkUrl: this.form.linkUrl || null
          })
          this.$message.success('新增成功')
        }
        this.dialogVisible = false
        return this.fetchList(true)
      } catch (e) {
        console.error(e)
        this.$message.error(this.isEdit ? '更新失败' : '新增失败')
      } finally {
        this.submitting = false
      }
    },
    async removeRow(row) {
      const confirmed = await this.$confirm('确定删除该追番项吗？', '提示', {
        type: 'warning'
      }).then(() => true, () => false)
      if (!confirmed || this.busy) return
      this.submitting = true
      try {
        await deleteAboutAnime({ id: row.id })
        this.$message.success('删除成功')
        return this.fetchList(true)
      } catch (error) {
        this.$message.error(error.message || '删除失败')
      } finally {
        this.submitting = false
      }
    },
    moveUp(index) {
      if (this.busy || index <= 0) return
      const copy = [...this.list]
      const t = copy[index - 1]
      copy[index - 1] = copy[index]
      copy[index] = t
      this.list = copy
    },
    moveDown(index) {
      if (this.busy || index >= this.list.length - 1) return
      const copy = [...this.list]
      const t = copy[index + 1]
      copy[index + 1] = copy[index]
      copy[index] = t
      this.list = copy
    }
  }
}
</script>

<style scoped>
.about-anime-page {
  padding: 16px;
}

.toolbar-hint {
  margin-left: 12px;
  font-size: 13px;
  color: var(--quiet);
}

.form-readonly-hint {
  font-size: 13px;
  color: var(--quiet);
  line-height: 1.5;
}
</style>
