# Genel API v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin panelden oluşturulan, scope'lu Bearer anahtarlarla ürün/kategori/sipariş/kargo/resim yönetimi yapan `/api/v1` API'si.

**Architecture:** Yeni `ApiKey` tablosu (SHA-256 özeti). Saf yardımcılar `lib/apiKeyCore.ts`, DB doğrulaması `lib/apiKey.ts`; her v1 route önce `requireScope(req, scope)` çağırır. Yazma mantığı `lib/productWrite.ts`'te, mevcut admin PATCH ile aynı kurallar.

**Tech Stack:** Next.js 16 App Router (route handler `params` bir Promise: yazmadan önce `node_modules/next/dist/docs/` içinden route handler sayfasını oku), Prisma 6, Neon, Node 24 (`node --test`, tür soyma dahili).

**Spec:** `docs/superpowers/specs/2026-12-05-public-api-v1-design.md`

## Global Constraints
- Şema değişikliği yalnız ekleyici; migration Fodos şemasından; MPM `schema.prisma`'ya model elle eklenir; DROP/RENAME çıkarsa dur.
- Veritabanına `ApiKey` tablosu eklemeden ve commit/push'tan önce Doğa'dan açık onay al.
- Yerel ortam CANLI veritabanına bağlı: test verisi `ZZ-API-TEST-` barkodlu ürün ve `createdAt: 2020-01-01` siparişle, iş bitince silinir. Gerçek siparişte durum/kargo değiştirme, gerçek müşteriye mail gönderme.
- Anahtar yalnız `Authorization: Bearer` veya `X-Api-Key` ile; URL'de kabul edilmez. Veritabanında düz anahtar tutulmaz, loglanmaz.
- Hata biçimi `{ error: string }`; durum kodları 401 (anahtar yok/geçersiz/iptal/süresi dolmuş), 403 (scope yok), 400, 404.
- `pageSize` en çok 100; toplu istek en çok 100 kalem.
- Sipariş durumu API'den yalnız `processing|in_progress|shipped|delivered`; iptal edilmiş sipariş değişmez.
- Mevcut uçlar ve `lib/birfatura.ts` değişmez. Her görev sonunda `npx tsc --noEmit -p .`.

## Review Focus
- Süresi dolmuş / iptal edilmiş / bozuk biçimli anahtar → 401, scope eksik → 403 (T2, T4, T7).
- Anahtar `?token=` ile gelirse reddedilir (T2).
- Barkodda Türkçe harf, boşluk ve `/` (URL-encode) doğru eşleşir (T5).
- Fiyat/stok negatif, NaN, metin → 400; boş gövde → 400 (T5, T7).
- Toplu istekte 101 kalem, tekrarlı barkod, bilinmeyen barkod: kalem bazında sonuç, hiçbiri yarım yazılmaz (T5).
- Resim adresi `http(s)://` veya `/` dışı → 400 (T5).
- `updatedSince` geçersiz tarih → 400; `pageSize=1000` → 100'e kısılır (T4, T6).
- `status: cancelled/pending` → 400; iptal edilmiş siparişe yazma → 409; `sendMail:false` mail göndermez (T7).
- MPM siparişi (`MPM...`) ve Fodos siparişi (`ORD...`) aynı uçtan bulunur (T6).

---

### Task 1: ApiKey modeli ve migration
**Files:** Modify `prisma/schema.prisma`; Modify `C:\mobilparcamerkezi\prisma\schema.prisma` (elle).
**Interfaces:** Produces `prisma.apiKey` (model `ApiKey`: `id String @id @default(cuid())`, `name String`, `prefix String`, `keyHash String @unique`, `scopes String` (virgüllü), `expiresAt DateTime?`, `lastUsedAt DateTime?`, `revokedAt DateTime?`, `createdAt DateTime @default(now())`).
- [ ] **Step 1:** Modeli Fodos şemasına ekle.
- [ ] **Step 2:** `prisma migrate diff --from-schema-datasource … --to-schema-datamodel … --script` çıktısını al; yalnız `CREATE TABLE "ApiKey"` + unique index olmalı (DROP/RENAME varsa dur).
- [ ] **Step 3: DUR, Doğa'ya SQL'i göster ve onay iste.**
- [ ] **Step 4:** Onaydan sonra `prisma db execute --file …`; diff'i tekrar çalıştır: boş olmalı.
- [ ] **Step 5:** Modeli MPM şemasına elle ekle; iki repoda `prisma generate`.

### Task 2: Anahtar yardımcıları ve doğrulama
**Files:** Create `src/lib/apiKeyCore.ts`, `src/lib/apiKeyCore.test.ts`, `src/lib/apiKey.ts`.
**Interfaces:** Produces (core, DB'siz, `@/` alias'sız):
`SCOPES = ['products:read','products:write','orders:read','orders:write'] as const`; `type Scope`;
`generateApiKey(): { key: string; prefix: string; hash: string }` (anahtar `fdk_` + 32 bayt base64url; prefix ilk 8 karakter);
`hashApiKey(key: string): string` (SHA-256 hex);
`extractKey(headers: Headers): string | null` (Bearer veya X-Api-Key; URL'ye bakmaz);
`parseScopes(csv: string): Scope[]`; `hasScope(scopes: Scope[], need: Scope): boolean`.
(`apiKey.ts`): `requireScope(req: Request, need: Scope): Promise<{ ok: true; keyId: string } | { ok: false; res: Response }>`: özetle satırı bul; yoksa/iptal/süresi dolmuşsa 401, scope yoksa 403; başarıda `lastUsedAt` güncelle (hata yutulur, istek başarısız olmaz).
- [ ] **Step 1:** `node:test` ile test yaz: `generateApiKey` iki çağrıda farklı anahtar verir ve `hashApiKey(key) === hash`; `extractKey` `Authorization: Bearer abc` ve `X-Api-Key: abc` için `'abc'`, hiçbiri yoksa `null`; `parseScopes('products:read,bad')` yalnız `['products:read']`; `hasScope(['products:read'],'products:write') === false`.
- [ ] **Step 2:** `node --test src/lib/apiKeyCore.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `apiKeyCore.ts`'i yaz (Node `crypto`).
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** `apiKey.ts`'i yaz (`@/lib/prisma`).
- [ ] **Step 6:** `tsc` temiz.

### Task 3: Admin anahtar yönetimi (uç + sayfa + dokümantasyon)
**Files:** Create `src/app/api/admin/api-keys/route.ts`, `src/app/admin/api-anahtarlari/page.tsx`, `src/app/admin/api-anahtarlari/ApiKeyManager.tsx`; Modify `src/app/admin/Dashboard.tsx` (mevcut düğmelerin yanına "API Anahtarları" linki).
**Interfaces:** Consumes `generateApiKey`, `SCOPES`. Produces (çerez korumalı, middleware zaten kapsar): `GET /api/admin/api-keys` → `{ keys: { id, name, prefix, scopes: Scope[], expiresAt, lastUsedAt, revokedAt, createdAt }[] }`; `POST` gövde `{ name: string, scopes: Scope[], expiresAt?: string }` → `{ key: string, id }` (düz anahtar yalnız burada döner); `DELETE ?id=` → iptal (`revokedAt = now`).
- [ ] **Step 1:** Route: boş ad veya geçersiz/boş scope → 400; `expiresAt` geçmişteyse 400.
- [ ] **Step 2:** Sayfa `admin/uyeler/page.tsx` stilinde: anahtar oluşturma formu (ad, scope onay kutuları, son kullanma tarihi), oluşturulunca düz anahtar tek seferlik kutuda "şimdi kopyalayın, bir daha gösterilmez" uyarısıyla; liste (prefix, scope, son kullanım, durum, İptal düğmesi).
- [ ] **Step 3:** Sayfada özet uç listesi ve örnek `curl` (spec'teki uç tablosu).
- [ ] **Step 4:** Dashboard'a link ekle. `tsc`; Browser preview'da (3001) sayfayı aç, anahtar oluştur, listede gör, iptal et; oluşturulan test anahtarını iptal edip bırak.

### Task 4: v1 ürün okuma ve kategoriler
**Files:** Create `src/app/api/v1/products/route.ts` (GET), `src/app/api/v1/products/[barcode]/route.ts` (GET), `src/app/api/v1/categories/route.ts`; Create `src/lib/apiV1.ts` (`json`, `err(status, msg)`, `parsePaging(url): { page: number; pageSize: number }`, `parseSince(v: string | null): Date | null | 'invalid'`, `productDto(p)`).
**Interfaces:** Consumes `requireScope`. Produces `productDto`: `{ barcode, title, brand, modelCode, category: { id, name } | null, slug, description, salePrice, referencePrice, mpmSalePrice, mpmReferencePrice, stock, status, images: string[], hasRealPhoto, updatedAt }`; liste yanıtı `{ products, total, page, pageSize }`.
- [ ] **Step 1:** Smoke: anahtarsız `GET /api/v1/products` → 401; yalnız `orders:read` anahtarıyla → 403; `products:read` ile → 200 ve `pageSize=1000` istenince yanıtta `pageSize: 100`.
- [ ] **Step 2:** Uçları yaz (liste `select` ile sınırlı; tüm sütunlu çekme yok; resimler `order` sırasıyla; filtreler `q`, `barcode`, `status`, `updatedSince`; geçersiz `updatedSince` → 400).
- [ ] **Step 3:** Smoke geçsin; `GET /products/{olmayan}` → 404.

### Task 5: v1 ürün yazma
**Files:** Create `src/lib/productWrite.ts`, `src/app/api/v1/products/route.ts` (POST ekle), `src/app/api/v1/products/[barcode]/route.ts` (PATCH ekle), `src/app/api/v1/products/[barcode]/images/route.ts` (PUT), `src/app/api/v1/products/price-stock/route.ts` (PATCH).
**Interfaces:** Produces `parseProductInput(body: unknown, mode: 'create' | 'patch'): { ok: true; data: Prisma.ProductUpdateInput-benzeri; images?: string[] } | { ok: false; error: string }` (kurallar `api/admin/products` PATCH ile aynı: fiyat ≥ 0, durum `active|inactive|out_of_stock`, resim `http(s)://` veya `/`); `saveProduct(barcode: string, parsed): Promise<Product>` (fiyat değişince `PriceHistory` yazar; transaction; sonra `revalidateTag('products-data','max')` ve `revalidatePath('/urun/<slug>')`); yeni ürün slug'ı `upload-excel` mantığıyla (yeniden kullan).
- [ ] **Step 1:** `productWrite.test.ts` (node:test, DB'siz kısım): negatif fiyat, `'abc'` stok, `status:'x'`, `images:['ftp://a']`, boş patch gövdesi → `ok:false`; geçerli kısmi gövde → `ok:true`.
- [ ] **Step 2:** Testi çalıştır → FAIL; `parseProductInput`'u yaz → PASS.
- [ ] **Step 3:** Uçları yaz. POST: barkod zorunlu, yoksa oluştur (`status` varsayılan `inactive`), varsa güncelle. Barkod yol parametresi `decodeURIComponent` edilir. `price-stock`: 100'den fazla kalem → 400; her kalem için `{ barcode, ok, error? }` döner; kalemler bağımsız (biri hatalı diye diğerleri engellenmez, her kalem kendi transaction'ında).
- [ ] **Step 4:** Smoke (`ZZ-API-TEST-1` barkodu): oluştur → PATCH fiyat → `PriceHistory` kaydı oluştu → resim PUT → `price-stock` ile 2 kalem (biri bilinmeyen barkod) → ürünü sonda sil (Prisma ile).

### Task 6: v1 sipariş okuma
**Files:** Create `src/app/api/v1/orders/route.ts` (GET), `src/app/api/v1/orders/[orderNumber]/route.ts` (GET); Modify `src/lib/apiV1.ts` (`orderDto`).
**Interfaces:** Produces `orderDto`: `{ orderNumber, store, status, createdAt, updatedAt, totalAmount, shippingCost, discountApplied, couponCode, customer: { name, email, phone }, shipping: { city, district, address, company, trackingNumber, extraTrackingNumbers: string[] }, invoice: { status, number, url }, adminNote, items: { barcode, title, quantity, price, image: string | null }[] }`; liste `{ orders, total, page, pageSize }` (filtre `status`, `store`, `updatedSince`).
- [ ] **Step 1:** Smoke: `orders:read` ile liste 200; `store=mpm` yalnız MPM siparişleri; olmayan numara 404; `status=zzz` → 400.
- [ ] **Step 2:** Uçları yaz (`include` ile kalem + ürün ilk resim, sipariş başına N+1 yok).
- [ ] **Step 3:** Smoke geçsin; bir `ORD...` ve bir `MPM...` numarası tek uçtan bulunur (salt okuma).

### Task 7: v1 sipariş durum ve kargo yazma
**Files:** Create/Modify `src/app/api/v1/orders/[orderNumber]/route.ts` (PATCH ekle).
**Interfaces:** Consumes `sendShippedMail`, `safeMail` (`lib/orderMail`). Produces `PATCH` gövde `{ status?, shippingCompany?, trackingNumber?, adminNote?, sendMail? }` → güncel `orderDto`.
- [ ] **Step 1:** Doğrulama ayrı saf fonksiyon `parseOrderPatch(body: unknown): { ok: true; data: {...}; sendMail: boolean } | { ok: false; error: string }` ve `orderPatch.test.ts`: `status:'cancelled'`, `status:'pending'`, `status:'zzz'` → hata; boş gövde → hata; `{ status:'shipped', trackingNumber:'123' }` → ok, `sendMail` varsayılan `true`; `{ sendMail:false }` tek başına → hata (güncellenecek alan yok).
- [ ] **Step 2:** Test → FAIL → yaz → PASS.
- [ ] **Step 3:** Uç: `orders:write`; iptal edilmiş sipariş → 409; yalnız gelen alanlar yazılır (fatura alanlarına dokunulmaz); `shipped`/`delivered`'e geçişte ve `sendMail !== false` ise `safeMail(() => sendShippedMail(orderNumber))` (mevcut `orderCargoUpdate` ile aynı davranış).
- [ ] **Step 4:** Smoke yalnız test siparişiyle (`createdAt: 2020-01-01`, müşteri e-postası `zz-api-test@example.invalid`, `sendMail:false`): `in_progress` → `shipped` + takip no → `GET` ile doğrula → 409 için testi `cancelled` yapılmış ikinci test siparişinde dene → iki test siparişini sil. Gerçek siparişe PATCH atma.

### Task 8: Bütünleşik doğrulama ve teslim
**Files:** Create `scripts/api-v1-smoke.mjs` (T4–T7 smoke adımlarını tek betikte toplar; anahtarı `API_KEY` ortam değişkeninden okur, test verisini sonda temizler).
- [ ] **Step 1:** `npx tsc --noEmit -p .` ve `node --test src/lib` temiz; `npx next build` başarılı.
- [ ] **Step 2:** `fodos-ecommerce-dev` (3001) ile admin sayfasından tüm scope'lu geçici anahtar üret, betiği çalıştır, tüm adımlar geçsin; anahtarı iptal et; test ürün/siparişlerinin silindiğini Prisma ile doğrula.
- [ ] **Step 3:** MPM repo: `prisma generate` ve (varsa) `npx tsc --noEmit` temiz.
- [ ] **Step 4:** Doğa'ya özet ver ve commit/push onayı iste (push'tan sonra yalnız `1yx6` projesinin build durumunu doğrula).
