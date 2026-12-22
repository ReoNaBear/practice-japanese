import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const cache = (urlPattern: RegExp, cacheName: string) => ({ urlPattern, handler: 'CacheFirst' as const, options: { cacheName, cacheableResponse: { statuses: [200] }, rangeRequests: true } })

export default defineConfig({
  base: './',
  resolve: { alias: { path: 'path-browserify' } },
  build: { outDir: process.env.APK === '1' ? 'dist-app' : 'dist', chunkSizeWarningLimit: 1200 },
  plugins: [
    react(),
    VitePWA({
      // 打包成 APK 時檔案都在裡面,不需要離線快取,留著反而會看到舊內容
      disable: process.env.APK === '1',
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['*.{js,css,html,png}', 'assets/*'], globIgnores: ['audio/**', 'dict/**', 'data/**'],
        runtimeCaching: [cache(/\/audio\/.*\.mp3$/, 'mama-audio'), cache(/\/dict\/.*\.bin$/, 'mama-dict'), cache(/\/data\/.*\.json(\?.*)?$/, 'mama-data')],
      },
      manifest: {
        name: '媽媽的日文時光', short_name: '日文時光', description: '慢慢學，看得懂、會唱、能開口', lang: 'zh-Hant-TW',
        theme_color: '#f5f2e9', background_color: '#f5f2e9', display: 'standalone',
        icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
      },
    }),
  ],
  test: { environment: 'node' },
})
