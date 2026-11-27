# Nextenti JavaApp — Claude Code Instructions

## Project Overview
Spring Boot 3.5.16 REST API for Nextenti platform.
**Java:** 24 | **DB:** PostgreSQL + pgvector | **Auth:** JWT (stateless) | **Build:** Gradle
**Base package:** `com.nextenti.services` | **Context path:** `/nextenti`

> **Every rule below is the short form.** The full statement, reasoning and incidents behind each live in
> **`docs/ARCHITECTURE_RULES.md`** under the same heading — read the matching section there before changing code a
> rule governs. The class / table / DTO / enum inventory is **`docs/CODEBASE_REFERENCE.md`** (read on demand; never
> `@`-import it here).

### Keeping this file small — read before adding to it

This file is loaded into every session, so its size is paid on every request. **`ClaudeMdSizeTest` fails the build
above 65,000 characters.** Never raise the limit to fit a change — move text out instead.

- **Add here only a rule that applies to code not yet written**, in one or two sentences, naming the class or doc
  holding the detail.
- **Everything else goes elsewhere:** full rule text, amendments, incidents → `docs/ARCHITECTURE_RULES.md`; a class's
  decisions → its javadoc; class/endpoint/enum inventory → `docs/CODEBASE_REFERENCE.md`.
- **A feature PR edits this file only when it introduces a new cross-cutting rule.** A new route, enum value, error
  code, template name or domain detail is not one.
- **Never automate edits to this file** (no git hook, no `claude -p` script) — that is how it grew past the limit.

---

## Package Structure

```
com.nextenti.services/
├── api/
│   ├── rest/{domain}/          ← Controllers
│   ├── error/                  ← ErrorDetails
│   ├── interceptor/            ← RequestHeaderInterceptor
│   └── utils/                  ← ResponseEntityUtil, LogRequestTime AOP annotation, RequestUtil, RequestParameterValidator, ApiDataResponse, GetResponseWrapperAdvice
├── app/
│   ├── config/                 ← SecurityConfiguration, ApplicationConfiguration, RestAuthenticationEntryPoint, FirebaseConfig, MailConfig, etc.
│   ├── audit/                  ← AuditorAwareImpl
│   └── web/                    ← NextentiAppConfig
├── core/
│   ├── service/{domain}/       ← Business logic (service/integration/ = third-party API clients; service/ai/ = LLM / embedding / reranker clients)
│   ├── dto/{domain}/           ← DTOs (dto/integration/ = third-party payloads and lookup-result records)
│   └── mapper/{domain}/        ← MapStruct mappers
├── domain/
│   ├── entity/{domain}/        ← JPA entities (extend NextentiBaseEntity)
│   └── repository/{domain}/    ← Spring Data JPA repositories (+ JdbcTemplate repositories for entity-less tables)
└── common/
├── enums/                  ← All enums; domain subpackages auth/, otp/, ntconfiguration/, userprofile/, jobs/, jobworkflow/, jobtracker/, notification/
├── exception/              ← NextentiException, GlobalExceptionHandler, ErrorCodeMapping
├── util/                   ← Shared utilities (DateTimeUtil, ValidationUtil, etc.)
└── validation/             ← Custom validators
```

LLM system prompts live as classpath resources under `src/main/resources/prompts/<feature>/`, loaded once at client
construction — a missing prompt file fails startup, not a request.

**Existing domains:** `auth`, `userprofile`, `availability`, `jobs`, `jobworkflow`, `jobtracker`, `notification`, `ntconfiguration`, `rbac`

---

## Architecture Rules

1. **Controller → Service → Repository** — never skip or cross layers.
2. Controllers handle HTTP only — zero business logic allowed.
3. Services own all business logic; throw `NextentiException` for every error case.
4. Repositories hold only database queries — no logic whatsoever.
5. Always use DTOs in API responses — never expose Entity classes directly in responses.
6. MapStruct Mappers convert Entity ↔ DTO — never map manually in service/controller code.

---

## Naming Conventions

| Class type   | Suffix/Pattern  | Example                   |
|--------------|-----------------|---------------------------|
| Controller   | `*Controller`   | `CandidateController`     |
| Service      | `*Service`      | `CandidateService`        |
| Repository   | `*Repository`   | `CandidateRepository`     |
| Entity       | `*Entity`       | `CandidateEntity`         |
| Mapper       | `*Mapper`       | `CandidateMapper`         |
| Enum         | `*Enum`         | `UserStatusEnum`          |
| Request DTO  | `*RequestDTO`   | `JobTemplateRequestDTO`   |
| Response DTO | `*ResponseDTO`  | `JobTemplateResponseDTO`  |
| Test         | `*Test`         | `CandidateControllerTest` |

The `rbac` DTOs predate this rule and omit the `DTO` suffix — new DTOs must still use `*RequestDTO` / `*ResponseDTO`.

---

## Base Classes — Always Extend

### Entity
`NextentiBaseEntity` provides `id` (UUID), `createdBy`, `modifiedBy`, `dateCreated`, `dateModified`, `dbVersion`
(`@Version`). It already carries `@EntityListeners(AuditingEntityListener.class)` — **do not repeat it on subclasses**.

```java
@Entity
@Table(name = "nt_<plural_table_name>")  // table names are always plural, e.g. nt_candidates
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExampleEntity extends NextentiBaseEntity {
    // Only define domain-specific fields here
}
```

- A `@ManyToOne` whose id is read on a hot listing path may be shadowed by a read-only scalar FK
  (`@Column(name = "<fk>_id", insertable = false, updatable = false)`, see `JobTrackerEntity.organizationId`). Never
  make both writable.
- **A pgvector embedding column is `@Basic(fetch = FetchType.LAZY)`, `insertable = false, updatable = false`** (see
  `JobEntity.jobEmbeddings`, `CandidateEntity.profileEmbedding`). Lazy basic fetch only works under Hibernate bytecode
  enhancement (Build Rules); every reader must run inside a transaction. A listing should not read the column at all.

### DTO
`NextentiBaseDTO` provides `id`, `createdBy`, `modifiedBy`, `createdDate`, `modifiedDate`, `dbVersion`. It is
`@JsonInclude(NON_NULL)` (nulls omitted) and `dbVersion` is `@JsonIgnore`.

```java
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ExampleResponseDTO extends NextentiBaseDTO {
    // Only define domain-specific fields here
}
```

### Java records as request DTOs
Simple inbound-only, immutable request DTOs may be records; use a `@Data` class when extending `NextentiBaseDTO` or
when fields must be mutable.

```java
public record ExampleRequestDTO(
    @NotBlank(message = "{field.required}")
    String fieldName
) {}
```

- Records may implement a shared view interface (e.g. `ExperienceTimeline`, `CandidateJobResponseViewDTO`).
- **A listing whose branches return different row shapes is typed**, not `List<Map<String, Object>>`: a marker view
  interface, one record per shape, page wrapper typed `List<? extends XxxItemViewDTO>` (see `AllJobsItemViewDTO`).
  Branch-only components are `@JsonInclude(NON_NULL)` and stamped via `withXxx(...)` copy methods.
- **Inbound webhook DTOs and third-party response records are `@JsonIgnoreProperties(ignoreUnknown = true)` on the
  record and every nested record** — an unknown vendor field must never 400. A drifting catalogue may be read as raw
  `JsonNode` with ordered accepted field names (see `InstitutionApiClient`).
- An internal resolution that must not change a public response shape is its own immutable record mapped to the
  unchanged response DTO by MapStruct (see `PincodeLocationDTO` → `PincodeLocationMapper`).
- **A response DTO never exposes a nested `data` property** unless it is the whole payload — it would suppress the
  `GetResponseWrapperAdvice` envelope. Rename it and pin the wire name with `@JsonProperty` (see
  `ResumeParseStatusResponseDTO.resumeData`).

---

## Controller Pattern

```java
@RestController
@RequestMapping("/example")
@SecurityRequirement(name = "bearerAuth")  // omit only for /auth/**, /social/**, or /customers/** endpoints
public class ExampleController {

    private static final Logger logger = LoggerFactory.getLogger(ExampleController.class);

    private final ExampleService exampleService;

    public ExampleController(ExampleService exampleService) {
        this.exampleService = exampleService;
    }

    @GetMapping(path = "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    @LogRequestTime
    public ResponseEntity<Object> getExample(@PathVariable UUID id,
                                             @RequestHeader HttpHeaders headers) throws NextentiException {
        logger.info("--Inside getExample method--");

        ExampleResponseDTO response = exampleService.getExample(id);

        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PostMapping(produces = MediaType.APPLICATION_JSON_VALUE, consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    @LogRequestTime
    public ResponseEntity<Object> createExample(@RequestBody @Valid ExampleRequestDTO dto,
                                                @RequestHeader HttpHeaders headers) throws NextentiException {
        logger.info("--Inside createExample method--");

        NextentiEntityResponse response = exampleService.createExample(dto);

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
    // PUT / PATCH / DELETE: same shape, service returns NextentiEntityResponse, HttpStatus.OK
}
```

**Rules:**
- Every endpoint method: `throws NextentiException`; first line `logger.info("--Inside <methodName> method--")`;
  `@PreAuthorize("hasRole('ADMIN')")`; `@RequestHeader HttpHeaders headers` as last parameter.
- Class-level `@SecurityRequirement(name = "bearerAuth")` (omit only on `/auth/**`, `/social/**`, `/customers/**`).
- `UUID` for `@PathVariable` ids. `produces = APPLICATION_JSON_VALUE` on every mapping; `consumes` only on
  POST/PUT/PATCH (`MULTIPART_FORM_DATA_VALUE` for uploads). `@RequestBody` before `@Valid`.
- GET returns the DTO directly with 200. POST → `CREATED`; GET/PUT/PATCH/DELETE → `OK`. Mutations return a
  `NextentiEntityResponse` built in the service via `ResponseEntityUtil`.
- Don't hand-roll `Collections.singletonMap("data", ...)` — `GetResponseWrapperAdvice` adds the envelope; a typed page
  DTO whose first component is `data` is returned directly.
- Vendor callback endpoints are named after the channel, not the vendor (`/otp/whatsapp/callback`), wrap the service
  call in try/catch and always return 200.
- A controller may omit a class-level `@RequestMapping` (or use a bare one) when its paths span unrelated prefixes
  (see `JobController`, `JobWorkflowController`, `JobTrackerController`).
- **"Current user" endpoints resolve the id from the token via `JwtUserHelper.getPrincipal()`, never from body or
  query.** This covers listing scope too: rows owned by one party take that party from the token. An optional query
  param names the *resource* looked up (`GET /organization?organizationId=`), never the caller.
- **A filter-driven listing whose only narrowing param is optional validates its query-string whitelist** with
  `RequestParameterValidator.validateParameters(HttpServletRequest, Set<String>)` before calling the service.
- Explicit constructor injection — not `@RequiredArgsConstructor`.
- Name a `@RequestParam` after what it identifies (`jobId`, not `id`); bind differing wire names explicitly
  (`@RequestParam(name = "id_token") String idToken`).

### GET response envelope — `GetResponseWrapperAdvice`

`GetResponseWrapperAdvice` (`api.utils`) wraps every successful GET body in `ApiDataResponse` → `{"data": ...}`.
Non-GET handlers opt in only by class#method in `ADDITIONAL_WRAPPED_METHODS`. Skipped: api-docs/swagger/actuator
paths, non-JSON bodies, `NextentiEntityResponse`, `byte[]`, a `Map` already keyed `data`, and any DTO with a `data`
component/`getData()`. **GET test assertions read `$.data.<field>`.**

### ResponseEntityUtil — Available Methods

Used in the **service layer** to build the `NextentiEntityResponse` returned to the controller.

| Method | Use for |
|--------|---------|
| `getCreateSuccessResponseEntity(String id, String entityKey)` | POST — "{0} successfully created" |
| `getCreateSuccessResponseEntityWithMessage(UUID id, String messageKey)` | POST — when the key already holds the full literal sentence |
| `getUpdateSuccessResponseEntity(String id, String entityKey)` | PUT/PATCH; also soft delete |
| `getDeleteSuccessResponseEntity(String id, String entityKey)` | DELETE — hard delete |
| `getLoginSuccessResponseEntity(String id, String entityKey)` | Login success |
| `getValidationSuccessResponseEntity(String messageKey)` | Validation/check success; bulk save with no single id |
| `getResponseEntity(NextentiException ex, String path)` | Internal to GlobalExceptionHandler — never call |

`entityKey` / `messageKey` are `messages.properties` keys.

---

## Service Pattern

```java
@Service
public class ExampleService {

    private final ExampleRepository exampleRepository;
    private final ExampleMapper exampleMapper;

    public ExampleService(ExampleRepository exampleRepository, ExampleMapper exampleMapper) {
        this.exampleRepository = exampleRepository;
        this.exampleMapper = exampleMapper;
    }

    public ExampleResponseDTO getExample(UUID id) throws NextentiException {
        ExampleEntity entity = exampleRepository.findById(id)
            .orElseThrow(() -> new NextentiException(
                ApplicationLayer.SERVICE_LAYER,
                ErrorCodeMapping.DAO_NOT_FOUND,
                "example.not.found"
            ));
        return exampleMapper.toDTO(entity);
    }
}
```

Multi-entity create flows that must be atomic annotate the service method `@Transactional`.

### Transaction propagation
- **A method whose `NextentiException` a caller deliberately swallows runs
  `@Transactional(propagation = REQUIRES_NEW, rollbackFor = NextentiException.class)`** — on `REQUIRED` it marks the
  caller's transaction rollback-only → `UnexpectedRollbackException` (see `JobTrackerService.createJobTracking`).
- A read path touching a lazy basic attribute (embeddings) needs `@Transactional(readOnly = true)`.
- A bulk write called transactionally from another bean of the same feature lives in its own bean (no
  self-invocation; see `InstitutionReplacementService.replaceAll`).

### Post-commit work via application events
Work that must start only after a commit is a record event consumed by
`@TransactionalEventListener(phase = AFTER_COMMIT, fallbackExecution = true)` (see `EmbeddingRequestedEvent` →
`InstantEmbeddingTrigger`). The durable flag stays the source of truth; racing workers claim the row with a
conditional `@Modifying` UPDATE returning `int`; instant entry points never throw. Detail: ARCHITECTURE_RULES.

### Re-ranking stage (feature-flagged)
`RerankScoreService` runs after the vector match commits (job side: claim → embed → match → re-rank → notify), writes
only `nt_job_match_rerank_scores`, swallows every failure, and is off by default (profiles opt in). Pairs are always
candidate-as-query / job-as-document; readers fall back to vector order on `DataAccessException`; the UI never sees a
raw reranker score (`MatchDisplayService.finalScore`). `status_updated_on` means "active since" — stamp it only on the
transition to `ACTIVE`. Full rules: ARCHITECTURE_RULES → Re-ranking stage.

### External lookups with a fallback provider
Each provider client **never throws** and returns a status record (`FOUND` / `NOT_FOUND` / `UNAVAILABLE`, see
`PincodeLookupResultDTO`); the service decides. `NOT_FOUND` → 404; `UNAVAILABLE` is never a 404. Providers run in
parallel (secondary on a virtual thread) and each outcome increments a Micrometer counter.

### Job-search external lookups
`POST /jobs/search`: embedding on the request thread via `OpenAiEmbeddingClient.embedForSearch` (single attempt, short
timeouts — never the retrying `embed()`), geocoding beside it on a virtual thread — never a fixed shared pool. Both
caches key on `SearchTextNormalizer.normalize(...)`, and the same normalised text is what is sent to the vendor.

### Monthly master-data sync (institutions)
The `sync_institutions` job upserts `nt_institutions` by normalized natural identity, never deletes, never touches
enrichment columns, and leaves the table untouched on an empty or failed fetch. Detail: ARCHITECTURE_RULES.

### Trusted organizations listing
`GET /organization/trusted` is anonymous-token reachable (`JwtAuthenticationFilter.ANONYMOUS_ALLOWED_PATHS`, no
`@PreAuthorize`), served by capped grouped JPQL projections, with exclusion/priority id lists as per-env properties.
Its `trustedOrganizations` cache is evicted by the mutations that change it; the 5-minute TTL is only a backstop.
Detail: ARCHITECTURE_RULES → Trusted organizations listing.

### RBAC permission matrix
`/nt/rbac` (`RbacPermissionController` → `RbacPermissionService`): only `SUPER_ADMIN` may write (caller from token);
module ids validated against `RbacModuleEnum`, roles against `UserRoleEnum`. Deviates from controller rules: no
`@PreAuthorize`, GETs return `ResponseEntity.ok(...)`.

### Caching
- Hot read paths may be `@Cacheable`. **Every region is declared in `CacheRegions` (name, TTL, value type)** and
  served from Valkey by `ValkeyCache` (in-memory when `app.cache.valkey.enabled=false`); an unregistered name fails
  at runtime. A cache whose write depends on the result is managed through `CacheManager` (see `PincodeService`).
- A cached value is plain JSON read back into its declared type — never cache an entity, a password hash or a
  `UserDetails`. A new region needs a sample in `CacheRegionsTest`.
- Only successful returns are cached. **Every mutation that can change a cached read must
  `@CacheEvict(value = {...}, allEntries = true)`** — `allEntries`, because the cache is keyed on the caller.
- Cache annotations are invisible to Mockito — cover them with a small real Spring context +
  `ConcurrentMapCacheManager` (see `UserOrganizationCacheEvictionTest`).
- **Free-form cross-instance data goes through `CacheService`** (Valkey when `app.cache.valkey.enabled`, no-op
  otherwise): best-effort, never fails a request, keys via `CacheKeyUtil.hashedKey`. Detail: ARCHITECTURE_RULES →
  Caching, Distributed cache (Valkey).

### Logging volume
Per-row and per-tick scheduler/hot-path work logs at `debug`; `info` is for something an operator would act on.
Handled, expected failures log the message only — no stack trace.

---

## Repository Pattern

```java
public interface ExampleRepository extends JpaRepository<ExampleEntity, UUID> {

    @Query("SELECT e FROM ExampleEntity e WHERE e.status = :status")
    List<ExampleEntity> findByStatus(@Param("status") ExampleStatusEnum status);
}
```

Rules (full text and examples: ARCHITECTURE_RULES → Repository Pattern):
- JPQL, not native SQL, unless absolutely necessary. Named `@Param` only.
- Need one column → single-column projection returning `Optional<T>`; need presence of a wide column →
  `exists…IsNotNull`.
- **A multi-column projection returns `List<Object[]>`, never `Optional<Object[]>`** (ClassCastException); caller
  takes `.stream().findFirst()`.
- **Push filters, ranges and limits into the query** — never a Java post-filter over an unbounded fetch; cap any
  unfiltered branch.
- **Aggregate in one grouped query**, not one query per bucket; batch per-id loop lookups into one `…ForIds(Collection)`
  query read into a `Map`. A whole count screen is one pass of `COUNT(*) FILTER (WHERE …)` conditional aggregates
  returning one projection row (see `JobRepository.findOrganizationJobsCounts`).
- **Only IDs needed → select only IDs.** **A vector-similarity query returns `[id, distance]` (plus narrow scalars
  the consumer needs), never entities**; cast both sides to `halfvec(3072)` to hit the HNSW index; score =
  `1.0 - distance / 2.0` in Java; resolve survivors with `findAllById` keeping similarity order.
- **An ANN query over the candidate HNSW index runs after a transaction-local widen**
  (`CandidateRepository.widenVectorSearchForTransaction`) — at pgvector's default `ef_search` of 40 a `LIMIT 300`
  silently returns ~40 rows and misses true neighbours (BUG4878).
- Prefer `exists…` over load-and-stream, and `@Modifying` UPDATE over load-mutate-save (caller must be
  `@Transactional`).
- **A flag several workers race to consume is claimed with a conditional `@Modifying` UPDATE returning `int`.**
- A derived finder that can match several rows → explicit `@Query … ORDER BY … LIMIT 1` returning `Optional`.
- Don't `JOIN FETCH` an association the caller no longer touches; use a plain `JOIN` + narrow interface projection.
- Interface projections live beside their repository in `domain.repository.{domain}` with `getXxx()` accessors.
- Custom `*RepositoryImpl` native SQL is built from **compile-time constant literals only** (Sonar S2077) — bind
  every variable, `setMaxResults` for caps.
- **A table with no JPA entity is served by a `JdbcTemplate` `@Repository`** (row shapes = nested records; text
  blocks strip trailing spaces; readers tolerate a missing table; tests mock `JdbcTemplate`).
- A caller-supplied filter combination may be a Criteria query taking `Specification<T>` or
  `BiFunction<From<?, T>, CriteriaBuilder, Predicate>`; predicate builders are declared on `From<?, T>`; grouping,
  ordering and paging belong in the query; "has a child with status X" is a correlated `EXISTS`; the `*Impl` is
  named after the `JpaRepository` it mixes into.

---

## Mapper Pattern

```java
@Mapper(
    componentModel = MappingConstants.ComponentModel.SPRING,
    unmappedTargetPolicy = ReportingPolicy.IGNORE
)
public interface ExampleMapper {

    @Mapping(target = "createdDate", source = "dateCreated")
    @Mapping(target = "modifiedDate", source = "dateModified")
    ExampleResponseDTO toExampleResponseDTO(ExampleEntity entity);

    @Mapping(target = "relatedEntity", ignore = true)
    ExampleEntity toExampleEntity(ExampleRequestDTO dto);

    @Mapping(target = "relatedEntity", ignore = true)
    void updateEntityFromDto(ExampleRequestDTO dto, @MappingTarget ExampleEntity entity);
}
```

Rules:
- Always `componentModel = MappingConstants.ComponentModel.SPRING` and `unmappedTargetPolicy = ReportingPolicy.IGNORE`.
  Never `INSTANCE = Mappers.getMapper(...)`. Individual `@Mapping`s, never `@Mappings({...})`.
- Always map `dateCreated` → `createdDate`, `dateModified` → `modifiedDate`.
- Ignore relationship fields DTO → Entity (set in service), or resolve them to id-only shells via `expression` /
  `default` helpers on the create path (see `JobWorkflowMapper.mapJob`).
- Always provide `updateEntityFromDto(dto, @MappingTarget entity)` for PUT. Use
  `NullValuePropertyMappingStrategy.IGNORE` to skip nulls, `SET_TO_NULL` on `@BeanMapping` for full replace.
- Helpers shared via `uses = ...` are `@Named`. Reuse mappings with `@InheritConfiguration`.
- Descriptive method names (`toExampleResponseDTO`, `toExampleEntity`).
- A mapper may be all `default` methods (row → map reshape) or map DTO → DTO. A projection-row → response-row
  reshape that exists for one listing stays in the service.

---

## Error Handling

Always throw `NextentiException` from the service layer:

```java
throw new NextentiException(
    ApplicationLayer.SERVICE_LAYER,          // DAO_LAYER | SERVICE_LAYER | BUSINESS_LAYER
    ErrorCodeMapping.DAO_NOT_FOUND,
    "message.key.from.messages.properties", // must exist in messages.properties
    "optionalArg1"                           // optional {0}, {1} substitutions
);
```

A guard-clause `throw` inside an `if` leaves one blank line after the opening `{`:

```java
if (dto.status() != JobWorkflowStatusEnum.APPLIED) {

    throw new NextentiException(
            ApplicationLayer.SERVICE_LAYER,
            ErrorCodeMapping.VALIDATION_FAILED,
            "jobworkflow.status.invalid"
    );
}
```

| Constant | HTTP | Use for |
|----------|------|---------|
| `DAO_NOT_FOUND` | 404 | Record not found by ID |
| `DAO_RECORD_NOT_FOUND` | 400 | Query returned no results |
| `DAO_RECORD_EXISTS` | 400 | Duplicate / unique constraint violation |
| `DAO_SAVE_FAILED` / `DAO_UPDATE_FAILED` / `DAO_DELETE_FAILED` | 500 | Persistence failure |
| `DAO_GET_LIST_FAILED` / `DAO_FIND_FAILED` | 500 | List / find query failure |
| `DAO_CONFLICT` / `SERVICE_CONFLICT` | 409 | Data-level / business-level conflict |
| `SERVICE_UNSUPPORTED_MEDIA_TYPE` | 415 | Unsupported `Content-Type` / upload extension |
| `SERVICE_UNAUTHORIZED_ACTION` | 401 | Auth failure |
| `SERVICE_FORBIDDEN_ACTION` | 403 | Forbidden operation |
| `SERVICE_INVALID_INPUT` | 400 | Invalid input; also a wrong password on login |
| `VALIDATION_FAILED` | 400 | Business rule validation failure |
| `INVALID_STATE` | 400 | Entity in wrong state for the operation |
| `HEADERS_NOT_CORRECT` | 400 | Required headers missing or wrong |
| `UNEXPECTED_ERROR` | 500 | Catch-all |

- New message keys go in `src/main/resources/messages.properties`. Never throw raw `RuntimeException`/`Exception`.
- `GlobalExceptionHandler` names the offending field for unreadable JSON; maps `UsernameNotFoundException` → 404
  (login flow only — `JwtAuthenticationFilter` leaves such a request unauthenticated → 401); all JWT failures → 401,
  specific branches before the generic `JwtException` one; the entitlement branch nests under `data`.
- **A legitimately empty listing returns `[]` with 200** — reserve 404 for a *named* record that does not exist.

---

## Security Rules

- All endpoints protected by default; make one public by adding it to `SecurityConfiguration` `.requestMatchers()`.
  Currently public: `/auth/**`, `/social/**`, `/otp/**`, `/aadhaar/**`, `/customers/**`, swagger/api-docs,
  `/jobs/details`, `/jobs/suggested`, `/jobs/latest`, `/callback-request`, `/token`, `/ntconfig/country-codes`,
  `/actuator/**`.
- `RestAuthenticationEntryPoint` makes unauthenticated requests answer 401 (not Spring's default 403) — keep it.
- Paths whose `Authorization` header must never be parsed go in `JwtAuthenticationFilter.TOKEN_IGNORED_PATHS`; never
  `permitAll()` a whole prefix such as `/auth/**` (some sub-paths are admin-only).
- `@PreAuthorize("hasRole('ADMIN')")` on every endpoint method.
- Never log passwords, tokens or PII. **A client whose credential travels in the query string never logs an exception
  message** (RestTemplate embeds the URL) — log type/status only.
- Passwords hashed with `BCryptPasswordEncoder` only.
- Vendor credentials are injected secrets defaulted to blank in `application.properties`; each client exposes an
  `isConfigured()` guard so blank credentials degrade to a skipped call.
- **Free text sent to a third-party LLM is scrubbed first** (HTML, e-mails, phones, URLs; no names/employers/colleges).
- `JwtUserHelper.getPrincipalOrNull()` pattern-matches the principal rather than casting.
- NT-management module access is data in `nt_rbac_permissions`, not annotations.

---

## Validation Rules

```java
@NotBlank(message = "{field.required}")
@Email(message = "{email.invalid}")
@Size(min = 8, max = 50, message = "{password.size}")
private String field;
```

- `@Valid` on every `@RequestBody`, and on nested collections/objects inside request DTOs.
- Prefer DTO Bean Validation for presence/range checks; keep the service for cross-field and jobType-driven rules.
- **Type a closed-set filter field as its enum, not `String`** — an unknown value then 400s instead of silently
  returning nothing; convert with `.name()` at the boundary.
- Custom validators in `common.validation`; message keys must exist in `messages.properties`.

---

## Enums

All enums live in `com.nextenti.services.common.enums` or a domain subpackage. **Always check for an existing enum
before creating one.** Full enum inventory, value lists, the `UserAuditLogStatusEnum → UserStatusEnum` mapping and the
notification enum contracts: ARCHITECTURE_RULES → Enums and `docs/CODEBASE_REFERENCE.md`.

- **Always `@Enumerated(EnumType.STRING)`, and enum values are stored UPPERCASE.** A `String` column backed by an enum
  persists `.name()`, never `getValue()`; vendor status strings are upper-cased before save. Exceptions (no backing
  enum, returned verbatim to the UI, or an external identifier): `nt_organization_billing_details.status`,
  `nt_promo_codes.*`, `nt_organization_subscriptions.discount_type`, `nt_tax_configs.tax_type`,
  `nt_rbac_permissions.module_id` (stores `RbacModuleEnum.getValue()`), `WhatsAppTemplateEnum` values.
- `UserStatusEnum` has no `INACTIVE` — use `DELETED`.
- `PlatformEnum.fromValue` falls back to `WEB` for null/blank/unknown.
- **WhatsApp template names are compile-time `WhatsAppTemplateEnum` constants, never properties.** Whether a template
  carries a dynamic URL button is part of its registration and the caller must match it both ways.
- **A WhatsApp send guards uniformly:** skip (log, don't throw) when phone/country code missing or vendor
  unconfigured; dash for blank body values; record real `SENT`/`FAILED` via `WhatsAppNotificationLogsService.createLog`;
  own try/catch so it never fails other channels or the request.
- A notification announcing a *transition*, or a one-shot lifecycle event, takes no `NotificationDispatchTypeEnum`
  claim; a once-only fact does.

### Enum Structure — always use this pattern

```java
/**
 * Represents the lifecycle status of a candidate profile.
 */
public enum CandidateStatusEnum implements EnumValueHandler {

    ACTIVE("active"),
    INACTIVE("inactive");

    private final String value;

    CandidateStatusEnum(String value) {
        this.value = value;
    }

    @Override
    @JsonValue
    public String getValue() { return value; }

    @JsonCreator
    public static CandidateStatusEnum fromValue(String value) {
        return EnumValueHandler.fromValue(CandidateStatusEnum.class, value);
    }
}
```

**Rules:** always `implements EnumValueHandler`; `private final String value` (lowercase snake_case); `getValue()` has
`@Override` + `@JsonValue`; `@JsonCreator fromValue` delegates to `EnumValueHandler.fromValue` (case-insensitive on
values and names, throws `IllegalArgumentException` on null/blank) — never inline lookup logic.

---

## Notification Templates

- `template_name` is stored uppercase (`.trim().toUpperCase()` on create/update).
- **Every template name referenced from Java is a `NEXTENTI_`-prefixed uppercase constant matching the seeded row.** A
  trailing digit (`…COMPLETED1`) is a re-approved revision, not a typo. Full list: ARCHITECTURE_RULES.
- Recipient display-name placeholder is `recipientName`, not `firstName`.

---

## Lombok

| Annotation | Where |
|---|---|
| `@Data @Builder @NoArgsConstructor @AllArgsConstructor` | Entities and DTOs |
| `@Data @NoArgsConstructor @AllArgsConstructor` | Simple DTOs without builder |
| `@Data @Builder` | Read-only response DTOs assembled in the service |
| `@Builder(toBuilder = true)` on a record | Immutable internal records copied with one field changed |
| `@Builder.Default` | Entity field with an initializer under `@Builder` |
| Do NOT use `@RequiredArgsConstructor` on controllers or services — write explicit constructors |

---

## Code Comments

**MANDATORY — no exceptions.** Every Java file written or modified must have Javadoc on **every class** and **every
method**. Per-layer templates: invoke the `javadoc-conventions` skill.

---

## Code Complexity

**No method may exceed Cognitive Complexity 15** (Java and the Python migration scripts under
`src/main/resources/postgreSQL Script/`). Reduce it by extracting nested closures into top-level methods, splitting
orchestration from work, replacing runs of parallel `if`s with a data table + one loop, and returning early. Never
silence the rule with a suppression comment.

---

## Import Rules

**No wildcard imports anywhere** — every class imported individually, in all packages (`jakarta.*`, `java.*`,
`lombok.*`, `org.springframework.*`, `com.nextenti.*`).

---

## Testing Patterns

### Which test annotation to use

| Annotation | When |
|---|---|
| `@WebMvcTestPublic` | Endpoint is public (no auth required) |
| `@WebMvcTestBase` | Endpoint requires authentication |

Both are defined in `BaseWebMvcTestConfig`; always `@Import({BaseWebMvcTestConfig.class})`.

### Controller Test
```java
@WebMvcTestBase(controllers = ExampleController.class)
@Import({BaseWebMvcTestConfig.class})
class ExampleControllerTest {

    @Autowired private MockMvc mockMvc;
    @MockitoBean private ExampleService exampleService;

    private static final String JWT_TOKEN = "test-jwt-token";

    @Test
    @DisplayName("GET /example/{id} - Should return 200 OK with data")
    void testGetExample_Success() throws Exception {
        ExampleResponseDTO dto = new ExampleResponseDTO();
        dto.setId(ID);
        when(exampleService.getExample(ID)).thenReturn(dto);

        mockMvc.perform(get("/example/{id}", ID)
                .header("Authorization", "Bearer " + JWT_TOKEN))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.id").value(ID.toString()));
    }
}
```

A controller with several constructor dependencies is registered through a nested `@Configuration static class
TestConfig` built from `@MockitoBean` collaborators (see `JobControllerTest`). A contract test pinning a public shape
wires real controller + service + `*MapperImpl` and imports `GetResponseWrapperAdvice` (see
`PincodeControllerContractTest`).

### Service Test
`@ExtendWith(MockitoExtension.class)`, `@Mock` collaborators, `@InjectMocks` service. Rules (detail and examples:
ARCHITECTURE_RULES → Service Test):
- Always both success and failure cases; failure paths assert `NextentiException`. `@DisplayName` format
  `"<METHOD> <path> - <what happens>"`. Test class name = `<Class>Test`. Declare `throws NextentiException`.
- A service with `@Value` constructor params or fields is built manually in `@BeforeEach` / pinned with
  `ReflectionTestUtils.setField` — `@InjectMocks` leaves them at defaults.
- A service gaining an `ApplicationEventPublisher` needs a `@Mock` for it or injection silently breaks.
- Micrometer → real `SimpleMeterRegistry`. Own-`RestTemplate` HTTP clients → `MockRestServiceServer` bound to the
  client's template (never a real vendor call).
- **Proxy-only behaviour (cache, transaction propagation) can't be tested with Mockito** — use a minimal Spring
  context, or reflect on the annotation.
- PostgreSQL-only queries are mocked; interface projections stubbed via a small anonymous-implementation helper.
- Collapse near-identical failure tests into one `@ParameterizedTest`.
- A WhatsApp channel added to an existing flow tests every guard branch (never sends) and every send branch (captured
  `bodyValues`, logged status), each also asserting the other channels still fired.
- `NextentiApplicationTests` supplies dummy values for every injected secret via `@TestPropertySource` — renaming or
  dropping a `@Value` property means updating that list.

---

## Build Rules (from build.gradle)

### Adding dependencies
`implementation` (runtime), `annotationProcessor` (compile-time), `testImplementation` (test). Never duplicate
something a Spring Boot starter provides.

### Never pin a version the Spring Boot BOM already manages
BOM-managed dependencies are declared **without** a version. To move ahead of the BOM for a CVE, override the BOM
property (`ext['netty.version'] = '…'  // GHSA-… ; BOM ships …`) at the top of `build.gradle`, and drop it once the BOM
catches up. A dependency the BOM does not manage is pinned explicitly with a comment saying so.

### Document handling dependencies
PDF generation: `at.datenwort.openhtmltopdf:openhtmltopdf-pdfbox` (the datenwort fork — the original breaks on PDFBox
3). PDF text: `pdfbox`; DOCX: `poi-ooxml`; DOC: `poi-scratchpad`.

### HTTP client for PATCH
A client issuing `PATCH` builds its `RestTemplate` over `HttpComponentsClientHttpRequestFactory`. A client whose
timeouts differ from the shared bean's builds its own `RestTemplate` (see `RerankerClient`,
`PincodeLookupResilience.pooledRestTemplate()`).

### Resilience4j (programmatic only)
Retry/circuit-breaker are used programmatically only — no starter, no annotations, no properties; settings are
compile-time constants (see `PincodeLookupResilience`). Never retry a timeout; a 4xx is never retried or counted.

### Annotation processor order — critical
`lombok-mapstruct-binding` keeps Lombok before MapStruct; add any new processor **after** the existing ones.

### Hibernate bytecode enhancement
The `org.hibernate.orm` plugin (version matched to the BOM's Hibernate) enables enhancement with
`enableAssociationManagement = false`. It is what makes `@Basic(fetch = LAZY)` on the embedding columns work —
removing it silently loads them eagerly again.

### Deprecation warnings are enforced
`-Xlint:deprecation` is on. Never use deprecated APIs.

### CI security gates
`security.yml` (PR) and `deploy_dev.yml` run Semgrep SAST + Grype SCA on the fat jar and block on fixable
High/Critical. Fix a new CVE with a BOM-property override, never by disabling the gate.

### Always use `jakarta.*` — never `javax.*`
Spring Boot 3 / Jakarta EE 10: `jakarta.validation`, `jakarta.persistence`, `jakarta.servlet`, `jakarta.mail`.

### JSONB fields (PostgreSQL)
`@Type(JsonBinaryType.class) @Column(columnDefinition = "jsonb")` (hibernate-types-60); `@JdbcTypeCode(SqlTypes.JSON)`
is also fine for a `Map`; `JsonType` when held as a raw JSON `String`.

### Date handling
Use `java.util.Date` for consistency (notification logs use `OffsetDateTime`, `JobTrackerEntity` uses
`LocalDate`/`LocalDateTime`). IST↔UTC conversion and date/time parsing live in `DateTimeUtil` — reuse it.

### Batch fetch size
`hibernate.default_batch_fetch_size=100` batches lazy-association loads.

### Database topology per environment
prod/uat: RDS writer + 2 read replicas (replicas take no app load — every pool connects to the writer); qa/dev: one
dedicated PostgreSQL box each. **uat and prod pool sizes are held identical — change both together.** Size pools for
connections busy at once (Little's Law), validate with `hikaricp_connections_*` before resizing, and count background
executors (instant embedding, rerank backfill) against the app pool. Table + reasoning: ARCHITECTURE_RULES.

### Two connection pools: application and Quartz
`DataSourceConfiguration` declares `NextentiAppPool` (`spring.datasource.*` — requests **and** Quartz job bodies) and
`NextentiQuartzPool` (`quartz.datasource.*` — JobStore only, with its own `@QuartzTransactionManager`). The `@Primary`
datasource must stay declared there. Connection tuning is compile-time constants; only pool size / min-idle are
per-profile. `idle-timeout` < `max-lifetime` < shortest network idle cutoff.

### Loki stream labels
Every deployed profile sets `app.env` explicitly (default `local`). Never put a high-cardinality value in the label
pattern.

### Scheduler triggers are offset so no two start together
Stagger trigger start times (`@DisallowConcurrentExecution` only stops a job overlapping itself). **Send times are a
business requirement** — offset by seconds within the fixed time, never move the hour. Changing a cron in place is
safe; **renaming a trigger needs a migration deleting the old `nt_qrtz_*` rows**.

### Quartz clustering: the scheduler is off by default, environments opt in
`spring.quartz.auto-startup=false` in `application.properties`, `true` in each `application-{dev,qa,uat,prod}`. Never
flip the base default. A laptop testing a job sets it true **and** a distinct `instanceName`. The matching extensions
(`reranker.*`, `matching.instant.enabled`, `recommendations.score-source`) follow the same off-by-default shape.

### Never edit a migration that has already been applied
Files under `src/main/resources/postgreSQL Script/` are frozen once applied anywhere, header comments included. A
correction goes in a **new** timestamped migration that says what it supersedes. Only an unapplied migration in the
current uncommitted change may be edited.

### Schema is validated, not generated
`ddl-auto=validate` — every new column/table needs a SQL migration first. Entity-less `JdbcTemplate` tables are not
validated; their readers must tolerate the table being absent.

### What belongs in `application.properties` — and what does not
Environment-varying vendor settings, endpoints, per-env tuning and operator-movable crons are properties (credentials
blank, injected as secrets; per-env values in `application-<env>.properties`). A value read in several classes binds
`@Value` separately with the same key and default. **Facts identical in every environment are compile-time
constants** — vendor template names, notification template names, fixed listing caps, fixed vendor URLs, HTTP
timeout/retry tuning.

### Test database
Tests run on **H2**, not PostgreSQL. No PostgreSQL-native SQL in `@Query` (`::` casts, `ILIKE`, `DISTINCT ON`,
`FILTER`, `IS DISTINCT FROM`, `LATERAL`, pgvector, PostGIS, `ON CONFLICT`, window functions) — such queries are mocked
in tests.

---

## Custom Slash Commands Available

| Command | Usage example | Purpose |
|---|---|---|
| `/new-branch` | `/new-branch feature rishikesh CR2524 AddPayment` | Create a branch from latest main |
| `/commit` | `/commit` or `/commit added payment service` | Stage changes and commit with a generated message |
| `/new-feature` | `/new-feature Payment` | Scaffold all layers for a new domain |
| `/add-endpoint` | `/add-endpoint POST /jobs/apply Apply for a job` | Add one endpoint to an existing feature |
| `/add-entity` | `/add-entity Review userprofile Fields: rating (int)` | Create entity + repository + SQL table |
| `/write-tests` | `/write-tests CandidateController` | Write full test coverage for a class |
