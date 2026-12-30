import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();

export const backendFoundation = Object.freeze({
  application: 'ShareBite',
  module: 1,
  status: 'authentication-and-access',
});

const allowedRequestedRoles = new Set(['donor', 'ngo', 'volunteer']);
const allowedAssignedRoles = new Set(['donor', 'ngo', 'volunteer', 'admin']);

export function isAllowedRequestedRole(value: unknown): value is string {
  return typeof value === 'string' && allowedRequestedRoles.has(value);
}

export function isAllowedAssignedRole(value: unknown): value is string {
  return typeof value === 'string' && allowedAssignedRoles.has(value);
}

function requireAdmin(token: Record<string, unknown> | undefined): void {
  if (!token || token.role !== 'admin' || token.verified !== true) {
    throw new HttpsError('permission-denied', 'Administrator access required.');
  }
}

/** A role request is recorded, never granted by this endpoint. */
export const requestAccountRole = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in before requesting a role.');
  }

  const requestedRole = request.data?.requestedRole;
  if (!isAllowedRequestedRole(requestedRole)) {
    throw new HttpsError('invalid-argument', 'Choose a valid account role.');
  }

  const uid = request.auth.uid;
  const authUser = await getAuth().getUser(uid);
  const db = getFirestore();
  const userRef = db.collection('users').doc(uid);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(userRef);
    if (snapshot.exists) {
      const existing = snapshot.data() ?? {};
      if (existing.role && existing.role !== 'pending') {
        throw new HttpsError(
          'failed-precondition',
          'An assigned account role cannot be changed by the account holder.',
        );
      }
      transaction.set(userRef, {
        requestedRole,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    } else {
      transaction.create(userRef, {
        uid,
        email: authUser.email ?? null,
        displayName: authUser.displayName ?? null,
        requestedRole,
        role: 'pending',
        verificationStatus: 'unverified',
        accountStatus: 'active',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  });

  return { accepted: true, roleGranted: false, requestedRole };
});

/**
 * Admin claims must be provisioned out-of-band by a trusted project operator.
 * This callable cannot bootstrap its own administrator.
 */
export const adminSetUserAccess = onCall(async (request) => {
  requireAdmin(request.auth?.token as Record<string, unknown> | undefined);

  const uid = request.data?.uid;
  const role = request.data?.role;
  const verified = request.data?.verified;
  if (typeof uid !== 'string' || uid.trim().length === 0 ||
      !isAllowedAssignedRole(role) || typeof verified !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Invalid access assignment.');
  }
  if (role === 'admin' && verified !== true) {
    throw new HttpsError('invalid-argument', 'Administrator role must be verified.');
  }

  const auth = getAuth();
  const target = await auth.getUser(uid);
  const db = getFirestore();
  const userRef = db.collection('users').doc(uid);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(userRef);
    if (!snapshot.exists) {
      throw new HttpsError('not-found', 'User profile does not exist.');
    }
    transaction.set(userRef, {
      role,
      verificationStatus: verified ? 'verified' : 'unverified',
      updatedAt: FieldValue.serverTimestamp(),
      accessUpdatedBy: request.auth!.uid,
    }, { merge: true });
  });

  await auth.setCustomUserClaims(uid, {
    ...(target.customClaims ?? {}),
    role,
    verified,
  });

  return { updated: true, uid, role, verified };
});
