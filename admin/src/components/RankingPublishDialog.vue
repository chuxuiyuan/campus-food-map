<template>
  <el-dialog
    :model-value="modelValue"
    title="发布前检查"
    width="min(520px, 94vw)"
    :close-on-click-modal="false"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="ranking" class="publish-check">
      <p class="publish-check__lead">榜单：<strong>{{ ranking.title || '未命名榜单' }}</strong></p>
      <ul class="publish-check__list">
        <li :class="titleOk ? 'is-ok' : 'is-bad'">
          <span class="publish-check__icon">
            <AppIcon :name="titleOk ? 'check' : 'close'" :size="14" />
          </span>
          <div>
            <strong>标题不能为空</strong>
            <p>{{ titleOk ? `当前标题：${ranking.title}` : '榜单标题为空，请先编辑填写标题' }}</p>
          </div>
        </li>
        <li :class="hasItems ? 'is-ok' : 'is-bad'">
          <span class="publish-check__icon">
            <AppIcon :name="hasItems ? 'check' : 'close'" :size="14" />
          </span>
          <div>
            <strong>至少包含一个店铺</strong>
            <p>{{ hasItems ? `当前已添加 ${items.length} 个店铺` : '榜单还没有添加任何店铺' }}</p>
          </div>
        </li>
        <li :class="allPublished ? 'is-ok' : 'is-bad'">
          <span class="publish-check__icon">
            <AppIcon :name="allPublished ? 'check' : 'close'" :size="14" />
          </span>
          <div>
            <strong>所有店铺均为已通过（published）</strong>
            <p v-if="allPublished">全部店铺均已通过审核，可以公开展示</p>
            <p v-else-if="!hasItems">暂无店铺，无法校验</p>
            <p v-else>以下店铺未通过审核或已下架：{{ invalidText }}</p>
          </div>
        </li>
      </ul>

      <el-alert
        v-if="canPublish"
        type="success"
        :closable="false"
        show-icon
        title="检查通过"
        description="发布后榜单将立即出现在用户端榜单列表与首页推荐中。"
      />
      <el-alert
        v-else
        type="error"
        :closable="false"
        show-icon
        title="检查未通过"
        description="请先处理未通过的检查项，再发布榜单。"
      />
    </div>

    <template #footer>
      <div class="dialog-footer">
        <CfButton label="取消" icon="close" variant="ghost" @click="emit('update:modelValue', false)" />
        <CfButton
          label="确认发布"
          icon="check"
          variant="primary"
          :disabled="!canPublish"
          :loading="loading"
          @click="emit('confirm')"
        />
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import CfButton from './CfButton.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  ranking: { type: Object, default: null },
  loading: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue', 'confirm'])

const items = computed(() => (props.ranking && Array.isArray(props.ranking.items) ? props.ranking.items : []))
const titleOk = computed(() => Boolean(props.ranking && String(props.ranking.title || '').trim()))
const hasItems = computed(() => items.value.length > 0)
const invalidShops = computed(() =>
  items.value.filter((item) => !item.shop || item.shop.status !== 'published')
)
const allPublished = computed(() => hasItems.value && invalidShops.value.length === 0)
const canPublish = computed(() => titleOk.value && hasItems.value && allPublished.value)
const invalidText = computed(() => {
  const labels = { pending: '待审核', rejected: '已驳回', offline: '已下架' }
  return invalidShops.value
    .map((item) => `${item.shop?.name || `店铺#${item.shopId}`}（${labels[item.shop?.status] || item.shop?.status || '未知'}）`)
    .join('、')
})
</script>

<style scoped>
.publish-check__lead {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--cf-ink-2);
}

.publish-check__lead strong {
  color: var(--cf-ink);
}

.publish-check__list {
  list-style: none;
  margin: 0 0 16px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.publish-check__list li {
  display: flex;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--cf-radius-md);
  background: var(--cf-paper);
}

.publish-check__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: 1px;
}

.publish-check__list li.is-ok .publish-check__icon {
  background: var(--cf-olive-soft);
  color: var(--cf-olive);
}

.publish-check__list li.is-bad .publish-check__icon {
  background: var(--cf-danger-soft);
  color: var(--cf-danger);
}

.publish-check__list strong {
  display: block;
  font-size: 13px;
  color: var(--cf-ink);
}

.publish-check__list p {
  margin: 3px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--cf-ink-2);
}

.publish-check__list li.is-bad p {
  color: var(--cf-danger);
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
