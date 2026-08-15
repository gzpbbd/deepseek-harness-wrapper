import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// The login SPA builds into server/static-dist, which the wrapper serves
// under /__wrapper/* (and mounts as the /login page).
export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: '../server/static-dist',
    emptyOutDir: true,
  },
})
