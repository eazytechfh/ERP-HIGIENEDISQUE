"use client"

import { safeAuditLogSupabase } from "@/lib/supabase/audit-log-repo"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { buildClienteIdentitySearchFilter, buildLocalAddressSearchFilter } from "./clientes-search"
import { compareClientesByName } from "@/lib/clientes-sort"
import { clearClientesFirstPageCache } from "@/lib/clientes-list-cache"
import { assertPermissionSupabase } from "@/lib/supabase/profiles-repo"
import { mapClienteLocalFromDb, mapClienteLocalToDb, type ClienteLocalData } from "@/lib/cliente-local"

export type ClienteLocalInput = ClienteLocalData

export type ClienteContatoInput = {
  id?: string
  nome: string
  cargo: string
  telefone: string
  email: string
  principal: boolean
}

export type ClienteArquivoInput = {
  id?: string
  nome: string
  mimeType: string
  conteudoBase64: string
  criadoEm: string
  tamanho?: number
  origem?: string
  contratoId?: string
  storageBucket?: string
  storagePath?: string
}

export type ClienteInput = {
  id?: string
  tipoCliente: "pf" | "pj"
  nome: string
  nomeFantasia: string
  telefone: string
  email: string
  status: "Ativo" | "Inativo" | "Suspenso"
  cpf: string
  cnpj: string
  inscricaoEstadual: string
  inscricaoMunicipal: string
  locais: ClienteLocalInput[]
  contatos: ClienteContatoInput[]
  canalPreferencial: string
  horariosContato: string
  notifAgendamentos: boolean
  notifLembretes: boolean
  notifCertificados: boolean
  notifCobrancas: boolean
  horariosAtendimento: string
  autorizacaoPrevia: boolean
  epiEspecifico: boolean
  possuiPets: boolean
  observacoesOperacionais: string
  possuiContrato: boolean
  tipoContrato: string
  dataInicioContrato: string
  dataFimContrato: string
  situacaoContrato: string
  observacoesInternas: string
  arquivos: ClienteArquivoInput[]
}

function emptyArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}

function mapDbToCliente(row: any): ClienteInput {
  return {
    id: String(row.id),
    tipoCliente: row.tipo_cliente === "pj" ? "pj" : "pf",
    nome: row.nome || "",
    nomeFantasia: row.nome_fantasia || "",
    telefone: row.telefone || "",
    email: row.email || "",
    status: (row.status || "Ativo") as ClienteInput["status"],
    cpf: row.cpf || "",
    cnpj: row.cnpj || "",
    inscricaoEstadual: row.inscricao_estadual || "",
    inscricaoMunicipal: row.inscricao_municipal || "",
    locais: emptyArray(row.cliente_locais).map((local: any) => mapClienteLocalFromDb(local)),
    contatos: emptyArray(row.cliente_contatos).map((c: any) => ({
      id: String(c.id),
      nome: c.nome || "",
      cargo: c.cargo || "",
      telefone: c.telefone || "",
      email: c.email || "",
      principal: Boolean(c.principal),
    })),
    canalPreferencial: row.canal_preferencial || "whatsapp",
    horariosContato: row.horarios_contato || "",
    notifAgendamentos: Boolean(row.notif_agendamentos ?? true),
    notifLembretes: Boolean(row.notif_lembretes ?? true),
    notifCertificados: Boolean(row.notif_certificados ?? false),
    notifCobrancas: Boolean(row.notif_cobrancas ?? true),
    horariosAtendimento: row.horarios_atendimento || "",
    autorizacaoPrevia: Boolean(row.autorizacao_previa ?? false),
    epiEspecifico: Boolean(row.epi_especifico ?? false),
    possuiPets: Boolean(row.possui_pets ?? false),
    observacoesOperacionais: row.observacoes_operacionais || "",
    possuiContrato: Boolean(row.possui_contrato ?? false),
    tipoContrato: row.tipo_contrato || "",
    dataInicioContrato: row.data_inicio_contrato || "",
    dataFimContrato: row.data_fim_contrato || "",
    situacaoContrato: row.situacao_contrato || "",
    observacoesInternas: row.observacoes_internas || "",
    arquivos: emptyArray(row.cliente_arquivos).map((a: any) => ({
      id: String(a.id),
      nome: a.nome || "",
      mimeType: a.mime_type || "application/octet-stream",
      conteudoBase64: "",
      criadoEm: a.criado_em || a.created_at || new Date().toISOString(),
      tamanho: typeof a.tamanho === "number" ? a.tamanho : undefined,
      origem: a.origem || "arquivo",
      contratoId: a.contrato_id || undefined,
      storageBucket: a.storage_bucket || undefined,
      storagePath: a.storage_path || undefined,
    })),
  }
}

function mapClienteToDb(cliente: ClienteInput) {
  return {
    id: cliente.id,
    tipo_cliente: cliente.tipoCliente,
    nome: cliente.nome,
    nome_fantasia: cliente.nomeFantasia || null,
    telefone: cliente.telefone || null,
    email: cliente.email || null,
    status: cliente.status,
    cpf: cliente.cpf || null,
    cnpj: cliente.cnpj || null,
    inscricao_estadual: cliente.inscricaoEstadual || null,
    inscricao_municipal: cliente.inscricaoMunicipal || null,
    canal_preferencial: cliente.canalPreferencial || null,
    horarios_contato: cliente.horariosContato || null,
    notif_agendamentos: Boolean(cliente.notifAgendamentos),
    notif_lembretes: Boolean(cliente.notifLembretes),
    notif_certificados: Boolean(cliente.notifCertificados),
    notif_cobrancas: Boolean(cliente.notifCobrancas),
    horarios_atendimento: cliente.horariosAtendimento || null,
    autorizacao_previa: Boolean(cliente.autorizacaoPrevia),
    epi_especifico: Boolean(cliente.epiEspecifico),
    possui_pets: Boolean(cliente.possuiPets),
    observacoes_operacionais: cliente.observacoesOperacionais || null,
    possui_contrato: Boolean(cliente.possuiContrato),
    tipo_contrato: cliente.tipoContrato || null,
    data_inicio_contrato: cliente.dataInicioContrato || null,
    data_fim_contrato: cliente.dataFimContrato || null,
    situacao_contrato: cliente.situacaoContrato || null,
    observacoes_internas: cliente.observacoesInternas || null,
    deleted_at: null,
  }
}

// Colunas mínimas para seletores (Serviços, Histórico) — não inclui campos longos desnecessários
export const CLIENTE_COLUMNS_SELETOR = "id,nome,nome_fantasia,telefone,email,cpf,cnpj,tipo_cliente,created_at,updated_at"
export const CLIENTE_COLUMNS_LISTA = "id,tipo_cliente,nome,nome_fantasia,telefone,email,status,cpf,cnpj,possui_contrato,data_inicio_contrato,data_fim_contrato,situacao_contrato,created_at,updated_at"

// Colunas mínimas para verificação de duplicatas — só o que é comparado
export const CLIENTE_COLUMNS_DUPLICATAS = "id,nome,telefone,email,cpf,cnpj"

export type ListClientesParams = {
  page?: number
  pageSize?: number
  search?: string
  searchField?: "todos" | "nome" | "telefone" | "email" | "cpf_cnpj" | "endereco" | "contrato"
  sort?: "nome_asc" | "created_desc" | "updated_desc" | "created_asc" | "updated_asc"
  status?: string
  nomeOnly?: boolean
  columns?: string
}

export type ListClientesResult = {
  data: ClienteInput[]
  count: number
}

export async function listClientesPaginaSupabase(
  page: number,
  status = "todos",
  sort: NonNullable<ListClientesParams["sort"]> = "nome_asc",
  columns = CLIENTE_COLUMNS_LISTA,
): Promise<ClienteInput[]> {
  let query = getSupabaseBrowserClient().from("clientes")
    .select(columns)
    .is("deleted_at", null)
  if (status !== "todos") query = query.eq("status", status)
  const from = (Math.max(1, page) - 1) * 20
  const sortColumn = sort.startsWith("created_") ? "created_at" : sort.startsWith("updated_") ? "updated_at" : "nome"
  const ascending = sort.endsWith("_asc")
  const { data, error } = await query
    .order(sortColumn, { ascending })
    .order("id", { ascending })
    .range(from, from + 19)
  if (error) throw new Error(error.message || JSON.stringify(error))
  return (data || []).map(mapDbToCliente)
}

export async function countClientesSupabase(status = "todos"): Promise<number> {
  let query = getSupabaseBrowserClient().from("clientes")
    .select("id", { count: "exact", head: true })
    .is("deleted_at", null)
  if (status !== "todos") query = query.eq("status", status)
  const { count, error } = await query
  if (error) throw new Error(error.message || JSON.stringify(error))
  return count ?? 0
}

export async function listClientesCompletosSupabase(ids: string[]): Promise<ClienteInput[]> {
  if (ids.length === 0) return []
  const { data, error } = await getSupabaseBrowserClient().from("clientes")
    .select("*,cliente_locais(*),cliente_contatos(*),cliente_arquivos(*)")
    .in("id", ids)
    .is("deleted_at", null)
  if (error) throw new Error(error.message || JSON.stringify(error))
  const byId = new Map((data || []).map((row: any) => [String(row.id), mapDbToCliente(row)]))
  return ids.map((id) => byId.get(id)).filter((cliente): cliente is ClienteInput => Boolean(cliente))
}

export async function buscarClientesDocumentoSupabase(params: {
  page: number
  pageSize: number
  search: string
  sort: NonNullable<ListClientesParams["sort"]>
  columns?: string
}): Promise<{ data: ClienteInput[]; hasMore: boolean }> {
  const term = params.search.trim().replace(/[%_]/g, "\\$&")
  const sortColumn = params.sort.startsWith("created_") ? "created_at" : params.sort.startsWith("updated_") ? "updated_at" : "nome"
  const ascending = params.sort.endsWith("_asc")
  const from = (Math.max(1, params.page) - 1) * params.pageSize
  const { data, error } = await getSupabaseBrowserClient().from("clientes")
    .select(params.columns ?? CLIENTE_COLUMNS_SELETOR)
    .is("deleted_at", null)
    .or(`cpf.ilike.%${term}%,cnpj.ilike.%${term}%`)
    .order(sortColumn, { ascending })
    .order("id", { ascending })
    .range(from, from + params.pageSize)
  if (error) throw new Error(error.message || JSON.stringify(error))
  const rows = data || []
  return { data: rows.slice(0, params.pageSize).map(mapDbToCliente), hasMore: rows.length > params.pageSize }
}

export async function listClientesSupabase(params?: ListClientesParams): Promise<ListClientesResult> {
  const page = params?.page ?? 1
  const pageSize = params?.pageSize ?? 20
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1
  const supabase = getSupabaseBrowserClient()
  const selectColumns = params?.columns ?? "*"
  const search = params?.search?.trim() || ""
  const sort = params?.sort ?? "nome_asc"
  const sortColumn = sort.startsWith("created_") ? "created_at" : sort.startsWith("updated_") ? "updated_at" : "nome"
  const sortAscending = sort.endsWith("_asc")
  const mapRows = (rows: unknown[]) => rows.map((row) => mapDbToCliente({
    ...(row as Record<string, unknown>),
    cliente_locais: [],
    cliente_contatos: [],
    cliente_arquivos: [],
  }))

  if (search) {
    const searchField = params?.searchField ?? "todos"
    if (["nome", "telefone", "email", "cpf_cnpj"].includes(searchField)) {
      const escapedTerm = search.replace(/[%_]/g, "\\$&")
      let query = supabase.from("clientes").select(selectColumns, { count: "exact" }).is("deleted_at", null)
      if (searchField === "nome") query = query.or(`nome.ilike.%${escapedTerm}%,nome_fantasia.ilike.%${escapedTerm}%`)
      if (searchField === "telefone") query = query.ilike("telefone", `%${escapedTerm}%`)
      if (searchField === "email") query = query.ilike("email", `%${escapedTerm}%`)
      if (searchField === "cpf_cnpj") query = query.or(`cpf.ilike.%${escapedTerm}%,cnpj.ilike.%${escapedTerm}%`)
      if (params?.status && params.status !== "todos") query = query.eq("status", params.status)
      const { data, error, count } = await query.order(sortColumn, { ascending: sortAscending }).order("id", { ascending: sortAscending }).range(from, to)
      if (error) throw new Error(error.message || JSON.stringify(error))
      return { data: mapRows(data || []), count: count ?? 0 }
    }

    // Identidade vem antes de endereço. Isso impede que "paulo" encontre toda a
    // cidade de São Paulo antes de clientes cujo nome realmente contém Paulo.
    if (searchField === "todos") {
      let identityQuery = supabase.from("clientes").select(selectColumns, { count: "exact" })
        .is("deleted_at", null).or(buildClienteIdentitySearchFilter(search))
      if (params?.status && params.status !== "todos") identityQuery = identityQuery.eq("status", params.status)
      const { data, error, count } = await identityQuery
        .order(sortColumn, { ascending: sortAscending })
        .order("id", { ascending: sortAscending })
        .range(from, to)
      if (error) throw new Error(error.message || JSON.stringify(error))
      if (count) return { data: mapRows(data || []), count }
    }

    // Endereço e número de contrato são alternativas quando nenhum dado de
    // identidade corresponde ao termo informado.
    const escapedTerm = search.replace(/[%_]/g, "\\$&")
    const { data: relatedPage, error: relatedError } = await supabase.rpc("search_clientes_por_vinculo", {
      p_search: escapedTerm,
      p_field: searchField,
      p_status: params?.status || "todos",
      p_sort: sort,
      p_page: page,
      p_page_size: pageSize,
    })
    if (!relatedError) {
      const ids = (relatedPage || []).map((row: any) => String(row.cliente_id))
      if (ids.length === 0) return { data: [], count: 0 }
      const { data: rows, error } = await supabase.from("clientes").select(selectColumns)
        .is("deleted_at", null).in("id", ids)
      if (error) throw new Error(error.message || JSON.stringify(error))
      const byId = new Map((rows || []).map((row: any) => [String(row.id), row]))
      return {
        data: mapRows(ids.map((id: string) => byId.get(id)).filter(Boolean)),
        count: Number(relatedPage[0].total_count) || 0,
      }
    }
    // Mantém a busca funcionando enquanto a migração ainda não foi aplicada.
    if (relatedError.code !== "PGRST202" && relatedError.code !== "42883") {
      throw new Error(relatedError.message || JSON.stringify(relatedError))
    }

    const fetchMatchingIds = async (table: "cliente_locais" | "contratos") => {
      const ids: string[] = []
      const batchSize = 500
      for (let start = 0; ; start += batchSize) {
        let query = supabase.from(table).select("id,cliente_id")
        query = table === "cliente_locais"
          ? query.or(buildLocalAddressSearchFilter(search))
          : query.is("deleted_at", null).ilike("numero", `%${escapedTerm}%`)
        const { data, error } = await query.order("id", { ascending: true }).range(start, start + batchSize - 1)
        if (error) throw new Error(error.message || JSON.stringify(error))
        ids.push(...(data || []).map((row: any) => String(row.cliente_id)).filter(Boolean))
        if (!data || data.length < batchSize) return ids
      }
    }
    const [localIds, contratoIds] = await Promise.all([
      searchField === "contrato" ? Promise.resolve([]) : fetchMatchingIds("cliente_locais"),
      searchField === "endereco" ? Promise.resolve([]) : fetchMatchingIds("contratos"),
    ])
    const fallbackIds = [...new Set([...localIds, ...contratoIds])]
    if (fallbackIds.length === 0) return { data: [], count: 0 }
    const fallbackRows: Record<string, any>[] = []
    for (let start = 0; start < fallbackIds.length; start += 100) {
      let query = supabase.from("clientes").select(selectColumns).is("deleted_at", null)
        .in("id", fallbackIds.slice(start, start + 100))
      if (params?.status && params.status !== "todos") query = query.eq("status", params.status)
      const { data, error } = await query
      if (error) throw new Error(error.message || JSON.stringify(error))
      fallbackRows.push(...(data || []))
    }
    fallbackRows.sort((a, b) => {
      if (sort === "nome_asc") return compareClientesByName({ nome: String(a.nome || "") }, { nome: String(b.nome || "") }) || String(a.id).localeCompare(String(b.id))
      const comparison = String(a[sortColumn] || "").localeCompare(String(b[sortColumn] || ""))
      return (sortAscending ? comparison : -comparison) || String(a.id).localeCompare(String(b.id))
    })
    return { data: mapRows(fallbackRows.slice(from, to + 1)), count: fallbackRows.length }
  }

  let query = supabase
    .from("clientes")
    .select(selectColumns, { count: "exact" })
    .is("deleted_at", null)
    .order(sortColumn, { ascending: sortAscending })
    .order("id", { ascending: sortAscending })
    .range(from, to)
  if (params?.status && params.status !== "todos") query = query.eq("status", params.status)

  const { data, error, count } = await query
  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  return { data: mapRows(data || []), count: count ?? 0 }
}

export type ClientesMetricas = {
  totalAtivos: number
  totalAVencer: number
  totalVencidos: number
  total: number
}

export async function getClientesMetricasSupabase(): Promise<ClientesMetricas> {
  const supabase = getSupabaseBrowserClient()
  const { data, error } = await supabase.rpc("get_clientes_metricas")
  if (error) throw new Error(error.message)
  return data as ClientesMetricas
}

export type ClienteContratoAVencer = {
  id: string
  nome: string
  dataFimContrato: string
}

export async function listClientesContratoAVencerSupabase(): Promise<ClienteContratoAVencer[]> {
  const supabase = getSupabaseBrowserClient()
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const em30Dias = new Date(hoje)
  em30Dias.setDate(hoje.getDate() + 30)

  const { data, error } = await supabase
    .from("clientes")
    .select("id, nome, data_fim_contrato")
    .is("deleted_at", null)
    .eq("status", "Ativo")
    .eq("possui_contrato", true)
    .gte("data_fim_contrato", hoje.toISOString().split("T")[0])
    .lte("data_fim_contrato", em30Dias.toISOString().split("T")[0])
    .order("data_fim_contrato", { ascending: true })
    .limit(50)

  if (error) throw new Error((error as any).message || JSON.stringify(error))
  return (data || []).map((row: any) => ({
    id: String(row.id),
    nome: row.nome || "",
    dataFimContrato: row.data_fim_contrato || "",
  }))
}

export async function getClienteSupabase(clienteId: string): Promise<ClienteInput> {
  const supabase = getSupabaseBrowserClient()
  const { data, error } = await supabase
    .from("clientes")
    .select(`*, cliente_locais(*), cliente_contatos(*), cliente_arquivos(*)`)
    .eq("id", clienteId)
    .single()

  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  return mapDbToCliente(data)
}

export async function upsertClienteSupabase(input: ClienteInput): Promise<ClienteInput> {
  const isEditing = Boolean(input.id)
  await assertPermissionSupabase(
    isEditing ? "clientes.edit" : "clientes.create",
    "Voce nao possui permissao para salvar clientes.",
  )

  const supabase = getSupabaseBrowserClient()

  const payload = mapClienteToDb(input)
  const { data: saved, error: saveError } = await supabase
    .from("clientes")
    .upsert(payload)
    .select("id")
    .single()

  if (saveError) throw saveError

  const clienteId = String(saved.id)

  const { error: delLocaisError } = await supabase.from("cliente_locais").delete().eq("cliente_id", clienteId)
  if (delLocaisError) throw delLocaisError

  const { error: delContatosError } = await supabase.from("cliente_contatos").delete().eq("cliente_id", clienteId)
  if (delContatosError) throw delContatosError

  const { error: delArquivosError } = await supabase.from("cliente_arquivos").delete().eq("cliente_id", clienteId)
  if (delArquivosError) throw delArquivosError

  const locaisRows = emptyArray(input.locais).map((l) => ({
    cliente_id: clienteId,
    ...mapClienteLocalToDb(l),
  }))

  if (locaisRows.length > 0) {
    const { error } = await supabase.from("cliente_locais").insert(locaisRows)
    if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  }

  const contatosRows = emptyArray(input.contatos).map((c) => ({
    cliente_id: clienteId,
    nome: c.nome || null,
    cargo: c.cargo || null,
    telefone: c.telefone || null,
    email: c.email || null,
    principal: Boolean(c.principal),
  }))

  if (contatosRows.length > 0) {
    const { error } = await supabase.from("cliente_contatos").insert(contatosRows)
    if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  }

  const arquivosRows = emptyArray(input.arquivos).map((a) => ({
    cliente_id: clienteId,
    nome: a.nome,
    mime_type: a.mimeType || null,
    storage_bucket: null,
    storage_path: null,
    tamanho: a.tamanho ?? null,
    origem: a.origem || null,
    contrato_id: a.contratoId || null,
    criado_em: a.criadoEm || new Date().toISOString(),
  }))

  if (arquivosRows.length > 0) {
    const { error } = await supabase.from("cliente_arquivos").insert(arquivosRows)
    if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  }

  const { data: full, error: fullError } = await supabase
    .from("clientes")
    .select(`
      *,
      cliente_locais(*),
      cliente_contatos(*),
      cliente_arquivos(*)
    `)
    .eq("id", clienteId)
    .single()

  if (fullError) throw fullError
  const cliente = mapDbToCliente(full)

  await safeAuditLogSupabase({
    action: isEditing ? "update" : "create",
    entity: "cliente",
    entityId: clienteId,
    entityLabel: cliente.nome,
    description: isEditing ? "Cliente atualizado no sistema." : "Novo cliente cadastrado no sistema.",
    metadata: {
      status: cliente.status,
      tipoCliente: cliente.tipoCliente,
    },
  })

  clearClientesFirstPageCache()
  return cliente
}

export async function deleteClienteSupabase(clienteId: string): Promise<void> {
  await assertPermissionSupabase("clientes.delete", "Voce nao possui permissao para excluir clientes.")

  const supabase = getSupabaseBrowserClient()
  const { error } = await supabase.rpc("soft_delete_cliente", { p_cliente_id: clienteId })

  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))

  clearClientesFirstPageCache()

  await safeAuditLogSupabase({
    action: "delete",
    entity: "cliente",
    entityId: clienteId,
    entityLabel: clienteId,
    description: "Cliente removido do sistema.",
  })
}
