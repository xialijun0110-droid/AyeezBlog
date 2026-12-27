import { nextTick } from 'vue';
import Lenis from 'lenis';
import { motionEnabled } from '../utils/motion.js';

const wheelDuration = 0.2;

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

  constructor(options) {
    super(options);
    // 触控板等像素输入已有系统惯性。让 Lenis 走原生分支，保留它对滚动锁和嵌套区域的判断。
    if (this.options.smoothWheel) {
      this.on('virtual-scroll', ({ event }) => {
        // 被动监听期间浏览器可能已经接管第一格滚轮，不能再叠加一次位移。
        if (event.type === 'wheel') this.options.smoothWheel = event.cancelable && event.deltaMode !== 0;
      });
    }
  }

  stopInertia() {
    if (!this.isSmooth) return;
    this.stop();
    this.start();
  }

  scrollTo(target, options) {
    const wheel = options?.programmatic === false && typeof target === 'number';
    const delta = wheel ? target - this.targetScroll : 0;
    // 原生输入在页边界可能不触发 scroll，不能继续使用被中断的动画目标。
    if (!this.isSmooth && this.targetScroll !== this.animatedScroll) {
      this.targetScroll = this.animatedScroll;
    }
    if (wheel) {
      // Lenis 把增量叠在旧目标上。换向时丢掉剩余惯性，同方向仍保留每一格滚轮的距离。
      const pending = this.targetScroll - this.animatedScroll;
      target = (pending * delta < 0 ? this.animatedScroll : this.targetScroll) + delta;
      options = { ...options, duration: wheelDuration };
    }
    // Lenis 会忽略与滚轮目标相同的跳转，即时定位前先以当前位置结束惯性。
    if (options?.immediate && !this.isLocked) this.stopInertia();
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
let pendingWheel;
let navigation = 0;
let cancelRestore;

// 列表可能在接口返回后才撑开。只在首帧无法到达原位置时等待，用户接管后不再抢滚动。
function waitForPageHeight(top) {
  // 页面高度取整，缩放后的历史滚动位置却可能带小数，页底允许 1px 的舍入差。
  const canReach = () => document.documentElement.scrollHeight - window.innerHeight >= top - 1;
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
export function scrollPageTo(top, { immediate = false } = {}) {
  cancelRestore?.();
  const scroller = getLenis({ create: !immediate });
  if (immediate) scroller?.resize();
  if (scroller) scroller.scrollTo(top, { immediate });
  else window.scrollTo({ top, behavior: immediate || !motionEnabled() ? 'instant' : 'smooth' });
}

// 搜索提交后列表高度可能刚改变。交给 Lenis 按元素的滚动边距定位，避免下一帧被旧惯性拉走。
export function scrollPageToElement(element) {
  if (lenisInstance?.isStopped || lenisInstance?.isLocked) return;
  ++navigation;
  cancelRestore?.();
  if (!lenisInstance) return element.scrollIntoView({ block: 'start' });
  lenisInstance.resize();
  lenisInstance.scrollTo(element, { immediate: true });
}

export function getLenis({ create = true } = {}) {
  return create && pendingWheel ? initSmoothScroll() : lenisInstance;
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

  lenisInstance.stopInertia();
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

// Lenis 创建时会注册阻塞式 wheel 和 touch 监听。像素输入和触摸直接走原生滚动，
// 直到出现行/页滚轮，或页面主动请求滚动实例。
export function prepareSmoothScroll() {
  if (lenisInstance || pendingWheel || !motionEnabled()) return;
  pendingWheel = new AbortController();
  window.addEventListener('wheel', event => {
    if (event.deltaMode !== 0 && event.deltaY && !event.ctrlKey && !event.defaultPrevented) {
      initSmoothScroll();
    }
  }, { capture: true, passive: true, signal: pendingWheel.signal });
}

function cancelPendingWheel() {
  pendingWheel?.abort();
  pendingWheel = undefined;
}

export function initSmoothScroll() {
  cancelPendingWheel();
  if (lenisInstance) {
    return lenisInstance;
  }

  if (!motionEnabled()) return null;

  lenisInstance = new SmoothScroll(scrollOptions);
  return lenisInstance;
}

export function destroySmoothScroll() {
  cancelPendingWheel();
  lenisInstance?.destroy();
  lenisInstance = null;
}
