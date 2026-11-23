// n8n'e olay bildirimi (sipariş olayları). Adres tanımlı değilse hiçbir şey yapmaz.
// Ödeme/sipariş akışını asla engellemez: hata yutulur, en çok 5 sn beklenir.
//
// Ortam değişkenleri (Vercel):
//   N8N_ORDER_WEBHOOK_URL → sipariş olayları webhook adresi (tanımlı değilse N8N_WEBHOOK_URL'ye düşer)
//   N8N_WEBHOOK_SECRET    → (isteğe bağlı) X-Webhook-Secret başlığı olarak gönderilir
export type N8nChannel = 'default' | 'order'

export function webhookUrlFor(channel: N8nChannel, env: Record<string, string | undefined> = process.env): string | undefined {
  const clean = (v?: string) => (v && v.trim() ? v.trim() : undefined)
  const general = clean(env.N8N_WEBHOOK_URL)
  return channel === 'order' ? clean(env.N8N_ORDER_WEBHOOK_URL) ?? general : general
}

export async function notifyN8n(event: string, data: Record<string, unknown>, channel: N8nChannel = 'default'): Promise<void> {
  const url = webhookUrlFor(channel)
  if (!url) return
  try {
    const secret = process.env.N8N_WEBHOOK_SECRET
    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(secret ? { 'X-Webhook-Secret': secret } : {}),
      },
      body: JSON.stringify({ event, site: 'fodos.com.tr', at: new Date().toISOString(), data }),
      signal: AbortSignal.timeout(5000),
    })
  } catch (err) {
    console.error('n8n webhook hatası:', err)
  }
}
