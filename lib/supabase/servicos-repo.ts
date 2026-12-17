"use client"

import { hasPermission } from "@/lib/access-control"
import { safeAuditLogSupabase } from "@/lib/supabase/audit-log-repo"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { assertPermissionSupabase, getCurrentUserAccessProfileSupabase } from "@/lib/supabase/profiles-repo"
import { buildServicosListQuery, type ServicosListFilters } from "@/lib/servicos-list-query"

export type ServicoSupabaseItem = {
  id: string
  createdAt: string
  updatedAt: string
  osNumber: string
  clienteId: string
  cliente: string
  servico: string
  tipo: string
  local: string
  data: string
  horario: string
  tecnico: string
  status: "agendado" | "em_execucao" | "executado" | "cancelado"
  osStatus: string
  osAssinada: boolean
  baixaObservacao: string
  osFingerprint: string
  osDocumentoHtml: string
  osFormData: Record<string, unknown> | null
  responsavelBaixa: string
  osAssinadaNome: string
  osAssinadaMimeType: string
  osAssinadaStorageBucket: string
  osAssinadaStoragePath: string
  osAssinadaTamanho: number
  cobrancaModo: "contrato" | "adicional" | "avulso"
  contratoId: string
  contratoItemId: string
  valorCobranca: number
  formaPagamento: string
  tipoDocumentoCobranca: string
  motivoAdicional: string
  cobrancaAprovada: boolean
}

export type ServicoSupabaseInput = {
  id?: string
  osNumber: string
  clienteId: string
  cliente: string
  servico: string
  tipo: string
  local: string
  data: string
  horario: string
  tecnico: string
  status: "agendado" | "em_execucao" | "executado" | "cancelado"
  osStatus: string
  osAssinada?: boolean
  baixaObservacao?: string
  osFingerprint?: string
  osDocumentoHtml?: string
  osFormData?: Record<string, unknown> | null
  responsavelBaixa?: string
  osAssinadaNome?: string
  osAssinadaMimeType?: string
  osAssinadaStorageBucket?: string
  osAssinadaStoragePath?: string
  osAssinadaTamanho?: number
  cobrancaModo?: "contrato" | "adicional" | "avulso"
  contratoId?: string
  contratoItemId?: string
  valorCobranca?: number
  formaPagamento?: string
  tipoDocumentoCobranca?: string
  motivoAdicional?: string
  cobrancaAprovada?: boolean
}

function mapDbToServico(row: any): ServicoSupabaseItem {
  return {
    id: String(row.id),
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || "",
    osNumber: row.os_number || "",
    clienteId: row.cliente_id ? String(row.cliente_id) : "",
    cliente: row.cliente || "",
    servico: row.servico || "",
    tipo: row.tipo || "",
    local: row.local || "",
    data: row.data || "",
    horario: row.horario || "",
    tecnico: row.tecnico || "",
    status: row.status || "agendado",
    osStatus: row.os_status || "",
    osAssinada: Boolean(row.os_assinada ?? false),
    baixaObservacao: row.baixa_observacao || "",
    osFingerprint: row.os_fingerprint || "",
    osDocumentoHtml: row.os_documento_html || "",
    osFormData: row.os_form_data && typeof row.os_form_data === "object" ? row.os_form_data : null,
    responsavelBaixa: row.responsavel_baixa || "",
    osAssinadaNome: row.os_assinada_nome || "",
    osAssinadaMimeType: row.os_assinada_mime_type || "",
    osAssinadaStorageBucket: row.os_assinada_storage_bucket || "",
    osAssinadaStoragePath: row.os_assinada_storage_path || "",
    osAssinadaTamanho: typeof row.os_assinada_tamanho === "number" ? row.os_assinada_tamanho : Number(row.os_assinada_tamanho) || 0,
    cobrancaModo: row.cobranca_modo === "adicional" || row.cobranca_modo === "avulso" ? row.cobranca_modo : "contrato",
    contratoId: row.contrato_id ? String(row.contrato_id) : "",
    contratoItemId: row.contrato_item_id ? String(row.contrato_item_id) : "",
    valorCobranca: typeof row.valor_cobranca === "number" ? row.valor_cobranca : Number(row.valor_cobranca) || 0,
    formaPagamento: row.forma_pagamento || "",
    tipoDocumentoCobranca: row.tipo_documento_cobranca || "",
    motivoAdicional: row.motivo_adicional || "",
    cobrancaAprovada: Boolean(row.cobranca_aprovada ?? false),
  }
}

function mapServicoToDb(input: ServicoSupabaseInput) {
  return {
    id: input.id || undefined,
    // Novas OS enviam null para o banco atribuir o numero junto com o insert.
    // Edicoes continuam preservando o numero existente.
    os_number: input.osNumber || null,
    cliente_id: input.clienteId || null,
    cliente: input.cliente,
    servico: input.servico,
    tipo: input.tipo || null,
    local: input.local,
    data: input.data,
    horario: input.horario,
    tecnico: input.tecnico || null,
    status: input.status,
    os_status: input.osStatus || null,
    os_assinada: Boolean(input.osAssinada),
    baixa_observacao: input.baixaObservacao || null,
    os_fingerprint: input.osFingerprint || null,
    os_documento_html: input.osDocumentoHtml || null,
    os_form_data: input.osFormData || null,
    responsavel_baixa: input.responsavelBaixa || null,
    os_assinada_nome: input.osAssinadaNome || null,
    os_assinada_mime_type: input.osAssinadaMimeType || null,
    os_assinada_storage_bucket: input.osAssinadaStorageBucket || null,
    os_assinada_storage_path: input.osAssinadaStoragePath || null,
    os_assinada_tamanho: input.osAssinadaTamanho ?? null,
    cobranca_modo: input.cobrancaModo || "contrato",
    contrato_id: input.contratoId || null,
    contrato_item_id: input.contratoItemId || null,
    valor_cobranca: input.valorCobranca ?? null,
    forma_pagamento: input.formaPagamento || null,
    tipo_documento_cobranca: input.tipoDocumentoCobranca || null,
    motivo_adicional: input.motivoAdicional || null,
    cobranca_aprovada: Boolean(input.cobrancaAprovada),
    deleted_at: null,
  }
}

function sanitizeFileName(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_")
}

// Colunas leves: exclui os_documento_html (pode ter vários KB por registro).
// Usar APENAS onde o documento HTML da OS não é necessário (ex: dashboard, agendados).
// Páginas que precisam imprimir/visualizar OS podem carregar o HTML sob demanda.
const SERVICO_COLUMNS_SEM_HTML = [
  "id", "created_at", "updated_at", "os_number", "cliente_id", "cliente", "servico", "tipo", "local", "data", "horario",
  "tecnico", "status", "os_status", "os_assinada", "baixa_observacao", "os_fingerprint",
  "responsavel_baixa", "os_assinada_nome", "os_assinada_mime_type", "os_assinada_storage_bucket",
  "os_assinada_storage_path", "os_assinada_tamanho", "cobranca_modo", "contrato_id",
  "contrato_item_id", "valor_cobranca", "forma_pagamento", "tipo_documento_cobranca",
  "motivo_adicional", "cobranca_aprovada", "os_form_data",
].join(",")

// Para dashboard e métricas: não carrega os_documento_html (campo pesado).
export async function listServicosSupabaseDashboard(): Promise<ServicoSupabaseItem[]> {
  const supabase = getSupabaseBrowserClient()
  const { data, error } = await supabase
    .from("servicos")
    .select(SERVICO_COLUMNS_SEM_HTML)
    .is("deleted_at", null)
    .order("data", { ascending: false })
    .limit(300)

  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  return (data || []).map(mapDbToServico)
}

// Para histórico e página de serviços: carrega tudo incluindo os_documento_html.
export async function listServicosPaginadosSupabase(filters: ServicosListFilters): Promise<{ items: ServicoSupabaseItem[]; count: number }> {
  const { data, error, count } = await buildServicosListQuery(getSupabaseBrowserClient(), filters)
  if (error) throw new Error(error.message || 'Não foi possível carregar os serviços.')
  return { items: (data || []).map(mapDbToServico), count: count ?? 0 }
}

export async function listServicosSupabase(): Promise<ServicoSupabaseItem[]> {
  const supabase = getSupabaseBrowserClient()
  const { data, error } = await supabase
    .from("servicos")
    .select("*")
    .is("deleted_at", null)
    .order("data", { ascending: false })
    .limit(300)

  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  return (data || []).map(mapDbToServico)
}

// O historico precisa incluir todas as OS, inclusive as anteriores ao limite da lista de servicos.
// O HTML e carregado apenas quando o usuario abre uma OS.
export async function listServicosHistoricoSupabase(): Promise<ServicoSupabaseItem[]> {
  const supabase = getSupabaseBrowserClient()
  const pageSize = 500
  const items: ServicoSupabaseItem[] = []

  for (let start = 0; ; start += pageSize) {
    const { data, error } = await supabase
      .from("servicos")
      .select(SERVICO_COLUMNS_SEM_HTML)
      .is("deleted_at", null)
      .order("data", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + pageSize - 1)

    if (error) throw new Error(error.message || "Nao foi possivel carregar o historico de servicos.")
    items.push(...(data || []).map(mapDbToServico))
    if (!data || data.length < pageSize) return items
  }
}

export async function getServicoDocumentoHtmlSupabase(id: string): Promise<string> {
  const { data, error } = await getSupabaseBrowserClient()
    .from("servicos")
    .select("os_documento_html")
    .eq("id", id)
    .is("deleted_at", null)
    .single()

  if (error) throw new Error(error.message || "Nao foi possivel carregar o documento da OS.")
  return data?.os_documento_html || ""
}

export async function upsertServicoSupabase(input: ServicoSupabaseInput): Promise<ServicoSupabaseItem> {
  const isEditing = Boolean(input.id)
  await assertPermissionSupabase(
    isEditing ? "servicos.edit" : "servicos.create",
    "Voce nao possui permissao para salvar servicos.",
  )

  const supabase = getSupabaseBrowserClient()
  const { data, error } = await supabase
    .from("servicos")
    .upsert(mapServicoToDb(input))
    .select("*")
    .single()

  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  const servico = mapDbToServico(data)

  await safeAuditLogSupabase({
    action: isEditing ? "update" : "create",
    entity: "servico",
    entityId: servico.id,
    entityLabel: servico.osNumber,
    description: isEditing ? "Servico/OS atualizado no sistema." : "Novo servico/OS cadastrado no sistema.",
    metadata: {
      cliente: servico.cliente,
      status: servico.status,
      osStatus: servico.osStatus,
    },
  })

  return servico
}

export async function deleteServicoSupabase(id: string): Promise<void> {
  await assertPermissionSupabase("servicos.delete", "Voce nao possui permissao para excluir servicos.")

  const supabase = getSupabaseBrowserClient()
  const { error } = await supabase
    .from("servicos")
    .delete()
    .eq("id", id)

  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))

  await safeAuditLogSupabase({
    action: "delete",
    entity: "servico",
    entityId: id,
    entityLabel: id,
    description: "Servico/OS excluido do sistema.",
  })
}

// ── Tipos de Serviço ────────────────────────────────────────────────────────

export type TipoServico = {
  id: string
  nome: string
  categoria: "pragas" | "reservatorio_potavel" | "outro"
  ativo: boolean
}

export async function listTiposServicoSupabase(): Promise<TipoServico[]> {
  const supabase = getSupabaseBrowserClient()
  const { data, error } = await supabase
    .from("tipos_servico")
    .select("id, nome, categoria, ativo")
    .eq("ativo", true)
    .order("nome", { ascending: true })
  if (error) throw new Error(error.message || JSON.stringify(error))
  return (data || []) as TipoServico[]
}

export async function upsertTipoServicoSupabase(input: {
  id?: string
  nome: string
  categoria: string
}): Promise<TipoServico> {
  await assertPermissionSupabase("servicos.edit", "Voce nao possui permissao para gerenciar tipos de servico.")
  const supabase = getSupabaseBrowserClient()
  const { data, error } = await supabase
    .from("tipos_servico")
    .upsert({ id: input.id, nome: input.nome.trim(), categoria: input.categoria, ativo: true })
    .select("id, nome, categoria, ativo")
    .single()
  if (error) throw new Error(error.message || JSON.stringify(error))
  return data as TipoServico
}

export async function deleteTipoServicoSupabase(id: string): Promise<void> {
  await assertPermissionSupabase("servicos.edit", "Voce nao possui permissao para excluir tipos de servico.")
  const supabase = getSupabaseBrowserClient()
  const { error } = await supabase
    .from("tipos_servico")
    .delete()
    .eq("id", id)
  if (error) throw new Error(error.message || JSON.stringify(error))
}

// ────────────────────────────────────────────────────────────────────────────

export async function uploadOSAssinadaServicoSupabase(input: {
  servicoId: string
  clienteId?: string
  arquivo: File
}): Promise<{
  nome: string
  mimeType: string
  storageBucket: string
  storagePath: string
  tamanho: number
}> {
  await assertPermissionSupabase("servicos.generate_os", "Voce nao possui permissao para gerar ou anexar OS.")

  const supabase = getSupabaseBrowserClient()
  const bucket = "os-documentos"
  const path = `${input.clienteId || "sem-cliente"}/${input.servicoId}/assinada-${Date.now()}-${sanitizeFileName(input.arquivo.name)}`

  const { error } = await supabase.storage.from(bucket).upload(path, input.arquivo, {
    upsert: false,
    contentType: input.arquivo.type || "application/octet-stream",
  })

  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))

  await safeAuditLogSupabase({
    action: "generate",
    entity: "servico_os",
    entityId: input.servicoId,
    entityLabel: input.arquivo.name,
    description: "OS assinada anexada ao servico.",
    metadata: {
      clienteId: input.clienteId || "",
      arquivo: input.arquivo.name,
    },
  })

  return {
    nome: input.arquivo.name,
    mimeType: input.arquivo.type || "application/octet-stream",
    storageBucket: bucket,
    storagePath: path,
    tamanho: Number(input.arquivo.size) || 0,
  }
}

export const OS_ASSINADA_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const

export function getNextOsStatusAfterRemovingSignedAttachment(
  statusAtual?: ServicoSupabaseItem["status"],
): string {
  if (statusAtual === "executado") return "entregue_tecnico"
  if (statusAtual === "cancelado") return "cancelada"
  return "gerada"
}

export async function getOSAssinadaArquivoUrl(storageBucket: string, storagePath: string): Promise<string> {
  const supabase = getSupabaseBrowserClient()
  const { data, error } = await supabase.storage.from(storageBucket).createSignedUrl(storagePath, 60)
  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  return data.signedUrl
}

export async function removeOSAssinadaServicoSupabase(input: {
  servicoId: string
  osNumber?: string
  clienteId?: string
  statusAtual?: ServicoSupabaseItem["status"]
  arquivoNome?: string
  storageBucket?: string
  storagePath?: string
}): Promise<ServicoSupabaseItem> {
  const profile = await getCurrentUserAccessProfileSupabase()
  if (!profile?.ativo) {
    throw new Error("Seu acesso ao sistema esta desativado.")
  }

  const canEdit = hasPermission(profile.permissions, "servicos.edit")
  const canDeleteFile =
    hasPermission(profile.permissions, "servicos.generate_os") ||
    hasPermission(profile.permissions, "servicos.delete")

  if (!canEdit || !canDeleteFile) {
    throw new Error("Voce nao possui permissao para excluir o anexo assinado da OS.")
  }

  const supabase = getSupabaseBrowserClient()
  const nextOsStatus = getNextOsStatusAfterRemovingSignedAttachment(input.statusAtual)

  const { data, error } = await supabase
    .from("servicos")
    .update({
      os_assinada: false,
      os_status: nextOsStatus,
      os_assinada_nome: null,
      os_assinada_mime_type: null,
      os_assinada_storage_bucket: null,
      os_assinada_storage_path: null,
      os_assinada_tamanho: null,
    })
    .eq("id", input.servicoId)
    .select("*")
    .single()

  if (error) throw new Error((error as any).message || (error as any).code || JSON.stringify(error))
  const servico = mapDbToServico(data)

  let storageRemoved = false
  let storageErrorMessage = ""
  if (input.storageBucket && input.storagePath) {
    const { error: storageError } = await supabase.storage
      .from(input.storageBucket)
      .remove([input.storagePath])
    if (storageError) {
      storageErrorMessage = (storageError as any).message || (storageError as any).code || JSON.stringify(storageError)
      console.error("Anexo desvinculado no banco, mas falhou ao remover do storage:", storageError)
    } else {
      storageRemoved = true
    }
  }

  await safeAuditLogSupabase({
    action: "delete",
    entity: "servico_os",
    entityId: servico.id,
    entityLabel: input.arquivoNome || servico.osNumber || servico.id,
    description: "Anexo assinado removido da OS.",
    metadata: {
      osNumber: input.osNumber || servico.osNumber,
      clienteId: input.clienteId || servico.clienteId,
      arquivo: input.arquivoNome || "",
      storageBucket: input.storageBucket || "",
      storagePath: input.storagePath || "",
      storageRemoved,
      ...(storageErrorMessage ? { storageError: storageErrorMessage } : {}),
      nextOsStatus,
    },
  })

  return servico
}

export async function attachOrReplaceOSAssinadaServicoSupabase(input: {
  servicoId: string
  osNumber?: string
  clienteId?: string
  arquivo: File
  previousStorageBucket?: string
  previousStoragePath?: string
  previousArquivoNome?: string
}): Promise<ServicoSupabaseItem> {
  await assertPermissionSupabase("servicos.edit", "Voce nao possui permissao para atualizar o anexo assinado da OS.")
  await assertPermissionSupabase("servicos.generate_os", "Voce nao possui permissao para anexar OS assinada.")

  if (!OS_ASSINADA_ALLOWED_MIME_TYPES.includes(input.arquivo.type as (typeof OS_ASSINADA_ALLOWED_MIME_TYPES)[number])) {
    throw new Error("Formato invalido. Envie um arquivo PDF, JPG ou PNG.")
  }

  const supabase = getSupabaseBrowserClient()
  const bucket = "os-documentos"
  const path = `${input.clienteId || "sem-cliente"}/${input.servicoId}/assinada-${Date.now()}-${sanitizeFileName(input.arquivo.name)}`

  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, input.arquivo, {
    upsert: false,
    contentType: input.arquivo.type || "application/octet-stream",
  })

  if (uploadError) {
    throw new Error((uploadError as any).message || (uploadError as any).code || JSON.stringify(uploadError))
  }

  const { data, error: updateError } = await supabase
    .from("servicos")
    .update({
      os_assinada: true,
      os_status: "assinada_digitalizada",
      os_assinada_nome: input.arquivo.name,
      os_assinada_mime_type: input.arquivo.type || "application/octet-stream",
      os_assinada_storage_bucket: bucket,
      os_assinada_storage_path: path,
      os_assinada_tamanho: Number(input.arquivo.size) || 0,
    })
    .eq("id", input.servicoId)
    .select("*")
    .single()

  if (updateError) {
    await supabase.storage.from(bucket).remove([path]).catch(() => undefined)
    throw new Error((updateError as any).message || (updateError as any).code || JSON.stringify(updateError))
  }

  const servico = mapDbToServico(data)
  const isReplacement = Boolean(input.previousStorageBucket && input.previousStoragePath)

  let previousStorageRemoved = false
  if (
    isReplacement &&
    input.previousStorageBucket &&
    input.previousStoragePath &&
    (input.previousStorageBucket !== bucket || input.previousStoragePath !== path)
  ) {
    const { error: removeOldError } = await supabase.storage
      .from(input.previousStorageBucket)
      .remove([input.previousStoragePath])
    if (removeOldError) {
      console.error("Novo anexo salvo, mas falhou ao remover arquivo anterior do storage:", removeOldError)
    } else {
      previousStorageRemoved = true
    }
  }

  await safeAuditLogSupabase({
    action: isReplacement ? "update" : "generate",
    entity: "servico_os",
    entityId: servico.id,
    entityLabel: input.arquivo.name,
    description: isReplacement ? "Anexo assinado da OS substituido." : "OS assinada anexada ao servico.",
    metadata: {
      osNumber: input.osNumber || servico.osNumber,
      clienteId: input.clienteId || servico.clienteId,
      arquivo: input.arquivo.name,
      ...(isReplacement
        ? {
            previousArquivo: input.previousArquivoNome || "",
            previousStoragePath: input.previousStoragePath || "",
            previousStorageRemoved,
          }
        : {}),
    },
  })

  return servico
}
