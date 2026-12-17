import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clearClientesFirstPageCache, readClientesFirstPageCache, writeClientesFirstPageCache } from './clientes-list-cache.ts'

test('cache da primeira página é isolado por usuário e pode ser invalidado', () => {
  const values = new Map<string, string>()
  const storage = {
    get length() { return values.size },
    key(index: number) { return [...values.keys()][index] ?? null },
    getItem(key: string) { return values.get(key) ?? null },
    setItem(key: string, value: string) { values.set(key, value) },
    removeItem(key: string) { values.delete(key) },
  }
  const previousWindow = globalThis.window
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { sessionStorage: storage } })
  try {
    writeClientesFirstPageCache('usuario-a', { rows: [], count: 12000, savedAt: Date.now() })
    assert.equal(readClientesFirstPageCache('usuario-a')?.count, 12000)
    assert.equal(readClientesFirstPageCache('usuario-b'), null)
    assert.equal(readClientesFirstPageCache('usuario-a', 'created_desc'), null)
    writeClientesFirstPageCache('usuario-a', { rows: [], count: 12000, savedAt: Date.now() - 31 * 60 * 1000 }, 'created_desc')
    assert.equal(readClientesFirstPageCache('usuario-a', 'created_desc'), null)
    clearClientesFirstPageCache()
    assert.equal(readClientesFirstPageCache('usuario-a'), null)
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow })
  }
})
