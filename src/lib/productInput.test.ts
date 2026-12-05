import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProductInput, parsePriceStockItem } from './productInput.ts';

const bad = (body: unknown, mode: 'create' | 'patch' = 'patch') => {
  const r = parseProductInput(body, mode);
  assert.equal(r.ok, false, JSON.stringify(body));
  return r.ok ? '' : r.error;
};

test('negatif fiyat reddedilir', () => {
  bad({ salePrice: -1 });
  bad({ mpmSalePrice: -0.01 });
});

test('sayı olmayan fiyat ve stok reddedilir', () => {
  bad({ stock: 'abc' });
  bad({ salePrice: 'abc' });
  bad({ salePrice: NaN });
  bad({ stock: -1 });
  bad({ stock: 1.5 });
});

test('geçersiz durum reddedilir', () => {
  bad({ status: 'x' });
});

test('geçersiz resim adresi reddedilir', () => {
  bad({ images: ['ftp://a'] });
  bad({ images: 'http://a' });
});

test('boş patch gövdesi reddedilir', () => {
  bad({});
  bad(null);
  bad('x');
  bad([]);
});

test('create için başlık ve satış fiyatı zorunlu', () => {
  bad({ salePrice: 10 }, 'create');
  bad({ title: 'A' }, 'create');
});

test('geçerli kısmi gövde kabul edilir', () => {
  const r = parseProductInput({ salePrice: '12.5', stock: 3, status: 'active' }, 'patch');
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.data.sale_price, 12.5);
    assert.equal(r.data.stock_qty, 3);
    assert.equal(r.data.status, 'active');
    assert.equal('title' in r.data, false);
  }
});

test('create varsayılanları: durum inactive, stok 0; resimler http(s) ve / kabul', () => {
  const r = parseProductInput({ title: ' A ', salePrice: 5, images: ['https://x/y.jpg', '/a.jpg'] }, 'create');
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.data.title, 'A');
    assert.equal(r.data.status, 'inactive');
    assert.equal(r.data.stock_qty, 0);
    assert.deepEqual(r.images, ['https://x/y.jpg', '/a.jpg']);
  }
});

test('referencePrice null ile temizlenebilir', () => {
  const r = parseProductInput({ referencePrice: null }, 'patch');
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.data.reference_price, null);
});

test('price-stock kalemi: yalnız izinli alanlar, boş kalem reddedilir', () => {
  assert.equal(parsePriceStockItem({ barcode: 'A' }).ok, false);
  assert.equal(parsePriceStockItem({ barcode: '', stock: 1 }).ok, false);
  assert.equal(parsePriceStockItem({ barcode: 'A', title: 'zorla' }).ok, false);
  const r = parsePriceStockItem({ barcode: 'A', salePrice: 9, stock: 2 });
  assert.ok(r.ok);
});
