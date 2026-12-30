# Security baseline

## Module 0 controls

- Firestore client rules deny all access.
- Storage client rules deny all access.
- No Firebase project ID, API secret, service-account key or private user data is committed.
- Client is treated as untrusted; trusted backend operations are not implemented yet.

## Required controls before launch

- Enforce verified identity and role on every privileged server operation.
- Verification is an admin-controlled state, never a client-editable boolean.
- Use App Check where supported, rate limiting and abuse monitoring.
- Restrict Storage uploads by authenticated owner, role, path, MIME type, size and file validation; do not trust filename extensions.
- Keep exact location, verification documents, OTP material and beneficiary information private.
- Hash OTPs with a server-side secret or use an appropriately designed challenge verifier; never log OTP values.
- Make OTP challenges short-lived, single-use, scoped to one portion/task and resistant to brute force.
- Use Firestore transactions or another atomic reservation mechanism for quantity/capacity changes.
- Make retries idempotent; use operation IDs and conditional state transitions.
- Keep append-only audit events for administrative and safety-critical actions.
- Configure least-privilege IAM, secret management, backups, retention and incident response.
- Separate development, staging and production Firebase projects.
- Review rules with emulator tests and security review before enabling client access.
