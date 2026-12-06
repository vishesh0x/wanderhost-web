# WanderHost web

> **Project demo.** WanderHost is a portfolio project, not a real booking service. No real bookings or payments happen.

WanderHost is a short-stay rental platform for India, like Airbnb. It has 3 roles: guest, host and admin. This repo is the React frontend. The backend is a Spring Boot monolith in a separate repo.

**Live:** https://wh.visheshraghuvanshi.in

## Stack

React 19 · TypeScript · Vite · React Router · TanStack Query · Tailwind CSS v4 · React Hook Form + Zod · MSW (mock API)

## Start

```bash
npm install
npm run dev        # http://localhost:5173, with the mock API and sample data
```

### Demo accounts

The password for all of them is `wanderhost`.

| Role | Email |
|---|---|
| Guest | `arjun.rao@example.com` |
| Host | `meera@example.com` |
| Admin | `priya.admin@example.com` |
| Email not verified | `new.user@example.com` |

The account menu has **Reset demo data**. The demo data is kept in your browser's `localStorage`.

### Try the edge cases

| What | How |
|---|---|
| Card declined | Pay with a card that ends in `0002` |
| Bank step (3-D Secure) | Pay with a card that ends in `3220`, or pay with UPI |
| Price changed at checkout | Pay with a card that ends in `0119` |
| Dates taken | Open Casa Azul with booked dates in the URL (`?checkIn=…&checkOut=…`) |
| Expired or used email link | `/verify-email?token=expired` or `?token=used` |
| Server error everywhere | Add `?demo=500` to any URL |
| Slow network | Add `?demo=slow` to any URL |
| Admin route as a guest | `/admin` shows a 404 |

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with the mock API |
| `npm run build` | Type-check, build, then pre-render the public pages, `sitemap.xml` and `llms.txt` |
| `npm run preview` | Serve the build |
| `npm run lint` | oxlint |

## Connect the Spring Boot backend

Set `VITE_USE_MOCKS=false`. In dev, Vite sends `/api` to `http://localhost:8080`. For production, set `VITE_API_BASE=https://api.wh.visheshraghuvanshi.in/api`. The full API contract is in [docs/spring-boot.md](docs/spring-boot.md).

Emails (Resend, Brevo or Mailjet) are sent by the backend. See [docs/email.md](docs/email.md) and the templates in [emails/](emails).

## Deploy to Cloudflare

**Cloudflare Pages** (Git integration):

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Output folder | `dist` |
| Environment variables | `VITE_USE_MOCKS=true` until the backend is live. Then `false`, plus `VITE_API_BASE`. |

Pages serves `index.html` for unknown paths, because the build has no `404.html`. `public/_headers` sets the security and cache headers.

**Cloudflare Workers** (static assets): `npm run build && npx wrangler deploy`. The settings are in `wrangler.jsonc`.

## SEO, GEO and AEO

- Every title starts with `PROJECT:`, and every description says that this is a demo.
- The public pages are pre-rendered at build time: the home page, search, each stay and each host. Each one has a canonical URL, Open Graph tags, JSON-LD and readable HTML. So crawlers that do not run JavaScript (many AI crawlers) can read them.
- Private pages get `noindex`. `robots.txt` blocks them too.
- `sitemap.xml` and `llms.txt` are written at build time.

## Code map

See [ARCHITECTURE.md](ARCHITECTURE.md).

## Author

Vishesh Kumar Raghuvanshi · https://visheshraghuvanshi.in
