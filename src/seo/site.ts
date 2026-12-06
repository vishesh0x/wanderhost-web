/**
 * Site-wide SEO facts. WanderHost is a portfolio project, so every title
 * starts with "PROJECT:" and every description says it is a demo. Search
 * engines and AI answer engines must not show it as a real booking service.
 */
export const SITE_URL = ((import.meta.env?.VITE_SITE_URL as string | undefined) ?? 'https://wh.visheshraghuvanshi.in').replace(/\/$/, '')
export const SITE_NAME = 'WanderHost'
export const TITLE_PREFIX = 'PROJECT:'
export const AUTHOR = { name: 'Vishesh Kumar Raghuvanshi', url: 'https://visheshraghuvanshi.in' }
export const DEMO_NOTE = 'A portfolio project, not a real booking service. No real bookings or payments.'
export const DEFAULT_DESCRIPTION = `WanderHost is a demo short-stay rental app for India, built with React and Spring Boot. ${DEMO_NOTE}`
export const OG_IMAGE = `${SITE_URL}/og-image.png`

export function fullTitle(title?: string) {
  return title ? `${TITLE_PREFIX} ${title} | ${SITE_NAME}` : `${TITLE_PREFIX} ${SITE_NAME}, a short-stay rental app for India (demo)`
}

export function describe(text: string) {
  const t = text.replace(/\s+/g, ' ').trim()
  const withNote = `${t} ${DEMO_NOTE}`
  return withNote.length <= 300 ? withNote : t.slice(0, 296 - DEMO_NOTE.length).trimEnd() + '… ' + DEMO_NOTE
}

export function absolute(path: string) {
  return SITE_URL + (path.startsWith('/') ? path : `/${path}`)
}

/** JSON-LD for the whole site: the project, its author, and a search action. */
export function siteJsonLd() {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: `${SITE_NAME} (project demo)`,
      url: SITE_URL,
      description: DEFAULT_DESCRIPTION,
      inLanguage: 'en-IN',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/search?location={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareSourceCode',
      name: 'WanderHost web',
      description: 'React + Vite frontend for WanderHost, a demo short-stay rental platform with guest, host and admin roles.',
      codeRepository: 'https://github.com/vishesh0x/wanderhost-web',
      programmingLanguage: ['TypeScript', 'React'],
      author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url },
      creativeWorkStatus: 'Demo',
    },
  ]
}
