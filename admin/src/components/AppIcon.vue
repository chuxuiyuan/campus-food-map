<template>
  <svg
    class="app-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="paths"
  />
</template>

<script setup>
import { computed } from 'vue'
import { ICON_PATHS } from './icons.js'

const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 18 },
  strokeWidth: { type: [Number, String], default: 1.5 }
})

const paths = computed(() => ICON_PATHS[props.name] || '')
</script>

<style scoped>
.app-icon {
  display: block;
  flex-shrink: 0;
}
</style>
