# Data model proposal (not yet deployed)

This is a conceptual model for review in later modules. Exact field schemas, retention periods and indexes must be finalized before implementation.

## Collections

- `users/{uid}`: identity profile, requested/assigned role, account state, profile/verification state and timestamps.
- `roleProfiles/{uid}`: private donor, NGO or volunteer profile fields, submission/review state, reviewer attestation and policy version. Client writes are prohibited. Client cannot self-assign privileged roles or verification.
- `organisations/{orgId}`: legal identity, registration evidence/reference, accepted food categories, capacity by unit/category, storage capability, opening hours, service area, active/verified status.
- `volunteers/{uid}`: verification state, availability, vehicle/transport capability and service area.
- `ngoOperations/{uid}`: self-reported accepted packaged-food categories, weekly need (kg), storage capacity/current load (kg), service PIN codes, operating notes and review state; server-written only.
- `listings/{listingId}`: donor reference, food identity/category, quantity/unit, required batch/lot code, manufacture/date fields, packaging/storage observations, allergen declaration, pickup window, approximate location, private exact-location reference, evidence object paths and lifecycle status.
- `portions/{portionId}`: listing reference, NGO reference, allocated quantity/unit, reservation state, offer deadline, acceptance and handover/delivery/distribution references.
- `offers/{offerId}`: portion reference, recipient, status, server-created expiry and response metadata.
- `pickupTasks/{taskId}`: portion reference, assigned collector, pickup window, one-time handover challenge metadata and task state.
- `inspections/{inspectionId}`: inspected quantity, rejected quantity, reason codes, human inspector, time and relevant temperature observation.
- `distributions/{distributionId}`: portion reference, quantity, distribution area, date/time and responsible organisation/person.
- `safetyPolicies/{version}`: approved deterministic constraints, effective dates, author and approval evidence.
- `auditEvents/{eventId}`: append-only actor, action, entity, reason, server timestamp and correlation identifier.

## Data rules

- Use server timestamps for authoritative events.
- Store quantities with explicit units; never compare incompatible units.
- Store dates as typed timestamps/date-only values with a documented timezone policy.
- Distinguish use-by and best-before semantics; never silently convert one into the other.
- Keep exact location and sensitive identity evidence in restricted documents/paths.
- Store image object paths and metadata, not public download URLs as authorization.
- Prefer immutable events for state history; corrections should append compensating events rather than erase history.
- Do not put beneficiary personal data into public listings or analytics.


## Module 3 — donor food listings

The initial donor listing workflow requires a batch/lot identifier and a non-empty allergen declaration. It is restricted to verified donors and packaged food only. Cooked food, damaged/unknown packaging condition, unknown storage condition, and expired declared dates are rejected. Listings capture food category, packaging type, date semantics, manufacture/expiry dates, quantity/unit, allergens, storage condition, pickup window and approximate locality. Exact pickup address is stored separately in `listingPrivate/{listingId}` and is not returned by donor listing queries. Photos are deferred until a separate Storage policy and retention review is completed.

The listing validator is a deterministic intake gate, not a food-safety certification. A successful listing means only that submitted fields passed basic application validation; it does not prove authenticity, temperature history, legal eligibility or fitness for consumption. Recipient matching, reservation and handover are not part of this module.


## Module 5 — deterministic safety and NGO eligibility gates

Listing safety assessments are derived server-side and returned to the donor; they are not safety certificates. A passing data check remains `review_required` until the original label, handling/storage history and human inspection are evidenced and approved under a versioned policy. NGO eligibility is fail-closed and checks verified role, operational review, food category, service PIN and comparable kg/g capacity. It currently always denies allocation until food-safety and allocation policies are explicitly approved.


## Module 6 — ranking and split preview

NGO ranking uses five normalized 0–100 dimensions with fixed weights: deadline spare time (35%), capacity fit (25%), reliability (15%), current need (15%) and fairness (10%). The module accepts these dimensions as inputs; their derivation and data provenance require explicit definitions before operational use. A deterministic split planner accepts an explicit minimum portion and kg capacities, respects capacity, avoids below-minimum fragments, and reports unallocated remainder. Its output is `preview_only`; it does not create reservations, offers, or Firestore writes. Module 5 remains the authoritative fail-closed safety/eligibility gate, so no candidate becomes allocation-eligible in this module.
