export function normalizeClienteSortName(value: string): string {
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
}

export function compareClientesByName(a: { nome: string }, b: { nome: string }): number {
  return normalizeClienteSortName(a.nome).localeCompare(normalizeClienteSortName(b.nome), "pt-BR", { sensitivity: "base" })
}
