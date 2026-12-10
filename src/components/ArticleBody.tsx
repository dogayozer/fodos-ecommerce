import Link from 'next/link'
import { parseInline, type Block } from '@/lib/markdownBlocks'

function Rich({ text }: { text: string }) {
  return parseInline(text).map((p, i) =>
    p.href ? <Link key={i} href={p.href} className="text-trust-blue-600 font-semibold hover:underline">{p.text}</Link>
      : p.bold ? <strong key={i}>{p.text}</strong>
      : p.text,
  )
}

export function ArticleBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className="text-gray-700 leading-relaxed text-lg">
      {blocks.map((b, i) => {
        if (b.type === 'h2') return <h2 key={i} className="text-xl font-bold text-gray-900 mt-8 mb-3">{b.text}</h2>
        if (b.type === 'h3') return <h3 key={i} className="text-lg font-bold text-gray-900 mt-5 mb-2">{b.text}</h3>
        if (b.type === 'ul') return (
          <ul key={i} className="list-disc pl-6 mb-4 space-y-1">
            {b.items.map((item, j) => <li key={j}><Rich text={item} /></li>)}
          </ul>
        )
        if (b.type === 'table') return (
          <div key={i} className="overflow-x-auto mb-4">
            <table className="w-full text-base border-collapse">
              <thead>
                <tr>{b.head.map((c, j) => <th key={j} className="border border-gray-200 bg-gray-50 px-3 py-2 text-left"><Rich text={c} /></th>)}</tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r}>{row.map((c, j) => <td key={j} className="border border-gray-200 px-3 py-2"><Rich text={c} /></td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )
        return <p key={i} className="mb-4"><Rich text={b.text} /></p>
      })}
    </div>
  )
}
