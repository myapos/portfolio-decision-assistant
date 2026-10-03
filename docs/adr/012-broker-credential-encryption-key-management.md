# ADR-012: Broker Credential Encryption and Key Management

## Status

Accepted

## Context

ADR-003 requires broker credentials to be encrypted at rest with encryption
keys separated from the credential store, but deliberately deferred the
key-management mechanism until a deployment environment was known. ADR-010
applies that requirement to the IBKR Flex token and additionally requires
replacement, disconnection, secret-safe diagnostics, and decryption confined
to the broker integration boundary.

Step 9 needs persistent credentials for unattended Flex synchronization. The
current deployment target is a single Node.js modular monolith backed by
PostgreSQL, operated by one developer. There is no managed cloud KMS, Vault,
multi-region deployment, or demonstrated multi-tenant key-management need.

Storing the Flex token in PostgreSQL as plaintext would make database access
sufficient to recover it. Keeping only the ignored local file cannot support a
normal scheduled backend process or an ownership-scoped credential lifecycle.
Introducing a network key-management service now would add operational
infrastructure without a current deployment requirement.

## Decision

Broker secrets persisted by the application will use application-layer
authenticated encryption with AES-256-GCM.

- A 256-bit master key is supplied to the backend as base64 configuration. It
  is never stored in PostgreSQL, committed files, logs, API responses, or audit
  records.
- Every encrypted record uses a fresh 96-bit nonce and authenticates stable,
  non-secret ownership/provider context as additional authenticated data.
- PostgreSQL stores only ciphertext, nonce, authentication tag, and a
  non-secret key version.
- Encryption and decryption remain inside provider-specific broker
  infrastructure. Application and persistence consumers do not receive the
  master key.
- Credential registration replaces the current credential for the owning user
  atomically. Secret values never appear in command arguments or success/error
  output.
- Key configuration supports an explicit version so records can later be
  re-encrypted during controlled rotation. This slice does not claim automatic
  rotation.

The initial configuration variables are:

```text
BROKER_CREDENTIAL_KEY_VERSION
BROKER_CREDENTIAL_KEY_BASE64
```

The key must decode to exactly 32 bytes. Production deployment must inject it
through a secret-management facility appropriate to that environment. A local
ignored `.env` is acceptable only for development and paper-account data.

This decision does not create a provider-neutral credential schema or expose a
generic credential API. The first implementation is owned by the IBKR Flex
integration because its token transport and lifecycle are provider-specific.

## Alternatives considered

### Managed KMS or Vault now

This provides stronger centralized policy, audit, and key rotation, but no
current deployment platform has been selected. Adopting one now would couple
the application to speculative infrastructure. Revisit when selecting a hosted
production environment or when multiple operators/users require centralized
key controls.

### Database-native encryption

Keeping encryption and its key in the database environment risks making a
database compromise sufficient to recover credentials and weakens separation
from the credential store. Rejected for broker secrets.

### OS keyring or local credential file only

This can suit a single interactive workstation but does not provide the
backend-owned, ownership-scoped persistence needed for scheduled Flex
synchronization. It remains useful only as a one-time secret input during local
registration.

### Store a one-way hash

Flex synchronization must recover the original token for the provider request,
so irreversible hashing cannot satisfy the use case.

## Consequences

Database disclosure alone does not reveal the Flex token, and ciphertext
tampering or ownership-context substitution fails authentication. Loss of the
master key makes stored credentials unrecoverable; key backup and deployment
secret handling are therefore operational requirements.

An application-process compromise can still access decrypted credentials while
performing broker work. Encryption at rest narrows database risk but is not a
substitute for process isolation, least privilege, secret-safe logging, or
credential revocation.

Changing the deployment model, introducing multiple active keys, requiring
automated rotation, or selecting a managed KMS warrants revisiting this ADR.
