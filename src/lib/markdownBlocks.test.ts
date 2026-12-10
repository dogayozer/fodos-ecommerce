import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBlocks, parseInline, extractFaq, plainText } from './markdownBlocks.ts'

const md = `Kısa yanıt: **OLED** daha iyi, bkz. [ekranlar](/kategori/ekran).

## Karşılaştırma

| Tip | Fiyat |
|---|---|
| OLED | Yüksek |

- birinci
- ikinci

## Sıkça Sorulan Sorular

### Soru bir?
Yanıt **bir**.

### Soru iki?
Yanıt iki.`

test('başlık, tablo, liste ve paragraf bloklarını ayırır', () => {
  const b = parseBlocks(md.replace(/\n/g, '\r\n'))
  assert.deepEqual(b.map(x => x.type), ['p', 'h2', 'table', 'ul', 'h2', 'h3', 'p', 'h3', 'p'])
  assert.deepEqual(b[2], { type: 'table', head: ['Tip', 'Fiyat'], rows: [['OLED', 'Yüksek']] })
  assert.deepEqual(b[3], { type: 'ul', items: ['birinci', 'ikinci'] })
})

test('satır içi link ve kalın yazıyı ayırır', () => {
  assert.deepEqual(parseInline('a **b** [c](/d)'), [
    { text: 'a ' }, { text: 'b', bold: true }, { text: ' ' }, { text: 'c', href: '/d' },
  ])
})

test('yalnız site içi ve https linklerini link yapar', () => {
  assert.deepEqual(parseInline('[x](javascript:alert)'), [{ text: '[x](javascript:alert)' }])
})

test('SSS bölümünden soru-yanıt çıkarır, işaretleri temizler', () => {
  assert.deepEqual(extractFaq(parseBlocks(md)), [
    { q: 'Soru bir?', a: 'Yanıt bir.' },
    { q: 'Soru iki?', a: 'Yanıt iki.' },
  ])
  assert.deepEqual(extractFaq(parseBlocks('düz yazı')), [])
})

test('özet için ilk paragrafı düz metin verir', () => {
  assert.equal(plainText(md), 'Kısa yanıt: OLED daha iyi, bkz. ekranlar.')
})
