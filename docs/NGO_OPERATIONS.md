# Module 4 — NGO needs, capacity and storage profiles

## Scope

NGO accounts can declare accepted packaged-food categories, estimated weekly needs, storage capacity and current load, service PIN codes, and operational notes. Quantities use kilograms (kg) consistently in this first release to avoid comparing unlike units.

## Data and controls

- `ngoOperations/{uid}` is keyed by the NGO account UID and written only through callable backend functions.
- `saveNgoOperationsProfile` requires a signed-in account whose requested role is NGO and a previously submitted NGO role profile. It does not require role verification because this is a self-reported draft declaration.
- `getMyNgoOperationsProfile` returns only the caller's own declaration and computes declared free space as capacity minus current load.
- Firestore clients cannot write operational data. A user can read only their own record; verified administrators can review records.
- Every save creates an audit event. Updates retain the original creation timestamp.

## Safety and eligibility boundaries

All values are self-reported, not inspected or independently verified. The system does not establish temperature monitoring, equipment condition, backup power, food-handling training, pest control, hygiene, legal status, actual available space or ability to preserve a product's required conditions. Declared free space is arithmetic only, not an allocation guarantee.

This module does not match NGOs to listings, reserve stock, disclose donor addresses, or grant an NGO role. Operational review status remains `not_reviewed`; allocation eligibility is always false. Allocation must remain disabled until verification evidence standards, operational inspection criteria, policy ownership and human review are approved and implemented.

## Local checks

Run `npm test` in `functions/`, plus Flutter `flutter analyze` and `flutter test` in `app/`.
