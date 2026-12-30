const test = require('node:test');
const assert = require('node:assert/strict');
const {
  backendFoundation,
  scoreNgoCandidate,
  planSplitAllocation,
  evaluateListingSafetyGate,
  evaluateNgoEligibility,
  isAllowedRequestedRole,
  isIndianPhone,
  isIndianPincode,
  canApproveProfile,
  normalizeRoleProfile,
} = require('../lib/index.js');

const common = {
  contactName: 'Test Contact',
  phone: '9876543210',
  locality: 'Ghatkesar',
  district: 'Medchal-Malkajgiri',
  state: 'Telangana',
  pincode: '501301',
};

test('backend identifies the profiles and verification module', () => {
  assert.deepEqual(backendFoundation, {
    application: 'ShareBite',
    module: 6,
    status: 'weighted-ngo-ranking-and-dry-run-allocation-planner',
  });
});

test('self-service role requests exclude administrator access', () => {
  assert.equal(isAllowedRequestedRole('donor'), true);
  assert.equal(isAllowedRequestedRole('ngo'), true);
  assert.equal(isAllowedRequestedRole('volunteer'), true);
  assert.equal(isAllowedRequestedRole('admin'), false);
  assert.equal(isAllowedRequestedRole(null), false);
});

test('Indian phone and PIN validation is strict', () => {
  assert.equal(isIndianPhone('9876543210'), true);
  assert.equal(isIndianPhone('+91 9876543210'), true);
  assert.equal(isIndianPhone('1234567890'), false);
  assert.equal(isIndianPincode('501301'), true);
  assert.equal(isIndianPincode('012301'), false);
  assert.equal(isIndianPincode('12345'), false);
});

test('donor profile accepts only bounded, validated fields', () => {
  const profile = normalizeRoleProfile('donor', {
    ...common, donorType: 'individual', publicName: 'Community Donor',
  });
  assert.equal(profile.pincode, '501301');
  assert.equal(profile.donorType, 'individual');
  assert.throws(() => normalizeRoleProfile('donor', {
    ...common, donorType: 'unknown', publicName: 'Community Donor',
  }));
});

test('NGO profile validates registration category and service PINs', () => {
  const profile = normalizeRoleProfile('ngo', {
    ...common,
    organisationName: 'Example Food Trust',
    registrationCategory: 'trust',
    servicePincodes: ['501301', '500001', '501301'],
  });
  assert.deepEqual(profile.servicePincodes, ['501301', '500001']);
  assert.throws(() => normalizeRoleProfile('ngo', {
    ...common,
    organisationName: 'Example Food Trust',
    registrationCategory: 'invalid',
    servicePincodes: ['501301'],
  }));
  assert.throws(() => normalizeRoleProfile('ngo', {
    ...common,
    organisationName: 'Example Food Trust',
    registrationCategory: 'trust',
    servicePincodes: ['bad'],
  }));
});

test('volunteer profile requires a supported transport mode', () => {
  const profile = normalizeRoleProfile('volunteer', {
    ...common, transportMode: 'bicycle',
  });
  assert.equal(profile.transportMode, 'bicycle');
  assert.throws(() => normalizeRoleProfile('volunteer', {
    ...common, transportMode: 'aircraft',
  }));
});

test('unknown roles cannot submit a profile', () => {
  assert.throws(() => normalizeRoleProfile('admin', common));
});

test('profile approval requires a configured policy and evidence attestation', () => {
  assert.equal(canApproveProfile('2026-01', true), true);
  assert.equal(canApproveProfile('', true), false);
  assert.equal(canApproveProfile(undefined, true), false);
  assert.equal(canApproveProfile('2026-01', false), false);
});


const { validateListingInput } = require('../lib/index.js');

function validListing(overrides = {}) {
  return {
    title: 'Sealed dry food packs',
    batchCode: 'LOT-2026-001',
    description: 'Unopened manufacturer-sealed food packs.',
    foodCategory: 'sealedShelfStable',
    packagingType: 'manufacturerSealed',
    dateType: 'useBy',
    manufacturedDate: '2026-12-01',
    expiryDate: '2027-01-30',
    quantity: 12,
    unit: 'pack',
    allergens: ['wheat', 'milk'],
    condition: 'intact',
    storageCondition: 'ambient',
    pickupStart: '2027-01-02T10:00:00+05:30',
    pickupEnd: '2027-01-02T12:00:00+05:30',
    locality: 'Ghatkesar',
    district: 'Medchal-Malkajgiri',
    state: 'Telangana',
    pincode: '501301',
    exactPickupAddress: 'Private donor pickup address, Ghatkesar',
    ...overrides,
  };
}

test('listing intake accepts a valid sealed packaged-food declaration', () => {
  const listing = validateListingInput(validListing(), Date.parse('2026-12-30T00:00:00Z'));
  assert.equal(listing.foodCategory, 'sealedShelfStable');
  assert.equal(listing.quantity, 12);
  assert.deepEqual(listing.allergens, ['wheat', 'milk']);
  assert.equal(listing.approximateLocation.pincode, '501301');
  assert.equal(listing.exactPickupAddress, 'Private donor pickup address, Ghatkesar');
});

test('listing intake rejects cooked food and non-intact packaging', () => {
  assert.throws(() => validateListingInput(validListing({ foodCategory: 'cooked' })));
  assert.throws(() => validateListingInput(validListing({ condition: 'damaged' })));
  assert.throws(() => validateListingInput(validListing({ condition: 'unknown' })));
});

test('listing intake rejects expired or inconsistent dates', () => {
  assert.throws(() => validateListingInput(validListing({ expiryDate: '2026-12-01' }), Date.parse('2026-12-30T00:00:00Z')));
  assert.throws(() => validateListingInput(validListing({ manufacturedDate: '2027-02-01' }), Date.parse('2026-12-30T00:00:00Z')));
  assert.throws(() => validateListingInput(validListing({ expiryDate: '2026-02-30' }), Date.parse('2026-01-01T00:00:00Z')));
});

test('listing intake enforces matching known storage conditions', () => {
  assert.throws(() => validateListingInput(validListing({ storageCondition: 'unknown' })));
  assert.throws(() => validateListingInput(validListing({ foodCategory: 'sealedChilled', storageCondition: 'ambient' })));
  assert.doesNotThrow(() => validateListingInput(validListing({ foodCategory: 'sealedFrozen', storageCondition: 'frozen' })));
});

test('listing intake requires timezone-aware future pickup windows', () => {
  assert.throws(() => validateListingInput(validListing({ pickupStart: '2027-01-02T10:00:00' }), Date.parse('2026-12-30T00:00:00Z')));
  assert.throws(() => validateListingInput(validListing({ pickupEnd: '2027-01-02T09:00:00+05:30' }), Date.parse('2026-12-30T00:00:00Z')));
});

test('listing intake rejects invalid quantities, units, and allergen declarations', () => {
  assert.throws(() => validateListingInput(validListing({ quantity: 0 })));
  assert.throws(() => validateListingInput(validListing({ unit: 'servings' })));
  assert.throws(() => validateListingInput(validListing({ allergens: 'unknown' })));
  assert.throws(() => validateListingInput(validListing({ allergens: [] })));
});

const { validateNgoOperationsInput } = require('../lib/index.js');
function validNgoOperations(overrides = {}) { return {acceptedFoodCategories:['sealedShelfStable','sealedChilled'],weeklyNeedKg:{sealedShelfStable:80,sealedChilled:20},storage:{sealedShelfStable:{capacityKg:150,currentLoadKg:40},sealedChilled:{capacityKg:30,currentLoadKg:10}},servicePincodes:['501301','500001'],operatingNotes:'Receives packaged food during staffed hours.',...overrides}; }
test('NGO operations validates category-specific needs and storage in kg',()=>{const data=validateNgoOperationsInput(validNgoOperations());assert.deepEqual(data.acceptedFoodCategories,['sealedShelfStable','sealedChilled']);assert.equal(data.storage.sealedShelfStable.capacityKg,150);assert.deepEqual(data.servicePincodes,['501301','500001']);});
test('NGO operations rejects unsupported categories and invalid storage loads',()=>{assert.throws(()=>validateNgoOperationsInput(validNgoOperations({acceptedFoodCategories:['cooked']})));assert.throws(()=>validateNgoOperationsInput(validNgoOperations({storage:{sealedShelfStable:{capacityKg:10,currentLoadKg:11},sealedChilled:{capacityKg:30,currentLoadKg:0}}})));assert.throws(()=>validateNgoOperationsInput(validNgoOperations({weeklyNeedKg:{sealedShelfStable:0,sealedChilled:20}})));});
test('NGO operations rejects duplicate categories, non-finite values and oversized PIN lists',()=>{
  assert.throws(()=>validateNgoOperationsInput(validNgoOperations({acceptedFoodCategories:['sealedChilled','sealedChilled']})));
  assert.throws(()=>validateNgoOperationsInput(validNgoOperations({weeklyNeedKg:{sealedShelfStable:Infinity,sealedChilled:20}})));
  assert.throws(()=>validateNgoOperationsInput(validNgoOperations({storage:{sealedShelfStable:{capacityKg:10,currentLoadKg:-1},sealedChilled:{capacityKg:30,currentLoadKg:0}}})));
  assert.throws(()=>validateNgoOperationsInput(validNgoOperations({servicePincodes:Array(21).fill('501301')})));
});


test('safety gate never certifies a listing or allows allocation from donor declarations', () => {
  const now = Date.parse('2026-12-30T00:00:00Z');
  const listing = {
    foodCategory: 'sealedShelfStable', packagingType: 'manufacturerSealed',
    condition: 'intact', storageCondition: 'ambient', dateType: 'useBy',
    expiryDate: '2027-01-30',
  };
  const result = evaluateListingSafetyGate(listing, now);
  assert.equal(result.status, 'review_required');
  assert.equal(result.allocationEligible, false);
  assert.equal(result.certification, false);
  assert.ok(result.reasons.includes('original_package_label_not_independently_verified'));
  assert.equal(evaluateListingSafetyGate({...listing, expiryDate:'2026-12-01'}, now).status, 'blocked');
  assert.ok(evaluateListingSafetyGate({...listing, expiryDate:'2026-12-01'}, now).reasons.includes('use_by_date_elapsed'));
});

test('chilled and frozen listings require temperature evidence review', () => {
  for (const [foodCategory, storageCondition] of [['sealedChilled','chilled'],['sealedFrozen','frozen']]) {
    const result = evaluateListingSafetyGate({
      foodCategory, packagingType:'manufacturerSealed', condition:'intact',
      storageCondition, dateType:'useBy', expiryDate:'2027-01-30',
    }, Date.parse('2026-12-30T00:00:00Z'));
    assert.equal(result.status, 'review_required');
    assert.ok(result.reasons.includes('temperature_measurement_and_excursion_history_not_recorded'));
  }
});

test('NGO eligibility fails closed for unverified, unreviewed or unmatched recipients', () => {
  const listing = {
    foodCategory:'sealedShelfStable', quantity:2, unit:'kg',
    approximateLocation:{pincode:'501301'}, expiryDate:'2027-01-30',
    dateType:'useBy', packagingType:'manufacturerSealed', condition:'intact',
    storageCondition:'ambient',
  };
  const ngo = {
    role:'ngo', verificationStatus:'verified', verified:true,
    operationalReviewStatus:'approved',
    acceptedFoodCategories:['sealedShelfStable'], servicePincodes:['501301'],
    storage:{sealedShelfStable:{capacityKg:10,currentLoadKg:2}},
  };
  const result = evaluateNgoEligibility(listing, ngo, Date.parse('2026-12-30T00:00:00Z'));
  assert.equal(result.eligible, false);
  assert.ok(result.reasons.includes('food_safety_review_not_approved'));
  assert.ok(result.reasons.includes('allocation_policy_not_yet_approved'));
  assert.equal(evaluateNgoEligibility(listing, {...ngo, verified:false}, Date.parse('2026-12-30T00:00:00Z')).eligible, false);
  assert.ok(evaluateNgoEligibility({...listing, unit:'pack'}, ngo).reasons.includes('listing_quantity_not_comparable_to_storage_kg'));
});

test('weighted NGO ranking applies five-factor weights',()=>{const r=scoreNgoCandidate({deadlineSpareTime:100,capacityFit:80,reliability:60,currentNeed:40,fairness:20});assert.equal(r.score,72);assert.equal(r.components.deadlineSpareTime,35);assert.throws(()=>scoreNgoCandidate({deadlineSpareTime:101,capacityFit:80,reliability:60,currentNeed:40,fairness:20}));});
test('split allocation preview respects capacity, minimum portion and deterministic ties',()=>{const r=planSplitAllocation(10,[{ngoId:'ngo-b',score:90,availableCapacityKg:4},{ngoId:'ngo-a',score:90,availableCapacityKg:3},{ngoId:'ngo-c',score:70,availableCapacityKg:10}],2);assert.equal(r.allocationEnabled,false);assert.deepEqual(r.portions.map(p=>[p.ngoId,p.quantityKg]),[['ngo-a',3],['ngo-b',4],['ngo-c',3]]);assert.equal(r.unallocatedQuantityKg,0);});
test('split allocation skips below-minimum fragments and reports remainder',()=>{const r=planSplitAllocation(5,[{ngoId:'ngo-a',score:90,availableCapacityKg:1.5},{ngoId:'ngo-b',score:80,availableCapacityKg:2}],2);assert.deepEqual(r.portions.map(p=>p.ngoId),['ngo-b']);assert.equal(r.unallocatedQuantityKg,3);});
test('split allocation rejects invalid quantity and duplicate NGOs',()=>{assert.throws(()=>planSplitAllocation(0,[],1));assert.throws(()=>planSplitAllocation(5,[{ngoId:'x',score:80,availableCapacityKg:5},{ngoId:'x',score:70,availableCapacityKg:5}],1));});
