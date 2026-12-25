import { nextTick } from 'vue';
import Lenis from 'lenis';
import { motionEnabled } from '../utils/motion.js';

export const scrollOptions = {
  duration: 0.72,
  easing: (t) => 1 - Math.pow(1 - t, 5),
  smoothWheel: true,
  wheelMultiplier: 1,
  touchMultiplier: 0.5
};

// 滚轮和代码跳转最终都走 scrollTo。只有正在平滑滚动的容器需要下一帧。
export class SmoothScroll extends Lenis {
  frame = null;

  scrollTo(target, options) {
    super.scrollTo(target, options);
    if (!this.isSmooth || this.frame !== null) return;
    // 空闲时间不计入新动画，否则停留一会儿再滚动会直接跳到终点。
    this.time = performance.now();
    this.frame = requestAnimationFrame(this.advance);
  }

  advance = (time) => {
    if (this.isSmooth) this.raf(Math.max(this.time, time));
    // 滚动回调也可能销毁实例，避免把已取消的循环再次唤醒。
    if (this.frame !== null) this.frame = this.isSmooth ? requestAnimationFrame(this.advance) : null;
  };

  destroy() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    super.destroy();
  }
}

let lenisInstance = null;
let navigation = 0;
let cancelRestore;

// 列表可能在接口返回后才撑开。只在首帧无法到达原位置时等待，用户接管后不再抢滚动。
function waitForPageHeight(top) {
  const canReach = () => document.documentElement.scrollHeight - window.innerHeight >= top;
  if (!(top > 0) || !document.body || canReach() || typeof ResizeObserver === 'undefined') return;
  const input = new AbortController();
  const observer = new ResizeObserver(() => {
    if (input.signal.aborted || !canReach()) return;
    cancel();
    if (lenisInstance) {
      lenisInstance.resize();
      lenisInstance.scrollTo(top, { immediate: true });
    } else window.scrollTo({ top, behavior: 'instant' });
  });
  const timeout = setTimeout(cancel, 2000);
  function cancel() {
    clearTimeout(timeout);
    observer.disconnect();
    input.abort();
    cancelRestore = undefined;
  }
  cancelRestore = cancel;
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(event, cancel, { passive: true, signal: input.signal });
  }
  observer.observe(document.body);
}

// 目录跳转与滚轮共用滚动实例，避免上次滚动的惯性把页面带离目标位置。
export function scrollPageTo(top) {
  cancelRestore?.();
  if (lenisInstance) lenisInstance.scrollTo(top);
  else window.scrollTo({ top, behavior: motionEnabled() ? 'smooth' : 'instant' });
}

export function getLenis() {
  return lenisInstance;
}

/**
 * Lenis 接管 window 滚动时，Vue Router 的 scrollBehavior 只改原生 scrollTop，
 * 视觉上仍会停在旧位置。在路由切换后把 Lenis 滚到目标位置，并返回 false 避免二次应用。
 */
export function resolveScrollBehaviorWithLenis(savedPosition) {
  cancelRestore?.();
  const request = ++navigation;
  const position = savedPosition || { top: 0, left: 0 };
  if (!lenisInstance) {
    waitForPageHeight(position.top);
    return position;
  }

  // 惯性目标恰好也为页首时，Lenis 会忽略同目标跳转。先停止旧页滚动。
  if (lenisInstance.isSmooth) {
    lenisInstance.stop();
    lenisInstance.start();
  }
  return new Promise((resolve) => {
    nextTick(() => {
      requestAnimationFrame(() => {
        if (request !== navigation) return resolve(false);
        waitForPageHeight(position.top);
        // 等待渲染期间，账号偏好可能已关闭动效，此时仍由路由恢复滚动位置。
        if (!lenisInstance) return resolve(position);
        const top = typeof position.top === 'number' ? position.top : 0;
        // Lenis 自动更新尺寸有延迟，恢复历史位置前重新测量，避免被上一页的滚动上限截断。
        if (savedPosition) lenisInstance.resize();
        lenisInstance.scrollTo(top, { immediate: true });
        resolve(false);
      });
    });
  });
}

export function initSmoothScroll() {
  if (lenisInstance) {
    return lenisInstance;
  }

  if (!motionEnabled()) return null;

  lenisInstance = new SmoothScroll(scrollOptions);
  return lenisInstance;
}

export function destroySmoothScroll() {
  lenisInstance?.destroy();
  lenisInstance = null;
}
