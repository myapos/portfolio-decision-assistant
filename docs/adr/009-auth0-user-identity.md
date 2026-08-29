# ADR-009: Auth0 for User Identity

## Status

Accepted

Clarifies [ADR-003](003-security-authentication-broker-credentials.md) for the
initial user-authentication mechanism.

## Context

ADR-003 requires strong user authentication, a 2FA path, secure session
handling, and backend authorization, but deliberately does not select an
identity provider. Step 6 now requires an implementation choice before the API
can be exposed remotely or used with real financial data.

Implementing passwords, recovery, verification, session rotation, and 2FA
inside the application would make this small project responsible for mature
security infrastructure. Self-hosting an identity server would avoid a hosted
provider dependency but add deployment, patching, backup, monitoring, and
availability responsibilities that the project does not otherwise need.

The provider choice must not become the application's ownership or
authorization model. A future provider migration should not require changing
portfolio, broker-account, or broker-credential ownership.

## Decision

The initial application will use **Auth0** as its managed identity provider.
Auth0 will be responsible for authenticating users and supporting the selected
strong-authentication and 2FA policy.

The React SPA will use Auth0's SPA integration to authenticate the user and
obtain an audience-scoped access token. It will send that token to the Fastify
API in the `Authorization: Bearer` header over HTTPS. The API authentication
adapter will validate the token's signature and claims against the configured
Auth0 issuer, audience, and published signing keys before creating an
application-owned authenticated-user context.

```mermaid
sequenceDiagram
  actor User
  participant SPA as React SPA
  participant Auth0
  participant API as Fastify API
  participant App as Application authorization
  participant DB as PostgreSQL

  User->>SPA: Sign in
  SPA->>Auth0: OpenID Connect authorization flow
  Auth0-->>SPA: Authenticated session and access token
  SPA->>API: HTTPS request with bearer token
  API->>API: Validate issuer, audience, signature and claims with cached keys
  API->>App: Authenticated internal user ID
  App->>DB: Check portfolio or broker-account ownership
  DB-->>App: Authorized resource
  App-->>SPA: Protected response
```

Issuer metadata and signing keys will be fetched and cached according to the
verification library and key-rotation behavior. The API must not make an Auth0
network request for every protected request.

### Provider boundary and portability

The application will use its own stable user identifier. External identities
will be mapped separately using at least:

- Identity provider, initially `auth0`
- Provider subject identifier, taken from the validated token `sub` claim
- Application-owned user identifier

Portfolio accounts, broker connections, credentials, and other owned resources
will reference the application user identifier, never the Auth0 subject
directly.

Auth0-specific SDKs, token claims, errors, and configuration will remain in:

- A frontend authentication adapter/provider
- A backend token-verification adapter at the HTTP trust boundary

Domain and application code will receive an application-owned authenticated
principal and will not import Auth0 libraries or types. Core authorization and
ownership rules remain in the backend application, not in Auth0 metadata,
Actions, Organizations, or provider-specific roles.

The backend remains authoritative for authorization. A valid Auth0 token proves
identity but does not by itself grant access to any portfolio or broker account.

### Session and secret handling

Auth0 owns the upstream login session. The SPA and API will follow Auth0's
recommended SPA token lifecycle and avoid persistent token storage in
`localStorage`. Access tokens, refresh tokens, authorization headers, client
secrets, and authentication configuration secrets must not be logged.

The API will reject tokens with an invalid signature, issuer, audience,
expiration, or other required claims. Authentication errors will not expose
token contents or verification internals.

Broker authentication remains a separate concern. Auth0 user credentials and
sessions must never be reused as IBKR credentials, and ADR-003 continues to
govern encrypted broker credential storage.

## Alternatives Considered

### Application-owned authentication

Owning authentication would provide maximum control and no identity-provider
subscription dependency. It was rejected because implementing and operating
password storage, recovery, verification, session security, abuse protection,
and 2FA is unnecessary security risk for the current product.

### Self-hosted identity provider

A provider such as Keycloak would keep identity infrastructure under project
control. It was rejected at the current scale because its hosting, upgrades,
hardening, backups, monitoring, and availability would add substantial
operational responsibility.

### Clerk

Clerk provides strong React integration and hosted authentication. Auth0 was
selected because its standards-oriented identity and API authorization model
fits the separate SPA and Fastify API boundaries well. Clerk remains a credible
future alternative if product experience or pricing becomes a stronger factor.

### Supabase Auth

Supabase Auth is capable and has a generous hosted tier. It was not selected
because the application already owns its PostgreSQL and Prisma persistence
boundary and does not otherwise depend on the Supabase platform.

## Trade-offs

Auth0 reduces the amount of security-sensitive identity infrastructure the
project must implement and operate. It also introduces an external runtime
dependency, provider configuration, pricing exposure, and a user-migration task
if the provider changes.

The application-owned identity mapping and authorization model limit that
coupling. Replacing Auth0 would still require frontend and backend adapter
changes and careful account linking or reauthentication, but it would not
require migrating portfolio ownership or rewriting application authorization.

## Consequences

- Step 6 will integrate Auth0 in the SPA and Fastify HTTP boundary.
- The backend will map validated external identities to application users.
- Protected use cases will receive an application-owned principal and enforce
  resource ownership independently of Auth0.
- Security tests will cover missing, invalid, and valid authentication as well
  as authenticated users attempting to access resources they do not own.
- Auth0 configuration will be environment-specific and validated at startup.
- Before production, the selected Auth0 plan and tenant policy must demonstrably
  support the 2FA requirements in ADR-003; the free tier is not assumed to meet
  every production security requirement.
- Remote deployment and real financial data remain prohibited until Step 6 is
  implemented and its security behavior is verified.
- The decision should be revisited if Auth0 pricing, required security
  capabilities, availability, compliance, or migration constraints no longer
  fit the product.
