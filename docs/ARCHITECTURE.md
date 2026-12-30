# ShareBite architecture

## Product boundary

ShareBite coordinates donations of surplus packaged food among donors, verified surplus-food distribution organisations (NGOs) and volunteers. Cooked food is excluded from the initial scope. The app is a coordination and traceability system; it is not a food-safety certification authority.

## Runtime components

- **Flutter:** role-aware mobile client. It presents data and submits commands; it is not authoritative for business rules.
- **Firebase Authentication:** identity only. A successful sign-in does not imply NGO/volunteer verification or authorization for privileged operations.
- **Cloud Firestore:** operational records, per-portion state, immutable event/audit records and server timestamps.
- **Cloud Storage:** private evidence photos with strict content, size, ownership and access controls.
- **Cloud Functions (TypeScript):** trusted validation, authorization, matching, transactional reservations, expiry, reassignment, OTP and audit writes.
- **Firebase Cloud Messaging:** best-effort delivery of notifications. Notification delivery must never be the source of truth for offer state.
- **Google Maps Platform:** route/travel estimates and geocoding. Estimates must include uncertainty and must not bypass deadline feasibility checks.

## Trust boundaries

1. Mobile clients and all client-provided fields are untrusted.
2. Firestore/Storage rules enforce least-privilege access but do not replace server-side authorization.
3. Admin SDK functions bypass Firestore rules; every privileged function must independently authorize and validate.
4. AI/OCR output is an untrusted suggestion. A person confirms extracted facts; deterministic policy decides eligibility.
5. External map/notification services can fail or return stale estimates. Fail closed when a required safety/feasibility input is unavailable.

## Suggested domain boundaries

- Identity and verification
- Donor listings and evidence
- NGO profile, accepted categories, storage, capacity, hours and service area
- Safety policy and deterministic validation
- Matching, ranking and allocation portions
- Offer lifecycle and reassignment
- Volunteer tasks and handover proof
- NGO inspection and distribution
- Administration, disputes and audit
- Reporting and impact metrics

## Core invariants

- A listing's remaining quantity equals its original quantity minus quantities in terminally accepted/distributed/rejected states according to the approved accounting policy; active reservations are tracked separately.
- No unit may be reserved by two active portions.
- Allocation quantity never exceeds remaining unreserved quantity or recipient capacity.
- Every portion has an independent state and append-only transition history.
- An expired/declined offer releases its reservation at most once.
- Exact donor location is withheld until the configured acceptance/authorization event.
- OTPs are generated and verified by trusted server code, expire, are single-use and are never stored in plaintext.
- No automated score can make an otherwise ineligible NGO eligible.
- A delivery or distribution record requires explicit human confirmation.

## Matching pipeline

1. Validate listing completeness and deterministic food/date/packaging/storage constraints.
2. Exclude any NGO failing a hard eligibility condition.
3. Compute an explainable score only for eligible candidates (weights proposed by product brief: deadline margin 35, fit/capacity 25, reliability 15, current need 15, fairness 10).
4. Reserve each portion transactionally and enforce minimum practical portion size.
5. Offer to one eligible NGO at a time using server-side deadlines.
6. On decline/timeout, atomically release then attempt the next eligible candidate only if the pickup/distribution safety window remains feasible.
7. Stop and alert the donor when no safe candidate remains.

The ranking weights, deadline buffer, urgent timeout and minimum portion size are configuration decisions requiring approval; they are not yet production policy.

## Environments

Use separate Firebase projects for development, staging and production. Never commit credentials, service-account keys, API secrets, real donor addresses or real beneficiary data. Select the Firebase project explicitly before deployment.
