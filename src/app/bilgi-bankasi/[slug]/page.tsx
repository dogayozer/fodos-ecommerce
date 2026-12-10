import { getFaqBySlug, getAllFaqs } from '@/lib/markdown'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArticleBody } from '@/components/ArticleBody'
import { parseBlocks, extractFaq, plainText } from '@/lib/markdownBlocks'
import { ChevronLeft, Info } from 'lucide-react'

// Sadece önceden üretilmiş statik yolları (slug) derleme anında oluştur
export async function generateStaticParams() {
  const faqs = await getAllFaqs()
  return faqs.map((faq) => ({
    slug: faq.slug,
  }))
}

// Arama motorları için dinamik SEO başlıkları
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params
  const faq = await getFaqBySlug(resolvedParams.slug)
  
  if (!faq) {
    return { title: 'Bulunamadı | Fodos' }
  }
  
  return {
    title: `${faq.title} | Fodos Bilgi Bankası`,
    description: plainText(faq.content).substring(0, 160),
    alternates: { canonical: `https://www.fodos.com.tr/bilgi-bankasi/${faq.slug}` },
    keywords: ['telefon tamiri', 'yedek parça', faq.title.toLowerCase()]
  }
}

export default async function FaqDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params
  const faq = await getFaqBySlug(resolvedParams.slug)

  if (!faq) {
    notFound()
  }

  const blocks = parseBlocks(faq.content)
  const questions = extractFaq(blocks)
  const url = `https://www.fodos.com.tr/bilgi-bankasi/${faq.slug}`
  const modified = faq.updated || faq.date
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: faq.title,
      description: plainText(faq.content),
      datePublished: faq.date,
      dateModified: modified,
      mainEntityOfPage: url,
      author: { '@type': 'Organization', name: 'Fodos', url: 'https://www.fodos.com.tr' },
      publisher: { '@type': 'Organization', name: 'Fodos', url: 'https://www.fodos.com.tr' },
    },
    ...(questions.length ? [{
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: questions.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    }] : []),
  ]

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">

        <Link 
          href="/bilgi-bankasi" 
          className="inline-flex items-center text-sm font-medium text-trust-blue-600 hover:text-trust-blue-700 mb-8"
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          Bilgi Bankasına Dön
        </Link>

        <article className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-8 md:p-10">
            <div className="flex items-center space-x-2 mb-4 text-trust-blue-600">
              <Info className="w-5 h-5" />
              <span className="text-xs font-bold uppercase tracking-wider">Bilgi Bankası</span>
            </div>
            
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-6 leading-snug">
              {faq.title}
            </h1>
            
            {modified && (
              <p className="text-sm text-gray-500 mb-6">
                Son güncelleme: <time dateTime={modified}>{new Date(modified).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</time>
              </p>
            )}

            <ArticleBody blocks={blocks} />
          </div>

          <div className="bg-gray-50 px-8 py-6 border-t border-gray-100 flex items-center justify-between">
            <p className="text-sm text-gray-500 font-medium">Bu içerik faydalı oldu mu?</p>
            <Link 
              href="/"
              className="text-sm font-bold text-trust-blue-600 hover:underline"
            >
              Uyumlu Parçaları İncele
            </Link>
          </div>
        </article>
      </div>
    </div>
  )
}
