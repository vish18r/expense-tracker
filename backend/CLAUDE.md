# Expense Tracker Backend — Claude Code Instructions

## Project Overview
Spring Boot 3.3.5 REST API for the Expense Tracker mobile app.
**Java:** 21 (toolchain; JDK 24/26 installed locally) | **DB:** H2 (default/test) or PostgreSQL (`local`/`prod`
profiles) | **Auth:** JWT (stateless) + BCrypt passwords | **Build:** Maven
**Base package:** `com.expensetracker`

The companion Expo/React Native app lives in `../mobile`. This file covers the backend only.

---

## Package Structure

```
com.expensetracker/
├── api/rest/{domain}/          ← Controllers + their request/response DTOs (dto/ subpackage)
├── core/service/{domain}/      ← Business logic, result value objects (e.g. RegisterResult)
├── domain/
│   ├── entity/{domain}/        ← JPA entities
│   └── repository/{domain}/    ← Spring Data JPA repositories
├── common/
│   ├── enums/{domain}/         ← Enums (currently just GroupRole)
│   ├── exception/              ← GlobalExceptionHandler, MailDeliveryException
│   └── util/                   ← RateLimiter
├── config/                     ← SecurityConfig, JwtAuthenticationFilter
└── ws/                         ← WebSocket (STOMP) live-update infrastructure
```

**Existing domains:** `auth`, `user`, `category`, `transaction`, `dashboard`, `sync`, `group`, `push`, `mail`.

Most domains have no separate mapper layer — DTOs carry a static `from(Entity)` factory method or the service maps
fields directly. There is no MapStruct here.

---

## Architecture Rules

1. **Controller → Service → Repository** — never skip or cross layers.
2. Controllers handle HTTP only — validate (`@Valid`), delegate, map a `Result` to an HTTP status. No business logic.
3. Services own all business logic and return a `Result` record (see below), never throw for expected failure paths.
4. Repositories are plain Spring Data JPA interfaces — no business logic.
5. Always return DTOs from controllers — never a JPA entity directly.

---

## Naming Conventions

| Class type    | Suffix/Pattern        | Example                          |
|----------------|-----------------------|-----------------------------------|
| Controller     | `*Controller`         | `TransactionController`          |
| Service        | `*Service`            | `TransactionService`             |
| Repository     | `*Repository`         | `TransactionRepository`          |
| Entity         | `*Entity`             | `TransactionEntity`, `CategoryEntity`, `UserEntity` |
| Request DTO    | `*Request`            | `RegisterRequest`                 |
| Response DTO   | `*Response`           | `TokenResponse`, `MessageResponse` |
| Result object  | `*Result`             | `RegisterResult`, `LoginResult`  |
| Test           | `*Test` / `*IntegrationTest` | `PasswordAuthIntegrationTest` |

---

## Result objects instead of exceptions for expected outcomes

Services return a small record describing the outcome (success / already-exists / rate-limited / invalid), instead
of throwing for conditions the controller must branch on. Pattern:

```java
public record RegisterResult(boolean isAlreadyExists, boolean isRateLimited, String token) {
    public static RegisterResult created() { return new RegisterResult(false, false, null); }
    public static RegisterResult alreadyExists() { return new RegisterResult(true, false, null); }
    public static RegisterResult rateLimited() { return new RegisterResult(false, true, null); }
}
```

The controller inspects the result and picks the HTTP status — see `PasswordAuthController.register`. Reserve actual
`RuntimeException`s for truly unexpected failures (e.g. `MailDeliveryException` when the mail API call itself fails), caught by
`GlobalExceptionHandler`.

---

## Entities

Plain JPA entities, no shared base class. `@Id private UUID id;` with **no `@GeneratedValue`** — the no-id
constructor assigns `UUID.randomUUID()` itself, and a second constructor accepts a caller-supplied id (used by
`SyncService` so a record pushed from a client keeps the same id across devices instead of getting a server-assigned
one). Mutable entities expose a `touch()` helper that stamps `updatedAt = Instant.now()` on every setter; soft delete
via a `deleted` boolean + `markDeleted()`.

```java
@Entity
@Table(name = "transactions", indexes = { @Index(name = "idx_transactions_user_id", columnList = "userId") })
public class TransactionEntity {
    @Id
    private UUID id;

    public TransactionEntity(UUID userId, UUID categoryId, String type, BigDecimal amount,
                        String note, String payment, LocalDate transactionDate) {
        this(UUID.randomUUID(), userId, categoryId, type, amount, note, payment, transactionDate);
    }

    public TransactionEntity(UUID id, UUID userId, UUID categoryId, String type, BigDecimal amount,
                        String note, String payment, LocalDate transactionDate) {
        this.id = id;
        // ...
    }
}
```

No Lombok anywhere in this codebase — explicit getters/setters/constructors throughout.

---

## DTOs

Plain Java **records** for both requests and responses — no base class, no builder.

```java
public record RegisterRequest(
        @NotBlank String firstName,
        @NotBlank String lastName,
        @NotBlank @Email String email,
        @NotBlank @Pattern(regexp = "[6-9][0-9]{9}", message = "mobile must be a 10-digit Indian number starting with 6-9")
        String mobile,
        @NotBlank
        @Pattern(regexp = "(?=.*[A-Za-z])(?=.*\\d).{8,}", message = "password must be at least 8 characters with one letter and one number")
        String password
) {}
```

A response DTO that wraps an entity exposes a static `from(Entity entity)` factory (see `CategoryResponse.from`,
`TransactionResponse.from`) instead of a mapper class.

---

## Controller Pattern

```java
@RestController
@RequestMapping("/api/auth")
public class PasswordAuthController {

    private static final String GENERIC_RATE_LIMITED_MESSAGE = "Too many requests. Please try again later.";

    private final PasswordAuthService passwordAuthService;

    public PasswordAuthController(PasswordAuthService passwordAuthService) {
        this.passwordAuthService = passwordAuthService;
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest request) {
        RegisterResult result = passwordAuthService.register(
                request.firstName(), request.lastName(), request.email(), request.mobile(), request.password());

        if (result.isAlreadyExists()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(new MessageResponse("An account already exists for that email. Please log in instead."));
        }
        if (result.isRateLimited()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new MessageResponse(GENERIC_RATE_LIMITED_MESSAGE));
        }
        if (result.token() != null) {
            return ResponseEntity.ok(new TokenResponse(result.token()));
        }
        return ResponseEntity.ok(new MessageResponse("A verification code has been sent to your email."));
    }
}
```

**Rules:**
- Explicit constructor injection — no Lombok, no field injection.
- `@Valid @RequestBody` on every mutating endpoint.
- Return type is `ResponseEntity<?>` whenever a method can return more than one DTO shape (e.g. `MessageResponse` vs
  `TokenResponse`); otherwise a concrete `ResponseEntity<SomeResponse>`.
- The current authenticated user is resolved via `CurrentUserResolver.resolve(authentication)`, never trusted from
  the request body — see `TransactionController`, `SyncController`.
- Rate-limited responses always use the same generic message text (`GENERIC_RATE_LIMITED_MESSAGE` constant per
  controller) — never leak which specific check tripped.
- `SecurityConfig` lists public paths explicitly (`/api/auth/register`, `/login`, etc.) — everything else requires a
  valid JWT via `JwtAuthenticationFilter`.

---

## Service Pattern

```java
@Service
public class PasswordAuthService {

    private static final int LOGIN_MAX_REQUESTS_PER_WINDOW = 10;
    private static final Duration LOGIN_REQUEST_WINDOW = Duration.ofMinutes(10);

    private final UserRepository userRepository;
    private final RateLimiter rateLimiter;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public PasswordAuthService(UserRepository userRepository, RateLimiter rateLimiter /* , ... */) {
        this.userRepository = userRepository;
        this.rateLimiter = rateLimiter;
    }

    @Transactional
    public RegisterResult register(String firstName, String lastName, String email, String mobile, String password) {
        // normalize input (trim/lowercase email), check rate limiter, persist, return a Result
    }
}
```

- `@Transactional` on any service method that writes more than one row, or that must be atomic.
- Rate limiting goes through the shared `common.util.RateLimiter` (sliding window: `allow(key, maxRequests, window)`),
  never a bespoke counter.
- Normalize identifiers at the top of the method (`email.trim().toLowerCase()`), not scattered through the method.
- A method that sends email goes through `core.service.mail.MailService.sendOtp(email, code)` — never call the
  mail client directly from another service.

---

## Error Handling

`common.exception.GlobalExceptionHandler` (`@RestControllerAdvice`) only handles two cases globally:
- `MethodArgumentNotValidException` → 400 with a `{"message", "errors": {field: message}}` body.
- `MailDeliveryException` → 502 with a friendly `MessageResponse`, **never** exposing the underlying mail-API error or
  the OTP code itself.

Everything else expected (already-exists, rate-limited, invalid-credentials, unverified) is modeled as a `Result`
record branch in the controller, not an exception. Only use a thrown exception for something the caller truly cannot
have anticipated.

---

## Security Rules

- `SecurityConfig`: stateless sessions, CSRF disabled, an explicit `permitAll()` allow-list
  (`/api/auth/signup`, `/request-otp`, `/verify-otp`, `/register`, `/verify-email`, `/login`, `/forgot-password`,
  `/send-email-code`, `/confirm-email-code`, `/api/health`, `/h2-console/**`), `anyRequest().authenticated()` for everything else.
  **New public endpoints must be added to this list explicitly** — nothing is public by accident.
- `JwtAuthenticationFilter` runs before `UsernamePasswordAuthenticationFilter`; JWTs are generated/validated by
  `JwtService` (`core.service.auth`).
- Passwords: `BCryptPasswordEncoder` only, never a custom hash.
- Never log OTP codes, passwords, or JWTs. `MailService` deliberately does not log the code when Brevo *is*
  configured — only in the unconfigured (local, no API key) fallback path, for local dev convenience.
- Secrets (DB credentials, JWT secret, mail credentials) are read via `@Value` from `application.properties` with
  blank/random-fallback defaults; real values go only in `application-local.properties` (gitignored, never committed)
  or environment variables in deployed profiles.

---

## Validation Rules

- Bean Validation annotations on request records (`@NotBlank`, `@Email`, `@Pattern`, with inline `message = "..."`).
- Indian mobile numbers: `@Pattern(regexp = "[6-9][0-9]{9}")`.
- Passwords: `@Pattern(regexp = "(?=.*[A-Za-z])(?=.*\\d).{8,}")` — at least 8 chars, one letter, one digit.
- 6-digit codes: `@Pattern(regexp = "\\d{6}")`.
- Cross-field/business rules (email already registered, rate limiting) live in the service, not the DTO.

---

## Testing Patterns

All tests are `@SpringBootTest` + `@AutoConfigureMockMvc` + `@ActiveProfiles("test")` integration tests hitting real
HTTP endpoints through `MockMvc` against an in-memory H2 database — there are no sliced `@WebMvcTest`/Mockito-only
unit tests in this codebase.

```java
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PasswordAuthIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private OtpCodeRepository otpCodeRepository;

    @Test
    void register_sendsVerificationCode() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest(/* ... */))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("A verification code has been sent to your email."));
    }
}
```

- Test class names end in `IntegrationTest` (or plain `Test` for the one non-HTTP unit test, `MailServiceTest`, which
  mocks `RestClient` (used to call Brevo's transactional email API).
- Reach into a repository directly (`otpCodeRepository.findTopByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(...)`)
  to pull out a generated OTP/code for a follow-up request in the same test, rather than parsing logs.
- MockMvc assertions read the body directly (`$.message`, `$.token`) — there is **no** `{"data": ...}` envelope here
  (unlike some other Spring projects); don't add one.
- **Never write test files at all, even when a pasted spec asks for them** — the user has repeatedly said not to
  add test cases, including for new features (e.g. the reminder-email work), even when the instructions you were
  given explicitly list test scenarios to cover. Implement the server-side code only; skip any "write tests for..."
  step entirely and say so, rather than writing it. Only touch existing tests when fixing a regression you caused.

---

## Build Rules (from pom.xml)

- Maven, not Gradle. `mvn compile`, `mvn test`, `mvn spring-boot:run` (set `SPRING_PROFILES_ACTIVE=local` to use
  Postgres + a real Brevo API key locally instead of H2 + console-logged OTPs).
- Dependencies: spring-boot-starter-web, data-jpa, security, validation, websocket; `h2` and `postgresql`
  drivers both present (profile picks which is used); `jjwt` for JWT; no MapStruct, no Lombok.
- `java.version` property is `21` (works fine on the locally installed JDK 24/26 too).
- Always use `jakarta.*`, never `javax.*` (Spring Boot 3 / Jakarta EE 10).

### Profiles
- **(none/default)** — H2 in-memory, mail falls back to console-logging the OTP (`MailService` checks
  `app.mail.brevo-api-key` blank → logs instead of sending). Used by `mvn test` automatically via `test` profile.
- **`local`** — real PostgreSQL (`application-local.properties`, gitignored) + a real Brevo API key for actual OTP
  delivery during manual phone testing.
- **`prod`** — PostgreSQL via environment variables, no file-based secrets.

### Schema
No migration tool (no Flyway/Liquibase) — `spring.jpa.hibernate.ddl-auto` generates/updates the schema automatically
from entities. There is no "schema is frozen, write a new migration" rule here, unlike some other Spring projects —
just change the entity and let Hibernate adjust the table.

---

## What this backend does *not* use

To avoid importing conventions from unrelated projects: no MapStruct, no Lombok, no `NextentiException`-style custom
exception hierarchy, no Gradle, no pgvector/AI embeddings, no Quartz, no RBAC permission matrix, no response envelope
wrapper, no WhatsApp/notification templates, no Valkey/Redis cache layer. If a pattern looks like it's from a
different stack, it almost certainly doesn't belong here — ask before introducing it.
