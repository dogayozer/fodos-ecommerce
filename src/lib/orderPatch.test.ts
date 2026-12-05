import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOrderPatch } from './orderPatch.ts';

const bad = (body: unknown) => {
  const r = parseOrderPatch(body);
  assert.equal(r.ok, false, JSON.stringify(body));
};

test('iptal, ödeme bekliyor ve bilinmeyen durum reddedilir', () => {
  bad({ status: 'cancelled' });
  bad({ status: 'pending' });
  bad({ status: 'zzz' });
  bad({ status: 5 });
});

test('boş gövde ve geçersiz gövde reddedilir', () => {
  bad({});
  bad(null);
  bad([]);
  bad('x');
  bad(undefined);
});

test('sendMail tek başına güncellenecek alan sayılmaz', () => {
  bad({ sendMail: false });
});

test('sendMail boolean olmalı', () => {
  bad({ status: 'shipped', sendMail: 'no' });
});

test('shipped + takip no kabul edilir, sendMail varsayılan true', () => {
  const r = parseOrderPatch({ status: 'shipped', trackingNumber: ' 123 ' });
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.data, { status: 'shipped', trackingNumber: '123' });
    assert.equal(r.sendMail, true);
  }
});

test('sendMail:false korunur', () => {
  const r = parseOrderPatch({ status: 'delivered', sendMail: false });
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.sendMail, false);
});

test('kargo firması ve not metin olmalı; null/boş temizler', () => {
  bad({ shippingCompany: 5 });
  bad({ adminNote: {} });
  const r = parseOrderPatch({ shippingCompany: 'HepsiJET', adminNote: '', trackingNumber: null });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.data, { shippingCompany: 'HepsiJET', adminNote: null, trackingNumber: null });
});

test('bilinmeyen alan (fatura vb.) reddedilir', () => {
  bad({ status: 'shipped', invoiceNumber: 'X' });
});
