import { absolute, describe, DEFAULT_DESCRIPTION, fullTitle, OG_IMAGE, SITE_NAME } from './site'

/**
 * Page head tags. React 19 moves <title>, <meta> and <link> to <head>.
 * Pages behind log-in pass `noindex`.
 */
export function Seo({
  title,
  description,
  path,
  image,
  noindex,
  jsonLd,
  type = 'website',
}: {
  title?: string
  description?: string
  /** Canonical path, for example "/stays/casa-azul". Leave out for no canonical. */
  path?: string
  image?: string
  noindex?: boolean
  jsonLd?: object | object[]
  type?: 'website' | 'article'
}) {
  const t = fullTitle(title)
  const d = description ? describe(description) : DEFAULT_DESCRIPTION
  const url = path ? absolute(path) : undefined
  return (
    <>
      <title>{t}</title>
      <meta name="description" content={d} />
      {noindex ? <meta name="robots" content="noindex, nofollow" /> : <meta name="robots" content="index, follow, max-image-preview:large" />}
      {url ? <link rel="canonical" href={url} /> : null}
      <meta property="og:site_name" content={`${SITE_NAME} (project demo)`} />
      <meta property="og:type" content={type} />
      <meta property="og:title" content={t} />
      <meta property="og:description" content={d} />
      {url ? <meta property="og:url" content={url} /> : null}
      <meta property="og:image" content={image ?? OG_IMAGE} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={t} />
      <meta name="twitter:description" content={d} />
      {jsonLd ? <script type="application/ld+json">{JSON.stringify(jsonLd)}</script> : null}
    </>
  )
}
