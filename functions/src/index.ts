import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();

export const backendFoundation = Object.freeze({
  application: 'ShareBite',
  module: 6,
  status: 'weighted-ngo-ranking-and-dry-run-allocation-planner',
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
  if (typeof value !== 'string' || !isIndianPincode(value)) {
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


const allowedFoodCategories = new Set(['sealedShelfStable', 'sealedChilled', 'sealedFrozen']);
const allowedPackaging = new Set(['manufacturerSealed', 'tamperEvident']);
const allowedDateTypes = new Set(['useBy', 'bestBefore']);
const allowedUnits = new Set(['kg', 'g', 'litre', 'ml', 'pack', 'box']);

export function validateListingInput(input: Record<string, unknown>, nowMs = Date.now()) {
  const textField = (key: string, min = 2, max = 120) => {
    const value = input[key];
    if (!isSafeText(value, min, max)) {
      throw new HttpsError('invalid-argument', `Please provide a valid ${key}.`);
    }
    return value.trim();
  };
  const enumField = (key: string, allowed: Set<string>) => {
    const value = input[key];
    if (typeof value !== 'string' || !allowed.has(value)) {
      throw new HttpsError('invalid-argument', `Invalid ${key}.`);
    }
    return value;
  };
  const dateField = (key: string) => {
    const value = input[key];
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new HttpsError('invalid-argument', `Enter ${key} as YYYY-MM-DD.`);
    }
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
      throw new HttpsError('invalid-argument', `Enter a real calendar date for ${key}.`);
    }
    return value;
  };
  const foodCategory = enumField('foodCategory', allowedFoodCategories);
  const packagingType = enumField('packagingType', allowedPackaging);
  const dateType = enumField('dateType', allowedDateTypes);
  const quantity = input.quantity;
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100000) {
    throw new HttpsError('invalid-argument', 'Quantity must be a positive number within the supported limit.');
  }
  const unit = enumField('unit', allowedUnits);
  const manufacturedDate = dateField('manufacturedDate');
  const expiryDate = dateField('expiryDate');
  const pickupStart = input.pickupStart;
  const pickupEnd = input.pickupEnd;
  if (typeof pickupStart !== 'string' || typeof pickupEnd !== 'string' ||
      !/(?:Z|[+-]\d{2}:\d{2})$/.test(pickupStart) || !/(?:Z|[+-]\d{2}:\d{2})$/.test(pickupEnd) ||
      !Number.isFinite(Date.parse(pickupStart)) || !Number.isFinite(Date.parse(pickupEnd)) ||
      Date.parse(pickupStart) <= nowMs || Date.parse(pickupEnd) <= Date.parse(pickupStart)) {
    throw new HttpsError('invalid-argument', 'Pickup window must be a future, valid start and end time.');
  }
  if (Date.parse(`${manufacturedDate}T00:00:00.000Z`) > nowMs ||
      Date.parse(`${expiryDate}T23:59:59.999Z`) <= nowMs ||
      expiryDate < manufacturedDate) {
    throw new HttpsError('failed-precondition', 'Food dates are invalid or the declared expiry has passed.');
  }
  const allergens = input.allergens;
  if (!Array.isArray(allergens) || allergens.length < 1 || allergens.length > 30 ||
      !allergens.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= 60)) {
    throw new HttpsError('invalid-argument', 'Provide a valid allergen declaration (use “none declared” only when appropriate).');
  }
  const condition = enumField('condition', new Set(['intact', 'damaged', 'unknown']));
  if (condition !== 'intact') {
    throw new HttpsError('failed-precondition', 'Only intact packaged food can be listed in this release.');
  }
  const storageCondition = enumField('storageCondition', new Set(['ambient', 'chilled', 'frozen', 'unknown']));
  if (storageCondition === 'unknown' ||
      (foodCategory === 'sealedChilled' && storageCondition !== 'chilled') ||
      (foodCategory === 'sealedFrozen' && storageCondition !== 'frozen') ||
      (foodCategory === 'sealedShelfStable' && storageCondition !== 'ambient')) {
    throw new HttpsError('failed-precondition', 'Declared storage condition must be known and match the food category.');
  }
  const approximateLocation = {
    locality: textField('locality'),
    district: textField('district'),
    state: textField('state'),
    pincode: requirePincode({ pincode: input.pincode } as ProfileInput),
  };
  const exactPickupAddress = textField('exactPickupAddress', 5, 300);
  const allergenList = [...new Set(allergens.map((item) => item.trim()))];
  return {
    title: textField('title'),
    batchCode: textField('batchCode', 1, 80),
    description: textField('description', 5, 500),
    foodCategory,
    packagingType,
    dateType,
    manufacturedDate,
    expiryDate,
    quantity,
    unit,
    allergens: allergenList,
    condition,
    storageCondition,
    pickupStart: new Date(pickupStart).toISOString(),
    pickupEnd: new Date(pickupEnd).toISOString(),
    approximateLocation,
    exactPickupAddress,
  };
}

/** Creates a donor-owned packaged-food listing; no matching or recipient assignment occurs here. */
export const publishFoodListing = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in before publishing a food listing.');
  }
  if (request.auth.token.role !== 'donor' || request.auth.token.verified !== true) {
    throw new HttpsError('permission-denied', 'Only verified donors can publish food listings.');
  }
  const input = validateListingInput((request.data?.listing ?? {}) as ProfileInput);
  const db = getFirestore();
  const uid = request.auth.uid;
  const userSnapshot = await db.collection('users').doc(uid).get();
  if (!userSnapshot.exists || userSnapshot.get('role') !== 'donor' ||
      userSnapshot.get('verificationStatus') !== 'verified') {
    throw new HttpsError('permission-denied', 'Donor verification is not current.');
  }
  const listingRef = db.collection('listings').doc();
  const privateRef = db.collection('listingPrivate').doc(listingRef.id);
  const now = FieldValue.serverTimestamp();
  await db.runTransaction(async (transaction) => {
    transaction.create(listingRef, {
      donorUid: uid,
      title: input.title,
      batchCode: input.batchCode,
      description: input.description,
      foodCategory: input.foodCategory,
      packagingType: input.packagingType,
      dateType: input.dateType,
      manufacturedDate: input.manufacturedDate,
      expiryDate: input.expiryDate,
      quantity: input.quantity,
      unit: input.unit,
      allergens: input.allergens,
      condition: input.condition,
      storageCondition: input.storageCondition,
      pickupStart: input.pickupStart,
      pickupEnd: input.pickupEnd,
      approximateLocation: input.approximateLocation,
      status: 'published',
      photoStatus: 'not_provided',
      createdAt: now,
      updatedAt: now,
    });
    transaction.create(privateRef, {
      donorUid: uid,
      exactPickupAddress: input.exactPickupAddress,
      createdAt: now,
    });
    transaction.create(db.collection('auditEvents').doc(), {
      actorUid: uid,
      action: 'listing.published',
      entityType: 'listing',
      entityId: listingRef.id,
      createdAt: now,
    });
  });
  return { listingId: listingRef.id, status: 'published' };
});

/** Lists only the caller's own donor listings. */
export const getMyFoodListings = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to view listings.');
  }
  if (request.auth.token.role !== 'donor' || request.auth.token.verified !== true) {
    throw new HttpsError('permission-denied', 'Only verified donors can view donor listings.');
  }
  const snapshot = await getFirestore().collection('listings')
    .where('donorUid', '==', request.auth.uid)
    .orderBy('createdAt', 'desc')
    .limit(50)
    .get();
  return { listings: snapshot.docs.map((doc) => { const data = doc.data(); return { id: doc.id, ...data, safetyAssessment: evaluateListingSafetyGate(data) }; }) };
});


/**
 * A valid donor declaration is not a safety approval. Until original-label,
 * storage-history and human inspection evidence are reviewed, every listing
 * remains blocked from recipient allocation.
 */
export function evaluateListingSafetyGate(listing: Record<string, unknown>, nowMs = Date.now()) {
  const reasons: string[] = [];
  const expiryDate = listing.expiryDate;
  const dateType = listing.dateType;
  const category = listing.foodCategory;
  if (typeof expiryDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) ||
      Number.isNaN(Date.parse(`${expiryDate}T23:59:59.999Z`))) {
    reasons.push('invalid_or_missing_date');
  } else if (Date.parse(`${expiryDate}T23:59:59.999Z`) <= nowMs) {
    reasons.push(dateType === 'useBy' ? 'use_by_date_elapsed' : 'declared_best_before_date_elapsed');
  }
  if (listing.condition !== 'intact') reasons.push('packaging_condition_not_confirmed_intact');
  if (!['manufacturerSealed', 'tamperEvident'].includes(String(listing.packagingType))) {
    reasons.push('packaging_type_not_supported');
  }
  if (!['sealedShelfStable', 'sealedChilled', 'sealedFrozen'].includes(String(category))) {
    reasons.push('food_category_not_supported');
  }
  if (listing.storageCondition === 'unknown' || !['ambient', 'chilled', 'frozen'].includes(String(listing.storageCondition))) {
    reasons.push('storage_condition_unknown');
  }
  if ((category === 'sealedChilled' && listing.storageCondition !== 'chilled') ||
      (category === 'sealedFrozen' && listing.storageCondition !== 'frozen') ||
      (category === 'sealedShelfStable' && listing.storageCondition !== 'ambient')) {
    reasons.push('storage_condition_category_mismatch');
  }
  const blocked = reasons.length > 0;
  const reviewReasons = [
    'original_package_label_not_independently_verified',
    'storage_and_handling_history_not_independently_verified',
    'human_food_condition_inspection_not_recorded',
  ];
  if (category === 'sealedChilled' || category === 'sealedFrozen') {
    reviewReasons.push('temperature_measurement_and_excursion_history_not_recorded');
  }
  return {
    status: blocked ? 'blocked' : 'review_required',
    allocationEligible: false,
    reasons: blocked ? [...new Set(reasons)] : reviewReasons,
    policyVersion: 'module5-review-gate-v1',
    assessedAt: new Date(nowMs).toISOString(),
    certification: false,
  };
}

/** Eligibility is fail-closed: declarations alone never make a recipient eligible. */
export function evaluateNgoEligibility(
  listing: Record<string, unknown>,
  ngo: Record<string, unknown>,
  nowMs = Date.now(),
) {
  const reasons: string[] = [];
  if (ngo.role !== 'ngo' || ngo.verificationStatus !== 'verified' || ngo.verified !== true) {
    reasons.push('ngo_identity_not_verified');
  }
  if (ngo.operationalReviewStatus !== 'approved') reasons.push('ngo_operations_not_reviewed');
  const operations = (ngo.operations && typeof ngo.operations === 'object' ?
    ngo.operations : ngo) as Record<string, unknown>;
  const categories = operations.acceptedFoodCategories;
  if (!Array.isArray(categories) || !categories.includes(listing.foodCategory)) {
    reasons.push('food_category_not_accepted');
  }
  const location = listing.approximateLocation as Record<string, unknown> | undefined;
  const pincodes = operations.servicePincodes;
  if (!location || typeof location.pincode !== 'string' ||
      !Array.isArray(pincodes) || !pincodes.includes(location.pincode)) {
    reasons.push('outside_declared_service_area');
  }
  const storage = operations.storage as Record<string, {capacityKg?: number; currentLoadKg?: number}> | undefined;
  const category = String(listing.foodCategory);
  const capacity = storage?.[category];
  if (!capacity || typeof capacity.capacityKg !== 'number' ||
      typeof capacity.currentLoadKg !== 'number' ||
      !Number.isFinite(capacity.capacityKg) || !Number.isFinite(capacity.currentLoadKg) ||
      capacity.capacityKg <= capacity.currentLoadKg) {
    reasons.push('no_verified_available_storage');
  }
  let quantityKg: number | null = null;
  if (listing.unit === 'kg' && typeof listing.quantity === 'number') quantityKg = listing.quantity;
  if (listing.unit === 'g' && typeof listing.quantity === 'number') quantityKg = listing.quantity / 1000;
  if (quantityKg === null || !Number.isFinite(quantityKg) || quantityKg <= 0) {
    reasons.push('listing_quantity_not_comparable_to_storage_kg');
  } else if (capacity && typeof capacity.capacityKg === 'number' &&
      typeof capacity.currentLoadKg === 'number' &&
      capacity.capacityKg - capacity.currentLoadKg < quantityKg) {
    reasons.push('insufficient_declared_storage');
  }
  const foodGate = evaluateListingSafetyGate(listing, nowMs);
  if (foodGate.status !== 'approved') reasons.push('food_safety_review_not_approved');
  return {
    eligible: false,
    reasons: [...new Set([...reasons, 'allocation_policy_not_yet_approved'])],
    foodSafetyGate: foodGate,
    evaluatedAt: new Date(nowMs).toISOString(),
  };
}

const ngoFoodCategories = new Set(['sealedShelfStable', 'sealedChilled', 'sealedFrozen']);
const ngoCapacityFields = ['sealedShelfStable', 'sealedChilled', 'sealedFrozen'] as const;
export function validateNgoOperationsInput(input: Record<string, unknown>) {
  const categories = input.acceptedFoodCategories;
  if (!Array.isArray(categories) || categories.length < 1 || categories.length > 3 ||
      !categories.every((item) => typeof item === 'string' && ngoFoodCategories.has(item)) ||
      new Set(categories).size !== categories.length) {
    throw new HttpsError('invalid-argument', 'Select each supported packaged-food category at most once.');
  }
  const servicePincodes = requirePincodeList(input.servicePincodes);
  const needsInput = input.weeklyNeedKg, storageInput = input.storage;
  if (!needsInput || typeof needsInput !== 'object' || Array.isArray(needsInput) ||
      !storageInput || typeof storageInput !== 'object' || Array.isArray(storageInput)) {
    throw new HttpsError('invalid-argument', 'Provide weekly needs and storage details.');
  }
  const weeklyNeedKg: Record<string, number> = {};
  const storage: Record<string, {capacityKg: number; currentLoadKg: number}> = {};
  for (const category of ngoCapacityFields) {
    const need = (needsInput as Record<string, unknown>)[category];
    const item = (storageInput as Record<string, unknown>)[category];
    if (categories.includes(category)) {
      if (typeof need !== 'number' || !Number.isFinite(need) || need <= 0 ||
          need > 100000 || !item || typeof item !== 'object' || Array.isArray(item)) {
        throw new HttpsError('invalid-argument', 'Each accepted category needs a positive weekly need and storage capacity.');
      }
      const capacityKg = (item as Record<string, unknown>).capacityKg;
      const currentLoadKg = (item as Record<string, unknown>).currentLoadKg;
      if (typeof capacityKg !== 'number' || !Number.isFinite(capacityKg) ||
          capacityKg <= 0 || capacityKg > 100000 ||
          typeof currentLoadKg !== 'number' || !Number.isFinite(currentLoadKg) ||
          currentLoadKg < 0 || currentLoadKg > capacityKg) {
        throw new HttpsError('invalid-argument', 'Storage load must be between zero and the declared capacity.');
      }
      weeklyNeedKg[category] = need;
      storage[category] = {capacityKg, currentLoadKg};
    }
  }
  const operatingNotes = input.operatingNotes === undefined ? '' : input.operatingNotes;
  if (typeof operatingNotes !== 'string' || operatingNotes.trim().length > 500 ||
      /[<>]/.test(operatingNotes)) {
    throw new HttpsError('invalid-argument', 'Operating notes must be plain text under 500 characters.');
  }
  return {
    acceptedFoodCategories: [...categories] as string[],
    weeklyNeedKg,
    storage,
    servicePincodes,
    operatingNotes: operatingNotes.trim(),
  };
}
export const saveNgoOperationsProfile = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in before saving NGO operations.');
  const uid=request.auth.uid, db=getFirestore(), user=await db.collection('users').doc(uid).get();
  if (!user.exists || user.get('requestedRole')!=='ngo') throw new HttpsError('permission-denied','Only accounts requesting the NGO role can submit these details.');
  const roleProfile=await db.collection('roleProfiles').doc(uid).get();
  if (!roleProfile.exists || roleProfile.get('role')!=='ngo') throw new HttpsError('failed-precondition','Submit your NGO profile before operational details.');
  const data=validateNgoOperationsInput((request.data?.operations ?? {}) as ProfileInput), ref=db.collection('ngoOperations').doc(uid), now=FieldValue.serverTimestamp(), existing=await ref.get();
  await db.runTransaction(async transaction => {
    transaction.set(ref,{uid,...data,selfReported:true,operationalReviewStatus:'not_reviewed',updatedAt:now,createdAt:existing.exists?existing.get('createdAt')??now:now},{merge:true});
    transaction.create(db.collection('auditEvents').doc(),{actorUid:uid,action:'ngo.operations_profile_saved',entityType:'ngoOperations',entityId:uid,createdAt:now});
  });
  return {saved:true,selfReported:true,operationalReviewStatus:'not_reviewed',allocationEligible:false};
});
export const getMyNgoOperationsProfile = onCall(async request => {
  if (!request.auth) throw new HttpsError('unauthenticated','Sign in to view NGO operations.');
  const db=getFirestore(),uid=request.auth.uid,user=await db.collection('users').doc(uid).get();
  if (!user.exists || user.get('requestedRole')!=='ngo') throw new HttpsError('permission-denied','NGO account required.');
  const snapshot=await db.collection('ngoOperations').doc(uid).get();
  if (!snapshot.exists) return {operations:null};
  const data=snapshot.data()??{},storage=(data.storage??{}) as Record<string,{capacityKg:number;currentLoadKg:number}>,declaredAvailableKg:Record<string,number>={};
  for(const category of Object.keys(storage)) declaredAvailableKg[category]=Math.max(0,storage[category].capacityKg-storage[category].currentLoadKg);
  return {operations:{...data,declaredAvailableKg}};
});

export type NgoRankingMetrics = { deadlineSpareTime:number; capacityFit:number; reliability:number; currentNeed:number; fairness:number };
export function scoreNgoCandidate(metrics:NgoRankingMetrics) {
  const weights={deadlineSpareTime:0.35,capacityFit:0.25,reliability:0.15,currentNeed:0.15,fairness:0.10} as const;
  for (const key of Object.keys(weights) as (keyof NgoRankingMetrics)[]) {
    const value=metrics[key];
    if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>100) throw new HttpsError('invalid-argument',key+' score must be between 0 and 100.');
  }
  const components={deadlineSpareTime:metrics.deadlineSpareTime*weights.deadlineSpareTime,capacityFit:metrics.capacityFit*weights.capacityFit,reliability:metrics.reliability*weights.reliability,currentNeed:metrics.currentNeed*weights.currentNeed,fairness:metrics.fairness*weights.fairness};
  return {score:Math.round(Object.values(components).reduce((a,b)=>a+b,0)*100)/100,components,weights};
}
/** Dry-run only: never reserves stock, creates offers, or overrides Module 5. */
export function planSplitAllocation(requestedQuantityKg:number, rankedCandidates:Array<{ngoId:string;score:number;availableCapacityKg:number}>, minimumPortionKg:number) {
  if(!Number.isFinite(requestedQuantityKg)||requestedQuantityKg<=0||!Number.isFinite(minimumPortionKg)||minimumPortionKg<=0||minimumPortionKg>requestedQuantityKg) throw new HttpsError('invalid-argument','A valid requested quantity and explicit minimum portion are required.');
  const seen=new Set<string>();
  for(const c of rankedCandidates) {
    if(typeof c.ngoId!=='string'||!c.ngoId.trim()||seen.has(c.ngoId)||!Number.isFinite(c.score)||c.score<0||c.score>100||!Number.isFinite(c.availableCapacityKg)||c.availableCapacityKg<0) throw new HttpsError('invalid-argument','Invalid or duplicate NGO allocation candidate.');
    seen.add(c.ngoId);
  }
  const candidates=[...rankedCandidates].sort((a,b)=>b.score-a.score||a.ngoId.localeCompare(b.ngoId));
  const portions:Array<{ngoId:string;quantityKg:number;score:number}>=[]; let remaining=requestedQuantityKg;
  for(const c of candidates) {
    const quantityKg=Math.min(remaining,c.availableCapacityKg);
    if(quantityKg<minimumPortionKg) continue;
    portions.push({ngoId:c.ngoId,quantityKg,score:c.score}); remaining=Math.round((remaining-quantityKg)*1e6)/1e6;
    if(remaining<=0) break;
  }
  return {status:'preview_only',allocationEnabled:false,requestedQuantityKg,plannedQuantityKg:requestedQuantityKg-remaining,unallocatedQuantityKg:remaining,portions,reason:'safety_and_allocation_policy_approval_required'};
}
