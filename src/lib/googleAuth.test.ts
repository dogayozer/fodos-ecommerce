import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT } from 'jose';
import { buildGoogleAuthUrl, pickCustomer, verifyGoogleIdToken } from './googleAuth.ts';

const { publicKey, privateKey } = await generateKeyPair('RS256');
const sign = (claims: Record<string, unknown>, { iss = 'https://accounts.google.com', aud = 'cid', exp = '5m' } = {}) =>
  new SignJWT(claims).setProtectedHeader({ alg: 'RS256' }).setIssuer(iss).setAudience(aud).setIssuedAt().setExpirationTime(exp).sign(privateKey);
const ok = { email: 'Ali.Veli@Gmail.com', email_verified: true, name: 'Ali Veli' };

test('geçerli kimlik: e-posta küçük harfe çevrilir', async () => {
  assert.deepEqual(await verifyGoogleIdToken(await sign(ok), 'cid', publicKey), { email: 'ali.veli@gmail.com', name: 'Ali Veli' });
});

test('doğrulanmamış e-posta, yanlış hedef, yanlış veren ve süresi dolmuş kimlik reddedilir', async () => {
  for (const t of [
    await sign({ ...ok, email_verified: false }),
    await sign(ok, { aud: 'baska' }),
    await sign(ok, { iss: 'https://evil.example' }),
    await sign(ok, { exp: '-1m' }),
    'bozuk',
  ]) {
    assert.equal(await verifyGoogleIdToken(t, 'cid', publicKey), null);
  }
});

test('yönlendirme adresi gerekli parametreleri taşır', () => {
  const u = new URL(buildGoogleAuthUrl('cid', 'https://x.com/cb', 'st'));
  assert.equal(u.origin, 'https://accounts.google.com');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://x.com/cb');
  assert.equal(u.searchParams.get('state'), 'st');
  assert.equal(u.searchParams.get('scope'), 'openid email profile');
  assert.equal(u.searchParams.get('response_type'), 'code');
});

test('hesap seçimi: yalnız e-postası birebir aynı olan, üye olan önce', () => {
  const rows = [
    { id: '1', email: 'aXb@x.com', isGuest: false },
    { id: '2', email: 'A_B@x.com', isGuest: true },
    { id: '3', email: 'a_B@x.com', isGuest: false },
  ];
  assert.equal(pickCustomer(rows, 'a_b@x.com')?.id, '3');
  assert.equal(pickCustomer([rows[0]], 'a_b@x.com'), null);
});
