# Connect the frontend to the Spring Boot monolith

The frontend calls the API at `/api`. While the backend is not ready, a mock API (MSW) answers in the browser with demo data. These steps connect the real backend.

## 1. Run both in development

1. Start Spring Boot on port 8080.
2. Create `.env.local` with this line:

   ```
   VITE_USE_MOCKS=false
   ```

3. Run `npm run dev`. Vite sends every `/api/*` request to `http://localhost:8080` (see `vite.config.ts`).

## 2. Ship one JAR

1. Build the frontend:

   ```
   npm ci
   VITE_USE_MOCKS=false npm run build
   ```

2. Copy `dist/*` to `src/main/resources/static/` in the Spring Boot project. You can let Maven do this with the `frontend-maven-plugin`, or do it in CI.
3. Send all routes that are not API routes and not files to `index.html`, so React Router can handle them:

   ```java
   @Controller
   public class SpaController {
       // Any path without a dot (not a file) and not under /api.
       @GetMapping({"/{path:^(?!api$)[^\\.]*}", "/{path:^(?!api$)[^\\.]*}/**"})
       public String forward() {
           return "forward:/index.html";
       }
   }
   ```

4. Do not copy `mockServiceWorker.js` to production. It is harmless, but the production build does not use it when `VITE_USE_MOCKS=false`.

## 3. API contract the screens expect

The mock handlers in `src/mocks/handlers/*.ts` are the contract. Each handler has the method, path, body and response that the Spring controller must give.

| Area | Paths | Mock file |
|---|---|---|
| Auth | `POST /api/auth/login`, `/signup`, `/logout`, `/verify-email`, `/forgot-password`, `/reset-password`, `GET /api/auth/me` | `auth.ts` |
| Public | `GET /api/stays`, `/stays/featured`, `/stays/{id}`, `/stays/{id}/reviews`, `/stays/{id}/quote`, `/hosts/{id}`, `/destinations` | `public.ts` |
| Guest | `POST /api/bookings`, `/bookings/{id}/payment-result`, `/bookings/{id}/cancel`, `GET /api/trips`, `/trips/{id}`, `POST /api/reviews`, `/disputes`, `GET/PATCH/DELETE /api/account` | `guest.ts` |
| Host | `/api/host/**` | `host.ts` |
| Admin | `/api/admin/**` | `admin.ts` |

Rules for the backend:

- **Errors** use RFC 7807 `application/problem+json` with a `code` field. Spring Boot 3 gives `ProblemDetail`. Add the code with `problem.setProperty("code", "DATES_TAKEN")`. The screens use these codes: `BAD_CREDENTIALS`, `LOCKED`, `EMAIL_IN_USE`, `TOKEN_EXPIRED`, `TOKEN_USED`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_SUSPENDED`, `DATES_TAKEN`, `PRICE_CHANGED`, `CARD_DECLINED`, `MIN_NIGHTS`, `MAX_NIGHTS`, `TOO_MANY_GUESTS`, `CANNOT_CANCEL`, `ALREADY_STARTED`, `REVIEW_NOT_ALLOWED`, `NOT_OWNER`, `RANGE_HAS_BOOKING`, `VALIDATION`.
- **Field errors** go in `errors: [{ field, message }]`.
- **Auth** is a JWT in `Authorization: Bearer <token>`. A 401 opens the "Session ended" modal.
- **Admin routes** answer 404 (not 403) to users without the ADMIN role.
- **Payments**: `POST /api/bookings` reads the `Idempotency-Key` header. The same key returns the same booking.
- **Money** is in whole rupees. Dates are `YYYY-MM-DD`. Instants are ISO 8601.
- **Enums** match `src/lib/types.ts`, for example `BookingStatus`, `PaymentStatus`, `ListingStatus`.
- **Prices**: `src/lib/pricing.ts` shows the rules: service fee 6%, GST 12%, host fee 3%, weekly and monthly discounts. The backend must compute the same totals. The quote is the source of truth.
