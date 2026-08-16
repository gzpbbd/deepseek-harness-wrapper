<script setup lang="ts">
import { ref } from 'vue'

const username = ref('')
const password = ref('')
const showPassword = ref(false)
const error = ref('')
const submitting = ref(false)

async function submit(): Promise<void> {
  if (submitting.value) return
  submitting.value = true
  error.value = ''
  try {
    const res = await fetch('/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: username.value, password: password.value }),
    })
    if (res.ok) {
      window.location.href = '/'
      return
    }
    const payload = await res.json().catch(() => ({})) as { error?: string }
    error.value = payload.error ?? '登录失败'
  } catch {
    error.value = '网络错误，请重试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="login">
    <form class="card" @submit.prevent="submit">
      <h1>DeepSeek Harness</h1>
      <label>
        <span>用户名</span>
        <input v-model="username" name="username" autocomplete="username" required />
      </label>
      <label class="password-field">
        <span>密码</span>
        <div class="password-wrap">
          <input
            v-model="password"
            name="password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            required
          />
          <button
            type="button"
            class="password-toggle"
            :aria-label="showPassword ? '隐藏密码' : '显示密码'"
            :title="showPassword ? '隐藏密码' : '显示密码'"
            @click="showPassword = !showPassword"
          >
            <svg v-if="showPassword" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
              <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
              <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
          </button>
        </div>
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="submit" class="submit" :disabled="submitting">登录</button>
    </form>
  </main>
</template>

<style>
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body {
  font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC',
    'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
  background: linear-gradient(135deg, #f9faff 0%, #f5f7ff 100%);
  color: #111827;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  padding-bottom: max(16px, env(safe-area-inset-bottom));
}

.login { width: 420px; max-width: calc(100vw - 32px); }

.card {
  width: 100%;
  background: #ffffff;
  border: 1px solid rgba(0, 0, 0, 0.04);
  border-radius: 12px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  padding: 32px 28px;
}

h1 {
  margin: 0 0 24px;
  font-size: 22px;
  font-weight: 700;
  color: #111827;
  text-align: center;
  letter-spacing: -0.01em;
}

label { display: block; margin-bottom: 16px; }
label span {
  display: block;
  margin-bottom: 6px;
  font-size: 14px;
  color: #6b7280;
}

input {
  width: 100%;
  padding: 12px 14px;
  font-size: 16px;
  font-family: inherit;
  color: #111827;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  transition: border-color 0.15s, box-shadow 0.15s;
}
input::placeholder { color: #9ca3af; }
input:focus {
  outline: none;
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
}

/* Password visibility toggle inside the field. */
.password-wrap { position: relative; }
.password-wrap input { padding-right: 44px; }
.password-toggle {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #9ca3af;
  cursor: pointer;
}
.password-toggle svg { width: 20px; height: 20px; }
.password-toggle:hover { color: #6366f1; background: rgba(99, 102, 241, 0.08); }

.error {
  min-height: 20px;
  margin: 0 0 12px;
  font-size: 14px;
  color: #dc2626;
}

.submit {
  width: 100%;
  min-height: 48px;
  padding: 12px 14px;
  font-size: 16px;
  font-weight: 600;
  font-family: inherit;
  color: #ffffff;
  background: #6366f1;
  border: none;
  border-radius: 12px;
  cursor: pointer;
  transition: background-color 0.15s;
}
.submit:hover:not(:disabled) { background: #4f46e5; }
.submit:disabled { opacity: 0.6; cursor: default; }

/* Mobile / tablet: card fills the width, aligned toward the top. */
@media (max-width: 768px) {
  body { align-items: flex-start; padding-top: 4vh; }
  .card { padding: 24px 20px; }
  h1 { font-size: 20px; margin-bottom: 20px; }
}

/* Dark mode (matches dsh's own dark theme). */
@media (prefers-color-scheme: dark) {
  body {
    background: linear-gradient(135deg, #16161d 0%, #101013 100%);
    color: #e6e8eb;
  }
  .card {
    background: #1e1e2e;
    border-color: rgba(255, 255, 255, 0.06);
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
  }
  h1 { color: #f3f4f6; }
  label span { color: #9aa3b2; }
  input {
    background: #16161d;
    border-color: #374151;
    color: #e6e8eb;
  }
  input::placeholder { color: #6b7280; }
  input:focus { border-color: #6366f1; }
  .password-toggle { color: #6b7280; }
  .password-toggle:hover { color: #818cf8; background: rgba(99, 102, 241, 0.15); }
}
</style>
