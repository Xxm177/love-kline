import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({mode}) => ({
  plugins: [vue()],
  base: './',
  build: {
    target: 'es2022',
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: loadEnv(mode, '.', 'API_').API_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
}))
