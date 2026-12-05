// Test anahtarı yönetimi (yalnız yerel doğrulama için). Kullanım:
//   node --env-file=.env scripts/api-v1-testkey.mjs create <scope,scope,...>   -> düz anahtarı yazdırır
//   node --env-file=.env scripts/api-v1-testkey.mjs cleanup                    -> "ZZ-API-TEST" anahtarlarını siler
import { PrismaClient } from '@prisma/client'
import { createHash, randomBytes } from 'node:crypto'

const prisma = new PrismaClient()
const [cmd, arg] = process.argv.slice(2)
try {
  if (cmd === 'create') {
    const key = 'fdk_' + randomBytes(32).toString('base64url')
    await prisma.apiKey.create({
      data: { name: 'ZZ-API-TEST', prefix: key.slice(0, 8), keyHash: createHash('sha256').update(key).digest('hex'), scopes: arg },
    })
    console.log(key)
  } else if (cmd === 'cleanup') {
    const r = await prisma.apiKey.deleteMany({ where: { name: 'ZZ-API-TEST' } })
    console.log('silinen test anahtarı:', r.count)
  }
} finally {
  await prisma.$disconnect()
}
