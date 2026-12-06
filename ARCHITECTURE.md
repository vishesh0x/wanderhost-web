# Architecture

This file tells you where things are and why. Read it before you change code.

## Folders

```
src/
├── app/            router.tsx: every route, layouts and guards in one place
├── pages/          one file for each screen (a route). Pages fetch data and compose components.
│   ├── public/     home, search, stay, host profile (no log-in)
│   ├── auth/       log in, sign up, verify email, forgot and reset password
│   ├── guest/      checkout, payment status, trips, trip, review, receipt, account
│   ├── host/       dashboard, listings, 8-step editor, calendar, reservations, payouts
│   ├── admin/      queues, listing review, users, disputes, flags, audit log
│   └── system/     403, 404, 500, offline, QueryError, ErrorBoundary
├── components/
│   ├── ui/         shared design system: Button, fields, Modal, Tabs, Toast, calendar, price, status…
│   ├── layout/     headers, footer, side menus, layouts, route guards, global banners
│   ├── search/     the search bar (home, header, modal)
│   └── public/ guest/ host/ admin/ auth/   parts used by one area only
├── api/            fetch client (ApiError, idempotency) and TanStack Query hooks per area
├── auth/           AuthContext: session, roles, log-in modal, "session ended" modal
├── lib/            pure logic, no React: types, money and date format, pricing, URL trip state
├── mocks/          the fake backend (MSW): handlers per area, demo data, in-memory DB
├── seo/            <Seo> head tags, RouteSeo (noindex), static routes for pre-rendering
└── styles/         Tailwind v4 theme: brand tokens and type scale
scripts/prerender.mjs   writes static HTML, sitemap.xml and llms.txt after the build
emails/                 HTML email templates for Spring Boot (Thymeleaf)
docs/                   backend contract, email providers
public/                 static files: icons, Open Graph image, robots.txt, Cloudflare _headers
```

## Rules

1. **A page does not call `fetch`.** It uses a hook from `src/api/*`. The hooks call `api()` from `src/api/client.ts`.
2. **Money and dates only through `src/lib/format.ts`.** `inr()` gives ₹1,84,300 (Indian grouping). Dates look like "12 Jan 2027".
3. **Prices only through `src/lib/pricing.ts`.** The mock API and the screens use the same `computeQuote`, so a total is the same on every screen. The Spring Boot backend must use the same rules.
4. **The URL holds the trip.** Location, dates and guests live in the query string (`src/lib/searchState.ts`), so a user can share or reload any step.
5. **Every data screen has 3 states:** a `Skeleton` while it loads, `<QueryError>` on error, and an `EmptyState` when there is no data. The list of edge cases is in the design export (`plan/States`).
6. **Errors are `problem+json` with a `code`.** Screens check `isApiError(e, 'DATES_TAKEN')`, not message text.
7. **Shared look lives in `components/ui`.** If two areas need the same part, move it there.
8. **Copy follows the brand voice:** Simplified Technical English. Use short sentences, the active voice and exact numbers. Every error tells the user how to fix it.

## Data flow

```
page ──uses──▶ api/<area>.ts hook ──▶ api/client.ts ──fetch /api/…──▶ MSW (mocks/) or Spring Boot
                    ▲                                         │
                    └──────── TanStack Query cache ◀──────────┘
```

`VITE_USE_MOCKS=false` turns the mock API off. Nothing else changes.

## Roles and guards

| Guard | Rule | Where |
|---|---|---|
| `RequireAuth` | Without a session, the user goes to `/login?returnTo=…`. | trips, account, checkout |
| `RequireHost` | Without the HOST role, the user goes to `/become-a-host`. | `/host/*` |
| `RequireAdmin` | Without the ADMIN role, the user sees a 404, so the route stays hidden. | `/admin/*` |
| `requireAuth(fn)` | Opens the log-in modal, then runs `fn`. | "Book now", "Become a host" |

The backend must do the same checks. Frontend guards are only for the user experience.
