import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildServicosListQuery } from './servicos-list-query.ts'

test('pesquisa antes de paginar e aplica todos os filtros no banco', () => {
  const calls: unknown[][] = []
  const query: any = {}
  for (const method of ['select', 'is', 'or', 'eq', 'gte', 'lte', 'order', 'range']) {
    query[method] = (...args: unknown[]) => { calls.push([method, ...args]); return query }
  }
  buildServicosListQuery({ from: () => query }, { search: '566', status: 'concluido', assinatura: 'assinadas', inicio: '2026-01-01', fim: '2026-12-31', page: 2, pageSize: 25 })
  assert.ok(calls.some(([method, value]) => method === 'or' && String(value).includes('os_number.ilike."%566%"')))
  assert.ok(calls.some(([method, field, value]) => method === 'eq' && field === 'status' && value === 'executado'))
  assert.ok(calls.some(([method, field, value]) => method === 'eq' && field === 'os_assinada' && value === true))
  assert.ok(calls.some(([method, first, last]) => method === 'range' && first === 25 && last === 49))
  assert.ok(calls.some(([method, field]) => method === 'order' && field === 'id'))
})
