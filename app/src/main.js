import { createSSRApp } from 'vue'
import App from './App.vue'

/* 字体：衬线标题 Noto Serif SC + 无衬线正文 Noto Sans SC / Plus Jakarta Sans
   均由 @fontsource 本地打包并按 unicode-range 切片，按需加载，不依赖外网 CDN */
import '@fontsource/noto-serif-sc/600.css'
import '@fontsource/noto-sans-sc/400.css'
import '@fontsource/noto-sans-sc/500.css'
import '@fontsource/plus-jakarta-sans/latin-400.css'
import '@fontsource/plus-jakarta-sans/latin-500.css'
import '@fontsource/plus-jakarta-sans/latin-600.css'

export function createApp() {
  const app = createSSRApp(App)
  return { app }
}
