# Module 1 — Authentication and account access

## Implemented

- Firebase email/password registration and sign-in.
- Password reset email flow and sign-out.
- Auth-state gate and account status screen.
- Role request callable accepting donor, NGO or volunteer only.
- New profile starts with role `pending` and verification status `unverified`.
- Admin-only callable assigns role and verified custom claims.
- Client can read its own profile; verified administrators can read profiles; profile writes are server-only.
- No administrator bootstrap endpoint is exposed to clients.

## Configure a Firebase project

1. Create/select a Firebase project in Firebase Console.
2. Enable Email/Password in Authentication → Sign-in method.
3. Enable Cloud Firestore.
4. Install Flutter, Node.js 22 and Firebase CLI.
5. From `app/`, generate platform folders if absent:

   ```sh
   flutter create --platforms=android,ios,web .
   ```

6. Provide Firebase app configuration through build-time dart-defines. Required:
   - `FIREBASE_API_KEY`
   - `FIREBASE_APP_ID`
   - `FIREBASE_MESSAGING_SENDER_ID`
   - `FIREBASE_PROJECT_ID`
   - Optional: `FIREBASE_AUTH_DOMAIN`, `FIREBASE_STORAGE_BUCKET`

   Example (replace placeholders locally; do not commit real values):

   ```sh
   flutter run \
     --dart-define=FIREBASE_API_KEY=YOUR_API_KEY \
     --dart-define=FIREBASE_APP_ID=YOUR_APP_ID \
     --dart-define=FIREBASE_MESSAGING_SENDER_ID=YOUR_SENDER_ID \
     --dart-define=FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
   ```

7. Select a non-production Firebase project, then run emulators and tests before deployment:

   ```sh
   firebase use --add
   cd functions && npm install && npm test
   cd .. && firebase emulators:start
   ```

## Administrator bootstrap

The first administrator must be provisioned by a trusted operator using a secure, audited Admin SDK procedure after identity and authorization checks. Set custom claims `{ role: 'admin', verified: true }`. Never add a public bootstrap route or hardcode an administrator email/password.

The `adminSetUserAccess` callable requires both claims and cannot grant admin access to its caller unless the caller is already a verified admin.

## Important behavior

- A requested role is not a granted role.
- NGO and volunteer accounts remain unverified until the admin review workflow is implemented.
- The app currently displays claims and pending status; role-specific product workflows are not implemented yet.
- Firestore client writes to user profiles remain prohibited.
- Configure authorized domains, email templates, abuse protection and App Check before production use.
