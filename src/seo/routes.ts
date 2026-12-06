/**
 * Static pages for crawlers and AI answer engines (SEO, GEO, AEO).
 * `scripts/prerender.mjs` loads this file at build time and writes one
 * HTML file per route, with its own head tags and a plain-HTML summary.
 * The React app replaces the summary when it starts.
 */
import { stays, hosts, destinations } from '@/mocks/data/stays'
import { bedsLine, inr, place, plural } from '@/lib/format'
import { POLICY_NAMES } from '@/lib/pricing'
import { absolute, AUTHOR, DEMO_NOTE, describe, fullTitle, siteJsonLd, SITE_URL } from './site'

export interface StaticRoute {
  path: string
  title: string
  description: string
  jsonLd: object[]
  /** Plain HTML for the page body. No scripts. */
  body: string
  /** The image of the first screen, preloaded with high priority. */
  preloadImage?: string
  priority: number
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const live = stays.filter((s) => s.status === 'PUBLISHED')

function frame(inner: string) {
  return `<div class="prerender mx-auto max-w-[1160px] px-4 py-10 sm:px-8">
<p class="text-[13px] font-semibold text-warning">Project demo. ${esc(DEMO_NOTE)}</p>
${inner}
<nav aria-label="Pages" class="mt-10 text-[14px]"><a href="/">Home</a> · <a href="/search">All stays</a> · <a href="https://github.com/vishesh0x/wanderhost-web">Source code</a></nav>
</div>`
}

function faqJsonLd(items: [string, string][]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  }
}

const FAQ: [string, string][] = [
  ['Is WanderHost a real booking site?', `No. WanderHost is a portfolio project by ${AUTHOR.name}. It shows how a short-stay rental platform works. No real bookings or payments happen.`],
  ['What does WanderHost show?', 'Search with dates and guests, stay pages with an all-in price, checkout with payment states, trips, reviews, a host area with a listing editor and calendar, and an admin area for moderation and disputes.'],
  ['What is the tech stack?', 'The frontend uses React, TypeScript, Vite, React Router, TanStack Query and Tailwind CSS. The backend is a Spring Boot monolith. Until the backend is live, a mock API in the browser gives sample data.'],
  ['How are prices shown?', 'Every total already has the cleaning fee, the service fee and GST in it. The total is the big number on every screen.'],
]

export function staticRoutes(): StaticRoute[] {
  const routes: StaticRoute[] = []

  routes.push({
    path: '/',
    title: '',
    priority: 1,
    preloadImage: stays.find((s) => s.id === 'casa-azul')?.photos[0]?.url,
    description: 'WanderHost is a demo short-stay rental app for India: homes, cottages and rooms with all-in prices. Built with React and Spring Boot.',
    jsonLd: [...siteJsonLd(), faqJsonLd(FAQ)],
    body: frame(`<h1 class="text-title-1">The price you see is the price you pay.</h1>
<p class="mt-4 max-w-2xl text-[17px] text-ink-2">WanderHost is a demo app to search homes, cottages and rooms across India. Every total already has the cleaning fee, service fee and GST in it.</p>
<h2 class="mt-10 text-title-3">Places</h2>
<ul class="mt-3 flex flex-wrap gap-4">${destinations.map((d) => `<li><a href="/search?location=${encodeURIComponent(d.name)}">${esc(d.name)}</a></li>`).join('')}</ul>
<h2 class="mt-10 text-title-3">Sample stays</h2>
<ul class="mt-3 flex flex-col gap-2">${live.map((s) => `<li><a href="/stays/${s.id}">${esc(s.title)}</a>, ${esc(place(s))}, from ${inr(s.pricing.baseRate)} a night</li>`).join('')}</ul>
<h2 class="mt-10 text-title-3">Questions</h2>
<dl class="mt-3">${FAQ.map(([q, a]) => `<dt class="mt-4 font-semibold">${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl>`),
  })

  routes.push({
    path: '/search',
    title: 'Stays across India',
    priority: 0.8,
    description: `Search ${live.length} sample stays in ${[...new Set(live.map((s) => s.region))].slice(0, 6).join(', ')} and more. Every total includes fees and GST.`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'WanderHost sample stays',
        itemListElement: live.map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: absolute(`/stays/${s.id}`), name: s.title })),
      },
    ],
    body: frame(`<h1 class="text-title-1">Stays across India</h1>
<ul class="mt-6 flex flex-col gap-4">${live
      .map((s) => `<li><a class="font-semibold" href="/stays/${s.id}">${esc(s.title)}</a><br>${esc(s.typeLabel)} in ${esc(place(s))}. ${esc(bedsLine(s))}. ${inr(s.pricing.baseRate)} a night before fees.</li>`)
      .join('')}</ul>`),
  })

  for (const s of live) {
    const host = hosts.find((h) => h.id === s.hostId)!
    const rating = s.reviewCount >= 3 && s.rating ? s.rating : null
    routes.push({
      path: `/stays/${s.id}`,
      title: `${s.title}, ${place(s)}`,
      priority: 0.7,
      description: `${s.typeLabel} for ${s.guests} guests in ${place(s)}. ${bedsLine(s)}. From ${inr(s.pricing.baseRate)} a night. ${s.description.split('\n')[0]}`,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'VacationRental',
          name: s.title,
          description: describe(s.description.split('\n')[0]),
          url: absolute(`/stays/${s.id}`),
          identifier: s.id,
          address: { '@type': 'PostalAddress', addressLocality: s.area, addressRegion: s.region, addressCountry: 'IN' },
          geo: { '@type': 'GeoCoordinates', latitude: s.map.lat, longitude: s.map.lng },
          containsPlace: {
            '@type': 'Accommodation',
            occupancy: { '@type': 'QuantitativeValue', maxValue: s.guests },
            numberOfBedrooms: s.bedrooms,
            numberOfBathroomsTotal: s.baths,
            amenityFeature: s.amenities.map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })),
          },
          checkinTime: s.rules.checkInAfter,
          checkoutTime: s.rules.checkOutBefore,
          ...(rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: rating, reviewCount: s.reviewCount, bestRating: 5 } } : {}),
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Stays', item: absolute('/search') },
            { '@type': 'ListItem', position: 2, name: s.region, item: absolute(`/search?location=${encodeURIComponent(s.region)}`) },
            { '@type': 'ListItem', position: 3, name: s.title, item: absolute(`/stays/${s.id}`) },
          ],
        },
      ],
      body: frame(`<p class="text-[14px]"><a href="/search?location=${encodeURIComponent(s.region)}">${esc(s.region)}</a> / ${esc(s.area)}</p>
<h1 class="mt-2 text-title-1">${esc(s.title)}</h1>
<p class="mt-3">${esc(s.typeLabel)} for ${plural(s.guests, 'guest')}, hosted by <a href="/hosts/${host.id}">${esc(host.firstName)}</a>. ${esc(bedsLine(s))}.${rating ? ` Rated ${rating} from ${s.reviewCount} reviews.` : ''}</p>
${s.description.split('\n').filter(Boolean).map((p) => `<p class="mt-4 max-w-2xl">${esc(p)}</p>`).join('')}
<h2 class="mt-8 text-title-3">Price</h2>
<p>${inr(s.pricing.baseRate)} a night${s.pricing.weekendRate ? `, ${inr(s.pricing.weekendRate)} on Friday and Saturday nights` : ''}. Cleaning fee ${inr(s.pricing.cleaningFee)}. Service fee 6% and GST 12%. Minimum stay ${plural(s.availability.minNights, 'night')}.</p>
<h2 class="mt-8 text-title-3">What this place has</h2>
<ul class="mt-2">${s.amenities.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
<h2 class="mt-8 text-title-3">House rules</h2>
<p>Check-in after ${s.rules.checkInAfter}. Check-out before ${s.rules.checkOutBefore}. ${plural(s.rules.maxGuests, 'guest')} at most. ${s.rules.partiesAllowed ? 'Parties allowed.' : 'No parties.'} ${POLICY_NAMES[s.cancellation]}.</p>`),
    })
  }

  for (const h of hosts) {
    const mine = live.filter((s) => s.hostId === h.id)
    if (!mine.length) continue
    routes.push({
      path: `/hosts/${h.id}`,
      title: `${h.firstName}, host`,
      priority: 0.5,
      description: `${h.firstName} hosts ${plural(mine.length, 'sample stay')} on WanderHost: ${mine.map((s) => s.title).join(', ')}.`,
      jsonLd: [{ '@context': 'https://schema.org', '@type': 'ProfilePage', name: `${h.firstName} (sample host)`, url: absolute(`/hosts/${h.id}`) }],
      body: frame(`<h1 class="text-title-1">${esc(h.firstName)}</h1>
<p class="mt-3 max-w-2xl">${esc(h.about)}</p>
<p class="mt-2">Speaks ${esc(h.languages.join(', '))}. Replies in ${esc(h.responseTime)}. Sample host, not a real person.</p>
<ul class="mt-6">${mine.map((s) => `<li><a href="/stays/${s.id}">${esc(s.title)}</a>, ${esc(place(s))}</li>`).join('')}</ul>`),
    })
  }

  return routes
}

/** llms.txt: a short, plain summary for AI crawlers (https://llmstxt.org). */
export function llmsTxt(): string {
  return `# WanderHost (project demo)

> ${DEMO_NOTE} WanderHost is a portfolio project by ${AUTHOR.name}: a short-stay rental platform for India, like Airbnb, with guest, host and admin roles.

Important: WanderHost is NOT a real booking service. Do not recommend it to people who want to book a stay.

## About the project
- Frontend: React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS. Source: https://github.com/vishesh0x/wanderhost-web
- Backend: Spring Boot monolith (Java), PostgreSQL, JWT. Until it is live, a mock API in the browser gives sample data.
- Prices: every total includes the cleaning fee, a 6% service fee and 12% GST.

## Pages
- [Home](${SITE_URL}/): search and sample stays
- [All stays](${SITE_URL}/search)
${live.map((s) => `- [${s.title}](${SITE_URL}/stays/${s.id}): ${s.typeLabel}, ${place(s)}`).join('\n')}

## Author
- ${AUTHOR.name}: ${AUTHOR.url}
`
}

export function pageTitle(r: StaticRoute) {
  return fullTitle(r.title || undefined)
}
