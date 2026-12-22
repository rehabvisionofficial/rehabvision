// =============================================================================
// vite.config.js — settings for Vite, the tool that runs the website in
// development (npm run dev) and bundles it for production (npm run build).
// =============================================================================

import { build, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { SITE } from './src/seo/paths.js'
import { appShellHtml, notFoundHtml, pageHtml } from './src/seo/html.js'

// After the build, writes the files search engines and AI crawlers read:
//   index.html, ar.html, pricing.html, …  one per public page, with its text,
//     title, description and structured data already in the HTML
//   app.html   the empty page the app's own screens start from (login, dashboard, …)
//   404.html   unknown addresses, with a real 404 status
//   sitemap.xml, llms.txt
// Vercel serves /pricing from pricing.html (cleanUrls) and the app's screens from
// app.html (rewrites), both in vercel.json.
const seoPages = () => ({
  name: 'seo-pages',
  apply: 'build',
  async closeBundle() {
    const root = import.meta.dirname
    const dist = resolve(root, 'dist')
    const tmp = resolve(root, 'node_modules/.seo-prerender') // inside node_modules, so its imports resolve
    await build({
      root, configFile: false, logLevel: 'warn', plugins: [react()], publicDir: false,
      build: { ssr: 'src/seo/prerender.jsx', outDir: tmp, emptyOutDir: true, rollupOptions: { output: { entryFileNames: 'prerender.mjs' } } },
    })
    const { default: prerender } = await import(`${pathToFileURL(resolve(tmp, 'prerender.mjs'))}?t=${Date.now()}`)
    const { pages, alternates, sitemap, llms, jsonLd } = await prerender()
    rmSync(tmp, { recursive: true, force: true })

    const html = readFileSync(resolve(dist, 'index.html'), 'utf8')
    const write = (name, text) => writeFileSync(resolve(dist, name), text)
    for (const page of pages) {
      write(page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`, pageHtml(html, { ...page, url: SITE + page.path, alternates, jsonLd }))
    }
    write('app.html', appShellHtml(html))
    write('404.html', notFoundHtml(html))
    write('sitemap.xml', sitemap)
    write('llms.txt', llms)
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), seoPages()], // React/JSX support, and the ready-made public pages
  server: {
    // The website runs on port 5173 and the backend on port 5001.
    // This forwards any request starting with /api to the backend, so the
    // frontend code can simply call fetch("/api/sessions").
    proxy: {
      '/api': `http://localhost:${process.env.API_PORT || 5001}`, // API_PORT: the test server with made-up data
    },
  },
})
