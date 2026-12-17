import type { ClienteInput } from "@/lib/supabase/clientes-repo"

const CACHE_PREFIX = "erp-clientes-lista-v1:"
const MAX_AGE_MS = 30 * 60 * 1000

export type ClientesFirstPageCache = {
  rows: ClienteInput[]
  count: number | null
  savedAt: number
}

export function readClientesFirstPageCache(userId: string, variant = "nome_asc"): ClientesFirstPageCache | null {
  if (!userId || typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(`${CACHE_PREFIX}${userId}:${variant}`)
    if (!raw) return null
    const value = JSON.parse(raw) as ClientesFirstPageCache
    if (!Array.isArray(value.rows) || typeof value.savedAt !== "number" || Date.now() - value.savedAt > MAX_AGE_MS) return null
    return value
  } catch {
    return null
  }
}

export function writeClientesFirstPageCache(userId: string, value: ClientesFirstPageCache, variant = "nome_asc"): void {
  if (!userId || typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(`${CACHE_PREFIX}${userId}:${variant}`, JSON.stringify(value))
  } catch {
    // O cache é opcional; a consulta ao banco continua funcionando.
  }
}

export function clearClientesFirstPageCache(): void {
  if (typeof window === "undefined") return
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = window.sessionStorage.key(i)
      if (key?.startsWith(CACHE_PREFIX)) window.sessionStorage.removeItem(key)
    }
  } catch {
    // A limpeza da sessão não deve impedir logout ou gravações.
  }
}
