<script setup>
import { onLaunch, onShow } from '@dcloudio/uni-app'
import { ensureInitialized } from './utils/storage.js'
import { syncFavoritesFromCloud } from './utils/favorites.js'
import { getSession } from './utils/session.js'
import { startRealtime, stopRealtime } from './utils/realtime.js'
import { warmupBackend } from './api/health.js'

onLaunch(() => {
  ensureInitialized()
  // 预热后端（冷启动首个请求偏慢），失败静默忽略
  warmupBackend()
  // 已登录时后台同步云端收藏，失败保留本地缓存
  if (getSession()) {
    syncFavoritesFromCloud().catch(() => {})
    startRealtime()
  }
})

onShow(() => {
  if (getSession()) startRealtime()
  else stopRealtime()
})
</script>

<style lang="scss">
@import './uni.scss';

:root,
page {
  /* 画布与纸 */
  --cf-paper: #{$cf-paper};
  --cf-paper-deep: #{$cf-paper-deep};
  --cf-surface: #{$cf-surface};
  --cf-surface-soft: #{$cf-surface-soft};

  /* 墨色文字 */
  --cf-ink: #{$cf-ink};
  --cf-ink-2: #{$cf-ink-2};
  --cf-ink-3: #{$cf-ink-3};
  --cf-ink-4: #{$cf-ink-4};
  --cf-ink-on-dark: #{$cf-ink-on-dark};

  /* 主色：陶土红 + 橄榄绿 */
  --cf-clay: #{$cf-clay};
  --cf-clay-hover: #{$cf-clay-hover};
  --cf-clay-active: #{$cf-clay-active};
  --cf-clay-tint: #{$cf-clay-tint};
  --cf-clay-tint-deep: #{$cf-clay-tint-deep};
  --cf-olive: #{$cf-olive};
  --cf-olive-hover: #{$cf-olive-hover};
  --cf-olive-tint: #{$cf-olive-tint};

  /* 语义色 */
  --cf-danger: #{$cf-danger};
  --cf-danger-tint: #{$cf-danger-tint};
  --cf-amber: #{$cf-amber};
  --cf-amber-tint: #{$cf-amber-tint};

  /* 描边与阴影 */
  --cf-hairline: #{$cf-hairline};
  --cf-hairline-strong: #{$cf-hairline-strong};
  --cf-shadow-inner: #{$cf-shadow-inner};
  --cf-shadow-float: #{$cf-shadow-float};
  --cf-shadow-island: #{$cf-shadow-island};

  /* 圆角 */
  --cf-radius-bezel: #{$cf-radius-bezel};
  --cf-radius-bezel-sm: #{$cf-radius-bezel-sm};
  --cf-radius-inner: #{$cf-radius-inner};
  --cf-radius-inner-sm: #{$cf-radius-inner-sm};

  /* 字体 */
  --cf-font-serif: #{$cf-font-serif};
  --cf-font-sans: #{$cf-font-sans};

  font-family: var(--cf-font-sans);
  font-size: 15px;
  line-height: $cf-line-height;
  color: var(--cf-ink);
  background-color: var(--cf-paper);
  overflow-x: hidden;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}

view,
text,
scroll-view,
input,
textarea,
button,
image {
  box-sizing: border-box;
}

/* ── 极淡固定纸纹颗粒（opacity ≈ 0.03）───────────────────── */
page::after {
  content: '';
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 900;
  pointer-events: none;
  opacity: 0.03;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E");
  background-repeat: repeat;
  background-size: 180px 180px;
}

/* ── 版心与区块 ─────────────────────────────────────────── */
.cf-container {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 0 $cf-space-5;
}

.cf-section {
  padding-top: $cf-section-y;
  padding-bottom: $cf-section-y;
}

@media (min-width: 768px) {
  .cf-container {
    padding: 0 $cf-space-10;
  }

  .cf-section {
    padding-top: $cf-section-y-desktop;
    padding-bottom: $cf-section-y-desktop;
  }
}

/* 页面骨架：为悬浮胶囊导航留出安全距离 */
.cf-page {
  min-height: 100vh;
  background: var(--cf-paper);
  padding-top: calc(var(--status-bar-height, 0px) + 88px);
  padding-bottom: 64px;
}

/* ── 双层嵌套边框（Double-Bezel）────────────────────────── */
.cf-bezel {
  @include cf-bezel-outer('lg');

  &--sm {
    @include cf-bezel-outer('sm');
  }

  &__inner {
    @include cf-bezel-inner('lg');
  }

  &--sm > .cf-bezel__inner {
    @include cf-bezel-inner('sm');
  }
}

/* ── 排版 ───────────────────────────────────────────────── */
.cf-serif {
  @include cf-serif;
}

.cf-num {
  @include cf-num;
}

.cf-eyebrow {
  display: inline-block;
  font-size: 11px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--cf-ink-3);
  @include cf-num;
}

.cf-display {
  @include cf-serif;
  font-size: 34px;
  line-height: 1.18;
  color: var(--cf-ink);
  letter-spacing: -0.01em;
  text-wrap: balance;
}

.cf-title {
  @include cf-serif;
  font-size: 22px;
  line-height: 1.35;
  color: var(--cf-ink);
}

.cf-lead {
  font-size: 15px;
  line-height: 1.75;
  color: var(--cf-ink-2);
}

.cf-muted {
  font-size: 13px;
  color: var(--cf-ink-3);
}

@media (min-width: 768px) {
  .cf-display {
    font-size: $cf-font-display;
  }

  .cf-title {
    font-size: 26px;
  }
}

/* ── 标签与徽标 ─────────────────────────────────────────── */
.cf-tag {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 12px;
  font-size: 12px;
  line-height: 1;
  border-radius: $cf-radius-pill;
  background: var(--cf-paper-deep);
  color: var(--cf-ink-2);
  white-space: nowrap;
}

.cf-tag.is-olive {
  background: var(--cf-olive-tint);
  color: var(--cf-olive);
}

.cf-tag.is-clay {
  background: var(--cf-clay-tint);
  color: var(--cf-clay);
}

/* ── 表单（Ant Design 校验语义 + 暖调外观）──────────────── */
.cf-field {
  margin-bottom: $cf-space-5;

  &__label {
    display: block;
    font-size: 13px;
    color: var(--cf-ink-2);
    margin-bottom: $cf-space-2;
    letter-spacing: 0.02em;
  }

  &__error {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    color: var(--cf-danger);
  }

  &__hint {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    color: var(--cf-ink-3);
  }
}

.cf-input,
.cf-textarea {
  width: 100%;
  font-family: var(--cf-font-sans);
  font-size: 15px;
  color: var(--cf-ink);
  background: var(--cf-surface-soft);
  border: 1px solid var(--cf-hairline);
  border-radius: $cf-radius-inner-sm;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;

  &::placeholder {
    color: var(--cf-ink-4);
  }
}

.cf-input {
  height: $cf-control-md + 4;
  padding: 0 14px;
}

.cf-textarea {
  min-height: 96px;
  padding: 12px 14px;
  line-height: 1.7;
}

.cf-input:focus,
.cf-textarea:focus {
  outline: none;
  background: var(--cf-surface);
  border-color: var(--cf-clay-tint-deep);
  box-shadow: 0 0 0 3px rgba(181, 70, 44, 0.1);
}

/* ── 细描边工具 ─────────────────────────────────────────── */
.cf-hairline-top {
  @include cf-hairline-top;
}

.cf-hairline-bottom {
  @include cf-hairline-bottom;
}

.cf-row {
  display: flex;
  align-items: center;
}

.cf-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
