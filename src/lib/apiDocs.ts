// Admin > API Anahtarları sayfasındaki dokümanın tek kaynağı (kullanıcı + yapay zeka ajanı için Markdown).
export function buildApiDocs(baseUrl: string): string {
  return `# Fodos / MPM Genel API (v1)

Bu API ile Fodos (fodos.com.tr) ve Mobil Parça Merkezi (MPM) ürünleri, siparişleri, kargo bilgisi ve ürün resimleri tek noktadan yönetilir. İki marka aynı veritabanını paylaşır: bir ürünün fiyatı/stoğu/resmi her iki sitede de geçerlidir. Siparişler \`store\` alanıyla ayrılır (\`fodos\` | \`mpm\`).

- Temel adres: \`${baseUrl}/api/v1\`
- Biçim: hepsi JSON (\`Content-Type: application/json\`). Hata biçimi her zaman \`{ "error": "açıklama" }\`.

## Kimlik doğrulama
Admin panelde (API Anahtarları sayfası) oluşturulan anahtar her istekte başlıkla gönderilir:

\`\`\`
Authorization: Bearer fdk_...
\`\`\`
veya \`X-Api-Key: fdk_...\`. Anahtar adreste (?token= vb.) KABUL EDİLMEZ. Anahtar yalnız oluşturulurken bir kez gösterilir; kaybolursa iptal edip yenisini üretin.

| Kod | Anlamı |
|---|---|
| 401 | Anahtar yok / geçersiz / iptal edilmiş / süresi dolmuş |
| 403 | Anahtarın bu işlem için yetkisi (scope) yok |
| 400 | Geçersiz girdi (mesaj nedenini söyler) |
| 404 | Kayıt bulunamadı |
| 409 | İptal edilmiş siparişe yazma denendi |

## Yetkiler (scope)
Anahtar başına seçilir:
- \`products:read\` — ürün ve kategori okuma
- \`products:write\` — ürün açma ve düzenleme (ad, açıklama, marka, model kodu, kategori, resim, durum), kategori açma. Yeni açılan ürünün fiyatı ve stoğu bu yetkiyle yazılır
- \`prices:write\` — MEVCUT ürünün fiyat ve stoğunu değiştirme
- \`orders:read\` — sipariş okuma
- \`orders:write\` — sipariş durumu ve kargo bilgisi yazma

## Ortak kurallar
- Sayfalama: \`page\` (1'den), \`pageSize\` (varsayılan 50, en çok 100; fazlası 100'e kısılır). Liste yanıtı: \`{ <liste>, total, page, pageSize }\`.
- \`updatedSince\`: ISO 8601 tarih (ör. \`2026-12-01T00:00:00Z\`); senkronizasyon için bu tarihten sonra değişenleri verir. Geçersizse 400.
- Barkod/sipariş no yolda URL-encode edilmelidir (\`encodeURIComponent\`); Türkçe harf, boşluk ve \`/\` desteklenir.
- Hız sınırı yoktur; nazik kullanın (toplu uçları tercih edin, gereksiz sık sorgulamayın).
- Ürün silme yoktur: ürünü satıştan kaldırmak için \`status: "inactive"\` yapın.

## Ürün nesnesi
\`\`\`json
{
  "barcode": "0782407011581", "title": "...", "brand": "Honor", "modelCode": "ELP-NX9",
  "category": { "id": "...", "name": "Bord/Motor" }, "slug": "...", "description": "...",
  "salePrice": 120.5, "referencePrice": 150, "mpmSalePrice": 125, "mpmReferencePrice": 155,
  "stock": 7, "status": "active", "images": ["https://.../1.jpg"], "hasRealPhoto": false,
  "trendyolUrl": "https://www.trendyol.com/...", "compatibleModels": "iPhone 11, iPhone 12",
  "updatedAt": "2026-12-05T08:00:00.000Z"
}
\`\`\`
- \`salePrice\` Fodos satış fiyatı, \`mpmSalePrice\` MPM satış fiyatı (TL). \`status\`: \`active\` | \`inactive\` | \`out_of_stock\`.
- \`images\` sırayla; ilki ana resim.

## Pazaryerinden ürün aktarımı (entegratör için)
Trendyol (veya başka bir kaynak) ürünlerinizi Fodos'a aktarmak için. Gereken yetkiler: \`products:read\`, \`products:write\`, \`prices:write\`.

**Eşleştirme yalnız barkodladır:** barkod Fodos'ta varsa ürün güncellenir, yoksa yeni ürün açılır.

| Fodos alanı | Trendyol karşılığı | Not |
|---|---|---|
| \`barcode\` | barcode | zorunlu |
| \`title\` | title | yeni üründe zorunlu |
| \`salePrice\` | salePrice | yeni üründe zorunlu; Fodos satış fiyatıdır |
| \`referencePrice\` | listPrice | üstü çizili fiyat |
| \`stock\` | quantity | |
| \`brand\` | brand adı | |
| \`modelCode\` | productMainId | |
| \`categoryId\` | — | Trendyol kategorisi değil, Fodos kategorisi: \`GET /categories\` ile eşleyin |
| \`description\` | description | HTML; aşağıdaki kurala bakın |
| \`images\` | images[].url | liste TAMAMEN değişir |
| \`compatibleModels\` | uyumlu model özniteliği | metin veya metin dizisi |
| \`trendyolUrl\` | ürün sayfası adresi | |
| \`status\` | satışta mı | yeni üründe varsayılan \`inactive\` (sitede görünmez) |

**Önerilen sıra**
1. \`GET /categories\` ile kategori eşlemesini yapın; eksik kategoriyi \`POST /categories\` ile açın.
2. Ürünleri 100'lük gruplarla \`POST /products/batch\` uca **\`"dryRun": true\`** ile gönderin. Hiçbir şey yazılmaz; hangi ürünün açılacağı, hangisinin hangi alanının değişeceği döner.
3. Sonucu mağaza sahibiyle kontrol edin; özellikle \`changes\` içinde \`salePrice\` geçen ürünleri (Fodos fiyatı Trendyol fiyatından farklı olabilir). Fiyatı korumak için \`salePrice\` göndermeyin veya anahtara \`prices:write\` vermeyin.
4. Aynı gövdeyi \`dryRun\` olmadan gönderin.
5. Sonraki çalıştırmalarda yalnız değişenleri gönderin; aynı veri gelirse \`unchanged\` döner ve ürün dokunulmaz.

**Açıklama (HTML) kuralı:** yalnız \`p br b strong i em u ul ol li h2 h3 h4 table thead tbody tr td th div span\` etiketleri kalır; stil, bağlantı, resim ve script dahil diğer her şey silinir. Ürün resimlerini \`images\` alanından gönderin.

**Aktarılamayanlar:** renk, beden gibi ayrı öznitelik alanları Fodos'ta yoktur; gerekiyorsa açıklamaya veya başlığa yazın. Ürün silme yoktur.

## Ürün uçları
### GET /products — [products:read]
Filtreler: \`q\` (ad/barkod/model/marka içinde arar), \`barcode\` (tam eşleşme), \`status\`, \`updatedSince\`, \`page\`, \`pageSize\`. Yanıt: \`{ products: [...], total, page, pageSize }\`.

### GET /products/{barcode} — [products:read]
Tek ürün; yoksa 404.

### GET /categories — [products:read]
\`{ categories: [{ id, name, slug }] }\`. Ürüne kategori atarken \`categoryId\` buradan alınır.

### POST /products/batch — [products:write]
En çok 100 ürün. Gövde: \`{ "dryRun": false, "items": [ { "barcode": "...", ... } ] }\`; kalem alanları \`POST /products\` ile aynı. Kalemler bağımsızdır. HTTP 200 olsa bile her kalemin \`ok\` değerine bakın.
\`\`\`json
{ "dryRun": false, "summary": { "created": 1, "updated": 1, "unchanged": 0, "failed": 1 },
  "results": [
    { "barcode": "A1", "ok": true, "action": "created", "changes": ["title","salePrice"], "ignored": [] },
    { "barcode": "A2", "ok": true, "action": "updated", "changes": ["description"], "ignored": ["stock"] },
    { "barcode": "A3", "ok": false, "error": "title zorunlu." } ] }
\`\`\`
\`ignored\`: \`prices:write\` yetkisi olmadığı için yazılmayan alanlar.

### POST /categories — [products:write]
\`{ "name": "Kategori adı" }\`. Aynı adda kategori varsa onu döndürür (200), yoksa açar (201).

### POST /products — [products:write]
Barkoda göre oluşturur veya günceller (varsa kısmi güncelleme, yoksa oluşturma; oluşturmada 201, güncellemede 200).
Gövde: \`barcode\` (zorunlu), yeni ürün için \`title\` ve \`salePrice\` zorunlu. İsteğe bağlı: \`brand\`, \`modelCode\`, \`categoryId\`, \`description\`, \`trendyolUrl\`, \`compatibleModels\`, \`referencePrice\`, \`mpmSalePrice\`, \`mpmReferencePrice\`, \`stock\`, \`status\` (yeni üründe varsayılan \`inactive\`), \`hasRealPhoto\`, \`images\`.
\`\`\`bash
curl -X POST ${baseUrl}/api/v1/products -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \\
  -d '{"barcode":"ABC123","title":"Örnek Ürün","salePrice":99.9,"stock":10,"status":"active","images":["https://cdn.example.com/a.jpg"]}'
\`\`\`

### PATCH /products/{barcode} — [products:write]
Kısmi güncelleme (yalnız gönderilen alanlar değişir). Boş gövde 400. Fiyat/ek fiyat alanlarını temizlemek için \`null\` gönderin (\`salePrice\` temizlenemez). Satış fiyatı değişirse fiyat geçmişi otomatik yazılır.

### PUT /products/{barcode}/images — [products:write]
Resim listesini TAMAMEN değiştirir: \`{ "images": ["https://...", "/yerel.jpg"] }\`. Adresler \`http://\`, \`https://\` veya \`/\` ile başlamalıdır. Boş dizi tüm resimleri kaldırır.

### PATCH /products/price-stock — [prices:write ve products:write]
Toplu fiyat/stok/durum (en çok 100 kalem). Kalemler birbirinden bağımsızdır; biri hatalı diye diğerleri engellenmez.
\`\`\`json
{ "items": [ { "barcode": "ABC123", "salePrice": 109.9, "mpmSalePrice": 115, "stock": 8, "status": "active" } ] }
\`\`\`
Kalemde yalnız \`barcode\`, \`salePrice\`, \`mpmSalePrice\`, \`stock\`, \`status\` olabilir. Yanıt: \`{ "results": [ { "barcode": "ABC123", "ok": true }, { "barcode": "X", "ok": false, "error": "Ürün bulunamadı." } ] }\` — HTTP 200 olsa bile her kalemin \`ok\` değerine bakın. Aynı barkod bir istekte iki kez geçerse ikincisi reddedilir.

## Sipariş nesnesi
\`\`\`json
{
  "orderNumber": "ORD123456789012345", "store": "fodos", "status": "processing",
  "createdAt": "...", "updatedAt": "...", "totalAmount": 250, "shippingCost": 30, "discountApplied": 0, "couponCode": null,
  "customer": { "name": "...", "email": "...", "phone": "..." },
  "shipping": { "city": "...", "district": "...", "address": "...", "company": "HepsiJET", "trackingNumber": "...", "extraTrackingNumbers": [] },
  "invoice": { "status": "pending", "number": null, "url": null },
  "adminNote": null,
  "items": [ { "barcode": "ABC123", "title": "...", "quantity": 2, "price": 110, "image": "https://..." } ]
}
\`\`\`
Sipariş numarası: Fodos \`ORD\` + 15-16 hane, MPM \`MPM\` + 9 hane. Durumlar: \`pending\` (ödeme bekliyor) → \`processing\` (ödendi) → \`in_progress\` (işleme alındı) → \`shipped\` (kargoda) → \`delivered\` (teslim); \`cancelled\`.

## Sipariş uçları
### GET /orders — [orders:read]
Filtreler: \`status\`, \`store\` (\`fodos\`|\`mpm\`), \`updatedSince\`, \`page\`, \`pageSize\`. Yanıt: \`{ orders: [...], total, page, pageSize }\`. Yeni/ödenmiş siparişleri çekmek için \`status=processing\`.

### GET /orders/{orderNumber} — [orders:read]
Tek sipariş (kalemler, teslimat, kargo ve fatura bilgisiyle); yoksa 404.

### PATCH /orders/{orderNumber} — [orders:write]
Gövde (hepsi isteğe bağlı, en az biri zorunlu): \`status\`, \`shippingCompany\`, \`trackingNumber\`, \`adminNote\`, \`sendMail\`.
- \`status\` yalnız \`processing\`, \`in_progress\`, \`shipped\`, \`delivered\` olabilir. İptal ve ödeme bekleme API'den yapılamaz (400).
- İptal edilmiş sipariş değiştirilemez (409).
- \`shipped\` veya \`delivered\`'e geçişte müşteriye kargo e-postası gider (bir kez); göndermemek için \`"sendMail": false\`.
- Fatura alanları API'den değiştirilemez; gönderilirse 400.
- Metin alanlarını temizlemek için \`null\` veya boş metin.
\`\`\`bash
curl -X PATCH ${baseUrl}/api/v1/orders/ORD123456789012345 -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \\
  -d '{"status":"shipped","shippingCompany":"HepsiJET","trackingNumber":"1234567890"}'
\`\`\`
Yanıt güncel sipariş nesnesidir.

## Yapay zeka ajanı için çalışma rehberi
1. Anahtarı ortam değişkeninde tutun (\`FODOS_API_KEY\`); asla koda, loga veya sohbete yazmayın. Yalnız ihtiyaç duyduğu scope'lara sahip bir anahtar kullanın.
2. Önce okuyun, sonra yazın: değiştireceğiniz ürünü/siparişi GET ile görün; toplu işlemde önce küçük bir örnekle deneyin.
3. Fiyat/stok güncellemelerinde tek tek PATCH yerine \`/products/price-stock\` kullanın (100'lük gruplar); yanıttaki her \`ok:false\` kalemi raporlayın.
4. Senkronizasyon: son başarılı çalışma zamanını saklayıp \`updatedSince\` ile yalnız değişenleri çekin, \`total\` bitene kadar \`page\`'i artırın.
5. Kargo: siparişi \`status=processing\` ile bulun, kargo açılınca tek PATCH ile \`status: "shipped"\` + \`shippingCompany\` + \`trackingNumber\` yazın. Müşteri maili otomatik gider; test yapıyorsanız \`sendMail:false\` kullanın ve GERÇEK siparişleri test için değiştirmeyin.
6. Ürün oluştururken \`status\` varsayılanı \`inactive\`'tir; yayına almak için resim ve fiyatı doğruladıktan sonra \`active\` yapın. Satıştan kaldırmak için silme yok, \`inactive\`.
7. 401/403/400/404/409 hatalarında aynı isteği körlemesine tekrarlamayın; \`error\` mesajını okuyup düzeltin. 5xx'te kısa bekleyip birkaç kez deneyin.
8. Zaman damgaları UTC ISO 8601'dir; fiyatlar TL, ondalık nokta ile.
`
}
