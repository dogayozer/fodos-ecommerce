import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHtml } from './productInput.ts';

test('izinli etiketler kalır, öznitelikler atılır', () => {
  assert.equal(
    sanitizeHtml('<p style="color:red" onclick="x()">Merhaba <b class=a>dünya</b></p><br/>'),
    '<p>Merhaba <b>dünya</b></p><br>'
  );
});

test('script ve style içeriğiyle birlikte silinir', () => {
  assert.equal(sanitizeHtml('a<script>alert(1)</script>b<STYLE>p{}</STYLE >c'), 'abc');
});

test('izinsiz etiket silinir, metni kalır', () => {
  assert.equal(sanitizeHtml('<a href="javascript:x">tık</a><img src=x onerror=y><iframe src=z></iframe>'), 'tık');
});

test('yarım veya bozuk etiket çalıştırılabilir kalmaz', () => {
  const out = sanitizeHtml('<img src=x onerror=alert(1)//<p>2 < 3</p><scr<script></script>ipt>');
  assert.ok(!/<(?!\/?(p|br|b|strong|i|em|u|ul|ol|li|h[2-4]|table|thead|tbody|tr|td|th|div|span)>)/.test(out), out);
});

test('düz metin değişmez', () => {
  assert.equal(sanitizeHtml('Satır 1\nSatır 2 & 3 > 1'), 'Satır 1\nSatır 2 & 3 > 1');
});
