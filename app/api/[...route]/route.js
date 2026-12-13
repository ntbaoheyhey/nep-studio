import { env } from 'cloudflare:workers'
import { safeHandle } from '../../../lib/provider.mjs'
export const dynamic = 'force-dynamic'
export function GET(req) {
  return safeHandle(req, env)
}
export function POST(req) {
  return safeHandle(req, env)
}
