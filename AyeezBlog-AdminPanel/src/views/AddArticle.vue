<template>
  <div v-loading="loading" class="add-article page-card" :inert="submitting">
    <header class="article-page-header">
      <div class="article-page-header__text">
        <h1 class="article-page-title">{{ isEdit ? '编辑文章' : '添加文章' }}</h1>
        <p class="article-page-desc">
          填写元数据与正文；左侧编辑 Markdown，右侧实时预览。修改表单会同步到 Front-Matter。
        </p>
      </div>
    </header>

    <WriterTools :id="articleId" :title="form.title" :content="markdownContent"
      @apply="applyWriting" @restore="restoreVersion" />
    <el-alert v-if="savedDraft" type="warning" :closable="false" style="margin-bottom:12px">
      发现此浏览器的本地草稿 · {{ savedDraft.time }}
      <el-button @click="restoreDraft" text>载入</el-button>
      <el-button @click="forgetDraft" text>丢弃</el-button>
    </el-alert>
    <p role="status" style="color:var(--quiet);font-size:13px">{{draftStatus || '自动保存仅在本机浏览器生效。提交文章后内容将公开。'}}</p>
    <div class="article-meta-grid">
      <section class="article-panel">
        <h2 class="article-panel__title">基本信息</h2>
        <el-form :model="form" label-position="top" class="article-form">
          <el-form-item label="文章标题">
            <el-input v-model="form.title" placeholder="请输入文章标题" clearable />
          </el-form-item>
          <div class="article-form__row">
            <el-form-item label="标签" class="article-form__grow">
              <el-input v-model="form.tags" placeholder="多个标签用逗号分隔" clearable />
            </el-form-item>
            <el-form-item label="分类" class="article-form__grow">
              <el-input v-model="form.category" placeholder="请输入分类" clearable />
            </el-form-item>
          </div>
          <el-form-item label="描述">
            <el-input
              v-model="form.description"
              type="textarea"
              placeholder="列表或摘要中显示的简短描述；留空保存时若已开启后端 AI，将自动生成"
              :rows="3"
              resize="none"
            />
            <div class="description-ai-actions">
              <el-button
                type="primary"
                plain
                :loading="aiDescriptionLoading"
                :disabled="loading"
                @click="generateDescriptionByAi"
              >
                生成简介（独立 DeepSeek 服务）
              </el-button>
            </div>
            <p v-if="aiDescriptionLoading && aiDescriptionHint" class="ai-progress-hint">
              {{ aiDescriptionHint }}
            </p>
          </el-form-item>
          <el-form-item label="封面链接">
            <el-input v-model="form.cover" placeholder="https://…" clearable />
          </el-form-item>
          <el-form-item label="AI 生图补充说明（可选）" class="cover-ai-prompt-item">
            <el-input
              v-model="coverAiUserPrompt"
              type="textarea"
              :rows="2"
              placeholder="对封面构图、配色、主体元素等提出要求；留空则仅按标题与简介自动生成"
              maxlength="300"
              show-word-limit
              resize="none"
            />
            <p class="cover-ai-prompt-hint">会拼入发送给即梦的正向提示词，与下方「AI 生成封面」按钮配合使用。</p>
          </el-form-item>
          <el-form-item label="封面操作" class="cover-actions-form-item">
            <div class="cover-upload-row">
              <el-upload
                class="cover-upload"
                :show-file-list="false"
                accept="image/*"
                :http-request="uploadCoverToQiniu"
                :disabled="coverUploading"
              >
                <el-button :loading="coverUploading" type="primary" plain>
                  {{ coverUploading ? '正在上传封面…' : '选择图片并上传' }}
                </el-button>
              </el-upload>
              <el-progress
                v-if="coverUploading"
                :percentage="coverUploadProgress"
                :stroke-width="10"
                status="success"
                class="cover-upload-progress"
              />
              <el-button
                v-if="form.cover"
                :disabled="coverUploading"
                type="info"
                plain
                @click="form.cover = ''"
              >
                清空封面
              </el-button>
              <el-button
                type="success"
                plain
                :loading="aiCoverLoading"
                :disabled="loading || coverUploading"
                @click="generateCoverByAi"
              >
                AI 生成封面（即梦）
              </el-button>
            </div>
            <p v-if="aiCoverLoading && aiCoverHint" class="ai-progress-hint">
              {{ aiCoverHint }}
            </p>
          </el-form-item>
          <div class="cover-preview-wrap cover-preview-wrap--meta">
            <span class="cover-preview-label">封面预览</span>
            <div v-if="coverPreviewSrc" class="cover-preview-frame">
              <img
                v-show="!coverPreviewError"
                :src="coverPreviewSrc"
                alt="封面预览"
                class="cover-preview-img"
                @error="coverPreviewError = true"
                @load="coverPreviewError = false"
              />
              <p v-if="coverPreviewError" class="cover-preview-fallback">图片无法加载，请检查链接</p>
            </div>
            <div v-else class="cover-preview-empty">填写链接后在此显示缩略图</div>
          </div>
        </el-form>
      </section>

      <section class="article-panel article-panel--aside">
        <h2 class="article-panel__title">发布与展示</h2>
        <el-form :model="form" label-position="top" class="article-form">
          <el-form-item label="短链接（abbrlink）">
            <el-input v-model="form.abbrlink" placeholder="可填字母、数字、横线或下划线" :disabled="isEdit" maxlength="64" clearable />
          </el-form-item>
          <div class="article-form__row article-form__row--dates">
            <el-form-item label="创建时间">
              <el-date-picker
                v-model="form.date"
                type="date"
                placeholder="日期"
                format="YYYY-MM-DD"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
            <el-form-item label="更新时间">
              <el-date-picker
                v-model="form.updated"
                type="date"
                placeholder="日期"
                format="YYYY-MM-DD"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </div>
          <el-form-item label="列表角标">
            <div class="badge-switch-row">
              <div class="badge-switch-item">
                <span class="badge-switch-item__label">置顶</span>
                <el-switch v-model="form.pinned" />
              </div>
              <div class="badge-switch-item">
                <span class="badge-switch-item__label">推荐</span>
                <el-switch v-model="form.featured" />
              </div>
              <div class="badge-switch-item">
                <span class="badge-switch-item__label">正在编辑（仍公开）</span>
                <el-switch v-model="form.editing" />
              </div>
              <div class="badge-switch-item">
                <span class="badge-switch-item__label">水</span>
                <el-switch v-model="form.water" />
              </div>
            </div>
          </el-form-item>
        </el-form>
      </section>
    </div>

    <section class="article-panel article-panel--editor">
      <div class="editor-split">
        <div class="editor-pane editor-pane--source">
          <div class="editor-pane__head">
            <span class="editor-pane__label">Markdown 源码</span>
            <MediaUpload ref="bodyUpload" folder="articles" label="插入图片" @uploaded="insertMedia" />
          </div>
          <div class="editor-pane__body">
            <el-input
              ref="sourceEditor"
              v-model="markdownContent"
              type="textarea"
              placeholder="支持 Front-Matter；正文使用 Markdown 编写"
              :autosize="false"
              class="editor-textarea"
              @input="parseFrontMatter(true)"
            />
          </div>
        </div>
        <div class="editor-pane editor-pane--preview">
          <div class="editor-pane__head">
            <span class="editor-pane__label">正文预览</span>
            <span class="editor-pane__hint">Markdown 渲染</span>
          </div>
          <div class="preview-pane-scroll">
            <p v-if="failedPreviewBody" role="alert">正文预览失败。<el-button text @click="renderPreview(failedPreviewBody)">重试</el-button></p>
            <p v-else-if="previewPending && !renderedHtml" role="status">正在加载预览…</p>
            <div v-else class="md-preview" v-html="renderedHtml"></div>
          </div>
        </div>
      </div>
    </section>

    <footer class="article-actions">
      <el-button size="large" @click="resetForm">重置</el-button>
      <el-button type="primary" :loading="submitting" size="large" @click="submitArticle">
        {{ isEdit ? '保存修改' : '提交文章' }}
      </el-button>
    </footer>
  </div>
</template>

<script>
import { ElDatePicker, ElProgress, ElUpload } from 'element-plus'
import WriterTools from '../components/WriterTools.vue';
import fm from 'front-matter';
import { dump } from 'js-yaml';
import MediaUpload from '@/components/MediaUpload.vue'
import { goBack, previousPage } from '@/utils/navigation'
import { addPost, getPostDetail, updatePost, uploadQiniuImage, generateArticleDescription, generateArticleCover } from '../api/index';

export default {
  components: { ElDatePicker, ElProgress, ElUpload, WriterTools, MediaUpload },
  data() {
    return {
      loading: false,
      submitting: false,
      savedDraft: null,
      draftStatus: '',
      draftReady: false,
      draftKey: this.$route.params.id ? 'ayeez.draft.v1.post.' + this.$route.params.id : 'ayeez.draft.v1.new',
      draftDirty: false,
      draftTimer: null,
      previewTimer: null,
      previewRevision: 0,
      previewPending: false,
      failedPreviewBody: '',
      /** 从表单写回 Markdown 时跳过 parse 对表单的覆盖，避免循环 */
      suppressParseToForm: false,
      /** 正在从 Markdown 解析回填表单，禁止触发表单→正文同步 */
      syncingFromParse: false,
      /** 加载文章或程序写 Markdown 时不应触发表单→正文同步 */
      suppressFormWatch: false,
      _formSyncTimer: null,
      form: {
        title: '',
        tags: '',
        category: '',
        description: '',
        cover: '',
        abbrlink: '',
        date: '', // 创建时间
        updated: '', // 更新时间
        pinned: false,
        featured: false,
        editing: false,
        water: false
      },
      // 保存从 front-matter 解析出来的原始结构，提交时优先用它
      parsedFrontMatter: {
        tags: [],
        categories: []
      },
      markdownContent: '',
      renderedHtml: '',
      coverPreviewError: false,
      coverUploading: false,
      coverUploadProgress: 0,
      aiDescriptionLoading: false,
      aiCoverLoading: false,
      aiDescriptionHint: '',
      aiCoverHint: '',
      _aiDescHintTimer: null,
      _aiCoverHintTimer: null,
      /** 仅用于 AI 封面，不写入文章数据 */
      coverAiUserPrompt: ''
    };
  },
  computed: {
    isEdit() {
      return Boolean(this.$route.params && this.$route.params.id);
    },
    articleId() {
      return (this.$route.params && this.$route.params.id) || '';
    },
    coverPreviewSrc() {
      return this.normalizeCoverUrl(this.form.cover);
    }
  },
  watch: {
    markdownContent() { this.queueDraft(); },
    coverPreviewSrc() {
      this.coverPreviewError = false;
    },
    form: {
      deep: true,
      handler() {
        if (this.suppressFormWatch || this.loading || this.syncingFromParse) return;
        this.queueDraft();
        clearTimeout(this._formSyncTimer);
        this._formSyncTimer = setTimeout(() => {
          this.applyFormToMarkdown();
        }, 200);
      }
    }
  },
  beforeRouteLeave(to) {
    if (to.name !== 'Login') return this.confirmLeave();
  },
  beforeRouteUpdate(to, from) {
    if (to.params.id !== from.params.id) return this.confirmLeave();
  },
  beforeUnmount() {
    this.disposed = true;
    window.removeEventListener('pagehide', this.saveDraft);
    this.saveDraft();
    clearTimeout(this.draftTimer);
    this.cancelPreview();
    clearTimeout(this._formSyncTimer);
    this.clearAiHintTimers();
  },
  async created() {
    if (this.isEdit) {
      await this.loadArticle();
    }
    await this.$nextTick();
    if (this.disposed) return;
    try {
      this.savedDraft = JSON.parse(localStorage.getItem(this.draftKey) || 'null');
    } catch { this.draftStatus = '当前浏览器无法读取草稿'; }
    this.draftReady = true;
    window.addEventListener('pagehide', this.saveDraft);
  },
  methods: {
    confirmLeave() {
      if (!this.draftReady) return true;
      if (this.submitting) {
        this.$message.warning('正在提交文章，请稍候');
        return false;
      }
      // 正常返回前先落盘。旧草稿待处理或本地空间不足时不能静默丢掉本次输入。
      this.saveDraft();
      const pending = this.$refs.bodyUpload?.busy || this.coverUploading || this.aiCoverLoading || this.aiDescriptionLoading;
      if (!this.draftDirty && !pending) return true;
      const message = this.draftDirty ? '当前改动未能保存为本地草稿，离开后将丢失。' : '上传或生成尚未完成，离开后结果不会填入文章。';
      return this.$confirm(message, '离开页面', {
        type: 'warning', confirmButtonText: '放弃并离开', cancelButtonText: '继续编辑'
      }).then(() => true, () => false);
    },
    insertMedia(url) {
      const editor = this.$refs.sourceEditor?.textarea;
      const text = this.markdownContent || '';
      const pos = editor?.selectionStart || text.length;
      const image = '\n\n![图片](' + url + ')\n\n';
      this.markdownContent = text.slice(0, pos) + image + text.slice(pos);
      this.parseFrontMatter();
      this.$nextTick(() => {
        editor?.focus();
        editor?.setSelectionRange(pos + image.length, pos + image.length);
      });
    },
    queueDraft() {
      if (!this.draftReady || this.loading || this.submitting) return;
      this.draftDirty = true;
      if (this.savedDraft) return;
      clearTimeout(this.draftTimer);
      this.draftTimer = setTimeout(this.saveDraft, 900);
    },
    saveDraft() {
      if (!this.draftReady || !this.draftDirty || this.savedDraft) return;
      try {
        const time = new Date().toLocaleString();
        const draft = { form: this.form, content: this.markdownContent, time };
        localStorage.setItem(this.draftKey, JSON.stringify(draft));
        this.draftDirty = false;
        this.draftStatus = '本地草稿已保存 · ' + time;
      } catch { this.draftStatus = '草稿保存失败，请备份正文'; }
    },
    forgetDraft() {
      const keepCurrent = this.savedDraft && this.draftDirty;
      try {
        localStorage.removeItem(this.draftKey);
        this.savedDraft = null;
        this.draftStatus = '';
        this.draftDirty = false;
        if (keepCurrent) this.queueDraft();
      } catch { this.draftStatus = '无法移除浏览器草稿'; }
    },
    restoreDraft() {
      const draft = this.savedDraft;
      this.savedDraft = null;
      this.markdownContent = draft.content;
      this.parseFrontMatter();
      Object.assign(this.form, draft.form);
      this.$nextTick(this.applyFormToMarkdown);
    },
    restoreVersion(old) {
      this.markdownContent = old.content;
      this.parseFrontMatter();
      for (const key of ['title', 'description', 'cover', 'date', 'updated']) this.form[key] = old[key] || '';
      for (const key of ['pinned','featured','editing','water']) this.form[key] = Boolean(old[key]);
      this.$nextTick(this.applyFormToMarkdown);
      this.$message.success('已载入旧版，点击保存修改后才会发布');
    },
    applyWriting(action, text) {
      if (action === 'title') this.form.title = text.slice(0, 255);
      if (action === 'summary') this.form.description = text.slice(0, 255);
      if (action === 'tags') this.form.tags = text.replace(/，/g, ',');
      if (action === 'cover') this.coverAiUserPrompt = text.slice(0, 300);
      if (action === 'continue' || action === 'polish') {
        const parsed = fm(this.markdownContent);
        const body = action === 'polish' ? text : parsed.body + '\n\n' + text;
        this.markdownContent = this.assembleMarkdownWithFrontMatter(
          { ...parsed.attributes, ...this.buildAttributesFromForm() }, body);
        this.parseFrontMatter();
      }
    },
    clearAiHintTimers() {
      if (this._aiCoverHintTimer) {
        clearInterval(this._aiCoverHintTimer);
        this._aiCoverHintTimer = null;
      }
      if (this._aiDescHintTimer) {
        clearInterval(this._aiDescHintTimer);
        this._aiDescHintTimer = null;
      }
      this.aiCoverHint = '';
      this.aiDescriptionHint = '';
    },
    startCoverAiHintRotation() {
      const hints = [
        '已向即梦提交文生图请求，出图较慢请稍候（通常需数十秒）…',
        '即梦正在绘制封面，请继续等待…',
        '封面生成和保存可能需要几分钟，请稍候…'
      ];
      let step = 0;
      this.aiCoverHint = hints[0];
      this._aiCoverHintTimer = setInterval(() => {
        step = Math.min(step + 1, hints.length - 1);
        this.aiCoverHint = hints[step];
      }, 14000);
    },
    startDescriptionAiHintRotation() {
      const hints = ['正在调用 DeepSeek 生成简介…', '模型输出中，请稍候…'];
      let step = 0;
      this.aiDescriptionHint = hints[0];
      this._aiDescHintTimer = setInterval(() => {
        step = Math.min(step + 1, hints.length - 1);
        this.aiDescriptionHint = hints[step];
      }, 7000);
    },
    async generateCoverByAi() {
      const description = (this.form.description || '').trim();
      if (!description) {
        this.$message.warning('请先填写简介（描述），或点击上方「根据正文生成简介」');
        return;
      }
      this.clearAiHintTimers();
      this.aiCoverLoading = true;
      this.startCoverAiHintRotation();
      this.$message.info({
        message: '封面生成中，可能需要 1～3 分钟，请勿关闭或刷新页面',
        duration: 8000,
        showClose: true
      });
      try {
        const data = await generateArticleCover({
          title: (this.form.title || '').trim(),
          description,
          coverPrompt: (this.coverAiUserPrompt || '').trim()
        });
        if (this.disposed) return;
        const url = data && data.coverUrl ? String(data.coverUrl).trim() : '';
        if (!url) {
          this.$message.error('未返回封面地址');
          return;
        }
        this.form.cover = this.normalizeCoverUrl(url);
        this.coverPreviewError = false;
        this.$message.success('封面已生成并保存');
      } catch (error) {
        if (this.disposed) return;
        const msg = this.pickAxiosErrorMessage(error, '生成封面失败');
        this.$message.error(msg);
        console.error('AI 生成封面失败:', error);
      } finally {
        this.clearAiHintTimers();
        this.aiCoverLoading = false;
      }
    },
    async generateDescriptionByAi() {
      const content = (this.markdownContent || '').trim();
      if (!content) {
        this.$message.warning('请先编写正文 Markdown');
        return;
      }
      this.clearAiHintTimers();
      this.aiDescriptionLoading = true;
      this.startDescriptionAiHintRotation();
      this.$message.info({
        message: '正在生成简介，请稍候',
        duration: 4000,
        showClose: true
      });
      try {
        const data = await generateArticleDescription({
          title: (this.form.title || '').trim(),
          content
        });
        if (this.disposed) return;
        const desc = data && data.description ? String(data.description).trim() : '';
        if (!desc) {
          this.$message.error('未返回有效简介');
          return;
        }
        this.form.description = desc;
        this.$message.success('已生成简介，可继续编辑后保存');
      } catch (error) {
        if (this.disposed) return;
        const msg = this.pickAxiosErrorMessage(error, '生成简介失败');
        this.$message.error(msg);
        console.error('AI 生成简介失败:', error);
      } finally {
        this.clearAiHintTimers();
        this.aiDescriptionLoading = false;
      }
    },
    pickAxiosErrorMessage(error, fallback) {
      if (!error) return fallback;
      const d = error.response && error.response.data;
      if (d && typeof d.message === 'string' && d.message.trim()) {
        return d.message.trim();
      }
      if (typeof error.message === 'string' && error.message.trim()) {
        return error.message.trim();
      }
      return fallback;
    },
    normalizeCoverUrl(url) {
      const raw = (url || '').trim();
      if (!raw) return '';
      if (raw.startsWith('/api/media/images/')) return raw
      if (/^https?:\/\//i.test(raw)) return raw;
      if (/^\/\//.test(raw)) return `https:${raw}`;
      return `https://${raw}`;
    },
    async uploadCoverToQiniu(options) {
      const { file, onProgress, onSuccess, onError } = options || {};
      if (!file) {
        onError && onError(new Error('未选择文件'));
        return;
      }
      this.coverUploading = true;
      this.coverUploadProgress = 0;
      try {
        const { url, key } = await uploadQiniuImage(file, 'covers', (evt) => {
          if (!evt || !evt.total) return;
          const percent = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
          this.coverUploadProgress = percent;
          onProgress && onProgress({ percent });
        });
        if (this.disposed) return;
        this.form.cover = url;
        this.coverUploadProgress = 100;
        this.$message.success('封面上传成功，已自动填入链接');
        onSuccess && onSuccess({ url, key });
      } catch (e) {
        if (this.disposed) return;
        console.error('封面上传失败:', e);
        const serverMsg = e?.response?.data?.error || e?.response?.data?.message || '';
        this.$message.error(serverMsg || (e && e.message ? e.message : '封面上传失败'));
        onError && onError(e);
      } finally {
        this.coverUploading = false;
        this.coverUploadProgress = 0;
      }
    },
    normalizeToArray(value) {
      if (value == null) return [];
      if (Array.isArray(value)) return value.map(v => String(v)).filter(Boolean);
      if (typeof value === 'string') {
        // 兼容用户手动在输入框里用逗号分隔
        return value.split(',').map(s => s.trim()).filter(Boolean);
      }
      return [String(value)];
    },
    formatToYmd(value) {
      if (!value) return '';
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return '';
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    },
    async loadArticle() {
      this.loading = true;
      this.suppressFormWatch = true;
      try {
        const post = await getPostDetail({ id: this.articleId });
        if (this.disposed) return;
        if (!post) {
          this.$message.error('文章不存在或已被删除');
          goBack(this.$router, '/article');
          return;
        }
        this.form.title = post.title || '';
        this.form.description = post.description || '';
        this.form.cover = this.normalizeCoverUrl(post.cover || '');
        // 文章主键即 abbrlink；勿仅用 YAML，避免解析后覆盖为空
        this.form.abbrlink =
          post.id != null && String(post.id).trim() !== ''
            ? String(post.id).trim()
            : String(this.articleId || '');
        this.form.date = this.formatToYmd(post.createTime);
        this.form.updated = this.formatToYmd(post.updateTime);
        this.form.pinned = Boolean(post.pinned);
        this.form.featured = Boolean(post.featured);
        this.form.editing = Boolean(post.editing);
        this.form.water = Boolean(post.water);
        this.markdownContent = post.content || '';

        const columns = { ...this.form };
        // 列值包含后端生成的摘要，回显时不能被旧的 Markdown 元数据覆盖。
        this.parseFrontMatter();
        Object.assign(this.form, columns, { tags: this.form.tags, category: this.form.category });
      } catch (error) {
        if (this.disposed) return;
        console.error('获取文章详情失败:', error);
        this.$message.error('获取文章详情失败，请稍后再试');
      } finally {
        this.loading = false;
        this.$nextTick(() => {
          this.suppressFormWatch = false;
        });
      }
    },
    buildAttributesFromForm() {
      const tags = this.normalizeToArray(this.form.tags);
      const categories = this.normalizeToArray(this.form.category);
      return {
        title: this.form.title || '',
        tags,
        categories,
        description: this.form.description != null ? String(this.form.description) : '',
        cover: this.form.cover || '',
        abbrlink: this.form.abbrlink || '',
        date: this.form.date || '',
        updated: this.form.updated || '',
        pinned: !!this.form.pinned,
        featured: !!this.form.featured,
        editing: !!this.form.editing,
        water: !!this.form.water
      };
    },
    assembleMarkdownWithFrontMatter(attributes, body) {
      const yamlStr = dump(attributes, { lineWidth: -1, sortKeys: true, noRefs: true })
        .replace(/\n$/, '');
      return `---\n${yamlStr}\n---\n\n${body}`;
    },
    applyFormToMarkdown() {
      if (this.suppressFormWatch || this.loading || this.syncingFromParse) return;
      try {
        const parsed = fm(this.markdownContent || '');
        const body = parsed.body != null ? parsed.body : '';
        const prev = parsed.attributes && typeof parsed.attributes === 'object' ? { ...parsed.attributes } : {};
        const fromForm = this.buildAttributesFromForm();
        const merged = { ...prev, ...fromForm };
        if (merged.categories != null) delete merged.category;
        const next = this.assembleMarkdownWithFrontMatter(merged, body);
        if (next === this.markdownContent) return;

        this.suppressParseToForm = true;
        this.markdownContent = next;
        this.parsedFrontMatter.tags = this.normalizeToArray(this.form.tags);
        this.parsedFrontMatter.categories = this.normalizeToArray(this.form.category);

        // 表单只修改元数据，原正文的预览和已排队的渲染均可继续使用。
        this.$nextTick(() => {
          this.suppressParseToForm = false;
        });
      } catch (error) {
        console.error('同步表单到 Front-Matter 失败:', error);
        this.suppressParseToForm = false;
      }
    },
    cancelPreview() {
      clearTimeout(this.previewTimer);
      this.previewRevision++;
      this.previewPending = false;
      this.failedPreviewBody = '';
    },
    async renderPreview(body) {
      if (!body.trim()) {
        this.renderedHtml = '';
        return;
      }
      const revision = this.previewRevision;
      this.previewPending = !this.renderedHtml;
      this.failedPreviewBody = '';
      try {
        // dollars 模式至少需要两个 $。有公式时并行加载两部分，空白编辑器不请求预览资源。
        const [{ renderArticlePreview }, math] = await Promise.all([
          import('../utils/articlePreview.js'),
          body.indexOf('$') !== body.lastIndexOf('$') ? import('../utils/articleMath.js') : null
        ]);
        // 首次下载期间可能已经继续输入、重置或离开页面。
        if (revision !== this.previewRevision) return;
        this.renderedHtml = renderArticlePreview(body, math?.default);
      } catch (error) {
        if (revision !== this.previewRevision) return;
        this.renderedHtml = '';
        this.failedPreviewBody = body;
        console.error('Markdown 预览失败:', error);
      } finally {
        if (revision === this.previewRevision) this.previewPending = false;
      }
    },
    parseFrontMatter(typing = false) {
      this.cancelPreview();
      try {
        const { attributes, body } = fm(this.markdownContent);

        if (!this.suppressParseToForm) {
          this.syncingFromParse = true;
          if (attributes.title !== undefined) this.form.title = attributes.title;
          const tagsArr = this.normalizeToArray(attributes.tags);
          const categoriesRaw =
            attributes.categories != null ? attributes.categories : attributes.category;
          const categoriesArr = this.normalizeToArray(categoriesRaw);

          this.parsedFrontMatter.tags = tagsArr;
          this.parsedFrontMatter.categories = categoriesArr;

          this.form.tags = tagsArr.join(',');
          this.form.category = categoriesArr.join(',');
          if (attributes.description != null) this.form.description = String(attributes.description);
          if (attributes.cover !== undefined) this.form.cover = this.normalizeCoverUrl(attributes.cover || '');
          // 编辑页以路由/接口中的文章 id 为准，避免 front matter 未写 abbrlink 时被清空
          if (this.isEdit) {
            this.form.abbrlink = String(this.articleId || '');
          } else {
            const fromYaml = attributes.abbrlink;
            this.form.abbrlink =
              fromYaml != null && String(fromYaml).trim() !== ''
                ? String(fromYaml).trim()
                : '';
          }

          this.form.date = this.parseDate(attributes.date);
          this.form.updated = this.parseDate(attributes.updated);

          if (attributes.pinned !== undefined) this.form.pinned = Boolean(attributes.pinned);
          if (attributes.featured !== undefined) this.form.featured = Boolean(attributes.featured);
          if (attributes.editing !== undefined) this.form.editing = Boolean(attributes.editing);
          if (attributes.water !== undefined) this.form.water = Boolean(attributes.water);
          this.$nextTick(() => {
            this.syncingFromParse = false;
          });
        }

        // 元数据仍即时回填，只合并连续键入时昂贵的全文排版和 HTML 清洗。
        if (typing) this.previewTimer = setTimeout(() => this.renderPreview(body), 120);
        else this.renderPreview(body);
      } catch (error) {
        console.error('Front-Matter 解析失败:', error);
        this.$message.error('Front-Matter 格式错误，请检查内容');
      }
    },
  //解析日期字段
  parseDate(dateString) {
    if (!dateString) return ''; // 如果为空，返回空字符串

    // 支持 YYYY-MM-DD 格式
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (dateRegex.test(dateString)) {
      return dateString; // 直接返回原始字符串
    }

    // 其他情况尝试转换为标准格式
    const date = new Date(dateString);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0]; // 返回 YYYY-MM-DD 格式
    }

    return ''; // 不合法则返回空字符串
  },
    async submitArticle() {
      if (this.submitting) return;
      if (this.savedDraft) return this.$message.warning('请先载入或丢弃当前本地草稿');
      clearTimeout(this._formSyncTimer);
      let body;
      try { body = fm(this.markdownContent).body; }
      catch { return this.$message.error('请检查 Markdown 元数据'); }
      if (!this.form.title.trim() || !body.trim()) {
        this.$message.warning('请填写完整信息');
        return;
      }

      this.applyFormToMarkdown();
      this.submitting = true;
      const postData = {
        id: this.isEdit ? this.articleId : (this.form.abbrlink || undefined),
        title: this.form.title,
        tags: (this.parsedFrontMatter.tags && this.parsedFrontMatter.tags.length > 0)
          ? this.parsedFrontMatter.tags
          : (this.form.tags ? this.form.tags.split(',').map(tag => tag.trim()).filter(Boolean) : []),
        // 后端当前接收字段名是 category（PostBody#setCategoryFromObject），这里继续发 category
        // 但来源优先用 front-matter 的 categories 数组（即你写的格式）
        category: (this.parsedFrontMatter.categories && this.parsedFrontMatter.categories.length > 0)
          ? this.parsedFrontMatter.categories
          : (this.form.category || null),
        description: this.form.description,
        cover: this.normalizeCoverUrl(this.form.cover),
        // 后端支持多种日期格式，但不接受空字符串，这里改为在为空时传 null
        date: this.form.date || null,
        updated: this.form.updated || null,
        content: this.markdownContent,
        pinned: !!this.form.pinned,
        featured: !!this.form.featured,
        editing: !!this.form.editing,
        water: !!this.form.water
      };

      try {
        if (this.isEdit) {
          await updatePost(postData);
        } else {
          await addPost(postData);
        }
        if (this.disposed) return;
        this.$message.success(this.isEdit ? '文章更新成功' : '文章提交成功');
        this.forgetDraft();
        this.draftReady = false;
        if (previousPage(this.$router)?.split(/[?#]/)[0] === '/article') goBack(this.$router, '/article');
        else this.$router.replace('/article');
      } catch (error) {
        if (this.disposed) return;
        this.submitting = false;
        this.queueDraft();
        console.error(this.isEdit ? '更新文章失败:' : '添加文章失败:', error);
        this.$message.error(this.isEdit ? '更新文章失败，请稍后再试' : '添加文章失败，请稍后再试');
      }
    },
    resetForm() {
      this.cancelPreview();
      clearTimeout(this._formSyncTimer);
      this.suppressFormWatch = true;
      this.form = {
        title: '',
        tags: '',
        category: '',
        description: '',
        cover: '',
        abbrlink: '',
        date: '',
        updated: '',
        pinned: false,
        featured: false,
        editing: false,
        water: false
      };
      this.markdownContent = '';
      this.renderedHtml = '';
      this.coverPreviewError = false;
      this.coverAiUserPrompt = '';
      this.parsedFrontMatter = { tags: [], categories: [] };
      this.$nextTick(() => {
        this.suppressFormWatch = false;
      });
    }
  }
};

</script>

<style scoped>
.add-article {
  --article-accent: var(--note);
  --article-border: var(--rule);
  --article-muted: var(--quiet);
  --article-surface: var(--wash);
  /* 两栏等高，给固定顶栏和上下各 16px 留白。 */
  --editor-pane-h: calc(100vh - var(--studio-bar-height, 0px) - 32px);

  padding: 20px 22px 24px;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 1400px;
  margin: 0 auto;
}

.article-page-header {
  margin-bottom: 20px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--article-border);
}

.article-page-title {
  margin: 0 0 8px;
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--ink);
}

.article-page-desc {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.55;
  color: var(--article-muted);
}

.article-meta-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(280px, 0.85fr);
  gap: 16px;
  margin-bottom: 16px;
  align-items: start;
}

.article-panel {
  background: var(--article-surface);
  border: 1px solid var(--article-border);
  border-radius: 12px;
  padding: 18px 20px;
}

.article-panel--editor {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0;
  overflow: visible;
}

.article-panel__title {
  margin: 0 0 14px;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--ink);
}

.article-form :deep(.el-form-item__label) {
  font-weight: 500;
  color: var(--ink);
}

.article-form__row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 16px;
}

.article-form__grow {
  min-width: 0;
}

.article-form__row--dates {
  grid-template-columns: 1fr 1fr;
}

.description-ai-actions {
  margin-top: 8px;
}

.ai-progress-hint {
  margin: 8px 0 0;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--quiet);
}

.badge-switch-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}

.badge-switch-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  background: var(--base);
  border: 1px solid var(--rule);
  border-radius: 8px;
}

.badge-switch-item__label {
  font-size: 0.8125rem;
  color: var(--ink);
}

.editor-split {
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: start;
  gap: 0;
  min-height: 260px;
}

.editor-pane {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}

.editor-pane--source {
  border-right: 1px solid var(--article-border);
  height: var(--editor-pane-h);
  max-height: var(--editor-pane-h);
}

.editor-pane__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  background: var(--wash);
  border-bottom: 1px solid var(--article-border);
}

.editor-pane__label {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--ink);
}

.editor-pane__hint {
  font-size: 0.75rem;
  color: var(--article-muted);
}

.editor-pane--source .editor-pane__body {
  display: flex;
  flex-direction: column;
}

.editor-pane__body {
  flex: 1;
  min-height: 0;
  padding: 12px 14px 14px;
  overflow: auto;
  background: var(--base);
}

.editor-textarea {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.editor-textarea :deep(.el-textarea) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.editor-textarea :deep(textarea) {
  font-family: ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.55;
  border: none;
  box-shadow: none;
  padding: 10px 12px;
  background: var(--wash);
  border-radius: 8px;
  min-height: 200px;
  height: 100% !important;
  resize: none;
}

.editor-textarea :deep(textarea:focus) {
  background: var(--base);
  outline: 2px solid var(--spot);
  outline-offset: 0;
}

/* 右侧预览：与左侧同高，占满视口，滚动浏览正文 */
.editor-pane--preview {
  position: sticky;
  top: calc(var(--studio-bar-height, 0px) + 16px);
  align-self: start;
  width: 100%;
  min-height: 0;
  height: var(--editor-pane-h);
  max-height: var(--editor-pane-h);
}

.preview-pane-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 12px 14px 14px;
  background: var(--wash);
}

.cover-preview-label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--quiet);
  margin-bottom: 8px;
}

/* 首页 Home.vue：.post-cover 为 width100% × height180px（桌面）、object-fit:cover；
   三列卡片约 320px 宽 → 16:9。此处缩小尺寸但保持同一比例与裁切方式 */
.cover-preview-wrap--meta .cover-preview-frame {
  position: relative;
  width: 100%;
  max-width: 200px;
  aspect-ratio: 16 / 9;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--rule);
  background: var(--wash);
}

.cover-preview-wrap--meta .cover-preview-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-preview-wrap--meta .cover-preview-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  max-width: 200px;
  aspect-ratio: 16 / 9;
  margin: 0;
  padding: 8px 10px;
  font-size: 0.75rem;
  line-height: 1.35;
  color: var(--quiet);
  border-radius: 10px;
  border: 1px dashed var(--rule);
  background: var(--base);
  text-align: center;
  box-sizing: border-box;
}

.cover-preview-wrap--meta .cover-preview-fallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 8px;
  font-size: 0.75rem;
  color: var(--note);
  text-align: center;
  background: var(--base);
}

.cover-preview-wrap--meta {
  margin-top: 6px;
  margin-bottom: 0;
}

.cover-ai-prompt-item {
  margin-bottom: 4px;
}

.cover-ai-prompt-hint {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--quiet);
}

.cover-actions-form-item {
  margin-bottom: 12px;
}

.cover-upload-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.cover-upload-progress {
  width: 220px;
  max-width: 100%;
}

.md-preview {
  font-size: 0.9375rem;
  line-height: 1.65;
  color: var(--ink);
  padding: 0 4px 8px;
}

.md-preview :deep(h1),
.md-preview :deep(h2),
.md-preview :deep(h3) {
  margin: 1.1em 0 0.5em;
  font-weight: 600;
  line-height: 1.35;
  color: var(--ink);
}

.md-preview :deep(h1) {
  font-size: 1.35rem;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 0.35em;
}

.md-preview :deep(p) {
  margin: 0.65em 0;
}

.md-preview :deep(a) {
  color: var(--article-accent);
}

.md-preview :deep(code) {
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 0.85em;
  background: var(--wash);
  padding: 0.15em 0.4em;
  border-radius: 4px;
}

.md-preview :deep(pre) {
  background: #242422;
  color: #f7f7f3;
  padding: 12px 14px;
  border-radius: 8px;
  overflow-x: auto;
  font-size: 0.8125rem;
}

.md-preview :deep(pre code) {
  background: none;
  padding: 0;
  color: inherit;
}

.md-preview :deep(blockquote) {
  margin: 0.75em 0;
  padding: 0.35em 0 0.35em 0.9em;
  border-left: 3px solid var(--rule);
  color: var(--ink);
  background: var(--wash);
}

.md-preview :deep(img) {
  max-width: 100%;
  max-height: 220px;
  object-fit: contain;
  border-radius: 6px;
}

.md-preview :deep(.katex-display) {
  overflow-x: auto;
  overflow-y: hidden;
}

.md-preview :deep(ul),
.md-preview :deep(ol) {
  padding-left: 1.35em;
  margin: 0.5em 0;
}

.article-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid var(--article-border);
}

@media (max-width: 1024px) {
  .article-meta-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .add-article {
    padding: 14px 12px 18px;
    --editor-pane-h: min(72vh, calc(100vh - 140px));
  }

  .article-form__row,
  .article-form__row--dates {
    grid-template-columns: 1fr;
  }

  .editor-split {
    grid-template-columns: 1fr;
    min-height: 0;
  }

  .editor-pane--source {
    border-right: none;
    border-bottom: 1px solid var(--article-border);
    height: var(--editor-pane-h);
    max-height: var(--editor-pane-h);
  }

  .editor-pane--preview {
    position: static;
    top: auto;
    height: var(--editor-pane-h);
    max-height: var(--editor-pane-h);
  }

  .cover-preview-wrap--meta .cover-preview-frame,
  .cover-preview-wrap--meta .cover-preview-empty {
    max-width: 168px;
  }

  .editor-pane--source .editor-pane__body,
  .preview-pane-scroll {
    max-height: none;
  }

  .article-actions {
    flex-direction: column-reverse;
    align-items: stretch;
  }

  .article-actions .el-button {
    width: 100%;
    margin: 0;
  }
}
</style>
