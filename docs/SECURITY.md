# Security baseline

## Module 0 controls

- No Firebase project ID, API secret, service-account key or private user data is committed.
- Client is treated as untrusted; trusted backend operations are not implemented yet.

## Module 1 controls

- Firebase Authentication establishes identity; it does not establish a privileged role.
- New accounts start with role `pending` until a trusted administrator assigns access.
- Role and verification custom claims are written only by trusted Cloud Functions.
- The first administrator must be provisioned out-of-band by a trusted project operator; no callable can create the first administrator.
- Client writes to user profiles are denied.

## Module 2 controls

- Donor, NGO and volunteer profile submissions are validated and stored by trusted Cloud Functions.
- Self-service submission creates a pending verification request; it does not grant a role or set verified claims.
- Only an existing verified administrator can retrieve the bounded verification queue and approve/reject submissions.
- Profile and audit documents are not client-writable. Users can read only their own role profile; verified administrators can read profiles for review.
- Rejection requires a review note in the admin client. Re-submission creates a new pending review state and an audit event.
- Identity documents and registration evidence uploads are not enabled in this module. Do not collect or store them until the evidence requirements, retention, Storage access and reviewer procedures are approved.
- Phone and PIN validation is format validation, not proof of identity, residence, legal registration or service capability.

## Required controls before launch

- Enforce verified identity and role on every privileged server operation.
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
