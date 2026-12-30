<template>
  <svg
    class="cf-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    :stroke="color"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-for="(shape, index) in shapes" :key="index">
      <path v-if="shape.t === 'path'" :d="shape.d" />
      <circle v-else-if="shape.t === 'circle'" :cx="shape.cx" :cy="shape.cy" :r="shape.r" />
      <line
        v-else-if="shape.t === 'line'"
        :x1="shape.x1"
        :y1="shape.y1"
        :x2="shape.x2"
        :y2="shape.y2"
      />
      <rect
        v-else-if="shape.t === 'rect'"
        :x="shape.x"
        :y="shape.y"
        :width="shape.w"
        :height="shape.h"
        :rx="shape.rx || 0"
      />
    </template>
  </svg>
</template>

<script setup>
import { computed } from 'vue'

/**
 * 超细线性图标：统一 24 网格、1.5px 描边、圆头圆角。
 * 禁止使用粗线条图标或 Emoji 充当 UI 图标。
 */
const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 20 },
  strokeWidth: { type: [Number, String], default: 1.5 },
  color: { type: String, default: 'currentColor' }
})

const p = (d) => ({ t: 'path', d })
const c = (cx, cy, r) => ({ t: 'circle', cx, cy, r })
const l = (x1, y1, x2, y2) => ({ t: 'line', x1, y1, x2, y2 })
const r = (x, y, w, h, rx) => ({ t: 'rect', x, y, w, h, rx })

const ICONS = {
  search: [c(11, 11, 7), l(16.5, 16.5, 21, 21)],
  heart: [p('M12 20.4s-7.4-4.6-7.4-9.8A4.5 4.5 0 0 1 12 8.1a4.5 4.5 0 0 1 7.4 2.5c0 5.2-7.4 9.8-7.4 9.8z')],
  star: [p('M12 3.7l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.2-4.1 5.8-.8z')],
  pin: [p('M12 21s6.8-5.8 6.8-10.9a6.8 6.8 0 1 0-13.6 0C5.2 15.2 12 21 12 21z'), c(12, 10.1, 2.4)],
  clock: [c(12, 12, 8.6), p('M12 7.2V12l3.2 2')],
  plus: [l(12, 5, 12, 19), l(5, 12, 19, 12)],
  close: [l(6, 6, 18, 18), l(18, 6, 6, 18)],
  arrowRight: [p('M4.5 12h15'), p('M13.5 6l6 6-6 6')],
  arrowUpRight: [p('M7 17L17 7'), p('M9 7h8v8')],
  arrowLeft: [p('M19.5 12h-15'), p('M10.5 6l-6 6 6 6')],
  chevronDown: [p('M6 9.5l6 6 6-6')],
  chevronRight: [p('M9.5 6l6 6-6 6')],
  shuffle: [p('M16.5 3.5H21v4.5'), p('M21 3.5L13.5 11'), p('M21 16.5V21h-4.5'), p('M21 21l-5-5'), p('M3.5 20l5.2-5.2'), p('M3.5 4l6.6 6.6')],
  edit: [p('M4 20h4L19.4 8.6a2.1 2.1 0 0 0-3-3L5 17v3z'), p('M14.6 6.4l3 3')],
  trash: [p('M4.5 7h15'), p('M9.5 7V4.6h5V7'), p('M6.8 7l.9 12.4h8.6L17.2 7')],
  download: [p('M12 4v11'), p('M7.6 10.6L12 15l4.4-4.4'), p('M4.5 19.5h15')],
  upload: [p('M12 15V4'), p('M7.6 8.4L12 4l4.4 4.4'), p('M4.5 19.5h15')],
  refresh: [p('M19.8 12a7.8 7.8 0 1 1-2.5-5.7'), p('M19.8 4.2v4.4h-4.4')],
  clipboard: [p('M9.2 4.6h5.6v2.6H9.2z'), p('M9.2 5.9H6.6v14.1h10.8V5.9h-2.6')],
  info: [c(12, 12, 8.6), p('M12 11v5.4'), p('M12 7.7v.5')],
  check: [p('M5 12.6l4.4 4.4L19 7.4')],
  utensils: [p('M8.2 3.4v6.2a2 2 0 0 0 2 2v9'), p('M6.2 3.4v4.6a2 2 0 0 0 2 2'), p('M10.2 3.4v4.6a2 2 0 0 1-2 2'), p('M16.4 3.4c-1.4 1.4-2 3.3-2 5.8v3.6h2v7.8')],
  sliders: [p('M4 7.5h9'), p('M17.5 7.5H20'), p('M4 16.5h4'), p('M12.5 16.5H20'), c(15.2, 7.5, 2.2), c(10.3, 16.5, 2.2)],
  home: [p('M4 11.2l8-7 8 7'), p('M6.6 9.6V20h10.8V9.6')],
  tag: [p('M3.6 12.6V5.2A1.6 1.6 0 0 1 5.2 3.6h7.4l7.8 7.8-9 9z'), c(8.1, 8.1, 1.2)],
  spark: [p('M12 3.6v4.2'), p('M12 16.2v4.2'), p('M3.6 12h4.2'), p('M16.2 12h4.2'), p('M6.4 6.4l2.6 2.6'), p('M15 15l2.6 2.6'), p('M17.6 6.4L15 9'), p('M9 15l-2.6 2.6')],
  grid: [r(4, 4, 6.4, 6.4, 1.6), r(13.6, 4, 6.4, 6.4, 1.6), r(4, 13.6, 6.4, 6.4, 1.6), r(13.6, 13.6, 6.4, 6.4, 1.6)],
  bowl: [p('M3.8 11.4h16.4a8.2 8.2 0 0 1-16.4 0z'), p('M9.2 3.8c0 1.3 1.4 1.3 1.4 2.6'), p('M13.6 3.8c0 1.3 1.4 1.3 1.4 2.6')],
  chat: [p('M4 5.5h16v10.5H9.5L5 19.5v-3.5H4z'), l(8, 10.5, 16, 10.5)],
  bell: [p('M18 9a6 6 0 0 0-12 0c0 6-2.5 6.5-2.5 8h17C20.5 15.5 18 15 18 9z'), p('M10 20a2 2 0 0 0 4 0')],
  user: [c(12, 8, 3.8), p('M4.5 20c1.4-3.7 4.1-5.6 7.5-5.6s6.1 1.9 7.5 5.6')],
  send: [p('M21 3L10.5 13.5'), p('M21 3l-6.4 18-4.1-7.5L3 9.4z')],
  shield: [p('M12 3l8 3v5.8c0 4.8-3.3 7.8-8 9.2-4.7-1.4-8-4.4-8-9.2V6z'), p('M8.8 11.8l2.1 2.1 4.4-4.4')],
  flag: [p('M6 21V4.2'), p('M6 5c3.8-2.2 7.2 2.2 11.5 0v8.4c-4.3 2.2-7.7-2.2-11.5 0')],
  shop: [p('M4 10l2-6h12l2 6'), p('M5 10v10h14V10'), p('M9.5 20v-6h5v6')],
  link: [p('M10.2 13.8a4.2 4.2 0 0 0 5.9 0l2.9-2.9a4.2 4.2 0 0 0-5.9-5.9l-1.5 1.5'), p('M13.8 10.2a4.2 4.2 0 0 0-5.9 0l-2.9 2.9a4.2 4.2 0 0 0 5.9 5.9l1.5-1.5')],
  file: [p('M6.4 3.8h7.2l4 4v12.4H6.4z'), p('M13.4 3.8v4.2h4.2'), p('M9.2 12.4h5.6'), p('M9.2 16h5.6')],
  image: [r(3.6, 4.6, 16.8, 14.8, 2.4), c(8.6, 9.8, 1.6), p('M4.4 17.2l4.6-4.4 3.4 3.2 3-2.8 4.2 4')]
}

const shapes = computed(() => ICONS[props.name] || [])
</script>

<style lang="scss">
.cf-icon {
  display: block;
  flex-shrink: 0;
}
</style>
