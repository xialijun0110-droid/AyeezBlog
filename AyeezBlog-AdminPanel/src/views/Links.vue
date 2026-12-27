<template>
  <div class="links-manage-page page-card">
    <el-tabs v-model="activeTab" v-fade-on-change:tabs="activeTab">
      <el-tab-pane label="友链分类管理" name="class">
        <div class="page-toolbar">
          <ListSearch v-if="activeTab === 'class'" v-model="classKeyword" placeholder="请输入分类名称"
            :search="searchClasses" :busy="classLoading" @clear="searchClasses" />
          <el-button type="success" @click="openClassAddDialog">新增分类</el-button>
        </div>

        <div class="table-wrap">
          <el-table :data="classList" stripe style="width: 100%;" :aria-busy="classLoading">
            <template #empty>{{ classLoading ? '加载中…' : classFailed ? '加载失败，请重新搜索' : '暂无友链分类' }}</template>
            <el-table-column prop="id" label="ID" width="90" />
            <el-table-column prop="className" label="分类名称" min-width="180" />
            <el-table-column prop="classDesc" label="分类描述" min-width="240" />
            <el-table-column prop="sort" label="排序" width="100" />
            <el-table-column label="操作" width="180">
              <template #default="scope">
                <div class="row-actions">
                  <el-button size="small" type="primary" @click="openClassEditDialog(scope.row)">编辑</el-button>
                  <el-button size="small" type="danger" @click="removeClass(scope.row)">删除</el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane label="友链管理" name="link" lazy>
        <div class="page-toolbar">
          <ListSearch v-if="activeTab === 'link'" v-model="linkKeyword" placeholder="请输入站点名称/链接"
            :filter="linkClassId" :search="searchLinks" :busy="linkLoading" @clear="searchLinks">
            <el-select v-model="linkClassId" clearable placeholder="按分类筛选" aria-label="按分类筛选" class="toolbar-select">
              <el-option v-for="item in classList" :key="item.id" :label="item.className" :value="item.id" />
            </el-select>
          </ListSearch>
          <el-button type="success" @click="openLinkAddDialog">新增友链</el-button>
        </div>

        <div class="table-wrap">
          <el-table :data="linkList" stripe style="width: 100%;" :aria-busy="linkLoading">
            <template #empty>{{ linkLoading ? '加载中…' : linkFailed ? '加载失败，请重新搜索' : '暂无友链' }}</template>
            <el-table-column prop="id" label="ID" width="90" />
            <el-table-column prop="className" label="分类" width="140" />
            <el-table-column prop="name" label="站点名称" min-width="160" />
            <el-table-column label="头像" width="100">
              <template #default="scope">
                <el-image
                  v-if="scope.row.avatar"
                  :src="scope.row.avatar"
                  fit="cover"
                  style="width: 36px; height: 36px; border-radius: 50%;"
                  :preview-src-list="[scope.row.avatar]"
                  preview-teleported
                />
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column prop="link" label="链接" min-width="220">
              <template #default="scope">
                <a :href="scope.row.link" target="_blank" rel="noopener noreferrer">{{ scope.row.link }}</a>
              </template>
            </el-table-column>
            <el-table-column prop="sort" label="排序" width="90" />
            <el-table-column label="操作" width="180">
              <template #default="scope">
                <div class="row-actions">
                  <el-button size="small" type="primary" @click="openLinkEditDialog(scope.row)">编辑</el-button>
                  <el-button size="small" type="danger" @click="removeLink(scope.row)">删除</el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog :title="isClassEdit ? '编辑分类' : '新增分类'" v-model="classDialogVisible" width="520px">
      <el-form :model="classForm" label-width="90px">
        <el-form-item label="分类名称">
          <el-input v-model="classForm.className" placeholder="请输入分类名称" />
        </el-form-item>
        <el-form-item label="分类描述">
          <el-input v-model="classForm.classDesc" placeholder="请输入分类描述" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="classForm.sort" :min="0" :max="9999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="classDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitClassForm">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog :title="isLinkEdit ? '编辑友链' : '新增友链'" v-model="linkDialogVisible" width="640px">
      <el-form :model="linkForm" label-width="90px">
        <el-form-item label="友链分类">
          <el-select v-model="linkForm.classId" placeholder="请选择分类" style="width: 100%;">
            <el-option
              v-for="item in classList"
              :key="item.id"
              :label="item.className"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="站点名称">
          <el-input v-model="linkForm.name" placeholder="请输入站点名称" />
        </el-form-item>
        <el-form-item label="站点链接">
          <el-input v-model="linkForm.link" placeholder="请输入站点链接" />
        </el-form-item>
        <el-form-item label="头像地址">
          <MediaUpload folder="links" @uploaded="linkForm.avatar = $event" />
          <el-input v-model="linkForm.avatar" placeholder="请输入头像URL（可选）" />
        </el-form-item>
        <el-form-item label="站点描述">
          <el-input v-model="linkForm.descr" placeholder="请输入描述（可选）" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="RSS地址">
          <el-input v-model="linkForm.rss" placeholder="请输入RSS链接（可选）" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="linkForm.sort" :min="0" :max="9999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="linkDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitLinkForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script>
import { ElImage, ElInputNumber, ElOption, ElSelect, ElTabPane, ElTable, ElTableColumn, ElTabs } from 'element-plus'
import ListSearch from '@/components/ListSearch.vue'
import { readPageState, savePageState, vFadeOnChange } from '@/utils/navigation'
import MediaUpload from '@/components/MediaUpload.vue'
import {
  addLink,
  addLinkClass,
  deleteLink,
  deleteLinkClass,
  getLinkClassList,
  getLinkList,
  updateLink,
  updateLinkClass
} from '@/api'

export default {
  directives: { fadeOnChange: vFadeOnChange },
  components: { ElImage, ElInputNumber, ElOption, ElSelect, ElTabPane, ElTable, ElTableColumn, ElTabs, ListSearch, MediaUpload },
  data() {
    const saved = readPageState()
    return {
      activeTab: saved.activeTab || 'class',
      classKeyword: saved.classKeyword || '',
      linkKeyword: saved.linkKeyword || '',
      linkClassId: saved.linkClassId ?? null,
      appliedClass: saved.appliedClass || '',
      appliedLink: saved.appliedLink || {},
      classRequest: 0,
      linkRequest: 0,
      classLoading: false,
      classFailed: false,
      linkLoading: false,
      linkFailed: false,
      classList: [],
      linkList: [],
      classDialogVisible: false,
      linkDialogVisible: false,
      isClassEdit: false,
      isLinkEdit: false,
      classForm: {
        id: null,
        className: '',
        classDesc: '',
        sort: 0
      },
      linkForm: {
        id: null,
        classId: null,
        name: '',
        link: '',
        avatar: '',
        descr: '',
        rss: '',
        sort: 0
      }
    }
  },
  mounted() {
    this.fetchClassList()
    if (this.activeTab === 'link') this.fetchLinkList()
  },
  watch: {
    activeTab(tab) {
      if (tab === 'link' && !this.linkLoading && (!this.linkRequest || this.linkFailed)) this.fetchLinkList()
    }
  },
  beforeRouteLeave(to, from) {
    savePageState(from, {
      activeTab: this.activeTab, classKeyword: this.classKeyword,
      linkKeyword: this.linkKeyword, linkClassId: this.linkClassId,
      appliedClass: this.appliedClass, appliedLink: { ...this.appliedLink }
    })
  },
  beforeUnmount() {
    this.linkRequest++
    this.classRequest++
  },
  methods: {
    searchClasses() {
      this.appliedClass = this.classKeyword
      return this.fetchClassList()
    },
    searchLinks() {
      this.appliedLink = { classId: this.linkClassId || undefined, keyword: this.linkKeyword || undefined }
      return this.fetchLinkList()
    },
    async fetchClassList() {
      const current = ++this.classRequest
      this.classLoading = true
      this.classFailed = false
      try {
        const data = await getLinkClassList({ keyword: this.appliedClass || undefined })
        if (current !== this.classRequest) return
        this.classList = data || []
        return data?.length
      } catch (error) {
        if (current !== this.classRequest) return
        this.classFailed = true
        console.error('获取友链分类失败:', error)
        this.$message.error('获取友链分类失败')
      } finally {
        if (current === this.classRequest) this.classLoading = false
      }
    },
    async fetchLinkList() {
      const current = ++this.linkRequest
      this.linkLoading = true
      this.linkFailed = false
      try {
        const data = await getLinkList(this.appliedLink)
        if (current !== this.linkRequest) return
        this.linkList = data || []
        return data?.length
      } catch (error) {
        if (current !== this.linkRequest) return
        this.linkFailed = true
        console.error('获取友链列表失败:', error)
        this.$message.error('获取友链列表失败')
      } finally {
        if (current === this.linkRequest) this.linkLoading = false
      }
    },
    openClassAddDialog() {
      this.isClassEdit = false
      this.classForm = { id: null, className: '', classDesc: '', sort: 0 }
      this.classDialogVisible = true
    },
    openClassEditDialog(row) {
      this.isClassEdit = true
      this.classForm = {
        id: row.id,
        className: row.className || '',
        classDesc: row.classDesc || '',
        sort: row.sort ?? 0
      }
      this.classDialogVisible = true
    },
    async submitClassForm() {
      if (!this.classForm.className || !this.classForm.className.trim()) {
        this.$message.warning('请输入分类名称')
        return
      }
      const payload = {
        id: this.classForm.id,
        className: this.classForm.className.trim(),
        classDesc: this.classForm.classDesc,
        sort: this.classForm.sort
      }
      try {
        if (this.isClassEdit) {
          await updateLinkClass(payload)
          this.$message.success('分类更新成功')
        } else {
          await addLinkClass(payload)
          this.$message.success('分类新增成功')
        }
        this.classDialogVisible = false
        this.fetchClassList()
      } catch (error) {
        console.error('保存友链分类失败:', error)
        this.$message.error('保存友链分类失败')
      }
    },
    removeClass(row) {
      this.$confirm(`确定删除分类 "${row.className}" 吗？删除前请先删除其下所有友链。`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
        .then(async () => {
          await deleteLinkClass({ id: row.id })
          this.$message.success('删除成功')
          this.fetchClassList()
          this.fetchLinkList()
        })
        .catch(() => {})
    },
    openLinkAddDialog() {
      this.isLinkEdit = false
      this.linkForm = {
        id: null,
        classId: this.linkClassId || null,
        name: '',
        link: '',
        avatar: '',
        descr: '',
        rss: '',
        sort: 0
      }
      this.linkDialogVisible = true
    },
    openLinkEditDialog(row) {
      this.isLinkEdit = true
      this.linkForm = {
        id: row.id,
        classId: row.classId,
        name: row.name || '',
        link: row.link || '',
        avatar: row.avatar || '',
        descr: row.descr || '',
        rss: row.rss || '',
        sort: row.sort ?? 0
      }
      this.linkDialogVisible = true
    },
    async submitLinkForm() {
      if (!this.linkForm.classId) {
        this.$message.warning('请选择友链分类')
        return
      }
      if (!this.linkForm.name || !this.linkForm.name.trim()) {
        this.$message.warning('请输入站点名称')
        return
      }
      if (!this.linkForm.link || !this.linkForm.link.trim()) {
        this.$message.warning('请输入站点链接')
        return
      }
      const payload = {
        id: this.linkForm.id,
        classId: this.linkForm.classId,
        name: this.linkForm.name.trim(),
        link: this.linkForm.link.trim(),
        avatar: this.linkForm.avatar,
        descr: this.linkForm.descr,
        rss: this.linkForm.rss,
        sort: this.linkForm.sort
      }
      try {
        if (this.isLinkEdit) {
          await updateLink(payload)
          this.$message.success('友链更新成功')
        } else {
          await addLink(payload)
          this.$message.success('友链新增成功')
        }
        this.linkDialogVisible = false
        this.fetchLinkList()
      } catch (error) {
        console.error('保存友链失败:', error)
        this.$message.error('保存友链失败')
      }
    },
    removeLink(row) {
      this.$confirm(`确定删除友链 "${row.name}" 吗？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
        .then(async () => {
          await deleteLink({ id: row.id })
          this.$message.success('删除成功')
          this.fetchLinkList()
        })
        .catch(() => {})
    }
  }
}
</script>

<style scoped>
.toolbar-select {
  width: 200px;
}

@media (max-width: 768px) {
  .toolbar-select {
    width: 100%;
  }
}
</style>
