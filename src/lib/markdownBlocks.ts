// Bilgi bankası yazıları için küçük markdown alt kümesi: ## / ###, tablo, "- " liste, **kalın**, [link](url).
export type Block =
  | { type: 'h2' | 'h3' | 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }

export type Inline = { text: string; bold?: boolean; href?: string }

const cells = (line: string) => line.replace(/^\||\|$/g, '').split('|').map(c => c.trim())

export function parseBlocks(md: string): Block[] {
  const blocks: Block[] = []
  for (const chunk of md.replace(/\r\n/g, '\n').split(/\n{2,}/)) {
    const lines = chunk.split('\n').map(l => l.trim()).filter(Boolean)
    // Başlıktan hemen sonra boş satır olmasa da gövde ayrı blok olur
    while (lines.length && /^###? /.test(lines[0])) {
      const [, hashes, text] = lines.shift()!.match(/^(###?) (.*)$/)!
      blocks.push({ type: hashes === '##' ? 'h2' : 'h3', text })
    }
    if (!lines.length) continue
    if (lines.every(l => l.startsWith('- '))) blocks.push({ type: 'ul', items: lines.map(l => l.slice(2)) })
    else if (lines.length > 1 && lines[0].startsWith('|') && /^[|\s:-]+$/.test(lines[1]))
      blocks.push({ type: 'table', head: cells(lines[0]), rows: lines.slice(2).map(cells) })
    else blocks.push({ type: 'p', text: lines.join(' ') })
  }
  return blocks
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const m of text.matchAll(/\*\*(.+?)\*\*|\[([^\]]+)\]\(((?:\/|https:\/\/)[^)\s]*)\)/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push(m[1] ? { text: m[1], bold: true } : { text: m[2], href: m[3] })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

const strip = (text: string) => parseInline(text).map(p => p.text).join('')

export function extractFaq(blocks: Block[]): { q: string; a: string }[] {
  const start = blocks.findIndex(b => b.type === 'h2' && b.text === 'Sıkça Sorulan Sorular')
  if (start < 0) return []
  const faqs: { q: string; a: string }[] = []
  for (const b of blocks.slice(start + 1)) {
    if (b.type === 'h2') break
    if (b.type === 'h3') faqs.push({ q: strip(b.text), a: '' })
    else if (b.type === 'p' && faqs.length) faqs[faqs.length - 1].a = `${faqs[faqs.length - 1].a} ${strip(b.text)}`.trim()
  }
  return faqs
}

export function plainText(md: string): string {
  const first = parseBlocks(md).find(b => b.type === 'p')
  return first && first.type === 'p' ? strip(first.text) : ''
}
