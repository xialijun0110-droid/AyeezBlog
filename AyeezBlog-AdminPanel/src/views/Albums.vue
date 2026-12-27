<template>
  <div class="albums-manage-page page-card">
    <p>「文章封面」自动汇集公开文章封面。前往 <router-link to="/article">文章管理</router-link> 更换图片，或在 <router-link to="/showcase?tab=reading">前台内容</router-link> 调整显示。</p>
    <el-tabs v-model="activeTab" v-fade-on-change:tabs="activeTab">
      <el-tab-pane label="相册管理" name="album">
        <div class="page-toolbar">
          <el-button type="primary" :loading="loadingAlbums" @click="loadAlbums">刷新</el-button>
          <el-button type="success" @click="openAlbumAddDialog">新增相册</el-button>
        </div>

        <div class="table-wrap">
          <el-table v-loading="loadingAlbums" :data="albumList" row-key="id" stripe style="width: 100%;">
            <template #empty>{{ loadingAlbums ? '加载中…' : albumsFailed ? '加载失败，请刷新重试' : '暂无相册' }}</template>
            <el-table-column prop="id" label="ID" width="90" />
            <el-table-column prop="title" label="相册标题" min-width="200" />
            <el-table-column prop="description" label="描述" min-width="260" />
            <el-table-column prop="sort" label="排序" width="90" />
            <el-table-column label="默认封面来源" width="140">
              <template #default="scope">
                <el-tag v-if="scope.row.defaultCoverSource === 1" type="success" size="small">已启用</el-tag>
                <span v-else style="color: #999;">未启用</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="280">
              <template #default="scope">
                <div class="row-actions">
                  <el-button size="small" type="primary" @click="openAlbumEditDialog(scope.row)">编辑</el-button>
                  <el-button size="small" @click="openPhotoTab(scope.row)">管理图片</el-button>
                  <el-button
                    size="small"
                    type="success"
                    plain
                    :disabled="scope.row.defaultCoverSource === 1"
                    @click="setAsDefaultCoverSource(scope.row)"
                  >
                    设为默认封面
                  </el-button>
                  <el-button size="small" type="danger" @click="removeAlbum(scope.row)">删除</el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane label="图片管理" name="photo" lazy>
        <div class="page-toolbar">
          <el-select v-model="selectedAlbumId" placeholder="请选择相册" class="toolbar-select" :disabled="loadingAlbums">
            <el-option v-for="a in albumList" :key="a.id" :label="a.title" :value="a.id" />
          </el-select>
          <el-button type="primary" :loading="loadingAlbums || loadingPhotos" :disabled="!photoAlbumId && !albumsFailed"
            @click="albumsFailed ? loadAlbums() : loadPhotos()">刷新</el-button>
          <el-button type="success" @click="openPhotoAddDialog" :disabled="!photoAlbumId || loadingPhotos">新增图片</el-button>
        </div>

        <div class="table-wrap">
          <el-table v-loading="loadingAlbums || loadingPhotos" :data="photoList" row-key="id" stripe style="width: 100%;">
            <template #empty>{{ photoEmptyText }}</template>
            <el-table-column prop="id" label="ID" width="90" />
            <el-table-column label="预览" width="100">
              <template #default="scope">
                <el-image
                  v-if="scope.row.imageUrl"
                  :src="mediaCardUrl(scope.row.imageUrl)"
                  loading="lazy"
                  decoding="async"
                  fit="cover"
                  style="width: 48px; height: 48px; border-radius: 4px;"
                  :preview-src-list="[scope.row.imageUrl]"
                  preview-teleported
                />
              </template>
            </el-table-column>
            <el-table-column prop="caption" label="文案" min-width="240" />
            <el-table-column prop="sort" label="排序" width="90" />
            <el-table-column label="操作" width="180">
              <template #default="scope">
                <div class="row-actions">
                  <el-button size="small" type="primary" @click="openPhotoEditDialog(scope.row)">编辑</el-button>
                  <el-button size="small" type="danger" @click="removePhoto(scope.row)">删除</el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog :title="isAlbumEdit ? '编辑相册' : '新增相册'" v-model="albumDialogVisible" width="520px">
      <el-form :model="albumForm" label-width="90px">
        <el-form-item label="标题">
          <el-input v-model="albumForm.title" placeholder="请输入相册标题" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="albumForm.description" type="textarea" :rows="3" placeholder="请输入相册描述（可选）" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="albumForm.sort" :min="0" :max="9999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="albumDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitAlbumForm">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog :title="isPhotoEdit ? '编辑图片' : '新增图片'" v-model="photoDialogVisible" width="640px">
      <el-form :model="photoForm" label-width="90px">
        <el-form-item label="所属相册">
          <el-select v-model="photoForm.albumId" placeholder="请选择相册" style="width: 100%;">
            <el-option v-for="a in albumList" :key="a.id" :label="a.title" :value="a.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="图片URL">
          <MediaUpload folder="albums" @uploaded="photoForm.imageUrl = $event" />
          <el-input v-model="photoForm.imageUrl" placeholder="请输入图片URL" />
        </el-form-item>
        <el-form-item label="文案">
          <el-input v-model="photoForm.caption" placeholder="请输入文案（可选）" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="photoForm.sort" :min="0" :max="9999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="photoDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitPhotoForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script>
import { ElImage, ElInputNumber, ElOption, ElSelect, ElTabPane, ElTable, ElTableColumn, ElTabs } from 'element-plus'
import MediaUpload from '@/components/MediaUpload.vue'
import { mediaCardUrl } from '@/utils/mediaCardUrl'
import { readPageState, savePageState, vFadeOnChange } from '@/utils/navigation'
import {
  addAlbum,
  addAlbumPhoto,
  deleteAlbum,
  deleteAlbumPhoto,
  getAlbumList,
  getAlbumPhotoList,
  setDefaultCoverAlbum,
  updateAlbum,
  updateAlbumPhoto
} from '@/api'

export default {
  directives: { fadeOnChange: vFadeOnChange },
  components: { ElImage, ElInputNumber, ElOption, ElSelect, ElTabPane, ElTable, ElTableColumn, ElTabs, MediaUpload },
  data() {
    const saved = readPageState()
    return {
      activeTab: saved.activeTab === 'photo' ? 'photo' : 'album',
      albumList: [],
      loadingAlbums: true,
      albumsFailed: false,
      albumRequest: 0,
      selectedAlbumId: saved.selectedAlbumId ?? null,
      photoList: [],
      photosFailed: false,
      photoRequest: 0,
      loadingAlbumId: null,
      loadedAlbumId: null,
      albumDialogVisible: false,
      photoDialogVisible: false,
      isAlbumEdit: false,
      isPhotoEdit: false,
      albumForm: {
        id: null,
        title: '',
        description: '',
        sort: 0
      },
      photoForm: {
        id: null,
        albumId: null,
        imageUrl: '',
        caption: '',
        sort: 0
      }
    }
  },
  computed: {
    photoAlbumId() {
      return this.activeTab === 'photo' && this.albumList.length ? this.selectedAlbumId : null
    },
    loadingPhotos() {
      return this.loadingAlbumId !== null
    },
    photoEmptyText() {
      if (this.loadingAlbums || this.loadingPhotos) return '加载中…'
      if (this.albumsFailed || this.photosFailed) return '加载失败，请刷新重试'
      return this.albumList.length ? '暂无图片' : '请先新增相册'
    }
  },
  watch: {
    // 直接切换标签、点击「管理图片」和返回页面都走同一个入口。
    photoAlbumId(id) {
      if (id && id !== this.loadedAlbumId) this.loadPhotos()
    }
  },
  mounted() {
    this.loadAlbums()
  },
  beforeRouteLeave(_, from) {
    savePageState(from, { activeTab: this.activeTab, selectedAlbumId: this.selectedAlbumId })
  },
  beforeUnmount() {
    this.albumRequest++
    this.photoRequest++
  },
  methods: {
    mediaCardUrl,
    async loadAlbums() {
      const request = ++this.albumRequest
      this.loadingAlbums = true
      this.albumsFailed = false
      try {
        const data = await getAlbumList()
        if (request !== this.albumRequest) return
        if (!Array.isArray(data)) throw new Error('相册列表格式异常')
        this.albumList = data
        if (!data.some(album => album.id === this.selectedAlbumId)) {
          this.selectedAlbumId = data[0]?.id ?? null
          this.photoList = []
          this.photosFailed = false
          this.loadedAlbumId = null
          this.loadingAlbumId = null
          this.photoRequest++
        }
      } catch (error) {
        if (request !== this.albumRequest) return
        this.albumsFailed = true
        console.error('获取相册列表失败:', error)
        this.$message.error('获取相册列表失败')
      } finally {
        if (request === this.albumRequest) this.loadingAlbums = false
      }
    },
    async loadPhotos() {
      const albumId = this.photoAlbumId
      if (!albumId || this.loadingAlbumId === albumId) return
      const request = ++this.photoRequest
      this.loadingAlbumId = albumId
      this.photosFailed = false
      if (this.loadedAlbumId !== albumId) {
        this.photoList = []
        this.loadedAlbumId = null
      }
      try {
        const data = await getAlbumPhotoList({ albumId })
        if (request !== this.photoRequest || albumId !== this.selectedAlbumId) return
        if (!Array.isArray(data)) throw new Error('图片列表格式异常')
        this.photoList = data
        this.loadedAlbumId = albumId
      } catch (error) {
        if (request !== this.photoRequest || albumId !== this.selectedAlbumId) return
        this.photosFailed = true
        console.error('获取相册图片失败:', error)
        this.$message.error('获取相册图片失败')
      } finally {
        if (request === this.photoRequest) this.loadingAlbumId = null
      }
    },
    openPhotoTab(album) {
      this.activeTab = 'photo'
      this.selectedAlbumId = album.id
    },
    openAlbumAddDialog() {
      this.isAlbumEdit = false
      this.albumForm = { id: null, title: '', description: '', sort: 0 }
      this.albumDialogVisible = true
    },
    openAlbumEditDialog(row) {
      this.isAlbumEdit = true
      this.albumForm = {
        id: row.id,
        title: row.title || '',
        description: row.description || '',
        sort: row.sort ?? 0
      }
      this.albumDialogVisible = true
    },
    async submitAlbumForm() {
      if (!this.albumForm.title || !this.albumForm.title.trim()) {
        this.$message.warning('请输入相册标题')
        return
      }
      const payload = {
        id: this.albumForm.id,
        title: this.albumForm.title.trim(),
        description: this.albumForm.description,
        sort: this.albumForm.sort
      }
      try {
        if (this.isAlbumEdit) {
          await updateAlbum(payload)
          this.$message.success('相册更新成功')
        } else {
          await addAlbum(payload)
          this.$message.success('相册新增成功')
        }
        this.albumDialogVisible = false
        await this.loadAlbums()
      } catch (error) {
        console.error('保存相册失败:', error)
        this.$message.error('保存相册失败')
      }
    },
    removeAlbum(row) {
      this.$confirm(`确定删除相册 "${row.title}" 吗？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
        .then(async () => {
          await deleteAlbum({ id: row.id })
          this.$message.success('删除成功')
          if (this.selectedAlbumId === row.id) {
            this.selectedAlbumId = null
            this.photoList = []
          }
          await this.loadAlbums()
        })
        .catch(() => {})
    },
    setAsDefaultCoverSource(row) {
      this.$confirm(`将相册 "${row.title}" 设为文章默认封面来源？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
        .then(async () => {
          await setDefaultCoverAlbum({ id: row.id })
          this.$message.success('已设置为默认封面来源相册')
          await this.loadAlbums()
        })
        .catch(() => {})
    },
    openPhotoAddDialog() {
      this.isPhotoEdit = false
      this.photoForm = {
        id: null,
        albumId: this.selectedAlbumId || null,
        imageUrl: '',
        caption: '',
        sort: 0
      }
      this.photoDialogVisible = true
    },
    openPhotoEditDialog(row) {
      this.isPhotoEdit = true
      this.photoForm = {
        id: row.id,
        albumId: row.albumId,
        imageUrl: row.imageUrl || '',
        caption: row.caption || '',
        sort: row.sort ?? 0
      }
      this.photoDialogVisible = true
    },
    async submitPhotoForm() {
      if (!this.photoForm.albumId) {
        this.$message.warning('请选择相册')
        return
      }
      if (!this.photoForm.imageUrl || !this.photoForm.imageUrl.trim()) {
        this.$message.warning('请输入图片URL')
        return
      }
      const payload = {
        id: this.photoForm.id,
        albumId: this.photoForm.albumId,
        imageUrl: this.photoForm.imageUrl.trim(),
        caption: this.photoForm.caption,
        sort: this.photoForm.sort
      }
      try {
        if (this.isPhotoEdit) {
          await updateAlbumPhoto(payload)
          this.$message.success('图片更新成功')
        } else {
          await addAlbumPhoto(payload)
          this.$message.success('图片新增成功')
        }
        this.photoDialogVisible = false
        this.selectedAlbumId = payload.albumId
        await this.loadPhotos()
      } catch (error) {
        console.error('保存图片失败:', error)
        this.$message.error('保存图片失败')
      }
    },
    removePhoto(row) {
      this.$confirm('确定删除该图片吗？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
        .then(async () => {
          await deleteAlbumPhoto({ id: row.id })
          this.$message.success('删除成功')
          await this.loadPhotos()
        })
        .catch(() => {})
    }
  }
}
</script>

<style scoped>
.toolbar-select {
  width: 240px;
}

@media (max-width: 768px) {
  .toolbar-select {
    width: 100%;
  }
}
</style>
