import { ApiKeyManager } from './ApiKeyManager'
import { ApiDocs } from './ApiDocs'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export default function ApiKeysPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/admin" className="p-2 hover:bg-gray-100 rounded-full transition-colors" title="Panele Dön">
          <ArrowLeft size={24} className="text-gray-600" />
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">API Anahtarları</h1>
      </div>
      <ApiKeyManager />
      <ApiDocs />
    </div>
  )
}
