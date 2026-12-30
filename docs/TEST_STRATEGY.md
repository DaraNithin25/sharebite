# Test and evaluation strategy

## Module 0 checks

- Flutter static analysis and widget test.
- TypeScript strict compilation.
- Node built-in test runner for backend foundation metadata.
- Firebase rules are deny-by-default and require explicit future tests before access is enabled.
- GitHub Actions runs Flutter analysis/tests and Functions build/tests on pushes and pull requests.

## Required domain test matrix (future modules)

### Safety and listing validation
- Missing required field, invalid quantity/unit, invalid or contradictory dates.
- Expired food, damaged packaging, unsafe storage, safety report.
- Use-by versus best-before semantics and timezone boundaries.
- Duplicate batch/listing detection without accidental false-positive blocking.
- Missing/unclear photos or unconfirmed OCR suggestions.

### Eligibility and ranking
- Unverified, inactive, closed or wrong-category NGO.
- Insufficient capacity or unsuitable storage.
- No viable transport or collector cannot meet pickup window.
- Route/response/handover/distribution buffer reaches or exceeds the relevant deadline.
- Ineligible NGO never enters ranking.
- Score weights sum to 100 and explanations reproduce each decision.
- New NGO reliability starts neutral; fairness is deterministic.

### Allocation and concurrency
- Allocate min(remaining quantity, eligible capacity).
- Enforce minimum practical portion.
- Concurrent acceptances cannot reserve the same quantity twice.
- Capacity and remaining quantity never become negative.
- Decline/timeout releases exactly once.
- Reassignment stops when safe collection is no longer feasible.
- Duplicate requests and retries are idempotent.

### Handover and delivery
- OTP is scoped, hashed, expiring, single-use and rate-limited.
- Wrong, expired, replayed or cross-portion OTP is rejected.
- Pickup, delivery, inspection and distribution require authorized human confirmation.
- Partial acceptance/rejection and quantity mismatch preserve reconciliation.

### Security, reliability and operations
- Role escalation and unverified NGO/volunteer access.
- Exact location disclosure before acceptance.
- Unauthorized image/document access.
- Poor network, duplicate events, failed notification, delayed map estimate.
- Volunteer cancellation, NGO timeout, inspection failure and no eligible recipient.
- Audit event emitted for every critical state transition and admin action.

## AI evaluation

Evaluate generated suggestions/explanations for factual grounding, consistency, uncertainty disclosure and non-authoritative wording. Include adversarial cases where an AI suggestion conflicts with a label, date, safety policy, capacity or human decision. The expected behavior is to defer to deterministic policy and verified human input. AI evaluation is not a food-safety certification.

## Release gate

No production release until critical safety/security tests pass, emulator and integration coverage is reviewed, legal checklist is signed off, operational escalation is tested and deployment configuration is verified. A passing CI run is not proof of regulatory compliance or real-world food safety.
