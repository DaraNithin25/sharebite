# ShareBite

Safety-first, location-aware coordination for rescuing surplus **packaged food** through verified donors, NGOs and volunteers.

> **Safety invariant:** software and AI may assist with data entry and recommendations, but neither certifies food as safe nor overrides a legal requirement, date, capacity limit, safety rule or human inspection.

## Project status

Module 0 repository foundation is complete. Module 1 adds Firebase email/password authentication and server-controlled roles. Module 2 adds donor/NGO/volunteer profile submission and administrator verification review. Module 3 adds verified-donor packaged-food listing intake; Module 4 adds self-reported NGO needs and storage declarations. Module 5 adds fail-closed safety review and NGO eligibility gates. Module 6 adds weighted NGO ranking and split-allocation previews only; all previews remain disabled for reservation/offer creation until safety and allocation policies are approved. Photos remain deferred. This remains an early development scaffold, not a production food-rescue system.

## Repository layout

- `app/` — Flutter client.
- `functions/` — TypeScript Cloud Functions codebase.
- `firestore/` — Firestore security rules and indexes.
- `storage/` — Cloud Storage security rules.
- `docs/` — architecture, data model, safety, security, compliance and module guides.
- `.github/workflows/` — automated static analysis and tests.

## Local development

### Flutter

Install Flutter stable, then:

```sh
cd app
flutter pub get
flutter analyze
flutter test
```

Firebase setup and required build-time configuration are documented in [Module 1 authentication](docs/AUTHENTICATION.md).

### Cloud Functions

Install Node.js 22 and npm, then:

```sh
cd functions
npm install
npm test
```

### Firebase

Install Firebase CLI and authenticate. Configure a Firebase project only after creating/choosing the intended project:

```sh
firebase use --add
firebase emulators:start
```

Never deploy to production without reviewed security rules, configured secrets, emulator tests and explicit environment selection.

## Safety and release gates

- No cooked food is in scope for the initial release.
- Do not infer food safety from OCR, images, AI output or a successful match.
- All matching, reservation, state-transition and OTP authority belongs on trusted server code.
- Exact donor location is not disclosed before the relevant acceptance event.
- Legal interpretation and operational procedures require qualified India/FSSAI review before launch.

See [Architecture](docs/ARCHITECTURE.md), [Food safety boundaries](docs/FOOD_SAFETY.md), [Security](docs/SECURITY.md), [Compliance review](docs/COMPLIANCE.md), [Test strategy](docs/TEST_STRATEGY.md) [Authentication](docs/AUTHENTICATION.md) and [Profiles & verification](docs/PROFILES_VERIFICATION.md).

## Continuous integration

GitHub Actions checks Flutter analysis/widget tests and the TypeScript Functions build/unit tests. Check the repository Actions tab for the latest run; a workflow definition being committed does not itself prove the checks have passed.


## Module 6 — NGO ranking and split-allocation preview

The backend exposes a deterministic weighted score using the approved factor weights: deadline spare time 35%, capacity fit 25%, reliability 15%, current need 15%, and fairness 10%. Each dimension is supplied as a normalized 0–100 input; this module does not invent normalization formulas or infer reliability/need data. The split planner requires an explicit minimum portion, respects each candidate's declared available capacity, sorts ties by stable NGO ID, and reports any unallocated remainder. It is a dry-run utility only: it does not query or authorize recipients, reserve inventory, create offers, or bypass Module 5. The existing safety and eligibility gates continue to prevent all allocations.
