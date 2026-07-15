import { defineConfig } from '@prisma/config'
import dotenv from 'dotenv'
import { env } from 'process'

dotenv.config()

export default defineConfig({
  datasource: {
    url: env.DATABASE_URL,
    directUrl: env.DIRECT_URL, // Include only if you are using a direct connection like Supabase
  },
})