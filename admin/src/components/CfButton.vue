<template>
  <button
    :type="type"
    class="cf-btn"
    :class="[`cf-btn--${variant}`, { 'cf-btn--sm': size === 'sm' }]"
    :disabled="disabled || loading"
    @click="onClick"
  >
    <span v-if="loading" class="cf-spinner" />
    <AppIcon v-else-if="!iconAfter" :name="icon" :size="size === 'sm' ? 15 : 16" />
    <span>{{ label }}</span>
    <span v-if="iconAfter && !loading" class="cf-btn__pod">
      <AppIcon :name="icon" :size="size === 'sm' ? 14 : 15" />
    </span>
  </button>
</template>

<script setup>
import AppIcon from './AppIcon.vue'

const props = defineProps({
  label: { type: String, default: '' },
  icon: { type: String, default: 'chevronRight' },
  iconAfter: { type: Boolean, default: true },
  variant: { type: String, default: 'primary' },
  size: { type: String, default: 'md' },
  type: { type: String, default: 'button' },
  loading: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['click'])

function onClick(event) {
  if (props.disabled || props.loading) return
  emit('click', event)
}
</script>

<style scoped>
.cf-spinner {
  width: 15px;
  height: 15px;
  border: 1.5px solid currentColor;
  border-top-color: transparent;
  border-radius: 50%;
  animation: cf-spin 0.8s linear infinite;
}

@keyframes cf-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
