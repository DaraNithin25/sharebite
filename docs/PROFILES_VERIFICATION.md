# Module 2 — Profiles and verification

## Scope

This module captures basic donor, NGO and volunteer profile information and provides an administrator review queue. It does not implement identity-document uploads, legal verification evidence, food-safety approval, recipient capacity or service eligibility.

## Profile submission

The signed-in user calls `submitRoleProfile`. The backend reads the requested role from the trusted user record; the client cannot choose a different role in the submission payload.

Common fields:
- Contact name and Indian mobile number (format checked only).
- Locality, district, state and six-digit Indian PIN code.

Role-specific fields:
- Donor: donor type and public display name.
- NGO: organisation name, registration category and service PIN codes.
- Volunteer: transport mode.

Profiles are stored in `roleProfiles/{uid}`, a private collection. The user document records submission and verification status. Client writes to both collections are denied.

## Review lifecycle

`not_started` → `submitted/pending` → `verified` or `rejected`.

- Submission does not grant a role.
- Only an existing verified administrator can call `getVerificationQueue` and `adminReviewProfile`.
- Approval is fail-closed unless the server environment variable `PROFILE_VERIFICATION_POLICY_VERSION` is configured and the reviewer explicitly attests that the required evidence was checked.
- Once that gate is configured, approval assigns the requested role and verified custom claims and records the policy version and reviewer attestation.
- Rejection requires a review note and leaves the account role pending.
- A rejected user may correct and resubmit the profile.
- A verified user cannot overwrite the verified profile through the self-service submission endpoint.
- Each submission and review creates a server-written audit event.

## Important limits

- A phone number and PIN code are format-checked only; neither proves identity, address, legal registration or service capability.
- The registration category is a self-declared field, not proof of registration.
- No identity numbers, bank details, certificates or document uploads are requested or stored by this module.
- Evidence requirements, reviewer checklist, retention period, appeal process and role-specific verification standards need explicit policy approval before the `PROFILE_VERIFICATION_POLICY_VERSION` gate is configured or document collection is enabled.
- Administrator verification is not food-safety certification and does not make an NGO automatically eligible for every listing.

## Local checks

```sh
cd functions
npm install
npm test
```

Flutter checks:

```sh
cd app
flutter pub get
flutter analyze
flutter test
```

Before deployment, use Firebase Emulator Suite tests for callable authorization, Firestore rules, rejected/resubmitted profiles, role-claim changes and audit writes.
