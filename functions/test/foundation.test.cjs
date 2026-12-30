const test = require('node:test');
const assert = require('node:assert/strict');
const {
  backendFoundation,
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
    module: 2,
    status: 'profiles-and-verification',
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
