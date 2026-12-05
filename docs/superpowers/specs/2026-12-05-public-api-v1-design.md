# Genel API (v1) tasarımı: ürün, sipariş, kargo, resim

Onay: Doğa, 2026-12-05 (sohbette; "siparişler, kargo bilgisi, ürün resmi vs geniş yetkili olacak").

## Amaç ve neden
Doğa'nın pazaryeri programı (Kargo Kolay ailesi) ürünleri, siparişleri, kargo bilgisini ve resimleri tek noktadan yönetecek. Bugün token'lı yazma API'si yok: admin uçları çerez oturumuyla çalışıyor, BirFatura uçları BirFatura sözleşmesine göre yazılmış ve tek paylaşılan anahtarla korunuyor.

## Hedefler
- Admin panelde API anahtarı oluştur / yetkilendir / iptal et. Anahtar yalnız oluşturulurken bir kez görünür.
- `/api/v1` altında Bearer anahtarla ürün, kategori, sipariş ve kargo yönetimi.
- Yetki kapsamları (scope) anahtar başına seçilir: `products:read`, `products:write`, `orders:read`, `orders:write`.
- Fodos ve MPM tek API'den yönetilir (aynı veritabanı).

## Hedef dışı / yapılmayacaklar
- Mevcut uçlar (`/api/orders`, `/api/orderCargoUpdate`, admin uçları) değişmez.
- Ürün silme yok (durum `inactive` yapılır). Sipariş iptali ve ödeme bekleme durumuna alma API'den yapılamaz.
- Rate limit yok (sunucusuz ortamda bellek içi sayaç güvenilmez); anahtar iptali ve scope ile sınırlanır.
- OpenAPI/Swagger dosyası yok; uç listesi admin sayfasında.

## Kısıtlar
- Şema değişikliği yalnız ekleyici (yeni `ApiKey` tablosu). Migration Fodos şemasından, MPM `schema.prisma`'ya model elle eklenir (CLAUDE.md).
- Anahtar veritabanında yalnız SHA-256 özeti olarak saklanır. Anahtar URL'de kabul edilmez (yalnız `Authorization: Bearer` veya `X-Api-Key`).
- Yerel geliştirme gerçek (canlı) Neon veritabanına bağlı: testler yazma için yalnız `ZZ-API-TEST-` önekli barkodla ve sonra silerek yapılır; gerçek siparişte durum/kargo değiştirilmez.
- Commit/push yalnız Doğa açıkça onaylayınca; veritabanına tablo eklemeden önce de ayrıca onay alınır.

## Yaklaşımlar
1. **Yeni `ApiKey` tablosu + `/api/v1` (seçildi).** Anahtar başına scope, iptal, son kullanım; mevcut uçlara dokunmaz.
2. Mevcut BirFatura anahtarını genişletmek: tek paylaşılan anahtar, scope yok, iptal edilemez; yazma yetkisi için güvensiz.
3. Admin çerezini API'ye açmak: tarayıcı oturumu programlar için uygun değil.

## Uçlar (hepsi JSON, hata biçimi `{ error: string }`)
- `GET /api/v1/products?q&barcode&status&updatedSince&page&pageSize(≤100)`; `GET /api/v1/products/{barcode}` [products:read]
- `POST /api/v1/products` barkoda göre oluştur/güncelle; `PATCH /api/v1/products/{barcode}` kısmi güncelleme; `PUT /api/v1/products/{barcode}/images` resim listesini değiştirir (`{ images: string[] }`); `PATCH /api/v1/products/price-stock` toplu (≤100) `{ items: [{ barcode, salePrice?, mpmSalePrice?, stock?, status? }] }` [products:write]
- `GET /api/v1/categories` [products:read]
- `GET /api/v1/orders?status&store&updatedSince&page&pageSize(≤100)`; `GET /api/v1/orders/{orderNumber}` (kalemler: barkod, ad, adet, fiyat, ilk resim; teslimat ve kargo bilgisi) [orders:read]
- `PATCH /api/v1/orders/{orderNumber}` `{ status?, shippingCompany?, trackingNumber?, adminNote?, sendMail? }` [orders:write]. `status` yalnız `processing|in_progress|shipped|delivered`; iptal edilmiş sipariş değişmez; `shipped`/`delivered`'e geçişte müşteriye kargo maili gider (`sendMail:false` ile kapatılır).

## Yapılacakları builder'a bırakılanlar
Admin sayfasının görsel düzeni (mevcut `uyeler` sayfası stilinde), hata iletisi metinleri, yeni ürün için slug üretimi (`upload-excel` mantığını yeniden kullan).
