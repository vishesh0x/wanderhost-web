# Email: Resend, Brevo or Mailjet

The **backend** sends emails. The frontend never does, because an email API key is a secret and anyone can read frontend code. The frontend only has the pages that the email links open.

| Email | Link in the email | Frontend page |
|---|---|---|
| Verify email | `https://wh.visheshraghuvanshi.in/verify-email?token=…` | `src/pages/auth/VerifyEmailPage.tsx` |
| Reset password | `https://wh.visheshraghuvanshi.in/reset-password?token=…` | `src/pages/auth/ResetPasswordPage.tsx` |
| Booking confirmed | `/trips/{bookingId}` | `src/pages/guest/TripDetailPage.tsx` |
| Request accepted | `/trips/{bookingId}` | same |
| Refund issued | `/trips/{bookingId}` | same |
| Review reminder | `/trips/{bookingId}/review` | `src/pages/guest/ReviewPage.tsx` |
| New request (to host) | `/host/reservations/{id}` | `src/pages/host/ReservationDetailPage.tsx` |

The HTML templates are in [`/emails`](../emails). Copy them to `src/main/resources/templates/email/` in the Spring Boot project. They use Thymeleaf attributes (`th:text`, `th:href`).

## 1. Settings

```properties
# application.properties
wanderhost.mail.provider=${MAIL_PROVIDER:resend}   # resend | brevo | mailjet | log
wanderhost.mail.from-email=${MAIL_FROM:no-reply@wh.visheshraghuvanshi.in}
wanderhost.mail.from-name=WanderHost (project demo)
wanderhost.mail.api-key=${MAIL_API_KEY:}
wanderhost.mail.api-secret=${MAIL_API_SECRET:}   # Mailjet only
wanderhost.frontend-url=${FRONTEND_URL:https://wh.visheshraghuvanshi.in}
```

Put `MAIL_API_KEY` (and `MAIL_API_SECRET`) in the Render environment variables. Never commit them.

For all three providers, verify the sending domain first: add the SPF, DKIM and DMARC DNS records that the provider gives you. You can add them in Cloudflare DNS. Without them, most emails go to spam.

## 2. One interface, one class per provider

```java
public record MailMessage(String toEmail, String toName, String subject, String html) {}

public interface MailSender {
    void send(MailMessage m);
}
```

```java
@Configuration
@EnableConfigurationProperties(MailProps.class)
class MailConfig {
    @Bean
    MailSender mailSender(MailProps p, RestClient.Builder http) {
        return switch (p.provider()) {
            case "resend" -> new ResendSender(p, http.build());
            case "brevo" -> new BrevoSender(p, http.build());
            case "mailjet" -> new MailjetSender(p, http.build());
            default -> m -> LoggerFactory.getLogger("mail").info("MAIL to {}: {}", m.toEmail(), m.subject());
        };
    }
}

@ConfigurationProperties("wanderhost.mail")
record MailProps(String provider, String fromEmail, String fromName, String apiKey, String apiSecret) {}
```

### Resend

```java
class ResendSender implements MailSender {
    private final MailProps p; private final RestClient http;
    ResendSender(MailProps p, RestClient http) { this.p = p; this.http = http; }

    public void send(MailMessage m) {
        http.post().uri("https://api.resend.com/emails")
            .header("Authorization", "Bearer " + p.apiKey())
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of(
                "from", p.fromName() + " <" + p.fromEmail() + ">",
                "to", List.of(m.toEmail()),
                "subject", m.subject(),
                "html", m.html()))
            .retrieve().toBodilessEntity();
    }
}
```

### Brevo

```java
class BrevoSender implements MailSender {
    private final MailProps p; private final RestClient http;
    BrevoSender(MailProps p, RestClient http) { this.p = p; this.http = http; }

    public void send(MailMessage m) {
        http.post().uri("https://api.brevo.com/v3/smtp/email")
            .header("api-key", p.apiKey())
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of(
                "sender", Map.of("name", p.fromName(), "email", p.fromEmail()),
                "to", List.of(Map.of("email", m.toEmail(), "name", m.toName())),
                "subject", m.subject(),
                "htmlContent", m.html()))
            .retrieve().toBodilessEntity();
    }
}
```

### Mailjet

```java
class MailjetSender implements MailSender {
    private final MailProps p; private final RestClient http;
    MailjetSender(MailProps p, RestClient http) { this.p = p; this.http = http; }

    public void send(MailMessage m) {
        http.post().uri("https://api.mailjet.com/v3.1/send")
            .headers(h -> h.setBasicAuth(p.apiKey(), p.apiSecret()))
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("Messages", List.of(Map.of(
                "From", Map.of("Email", p.fromEmail(), "Name", p.fromName()),
                "To", List.of(Map.of("Email", m.toEmail(), "Name", m.toName())),
                "Subject", m.subject(),
                "HTMLPart", m.html()))))
            .retrieve().toBodilessEntity();
    }
}
```

## 3. Render a template and send it

```java
@Service
@RequiredArgsConstructor
public class EmailService {
    private final MailSender sender;
    private final SpringTemplateEngine templates;
    @Value("${wanderhost.frontend-url}") private String frontendUrl;

    @Async   // do not make the user wait for the email API
    public void verifyEmail(User u, String token) {
        var ctx = new Context(Locale.forLanguageTag("en-IN"));
        ctx.setVariable("firstName", u.getFirstName());
        ctx.setVariable("link", frontendUrl + "/verify-email?token=" + token);
        sender.send(new MailMessage(u.getEmail(), u.getFirstName(), "Verify your email", templates.process("email/verify-email", ctx)));
    }
}
```

Rules that match the frontend:

- **Tokens:** a verify token lasts 24 hours, and a reset token lasts 1 hour. Both can be used only one time. An expired token answers `410` with `code: TOKEN_EXPIRED`. A used token answers `409` with `code: TOKEN_USED`. The pages show those states.
- **Forgot password:** always answer `204`, also for unknown emails, so nobody can test which emails have accounts.
- **Failures:** send with `@Async`, retry on a 5xx answer, and log failures. A failed email must not fail the booking.
- **Free plans:** all three have daily limits. For a demo, set `MAIL_PROVIDER=log` in development, so emails go to the log and not to real people.
