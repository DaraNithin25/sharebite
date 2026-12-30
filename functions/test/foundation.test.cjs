const test = require('node:test');
const assert = require('node:assert/strict');
const {
  backendFoundation,
  isAllowedRequestedRole,
  isAllowedAssignedRole,
} = require('../lib/index.js');

test('backend identifies the authentication and access module', () => {
  assert.deepEqual(backendFoundation, {
    application: 'ShareBite',
    module: 1,
    status: 'authentication-and-access',
  });
});

test('foundation metadata is immutable', () => {
  assert.equal(Object.isFrozen(backendFoundation), true);
});

test('self-service role requests are restricted to donor, NGO and volunteer', () => {
  assert.equal(isAllowedRequestedRole('donor'), true);
  assert.equal(isAllowedRequestedRole('ngo'), true);
  assert.equal(isAllowedRequestedRole('volunteer'), true);
  assert.equal(isAllowedRequestedRole('admin'), false);
  assert.equal(isAllowedRequestedRole('owner'), false);
  assert.equal(isAllowedRequestedRole(null), false);
});

test('only the trusted admin workflow can assign the administrator role', () => {
  assert.equal(isAllowedAssignedRole('admin'), true);
  assert.equal(isAllowedAssignedRole('ngo'), true);
  assert.equal(isAllowedAssignedRole('unknown'), false);
  assert.equal(isAllowedAssignedRole(undefined), false);
});
