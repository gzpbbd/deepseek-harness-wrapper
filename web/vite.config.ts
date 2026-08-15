import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// The login SPA builds into server/static-dist, which the wrapper serves
// under /__wrapper/* (and mounts as the /login page). The base must be
// /__wrapper/ so the built asset URLs fall inside the unauthenticated
// whitelist — /assets/ would be 401-gated before login.
export default defineConfig({
  plugins: [vue()],
  base: '/__wrapper/',
  build: {
    outDir: '../server/static-dist',
    emptyOutDir: true,
  },
})
