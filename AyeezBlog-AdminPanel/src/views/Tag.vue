<template>
  <div class="tag-page page-card">
    <div class="page-toolbar">
      <ListSearch v-model="keyword" placeholder="请输入标签名称" :search="fetchList" :busy="loading" @clear="fetchList" />
      <el-button type="success" @click="openAddDialog">新增标签</el-button>
    </div>

    <div class="table-wrap">
    <el-table :data="tableData" row-key="id" stripe style="width: 100%;" :aria-busy="loading">
      <template #empty>{{ loading ? '加载中…' : failed ? '加载失败，请重新搜索' : '暂无标签' }}</template>
      <el-table-column prop="id" label="ID" width="65" />
      <el-table-column prop="name" label="标签名称" min-width="180" />
      <el-table-column prop="slug" label="Slug" min-width="180" />
      <el-table-column prop="description" label="描述" min-width="260" />
      <el-table-column label="文章数" width="90" fixed="right">
        <template #default="scope">
          <el-button type="primary" link @click="showPosts(scope.row)">
            {{ scope.row.postCount || 0 }}
          </el-button>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="180">
        <template #default="scope">
          <div class="row-actions">
            <el-button size="small" type="primary" @click="openEditDialog(scope.row)">编辑</el-button>
            <el-button size="small" type="danger" @click="removeTag(scope.row)">删除</el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>
    </div>

    <el-dialog :title="isEdit ? '编辑标签' : '新增标签'" v-model="dialogVisible" width="520px">
      <el-form :model="form" label-width="90px">
        <el-form-item label="标签名称">
          <el-input v-model="form.name" placeholder="请输入标签名称" />
        </el-form-item>
        <el-form-item label="Slug">
          <el-input v-model="form.slug" placeholder="可选，如 vue3" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" placeholder="请输入描述" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog :model-value="!!group" width="720px"
      :title="'标签「' + (group?.name || '') + '」下的文章' + (postLoading || postError ? '' : '（' + postList.length + '）')"
      @update:model-value="closePosts">
      <el-skeleton v-if="postLoading" :rows="2" />
      <p v-else-if="postError" role="alert">获取文章失败。<el-button link @click="showPosts(group)">重试</el-button></p>
      <el-table v-else :data="postList" row-key="id" empty-text="暂无文章">
        <el-table-column prop="id" label="文章ID" :width="isMobile ? 80 : 140" />
        <el-table-column prop="title" label="标题" min-width="110" />
        <el-table-column label="操作" :width="isMobile ? 68 : 80" fixed="right">
          <template #default="scope">
            <el-button type="primary" link @click="goEditPost(scope.row)">编辑</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script>
import { ElTable, ElTableColumn } from 'element-plus'
import { useTaxonomy } from './useTaxonomy'
import ListSearch from '@/components/ListSearch.vue'
import { addTag, deleteTag, getTagList, getTagPosts, updateTag } from '@/api'

export default {
  components: { ElTable, ElTableColumn, ListSearch },
  setup() {
    return useTaxonomy('标签', getTagList, getTagPosts)
  },
  data() {
    return {
      dialogVisible: false,
      isEdit: false,
      form: {
        id: null,
        name: '',
        slug: '',
        description: ''
      }
    }
  },
  methods: {
    openAddDialog() {
      this.isEdit = false
      this.form = { id: null, name: '', slug: '', description: '' }
      this.dialogVisible = true
    },
    openEditDialog(row) {
      this.isEdit = true
      this.form = {
        id: row.id,
        name: row.name || '',
        slug: row.slug || '',
        description: row.description || ''
      }
      this.dialogVisible = true
    },
    async submitForm() {
      if (!this.form.name || !this.form.name.trim()) {
        this.$message.warning('请输入标签名称')
        return
      }
      const payload = {
        id: this.form.id,
        name: this.form.name.trim(),
        slug: this.form.slug,
        description: this.form.description
      }
      try {
        if (this.isEdit) {
          await updateTag(payload)
          this.$message.success('标签更新成功')
        } else {
          await addTag(payload)
          this.$message.success('标签新增成功')
        }
        this.dialogVisible = false
        this.fetchList()
      } catch (error) {
        console.error('保存标签失败:', error)
        this.$message.error('保存标签失败')
      }
    },
    removeTag(row) {
      this.$confirm(`确定删除标签 "${row.name}" 吗？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
        .then(async () => {
          await deleteTag({ id: row.id })
          this.$message.success('删除成功')
          this.fetchList()
        })
        .catch(() => {})
    },
    goEditPost(row) {
      this.$router.push(`/edit-article/${row.id}`)
    }
  }
}
</script>

<style scoped>
.tag-page {
  padding: 16px;
}
</style>
