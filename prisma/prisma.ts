import 'server-only'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@/../.prisma/app/generated/prisma/client'

const connectionString = process.env.PPSK_DATABASE_URL_POOLED ?? process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('PPSK_DATABASE_URL_POOLED or DATABASE_URL must be set to initialize Prisma Client')
}

const pool = new Pool({
  connectionString,
  max: 1, // Limit pool size per worker/serverless instance to prevent connection exhaustion
})

if (process.env.LOG_QUERIES === 'true') {
  let queryCount = 0
  const originalQuery = pool.query.bind(pool)

  pool.query = ((...args: Parameters<typeof originalQuery>) => {
    queryCount++
    const sql = typeof args[0] === 'string' ? args[0] : (args[0] as { text?: string })?.text
    console.log(`[DB Query #${queryCount}]: ${sql?.slice(0, 120)}...`)
    return originalQuery(...args)
  }) as typeof pool.query
}

const adapter = new PrismaPg(pool)

const prismaClientSingleton = () => {
  return new PrismaClient({ adapter })
}

type PrismaClientSingleton = ReturnType<typeof prismaClientSingleton>

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClientSingleton | undefined
}

const prisma = globalForPrisma.prisma ?? prismaClientSingleton()

export default prisma

globalForPrisma.prisma = prisma
