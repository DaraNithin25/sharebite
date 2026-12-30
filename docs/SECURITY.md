# Security baseline

## Module 0 controls

- No Firebase project ID, API secret, service-account key or private user data is committed.
- Client is treated as untrusted; trusted backend operations are not implemented yet.

## Module 1 controls

- Firebase Authentication establishes identity; it does not establish a privileged role.
- New accounts start with role `pending` until a trusted administrator assigns access.
- NGO and volunteer privileges require explicit administrator verification.
- Role and verification custom claims are written only by trusted Cloud Functions.
- The first administrator must be provisioned out-of-band by a trusted project operator; no callable can create the first administrator.
- Users can read only their own user profile; verified administrators can read profiles for review.
- Client profile writes are denied. All other Firestore collections remain denied to clients.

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
