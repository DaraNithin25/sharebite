const test = require('node:test');
const assert = require('node:assert/strict');
const { backendFoundation } = require('../lib/index.js');

test('backend identifies the approved application foundation', () => {
  assert.deepEqual(backendFoundation, {
    application: 'ShareBite',
    module: 0,
    status: 'foundation',
  });
});

test('foundation metadata is immutable', () => {
  assert.equal(Object.isFrozen(backendFoundation), true);
});
