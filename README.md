# ShareBite

Safety-first, location-aware coordination for rescuing surplus **packaged food** through verified donors, NGOs and volunteers.

> **Safety invariant:** software and AI may assist with data entry and recommendations, but neither certifies food as safe nor overrides a legal requirement, date, capacity limit, safety rule or human inspection.

## Project status

This repository is the approved Module 0 foundation. It contains the architecture and safety boundaries, a minimal Flutter shell, a TypeScript Cloud Functions scaffold, deny-by-default Firebase rules, and CI checks. It is **not yet a production food-rescue system**.

## Repository layout

- `app/` — Flutter client.
- `functions/` — TypeScript Cloud Functions codebase.
- `firestore/` — Firestore security rules and indexes.
- `storage/` — Cloud Storage security rules.
- `docs/` — architecture, data model, safety, security, compliance and test strategy.
- `.github/workflows/` — automated static analysis and tests.

## Local development

### Flutter

Install the Flutter stable SDK, then:

```sh
cd app
flutter pub get
flutter analyze
flutter test
```

### Cloud Functions

Install Node.js 22 and npm, then:

```sh
cd functions
npm install
npm test
```

### Firebase

Install the Firebase CLI and authenticate. Configure a Firebase project only after creating/choosing the intended project:

```sh
firebase use --add
firebase emulators:start
```

The checked-in Firestore and Storage rules deny client access by default. Do not loosen them to make a screen work; implement and test least-privilege rules in the module that introduces each data flow.

## Safety and release gates

- No cooked food is in scope for the initial release.
- Do not infer food safety from OCR, images, AI output or a successful match.
- All matching, reservation, state-transition and OTP authority belongs on trusted server code.
- Exact donor location is not disclosed before the relevant acceptance event.
- Never deploy against a real Firebase project without reviewed rules, configured secrets, emulator tests and explicit environment selection.
- Legal interpretation and operational procedures require qualified India/FSSAI review before launch.

See [Architecture](docs/ARCHITECTURE.md), [Food safety boundaries](docs/FOOD_SAFETY.md), [Security](docs/SECURITY.md), [Compliance review](docs/COMPLIANCE.md) and [Test strategy](docs/TEST_STRATEGY.md).


## Continuous integration

GitHub Actions checks Flutter analysis/widget tests and the TypeScript Functions build/unit tests. Check the repository Actions tab for the latest run; a workflow definition being committed does not itself prove the checks have passed.
