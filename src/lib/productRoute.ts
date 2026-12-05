import { WriteError } from '@/lib/productWrite'
import { err } from '@/lib/apiV1'

export async function readJson(req: Request): Promise<unknown> {
  return req.json().catch(() => undefined)
}

export function handleWriteError(e: unknown): Response {
  if (e instanceof WriteError) return err(e.status, e.message)
  return err(500, 'Sunucu hatası.')
}
