<template>
  <div class="login-container">
    <div class="login-box">
      <span class="edition">WORKSPACE</span>
      <h2>后台<span>登录</span></h2>
      <el-form @submit.prevent="handleLogin" label-position="top">
        <el-form-item label="用户名">
          <el-input v-model="loginForm.username" autocomplete="username" placeholder="请输入用户名" clearable />
        </el-form-item>
        <el-form-item label="密码">
          <el-input
            v-model="loginForm.password"
            type="password"
            show-password
            autocomplete="current-password"
            placeholder="请输入密码"
          />
        </el-form-item>
        <el-form-item label="验证器动态码（未启用时留空）">
          <el-input v-model="loginForm.code" maxlength="6" inputmode="numeric" autocomplete="one-time-code" />
        </el-form-item>
        <el-button class="submit-btn" type="primary" :loading="loading" native-type="submit">
          {{ loading ? '登录中...' : '登录' }}
        </el-button>
      </el-form>
      <p v-if="errorMsg" role="alert" class="error-msg">{{ errorMsg }}</p>
    </div>
  </div>
</template>

<script>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { loginApi } from '@/api/index'

export default {
  name: 'LoginPage',
  setup() {
    const router = useRouter()
    const loading = ref(false)
    const errorMsg = ref('')
    const loginForm = ref({
      username: '',
      password: '',
      code: '',
    })

    const handleLogin = async () => {
      if (loading.value) return
      loading.value = true
      errorMsg.value = ''

      try {
        await loginApi(loginForm.value)
        router.push('/')
      } catch (error) {
        errorMsg.value = error.message || '登录失败，请检查用户名、密码和验证码'
      } finally {
        loading.value = false
      }
    }

    return {
      loading,
      errorMsg,
      loginForm,
      handleLogin,
    }
  },
}
</script>

<style scoped>
.login-container {
  display: grid;
  place-items: center;
  min-height: calc(100svh - 70px);
  padding: 24px 18px clamp(24px, 6vh, 64px);
}
.login-box {
  width: min(100%, 420px);
  text-align: center;
}
h2 {
  font: 700 43px/1.2 var(--serif);
  letter-spacing: 0.03em;
  margin: 16px 0 32px;
}
h2 span {
  position: relative;
  isolation: isolate;
}
h2 span::before {
  content: '';
  position: absolute;
  bottom: 4px;
  left: -3px;
  right: -5px;
  height: 11px;
  transform: rotate(-4deg);
  background: var(--spot);
  z-index: -1;
  clip-path: polygon(2% 13%, 100% 0, 96% 90%, 0 100%);
}
:global(html.dark .login-box h2 span::before) {
  opacity: 0.56;
}
.el-form {
  background: var(--base);
  border: 1px solid var(--rule);
  border-radius: 16px;
  padding: clamp(20px, 4vw, 34px);
  text-align: left;
}
:deep(.el-input__wrapper) {
  min-height: 44px;
  padding: 0 13px;
}
:deep(.el-form-item__label) {
  margin-bottom: 6px;
  font-weight: 500;
}
.submit-btn {
  width: 100%;
  height: 44px;
  margin-top: 6px;
  border-radius: 24px;
  font-size: 15px;
}
.error-msg {
  color: var(--el-color-danger);
  margin: 14px 0;
  font-size: 14px;
}
.login-box::after {
  content: '';
  display: block;
  margin: 30px 0 0;
  height: 13px;
  border-block: 1px solid var(--thin);
  background: repeating-linear-gradient(-45deg, transparent 0 5px, var(--thin) 5px 6px);
}
</style>
