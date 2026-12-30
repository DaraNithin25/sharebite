import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();

export const backendFoundation = Object.freeze({
  application: 'ShareBite',
  module: 2,
  status: 'profiles-and-verification',
});

const allowedRequestedRoles = new Set(['donor', 'ngo', 'volunteer']);
const registrationCategories = new Set(['trust', 'society', 'section8', 'other']);
const donorTypes = new Set(['individual', 'business', 'organisation']);
const transportModes = new Set(['walking', 'bicycle', 'twoWheeler', 'car', 'van', 'other']);

type ProfileInput = Record<string, unknown>;

export function isAllowedRequestedRole(value: unknown): value is string {
  return typeof value === 'string' && allowedRequestedRoles.has(value);
}

export function isIndianPhone(value: unknown): value is string {
  return typeof value === 'string' && /^(?:\+91[- ]?)?[6-9]\d{9}$/.test(value.trim());
}

export function isIndianPincode(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{5}$/.test(value.trim());
}

export function isSafeText(value: unknown, min = 2, max = 120): value is string {
  return typeof value === 'string' && value.trim().length >= min &&
    value.trim().length <= max && !/[<>]/.test(value);
}

function requireVerifiedAdmin(token: Record<string, unknown> | undefined): void {
  if (!token || token.role !== 'admin' || token.verified !== true) {
    throw new HttpsError('permission-denied', 'Verified administrator access required.');
  }
}

function requireString(input: ProfileInput, key: string, min = 2, max = 120): string {
  const value = input[key];
  if (!isSafeText(value, min, max)) {
    throw new HttpsError('invalid-argument', `Please provide a valid ${key}.`);
  }
  return value.trim();
}

function requirePhone(input: ProfileInput): string {
  const value = input.phone;
  if (!isIndianPhone(value)) {
    throw new HttpsError('invalid-argument', 'Enter a valid Indian mobile number.');
  }
  return value.trim();
}

function requirePincode(input: ProfileInput): string {
  const value = input.pincode;
  if (!isIndianPincode(value)) {
    throw new HttpsError('invalid-argument', 'Enter a valid six-digit Indian PIN code.');
  }
  return value.trim();
}

function requirePincodeList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20 ||
      !value.every(isIndianPincode)) {
    throw new HttpsError('invalid-argument', 'Provide 1–20 valid service PIN codes.');
  }
  return [...new Set(value.map((item) => item.trim()))];
}

export function canApproveProfile(policyVersion: unknown, evidenceReviewed: unknown): boolean {
  return typeof policyVersion === 'string' &&
    policyVersion.trim().length > 0 && evidenceReviewed === true;
}

export function normalizeRoleProfile(role: string, input: ProfileInput): ProfileInput {
  const common = {
    contactName: requireString(input, 'contactName'),
    phone: requirePhone(input),
    locality: requireString(input, 'locality'),
    district: requireString(input, 'district'),
    state: requireString(input, 'state'),
    pincode: requirePincode(input),
  };

  if (role === 'donor') {
    const donorType = input.donorType;
    if (typeof donorType !== 'string' || !donorTypes.has(donorType)) {
      throw new HttpsError('invalid-argument', 'Choose an available donor type.');
    }
    return {
      ...common,
      donorType,
      publicName: requireString(input, 'publicName'),
    };
  }

  if (role === 'ngo') {
    const registrationCategory = input.registrationCategory;
    if (typeof registrationCategory !== 'string' ||
        !registrationCategories.has(registrationCategory)) {
      throw new HttpsError('invalid-argument', 'Choose an organisation registration category.');
    }
    return {
      ...common,
      organisationName: requireString(input, 'organisationName'),
      registrationCategory,
      servicePincodes: requirePincodeList(input.servicePincodes),
    };
  }

  if (role === 'volunteer') {
    const transportMode = input.transportMode;
    if (typeof transportMode !== 'string' || !transportModes.has(transportMode)) {
      throw new HttpsError('invalid-argument', 'Choose a transport option.');
    }
    return { ...common, transportMode };
  }

  throw new HttpsError('permission-denied', 'This account type cannot submit a profile.');
}

/** Stores a private profile and creates a verification request; never grants a role. */
export const submitRoleProfile = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in before submitting a profile.');
  }

  const uid = request.auth.uid;
  const db = getFirestore();
  const userRef = db.collection('users').doc(uid);
  const userSnapshot = await userRef.get();
  if (!userSnapshot.exists) {
    throw new HttpsError('failed-precondition', 'Request an account role before submitting a profile.');
  }

  const user = userSnapshot.data() ?? {};
  const role = user.requestedRole;
  if (user.verificationStatus === 'verified' && user.role === role) {
    throw new HttpsError('failed-precondition', 'Your profile is verified. Contact support to request a change.');
  }
  if (!isAllowedRequestedRole(role)) {
    throw new HttpsError('failed-precondition', 'No valid requested account role was found.');
  }

  const profile = normalizeRoleProfile(role, request.data?.profile ?? {});
  const profileRef = db.collection('roleProfiles').doc(uid);
  const now = FieldValue.serverTimestamp();

  await db.runTransaction(async (transaction) => {
    const latestUser = await transaction.get(userRef);
    const latestData = latestUser.data() ?? {};
    if (!latestUser.exists || latestData.requestedRole !== role) {
      throw new HttpsError('aborted', 'Account role changed. Refresh and try again.');
    }
    if (latestData.verificationStatus === 'verified' && latestData.role === role) {
      throw new HttpsError('failed-precondition', 'Your profile is verified. Contact support to request a change.');
    }
    transaction.set(profileRef, {
      uid,
      role,
      ...profile,
      profileStatus: 'submitted',
      verificationStatus: 'pending',
      submittedAt: now,
      updatedAt: now,
    }, { merge: true });
    transaction.set(userRef, {
      profileStatus: 'submitted',
      verificationStatus: 'pending',
      updatedAt: now,
    }, { merge: true });
    transaction.create(db.collection('auditEvents').doc(), {
      actorUid: uid,
      action: 'profile.submitted',
      entityType: 'roleProfile',
      entityId: uid,
      role,
      createdAt: now,
    });
  });

  return { submitted: true, role, verificationStatus: 'pending', roleGranted: false };
});


/** Returns only the signed-in user's own profile and review status. */
export const getMyProfileContext = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to view your profile.');
  }
  const db = getFirestore();
  const [userSnapshot, profileSnapshot] = await Promise.all([
    db.collection('users').doc(request.auth.uid).get(),
    db.collection('roleProfiles').doc(request.auth.uid).get(),
  ]);
  if (!userSnapshot.exists) {
    throw new HttpsError('failed-precondition', 'Account role request is not initialized.');
  }
  const user = userSnapshot.data() ?? {};
  return {
    requestedRole: user.requestedRole ?? null,
    role: user.role ?? 'pending',
    profileStatus: user.profileStatus ?? 'not_started',
    verificationStatus: user.verificationStatus ?? 'unverified',
    profile: profileSnapshot.exists ? profileSnapshot.data() : null,
  };
});

/** Returns a bounded queue to verified administrators only. */
export const getVerificationQueue = onCall(async (request) => {
  requireVerifiedAdmin(request.auth?.token as Record<string, unknown> | undefined);
  const db = getFirestore();
  const snapshot = await db.collection('users')
    .where('verificationStatus', '==', 'pending')
    .limit(50)
    .get();

  const entries = await Promise.all(snapshot.docs.map(async (doc) => {
    const profile = await db.collection('roleProfiles').doc(doc.id).get();
    return {
      uid: doc.id,
      email: doc.get('email') ?? null,
      requestedRole: doc.get('requestedRole') ?? null,
      profileStatus: doc.get('profileStatus') ?? 'missing',
      profile: profile.exists ? profile.data() : null,
    };
  }));

  return { entries };
});

/** Approval/rejection is auditable and updates claims only after a profile exists. */
export const adminReviewProfile = onCall(async (request) => {
  requireVerifiedAdmin(request.auth?.token as Record<string, unknown> | undefined);
  const uid = request.data?.uid;
  const decision = request.data?.decision;
  const reason = request.data?.reason;

  if (typeof uid !== 'string' || uid.trim().length === 0 ||
      (decision !== 'approve' && decision !== 'reject') ||
      (reason !== undefined && (typeof reason !== 'string' || reason.length > 500)) ||
      (decision === 'reject' && (typeof reason !== 'string' || reason.trim().length === 0))) {
    throw new HttpsError('invalid-argument', 'Invalid verification review request.');
  }

  const policyVersion = process.env.PROFILE_VERIFICATION_POLICY_VERSION;
  const evidenceReviewed = request.data?.evidenceReviewed === true;
  if (decision === 'approve' && !canApproveProfile(policyVersion, evidenceReviewed)) {
    throw new HttpsError(
      'failed-precondition',
      'Approval is disabled until a verification policy version is configured and the reviewer attests that required evidence was checked.',
    );
  }

  const db = getFirestore();
  const userRef = db.collection('users').doc(uid);
  const profileRef = db.collection('roleProfiles').doc(uid);
  const now = FieldValue.serverTimestamp();
  let assignedRole = 'pending';
  const verified = decision === 'approve';

  await db.runTransaction(async (transaction) => {
    const [userSnapshot, profileSnapshot] = await Promise.all([
      transaction.get(userRef),
      transaction.get(profileRef),
    ]);
    if (!userSnapshot.exists || !profileSnapshot.exists) {
      throw new HttpsError('not-found', 'The submitted profile could not be found.');
    }
    const user = userSnapshot.data() ?? {};
    const profile = profileSnapshot.data() ?? {};
    if (!isAllowedRequestedRole(user.requestedRole) ||
        profile.verificationStatus !== 'pending' ||
        profile.profileStatus !== 'submitted') {
      throw new HttpsError('failed-precondition', 'This profile is not awaiting review.');
    }

    assignedRole = verified ? user.requestedRole : 'pending';
    const status = verified ? 'verified' : 'rejected';
    transaction.set(userRef, {
      role: assignedRole,
      verificationStatus: status,
      profileStatus: status,
      updatedAt: now,
      reviewedAt: now,
      reviewedBy: request.auth!.uid,
    }, { merge: true });
    transaction.set(profileRef, {
      verificationStatus: status,
      profileStatus: status,
      reviewReason: typeof reason === 'string' ? reason.trim() : '',
      verificationPolicyVersion: verified ? policyVersion : null,
      evidenceReviewed: verified && evidenceReviewed,
      reviewedAt: now,
      reviewedBy: request.auth!.uid,
      updatedAt: now,
    }, { merge: true });
    transaction.create(db.collection('auditEvents').doc(), {
      actorUid: request.auth!.uid,
      action: verified ? 'profile.approved' : 'profile.rejected',
      entityType: 'roleProfile',
      entityId: uid,
      role: user.requestedRole,
      reason: typeof reason === 'string' ? reason.trim() : '',
      verificationPolicyVersion: verified ? policyVersion : null,
      evidenceReviewed: verified && evidenceReviewed,
      createdAt: now,
    });
  });

  const auth = getAuth();
  const target = await auth.getUser(uid);
  await auth.setCustomUserClaims(uid, {
    ...(target.customClaims ?? {}),
    role: assignedRole,
    verified,
  });

  return { reviewed: true, uid, decision, role: assignedRole, verified };
});
