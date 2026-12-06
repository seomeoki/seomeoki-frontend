import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { defineConfig } from 'vitest/config'
import { HomeIntro, HomeSearch } from './src/pages/home/HomeIntro.tsx'

const backend = 'http://localhost:8080'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'home-html',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const index = bundle['index.html']
          if (index?.type !== 'asset' || typeof index.source !== 'string') {
            throw new Error('홈 HTML을 만들 진입 파일이 없습니다')
          }
          const head = renderToStaticMarkup(createElement(HomeSearch))
          const intro = renderToStaticMarkup(createElement(HomeIntro))
          const source = index.source
            .replace(/<meta name="description"[^>]*>/, '')
            .replace(/<title>.*?<\/title>/, head)
            .replace('<div id="root"></div>', `<div id="root"><main class="home-preview">${intro}</main></div>`)
          this.emitFile({ type: 'asset', fileName: 'home.html', source })
        },
      },
    },
  ],
  server: {
    // 개발 중에는 같은 주소로 백엔드를 불러 쿠키와 CORS 문제를 피한다
    proxy: {
      '/api': backend,
      '/oauth2': backend,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
})
