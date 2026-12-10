'use client'

import { useEffect, useState } from 'react'
import { downloadApiDocs } from './ApiDocs'

const SCOPE_LABELS: Record<string, string> = {
  'products:read': 'Ürün oku',
  'products:write': 'Ürün aç ve düzenle (ad, açıklama, kategori, resim, durum)',
  'prices:write': 'Mevcut ürünün fiyat ve stoğunu değiştir',
  'orders:read': 'Sipariş oku',
  'orders:write': 'Sipariş yaz (durum, kargo)',
}

// Ürün aktarımı yapacak entegratör için gereken yetkiler; sipariş yetkileri müşteri bilgisi içerdiği için işaretsiz gelir.
const DEFAULT_SCOPES = ['products:read', 'products:write', 'prices:write']

const ENDPOINTS: [string, string, string][] = [
  ['GET', '/api/v1/products?q&barcode&status&updatedSince&page&pageSize', 'products:read'],
  ['GET', '/api/v1/products/{barcode}', 'products:read'],
  ['GET', '/api/v1/categories', 'products:read'],
  ['POST', '/api/v1/products  (barkoda göre oluştur/güncelle)', 'products:write'],
  ['POST', '/api/v1/products/batch  { dryRun?, items: [...] }  (en çok 100)', 'products:write'],
  ['POST', '/api/v1/categories  { name }', 'products:write'],
  ['PATCH', '/api/v1/products/{barcode}', 'products:write'],
  ['PUT', '/api/v1/products/{barcode}/images  { images: string[] }', 'products:write'],
  ['PATCH', '/api/v1/products/price-stock  { items: [{ barcode, salePrice?, mpmSalePrice?, stock?, status? }] }  (en çok 100)', 'prices:write'],
  ['GET', '/api/v1/orders?status&store&updatedSince&page&pageSize', 'orders:read'],
  ['GET', '/api/v1/orders/{orderNumber}', 'orders:read'],
  ['PATCH', '/api/v1/orders/{orderNumber}  { status?, shippingCompany?, trackingNumber?, adminNote?, sendMail? }', 'orders:write'],
]

type KeyRow = {
  id: string
  name: string
  prefix: string
  scopes: string[]
  expiresAt: string | null
  lastUsedAt: string | null
  revokedAt: string | null
  createdAt: string
}

const fmt = (d: string | null) => (d ? new Date(d).toLocaleString('tr-TR') : '—')

export function ApiKeyManager() {
  const [keys, setKeys] = useState<KeyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<string[]>(DEFAULT_SCOPES)
  const [expiresAt, setExpiresAt] = useState('')
  const [created, setCreated] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/api-keys')
      const data = await res.json()
      setKeys(data.keys || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const toggleScope = (s: string) =>
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]))

  const create = async () => {
    setError('')
    setBusy(true)
    try {
      const res = await fetch('/api/admin/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, scopes, expiresAt: expiresAt || undefined }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Oluşturulamadı')
      setCreated(data.key)
      setName('')
      setScopes(DEFAULT_SCOPES)
      setExpiresAt('')
      await load()
    } catch (e: any) {
      setError(e.message || 'Bir hata oluştu')
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (k: KeyRow) => {
    if (!window.confirm(`"${k.name}" anahtarı iptal edilsin mi? Bu işlem geri alınamaz.`)) return
    const res = await fetch(`/api/admin/api-keys?id=${encodeURIComponent(k.id)}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      alert(data.error || 'İptal edilemedi')
    }
    await load()
  }

  const status = (k: KeyRow) => {
    if (k.revokedAt) return { text: 'İptal edildi', cls: 'bg-red-100 text-red-700' }
    if (k.expiresAt && new Date(k.expiresAt).getTime() <= Date.now()) return { text: 'Süresi doldu', cls: 'bg-amber-100 text-amber-700' }
    return { text: 'Aktif', cls: 'bg-green-100 text-green-700' }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold">Yeni anahtar oluştur</h2>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Anahtar adı (örn. Pazaryeri programı)"
          className="w-full border rounded-lg px-3 py-2"
        />
        <div className="grid sm:grid-cols-2 gap-2">
          {Object.entries(SCOPE_LABELS).map(([s, label]) => (
            <label key={s} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={scopes.includes(s)} onChange={() => toggleScope(s)} />
              <span><code className="text-xs bg-gray-100 px-1 rounded">{s}</code> {label}</span>
            </label>
          ))}
        </div>
        <label className="block text-sm">
          Son kullanma tarihi (isteğe bağlı)
          <input
            type="datetime-local"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="block border rounded-lg px-3 py-2 mt-1"
          />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button
            onClick={create}
            disabled={busy}
            className="bg-indigo-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-indigo-700 disabled:opacity-50"
          >
            {busy ? 'Oluşturuluyor…' : 'Anahtar Oluştur'}
          </button>
          <button onClick={downloadApiDocs} className="px-4 py-2 rounded-lg border font-bold">
            Kullanım rehberi (.md) indir
          </button>
        </div>
      </div>

      {created && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-6 space-y-2">
          <p className="font-bold text-amber-900">Şimdi kopyalayın — bir daha gösterilmez.</p>
          <code className="block break-all bg-white border rounded p-3 text-sm select-all">{created}</code>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => navigator.clipboard.writeText(created)}
              className="bg-amber-600 text-white px-4 py-2 rounded-lg font-bold"
            >
              Kopyala
            </button>
            <button onClick={downloadApiDocs} className="px-4 py-2 rounded-lg border font-bold bg-white">
              Kullanım rehberi (.md) indir
            </button>
            <button onClick={() => setCreated(null)} className="px-4 py-2 rounded-lg border">
              Kopyaladım, kapat
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="p-3">Ad</th>
              <th className="p-3">Anahtar</th>
              <th className="p-3">Yetkiler</th>
              <th className="p-3">Son kullanım</th>
              <th className="p-3">Bitiş</th>
              <th className="p-3">Durum</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td className="p-3" colSpan={7}>Yükleniyor…</td></tr>
            )}
            {!loading && keys.length === 0 && (
              <tr><td className="p-3 text-gray-500" colSpan={7}>Henüz anahtar yok.</td></tr>
            )}
            {keys.map((k) => {
              const st = status(k)
              return (
                <tr key={k.id} className="border-t">
                  <td className="p-3 font-medium">{k.name}</td>
                  <td className="p-3"><code>{k.prefix}…</code></td>
                  <td className="p-3">{k.scopes.join(', ')}</td>
                  <td className="p-3">{fmt(k.lastUsedAt)}</td>
                  <td className="p-3">{fmt(k.expiresAt)}</td>
                  <td className="p-3"><span className={`px-2 py-1 rounded text-xs font-bold ${st.cls}`}>{st.text}</span></td>
                  <td className="p-3 text-right">
                    {!k.revokedAt && (
                      <button onClick={() => revoke(k)} className="text-red-600 font-bold hover:underline">İptal</button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="bg-white border rounded-xl p-6 space-y-3">
        <h2 className="text-lg font-bold">Kullanım</h2>
        <p className="text-sm text-gray-600">
          Anahtarı <code>Authorization: Bearer &lt;anahtar&gt;</code> veya <code>X-Api-Key: &lt;anahtar&gt;</code> başlığıyla gönderin
          (adreste kabul edilmez). Hata biçimi <code>{'{ "error": "..." }'}</code>; 401 anahtar geçersiz, 403 yetki yok.
        </p>
        <pre className="bg-gray-900 text-green-300 text-xs rounded-lg p-3 overflow-x-auto">{`curl -H "Authorization: Bearer fdk_..." "https://www.fodos.com.tr/api/v1/products?pageSize=20"`}</pre>
        <table className="w-full text-xs">
          <tbody>
            {ENDPOINTS.map(([m, p, s]) => (
              <tr key={m + p} className="border-t">
                <td className="py-1 pr-2 font-bold">{m}</td>
                <td className="py-1 pr-2 font-mono break-all">{p}</td>
                <td className="py-1"><code>{s}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
