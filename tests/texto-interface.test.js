const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")

test("textos da interface nao contem caracteres corrompidos", () => {
  const servicos = fs.readFileSync("app/dashboard/servicos/page.tsx", "utf8")
  const clientes = fs.readFileSync("app/dashboard/clientes/page.tsx", "utf8")
  for (const texto of ["servi?o(s)", "P?gina", "p?gina", "Pr?xima"]) assert.equal(servicos.includes(texto), false, texto)
  for (const texto of ["permiss?es", "a??o", "n?o"]) assert.equal(clientes.includes(texto), false, texto)
})
