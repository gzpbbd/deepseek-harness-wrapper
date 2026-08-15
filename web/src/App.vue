<script setup lang="ts">
import { ref } from 'vue'

const username = ref('')
const password = ref('')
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
      <label>
        <span>密码</span>
        <input v-model="password" name="password" type="password" autocomplete="current-password" required />
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="submitting">登录</button>
    </form>
  </main>
</template>

<style>
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body {
  font-family: system-ui, -apple-system, sans-serif;
  background: #0f1115;
  color: #e6e8eb;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  padding-bottom: max(16px, env(safe-area-inset-bottom));
}
.login { width: 100%; max-width: 360px; }
.card {
  background: #171a21;
  border: 1px solid #2a2f3a;
  border-radius: 12px;
  padding: 28px 24px;
}
h1 { margin: 0 0 20px; font-size: 20px; text-align: center; }
label { display: block; margin-bottom: 12px; }
label span { display: block; margin-bottom: 6px; font-size: 14px; color: #9aa3b2; }
input {
  width: 100%;
  padding: 12px 14px;
  font-size: 16px;
  border-radius: 8px;
  border: 1px solid #2a2f3a;
  background: #0f1115;
  color: #e6e8eb;
}
input:focus { outline: 2px solid #4d6bfe; border-color: transparent; }
button {
  width: 100%;
  padding: 12px 14px;
  font-size: 16px;
  border: none;
  border-radius: 8px;
  background: #4d6bfe;
  color: #fff;
  cursor: pointer;
  min-height: 48px;
}
button:disabled { opacity: .6; }
.error { min-height: 20px; margin: 0 0 8px; color: #ff6b6b; font-size: 14px; }
</style>
