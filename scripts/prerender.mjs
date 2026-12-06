/**
 * Build step after `vite build`: writes one HTML file per public route so
 * crawlers and AI answer engines that do not run JavaScript still get a
 * title, description, canonical URL, Open Graph tags, JSON-LD and readable
 * text. Also writes sitemap.xml and llms.txt.
 *
 * Usage: node scripts/prerender.mjs   (runs from `npm run build`)
 */
import { createServer } from 'vite'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const DIST = 'dist'
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
try {
  const { staticRoutes, llmsTxt, pageTitle } = await vite.ssrLoadModule('/src/seo/routes.ts')
  const { absolute, describe, OG_IMAGE, SITE_URL } = await vite.ssrLoadModule('/src/seo/site.ts')
  // Preload the fonts that the first screen needs (Latin text, ₹ is in latin-ext),
  // so the title does not wait for the CSS to find them.
  const assets = await readdir(join(DIST, 'assets'))
  const fonts = assets.filter((f) => /^(anybody-latin(-ext)?-standard-normal|schibsted-grotesk-latin-wght-normal)-.*\.woff2$/.test(f))
  const preload = fonts.map((f) => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin />`).join('\n    ')
  let template = await readFile(join(DIST, 'index.html'), 'utf8')
  template = template.replace('</head>', `    ${preload}\n  </head>`)
  // index.html is also the SPA fallback (/trips, /host …), so every page gets these.
  const routes = staticRoutes()

  for (const r of routes) {
    const title = pageTitle(r)
    const desc = describe(r.description)
    const url = absolute(r.path)
    const head = [
      `<title data-prerender>${esc(title)}</title>`,
      `<meta data-prerender name="description" content="${esc(desc)}" />`,
      `<meta data-prerender name="robots" content="index, follow, max-image-preview:large" />`,
      `<link data-prerender rel="canonical" href="${esc(url)}" />`,
      `<meta data-prerender property="og:type" content="website" />`,
      `<meta data-prerender property="og:title" content="${esc(title)}" />`,
      `<meta data-prerender property="og:description" content="${esc(desc)}" />`,
      `<meta data-prerender property="og:url" content="${esc(url)}" />`,
      `<meta data-prerender property="og:image" content="${esc(OG_IMAGE)}" />`,
      `<meta data-prerender name="twitter:card" content="summary_large_image" />`,
      ...(r.preloadImage ? [`<link data-prerender rel="preload" as="image" href="${esc(r.preloadImage)}" fetchpriority="high" />`] : []),
      ...r.jsonLd.map((j) => `<script data-prerender type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`),
    ].join('\n    ')

    const html = template
      .replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, `<!--seo-->\n    ${head}\n    <!--/seo-->`)
      .replace('<div id="root"></div>', `<div id="root">${r.body}</div>`)

    const file = r.path === '/' ? join(DIST, 'index.html') : join(DIST, r.path, 'index.html')
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, html)
  }

  const today = new Date().toISOString().slice(0, 10)
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map((r) => `  <url><loc>${esc(absolute(r.path))}</loc><lastmod>${today}</lastmod><priority>${r.priority.toFixed(1)}</priority></url>`).join('\n')}
</urlset>
`
  await writeFile(join(DIST, 'sitemap.xml'), sitemap)
  await writeFile(join(DIST, 'llms.txt'), llmsTxt())
  console.log(`prerender: preloaded ${fonts.length} fonts`)
  console.log(`prerender: ${routes.length} pages, sitemap.xml and llms.txt for ${SITE_URL}`)
} finally {
  await vite.close()
}
