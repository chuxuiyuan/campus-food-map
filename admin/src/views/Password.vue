<template>
  <div class="password-page">
    <div class="page-head">
      <div>
        <div class="eyebrow">SECURITY</div>
        <h1>修改密码</h1>
        <p>密码由 Supabase Auth 统一管理；修改成功后旧会话会失效，需要使用新密码重新登录。</p>
      </div>
    </div>

    <div class="password-grid">
      <section class="panel password-card">
        <div class="panel__inner">
          <div class="card-head">
            <div>
              <span class="eyebrow">ACCOUNT</span>
              <h2>更新登录密码</h2>
            </div>
            <span class="card-icon"><AppIcon name="shield" :size="19" /></span>
          </div>

          <el-form
            ref="formRef"
            :model="form"
            :rules="rules"
            label-position="top"
            class="pwd-form"
          >
            <el-form-item label="原密码" prop="oldPassword">
              <el-input
                v-model="form.oldPassword"
                type="password"
                show-password
                autocomplete="current-password"
                placeholder="请输入当前密码"
              >
                <template #prefix><AppIcon name="lock" :size="15" /></template>
              </el-input>
            </el-form-item>
            <el-form-item label="新密码" prop="newPassword">
              <el-input
                v-model="form.newPassword"
                type="password"
                show-password
                autocomplete="new-password"
                placeholder="至少 8 位，包含字母与数字"
              >
                <template #prefix><AppIcon name="lock" :size="15" /></template>
              </el-input>
            </el-form-item>
            <el-form-item label="确认新密码" prop="confirmPassword">
              <el-input
                v-model="form.confirmPassword"
                type="password"
                show-password
                autocomplete="new-password"
                placeholder="再次输入新密码"
              >
                <template #prefix><AppIcon name="check" :size="15" /></template>
              </el-input>
            </el-form-item>

            <div class="pwd-actions">
              <CfButton
                label="返回管理员信息"
                icon="chevronRight"
                variant="ghost"
                @click="router.push('/admin-info')"
              />
              <CfButton
                label="更新密码并重新登录"
                icon="chevronRight"
                variant="primary"
                :loading="submitting"
                @click="onSubmit"
              />
            </div>
          </el-form>
        </div>
      </section>

      <aside class="panel tips-card">
        <div class="panel__inner">
          <span class="eyebrow">NOTES</span>
          <h2>密码安全提示</h2>
          <ul class="tips-list">
            <li>新密码长度 8–64 位，且必须同时包含字母与数字。</li>
            <li>新密码不能与原密码相同；密码哈希由 Supabase Auth 保存。</li>
            <li>提交成功后会自动退出当前会话，旧 Token 请勿继续使用。</li>
            <li>接口返回中不会出现密码或 Token；如遇异常请检查后端日志。</li>
          </ul>
          <div class="tips-account">
            <AppIcon name="user" :size="15" />
            <span>当前账号：{{ auth.admin?.email || auth.admin?.nickname || '—' }}</span>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import AppIcon from '../components/AppIcon.vue'
import CfButton from '../components/CfButton.vue'
import { changePassword } from '../api/auth.js'
import { useAuthStore } from '../store/auth.js'

const auth = useAuthStore()
const router = useRouter()

const formRef = ref()
const submitting = ref(false)
const form = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })

const rules = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    {
      pattern: /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/,
      message: '新密码需至少 8 位，且同时包含字母与数字',
      trigger: 'blur'
    }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== form.newPassword) callback(new Error('两次输入的新密码不一致'))
        else callback()
      },
      trigger: 'blur'
    }
  ]
}

async function onSubmit() {
  if (submitting.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await changePassword({
      oldPassword: form.oldPassword,
      newPassword: form.newPassword
    })
    ElMessage.success('密码已修改，请使用新密码重新登录')
    await auth.logout()
    router.replace('/login')
  } catch {
    // 拦截器已提示
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.password-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  gap: 20px;
  align-items: start;
}

.password-card .panel__inner,
.tips-card .panel__inner {
  padding: 26px 28px;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 18px;
}

.card-head h2,
.tips-card h2 {
  font-size: 22px;
  margin-top: 8px;
}

.card-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--cf-clay-soft);
  color: var(--cf-clay);
}

.pwd-form :deep(.el-form-item) {
  margin-bottom: 18px;
}

.pwd-actions {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 6px;
}

.tips-list {
  margin: 16px 0 0;
  padding-left: 18px;
  color: var(--cf-ink-2);
  font-size: 13px;
  line-height: 1.9;
}

.tips-account {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--cf-line);
  width: 100%;
  font-size: 13px;
  color: var(--cf-ink-2);
}

@media (max-width: 960px) {
  .password-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .password-card .panel__inner,
  .tips-card .panel__inner {
    padding: 20px;
  }
}
</style>
