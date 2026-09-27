# ADR-003: Security, Authentication and Broker Credential Model

## Status

Accepted

Clarified by [ADR-010](010-ibkr-flex-token-transport.md) for the narrowly
scoped, provider-required IBKR Flex backend-to-backend token transport.

Clarified by [ADR-011](011-ibkr-production-access-model.md) for the required
user-local Client Portal Gateway process in the selected personal-use IBKR topology.

## Context

Portfolio Decision Assistant handles sensitive financial information and integrates with external brokerage accounts.

Although the initial version will not execute trades or move funds, unauthorized access could expose sensitive portfolio information and broker credentials.

Security must therefore be treated as a core architectural concern rather than an implementation detail added later.

At the same time, the project should avoid introducing unnecessary infrastructure or client-side complexity before concrete requirements justify it.

The initial application will follow the web and backend architecture established in ADR-002. Desktop applications or local agents will not be required for the first version.

## Security Principles

The system will follow the following principles:

- Least privilege
- Defense in depth
- Secure defaults
- Explicit trust boundaries
- Minimize storage and exposure of sensitive data
- No secrets in logs
- Ability to revoke compromised access
- Incremental security complexity based on actual risk

Security mechanisms should reduce the impact of a compromised component rather than rely on any single control.

## Decision

The initial version will use a **server-side security model with strongly authenticated users and encrypted, read-only broker credentials**.

The high-level trust model will be:

```text
User
  |
  | Authentication + 2FA
  v
Frontend
  |
  | Authenticated HTTPS
  v
Backend
  |
  | Decrypt credential when required
  v
Broker API
```

The backend will be the trusted boundary responsible for authentication enforcement, authorization, broker credential handling, and access to sensitive financial data.

The browser must never receive raw broker credentials after they have been registered with the backend.

## User Authentication

User authentication must support strong authentication mechanisms.

Two-factor authentication (2FA) will be supported for user accounts.

Authentication and session management must follow secure defaults, including appropriate protections against session theft and unauthorized reuse.

Where cookie-based authentication is used, cookies containing authentication credentials should use appropriate security properties such as:

- `HttpOnly`
- `Secure`
- Appropriate `SameSite` policy

Session lifetime and renewal policies will be selected with security in mind.

Authentication and authorization are separate concerns.

Successful authentication does not automatically grant access to every portfolio, broker account, or sensitive operation.

Authorization must be enforced by the backend.

## Broker Access

The initial version will only request **read-only broker access**.

The system will not initially support:

- Order execution
- Trade placement
- Fund transfers
- Withdrawals
- Changes to broker account settings

This intentionally limits the impact of credential compromise.

If trading or other write operations are introduced in the future, they will require a separate security review and architectural decision.

Write-capable broker access must not be treated as a simple extension of the initial read-only integration.

## Broker Credential Storage

Broker credentials or access tokens may be stored by the backend when required to support features such as automatic portfolio synchronization.

Sensitive broker credentials must be encrypted at rest.

Conceptually:

```text
Broker token
    |
    v
Encryption
    |
    v
Encrypted credential
    |
    v
Persistent storage
```

When broker access is required:

```text
Encrypted credential
    |
    v
Backend trusted boundary
    |
    v
Decrypt only when required
    |
    v
Broker API
```

Encryption keys must not be stored alongside encrypted broker credentials in a way that makes database compromise sufficient to recover the credentials.

Key-management implementation details will be selected separately based on the deployment environment.

## Credential Lifecycle

Where supported by the broker, the system should support appropriate credential lifecycle operations including:

- Token expiration
- Token refresh
- Token rotation
- Credential revocation
- Re-authentication after invalidation

A user must be able to disconnect a broker integration and revoke the application's stored access.

The system should avoid retaining credentials that are no longer required.

## Secret Exposure

Sensitive information must not be written to application logs.

This includes:

- Passwords
- Broker credentials
- Access tokens
- Refresh tokens
- Session secrets
- Encryption keys
- Authentication headers

Logging and error-reporting mechanisms must sanitize sensitive fields before persistence or transmission.

Errors returned to clients must not expose internal secrets or sensitive implementation details.

## Auditability

Security-sensitive actions should produce an audit trail where appropriate.

Examples include:

- User authentication events
- 2FA configuration changes
- Broker connection creation
- Broker disconnection
- Credential replacement or rotation
- Failed broker authentication
- Sensitive account changes

Audit records must describe the action without storing the secret involved in that action.

## External Data

Data received from brokers and other external systems must be treated as untrusted input.

Runtime validation will be applied at external boundaries as established in ADR-002.

Broker responses must not be assumed to conform to the expected structure simply because they originate from a trusted financial institution.

## Transport Security

Sensitive communication must use encrypted transport.

Production communication between clients and the backend will use HTTPS.

Broker communication must use secure transport mechanisms provided by the broker.

Sensitive credentials must not be transmitted through query parameters or other mechanisms likely to expose them through URLs, logs, browser history, or analytics systems.

## Alternatives Considered

### Store Broker Credentials in the Browser

Keeping broker credentials exclusively in the browser would reduce centralized server-side credential storage.

However, browser storage creates its own security risks and makes reliable scheduled server-side portfolio synchronization difficult.

Persistent sensitive credentials should not be stored in mechanisms such as `localStorage`.

This approach was rejected for the initial architecture.

### Desktop Application with Local Credential Storage

A desktop application could store broker credentials locally using operating-system secure storage and communicate directly with broker APIs.

Conceptually:

```text
Desktop Application
       |
       | local secure credential
       v
Broker API
```

This could reduce the impact of a centralized backend credential-store compromise.

However, it would introduce substantial additional complexity, including:

- Desktop packaging
- Secure local storage
- Application updates
- Code signing
- Platform-specific behavior
- Desktop security boundaries
- Additional release pipelines

There is currently no demonstrated requirement that justifies this complexity.

A desktop application or local agent may be reconsidered if the security model or broker integration requirements justify it later.

### No Persistent Broker Credentials

The system could require the user to authenticate with their broker for every synchronization.

This would minimize persistent credential storage but would prevent or significantly limit automatic background synchronization.

The approach may be appropriate for specific broker authentication mechanisms but is not adopted as a universal architecture constraint.

## Trade-offs

Server-side broker credential storage enables automatic synchronization and provides a simpler user experience.

However, centralized credential storage increases the security impact of a backend compromise.

This risk will be reduced through:

- Read-only broker permissions
- Encryption at rest
- Separation of encryption keys from stored ciphertext
- Strong authentication
- 2FA
- Backend authorization
- Credential lifecycle management
- Secret-safe logging
- Auditability

The system deliberately accepts some centralized credential risk in exchange for substantially lower architectural and operational complexity than a desktop or local-agent architecture.

## Consequences

Security requirements will influence implementation decisions throughout the project.

Authentication, persistence, logging, broker integration, deployment, and observability must respect the security boundaries established by this ADR.

The initial broker integration will remain read-only.

2FA will protect user account access but will not be treated as a replacement for secure credential storage, authorization, encryption, or least-privilege broker access.

The initial architecture will not include Electron or another desktop runtime.

If the system later introduces trading, money movement, write-capable broker credentials, or other higher-risk financial operations, the threat model must be revisited and a new ADR created before those capabilities are implemented.
