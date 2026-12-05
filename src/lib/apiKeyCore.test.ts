import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateApiKey, hashApiKey, extractKey, parseScopes, hasScope } from './apiKeyCore.ts';

test('generateApiKey iki çağrıda farklı anahtar verir ve özet eşleşir', () => {
  const a = generateApiKey();
  const b = generateApiKey();
  assert.notEqual(a.key, b.key);
  assert.ok(a.key.startsWith('fdk_'));
  assert.equal(a.prefix, a.key.slice(0, 8));
  assert.equal(hashApiKey(a.key), a.hash);
  assert.equal(a.hash.length, 64);
});

test('extractKey Bearer ve X-Api-Key okur, yoksa null', () => {
  assert.equal(extractKey(new Headers({ authorization: 'Bearer abc' })), 'abc');
  assert.equal(extractKey(new Headers({ 'x-api-key': 'abc' })), 'abc');
  assert.equal(extractKey(new Headers()), null);
  assert.equal(extractKey(new Headers({ authorization: 'Basic abc' })), null);
});

test('parseScopes bilinmeyenleri atar', () => {
  assert.deepEqual(parseScopes('products:read,bad'), ['products:read']);
  assert.deepEqual(parseScopes(''), []);
});

test('hasScope eksik yetkiyi reddeder', () => {
  assert.equal(hasScope(['products:read'], 'products:write'), false);
  assert.equal(hasScope(['products:read'], 'products:read'), true);
});
