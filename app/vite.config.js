import { copyFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

export default defineConfig(({ command, mode }) => {
  // 生产构建（H5 / Android 云打包）强制校验接口地址：
  // 必须是 HTTPS 且不能是 localhost / 127.0.0.1 等调试地址，避免调试地址被打进正式包
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), '')
    // 平台环境变量（Cloudflare Pages / CI）优先于 .env.production 文件
    const apiBase = String(process.env.VITE_API_BASE_URL || env.VITE_API_BASE_URL || '').trim()
    if (apiBase) {
      if (!/^https:\/\//i.test(apiBase)) {
        throw new Error(
          `生产构建要求 VITE_API_BASE_URL 使用 HTTPS 地址，当前为：${apiBase}`
        )
      }
      if (/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(apiBase)) {
        throw new Error(
          `生产构建禁止使用本地调试地址：${apiBase}`
        )
      }
    } else {
      console.warn(
        '[build] 未配置 VITE_API_BASE_URL，构建产物将无法请求线上接口，只会显示本地缓存 / 内置示例数据'
      )
    }
  }

  return {
    // 仅开发服务器保留局域网 HTTP 地址判断；生产构建（H5 / App 云打包）该分支会被编译期剔除
    define: {
      __ALLOW_HTTP_DEV_API__: JSON.stringify(command === 'serve')
    },
    plugins: [
      uni(),
      {
        // UniApp H5 构建不会自动复制 app/public，这里把 Cloudflare Pages 的 _redirects
        // 与 /pc、/m 双端入口页复制到产物根目录
        name: 'copy-h5-public-files',
        apply: 'build',
        closeBundle() {
          const outDir = resolve(process.cwd(), 'dist/build/h5')
          if (!existsSync(outDir)) return
          for (const name of ['_redirects', 'pc.html', 'm.html']) {
            const source = resolve(process.cwd(), 'public', name)
            if (existsSync(source)) copyFileSync(source, resolve(outDir, name))
          }
        }
      }
    ],
    server: {
      host: '0.0.0.0',
      port: 5174,
      // 仅本地开发服务器：接口与图片代理到本机后端，避免浏览器跨域；生产构建不使用代理
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:3000',
          changeOrigin: true
        },
        '/uploads': {
          target: 'http://127.0.0.1:3000',
          changeOrigin: true
        }
      }
    }
  }
})
