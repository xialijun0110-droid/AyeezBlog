// src/api/index.js
import axios from 'axios';
import { publicRead } from './publicRead.js';

// 后端地址：
// - 生产/手机访问：默认同域（由 nginx/网关反代到后端），避免写死 localhost 导致移动端请求失败
// - 开发环境：可用 VITE_API_BASE_URL 覆盖，或使用 vite proxy（见 vite.config.js）
const BASE_URL = (import.meta && import.meta.env && import.meta.env.VITE_API_BASE_URL) ? import.meta.env.VITE_API_BASE_URL : '/';


// 创建 axios 实例
const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 10000, // 请求超时时间
  headers: {
    'Content-Type': 'application/json',
  },
});

// 封装通用请求方法
export const request = async (method, url, data = null, signal) => {
  try {
    const response = method === 'GET'
      ? await publicRead(timeout => {
          signal?.throwIfAborted();
          return apiClient({ method, url, data, timeout, signal });
        })
      : await apiClient({ method, url, data });
    return response.data;
  } catch (error) {
    if (!signal?.aborted) console.error('API 请求失败:', error);
    throw error;
  }
};

// 封装具体的 API 接口
// 后端统一前缀：/api
export const fetchLogs = () => request('GET', '/api/logs');

// 获取文章列表（支持分页）
export const fetchPosts = (
  page = 1,
  pageSize = 10,
  orderBy = 'update_time',
  orderType = 'desc',
  { topic, featured, includeTopics, signal } = {},
) => {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    orderBy,
    orderType,
  });
  if (includeTopics) params.set('includeTopics', 'true');
  if (topic) params.set('topic', topic);
  if (typeof featured === 'boolean') params.set('featured', String(featured));
  return request('GET', `/api/post/list?${params.toString()}`, null, signal);
};

// 只预取首次访问首页的第一页。消费后即清除，翻页、筛选和手动重试仍实时查询。
export const HOME_PAGE_SIZE = 10;
let initialFeed;
export function preloadHomeFeed() {
  initialFeed = fetchPosts(1, HOME_PAGE_SIZE).catch(() => null);
}

export function takeHomeFeed() {
  const task = initialFeed;
  initialFeed = undefined;
  return task;
}

// 首页固定每页 10 篇。严格模式下接口可能每页返回 12 篇，首页第二页要取第 11–20 篇。
export async function fetchHomePage(page, filter, { initial, serverPageSize = HOME_PAGE_SIZE } = {}) {
  async function read(number, preload) {
    const response = await (preload || fetchPosts(number, HOME_PAGE_SIZE, 'update_time', 'desc', filter));
    const { rows, total } = response?.data || {};
    const pageSize = response?.data?.pageSize ?? HOME_PAGE_SIZE;
    if (response?.code !== 200 || !Array.isArray(rows) || !Number.isSafeInteger(total) || total < 0 ||
        !Number.isSafeInteger(pageSize) || pageSize < 1) {
      throw new Error('文章分页响应格式错误');
    }
    return { rows, total, pageSize };
  }

  // 上一次的页大小只用于预估首个请求，实际范围以本次响应为准。
  const requested = Math.floor((page - 1) * HOME_PAGE_SIZE / serverPageSize) + 1;
  const first = await read(requested, initial);
  const { total, pageSize } = first;
  const totalPages = Math.max(1, Math.ceil(total / HOME_PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const start = (current - 1) * HOME_PAGE_SIZE;
  const end = Math.min(start + HOME_PAGE_SIZE, total);
  const pages = [];
  for (let n = Math.floor(start / pageSize) + 1; n <= Math.ceil(end / pageSize); n++) {
    pages.push(n === requested ? first : read(n));
  }
  const parts = await Promise.all(pages);
  if (parts.some(part => part.pageSize !== pageSize || part.total !== total)) {
    throw new Error('文章列表已更新，请重新加载');
  }
  const offset = start % pageSize;
  const rows = parts.flatMap(part => part.rows).slice(offset, offset + end - start);
  return { rows, total, page: current, totalPages, serverPageSize: pageSize };
}

// 归档和评论聚合按服务端实际页大小读取，兼容严格模式。
async function fetchAllPages(readPage, label) {
  const items = [];
  for (let page = 1; ; page++) {
    const { data } = await readPage(page);
    if (!Array.isArray(data?.rows) || !Number.isSafeInteger(data.total) || !Number.isInteger(data.pageSize) || data.pageSize < 1) {
      throw new Error(label + '分页响应格式错误');
    }
    items.push(...data.rows);
    if (!data.rows.length || page * data.pageSize >= data.total) {
      return items;
    }
  }
}

export const fetchAllPosts = (options = {}) =>
  fetchAllPages(page => fetchPosts(page, 50, 'update_time', 'desc', options), '文章');

const readPost = id => request('GET', `/api/post/get?${new URLSearchParams({ id })}`);
let initialPost;

// 只预取整页直达的文章。组件尚未挂载时也要接住失败，交给原来的 404 和重试逻辑。
export function preloadPost(id) {
  const result = readPost(id).then(value => ({ value }), error => ({ error }));
  initialPost = { id, result };
}

export async function fetchPostById(id) {
  const first = initialPost;
  initialPost = undefined;
  if (!first || first.id !== id) return readPost(id);
  const result = await first.result;
  if ('error' in result) throw result.error;
  return result.value;
}

// 获取站点统计（PV/UV）
export const fetchSiteStats = () => request('GET', '/api/post/stats');

// 获取友链分组列表（固定原路径）
export const fetchLinks = () => request('GET', '/api/links/list');

// 关于页追番列表（后端 blog_about_anime，按 sort 排序）
export const fetchAboutAnimeList = () => request('GET', '/api/about/anime/list');

// 相册列表（前台）
export const fetchAlbums = () => request('GET', '/api/album/list');

// 相册详情（前台）
export const fetchAlbumById = (id) => request('GET', `/api/album/get?id=${id}`);

// 说说（朋友圈）
export const fetchTalks = (
  page = 1,
  pageSize = 10,
  orderBy = 'created_at',
  orderType = 'desc',
  signal,
) => {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    orderBy,
    orderType,
  });
  return request('GET', `/api/talk/list?${params.toString()}`, null, signal);
};

export const fetchAllTalks = ({ signal } = {}) =>
  fetchAllPages(page => fetchTalks(page, 50, 'created_at', 'desc', signal), '说说');

export const fetchTalkById = (id) => {
  return request('GET', `/api/talk/get?id=${id}`);
};

// 说说侧边栏配置
export const fetchTalkSidebar = () => request('GET', '/api/talk/sidebar/get');

// 上报一次访问
export const trackSiteVisit = (visitorKey, path = '/') => {
  const params = new URLSearchParams({ path });
  return apiClient.post(`/api/post/stats/track?${params.toString()}`, null, {
    headers: {
      'X-Visitor-Key': visitorKey,
    },
  }).then((res) => res.data);
};
