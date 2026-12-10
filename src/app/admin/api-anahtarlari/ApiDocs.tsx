'use client'

import { useEffect, useState } from 'react'
import { buildApiDocs } from '@/lib/apiDocs'

export function downloadApiDocs() {
  const url = URL.createObjectURL(new Blob([buildApiDocs(window.location.origin)], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'fodos-entegrator-api-rehberi.md'
  a.click()
  URL.revokeObjectURL(url)
}

export function ApiDocs() {
  const [md, setMd] = useState(() => buildApiDocs('https://www.fodos.com.tr'))
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setMd(buildApiDocs(window.location.origin))
  }, [])

  const copy = async () => {
    await navigator.clipboard.writeText(md)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="bg-white border rounded-xl p-6 space-y-3">
      <h2 className="text-lg font-bold">Dokümantasyon (kullanıcı ve yapay zeka ajanı için)</h2>
      <p className="text-sm text-gray-600">
        Bu doküman uçları, yetkileri, hata kodlarını, örnekleri ve ajan çalışma rehberini içerir. Kopyalayıp ya da indirip
        pazaryeri programına / yapay zeka ajanına verin; anahtarı ayrıca ve güvenli iletin (dokümanda anahtar yoktur).
      </p>
      <div className="flex gap-3">
        <button onClick={copy} className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-indigo-700">
          {copied ? 'Kopyalandı ✓' : 'Dokümanı Kopyala'}
        </button>
        <button onClick={downloadApiDocs} className="px-4 py-2 rounded-lg border font-bold">
          .md olarak indir
        </button>
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-bold text-indigo-700">Dokümanı göster</summary>
        <pre className="mt-3 bg-gray-50 border rounded-lg p-3 text-xs whitespace-pre-wrap max-h-[32rem] overflow-y-auto">{md}</pre>
      </details>
    </div>
  )
}
