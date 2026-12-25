<template>
  <div class="category-page page-card">
    <div class="page-toolbar">
      <ListSearch v-model="keyword" placeholder="请输入分类名称" :search="fetchList" :busy="loading" @clear="fetchList" />
      <el-button type="success" @click="openAddDialog">新增分类</el-button>
    </div>

    <div class="table-wrap">
    <el-table :data="tableData" row-key="id" stripe style="width: 100%;" :aria-busy="loading">
      <template #empty>{{ loading ? '加载中…' : failed ? '加载失败，请重新搜索' : '暂无分类' }}</template>
      <el-table-column prop="id" label="ID" width="65" />
      <el-table-column prop="name" label="分类名称" min-width="180" />
      <el-table-column prop="description" label="描述" min-width="260" />
      <el-table-column prop="sort" label="排序" width="100" />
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
            <el-button size="small" type="danger" @click="removeCategory(scope.row)">删除</el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>
    </div>

    <div class="tree-wrap">
      <div class="tree-header">
        <h3>分类目录视图</h3>
        <el-button size="small" :disabled="loading" @click="refreshTree">刷新目录</el-button>
      </div>
      <p v-if="loading && !tableData.length" role="status">正在读取分类…</p>
      <p v-else-if="failed" role="alert">目录读取失败，请刷新重试。</p>
      <el-empty v-else-if="!tableData.length" description="暂无可展示的分类目录" />
      <el-tree
        v-else ref="tree" :key="treeVersion" node-key="key" lazy :load="loadChildren"
        :props="{ isLeaf: 'leaf' }" :default-expanded-keys="expanded || folders.open"
      >
        <template #default="{ data }">
          <div class="tree-node">
            <div class="tree-node-left">
              <el-icon v-if="data.type === 'category'" class="tree-node-icon"><FolderOpened /></el-icon>
              <el-icon v-else class="tree-node-icon"><Document /></el-icon>
              <span>{{ data.label }}</span>
            </div>
            <div class="tree-node-actions" v-if="data.type === 'category'">
              <el-button type="primary" link @click.stop="openEditDialog(data.raw)">编辑分类</el-button>
              <el-button type="primary" link @click.stop="showPosts(data.raw)">文章列表</el-button>
            </div>
            <div class="tree-node-actions" v-else>
              <el-button type="primary" link @click.stop="goEditPost(data.raw)">编辑文章</el-button>
            </div>
          </div>
        </template>
      </el-tree>
    </div>

    <el-dialog :title="isEdit ? '编辑分类' : '新增分类'" v-model="dialogVisible" width="520px">
      <el-form :model="form" label-width="90px">
        <el-form-item label="分类名称">
          <el-input v-model="form.name" placeholder="请输入分类名称" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" placeholder="请输入描述" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sort" :min="0" :max="9999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog :model-value="!!group" width="720px"
      :title="'分类「' + (group?.name || '') + '」下的文章' + (postLoading || postError ? '' : '（' + postList.length + '）')"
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
import { ElInputNumber, ElTable, ElTableColumn, ElTree } from 'element-plus'
import { readPageState, savePageState } from '@/utils/navigation'
import { useTaxonomy } from './useTaxonomy'
import ListSearch from '@/components/ListSearch.vue'
import { addCategory, deleteCategory, getCategoryList, getCategoryPosts, updateCategory } from '@/api'
import { Document, FolderOpened } from '@element-plus/icons-vue'

export default {
  components: {
    ElInputNumber, ElTable, ElTableColumn, ElTree,
    ListSearch,
    FolderOpened,
    Document
  },
  setup() {
    return useTaxonomy('分类', getCategoryList, getCategoryPosts)
  },
  data() {
    return {
      expanded: readPageState().expanded,
      treeVersion: 0,
      dialogVisible: false,
      isEdit: false,
      form: {
        id: null,
        name: '',
        description: '',
        sort: 0
      }
    }
  },
  computed: {
    // 分类及文章总数已有接口返回，仅在展开分支时读取该分类的文章。
    folders() {
      const nodes = new Map(this.tableData.map(row => [row.id, {
        key: 'category-' + row.id, type: 'category', label: row.name + ' (' + row.postCount + ')',
        raw: row, folders: [], leaf: !Number(row.postCount)
      }]))
      const roots = [], open = []
      for (const node of nodes.values()) {
        const parent = nodes.get(node.raw.parentId)
        if (parent && parent !== node) {
          parent.folders.unshift(node)
          parent.leaf = false
        } else roots.push(node)
      }
      for (const node of nodes.values()) {
        if (node.folders.length && !Number(node.raw.postCount)) open.push(node.key)
      }
      return { roots, open }
    }
  },
  watch: {
    tableData(_, previous) {
      if (previous.length) this.expanded = this.openFolders()
      this.treeVersion++
    }
  },
  beforeRouteLeave(to, from) {
    savePageState(from, { expanded: this.openFolders() })
  },
  methods: {
    openFolders() {
      return this.$refs.tree?.getNode ? this.tableData.map(row => 'category-' + row.id)
        .filter(key => this.$refs.tree.getNode(key)?.expanded) : this.expanded?.slice()
    },
    async refreshTree() {
      if (await this.fetchList() !== undefined) this.$message.success('目录已刷新')
    },
    async loadChildren(node, resolve, reject) {
      if (node.level === 0) return resolve(this.folders.roots)
      const { folders, raw } = node.data
      if (!Number(raw.postCount)) return resolve(folders)
      const version = this.treeVersion
      try {
        const posts = await this.postsFor(raw)
        if (version !== this.treeVersion) return reject()
        resolve([...folders, ...posts.map(post => ({
          key: 'post-' + raw.id + '-' + post.id, type: 'post',
          label: post.title || '文章 ' + post.id, raw: post, leaf: true
        }))])
      } catch {
        reject()
        if (version === this.treeVersion) this.$message.error('获取分类文章失败，请重新展开')
      }
    },
    openAddDialog() {
      this.isEdit = false
      this.form = { id: null, name: '', description: '', sort: 0 }
      this.dialogVisible = true
    },
    openEditDialog(row) {
      this.isEdit = true
      this.form = {
        id: row.id,
        name: row.name || '',
        description: row.description || '',
        sort: row.sort ?? 0
      }
      this.dialogVisible = true
    },
    async submitForm() {
      if (!this.form.name || !this.form.name.trim()) {
        this.$message.warning('请输入分类名称')
        return
      }
      const payload = {
        id: this.form.id,
        name: this.form.name.trim(),
        description: this.form.description,
        sort: this.form.sort
      }
      try {
        if (this.isEdit) {
          await updateCategory(payload)
          this.$message.success('分类更新成功')
        } else {
          await addCategory(payload)
          this.$message.success('分类新增成功')
        }
        this.dialogVisible = false
        this.fetchList()
      } catch (error) {
        console.error('保存分类失败:', error)
        this.$message.error('保存分类失败')
      }
    },
    removeCategory(row) {
      this.$confirm(`确定删除分类 "${row.name}" 吗？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
        .then(async () => {
          await deleteCategory({ id: row.id })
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
.category-page {
  padding: 16px;
}

.tree-wrap {
  margin-top: 18px;
  border: 1px solid var(--rule);
  border-radius: 8px;
  padding: 12px;
  background: var(--base);
}

.tree-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.tree-header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.tree-node {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tree-node-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.tree-node-left span { overflow: hidden; text-overflow: ellipsis; }
.tree-wrap :deep(.el-tree-node__content) { height: auto; min-height: 36px; }
/* 异步展开时直接给文章行留出完整高度，避免按钮在按下与松开之间移位。 */
.tree-wrap :deep(.el-tree-node__children) {
  transition: none;
  max-height: none !important;
}
.tree-node-icon {
  color: var(--quiet);
}

.tree-node-actions {
  white-space: nowrap;
}

@media (max-width: 768px) {
  .tree-header {
    flex-wrap: wrap;
    gap: 8px;
  }

  .tree-node {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .tree-node-left { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
  .tree-node { padding-block: 5px; }
  .tree-node-actions {
    white-space: normal;
  }
}
</style>
