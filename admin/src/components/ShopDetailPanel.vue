<template>
  <div v-if="shop" class="shop-detail">
    <div class="shop-detail__cover">
      <img v-if="shop.imageUrl" :src="shop.imageUrl" alt="店铺封面" />
      <span v-else>暂无封面图</span>
    </div>

    <div class="shop-detail__head">
      <div>
        <h3>{{ shop.name }}</h3>
        <p>{{ shop.location || '未填写位置' }}</p>
      </div>
      <div class="shop-detail__badges">
        <span class="source-tag" :class="`source-tag--${shop.source || 'admin'}`">
          {{ shop.source === 'user' ? '用户提交' : '管理员新增' }}
        </span>
        <span class="status-tag" :class="`status-tag--${shop.status}`">{{ statusLabel(shop.status) }}</span>
      </div>
    </div>

    <dl class="shop-detail__grid">
      <div>
        <dt>所属分类</dt>
        <dd>{{ shop.category?.name || '未分类' }}</dd>
      </div>
      <div>
        <dt>人均价格</dt>
        <dd class="num">¥{{ Number(shop.price).toFixed(2) }}</dd>
      </div>
      <div>
        <dt>评分</dt>
        <dd class="num">{{ Number(shop.rating).toFixed(1) }}</dd>
      </div>
      <div>
        <dt>营业时间</dt>
        <dd>{{ shop.businessHours || '未填写' }}</dd>
      </div>
      <div>
        <dt>创建时间</dt>
        <dd class="num">{{ formatTime(shop.createdAt) }}</dd>
      </div>
      <div>
        <dt>更新时间</dt>
        <dd class="num">{{ formatTime(shop.updatedAt) }}</dd>
      </div>
      <div>
        <dt>提交来源</dt>
        <dd>{{ shop.source === 'user' ? '用户端提交' : '管理员新增' }}</dd>
      </div>
      <div v-if="shop.submitter">
        <dt>提交用户</dt>
        <dd>{{ shop.submitter.nickname || '未设置昵称' }}（{{ shortId(shop.submitter.id) }}）</dd>
      </div>
      <div v-else-if="shop.submitterDeviceId">
        <dt>提交设备（旧版）</dt>
        <dd class="num">{{ shop.submitterDeviceId }}</dd>
      </div>
    </dl>

    <div class="shop-detail__block">
      <h4>标签</h4>
      <div v-if="(shop.tags || []).length" class="shop-detail__tags">
        <span v-for="tag in shop.tags" :key="tag" class="shop-detail__tag"># {{ tag }}</span>
      </div>
      <p v-else class="muted">暂无标签</p>
    </div>

    <div class="shop-detail__block">
      <h4>店铺简介</h4>
      <p>{{ shop.description || '暂无简介' }}</p>
    </div>

    <div class="shop-detail__block">
      <h4>推荐菜品（{{ (shop.dishes || []).length }}）</h4>
      <ul v-if="(shop.dishes || []).length" class="shop-detail__dishes">
        <li v-for="dish in shop.dishes" :key="dish.id || dish.name">
          <div>
            <strong>{{ dish.name }}</strong>
            <span v-if="dish.description">{{ dish.description }}</span>
          </div>
          <span class="num">¥{{ Number(dish.price || 0).toFixed(2) }}</span>
        </li>
      </ul>
      <p v-else class="muted">暂未填写推荐菜品</p>
    </div>

    <div v-if="shop.status === 'rejected' || shop.reviewNote || shop.reviewedAt" class="shop-detail__block shop-detail__block--note">
      <h4>审核信息</h4>
      <p v-if="shop.reviewNote"><strong>驳回原因：</strong>{{ shop.reviewNote }}</p>
      <p v-if="shop.reviewedAt" class="muted">
        审核人：{{ shop.reviewedByName || '管理员' }} · {{ formatTime(shop.reviewedAt) }}
      </p>
      <p v-if="!shop.reviewNote && !shop.reviewedAt && !(shop.reviewHistory || []).length" class="muted">暂无审核记录</p>
      <div v-if="(shop.reviewHistory || []).length" class="shop-detail__history">
        <p v-for="item in shop.reviewHistory" :key="item.id" class="shop-detail__history-item">
          <strong>{{ item.status === 'approved' ? '审核通过' : '审核驳回' }}</strong>
          <span class="muted"> · {{ item.reviewerName || '管理员' }} · {{ formatTime(item.createdAt) }}</span>
          <span v-if="item.reason" class="shop-detail__history-reason">驳回原因：{{ item.reason }}</span>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  shop: { type: Object, default: null }
})

function shortId(id) {
  const value = String(id || '')
  return value ? `${value.slice(0, 8)}…` : '—'
}

function statusLabel(status) {
  return { published: '已通过', pending: '待审核', rejected: '已驳回', offline: '已下架' }[status] || status
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.shop-detail {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.shop-detail__cover {
  height: 150px;
  border-radius: var(--cf-radius-md);
  background: var(--cf-paper-2);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  color: var(--cf-ink-3);
  font-size: 12px;
}

.shop-detail__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.shop-detail__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.shop-detail__badges {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.shop-detail__head h3 {
  margin: 0;
  font-family: var(--cf-font-serif);
  font-size: 22px;
  color: var(--cf-ink);
}

.shop-detail__head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--cf-ink-3);
}

.shop-detail__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 14px 16px;
  border-radius: var(--cf-radius-md);
  background: var(--cf-paper);
}

.shop-detail__grid dt {
  font-size: 11px;
  color: var(--cf-ink-3);
  margin-bottom: 4px;
}

.shop-detail__grid dd {
  margin: 0;
  font-size: 13px;
  color: var(--cf-ink);
  word-break: break-word;
}

.shop-detail__block h4 {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--cf-ink);
}

.shop-detail__block p {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--cf-ink-2);
  white-space: pre-wrap;
}

.shop-detail__block .muted {
  color: var(--cf-ink-3);
  font-size: 12px;
}

.shop-detail__history {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--cf-line);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.shop-detail__history-item {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
}

.shop-detail__history-reason {
  display: block;
  color: var(--cf-ink-2);
}

.shop-detail__block--note {
  padding: 12px 14px;
  border-radius: var(--cf-radius-md);
  background: var(--cf-danger-soft);
}

.shop-detail__block--note p + p {
  margin-top: 6px;
}

.shop-detail__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.shop-detail__tag {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--cf-paper-2);
  font-size: 12px;
  color: var(--cf-ink-2);
}

.shop-detail__dishes {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--cf-line);
}

.shop-detail__dishes li {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid var(--cf-line);
  font-size: 13px;
}

.shop-detail__dishes li div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.shop-detail__dishes li span {
  font-size: 12px;
  color: var(--cf-ink-3);
}

.shop-detail__dishes li > .num {
  color: var(--cf-ink-2);
  white-space: nowrap;
}

@media (max-width: 560px) {
  .shop-detail__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
