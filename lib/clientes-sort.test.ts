import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareClientesByName } from './clientes-sort.ts'

test('ordena nomes ignorando espaços, acentos e caracteres invisíveis no início', () => {
  const clientes = [
    { nome: ' Thiago Ferreira' },
    { nome: '\u200BThiago' },
    { nome: 'Álvaro' },
    { nome: 'Adriana' },
  ]
  assert.deepEqual(clientes.sort(compareClientesByName).map((cliente) => cliente.nome), [
    'Adriana', 'Álvaro', '\u200BThiago', ' Thiago Ferreira',
  ])
})
