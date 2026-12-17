"use client"

import React from "react"
import { useAccess } from "@/components/access-provider"

import { ErpHeader } from "@/components/erp-header"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { 
  Search, 
  ArrowRight, 
  FileText, 
  Upload, 
  X, 
  CheckCircle, 
  MapPin, 
  Calendar, 
  DollarSign,
  Shield,
  Paperclip,
  Plus,
  Trash2,
  AlertTriangle,
  ClipboardList,
  User,
  Clock,
  Truck,
  Printer,
  Eye,
  Award,
  Settings,
  Receipt,
  Pencil
} from 'lucide-react'
import { OSHeaderCard, type OSStatus } from "@/components/os-generation/os-header-card"
import { VetoresForm, type DadosTecnicosVetores, type PragaAlvo } from "@/components/os-generation/vetores-form"
import { DOCUMENTO_PRAGA_LABELS } from "@/components/os-generation/pragas-vetores"
import { LimpezaForm, type DadosTecnicosLimpeza } from "@/components/os-generation/limpeza-form"
import { DesentupimentoForm, type DadosTecnicosDesentupimento } from "@/components/os-generation/desentupimento-form"
import { preencherDadosDesentupimento } from "@/components/os-generation/desentupimento-defaults"
import { classificarTipoOS, servicoSemGarantia } from "@/components/os-generation/tipo-os"
import { RESPONSAVEL_TECNICA_NOME, RESPONSAVEL_TECNICA_REGISTRO } from "@/components/os-generation/responsavel-tecnica"
import { PdfPreviewMock, type TipoOS } from "@/components/os-generation/pdf-preview-mock"
import type { CertificadoGarantiaData } from "@/components/os-generation/certificado-garantia"
import { buildPrintDocument, hasSavedCertificateHtml, isOutdatedOSTemplateError, openCertificatePrintWindow, openPrintDocument, openPrintWindow, splitSavedOSDocumentHtml } from "@/components/os-generation/print-utils"
import type { ConsumoItem, ItemEstoque } from "@/components/os-generation/consumo-estoque-card"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { buscarClientesDocumentoSupabase, CLIENTE_COLUMNS_SELETOR, countClientesSupabase, getClienteSupabase, listClientesPaginaSupabase, listClientesSupabase, type ClienteInput } from "@/lib/supabase/clientes-repo"
import { readClientesFirstPageCache, writeClientesFirstPageCache } from "@/lib/clientes-list-cache"
import { buildLocaisPorCliente, mapClienteToServicoView } from "@/lib/supabase/clientes-view"
import { setFlowServicos, toIsoDate, type FlowServico } from "@/lib/flow-store"
import { formatDateOnlyBR, parseDateOnlyLocal } from "@/lib/date-only"
import { listContratosSupabase } from "@/lib/supabase/contratos-repo"
import { listEquipeMembrosSupabase, type EquipeMembroInput } from "@/lib/supabase/equipe-repo"
import { cancelLancamentoServicoSupabase, cancelReceitaProgramadaServicoSupabase, listFinanceiroCategoriasSupabase, type FinanceiroCategoriaItem, upsertReceitaServicoSupabase } from "@/lib/supabase/financeiro-repo"
import { listProdutosSupabase } from "@/lib/supabase/estoque-repo"
import { MAX_PARCELAS, MAX_PARCELAS_CARTAO, isFormaCartao } from "@/lib/financeiro-calculos"
import { listServicosSupabase, listServicosPaginadosSupabase, upsertServicoSupabase, deleteServicoSupabase, uploadOSAssinadaServicoSupabase, listTiposServicoSupabase, upsertTipoServicoSupabase, deleteTipoServicoSupabase, type ServicoSupabaseItem, type TipoServico } from "@/lib/supabase/servicos-repo"
import { deleteServicoRascunhoSupabase, listServicosRascunhosSupabase, upsertServicoRascunhoSupabase, type ServicoRascunho } from "@/lib/supabase/servicos-rascunhos-repo"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { listVeiculosSupabase } from "@/lib/supabase/veiculos-repo"
import { extrairGarantiasServicos, type GarantiaServicoItem, type SituacaoGarantia } from "@/lib/garantias-servicos"
import { TIPOS_AMBIENTE_CLIENTE } from "@/lib/cadastro-options"
import { resolveClientActivity } from "@/lib/os-client-activity"
import { resolveLocalActivity } from "@/lib/cliente-local"

// Tipos
type Cliente = {
  id: string
  nome: string
  telefone: string
  email: string
  empresa: string
  cpfCnpj: string
}

type LocalAtendimento = {
  id: string
  nome: string
  cep: string
  endereco: string
  numero: string
  bairro: string
  cidade: string
  estado: string
  tipoAmbiente?: string
  tipoAtividade?: string
}

type Equipe = {
  id: string
  nome: string
  tipo: "tecnico_individual" | "equipe_limpeza" | "equipe_caminhao"
}

type Veiculo = {
  id: string
  placa: string
  modelo: string
}

type Contrato = {
  id: string
  clienteId: string
  numero: string
  descricao: string
  itens: { id: string; nome: string }[]
}

type BillingMode = "contrato" | "adicional" | "avulso"

type ServiceRequest = {
  clientId: string
  locationId: string
  serviceType: string
  serviceName: string
  notes: string
  schedule: {
    date: string
    startTime: string
    endTime: string
    teamIds: string[]
    vehicleId: string
  }
  billing: {
    mode: BillingMode
    contractId?: string
    contractItemId?: string
    price?: string
    paymentMethod?: string
    /** Quantidade de parcelas (qualquer forma de pagamento). */
    installments?: string
    billingDocument?: "recibo" | "nota_fiscal"
    additionalReason?: string
    approved?: boolean
    registerRevenueInCashFlow?: boolean
    revenueCategoryId?: string
    notifyEmail?: boolean
    notifyWhatsapp?: boolean
    issueReceipt?: boolean
  }
  warrantyDays: string
  warrantyUnit: "dias" | "meses" | "anos"
  attachments: File[]
}

type OSFormData = {
  serviceRequest: Omit<ServiceRequest, "attachments">
  observacoesAcesso: string
  dadosTecnicosVetores: DadosTecnicosVetores
  dadosTecnicosLimpeza: DadosTecnicosLimpeza
  dadosTecnicosDesentupimento: DadosTecnicosDesentupimento
  consumos: ConsumoItem[]
  tipoAtividadeCliente?: string
}

// Mock Data
const clientesMock: Cliente[] = [
  { id: "1", nome: "João Silva", telefone: "(11) 98765-4321", email: "joao@email.com", empresa: "Silva & Cia", cpfCnpj: "123.456.789-00" },
  { id: "2", nome: "Maria Santos", telefone: "(11) 91234-5678", email: "maria@empresa.com", empresa: "Santos Ltda", cpfCnpj: "12.345.678/0001-90" },
  { id: "3", nome: "Empresa ABC Ltda", telefone: "(11) 99999-9999", email: "contato@abc.com", empresa: "ABC Ltda", cpfCnpj: "98.765.432/0001-10" },
  { id: "4", nome: "Carlos Oliveira", telefone: "(11) 97777-7777", email: "carlos@email.com", empresa: "Oliveira ME", cpfCnpj: "987.654.321-00" },
]

const locaisPorCliente: Record<string, LocalAtendimento[]> = {
  "1": [
    { id: "l1", nome: "Residência Principal", cep: "01310-100", endereco: "Av. Paulista", numero: "1000", bairro: "Bela Vista", cidade: "São Paulo", estado: "SP" },
    { id: "l2", nome: "Escritório", cep: "01311-000", endereco: "Rua Augusta", numero: "500", bairro: "Consolação", cidade: "São Paulo", estado: "SP" },
  ],
  "2": [
    { id: "l3", nome: "Matriz", cep: "04543-000", endereco: "Av. Engenheiro Luís Carlos Berrini", numero: "1500", bairro: "Brooklin", cidade: "São Paulo", estado: "SP" },
  ],
  "3": [
    { id: "l4", nome: "Fábrica", cep: "09220-580", endereco: "Rua das Indústrias", numero: "200", bairro: "Centro", cidade: "Santo André", estado: "SP" },
    { id: "l5", nome: "Depósito", cep: "09210-000", endereco: "Av. Industrial", numero: "800", bairro: "Utinga", cidade: "Santo André", estado: "SP" },
  ],
  "4": [
    { id: "l6", nome: "Loja Centro", cep: "01010-000", endereco: "Rua 25 de Março", numero: "100", bairro: "Centro", cidade: "São Paulo", estado: "SP" },
  ],
}

const equipesMock: Equipe[] = [
  { id: "e1", nome: "Carlos - Técnico", tipo: "tecnico_individual" },
  { id: "e2", nome: "Ana - Técnica", tipo: "tecnico_individual" },
  { id: "e3", nome: "Equipe Limpeza A", tipo: "equipe_limpeza" },
  { id: "e4", nome: "Equipe Limpeza B", tipo: "equipe_limpeza" },
  { id: "e5", nome: "Equipe Caminhão 01", tipo: "equipe_caminhao" },
  { id: "e6", nome: "Equipe Caminhão 02", tipo: "equipe_caminhao" },
]

const veiculosMock: Veiculo[] = [
  { id: "v1", placa: "ABC-1234", modelo: "Caminhão Limpa Fossa" },
  { id: "v2", placa: "DEF-5678", modelo: "Caminhão Hidrojato" },
  { id: "v3", placa: "GHI-9012", modelo: "Van Equipamentos" },
]

// Mock data de serviços agendados

type StatusAgendado = "agendado" | "em_execucao" | "concluido" | "cancelado"
type StatusOSVisual = Exclude<OSStatus, "a_gerar"> | "cancelada"

const OS_NUMBER_PENDING = "OS-PENDENTE"

type ServicoAgendado = {
  id: string
  osNumber: string
  cliente: string
  clienteId?: string
  servico: string
  tipo: string
  local: string
  data: string
  horario: string
  tecnico: string
  status: StatusAgendado
  osStatus: StatusOSVisual
  osFingerprint?: string
  osDocumentoHtml?: string
  osFormData?: OSFormData | null
  osFoiAssinada?: boolean
  osAssinadaNome?: string
  osAssinadaMimeType?: string
  osAssinadaStorageBucket?: string
  osAssinadaStoragePath?: string
  osAssinadaTamanho?: number
  responsavelBaixa?: string
  billingMode?: BillingMode
  contractId?: string
  contractItemId?: string
  billingValue?: number
  paymentMethod?: string
  billingInstallments?: number
  billingDocument?: string
  additionalReason?: string
  billingApproved?: boolean
  registerRevenueInCashFlow?: boolean
  revenueCategoryId?: string
  notifyEmail?: boolean
  notifyWhatsapp?: boolean
}

type OSViewerData = {
  osNumber: string
  servico: string
  cliente: string
  local: string
  data: string
  horario: string
  tecnico: string
  status: StatusAgendado
  osStatus: StatusOSVisual
  osFingerprint?: string
  osDocumentoHtml?: string
}

const servicosAgendadosMock: ServicoAgendado[] = [
  {
    id: "1",
    osNumber: "OS-2026-000123",
    cliente: "Joao Silva",
    servico: "Dedetizacao Residencial",
    tipo: "Controle de Pragas",
    local: "Residencia Principal - Av. Paulista, 1000",
    data: "05/02/2026",
    horario: "09:00 - 11:00",
    tecnico: "Carlos - Tecnico",
    status: "agendado",
    osStatus: "gerada",
  },
  {
    id: "2",
    osNumber: "OS-2026-000122",
    cliente: "Empresa ABC Ltda",
    servico: "Dedetizacao Comercial",
    tipo: "Controle de Pragas",
    local: "Fabrica - Rua das Industrias, 200",
    data: "04/02/2026",
    horario: "14:00 - 17:00",
    tecnico: "Ana - Tecnica",
    status: "em_execucao",
    osStatus: "entregue_tecnico",
  },
  {
    id: "3",
    osNumber: "OS-2026-000121",
    cliente: "Maria Santos",
    servico: "Controle de Cupins",
    tipo: "Controle de Pragas",
    local: "Matriz - Av. Berrini, 1500",
    data: "03/02/2026",
    horario: "08:00 - 12:00",
    tecnico: "Carlos - Tecnico",
    status: "concluido",
    osStatus: "assinada_digitalizada",
  },
]

const agendadosStatusConfig = {
  agendado: { label: "Agendado", color: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300" },
  em_execucao: { label: "Em Execucao", color: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" },
  concluido: { label: "Concluido", color: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300" },
  cancelado: { label: "Cancelado", color: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" },
}

function isServicoAtrasado(servico: ServicoAgendado): boolean {
  if (servico.status === "concluido" || servico.status === "cancelado") return false
  // data no formato DD/MM/YYYY
  const parts = servico.data.split("/")
  if (parts.length !== 3) return false
  const dataServico = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]))
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  return dataServico < hoje
}

function exportarCSV(servicos: ServicoAgendado[]) {
  const cabecalho = ["OS", "Cliente", "Servico", "Local", "Data", "Horario", "Tecnico", "Status", "Status OS"]
  const linhas = servicos.map((s) => [
    s.osNumber,
    s.cliente,
    s.servico,
    s.local,
    s.data,
    s.horario,
    s.tecnico,
    isServicoAtrasado(s) ? "Atrasado" : agendadosStatusConfig[s.status]?.label ?? s.status,
    s.osStatus,
  ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
  const csv = [cabecalho.join(","), ...linhas].join("\n")
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `servicos-agendados-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

const osStatusConfigMap = {
  gerada: { label: "OS Gerada", variant: "secondary" as const },
  impressa: { label: "OS Impressa", variant: "default" as const },
  entregue_tecnico: { label: "Entregue ao Tecnico", variant: "default" as const },
  assinada_digitalizada: { label: "OS Assinada", variant: "default" as const },
  cancelada: { label: "OS Cancelada", variant: "destructive" as const },
}


function toDisplayDate(value: string) {
  const iso = toIsoDate(value)
  if (!iso) return value
  const parts = iso.split("-")
  if (parts.length !== 3) return value
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === "string") return error
  if (error && typeof error === "object") {
    const maybeError = error as { message?: unknown; details?: unknown }
    if (typeof maybeError.message === "string") return maybeError.message
    if (typeof maybeError.details === "string") return maybeError.details
  }
  return "Ocorreu um erro inesperado."
}

function mapEquipeTipo(value: string): Equipe["tipo"] {
  const normalized = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

  if (normalized.includes("caminh")) return "equipe_caminhao"
  if (normalized.includes("limpeza") || normalized.includes("fossa") || normalized.includes("hidrojato")) {
    return "equipe_limpeza"
  }
  return "tecnico_individual"
}

/** Parcelas da cobranca guardadas no formulario da OS (os_form_data). OS antigas = 1. */
function parcelasDaOS(osFormData: Record<string, unknown> | null | undefined): number {
  const billing = (osFormData as any)?.serviceRequest?.billing
  const parsed = Number.parseInt(String(billing?.installments ?? "1"), 10)
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1
}

function mapServicoSupabaseToAgendado(servico: ServicoSupabaseItem): ServicoAgendado {
  return {
    id: servico.id,
    osNumber: servico.osNumber,
    cliente: servico.cliente,
    clienteId: servico.clienteId,
    servico: servico.servico,
    tipo: servico.tipo || "outro",
    local: servico.local,
    data: toDisplayDate(servico.data),
    horario: servico.horario,
    tecnico: servico.tecnico,
    status: mapFlowStatusToAgendado(servico.status),
    osStatus: (servico.osStatus as StatusOSVisual) || "gerada",
    osFingerprint: servico.osFingerprint || undefined,
    osDocumentoHtml: servico.osDocumentoHtml || undefined,
    osFormData: servico.osFormData as OSFormData | null,
    osFoiAssinada: servico.osAssinada,
    osAssinadaNome: servico.osAssinadaNome || undefined,
    osAssinadaMimeType: servico.osAssinadaMimeType || undefined,
    osAssinadaStorageBucket: servico.osAssinadaStorageBucket || undefined,
    osAssinadaStoragePath: servico.osAssinadaStoragePath || undefined,
    osAssinadaTamanho: servico.osAssinadaTamanho || undefined,
    responsavelBaixa: servico.responsavelBaixa || servico.baixaObservacao || undefined,
    billingMode: servico.cobrancaModo,
    contractId: servico.contratoId || undefined,
    contractItemId: servico.contratoItemId || undefined,
    billingValue: servico.valorCobranca || 0,
    paymentMethod: servico.formaPagamento || undefined,
    billingInstallments: parcelasDaOS(servico.osFormData),
    billingDocument: servico.tipoDocumentoCobranca || undefined,
    additionalReason: servico.motivoAdicional || undefined,
    billingApproved: servico.cobrancaAprovada,
    registerRevenueInCashFlow: servico.cobrancaModo !== "contrato" && servico.valorCobranca > 0,
  }
}

function isBillingDireto(mode: BillingMode) {
  return mode === "adicional" || mode === "avulso"
}

function getBillingModeLabel(mode: BillingMode) {
  if (mode === "contrato") return "Incluso em contrato"
  if (mode === "avulso") return "Pagamento avulso"
  return "Adicional"
}

const certificadoPragaLabels: Record<string, string> = DOCUMENTO_PRAGA_LABELS

const reservatorioTipoLabels: Record<string, string> = {
  cisterna: "Cisterna",
  caixa_dagua: "Caixa D'Água",
}

function addWarrantyToDate(baseDate: Date, amount: number, unit: ServiceRequest["warrantyUnit"]) {
  const next = new Date(baseDate)
  if (unit === "anos") {
    next.setFullYear(next.getFullYear() + amount)
    return next
  }
  if (unit === "meses") {
    next.setMonth(next.getMonth() + amount)
    return next
  }
  next.setDate(next.getDate() + amount)
  return next
}

function formatDateBR(date: Date) {
  return date.toLocaleDateString("pt-BR")
}

function formatDateLongBR(date: Date) {
  const meses = [
    "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ]
  return `${date.getDate()} de ${meses[date.getMonth()]} de ${date.getFullYear()}`
}

const EXTENSO_UNIDADES = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"]
const EXTENSO_DEZ_A_DEZENOVE = ["dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"]
const EXTENSO_DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"]
const EXTENSO_CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"]

function grupoPorExtenso(numero: number): string {
  if (numero === 0) return ""
  if (numero === 100) return "cem"
  const centena = Math.floor(numero / 100)
  const resto = numero % 100
  const partes: string[] = []
  if (centena > 0) partes.push(EXTENSO_CENTENAS[centena])
  if (resto > 0) {
    if (resto < 10) partes.push(EXTENSO_UNIDADES[resto])
    else if (resto < 20) partes.push(EXTENSO_DEZ_A_DEZENOVE[resto - 10])
    else {
      const dezena = Math.floor(resto / 10)
      const unidade = resto % 10
      partes.push(unidade > 0 ? `${EXTENSO_DEZENAS[dezena]} e ${EXTENSO_UNIDADES[unidade]}` : EXTENSO_DEZENAS[dezena])
    }
  }
  return partes.join(" e ")
}

function valorPorExtenso(valor: number): string {
  const inteiro = Math.floor(Math.abs(valor))
  const centavos = Math.round((Math.abs(valor) - inteiro) * 100)

  if (inteiro === 0 && centavos === 0) return "Zero Reais"

  const milhoes = Math.floor(inteiro / 1_000_000)
  const milhares = Math.floor((inteiro % 1_000_000) / 1000)
  const unidades = inteiro % 1000

  const partes: string[] = []
  if (milhoes > 0) partes.push(`${grupoPorExtenso(milhoes)} ${milhoes === 1 ? "milhão" : "milhões"}`)
  if (milhares > 0) partes.push(`${milhares === 1 ? "mil" : `${grupoPorExtenso(milhares)} mil`}`)
  if (unidades > 0) partes.push(grupoPorExtenso(unidades))

  const reaisExtenso = partes.join(" e ")
  const reaisLabel = inteiro === 1 ? "Real" : "Reais"
  let resultado = inteiro > 0 ? `${reaisExtenso} ${reaisLabel}` : ""

  if (centavos > 0) {
    const centavosExtenso = grupoPorExtenso(centavos)
    const centavosLabel = centavos === 1 ? "Centavo" : "Centavos"
    resultado = resultado ? `${resultado} e ${centavosExtenso} ${centavosLabel}` : `${centavosExtenso} ${centavosLabel}`
  }

  return resultado.charAt(0).toUpperCase() + resultado.slice(1)
}

const RECIBO_EMPRESA = {
  nome: "Higiene Disque Higienizações Ltda",
  endereco: "Av São Gualter, 200, lote 71 B - Piratininga",
  cidadeUf: "Niterói - RJ - Cep.: 24355-010",
  telefones: "(21)2626-3000 - (21)2625-3233",
  email: "contato@higienedisque.com.br",
  site: "www.higienedisque.com.br",
}

type ReciboDocumentoParams = {
  osNumber: string
  clienteNome: string
  clienteEndereco: string
  clienteCpfCnpj: string
  clienteEmail: string
  valor: number
  dataEmissao: string
  descricaoServico: string
  descricaoTipo: string
}

function buildReciboContentHtml(params: ReciboDocumentoParams): string {
  const valorFormatado = params.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `
    <div class="recibo-box">
      <div class="recibo-header">
        <img src="/images/higiene-disque-logo.png" alt="Higiene Disque" class="recibo-logo" />
        <div class="recibo-empresa">
          <p class="font-bold">${RECIBO_EMPRESA.nome}</p>
          <p>${RECIBO_EMPRESA.endereco}</p>
          <p>${RECIBO_EMPRESA.cidadeUf}</p>
          <p>Telefones.: ${RECIBO_EMPRESA.telefones}</p>
          <p>${RECIBO_EMPRESA.email}</p>
          <p>${RECIBO_EMPRESA.site}</p>
        </div>
      </div>

      <div class="recibo-titulo">RECIBO DE PAGAMENTO</div>

      <div class="recibo-linha recibo-linha-valor">
        <div class="recibo-col">
          <p><span class="font-bold">Título:</span> ${params.osNumber}</p>
          <p><span class="font-bold">Extenso:</span> ${valorPorExtenso(params.valor)}</p>
        </div>
        <div class="recibo-col-meio">
          <p><span class="font-bold">Emissão:</span> ${params.dataEmissao}</p>
          <p><span class="font-bold">Vencto:</span> ${params.dataEmissao}</p>
        </div>
        <div class="recibo-valor">R$ ${valorFormatado}</div>
      </div>

      <div class="recibo-linha">
        <p><span class="font-bold">Cliente :</span> ${params.clienteNome}</p>
        <p><span class="font-bold">Endereço :</span> ${params.clienteEndereco}</p>
        <p><span class="font-bold">C.P.F :</span> ${params.clienteCpfCnpj || "-"} &nbsp;&nbsp; <span class="font-bold">E-mail :</span> ${params.clienteEmail || "-"}</p>
      </div>

      <div class="recibo-discriminacao-titulo">DESCRIMINAÇÃO</div>
      <div class="recibo-discriminacao">
        <p>Relação de Pedidos</p>
        <p>${params.osNumber} - ${params.descricaoTipo}: ${params.descricaoServico}</p>
      </div>

      <p class="recibo-data-assinatura">Rio de Janeiro, ${params.dataEmissao}</p>
      <div class="recibo-assinatura">
        <p>_________________________________________________</p>
        <p class="font-bold">Funcionário</p>
      </div>

      <p class="recibo-pix-texto">Quer pagar com PIX ? Escaneie o código abaixo e pague via celular</p>
      <img src="/images/pix-qrcode.jpg" alt="QR Code PIX" class="recibo-qrcode" />
    </div>
  `
}

function buildReciboDocumentHtml(params: ReciboDocumentoParams): string {
  const contentHtml = buildReciboContentHtml(params)
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>Recibo ${params.osNumber}</title>
  <base href="${typeof window !== "undefined" ? window.location.origin : ""}/" />
  <style>
    @page { size: A4; margin: 10mm; }
    body { font-family: Arial, sans-serif; margin: 0; padding: 0; font-size: 13px; color: #000; }
    * { box-sizing: border-box; }
    p { margin: 0; }
    .font-bold { font-weight: bold; }
    .recibo-box { width: 190mm; margin: 0 auto; border: 1px solid #000; }
    .recibo-header { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-bottom: 2px solid #000; gap: 12px; }
    .recibo-logo { height: 40px; }
    .recibo-empresa { text-align: right; font-size: 11px; line-height: 1.35; }
    .recibo-titulo { text-align: center; font-size: 18px; font-weight: bold; padding: 8px; border-bottom: 1px solid #000; }
    .recibo-linha { padding: 8px 12px; border-bottom: 1px solid #000; }
    .recibo-linha-valor { display: flex; align-items: stretch; padding: 0; }
    .recibo-col { flex: 1; padding: 8px 12px; }
    .recibo-col-meio { flex: 1; padding: 8px 12px; border-left: 1px solid #000; }
    .recibo-valor { display: flex; align-items: center; justify-content: center; padding: 8px 16px; border-left: 2px solid #000; font-size: 22px; font-weight: bold; white-space: nowrap; }
    .recibo-discriminacao-titulo { text-align: center; font-weight: bold; padding: 6px; border-bottom: 1px solid #000; background: #f3f4f6; }
    .recibo-discriminacao { padding: 8px 12px; min-height: 60px; border-bottom: 1px solid #000; }
    .recibo-data-assinatura { text-align: center; margin-top: 24px; }
    .recibo-assinatura { text-align: center; margin-top: 24px; }
    .recibo-pix-texto { text-align: center; font-weight: bold; margin-top: 16px; }
    .recibo-qrcode { display: block; margin: 8px auto 16px; width: 32mm; height: 32mm; }
    @media print {
      body { margin: 0; padding: 0; }
    }
  </style>
</head>
<body>
  ${contentHtml}
</body>
</html>`
}

function mapFlowStatusToAgendado(status: FlowServico["status"]): StatusAgendado {
  if (status === "cancelado") return "cancelado"
  if (status === "executado") return "concluido"
  if (status === "em_execucao") return "em_execucao"
  return "agendado"
}

function mapAgendadoStatusToFlow(status: StatusAgendado): FlowServico["status"] {
  if (status === "cancelado") return "cancelado"
  if (status === "concluido") return "executado"
  if (status === "em_execucao") return "em_execucao"
  return "agendado"
}

function mapFlowServicoToAgendado(servico: FlowServico): ServicoAgendado {
  const osStatus = (servico.osStatus as StatusOSVisual | undefined) || "gerada"
  return {
    id: servico.id,
    osNumber: servico.osNumber,
    cliente: servico.cliente,
    clienteId: servico.clienteId,
    servico: servico.servico,
    tipo: servico.tipo || "outro",
    local: servico.local,
    data: toDisplayDate(servico.data),
    horario: servico.horario,
    tecnico: servico.tecnico,
    status: mapFlowStatusToAgendado(servico.status),
    osStatus,
    osFingerprint: servico.osFingerprint,
    osDocumentoHtml: servico.osDocumentoHtml,
    osFoiAssinada: servico.osAssinada,
    responsavelBaixa: servico.baixaObservacao,
  }
}

function mapAgendadoToFlowServico(servico: ServicoAgendado): FlowServico {
  return {
    id: servico.id,
    osNumber: servico.osNumber,
    cliente: servico.cliente,
    clienteId: servico.clienteId,
    servico: servico.servico,
    tipo: servico.tipo,
    local: servico.local,
    data: toIsoDate(servico.data) || servico.data,
    horario: servico.horario,
    tecnico: servico.tecnico,
    status: mapAgendadoStatusToFlow(servico.status),
    osStatus: servico.osStatus,
    osAssinada: typeof servico.osFoiAssinada === "boolean" ? servico.osFoiAssinada : servico.osStatus === "assinada_digitalizada",
    baixaObservacao: servico.responsavelBaixa,
    osFingerprint: servico.osFingerprint,
    osDocumentoHtml: servico.osDocumentoHtml,
  }
}
// ─── Agenda Calendar ────────────────────────────────────────────────────────

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"]

function parseDateBR(dataBR: string): Date | null {
  const parts = dataBR.split("/")
  if (parts.length !== 3) return null
  return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]))
}

type GoogleEvent = {
  id: string
  summary: string
  description?: string
  start: { dateTime?: string; date?: string }
  end: { dateTime?: string; date?: string }
}

function AgendaCalendarContent({ servicos }: { servicos: ServicoAgendado[] }) {
  const hoje = new Date()
  const [mes, setMes] = useState(hoje.getMonth())
  const [ano, setAno] = useState(hoje.getFullYear())
  const [diaSelecionado, setDiaSelecionado] = useState<number | null>(null)
  const [gcalConnected, setGcalConnected] = useState<boolean | null>(null)
  const [gcalEvents, setGcalEvents] = useState<GoogleEvent[]>([])
  const [gcalLoading, setGcalLoading] = useState(false)
  const [gcalError, setGcalError] = useState("")

  // Detecta retorno do callback do Google
  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const gcal = params.get("gcal")
    if (gcal === "conectado") {
      setGcalConnected(true)
      // Limpa o query param sem recarregar
      window.history.replaceState({}, "", window.location.pathname + "?tab=agenda")
    } else if (gcal === "erro") {
      setGcalError("Erro ao conectar com o Google Calendar. Tente novamente.")
      window.history.replaceState({}, "", window.location.pathname + "?tab=agenda")
    }
  }, [])

  async function getToken(): Promise<string | null> {
    const supabase = getSupabaseBrowserClient()
    const { data } = await supabase.auth.getSession()
    return data.session?.access_token ?? null
  }

  async function fetchGcalEvents() {
    const token = await getToken()
    if (!token) return
    setGcalLoading(true)
    try {
      const timeMin = new Date(ano, mes, 1).toISOString()
      const timeMax = new Date(ano, mes + 1, 0, 23, 59, 59).toISOString()
      const res = await fetch(`/api/google-calendar/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      setGcalConnected(data.connected)
      setGcalEvents(data.events ?? [])
    } catch {
      setGcalError("Falha ao carregar eventos do Google Calendar.")
    } finally {
      setGcalLoading(false)
    }
  }

  useEffect(() => {
    fetchGcalEvents()
  }, [mes, ano])

  async function handleConnect() {
    const supabase = getSupabaseBrowserClient()
    const { data } = await supabase.auth.getUser()
    if (!data.user) return
    window.location.href = `/api/google-calendar/auth?userId=${data.user.id}`
  }

  async function handleDisconnect() {
    const token = await getToken()
    if (!token) return
    await fetch("/api/google-calendar/disconnect", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    })
    setGcalConnected(false)
    setGcalEvents([])
  }

  function prevMes() {
    if (mes === 0) { setMes(11); setAno(a => a - 1) }
    else setMes(m => m - 1)
    setDiaSelecionado(null)
  }
  function nextMes() {
    if (mes === 11) { setMes(0); setAno(a => a + 1) }
    else setMes(m => m + 1)
    setDiaSelecionado(null)
  }

  // Agrupa serviços por dia do mês/ano atual
  const servicosPorDia = useMemo(() => {
    const mapa: Record<number, ServicoAgendado[]> = {}
    for (const s of servicos) {
      const d = parseDateBR(s.data)
      if (!d || d.getMonth() !== mes || d.getFullYear() !== ano) continue
      const dia = d.getDate()
      if (!mapa[dia]) mapa[dia] = []
      mapa[dia].push(s)
    }
    return mapa
  }, [servicos, mes, ano])

  // Agrupa eventos do Google por dia
  const gcalPorDia = useMemo(() => {
    const mapa: Record<number, GoogleEvent[]> = {}
    for (const e of gcalEvents) {
      const raw = e.start.dateTime || e.start.date
      if (!raw) continue
      const d = new Date(raw)
      if (d.getMonth() !== mes || d.getFullYear() !== ano) continue
      const dia = d.getDate()
      if (!mapa[dia]) mapa[dia] = []
      mapa[dia].push(e)
    }
    return mapa
  }, [gcalEvents, mes, ano])

  // Dias do mês
  const primeiroDia = new Date(ano, mes, 1).getDay()
  const totalDias = new Date(ano, mes + 1, 0).getDate()
  const celulas = primeiroDia + totalDias

  const statusDot: Record<string, string> = {
    agendado: "bg-blue-500",
    em_execucao: "bg-amber-500",
    concluido: "bg-green-500",
    cancelado: "bg-red-500",
  }

  const servicosDiaSelecionado = diaSelecionado ? (servicosPorDia[diaSelecionado] ?? []) : []
  const gcalDiaSelecionado = diaSelecionado ? (gcalPorDia[diaSelecionado] ?? []) : []

  return (
    <div className="space-y-4">
      {/* Barra de status Google Calendar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          {Object.entries(agendadosStatusConfig).map(([k, v]) => (
            <div key={k} className="flex items-center gap-1.5">
              <span className={`inline-block w-2.5 h-2.5 rounded-full ${statusDot[k]}`} />
              {v.label}
            </div>
          ))}
          {gcalConnected && (
            <div className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-purple-500" />
              Google Calendar
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {gcalError && <span className="text-xs text-red-500">{gcalError}</span>}
          {gcalConnected === false && (
            <button
              onClick={handleConnect}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted transition-colors text-xs font-medium"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              Conectar Google Calendar
            </button>
          )}
          {gcalConnected === true && (
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs text-green-600 font-medium">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                Google Calendar conectado
              </span>
              <button
                onClick={handleDisconnect}
                className="text-xs text-muted-foreground hover:text-red-500 underline transition-colors"
              >
                Desconectar
              </button>
            </div>
          )}
          {gcalLoading && <span className="text-xs text-muted-foreground">Carregando...</span>}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Calendário */}
        <div className="lg:col-span-2">
          <div className="border rounded-xl overflow-hidden bg-card">
            {/* Header navegação */}
            <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30">
              <button onClick={prevMes} className="p-1.5 rounded hover:bg-muted transition-colors">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <span className="font-semibold text-sm">{MESES[mes]} {ano}</span>
              <button onClick={nextMes} className="p-1.5 rounded hover:bg-muted transition-colors">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
              </button>
            </div>

            {/* Dias da semana */}
            <div className="grid grid-cols-7 border-b">
              {DIAS_SEMANA.map(d => (
                <div key={d} className="py-2 text-center text-xs font-medium text-muted-foreground">{d}</div>
              ))}
            </div>

            {/* Células */}
            <div className="grid grid-cols-7">
              {Array.from({ length: Math.ceil(celulas / 7) * 7 }).map((_, i) => {
                const dia = i - primeiroDia + 1
                const valido = dia >= 1 && dia <= totalDias
                const eventos = valido ? (servicosPorDia[dia] ?? []) : []
                const gcalEvts = valido ? (gcalPorDia[dia] ?? []) : []
                const isHoje = valido && dia === hoje.getDate() && mes === hoje.getMonth() && ano === hoje.getFullYear()
                const isSelecionado = valido && dia === diaSelecionado
                return (
                  <div
                    key={i}
                    onClick={() => valido && setDiaSelecionado(isSelecionado ? null : dia)}
                    className={`min-h-[72px] p-1.5 border-b border-r text-xs transition-colors
                      ${valido ? "cursor-pointer hover:bg-muted/50" : "bg-muted/10"}
                      ${isSelecionado ? "bg-primary/10 ring-1 ring-inset ring-primary" : ""}
                    `}
                  >
                    {valido && (
                      <>
                        <div className={`w-6 h-6 flex items-center justify-center rounded-full font-medium mb-1
                          ${isHoje ? "bg-primary text-primary-foreground" : "text-foreground"}
                        `}>
                          {dia}
                        </div>
                        <div className="space-y-0.5">
                          {eventos.slice(0, 3).map(s => (
                            <div key={s.id} className={`flex items-center gap-1 px-1 py-0.5 rounded text-[10px] truncate
                              ${s.status === "agendado" ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200" : ""}
                              ${s.status === "em_execucao" ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" : ""}
                              ${s.status === "concluido" ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200" : ""}
                              ${s.status === "cancelado" ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" : ""}
                            `}>
                              <span className={`shrink-0 w-1.5 h-1.5 rounded-full ${statusDot[s.status]}`} />
                              <span className="truncate">{s.cliente}</span>
                            </div>
                          ))}
                          {gcalEvts.slice(0, 2).map(e => (
                            <div key={e.id} className="flex items-center gap-1 px-1 py-0.5 rounded text-[10px] truncate bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200">
                              <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-purple-500" />
                              <span className="truncate">{e.summary}</span>
                            </div>
                          ))}
                          {eventos.length + gcalEvts.length > 5 && (
                            <div className="text-[10px] text-muted-foreground pl-1">+{eventos.length + gcalEvts.length - 5} mais</div>
                          )}
                          {eventos.length > 3 && gcalEvts.length === 0 && (
                            <div className="text-[10px] text-muted-foreground pl-1">+{eventos.length - 3} mais</div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Painel lateral do dia */}
        <div className="lg:col-span-1">
          {diaSelecionado ? (
            <div className="border rounded-xl bg-card overflow-hidden">
              <div className="px-4 py-3 border-b bg-muted/30">
                <p className="font-semibold text-sm">{diaSelecionado} de {MESES[mes]} de {ano}</p>
                <p className="text-xs text-muted-foreground">{servicosDiaSelecionado.length + gcalDiaSelecionado.length} evento(s)</p>
              </div>
              <div className="p-3 space-y-3 max-h-[500px] overflow-y-auto">
                {servicosDiaSelecionado.length === 0 && gcalDiaSelecionado.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">Nenhum evento neste dia.</p>
                ) : null}

                {/* Eventos do Google Calendar */}
                {gcalDiaSelecionado.map(e => {
                  const start = e.start.dateTime ? new Date(e.start.dateTime).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : ""
                  const end = e.end.dateTime ? new Date(e.end.dateTime).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : ""
                  return (
                    <div key={e.id} className="border border-purple-200 dark:border-purple-800 rounded-lg p-3 space-y-1.5 text-xs bg-purple-50 dark:bg-purple-950/30">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0" />
                        <span className="text-[10px] font-medium text-purple-600 dark:text-purple-400">Google Calendar</span>
                      </div>
                      <p className="font-medium text-sm leading-tight">{e.summary}</p>
                      {(start || end) && (
                        <p className="text-muted-foreground flex items-center gap-1">
                          <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                          {start}{end ? ` - ${end}` : ""}
                        </p>
                      )}
                      {e.description && <p className="text-muted-foreground truncate">{e.description}</p>}
                    </div>
                  )
                })}

                {/* Serviços do sistema */}
                {servicosDiaSelecionado.map(s => (
                  <div key={s.id} className="border rounded-lg p-3 space-y-1.5 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-primary text-[11px]">{s.osNumber}</span>
                      <span className={`px-1.5 py-0.5 rounded-full font-medium ${agendadosStatusConfig[s.status].color}`}>
                        {agendadosStatusConfig[s.status].label}
                      </span>
                    </div>
                    <p className="font-medium text-sm leading-tight">{s.servico}</p>
                    <p className="text-muted-foreground flex items-center gap-1">
                      <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                      {s.cliente}
                    </p>
                    <p className="text-muted-foreground flex items-center gap-1">
                      <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                      {s.horario}
                    </p>
                    <p className="text-muted-foreground flex items-center gap-1">
                      <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      <span className="truncate">{s.local}</span>
                    </p>
                    <p className="text-muted-foreground">Técnico: <span className="text-foreground">{s.tecnico}</span></p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="border rounded-xl bg-card flex flex-col items-center justify-center py-16 text-center px-4">
              <svg className="h-10 w-10 text-muted-foreground/40 mb-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              <p className="text-sm text-muted-foreground">Clique em um dia para ver os serviços agendados.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

const garantiaStatusConfig: Record<SituacaoGarantia, { label: string; className: string }> = {
  vencida: { label: "Vencida", className: "border-red-200 bg-red-50 text-red-700" },
  a_vencer: { label: "A vencer", className: "border-amber-200 bg-amber-50 text-amber-700" },
  vigente: { label: "Vigente", className: "border-green-200 bg-green-50 text-green-700" },
}

function GarantiasContent({
  garantias,
  onVerOS,
  onRenovar,
}: {
  garantias: GarantiaServicoItem[]
  onVerOS: (servicoId: string) => void
  onRenovar: (garantia: GarantiaServicoItem) => void
}) {
  const [filtroSituacao, setFiltroSituacao] = useState<"todos" | SituacaoGarantia>("todos")
  const [filtroTexto, setFiltroTexto] = useState("")
  const [filtroDataInicio, setFiltroDataInicio] = useState("")
  const [filtroDataFim, setFiltroDataFim] = useState("")
  const [ordenacao, setOrdenacao] = useState<"vencimento_asc" | "vencimento_desc" | "os_asc" | "os_desc">("vencimento_asc")

  const contagens = useMemo(() => ({
    vencida: garantias.filter((item) => item.situacao === "vencida").length,
    a_vencer: garantias.filter((item) => item.situacao === "a_vencer").length,
    vigente: garantias.filter((item) => item.situacao === "vigente").length,
  }), [garantias])

  const garantiasFiltradas = useMemo(() => {
    const termo = filtroTexto.trim().toLowerCase()
    const compararOS = (a: GarantiaServicoItem, b: GarantiaServicoItem) =>
      a.osNumber.localeCompare(b.osNumber, "pt-BR", { numeric: true, sensitivity: "base" })
    return garantias
      .filter((item) => {
        if (filtroSituacao !== "todos" && item.situacao !== filtroSituacao) return false
        if (filtroDataInicio && item.vencimento < filtroDataInicio) return false
        if (filtroDataFim && item.vencimento > filtroDataFim) return false
        if (!termo) return true
        return [item.cliente, item.osNumber, item.servico, item.cobertura, item.local]
          .some((value) => value.toLowerCase().includes(termo))
      })
      .sort((a, b) => {
        if (ordenacao === "vencimento_desc") return b.vencimento.localeCompare(a.vencimento) || compararOS(b, a)
        if (ordenacao === "os_asc") return compararOS(a, b) || a.vencimento.localeCompare(b.vencimento)
        if (ordenacao === "os_desc") return compararOS(b, a) || a.vencimento.localeCompare(b.vencimento)
        return a.vencimento.localeCompare(b.vencimento) || compararOS(a, b)
      })
  }, [garantias, filtroSituacao, filtroTexto, filtroDataInicio, filtroDataFim, ordenacao])

  const formatarData = (value: string) => formatDateOnlyBR(value)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {([
          { key: "vencida", label: "Garantias vencidas", value: contagens.vencida, icon: AlertTriangle, color: "text-red-600", border: "border-red-200 bg-red-50" },
          { key: "a_vencer", label: "A vencer em 30 dias", value: contagens.a_vencer, icon: Clock, color: "text-amber-600", border: "border-amber-200 bg-amber-50" },
          { key: "vigente", label: "Garantias vigentes", value: contagens.vigente, icon: Shield, color: "text-green-600", border: "border-green-200 bg-green-50" },
        ] as const).map((card) => {
          const Icon = card.icon
          return (
            <button key={card.key} type="button" onClick={() => setFiltroSituacao(card.key)} className="text-left">
              <Card className={`${card.border} transition-shadow hover:shadow-md ${filtroSituacao === card.key ? "ring-2 ring-primary" : ""}`}>
                <CardContent className="flex items-center justify-between pt-6">
                  <div><p className="text-sm text-muted-foreground">{card.label}</p><p className={`text-3xl font-bold ${card.color}`}>{card.value}</p></div>
                  <Icon className={`h-8 w-8 ${card.color}`} />
                </CardContent>
              </Card>
            </button>
          )
        })}
      </div>

      <Card>
        <CardHeader className="gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <CardTitle>Central de Garantias</CardTitle>
            <CardDescription>Cada cobertura da OS é acompanhada individualmente.</CardDescription>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="relative w-full md:w-[240px]">
              <Label className="text-xs text-muted-foreground">Buscar</Label>
              <Search className="absolute bottom-2.5 left-3 h-4 w-4 text-muted-foreground" />
              <Input value={filtroTexto} onChange={(event) => setFiltroTexto(event.target.value)} placeholder="Cliente, OS, serviço..." className="pl-9" />
            </div>
            <div className="w-full md:w-[160px]">
              <Label className="text-xs text-muted-foreground">Situação</Label>
              <Select value={filtroSituacao} onValueChange={(value) => setFiltroSituacao(value as "todos" | SituacaoGarantia)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todas</SelectItem>
                  <SelectItem value="vencida">Vencidas</SelectItem>
                  <SelectItem value="a_vencer">A vencer</SelectItem>
                  <SelectItem value="vigente">Vigentes</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full md:w-[230px]">
              <Label className="text-xs text-muted-foreground">Ordenar por</Label>
              <Select value={ordenacao} onValueChange={(value) => setOrdenacao(value as typeof ordenacao)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="vencimento_asc">Vencimento: mais próximo</SelectItem>
                  <SelectItem value="vencimento_desc">Vencimento: mais distante</SelectItem>
                  <SelectItem value="os_asc">OS: crescente</SelectItem>
                  <SelectItem value="os_desc">OS: decrescente</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs text-muted-foreground">Vence de</Label><Input type="date" value={filtroDataInicio} onChange={(event) => setFiltroDataInicio(event.target.value)} /></div>
            <div><Label className="text-xs text-muted-foreground">Até</Label><Input type="date" value={filtroDataFim} onChange={(event) => setFiltroDataFim(event.target.value)} /></div>
            {(filtroSituacao !== "todos" || filtroTexto || filtroDataInicio || filtroDataFim) && (
              <Button variant="ghost" size="sm" onClick={() => { setFiltroSituacao("todos"); setFiltroTexto(""); setFiltroDataInicio(""); setFiltroDataFim("") }}>Limpar</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {garantiasFiltradas.map((item) => {
              const status = garantiaStatusConfig[item.situacao]
              return (
                <div key={item.id} className="rounded-lg border p-4 transition-colors hover:bg-muted/40">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-primary">{item.osNumber}</span>
                        <Badge variant="outline" className={status.className}>{status.label}</Badge>
                        <Badge variant="secondary">{item.cobertura}</Badge>
                      </div>
                      <h3 className="font-semibold">{item.servico}</h3>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1"><User className="h-4 w-4" />{item.cliente}</span>
                        <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{item.local}</span>
                        <span>Executado em {formatarData(item.dataServico)}</span>
                        <span>Prazo: {item.prazo}</span>
                      </div>
                      <p className={`text-sm font-medium ${item.situacao === "vencida" ? "text-red-600" : item.situacao === "a_vencer" ? "text-amber-700" : "text-green-700"}`}>
                        Vencimento: {formatarData(item.vencimento)} · {item.diasRestantes < 0 ? `venceu há ${Math.abs(item.diasRestantes)} dia(s)` : item.diasRestantes === 0 ? "vence hoje" : `${item.diasRestantes} dia(s) restante(s)`}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => onVerOS(item.servicoId)}><Eye className="mr-2 h-4 w-4" />Ver OS</Button>
                      <Button size="sm" onClick={() => onRenovar(item)}><Calendar className="mr-2 h-4 w-4" />Agendar renovação</Button>
                    </div>
                  </div>
                </div>
              )
            })}
            {garantiasFiltradas.length === 0 && (
              <div className="py-10 text-center text-sm text-muted-foreground">
                <Shield className="mx-auto mb-2 h-8 w-8 opacity-50" />
                Nenhuma garantia encontrada para os filtros selecionados.
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function ServicosAgendadosContent({
  servicos,
  onCarregarServicos,
  onVerOS,
  onImprimirOS,
  onImprimirCertificado,
  onEditarOS,
  canEditOS,
  onVerRecibo,
  onAtualizarStatus,
  onSolicitarBaixa,
  onSolicitarCancelamento,
  onExcluirOS,
}: {
  servicos: ServicoAgendado[]
  onCarregarServicos: (items: ServicoSupabaseItem[]) => void
  onVerOS: (servico: ServicoAgendado) => void
  onImprimirOS: (servico: ServicoAgendado) => void
  onImprimirCertificado: (servico: ServicoAgendado) => void
  onEditarOS: (servico: ServicoAgendado) => void
  canEditOS: boolean
  onVerRecibo: (servico: ServicoAgendado) => void
  onAtualizarStatus: (id: string, status: StatusAgendado) => void
  onSolicitarBaixa: (id: string) => void
  onSolicitarCancelamento: (id: string) => void
  onExcluirOS: (id: string) => void
}) {
  const [filtroAssinatura, setFiltroAssinatura] = useState<"todos" | "assinadas" | "sem_assinatura">("todos")
  const [filtroStatus, setFiltroStatus] = useState<"todos" | StatusAgendado>("todos")
  const [filtroDataInicio, setFiltroDataInicio] = useState("")
  const [filtroDataFim, setFiltroDataFim] = useState("")
  const [filtroTexto, setFiltroTexto] = useState("")
  const [filtroCampo, setFiltroCampo] = useState<"todos" | "cliente" | "os_number" | "servico" | "tecnico" | "local">("todos")
  const [ordenacao, setOrdenacao] = useState<"created_desc" | "updated_desc" | "created_asc" | "updated_asc" | "data_desc" | "data_asc">("created_desc")
  const [pagina, setPagina] = useState(1)
  const [total, setTotal] = useState(0)
  const [idsPagina, setIdsPagina] = useState<string[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erroLista, setErroLista] = useState("")
  const tamanhoPagina = 25

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    const timer = setTimeout(() => {
      listServicosPaginadosSupabase({ search: filtroTexto, searchField: filtroCampo, sort: ordenacao, status: filtroStatus, assinatura: filtroAssinatura, inicio: filtroDataInicio, fim: filtroDataFim, page: pagina, pageSize: tamanhoPagina })
        .then(({ items, count }) => {
          if (!ativo) return
          onCarregarServicos(items)
          setIdsPagina(items.map((item) => item.id))
          setTotal(count)
          setErroLista("")
        })
        .catch((error) => { if (ativo) setErroLista(getErrorMessage(error)) })
        .finally(() => { if (ativo) setCarregando(false) })
    }, 300)
    return () => { ativo = false; clearTimeout(timer) }
  }, [filtroTexto, filtroCampo, ordenacao, filtroStatus, filtroAssinatura, filtroDataInicio, filtroDataFim, pagina, onCarregarServicos])

  const osAssinada = useCallback((servico: ServicoAgendado) =>
    typeof servico.osFoiAssinada === "boolean" ? servico.osFoiAssinada : servico.osStatus === "assinada_digitalizada",
    []
  )

  const servicosFiltrados = useMemo(() => {
    const termo = filtroTexto.trim().toLowerCase()
    return idsPagina.map((id) => servicos.find((servico) => servico.id === id)).filter((servico): servico is ServicoAgendado => Boolean(servico)).filter((servico) => {
      if (filtroAssinatura === "assinadas" && !osAssinada(servico)) return false
      if (filtroAssinatura === "sem_assinatura" && osAssinada(servico)) return false
      if (filtroStatus !== "todos" && servico.status !== filtroStatus) return false
      if (filtroDataInicio || filtroDataFim) {
        const parts = servico.data.split("/")
        const isoData = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : ""
        if (isoData) {
          if (filtroDataInicio && isoData < filtroDataInicio) return false
          if (filtroDataFim && isoData > filtroDataFim) return false
        }
      }
      if (termo) {
        const matches =
          servico.cliente.toLowerCase().includes(termo) ||
          servico.osNumber.toLowerCase().includes(termo) ||
          servico.servico.toLowerCase().includes(termo) ||
          servico.tecnico.toLowerCase().includes(termo) ||
          servico.local.toLowerCase().includes(termo)
        if (!matches) return false
      }
      return true
    })
  },
    [servicos, idsPagina, filtroAssinatura, filtroStatus, filtroDataInicio, filtroDataFim, filtroTexto, osAssinada]
  )

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Agendados</p>
                <p className="text-2xl font-bold text-blue-600">{servicos.filter((s) => s.status === "agendado").length}</p>
              </div>
              <Calendar className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Em Execucao</p>
                <p className="text-2xl font-bold text-amber-600">{servicos.filter((s) => s.status === "em_execucao").length}</p>
              </div>
              <Clock className="h-8 w-8 text-amber-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Concluidos</p>
                <p className="text-2xl font-bold text-green-600">{servicos.filter((s) => s.status === "concluido").length}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <CardTitle>Lista de Servicos</CardTitle>
            <CardDescription>Todos os servicos agendados com suas ordens de servico</CardDescription>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="relative w-full md:w-[240px]">
              <Label className="text-xs text-muted-foreground">Buscar</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cliente, OS, técnico, local..."
                  value={filtroTexto}
                  onChange={(e) => { setPagina(1); setFiltroTexto(e.target.value) }}
                  className="pl-9"
                />
              </div>
            </div>
            <div className="w-full md:w-[160px]">
              <Label className="text-xs text-muted-foreground">Pesquisar por</Label>
              <Select value={filtroCampo} onValueChange={(value) => { setPagina(1); setFiltroCampo(value as typeof filtroCampo) }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="cliente">Cliente</SelectItem>
                  <SelectItem value="os_number">Número da OS</SelectItem>
                  <SelectItem value="servico">Serviço</SelectItem>
                  <SelectItem value="tecnico">Técnico</SelectItem>
                  <SelectItem value="local">Local</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full md:w-[210px]">
              <Label className="text-xs text-muted-foreground">Ordenar por</Label>
              <Select value={ordenacao} onValueChange={(value) => { setPagina(1); setOrdenacao(value as typeof ordenacao) }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="created_desc">Adicionados recentemente</SelectItem>
                  <SelectItem value="updated_desc">Atualizados recentemente</SelectItem>
                  <SelectItem value="created_asc">Adicionados há mais tempo</SelectItem>
                  <SelectItem value="updated_asc">Atualizados há mais tempo</SelectItem>
                  <SelectItem value="data_desc">Data do serviço: mais recente</SelectItem>
                  <SelectItem value="data_asc">Data do serviço: mais antiga</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full md:w-[180px]">
              <Label className="text-xs text-muted-foreground">Status</Label>
              <Select value={filtroStatus} onValueChange={(value) => { setPagina(1); setFiltroStatus(value as "todos" | StatusAgendado) }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="agendado">Agendado</SelectItem>
                  <SelectItem value="em_execucao">Em execução</SelectItem>
                  <SelectItem value="concluido">Concluído</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end gap-2">
              <div>
                <Label className="text-xs text-muted-foreground">Data início</Label>
                <input
                  type="date"
                  value={filtroDataInicio}
                  onChange={(e) => { setPagina(1); setFiltroDataInicio(e.target.value) }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Data fim</Label>
                <input
                  type="date"
                  value={filtroDataFim}
                  onChange={(e) => { setPagina(1); setFiltroDataFim(e.target.value) }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
              {(filtroDataInicio || filtroDataFim) && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  onClick={() => { setPagina(1); setFiltroDataInicio(""); setFiltroDataFim("") }}
                  title="Limpar período"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div className="w-full md:w-[180px]">
              <Label className="text-xs text-muted-foreground">Assinatura da OS</Label>
              <Select value={filtroAssinatura} onValueChange={(value) => { setPagina(1); setFiltroAssinatura(value as "todos" | "assinadas" | "sem_assinatura") }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="assinadas">Somente assinadas</SelectItem>
                  <SelectItem value="sem_assinatura">Sem assinatura</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-2 bg-transparent whitespace-nowrap"
              onClick={() => exportarCSV(servicosFiltrados)}
            >
              <FileText className="h-4 w-4" />
              Exportar página CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {servicosFiltrados.map((servico) => (
              <div key={servico.id} className="border rounded-lg p-4 hover:bg-muted/50 transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-primary">{servico.osNumber}</span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${agendadosStatusConfig[servico.status].color}`}>
                        {agendadosStatusConfig[servico.status].label}
                      </span>
                      {isServicoAtrasado(servico) && (
                        <span className="px-2 py-1 rounded-full text-xs font-semibold bg-red-600 text-white flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Atrasado
                        </span>
                      )}
                      <Badge variant={osStatusConfigMap[servico.osStatus]?.variant || "secondary"}>
                        {osStatusConfigMap[servico.osStatus]?.label || servico.osStatus}
                      </Badge>
                    </div>
                    <h3 className="font-semibold text-lg">{servico.servico}</h3>
                    <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1"><User className="h-4 w-4" /><span>{servico.cliente}</span></div>
                      <div className="flex items-center gap-1"><MapPin className="h-4 w-4" /><span>{servico.local}</span></div>
                      <div className="flex items-center gap-1"><Calendar className="h-4 w-4" /><span>{servico.data}</span></div>
                      <div className="flex items-center gap-1"><Clock className="h-4 w-4" /><span>{servico.horario}</span></div>
                    </div>
                    <p className="text-sm"><span className="text-muted-foreground">Tecnico:</span> {servico.tecnico}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    <Button variant="outline" size="sm" className="gap-2 bg-transparent" onClick={() => onVerOS(servico)}>
                      <Eye className="h-4 w-4" />
                      Ver OS
                    </Button>
                    <Button variant="outline" size="sm" className="gap-2 bg-transparent" onClick={() => onImprimirOS(servico)}>
                      <Printer className="h-4 w-4" />
                      Imprimir O.S.
                    </Button>
                    {hasSavedCertificateHtml(servico.osDocumentoHtml || "") ? (
                      <Button variant="outline" size="sm" className="gap-2 bg-transparent" onClick={() => onImprimirCertificado(servico)}>
                        <Award className="h-4 w-4" />
                        Imprimir certificado
                      </Button>
                    ) : null}
                    {canEditOS && servico.osDocumentoHtml ? (
                      <Button variant="outline" size="sm" className="gap-2 bg-transparent" onClick={() => onEditarOS(servico)}>
                        <Pencil className="h-4 w-4" />
                        Editar OS
                      </Button>
                    ) : null}
                    {servico.billingDocument === "recibo" && (
                      <Button variant="outline" size="sm" className="gap-2 bg-transparent" onClick={() => onVerRecibo(servico)}>
                        <Receipt className="h-4 w-4" />
                        Ver Recibo
                      </Button>
                    )}
                    <Select
                      value={servico.status === "agendado" ? undefined : servico.status}
                      onValueChange={(value) => {
                        if (value === "concluido") {
                          onSolicitarBaixa(servico.id)
                          return
                        }
                        if (value === "cancelado") {
                          onSolicitarCancelamento(servico.id)
                          return
                        }
                        onAtualizarStatus(servico.id, value as StatusAgendado)
                      }}
                    >
                      <SelectTrigger className="w-[170px] h-9">
                        <SelectValue placeholder="STATUS OS" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="em_execucao">Em execucao</SelectItem>
                        <SelectItem value="concluido">Dar baixa (Concluido)</SelectItem>
                        <SelectItem value="cancelado">Cancelar OS</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2 text-red-600 border-red-200 hover:text-red-700 hover:border-red-300 bg-transparent"
                      onClick={() => onExcluirOS(servico.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                      Excluir OS
                    </Button>
                  </div>
                </div>
              </div>
            ))}
            {erroLista && <div role="alert" className="text-sm text-red-600">Não foi possível carregar os serviços: {erroLista}</div>}
            {carregando && <div className="text-sm text-muted-foreground">Carregando serviços...</div>}
            {!carregando && !erroLista && servicosFiltrados.length === 0 && (
              <div className="border rounded-lg p-6 text-sm text-muted-foreground text-center">
                Nenhuma OS encontrada para o filtro selecionado.
              </div>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <span>{total} serviço(s) encontrado(s) · Página {pagina} de {Math.max(1, Math.ceil(total / tamanhoPagina))}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={carregando || pagina <= 1} onClick={() => setPagina((p) => p - 1)}>Anterior</Button>
              <Button variant="outline" size="sm" disabled={carregando || pagina * tamanhoPagina >= total} onClick={() => setPagina((p) => p + 1)}>Próxima</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export default function ServicosPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const clienteIdParam = searchParams.get("clienteId")
  const { can, profile } = useAccess()

  // Estados principais
  const [activeTab, setActiveTab] = useState(() => searchParams.get("tab") === "garantias" ? "garantias" : "nova-solicitacao")
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1)
  const [searchTerm, setSearchTerm] = useState("")
  const [clienteSearchField, setClienteSearchField] = useState<"todos" | "nome" | "telefone" | "email" | "cpf_cnpj" | "endereco" | "contrato">("todos")
  const [clienteSort, setClienteSort] = useState<"nome_asc" | "created_desc" | "updated_desc" | "created_asc" | "updated_asc">("created_desc")
  const [clientesSupabase, setClientesSupabase] = useState<ClienteInput[]>([])
  const [clientesTotalCount, setClientesTotalCount] = useState(0)
  const [clientesCountKnown, setClientesCountKnown] = useState(false)
  const [clientesCountUnavailable, setClientesCountUnavailable] = useState(false)
  const [clientesHasMore, setClientesHasMore] = useState(false)
  const [clientesPage, setClientesPage] = useState(1)
  const [isLoadingClientes, setIsLoadingClientes] = useState(false)
  const CLIENT_PAGE_SIZE = 20
  const clientesRequestIdRef = useRef(0)
  const [contratosSupabase, setContratosSupabase] = useState<Contrato[]>([])
  const [equipesData, setEquipesData] = useState<Equipe[]>([])
  const [equipeMembrosData, setEquipeMembrosData] = useState<EquipeMembroInput[]>([])
  const [veiculosData, setVeiculosData] = useState<Veiculo[]>([])
  const [produtosData, setProdutosData] = useState<any[]>([])
  const [categoriasFinanceirasReceita, setCategoriasFinanceirasReceita] = useState<FinanceiroCategoriaItem[]>([])
  const [servicosDb, setServicosDb] = useState<ServicoSupabaseItem[]>([])
  const [tiposServico, setTiposServico] = useState<TipoServico[]>([])
  const [showTiposDialog, setShowTiposDialog] = useState(false)
  const [tipoForm, setTipoForm] = useState({ nome: "", categoria: "outro" as TipoServico["categoria"] })
  const [tipoFormError, setTipoFormError] = useState("")
  const [pageError, setPageError] = useState("")
  const [rascunhos, setRascunhos] = useState<ServicoRascunho[]>([])
  const [rascunhoAtualId, setRascunhoAtualId] = useState<string | null>(null)
  const carregarServicosDaLista = useCallback((items: ServicoSupabaseItem[]) => {
    setServicosDb((prev) => [...prev.filter((existing) => !items.some((item) => item.id === existing.id)), ...items])
  }, [])
  const [showRascunhosDialog, setShowRascunhosDialog] = useState(false)
  const [isSavingDraft, setIsSavingDraft] = useState(false)
  const [isLoadingDrafts, setIsLoadingDrafts] = useState(false)

  const [clientesBuscaErro, setClientesBuscaErro] = useState<string | null>(null)

  const loadClientesPaginados = useCallback(async (page: number, search: string, searchField: typeof clienteSearchField, sort: typeof clienteSort) => {
    const requestId = ++clientesRequestIdRef.current
    const isCachedFirstPage = page === 1 && !search.trim() && searchField === "todos" && sort === "created_desc" && Boolean(profile?.userId)
    const cached = isCachedFirstPage ? readClientesFirstPageCache(profile!.userId, "created_desc") : null
    if (cached) {
      setClientesSupabase(cached.rows)
      if (typeof cached.count === "number") {
        setClientesTotalCount(cached.count)
        setClientesCountKnown(true)
      }
    }
    if (page === 1 && !search.trim() && typeof cached?.count !== "number") {
      setClientesTotalCount(0)
      setClientesCountKnown(false)
    }
    setIsLoadingClientes(!cached)
    setClientesCountUnavailable(false)
    setClientesBuscaErro(null)
    try {
      if (search.trim() && searchField === "cpf_cnpj") {
        const result = await buscarClientesDocumentoSupabase({ page, pageSize: CLIENT_PAGE_SIZE, search, sort, columns: CLIENTE_COLUMNS_SELETOR })
        if (requestId !== clientesRequestIdRef.current) return
        setClientesSupabase(result.data)
        setClientesHasMore(result.hasMore)
        setClientesCountKnown(false)
        return
      }
      if (!search.trim()) {
        const rows = await listClientesPaginaSupabase(page, "todos", sort, CLIENTE_COLUMNS_SELETOR)
        if (requestId !== clientesRequestIdRef.current) return
        setClientesSupabase(rows)
        setIsLoadingClientes(false)
        if (isCachedFirstPage) writeClientesFirstPageCache(profile!.userId, { rows, count: cached?.count ?? null, savedAt: Date.now() }, "created_desc")
        if (page === 1) {
          try {
            const count = await countClientesSupabase()
            if (requestId !== clientesRequestIdRef.current) return
            setClientesTotalCount(count)
            setClientesCountKnown(true)
            if (isCachedFirstPage) writeClientesFirstPageCache(profile!.userId, { rows, count, savedAt: Date.now() }, "created_desc")
          } catch (countError) {
            console.error("Falha ao atualizar contagem de clientes", countError)
            if (requestId === clientesRequestIdRef.current) setClientesCountUnavailable(true)
          }
        }
        return
      }
      const result = await listClientesSupabase({ page, pageSize: CLIENT_PAGE_SIZE, search: search || undefined, searchField, sort, columns: CLIENTE_COLUMNS_SELETOR })
      if (requestId !== clientesRequestIdRef.current) return
      setClientesSupabase(result.data)
      setClientesTotalCount(result.count)
      setClientesCountKnown(true)
      setClientesHasMore(false)
    } catch (err: any) {
      if (requestId !== clientesRequestIdRef.current) return
      console.error("Falha ao carregar clientes paginados", err)
      const msg = err?.message || ""
      if (msg.includes("timeout") || msg.includes("canceling")) {
        setClientesBuscaErro(searchField === "cpf_cnpj"
          ? "Busca demorou demais. Tente informar mais dígitos ou pesquise novamente."
          : "Busca demorou demais. Refine o termo ou pesquise novamente.")
      } else {
        setClientesBuscaErro("Erro ao buscar clientes. Tente novamente.")
      }
      if (!cached) {
        setClientesSupabase([])
        setClientesTotalCount(0)
        setClientesCountKnown(false)
        setClientesHasMore(false)
      }
    } finally {
      if (requestId === clientesRequestIdRef.current) setIsLoadingClientes(false)
    }
  }, [profile?.userId])

  // Busca com debounce — limpa a lista imediatamente ao digitar para não mostrar resultados antigos
  useEffect(() => {
    if (!profile?.userId) return
    if (searchTerm) {
      setIsLoadingClientes(true)
      setClientesBuscaErro(null)
    }
    const timer = setTimeout(() => {
      loadClientesPaginados(clientesPage, searchTerm, clienteSearchField, clienteSort)
    }, searchTerm ? 600 : 0)
    return () => clearTimeout(timer)
  }, [searchTerm, clienteSearchField, clienteSort, clientesPage, loadClientesPaginados])

  const carregarRascunhos = useCallback(async (mostrarErro = false) => {
    setIsLoadingDrafts(true)
    try {
      setRascunhos(await listServicosRascunhosSupabase())
    } catch (error) {
      console.error("Falha ao carregar rascunhos", error)
      if (mostrarErro) {
        setToastMessage("Não foi possível carregar os rascunhos. Tente novamente.")
        setShowToast(true)
        setTimeout(() => setShowToast(false), 3000)
      }
    } finally {
      setIsLoadingDrafts(false)
    }
  }, [])

  useEffect(() => {
    void carregarRascunhos()
  }, [carregarRascunhos])

  useEffect(() => {
    let mounted = true
    const loadData = async () => {
      try {
        const [contratosRows, equipeRows, veiculosRows, produtosRows, servicosRows, categoriasReceitaRows, tiposRows] = await Promise.all([
          listContratosSupabase(),
          listEquipeMembrosSupabase(),
          listVeiculosSupabase(),
          listProdutosSupabase(),
          listServicosSupabase(),
          listFinanceiroCategoriasSupabase("receita"),
          listTiposServicoSupabase(),
        ])

        if (!mounted) return
        setContratosSupabase(
          contratosRows.map((contrato) => ({
            id: contrato.id,
            clienteId: contrato.clienteId,
            numero: contrato.numero,
            descricao: contrato.descricao,
            itens: contrato.itens,
          })),
        )
        setEquipesData(
          equipeRows
            .filter((membro) => membro.situacao === "Ativo")
            .map((membro, index) => ({
              id: String(membro.id || membro.userId || `eq-${index}`),
              nome: membro.nome || `Membro ${index + 1}`,
              tipo: mapEquipeTipo(`${membro.cargo} ${membro.nome} ${membro.perfilAcesso}`),
            })),
        )
        setEquipeMembrosData(equipeRows)
        setVeiculosData(
          veiculosRows
            .filter((veiculo) => veiculo.ativo)
            .map((veiculo) => ({
              id: veiculo.id,
              placa: veiculo.placa,
              modelo: `${veiculo.marca} ${veiculo.modelo}`.trim(),
            })),
        )
        setProdutosData(produtosRows)
        setCategoriasFinanceirasReceita(categoriasReceitaRows.filter((item) => item.ativo))
        setServicosDb((prev) => [...servicosRows.filter((row) => !prev.some((item) => item.id === row.id)), ...prev])
        setTiposServico(tiposRows)
        setPageError("")
      } catch (error) {
        console.error("Falha ao carregar dados para servicos", error)
        if (mounted) {
          setContratosSupabase([])
          setEquipesData([])
          setEquipeMembrosData([])
          setVeiculosData([])
          setProdutosData([])
          setCategoriasFinanceirasReceita([])
          setServicosDb([])
          setPageError(getErrorMessage(error))
        }
      }
    }

    void loadData()
    return () => {
      mounted = false
    }
  }, [])

  const clientesData = useMemo<Cliente[]>(() => {
    return clientesSupabase.map(mapClienteToServicoView)
  }, [clientesSupabase])

  const locaisPorClienteData = useMemo<Record<string, LocalAtendimento[]>>(() => {
    return buildLocaisPorCliente(clientesSupabase)
  }, [clientesSupabase])

    const estoqueBase = useMemo<ItemEstoque[]>(() => {
    const produtos = Array.isArray(produtosData) ? produtosData : []

    const mapCategoria = (categoria: string): ItemEstoque["categoria"] => {
      const normalizada = String(categoria || "").toLowerCase()
      if (normalizada.includes("diluente")) return "Diluente"
      if (normalizada.includes("epi")) return "EPI"
      return "Produto Quimico"
    }

    const mapUnidade = (unidade: string): ItemEstoque["unidadePadrao"] => {
      const value = String(unidade || "").toLowerCase()
      if (value === "l" || value === "ml" || value === "g" || value === "kg" || value === "unid") {
        return value as ItemEstoque["unidadePadrao"]
      }
      return "unid"
    }

    return produtos
      .filter((p: any) => p && (p.ativo ?? true))
      .map((p: any, idx: number) => ({
        id: String(p.id ?? `est-${idx}`),
        nome: String(p.nome || `Item ${idx + 1}`),
        categoria: mapCategoria(p.categoria),
        unidadePadrao: mapUnidade(p.unidade),
        estoqueAtual: Number(p.estoqueAtual ?? p.estoque_atual) || 0,
        estoqueMinimo: Number(p.estoqueMinimo ?? p.estoque_minimo) || 0,
      }))
  }, [produtosData])

  const opcoesProdutoEstoque = useMemo(() => estoqueBase.map((item) => item.nome), [estoqueBase])
  const contratosData = useMemo<Contrato[]>(() => contratosSupabase, [contratosSupabase])
  const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null)
  const [locaisCliente, setLocaisCliente] = useState<LocalAtendimento[]>([])
  
  // Modal para novo local
  const [showNovoLocalModal, setShowNovoLocalModal] = useState(false)
  const [novoLocal, setNovoLocal] = useState<Omit<LocalAtendimento, 'id'>>({
    nome: "", cep: "", endereco: "", numero: "", bairro: "", cidade: "", estado: "", tipoAmbiente: ""
  })

  // Estado do formulário de serviço
  const [serviceRequest, setServiceRequest] = useState<ServiceRequest>({
    clientId: clienteIdParam || "",
    locationId: "",
    serviceType: "",
    serviceName: "",
    notes: "",
    schedule: {
      date: "",
      startTime: "",
      endTime: "",
      teamIds: [],
      vehicleId: ""
    },
    billing: {
      mode: "contrato",
      price: "",
      paymentMethod: "",
      installments: "1",
      registerRevenueInCashFlow: false,
      notifyEmail: false,
    notifyWhatsapp: false,
    },
    warrantyDays: "",
    warrantyUnit: "dias",
    attachments: []
  })

  useEffect(() => {
    if (!clienteIdParam) return
    let active = true
    getClienteSupabase(clienteIdParam)
      .then((cliente) => {
        if (!active) return
        setClienteSelecionado(mapClienteToServicoView(cliente))
        setLocaisCliente(buildLocaisPorCliente([cliente])[clienteIdParam] || [])
        setServiceRequest((prev) => ({
          ...prev,
          clientId: clienteIdParam,
          locationId: "",
          billing: { ...prev.billing, contractId: "", contractItemId: "" },
        }))
      })
      .catch((error) => console.error("Falha ao carregar cliente pelo link", error))
    return () => { active = false }
  }, [clienteIdParam])

  // Estados de validação
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [showToast, setShowToast] = useState(false)
  const [toastMessage, setToastMessage] = useState("")

  // Observações de acesso
  const [observacoesAcesso, setObservacoesAcesso] = useState("")
  const [tipoAtividadeCliente, setTipoAtividadeCliente] = useState("")

  // Estados para etapa 3 - Geração da OS
  const [osStatus, setOsStatus] = useState<OSStatus>("a_gerar")
  const [osNumber, setOsNumber] = useState("")
  const osNumberPreview = osNumber || OS_NUMBER_PENDING
  const [dataGeracao, setDataGeracao] = useState<string | null>(null)
  const [dadosTecnicosVetores, setDadosTecnicosVetores] = useState<DadosTecnicosVetores>({
    pragasAlvo: ["baratas"],
    garantiasPorPraga: {
      baratas: { quantidade: "3", unidade: "meses" },
    },
    tipoAtividade: "quimico",
    descricaoServico: "",
    produtos: [],
    medidasPreventivas: "",
    aplicador: "",
    tecnicoResponsavel: RESPONSAVEL_TECNICA_NOME,
    registroTecnico: RESPONSAVEL_TECNICA_REGISTRO
  })
  const [dadosTecnicosLimpeza, setDadosTecnicosLimpeza] = useState<DadosTecnicosLimpeza>({
    reservatorios: [],
    aplicador: "Eryck Guimaraes",
    tecnicoResponsavel: RESPONSAVEL_TECNICA_NOME,
    registroTecnico: RESPONSAVEL_TECNICA_REGISTRO
  })
  const [dadosTecnicosDesentupimento, setDadosTecnicosDesentupimento] = useState<DadosTecnicosDesentupimento>({
    horaServico: "",
    atendente: "",
    tecnico: "",
    vendedor: "",
    inscricao: "",
    homePage: "",
    contatos: "",
    origem: "",
    referencia: "",
    observacoes: "",
    servicos: [],
    desconto: "",
    condicaoPagamento: ""
  })

  useEffect(() => {
    const tipoAtual = tiposServico.find((tipo) => tipo.id === serviceRequest.serviceType)
    const tipoOSAtual = classificarTipoOS(tipoAtual?.nome || serviceRequest.serviceName, tipoAtual?.categoria || "outro")
    if (tipoOSAtual !== "desentupimento") {
      return
    }

    setDadosTecnicosDesentupimento((dadosAtuais) => preencherDadosDesentupimento(dadosAtuais, {
      usuario: profile?.nome || "",
      inicio: serviceRequest.schedule.startTime,
      fim: serviceRequest.schedule.endTime,
      servico: serviceRequest.serviceName || getTipoServicoAtual(serviceRequest.serviceType)?.nome || "",
      modoCobranca: serviceRequest.billing.mode,
      valor: serviceRequest.billing.price || "",
      formaPagamento: serviceRequest.billing.paymentMethod || "",
    }))
  }, [
    profile?.nome,
    serviceRequest.serviceType,
    serviceRequest.serviceName,
    serviceRequest.schedule.startTime,
    serviceRequest.schedule.endTime,
    serviceRequest.billing.mode,
    serviceRequest.billing.price,
    serviceRequest.billing.paymentMethod,
    tiposServico,
  ])
  const [arquivoAssinado, setArquivoAssinado] = useState<File | null>(null)

  // Estados derivados dos produtos utilizados na OS Vetores.
  const [estoqueSimulado, setEstoqueSimulado] = useState<ItemEstoque[]>([])

  const [consumos, setConsumos] = useState<ConsumoItem[]>([])
  const [showBaixaServicoModal, setShowBaixaServicoModal] = useState(false)
  const [baixaStep, setBaixaStep] = useState<1 | 2>(1)
  const [baixaError, setBaixaError] = useState("")
  const [baixaDraft, setBaixaDraft] = useState<Record<string, { quantidade: string; observacao: string }>>({})
  const [servicosAgendados, setServicosAgendados] = useState<ServicoAgendado[]>([])
  const garantiasServicos = useMemo(() => extrairGarantiasServicos(servicosDb), [servicosDb])
  const [servicosHydrated, setServicosHydrated] = useState(false)
  const [showOSViewerModal, setShowOSViewerModal] = useState(false)
  const [selectedAgendadaOS, setSelectedAgendadaOS] = useState<OSViewerData | null>(null)
  const [servicoEmEdicaoId, setServicoEmEdicaoId] = useState<string | null>(null)
  const [isFinalizandoAgendamento, setIsFinalizandoAgendamento] = useState(false)
  const [osDocumentoHtmlSnapshot, setOsDocumentoHtmlSnapshot] = useState("")
  const [certificadoGerado, setCertificadoGerado] = useState(false)
  const [salvarCertificadoAgendado, setSalvarCertificadoAgendado] = useState(true)
  const [showBaixaAgendadaModal, setShowBaixaAgendadaModal] = useState(false)
  const [servicoBaixaPendenteId, setServicoBaixaPendenteId] = useState<string | null>(null)
  const [baixaAgendadaAssinada, setBaixaAgendadaAssinada] = useState<"sim" | "nao">("sim")
  const [baixaAgendadaResponsavel, setBaixaAgendadaResponsavel] = useState("")
  const [baixaAgendadaArquivo, setBaixaAgendadaArquivo] = useState<File | null>(null)
  const [baixaAgendadaError, setBaixaAgendadaError] = useState("")
  const [showCancelamentoModal, setShowCancelamentoModal] = useState(false)
  const [servicoCancelamentoPendenteId, setServicoCancelamentoPendenteId] = useState<string | null>(null)
  const [cancelamentoResponsavel, setCancelamentoResponsavel] = useState("")
  const [cancelamentoMotivo, setCancelamentoMotivo] = useState("")
  const [cancelamentoError, setCancelamentoError] = useState("")

  useEffect(() => {
    setEstoqueSimulado(estoqueBase.map((item) => ({ ...item })))
  }, [estoqueBase])
  

  // Sincroniza automaticamente a baixa prevista com os produtos utilizados na OS Vetores.
  const normalizarTextoProduto = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()

  const extrairQuantidadeProduto = (raw: string) => {
    const normalized = String(raw || "").replace(",", ".")
    const match = normalized.match(/\d+(?:\.\d+)?/)
    const parsed = match ? Number.parseFloat(match[0]) : Number.NaN
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
  }

  useEffect(() => {
    if (serviceRequest.serviceType !== "pragas") {
      if (consumos.length > 0) setConsumos([])
      const resetEstoque = estoqueBase.map((item) => ({ ...item }))
      if (JSON.stringify(estoqueSimulado) !== JSON.stringify(resetEstoque)) {
        setEstoqueSimulado(resetEstoque)
      }
      return
    }

    const agregado = new Map<string, { item: ItemEstoque; quantidade: number; observacao: string }>()

    dadosTecnicosVetores.produtos.forEach((produto) => {
      if (!produto.produto) return
      const produtoNormalizado = normalizarTextoProduto(produto.produto)

      const itemEstoque =
        estoqueBase.find((e) => normalizarTextoProduto(e.nome) === produtoNormalizado) ||
        estoqueBase.find((e) => normalizarTextoProduto(e.nome).includes(produtoNormalizado) || produtoNormalizado.includes(normalizarTextoProduto(e.nome)))

      if (!itemEstoque) return

      const quantidade = extrairQuantidadeProduto(produto.quantidade)
      const observacao = [produto.pragaAlvo, produto.equipamento].filter(Boolean).join(" | ")
      const atual = agregado.get(itemEstoque.id)

      if (atual) {
        atual.quantidade += quantidade
        if (!atual.observacao && observacao) atual.observacao = observacao
        agregado.set(itemEstoque.id, atual)
      } else {
        agregado.set(itemEstoque.id, { item: itemEstoque, quantidade, observacao })
      }
    })

    const novosConsumos: ConsumoItem[] = Array.from(agregado.values()).map(({ item, quantidade, observacao }, index) => ({
      id: `auto-consumo-${item.id}-${index}`,
      produtoId: item.id,
      produtoNome: item.nome,
      categoria: item.categoria,
      quantidade,
      unidade: item.unidadePadrao,
      estoqueAntes: item.estoqueAtual,
      saldoEstimado: Math.max(0, item.estoqueAtual - quantidade),
      observacao,
    }))

    const novoEstoque = estoqueBase.map((item) => {
      const itemAgregado = agregado.get(item.id)
      if (!itemAgregado) return { ...item }
      return { ...item, estoqueAtual: Math.max(0, item.estoqueAtual - itemAgregado.quantidade) }
    })

    if (JSON.stringify(consumos) !== JSON.stringify(novosConsumos)) {
      setConsumos(novosConsumos)
    }

    if (JSON.stringify(estoqueSimulado) !== JSON.stringify(novoEstoque)) {
      setEstoqueSimulado(novoEstoque)
    }
  }, [dadosTecnicosVetores.produtos, serviceRequest.serviceType, estoqueBase, consumos, estoqueSimulado])

  useEffect(() => {
    setServicosAgendados(servicosDb.map(mapServicoSupabaseToAgendado))
    setServicosHydrated(true)
  }, [servicosDb])

  useEffect(() => {
    if (!servicosHydrated) return
    setFlowServicos(servicosAgendados.map(mapAgendadoToFlowServico))
  }, [servicosAgendados, servicosHydrated])

  // Determinar tipo de OS baseado no tipo de servico
  // serviceType e sempre o id do registro em tiposServico (ver SelectItem do dropdown de Tipo de Servico)
  const getTipoServicoAtual = (serviceType: string): TipoServico | undefined =>
    tiposServico.find((t) => t.id === serviceType)

  const nomeTipoNormalizado = (tipo: TipoServico): string =>
    tipo.nome
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()

  const isTipoPragas = (serviceType: string): boolean =>
    getTipoServicoAtual(serviceType)?.categoria === "pragas"

  const isTipoReservatorioPotavel = (serviceType: string): boolean =>
    getTipoServicoAtual(serviceType)?.categoria === "reservatorio_potavel"

  const isTipoDesentupimento = (serviceType: string): boolean => {
    const tipo = getTipoServicoAtual(serviceType)
    if (!tipo) return false
    return nomeTipoNormalizado(tipo).includes("desentup")
  }

  const isTipoHigienizacao = (serviceType: string): boolean => {
    const tipo = getTipoServicoAtual(serviceType)
    if (!tipo) return false
    return nomeTipoNormalizado(tipo).includes("higien")
  }

  const isTipoGordura = (serviceType: string): boolean => {
    const tipo = getTipoServicoAtual(serviceType)
    if (!tipo) return false
    return nomeTipoNormalizado(tipo).includes("gordura")
  }

  const getTipoOS = (): TipoOS => {
    const tipo = getTipoServicoAtual(serviceRequest.serviceType)
    return classificarTipoOS(tipo?.nome || serviceRequest.serviceName, tipo?.categoria || "outro")
  }

  const getWarrantyLabel = () => {
    if (!serviceRequest.warrantyDays) return ""
    return `${serviceRequest.warrantyDays} ${serviceRequest.warrantyUnit}`
  }

  const filteredClientes = clientesData // já paginado/filtrado pelo servidor
  const clientesTotalPages = Math.ceil(clientesTotalCount / CLIENT_PAGE_SIZE)
  const documentoSearchSemContagem = clienteSearchField === "cpf_cnpj" && Boolean(searchTerm.trim())

  // Handlers
  const handleClienteSelect = async (cliente: Cliente) => {
    setClienteSelecionado(cliente)
    setTipoAtividadeCliente("")
    setServiceRequest((prev) => ({
      ...prev,
      clientId: cliente.id,
      locationId: "",
      billing: { ...prev.billing, contractId: "", contractItemId: "" },
    }))
    // Carrega locais completos do cliente selecionado
    try {
      const full = await getClienteSupabase(cliente.id)
      setLocaisCliente(buildLocaisPorCliente([full])[cliente.id] || [])
    } catch {
      setLocaisCliente(locaisPorClienteData[cliente.id] || [])
    }
  }

  const handleInputChange = (field: string, value: any) => {
    setServiceRequest(prev => ({
      ...prev,
      [field]: value
    }))
    // Limpar erro do campo
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: "" }))
    }
  }

  const handleLocalChange = (locationId: string) => {
    handleInputChange("locationId", locationId)
    const local = locaisCliente.find((item) => item.id === locationId)
    setTipoAtividadeCliente(resolveLocalActivity(local))
  }

  const handleScheduleChange = (field: string, value: string) => {
    setServiceRequest(prev => ({
      ...prev,
      schedule: { ...prev.schedule, [field]: value }
    }))
    if (errors[`schedule.${field}`]) {
      setErrors(prev => ({ ...prev, [`schedule.${field}`]: "" }))
    }
  }

  const handleToggleResponsavel = (teamId: string) => {
    const alreadySelected = serviceRequest.schedule.teamIds.includes(teamId)
    const nextTeamIds = alreadySelected
      ? serviceRequest.schedule.teamIds.filter((id) => id !== teamId)
      : [...serviceRequest.schedule.teamIds, teamId]

    setServiceRequest((prev) => ({
      ...prev,
      schedule: { ...prev.schedule, teamIds: nextTeamIds },
    }))

    if (isTipoPragas(serviceRequest.serviceType)) {
      const primeiroResponsavel = nextTeamIds
        .map((id) => equipesData.find((equipe) => equipe.id === id)?.nome)
        .find((nome): nome is string => Boolean(nome))

      setDadosTecnicosVetores((dados) => ({
        ...dados,
        aplicador: primeiroResponsavel || "",
      }))
    }

    if (errors["schedule.teamIds"]) {
      setErrors((prev) => ({ ...prev, ["schedule.teamIds"]: "" }))
    }
  }

  const handleBillingChange = (field: string, value: any) => {
    setServiceRequest((prev) => {
      if (field === "mode") {
        const mode = value as BillingMode
        return {
          ...prev,
          billing: {
            ...prev.billing,
            mode,
            contractId: mode === "contrato" ? prev.billing.contractId : "",
            contractItemId: mode === "contrato" ? prev.billing.contractItemId : "",
            additionalReason: "",
            approved: mode === "avulso" ? true : prev.billing.approved,
            registerRevenueInCashFlow: mode === "contrato" ? false : prev.billing.registerRevenueInCashFlow,
          },
        }
      }

      return {
        ...prev,
        billing: {
          ...prev.billing,
          [field]: value,
          ...(field === "paymentMethod" && value === "cartao_debito" ? { installments: "1" } : {}),
        },
      }
    })

    const errorKey = `billing.${field}`
    if (errors[errorKey]) {
      setErrors((prev) => ({ ...prev, [errorKey]: "" }))
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files) {
      const validFiles = Array.from(files).filter(file =>
        file.type === 'application/pdf' ||
        file.type === 'application/msword' ||
        file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
      setServiceRequest(prev => ({
        ...prev,
        attachments: [...prev.attachments, ...validFiles]
      }))
    }
  }

  const removeAttachment = (index: number) => {
    setServiceRequest(prev => ({
      ...prev,
      attachments: prev.attachments.filter((_, i) => i !== index)
    }))
  }

  const handleAdicionarLocal = () => {
    const newLocal: LocalAtendimento = {
      id: `l${Date.now()}`,
      ...novoLocal
    }
    setLocaisCliente(prev => [...prev, newLocal])
    setShowNovoLocalModal(false)
    setNovoLocal({ nome: "", cep: "", endereco: "", numero: "", bairro: "", cidade: "", estado: "", tipoAmbiente: "" })
  }

  // Validação
  const validateStep1 = (): boolean => {
    const newErrors: Record<string, string> = {}

    if (!clienteSelecionado) newErrors.cliente = "Selecione um cliente"
    if (!serviceRequest.serviceType) newErrors.serviceType = "Selecione o tipo de serviço"
    if (!serviceRequest.serviceName.trim()) newErrors.serviceName = "Informe o nome do serviço"
    if (!serviceRequest.locationId) newErrors.locationId = "Selecione o local de atendimento"
    if (!serviceRequest.schedule.date) newErrors["schedule.date"] = "Informe a data"
    if (!serviceRequest.schedule.startTime) newErrors["schedule.startTime"] = "Informe o horário de início"
    if (!serviceRequest.schedule.endTime) newErrors["schedule.endTime"] = "Informe o horário de término"
    if (serviceRequest.schedule.teamIds.length === 0) newErrors["schedule.teamIds"] = "Selecione ao menos um responsável"

    // Validação de veículo para esgotamento ou equipe_caminhao
    const temEquipeCaminhao = serviceRequest.schedule.teamIds.some((teamId) => equipesData.find((e) => e.id === teamId)?.tipo === "equipe_caminhao")
    if (
      (serviceRequest.serviceType === "esgotamento" || temEquipeCaminhao) &&
      !serviceRequest.schedule.vehicleId
    ) {
      newErrors["schedule.vehicleId"] = "Selecione o veículo"
    }

    // Validação de billing
    if (isBillingDireto(serviceRequest.billing.mode)) {
      if (!serviceRequest.billing.price) newErrors["billing.price"] = "Informe o valor"
      if (!serviceRequest.billing.paymentMethod) newErrors["billing.paymentMethod"] = "Selecione a forma de pagamento"
      if (!serviceRequest.billing.billingDocument) newErrors["billing.billingDocument"] = "Selecione o documento de cobrança"
      const parcelas = Number.parseInt(serviceRequest.billing.installments || "1", 10)
      const maxParcelas = isFormaCartao(serviceRequest.billing.paymentMethod) ? MAX_PARCELAS_CARTAO : MAX_PARCELAS
      if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > maxParcelas) {
        newErrors["billing.installments"] = `Informe de 1 a ${maxParcelas} parcelas`
      } else if (serviceRequest.billing.paymentMethod === "cartao_debito" && parcelas > 1) {
        newErrors["billing.installments"] = "Debito e sempre 1x"
      }
    }
    if (serviceRequest.billing.mode === "contrato") {
      if (!serviceRequest.billing.contractId) newErrors["billing.contractId"] = "Selecione o contrato"
      if (!serviceRequest.billing.contractItemId) newErrors["billing.contractItemId"] = "Selecione o item do contrato"
    }
    if (serviceRequest.billing.mode === "adicional" && !serviceRequest.billing.additionalReason) {
      newErrors["billing.additionalReason"] = "Informe o motivo do adicional"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleAvancar = () => {
    if (validateStep1()) {
      setCurrentStep(2)
    }
  }

  const handleSalvarRascunho = async () => {
    if (servicoEmEdicaoId) {
      setToastMessage("Conclua ou cancele a edição da O.S. antes de salvar um rascunho.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
      return
    }

    setIsSavingDraft(true)
    try {
      const saved = await upsertServicoRascunhoSupabase({
        id: rascunhoAtualId || undefined,
        clienteId: clienteSelecionado?.id,
        cliente: clienteSelecionado?.nome || "Cliente ainda não selecionado",
        servico: serviceRequest.serviceName || "Serviço ainda não informado",
        currentStep,
        formData: criarOSFormData() as unknown as Record<string, unknown>,
      })
      setRascunhoAtualId(saved.id)
      setRascunhos((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)])
      setToastMessage("Rascunho salvo. Nenhum número de O.S. foi gerado.")
    } catch (error) {
      console.error("Falha ao salvar rascunho", error)
      setToastMessage("Não foi possível salvar o rascunho. Tente novamente.")
    } finally {
      setIsSavingDraft(false)
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
    }
  }

  const handleAbrirRascunhos = () => {
    setShowRascunhosDialog(true)
    void carregarRascunhos(true)
  }

  const handleRetomarRascunho = async (rascunho: ServicoRascunho) => {
    const formData = rascunho.formData as unknown as OSFormData
    if (!formData?.serviceRequest) {
      setToastMessage("Este rascunho não pôde ser aberto. Exclua-o e crie um novo.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
      return
    }

    try {
      let cliente: Cliente | null = null
      let locais: LocalAtendimento[] = []
      if (rascunho.clienteId) {
        const clienteRow = await getClienteSupabase(rascunho.clienteId)
        cliente = clienteRow ? mapClienteToServicoView(clienteRow) : null
        locais = clienteRow ? (buildLocaisPorCliente([clienteRow])[clienteRow.id || ""] || []) : []
      }

      setClienteSelecionado(cliente)
      setLocaisCliente(locais)
      setServiceRequest({ ...formData.serviceRequest, attachments: [] })
      setObservacoesAcesso(formData.observacoesAcesso || "")
      setTipoAtividadeCliente(
        formData.tipoAtividadeCliente || resolveLocalActivity(locais.find((local) => local.id === formData.serviceRequest.locationId))
      )
      setDadosTecnicosVetores(formData.dadosTecnicosVetores)
      setDadosTecnicosLimpeza(formData.dadosTecnicosLimpeza)
      setDadosTecnicosDesentupimento(formData.dadosTecnicosDesentupimento)
      setConsumos(formData.consumos || [])
      setRascunhoAtualId(rascunho.id)
      setServicoEmEdicaoId(null)
      setOsNumber("")
      setOsStatus(rascunho.currentStep === 3 ? "gerada" : "a_gerar")
      setDataGeracao(null)
      setOsDocumentoHtmlSnapshot("")
      setCertificadoGerado(false)
      setErrors({})
      setCurrentStep(rascunho.currentStep)
      setActiveTab("nova-solicitacao")
      setShowRascunhosDialog(false)
      setToastMessage("Rascunho aberto. Continue de onde parou.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } catch (error) {
      console.error("Falha ao abrir rascunho", error)
      setToastMessage("Não foi possível abrir o rascunho. Tente novamente.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
    }
  }

  const handleExcluirRascunho = async (rascunho: ServicoRascunho) => {
    if (!window.confirm("Deseja excluir este rascunho?")) return
    try {
      await deleteServicoRascunhoSupabase(rascunho.id)
      setRascunhos((prev) => prev.filter((item) => item.id !== rascunho.id))
      if (rascunhoAtualId === rascunho.id) setRascunhoAtualId(null)
      setToastMessage("Rascunho excluído.")
    } catch (error) {
      console.error("Falha ao excluir rascunho", error)
      setToastMessage("Não foi possível excluir o rascunho. Tente novamente.")
    }
    setShowToast(true)
    setTimeout(() => setShowToast(false), 3000)
  }

  useEffect(() => {
    if (currentStep !== 3 || activeTab !== "nova-solicitacao") {
      setIsFinalizandoAgendamento(false)
    }
  }, [currentStep, activeTab])

  const handleVoltar = () => {
    if (currentStep > 1) {
      setCurrentStep(prev => (prev - 1) as 1 | 2 | 3)
    } else if (servicoEmEdicaoId) {
      setServicoEmEdicaoId(null)
      setOsNumber("")
      setOsStatus("a_gerar")
      setActiveTab("agendados")
    } else {
      router.push("/dashboard")
    }
  }

  // Handlers da etapa 3 - OS
  const handleGerarOS = async (): Promise<boolean> => {
    setOsStatus("gerada")
    if (!osNumber) setDataGeracao(null)
    setToastMessage(osNumber
      ? `A ${osNumber} está pronta para revisão.`
      : "Prévia pronta. O número será gerado somente ao finalizar e confirmar.")
    setShowToast(true)
    setTimeout(() => setShowToast(false), 3000)
    return true
  }

  const handleVisualizarPDF = () => {
    // Já está sendo exibido na prévia
    setToastMessage("Visualizando prévia da OS")
    setShowToast(true)
    setTimeout(() => setShowToast(false), 2000)
  }

  const buildOSDocumentHtml = (contentHtml: string, osNumberValue: string) =>
    buildPrintDocument(contentHtml, `OS ${osNumberValue}`)

  const openAndPrintSavedOS = (contentHtml: string, osNumberValue: string) => {
    if (!contentHtml) return false
    const { serviceOrderHtml } = splitSavedOSDocumentHtml(contentHtml)
    if (!serviceOrderHtml) return false
    return openPrintWindow(serviceOrderHtml, `OS ${osNumberValue}`)
  }

  const openAndPrintSavedCertificate = (contentHtml: string, osNumberValue: string) => {
    if (!contentHtml) return false
    const { certificateHtml } = splitSavedOSDocumentHtml(contentHtml)
    if (!certificateHtml) return false
    return openCertificatePrintWindow(certificateHtml, `Certificado ${osNumberValue}`)
  }

  const abrirEImprimirRecibo = (params: ReciboDocumentoParams) => {
    return openPrintDocument(buildReciboDocumentHtml(params))
  }

  const handleImprimirOS = () => {
    window.print()
    if (osStatus === "gerada") {
      setOsStatus("impressa")
    }
    setToastMessage("Enviando OS para impressão...")
    setShowToast(true)
    setTimeout(() => setShowToast(false), 2000)
  }
  const handleMarcarEntregue = () => {
    setOsStatus("entregue_tecnico")
    setToastMessage("OS marcada como entregue ao tecnico!")
    setShowToast(true)
    setTimeout(() => setShowToast(false), 3000)
  }

  const handleOpenBaixaServicoModal = () => {
    const consumoPorProduto = consumos.reduce<Record<string, { quantidade: number; observacao: string }>>((acc, consumo) => {
      const current = acc[consumo.produtoId]
      if (current) {
        acc[consumo.produtoId] = {
          quantidade: current.quantidade + consumo.quantidade,
          observacao: current.observacao || consumo.observacao || "",
        }
      } else {
        acc[consumo.produtoId] = {
          quantidade: consumo.quantidade,
          observacao: consumo.observacao || "",
        }
      }
      return acc
    }, {})

    const draftInicial: Record<string, { quantidade: string; observacao: string }> = {}
    estoqueBase.forEach((item) => {
      const consumoAtual = consumoPorProduto[item.id]
      draftInicial[item.id] = {
        quantidade: consumoAtual ? String(consumoAtual.quantidade) : "",
        observacao: consumoAtual?.observacao || "",
      }
    })

    setBaixaDraft(draftInicial)
    setBaixaError("")
    setBaixaStep(1)
    setShowBaixaServicoModal(true)
  }

  const handleBaixaDraftChange = (itemId: string, field: "quantidade" | "observacao", value: string) => {
    setBaixaDraft((prev) => ({
      ...prev,
      [itemId]: {
        quantidade: prev[itemId]?.quantidade || "",
        observacao: prev[itemId]?.observacao || "",
        [field]: value,
      },
    }))
    if (baixaError) {
      setBaixaError("")
    }
  }

  const itensSelecionadosBaixa = estoqueBase
    .map((item) => {
      const quantidade = Number.parseFloat(baixaDraft[item.id]?.quantidade || "0")
      if (!Number.isFinite(quantidade) || quantidade <= 0) {
        return null
      }
      return {
        item,
        quantidade,
        observacao: baixaDraft[item.id]?.observacao || "",
      }
    })
    .filter((entry): entry is { item: ItemEstoque; quantidade: number; observacao: string } => entry !== null)

  const handleAvancarBaixaStep = () => {
    if (itensSelecionadosBaixa.length === 0) {
      setBaixaError("Informe ao menos um item consumido para dar baixa no servico.")
      return
    }

    const itemComSaldoInsuficiente = itensSelecionadosBaixa.find(({ item, quantidade }) => quantidade > item.estoqueAtual)
    if (itemComSaldoInsuficiente) {
      setBaixaError(
        `Quantidade informada para ${itemComSaldoInsuficiente.item.nome} excede o saldo disponivel (${itemComSaldoInsuficiente.item.estoqueAtual} ${itemComSaldoInsuficiente.item.unidadePadrao}).`
      )
      return
    }

    setBaixaError("")
    setBaixaStep(2)
  }

  const handleConfirmarBaixaServico = () => {
    const novosConsumos: ConsumoItem[] = itensSelecionadosBaixa.map(({ item, quantidade, observacao }, index) => ({
      id: `baixa-${Date.now()}-${index}`,
      produtoId: item.id,
      produtoNome: item.nome,
      categoria: item.categoria,
      quantidade,
      unidade: item.unidadePadrao,
      estoqueAntes: item.estoqueAtual,
      saldoEstimado: item.estoqueAtual - quantidade,
      observacao,
    }))

    const novoEstoque = estoqueBase.map((item) => {
      const selecionado = itensSelecionadosBaixa.find(({ item: baseItem }) => baseItem.id === item.id)
      if (!selecionado) {
        return { ...item }
      }
      return {
        ...item,
        estoqueAtual: item.estoqueAtual - selecionado.quantidade,
      }
    })

    setConsumos(novosConsumos)
    setEstoqueSimulado(novoEstoque)
    setShowBaixaServicoModal(false)
    setBaixaStep(1)
    setToastMessage("Baixa do servico registrada em estado local.")
    setShowToast(true)
    setTimeout(() => setShowToast(false), 2500)
  }

  const handleUploadAssinado = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setArquivoAssinado(file)
      setOsStatus("assinada_digitalizada")
      setToastMessage("OS assinada anexada com sucesso!")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
    }
  }

  const handleVerOSAgendada = (servico: ServicoAgendado) => {
    setSelectedAgendadaOS({
      osNumber: servico.osNumber,
      servico: servico.servico,
      cliente: servico.cliente,
      local: servico.local,
      data: servico.data,
      horario: servico.horario,
      tecnico: servico.tecnico,
      status: servico.status,
      osStatus: servico.osStatus,
      osFingerprint: servico.osFingerprint,
      osDocumentoHtml: servico.osDocumentoHtml,
    })
    setShowOSViewerModal(true)
  }

  const handleVerOSGarantia = (servicoId: string) => {
    const servico = servicosAgendados.find((item) => item.id === servicoId)
    if (servico) handleVerOSAgendada(servico)
  }

  const handleRenovarGarantia = async (garantia: GarantiaServicoItem) => {
    const origem = servicosAgendados.find((item) => item.id === garantia.servicoId)
    if (!origem?.osFormData) return
    try {
      const clienteRow = garantia.clienteId ? await getClienteSupabase(garantia.clienteId) : null
      const cliente = clienteRow ? mapClienteToServicoView(clienteRow) : null
      const locais = clienteRow ? (buildLocaisPorCliente([clienteRow])[clienteRow.id || ""] || []) : []
      const formData = origem.osFormData
      setClienteSelecionado(cliente)
      setLocaisCliente(locais)
      setServiceRequest({
        ...formData.serviceRequest,
        clientId: cliente?.id || formData.serviceRequest.clientId,
        schedule: { ...formData.serviceRequest.schedule, date: "", startTime: "", endTime: "", teamIds: [] },
        attachments: [],
      })
      setObservacoesAcesso(formData.observacoesAcesso || "")
      setTipoAtividadeCliente(
        formData.tipoAtividadeCliente || resolveLocalActivity(locais.find((local) => local.id === formData.serviceRequest.locationId))
      )
      setDadosTecnicosVetores(formData.dadosTecnicosVetores)
      setDadosTecnicosLimpeza(formData.dadosTecnicosLimpeza)
      setDadosTecnicosDesentupimento(formData.dadosTecnicosDesentupimento)
      setConsumos([])
      setRascunhoAtualId(null)
      setServicoEmEdicaoId(null)
      setOsNumber("")
      setOsStatus("a_gerar")
      setCurrentStep(1)
      setActiveTab("nova-solicitacao")
      setToastMessage(`Renovação de ${garantia.cobertura} preparada. Informe a nova data e a equipe.`)
      setShowToast(true)
      setTimeout(() => setShowToast(false), 4500)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } catch (error) {
      setPageError(getErrorMessage(error))
    }
  }

  const handleEditarOSAgendada = async (servico: ServicoAgendado) => {
    if (!servico.osFormData) {
      setToastMessage("Esta OS foi criada antes do suporte a edicao por formulario e nao possui os dados estruturados necessarios.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 4500)
      return
    }

    try {
      setPageError("")
      const clienteRow = servico.clienteId ? await getClienteSupabase(servico.clienteId) : null
      const cliente = clienteRow ? mapClienteToServicoView(clienteRow) : null
      const locais = clienteRow ? (buildLocaisPorCliente([clienteRow])[clienteRow.id || ""] || []) : []
      const formData = servico.osFormData

      setClienteSelecionado(cliente)
      setLocaisCliente(locais)
      setServiceRequest({ ...formData.serviceRequest, attachments: [] })
      setObservacoesAcesso(formData.observacoesAcesso || "")
      setTipoAtividadeCliente(
        formData.tipoAtividadeCliente || resolveLocalActivity(locais.find((local) => local.id === formData.serviceRequest.locationId))
      )
      setDadosTecnicosVetores(formData.dadosTecnicosVetores)
      setDadosTecnicosLimpeza(formData.dadosTecnicosLimpeza)
      setDadosTecnicosDesentupimento(formData.dadosTecnicosDesentupimento)
      setConsumos(formData.consumos || [])
      setRascunhoAtualId(null)
      setServicoEmEdicaoId(servico.id)
      setOsNumber(servico.osNumber)
      setOsStatus(servico.osStatus === "cancelada" ? "gerada" : servico.osStatus)
      setDataGeracao(new Date().toLocaleDateString("pt-BR"))
      setOsDocumentoHtmlSnapshot("")
      setErrors({})
      setCurrentStep(1)
      setActiveTab("nova-solicitacao")
      window.scrollTo({ top: 0, behavior: "smooth" })
    } catch (error) {
      console.error("Falha ao carregar OS para edicao", error)
      setPageError(getErrorMessage(error))
    }
  }

  const handleImprimirOSAgendada = async (servico: ServicoAgendado) => {
    const impresso = openAndPrintSavedOS(servico.osDocumentoHtml || "", servico.osNumber)

    if (!impresso) {
      handleVerOSAgendada(servico)
      setToastMessage(`A OS ${servico.osNumber} nao possui anexo salvo. Gere novamente para anexar o documento.`)
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
      return
    }

    if (servico.osStatus === "gerada") {
      try {
        setPageError("")
        await persistServicoAgendado({ ...servico, osStatus: "impressa" })
      } catch (error) {
        console.error("Falha ao atualizar status de impressao da OS", error)
        setPageError(getErrorMessage(error))
      }
    }

    setToastMessage(`Impressao da ${servico.osNumber} enviada.`)
    setShowToast(true)
    setTimeout(() => setShowToast(false), 2000)
  }

  const handleImprimirCertificadoAgendado = (servico: ServicoAgendado) => {
    const impresso = openAndPrintSavedCertificate(servico.osDocumentoHtml || "", servico.osNumber)
    setToastMessage(impresso
      ? `Impressao do certificado da ${servico.osNumber} enviada.`
      : `A ${servico.osNumber} nao possui certificado salvo.`)
    setShowToast(true)
    setTimeout(() => setShowToast(false), 3000)
  }

  const handleVerReciboAgendado = (servico: ServicoAgendado) => {
    const clienteDoRecibo = clientesData.find((c) => c.id === servico.clienteId)
    abrirEImprimirRecibo({
      osNumber: servico.osNumber,
      clienteNome: servico.cliente,
      clienteEndereco: servico.local,
      clienteCpfCnpj: clienteDoRecibo?.cpfCnpj || "",
      clienteEmail: clienteDoRecibo?.email || "",
      valor: servico.billingValue || 0,
      dataEmissao: servico.data,
      descricaoServico: servico.servico,
      descricaoTipo: getTipoNome(servico.tipo),
    })
  }

  const persistServicoAgendado = async (
    servico: ServicoAgendado & {
      osAssinadaNome?: string
      osAssinadaMimeType?: string
      osAssinadaStorageBucket?: string
      osAssinadaStoragePath?: string
      osAssinadaTamanho?: number
    },
  ): Promise<{ saved: ServicoSupabaseItem; financeiroErro?: string }> => {
    const saved = await upsertServicoSupabase({
      id: servico.id,
      osNumber: servico.osNumber,
      clienteId: servico.clienteId || "",
      cliente: servico.cliente,
      servico: servico.servico,
      tipo: servico.tipo || "outro",
      local: servico.local,
      data: toIsoDate(servico.data) || servico.data,
      horario: servico.horario,
      tecnico: servico.tecnico,
      status: mapAgendadoStatusToFlow(servico.status),
      osStatus: servico.osStatus,
      osAssinada: servico.osFoiAssinada,
      baixaObservacao: servico.responsavelBaixa || "",
      osFingerprint: servico.osFingerprint || "",
      osDocumentoHtml: servico.osDocumentoHtml || "",
      osFormData: servico.osFormData as unknown as Record<string, unknown> | null,
      responsavelBaixa: servico.responsavelBaixa || "",
      osAssinadaNome: servico.osAssinadaNome || "",
      osAssinadaMimeType: servico.osAssinadaMimeType || "",
      osAssinadaStorageBucket: servico.osAssinadaStorageBucket || "",
      osAssinadaStoragePath: servico.osAssinadaStoragePath || "",
      osAssinadaTamanho: servico.osAssinadaTamanho || 0,
      cobrancaModo: servico.billingMode || "contrato",
      contratoId: servico.contractId || "",
      contratoItemId: servico.contractItemId || "",
      valorCobranca: servico.billingValue || 0,
      formaPagamento: servico.paymentMethod || "",
      tipoDocumentoCobranca: servico.billingDocument || "",
      motivoAdicional: servico.additionalReason || "",
      cobrancaAprovada: Boolean(servico.billingApproved),
    })

    setServicosDb((prev) => {
      const next = prev.some((item) => item.id === saved.id) ? prev.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...prev]
      return next
    })

    // Sync Google Calendar (fire-and-forget, não bloqueia o fluxo)
    ;(async () => {
      try {
        const supabase = getSupabaseBrowserClient()
        const { data: sessionData } = await supabase.auth.getSession()
        const token = sessionData.session?.access_token
        if (!token) return

        const isUpdate = !!servico.id
        const gcalRow = isUpdate
          ? await supabase.from("servicos").select("google_event_id").eq("id", saved.id).maybeSingle()
          : { data: null }
        const existingGcalId = (gcalRow as any)?.data?.google_event_id

        await fetch("/api/google-calendar/sync", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            action: isUpdate && existingGcalId ? "update" : "create",
            servicoId: saved.id,
            googleEventId: existingGcalId,
            summary: `OS: ${saved.servico} — ${saved.cliente}`,
            description: `Técnico: ${saved.tecnico}\nLocal: ${saved.local}\nHorário: ${saved.horario}`,
            data: saved.data,
            horario: saved.horario,
          }),
        })
      } catch {
        // Silencioso — falha no sync não impede o salvamento do serviço
      }
    })()

    if (servico.registerRevenueInCashFlow && saved.cobrancaModo !== "contrato") {
      if (saved.valorCobranca <= 0) {
        return { saved, financeiroErro: "Informe um valor maior que zero para registrar a cobrança no Financeiro." }
      }
      try {
        await upsertReceitaServicoSupabase({
          servicoId: saved.id,
          clienteId: saved.clienteId || undefined,
          contratoId: undefined,
          categoriaId: servico.revenueCategoryId,
          categoria: categoriasFinanceirasReceita.find((item) => item.id === servico.revenueCategoryId)?.nome,
          descricao: `${saved.servico} - ${saved.cliente}`,
          valor: saved.valorCobranca,
          dataCompetencia: saved.data,
          dataVencimento: saved.data,
          formaPagamento: saved.formaPagamento || undefined,
          quantidadeParcelas: servico.billingInstallments || 1,
          documentoTipo: saved.tipoDocumentoCobranca || undefined,
          observacoes: saved.motivoAdicional || undefined,
        })
      } catch (err) {
        console.error("Falha ao registrar cobrança no Financeiro", err)
        return { saved, financeiroErro: "A cobrança não foi registrada. Abra o Financeiro e tente novamente." }
      }
    } else if (saved.cobrancaModo === "contrato" && servico.id) {
      // OS coberta pelo contrato não gera receita própria.
      try {
        await cancelReceitaProgramadaServicoSupabase(saved.id)
      } catch (err) {
        console.error("Falha ao remover cobrança adicional da OS coberta pelo contrato", err)
        return { saved, financeiroErro: "A OS foi salva, mas a cobrança adicional anterior continua programada no Financeiro." }
      }
    }

    return { saved }
  }

  const handleAtualizarStatusAgendada = async (id: string, status: StatusAgendado) => {
    const servicoAtual = servicosAgendados.find((servico) => servico.id === id)
    if (!servicoAtual) return

    let osStatusAtualizado = servicoAtual.osStatus
    if (status === "em_execucao") {
      osStatusAtualizado = "entregue_tecnico"
    }
    if (status === "concluido") {
      osStatusAtualizado = "assinada_digitalizada"
    }

    const atualizado = {
      ...servicoAtual,
      status,
      osStatus: osStatusAtualizado,
    }

    try {
      setPageError("")
      await persistServicoAgendado(atualizado)
    } catch (error) {
      console.error("Falha ao atualizar status da OS", error)
      setPageError(getErrorMessage(error))
    }
  }

  const handleSolicitarBaixaAgendada = (id: string) => {
    setServicoBaixaPendenteId(id)
    setBaixaAgendadaAssinada("sim")
    setBaixaAgendadaResponsavel("")
    setBaixaAgendadaArquivo(null)
    setBaixaAgendadaError("")
    setShowBaixaAgendadaModal(true)
  }

  const handleSolicitarCancelamento = (id: string) => {
    setServicoCancelamentoPendenteId(id)
    setCancelamentoResponsavel("")
    setCancelamentoMotivo("")
    setCancelamentoError("")
    setShowCancelamentoModal(true)
  }

  const handleConfirmarBaixaAgendada = async () => {
    const responsavel = baixaAgendadaResponsavel.trim()
    const assinada = baixaAgendadaAssinada === "sim"
    if (!servicoBaixaPendenteId) {
      setBaixaAgendadaError("Servico nao encontrado para baixa.")
      return
    }
    if (!responsavel) {
      setBaixaAgendadaError("Informe o responsavel.")
      return
    }
    if (assinada && !baixaAgendadaArquivo) {
      setBaixaAgendadaError("Anexe a OS assinada antes de confirmar a baixa.")
      return
    }

    const servicoAtual = servicosAgendados.find((servico) => servico.id === servicoBaixaPendenteId)
    if (!servicoAtual) {
      setBaixaAgendadaError("Servico nao encontrado para baixa.")
      return
    }

    try {
      setPageError("")
      const anexoAssinado = assinada && baixaAgendadaArquivo
        ? await uploadOSAssinadaServicoSupabase({
            servicoId: servicoAtual.id,
            clienteId: servicoAtual.clienteId,
            arquivo: baixaAgendadaArquivo,
          })
        : null

      await persistServicoAgendado({
        ...servicoAtual,
        status: "concluido",
        osStatus: assinada ? "assinada_digitalizada" : "entregue_tecnico",
        osFoiAssinada: assinada,
        responsavelBaixa: responsavel,
        osAssinadaNome: anexoAssinado?.nome || "",
        osAssinadaMimeType: anexoAssinado?.mimeType || "",
        osAssinadaStorageBucket: anexoAssinado?.storageBucket || "",
        osAssinadaStoragePath: anexoAssinado?.storagePath || "",
        osAssinadaTamanho: anexoAssinado?.tamanho || 0,
      })

      setShowBaixaAgendadaModal(false)
      setServicoBaixaPendenteId(null)
      setBaixaAgendadaArquivo(null)
      setBaixaAgendadaError("")
      setToastMessage("Baixa da OS registrada com sucesso.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 2000)
    } catch (error) {
      console.error("Falha ao dar baixa na OS", error)
      setBaixaAgendadaError(getErrorMessage(error))
    }
  }

  const handleExcluirOSAgendada = async (id: string) => {
    const alvo = servicosAgendados.find((item) => item.id === id)
    if (!alvo) return

    const ok = window.confirm(`Deseja excluir a ${alvo.osNumber}? Esta acao nao pode ser desfeita.`)
    if (!ok) return

    try {
      setPageError("")
      await deleteServicoSupabase(id)
      setServicosDb((prev) => prev.filter((item) => item.id !== id))
      if (selectedAgendadaOS?.osNumber === alvo.osNumber) {
        setShowOSViewerModal(false)
        setSelectedAgendadaOS(null)
      }
      setToastMessage(`${alvo.osNumber} excluida com sucesso.`)
      setShowToast(true)
      setTimeout(() => setShowToast(false), 2000)
    } catch (error) {
      console.error("Falha ao excluir OS", error)
      setPageError(getErrorMessage(error))
    }
  }

  const handleConfirmarCancelamento = async () => {
    const responsavel = cancelamentoResponsavel.trim()
    const motivo = cancelamentoMotivo.trim()

    if (!servicoCancelamentoPendenteId) {
      setCancelamentoError("Servico nao encontrado para cancelamento.")
      return
    }
    if (!responsavel) {
      setCancelamentoError("Informe o responsavel pelo cancelamento.")
      return
    }
    if (!motivo) {
      setCancelamentoError("Informe o motivo do cancelamento.")
      return
    }

    const servicoAtual = servicosAgendados.find((servico) => servico.id === servicoCancelamentoPendenteId)
    if (!servicoAtual) {
      setCancelamentoError("Servico nao encontrado para cancelamento.")
      return
    }

    try {
      setPageError("")
      await persistServicoAgendado({
        ...servicoAtual,
        status: "cancelado",
        osStatus: "cancelada",
        responsavelBaixa: `${responsavel} | Motivo: ${motivo}`,
      })
      await cancelLancamentoServicoSupabase(servicoAtual.id, `Cancelado por ${responsavel}. Motivo: ${motivo}`)

      setShowCancelamentoModal(false)
      setServicoCancelamentoPendenteId(null)
      setCancelamentoResponsavel("")
      setCancelamentoMotivo("")
      setCancelamentoError("")
      setToastMessage("OS cancelada com sucesso.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 2000)
    } catch (error) {
      console.error("Falha ao cancelar a OS", error)
      setCancelamentoError(getErrorMessage(error))
    }
  }

  const gerarFingerprintAgendamento = () => {
    const clienteId = clienteSelecionado?.id || ""
    const servico = (serviceRequest.serviceName || "").trim().toLowerCase()
    const tipo = serviceRequest.serviceType || "outro"
    const data = serviceRequest.schedule.date || ""
    const inicio = serviceRequest.schedule.startTime || ""
    const fim = serviceRequest.schedule.endTime || ""
    const localId = serviceRequest.locationId || ""
    return [clienteId, servico, tipo, data, inicio, fim, localId].join("|")
  }

  const criarOSFormData = (): OSFormData => {
    const { attachments: _attachments, ...requestSemAnexos } = serviceRequest
    return {
      serviceRequest: requestSemAnexos,
      observacoesAcesso,
      dadosTecnicosVetores,
      dadosTecnicosLimpeza,
      dadosTecnicosDesentupimento,
      consumos,
      tipoAtividadeCliente,
    }
  }

  const concluirFluxoAgendamento = () => {
    setRascunhoAtualId(null)
    setOsNumber("")
    setOsStatus("a_gerar")
    setDataGeracao(null)
    setOsDocumentoHtmlSnapshot("")
    setCertificadoGerado(false)
    setServicoEmEdicaoId(null)
    setCurrentStep(1)
    setActiveTab("agendados")
  }

const handleConfirmarAgendamentoFinal = async () => {
    if (isFinalizandoAgendamento) return
    setIsFinalizandoAgendamento(true)

    if (!osDocumentoHtmlSnapshot) {
      setToastMessage("A prévia ainda está sendo preparada. Aguarde alguns segundos e tente novamente. A O.S. não foi gerada.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 2500)
      setIsFinalizandoAgendamento(false)
      return
    }

    const osFingerprint = gerarFingerprintAgendamento()
    const localTexto = localSelecionado
      ? `${localSelecionado.nome} - ${localSelecionado.endereco}, ${localSelecionado.numero}`
      : "Local nao informado"
    const dataFormatada = serviceRequest.schedule.date
      ? formatDateOnlyBR(serviceRequest.schedule.date)
      : "-"
    const horarioFormatado = `${serviceRequest.schedule.startTime || "--:--"} - ${serviceRequest.schedule.endTime || "--:--"}`

    const osExistente = servicosAgendados.find((item) => {
      if (item.id === servicoEmEdicaoId) return false
      // OS canceladas nao contam como duplicidade: permite refazer a OS.
      if (item.status === "cancelado" || item.osStatus === "cancelada") return false
      if (item.osFingerprint && item.osFingerprint === osFingerprint) return true

      if (!item.osFingerprint) {
        return (
          (item.clienteId || "") === (clienteSelecionado?.id || "") &&
          item.servico.trim().toLowerCase() === (serviceRequest.serviceName || "").trim().toLowerCase() &&
          item.tipo === (serviceRequest.serviceType || "outro") &&
          item.data === dataFormatada &&
          item.horario === horarioFormatado &&
          item.local === localTexto
        )
      }

      return false
    })

    if (osExistente) {
      setToastMessage(`Este agendamento já possui a ${osExistente.osNumber}. Nenhuma nova O.S. foi gerada.`)
      setShowToast(true)
      setTimeout(() => {
        setShowToast(false)
        concluirFluxoAgendamento()
      }, 2000)
      setIsFinalizandoAgendamento(false)
      return
    }
    const servicoOriginal = servicoEmEdicaoId
      ? servicosAgendados.find((item) => item.id === servicoEmEdicaoId)
      : undefined
    const novoServico: ServicoAgendado = {
      ...servicoOriginal,
      id: servicoEmEdicaoId || "",
      osNumber: servicoOriginal?.osNumber || osNumber,
      cliente: clienteSelecionado?.nome || "Cliente nao informado",
      clienteId: clienteSelecionado?.id,
      servico: serviceRequest.serviceName || "Servico sem nome",
      tipo: serviceRequest.serviceType || "outro",
      local: localTexto,
      data: dataFormatada,
      horario: horarioFormatado,
      tecnico: nomesResponsaveisSelecionados.join(", ") || "Responsavel nao informado",
      status: servicoOriginal?.status || "agendado",
      osStatus: servicoOriginal?.osStatus || "gerada",
      osFingerprint,
      osDocumentoHtml: osDocumentoHtmlSnapshot,
      osFormData: criarOSFormData(),
      billingMode: serviceRequest.billing.mode,
      contractId: serviceRequest.billing.mode === "contrato" ? serviceRequest.billing.contractId : "",
      contractItemId: serviceRequest.billing.mode === "contrato" ? serviceRequest.billing.contractItemId : "",
      billingValue: Number(String(serviceRequest.billing.price || "0").replace(/\./g, "").replace(",", ".")) || 0,
      paymentMethod: serviceRequest.billing.paymentMethod,
      billingInstallments: Math.max(1, Number.parseInt(serviceRequest.billing.installments || "1", 10) || 1),
      billingDocument: isBillingDireto(serviceRequest.billing.mode)
        ? serviceRequest.billing.billingDocument === "nota_fiscal"
          ? "nota_fiscal"
          : serviceRequest.billing.paymentMethod === "boleto"
            ? "boleto"
            : "recibo"
        : "",
      additionalReason: serviceRequest.billing.mode === "adicional" ? serviceRequest.billing.additionalReason : "",
      billingApproved: serviceRequest.billing.mode === "avulso" ? true : Boolean(serviceRequest.billing.approved),
      registerRevenueInCashFlow: Boolean(serviceRequest.billing.registerRevenueInCashFlow),
      revenueCategoryId: serviceRequest.billing.revenueCategoryId,
      notifyEmail: Boolean(serviceRequest.billing.notifyEmail),
      notifyWhatsapp: Boolean(serviceRequest.billing.notifyWhatsapp),
    }
    try {
      setPageError("")
      const { saved, financeiroErro } = await persistServicoAgendado(novoServico)
      setOsNumber(saved.osNumber)
      setDataGeracao(new Date().toLocaleDateString("pt-BR"))
      if (rascunhoAtualId) {
        const rascunhoFinalizadoId = rascunhoAtualId
        setRascunhoAtualId(null)
        void deleteServicoRascunhoSupabase(rascunhoFinalizadoId)
          .then(() => setRascunhos((prev) => prev.filter((item) => item.id !== rascunhoFinalizadoId)))
          .catch((error) => console.error("Falha ao remover rascunho já finalizado", error))
      }

      if (
        isBillingDireto(serviceRequest.billing.mode) &&
        serviceRequest.billing.billingDocument === "recibo" &&
        serviceRequest.billing.issueReceipt
      ) {
        abrirEImprimirRecibo({
          osNumber: saved.osNumber,
          clienteNome: clienteSelecionado?.nome || "Cliente não informado",
          clienteEndereco: localSelecionado
            ? `${localSelecionado.endereco}, ${localSelecionado.numero} - ${localSelecionado.bairro} - ${localSelecionado.cidade}/${localSelecionado.estado} - Cep : ${localSelecionado.cep}`
            : "-",
          clienteCpfCnpj: clienteSelecionado?.cpfCnpj || "",
          clienteEmail: clienteSelecionado?.email || "",
          valor: novoServico.billingValue || 0,
          dataEmissao: new Date().toLocaleDateString("pt-BR"),
          descricaoServico: serviceRequest.serviceName || "Serviço sem nome",
          descricaoTipo: getTipoNome(serviceRequest.serviceType),
        })
      }

      if (financeiroErro) {
        setPageError(`${saved.osNumber} gerada com sucesso. ${financeiroErro}`)
        setToastMessage(`${saved.osNumber} foi gerada. Verifique o aviso sobre a cobrança.`)
        setShowToast(true)
        setTimeout(() => { setShowToast(false); concluirFluxoAgendamento() }, 4000)
      } else if (isTipoPragas(serviceRequest.serviceType) && consumos.length === 0) {
        setToastMessage(`${saved.osNumber} foi gerada. Os produtos utilizados podem ser informados após a execução.`)
        setShowToast(true)
        setTimeout(() => {
          setShowToast(false)
          setToastMessage(`${saved.osNumber} confirmada e pronta para execução.`)
          setShowToast(true)
          setTimeout(() => {
            setShowToast(false)
            concluirFluxoAgendamento()
          }, 2000)
        }, 3000)
      } else {
        setToastMessage(servicoEmEdicaoId ? `${saved.osNumber} atualizada com sucesso.` : `${saved.osNumber} gerada e salva com sucesso.`)
        setShowToast(true)
        setTimeout(() => {
          setShowToast(false)
          concluirFluxoAgendamento()
        }, 2000)
      }
    } catch (error) {
      console.error("Falha ao gerar a OS", error)
      if (isOutdatedOSTemplateError(error)) {
        setPageError(servicoEmEdicaoId
          ? "O modelo da O.S. foi atualizado. Recarregue a página e abra a edição novamente para gerar uma nova prévia."
          : "O modelo da O.S. foi atualizado. Salve um rascunho, recarregue a página e gere a prévia novamente.")
        setToastMessage("Atualize a prévia da O.S. antes de confirmar.")
        setShowToast(true)
        setTimeout(() => setShowToast(false), 4500)
        return
      }
      setPageError("Não foi possível gerar a O.S. Nenhum número foi confirmado. Verifique sua conexão e tente novamente.")
      setToastMessage("A O.S. não foi gerada. Tente novamente.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 2500)
    } finally {
      setIsFinalizandoAgendamento(false)
    }
  }

  const temEquipeCaminhao = serviceRequest.schedule.teamIds.some((teamId) => equipesData.find((e) => e.id === teamId)?.tipo === "equipe_caminhao")
  const mostrarVeiculo = serviceRequest.serviceType === "esgotamento" || temEquipeCaminhao

  const getTipoNome = (serviceType: string): string => {
    if (!serviceType) return "-"
    return getTipoServicoAtual(serviceType)?.nome || serviceType
  }

  const handleSalvarTipo = async () => {
    if (!tipoForm.nome.trim()) { setTipoFormError("Informe o nome do tipo."); return }
    setTipoFormError("")
    try {
      const salvo = await upsertTipoServicoSupabase({ nome: tipoForm.nome, categoria: tipoForm.categoria })
      setTiposServico((prev) => [...prev.filter((t) => t.id !== salvo.id), salvo].sort((a, b) => a.nome.localeCompare(b.nome)))
      setTipoForm({ nome: "", categoria: "outro" })
    } catch (err) {
      setTipoFormError(err instanceof Error ? err.message : "Erro ao salvar tipo.")
    }
  }

  const handleExcluirTipo = async (id: string) => {
    try {
      await deleteTipoServicoSupabase(id)
      setTiposServico((prev) => prev.filter((t) => t.id !== id))
    } catch (err) {
      setTipoFormError(err instanceof Error ? err.message : "Erro ao excluir tipo.")
    }
  }
  const equipesSelecionadas = equipesData.filter((e) => serviceRequest.schedule.teamIds.includes(e.id))
  const nomesResponsaveisSelecionados = equipesSelecionadas.map((e) => e.nome)
  const veiculoSelecionado = veiculosData.find((v) => v.id === serviceRequest.schedule.vehicleId)
  const isServicoCupim = isTipoPragas(serviceRequest.serviceType) && (
    serviceRequest.serviceName.toLowerCase().includes("cupim") ||
    dadosTecnicosVetores.pragasAlvo.includes("cupins")
  )

  // Obter local selecionado
  const localSelecionado = locaisCliente.find(l => l.id === serviceRequest.locationId)

  const contratosDoCliente = contratosData.filter((c) => c.clienteId === serviceRequest.clientId)

  // Obter contrato selecionado
  const contratoSelecionado = contratosDoCliente.find((c) => c.id === serviceRequest.billing.contractId)

  const certificadoEhLimpeza =
    isTipoHigienizacao(serviceRequest.serviceType) ||
    isTipoReservatorioPotavel(serviceRequest.serviceType)

  const podeGerarCertificado =
    isTipoPragas(serviceRequest.serviceType) ||
    certificadoEhLimpeza ||
    isTipoGordura(serviceRequest.serviceType)

  const semGarantia = servicoSemGarantia(
    getTipoServicoAtual(serviceRequest.serviceType)?.nome || serviceRequest.serviceName,
  )

  const certificadoGarantiaData = useMemo<CertificadoGarantiaData | undefined>(() => {
    if (!podeGerarCertificado || !clienteSelecionado) return undefined

    const dataBase = serviceRequest.schedule.date
      ? parseDateOnlyLocal(serviceRequest.schedule.date)
      : new Date()
    const garantiaInformada = Number.parseInt(serviceRequest.warrantyDays || "0", 10)
    const temGarantiaInformada = Number.isFinite(garantiaInformada) && garantiaInformada > 0

    const enderecoCompleto = localSelecionado
      ? `${localSelecionado.endereco} ${localSelecionado.numero}`.trim()
      : ""

    const nomeServicoCertificado = getTipoServicoAtual(serviceRequest.serviceType)?.nome || serviceRequest.serviceName || "-"
    const garantiaLabel = (amount: number, unit: ServiceRequest["warrantyUnit"]) =>
      `${String(amount).padStart(2, "0")} ${unit === "anos" ? "Ano(s)" : unit === "meses" ? "Mes(es)" : "Dia(s)"}`

    let tipoServico: CertificadoGarantiaData["tipoServico"]
    let vetores: CertificadoGarantiaData["vetores"]
    let observacoes: string
    let responsavel: string

    if (certificadoEhLimpeza) {
      tipoServico = "limpeza"
      // Periodicidade legal (Decreto RJ 20356/94): limpeza e higienizacao SEMESTRAL, salvo garantia informada
      const amount = temGarantiaInformada ? garantiaInformada : 6
      const unit = temGarantiaInformada ? serviceRequest.warrantyUnit : "meses"
      const proximaHigienizacao = formatDateBR(addWarrantyToDate(dataBase, amount, unit))

      vetores = [{
        vetor: nomeServicoCertificado,
        garantia: garantiaLabel(amount, unit),
        vencimento: proximaHigienizacao,
      }]
      observacoes = serviceRequest.notes.trim()
      responsavel = dadosTecnicosLimpeza.aplicador || nomesResponsaveisSelecionados[0] || ""
    } else if (isTipoGordura(serviceRequest.serviceType)) {
      tipoServico = "gordura"
      const amount = temGarantiaInformada ? garantiaInformada : 3
      const unit = temGarantiaInformada ? serviceRequest.warrantyUnit : "meses"
      const vencimentoPadrao = formatDateBR(addWarrantyToDate(dataBase, amount, unit))
      vetores = [{
        vetor: nomeServicoCertificado,
        garantia: garantiaLabel(amount, unit),
        vencimento: vencimentoPadrao,
      }]
      observacoes = [
        serviceRequest.notes.trim(),
        dadosTecnicosDesentupimento.observacoes.trim(),
      ].filter(Boolean).join("\n")
      responsavel = dadosTecnicosDesentupimento.tecnico || nomesResponsaveisSelecionados[0] || ""
    } else {
      tipoServico = "pragas"
      const pragas: PragaAlvo[] = dadosTecnicosVetores.pragasAlvo.length > 0 ? dadosTecnicosVetores.pragasAlvo : ["outros"]

      vetores = pragas.map((praga) => {
        const fallbackMeses = praga === "cupins" ? 24 : 3
        const garantiaPorPraga = dadosTecnicosVetores.garantiasPorPraga?.[praga]
        const garantiaPorPragaQuantidade = Number.parseInt(garantiaPorPraga?.quantidade || "0", 10)
        const temGarantiaPorPraga = Number.isFinite(garantiaPorPragaQuantidade) && garantiaPorPragaQuantidade > 0
        const amount = temGarantiaPorPraga
          ? garantiaPorPragaQuantidade
          : temGarantiaInformada
            ? garantiaInformada
            : fallbackMeses
        const unit = temGarantiaPorPraga
          ? garantiaPorPraga?.unidade || "meses"
          : temGarantiaInformada
            ? serviceRequest.warrantyUnit
            : "meses"
        const vencimento = addWarrantyToDate(dataBase, amount, unit)
        const unitLabel = unit === "anos" ? "Ano(s)" : unit === "meses" ? "Mes(es)" : "Dia(s)"

        return {
          vetor: certificadoPragaLabels[praga] || praga,
          garantia: `${String(amount).padStart(2, "0")} ${unitLabel}`,
          vencimento: formatDateBR(vencimento),
        }
      })
      observacoes = [
        serviceRequest.notes.trim(),
        dadosTecnicosVetores.descricaoServico.trim(),
      ].filter(Boolean).join("\n")
      responsavel = dadosTecnicosVetores.aplicador || nomesResponsaveisSelecionados[0] || ""
    }

    return {
      tipoServico,
      osNumber: osNumberPreview,
      dataServico: formatDateBR(dataBase),
      cliente: clienteSelecionado.nome,
      pedido: contratoSelecionado?.numero || "",
      endereco: enderecoCompleto,
      bairro: localSelecionado?.bairro || "",
      cidade: localSelecionado?.cidade || "",
      estado: localSelecionado?.estado || "",
      cep: localSelecionado?.cep || "",
      cpfCnpj: clienteSelecionado.cpfCnpj,
      vetores,
      localEmissao: localSelecionado?.cidade || "Niteroi",
      dataEmissaoExtenso: formatDateLongBR(dataBase),
      responsavel,
      observacoes,
    }
  }, [
    podeGerarCertificado,
    certificadoEhLimpeza,
    clienteSelecionado,
    contratoSelecionado,
    serviceRequest.schedule.date,
    serviceRequest.warrantyDays,
    serviceRequest.warrantyUnit,
    serviceRequest.notes,
    serviceRequest.serviceType,
    dadosTecnicosVetores.pragasAlvo,
    dadosTecnicosVetores.garantiasPorPraga,
    dadosTecnicosVetores.descricaoServico,
    dadosTecnicosVetores.aplicador,
    dadosTecnicosLimpeza.reservatorios,
    dadosTecnicosLimpeza.aplicador,
    dadosTecnicosDesentupimento.servicos,
    dadosTecnicosDesentupimento.observacoes,
    dadosTecnicosDesentupimento.tecnico,
    localSelecionado,
    osNumberPreview,
    nomesResponsaveisSelecionados,
    tiposServico,
  ])

  useEffect(() => {
    if (!podeGerarCertificado) {
      setCertificadoGerado(false)
    }
  }, [podeGerarCertificado])

  const handleGerarCertificado = async () => {
    if (!certificadoGarantiaData) {
      setToastMessage("Preencha cliente, local e dados do servico antes de gerar o certificado.")
      setShowToast(true)
      setTimeout(() => setShowToast(false), 2500)
      return
    }

    if (osStatus === "a_gerar") {
      const generated = await handleGerarOS()
      if (!generated) return
    }

    setCertificadoGerado(true)
    setToastMessage("Certificado gerado com sucesso.")
    setShowToast(true)
    setTimeout(() => setShowToast(false), 2500)
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <ErpHeader />
      <main className="container mx-auto px-4 py-8 pb-32">
        {/* Cabeçalho */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground mb-2">Servicos</h1>
          <p className="text-muted-foreground">Gerencie solicitacoes, agendamentos e ordens de servico.</p>
        </div>
        {servicoEmEdicaoId ? (
          <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            Editando a OS <strong>{osNumber}</strong>. O mesmo numero sera mantido ao salvar.
          </div>
        ) : null}
        {pageError ? (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {pageError}
          </div>
        ) : null}

        {/* Abas superiores */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="nova-solicitacao">Nova Solicitacao</TabsTrigger>
            <TabsTrigger value="agendados">Servicos Agendados</TabsTrigger>
            <TabsTrigger value="garantias">Garantias</TabsTrigger>
            <TabsTrigger value="agenda">Agenda</TabsTrigger>
          </TabsList>

          <TabsContent value="nova-solicitacao" className="mt-0">
            {/* Stepper */}
        <div className="flex items-center justify-center gap-4 mb-8">
          {[
            { step: 1, label: "Dados do Serviço" },
            { step: 2, label: "Agendamento" },
            { step: 3, label: "Geração da OS (oficial)" }
          ].map((item, index) => (
            <div key={item.step} className="flex items-center">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                  currentStep === item.step
                    ? 'bg-primary text-primary-foreground'
                    : currentStep > item.step
                      ? 'bg-green-500 text-white'
                      : 'bg-muted text-muted-foreground'
                }`}>
                  {currentStep > item.step ? <CheckCircle className="h-4 w-4" /> : item.step}
                </div>
                <span className={`text-sm ${currentStep === item.step ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
                  {item.label}
                </span>
              </div>
              {index < 2 && <ArrowRight className="h-4 w-4 text-muted-foreground mx-4" />}
            </div>
          ))}
        </div>

        {currentStep === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* COLUNA ESQUERDA - Selecionar Cliente */}
            <Card className="lg:col-span-1">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5 text-primary" />
                  Selecionar Cliente
                </CardTitle>
                <CardDescription>Busque o cliente para o serviço</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                    <Label className="text-xs text-muted-foreground">Pesquisar cliente por</Label>
                    <Select value={clienteSearchField} onValueChange={(value) => { setClientesPage(1); setClienteSearchField(value as typeof clienteSearchField) }}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todos">Todos</SelectItem>
                        <SelectItem value="nome">Nome</SelectItem>
                        <SelectItem value="telefone">Telefone</SelectItem>
                        <SelectItem value="email">E-mail</SelectItem>
                        <SelectItem value="cpf_cnpj">CPF ou CNPJ</SelectItem>
                        <SelectItem value="endereco">Endereço</SelectItem>
                        <SelectItem value="contrato">Número do contrato</SelectItem>
                      </SelectContent>
                    </Select>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Ordenar por</Label>
                      <Select value={clienteSort} onValueChange={(value) => { setClientesPage(1); setClienteSort(value as typeof clienteSort) }}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="created_desc">Adicionados recentemente</SelectItem>
                          <SelectItem value="updated_desc">Atualizados recentemente</SelectItem>
                          <SelectItem value="created_asc">Adicionados há mais tempo</SelectItem>
                          <SelectItem value="updated_asc">Atualizados há mais tempo</SelectItem>
                          <SelectItem value="nome_asc">Nome: A a Z</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Digite o termo para buscar o cliente..."
                      value={searchTerm}
                      onChange={(e) => { setClientesPage(1); setSearchTerm(e.target.value) }}
                      className="pl-10"
                    />
                  </div>

                  {errors.cliente && (
                    <p className="text-sm text-destructive">{errors.cliente}</p>
                  )}

                  <div className="space-y-2 max-h-[350px] overflow-y-auto">
                    {isLoadingClientes ? (
                      <p className="py-4 text-center text-sm text-muted-foreground">Carregando...</p>
                    ) : clientesBuscaErro ? (
                      <p className="py-4 text-center text-sm text-destructive">{clientesBuscaErro}</p>
                    ) : filteredClientes.length === 0 ? (
                      <p className="py-4 text-center text-sm text-muted-foreground">
                        {searchTerm ? "Nenhum cliente encontrado para essa busca." : "Digite o nome do cliente para buscar."}
                      </p>
                    ) : (
                      filteredClientes.map((cliente) => (
                        <div
                          key={cliente.id}
                          onClick={() => void handleClienteSelect(cliente)}
                          className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                            clienteSelecionado?.id === cliente.id
                              ? 'border-primary bg-primary/5'
                              : 'border-border hover:border-primary/50'
                          }`}
                        >
                          <p className="font-medium">{cliente.nome}</p>
                          <p className="text-sm text-muted-foreground">{cliente.telefone}</p>
                          <p className="text-xs text-muted-foreground">{cliente.cpfCnpj}</p>
                        </div>
                      ))
                    )}
                  </div>

                  {!clientesCountKnown && !isLoadingClientes && !searchTerm ? (
                    <p className="text-xs text-muted-foreground">{clientesCountUnavailable ? "Total de clientes indisponível" : "Contando clientes..."}</p>
                  ) : null}
                  {(documentoSearchSemContagem ? clientesPage > 1 || clientesHasMore : clientesCountKnown && clientesTotalPages > 1) && (
                    <div className="flex items-center justify-between pt-2 border-t mt-2">
                      <Button variant="ghost" size="sm" className="gap-1 px-2"
                        onClick={() => setClientesPage((p) => Math.max(1, p - 1))}
                        disabled={clientesPage === 1 || isLoadingClientes}>
                        ← Ant.
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        {documentoSearchSemContagem ? `Página ${clientesPage}` : `${clientesPage}/${clientesTotalPages} (${clientesTotalCount.toLocaleString("pt-BR")} clientes)`}
                      </span>
                      <Button variant="ghost" size="sm" className="gap-1 px-2"
                        onClick={() => setClientesPage((p) => documentoSearchSemContagem ? p + 1 : Math.min(clientesTotalPages, p + 1))}
                        disabled={(documentoSearchSemContagem ? !clientesHasMore : clientesPage >= clientesTotalPages) || isLoadingClientes}>
                        Próx. →
                      </Button>
                    </div>
                  )}

                  {clienteSelecionado && (
                    <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                      <p className="text-sm font-medium text-green-700 dark:text-green-400">
                        Cliente Selecionado
                      </p>
                      <p className="text-sm">{clienteSelecionado.nome}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* COLUNA DIREITA - Formulario */}
            <div className="lg:col-span-2 space-y-6">
              {/* SECAO 1 - Informacoes do Servico */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <ClipboardList className="h-5 w-5 text-primary" />
                    Informações do Serviço
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="serviceName">Nome do Serviço *</Label>
                      <Input
                        id="serviceName"
                        value={serviceRequest.serviceName}
                        onChange={(e) => handleInputChange("serviceName", e.target.value)}
                        placeholder="Ex: Dedetização Residencial"
                        className={errors.serviceName ? "border-destructive" : ""}
                      />
                      {errors.serviceName && <p className="text-sm text-destructive">{errors.serviceName}</p>}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="serviceType">Tipo de Serviço *</Label>
                        {can("servicos.edit") && (
                          <button
                            type="button"
                            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => setShowTiposDialog(true)}
                          >
                            <Settings className="h-3 w-3" />
                            Gerenciar tipos
                          </button>
                        )}
                      </div>
                      <Select
                        value={serviceRequest.serviceType}
                        onValueChange={(value) => handleInputChange("serviceType", value)}
                      >
                        <SelectTrigger className={errors.serviceType ? "border-destructive" : ""}>
                          <SelectValue placeholder="Selecione o tipo" />
                        </SelectTrigger>
                        <SelectContent>
                          {tiposServico.map((tipo) => (
                            <SelectItem key={tipo.id} value={tipo.id}>
                              {tipo.nome}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {errors.serviceType && <p className="text-sm text-destructive">{errors.serviceType}</p>}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="notes">Descrição/Observações do Serviço</Label>
                    <Textarea
                      id="notes"
                      value={serviceRequest.notes}
                      onChange={(e) => handleInputChange("notes", e.target.value)}
                      placeholder="Detalhes adicionais sobre o atendimento..."
                      rows={3}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* SECAO 2 - Local de Atendimento */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-primary" />
                    Local de Atendimento
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="location">Local de Atendimento *</Label>
                      <Select
                        value={serviceRequest.locationId}
                        onValueChange={handleLocalChange}
                        disabled={!clienteSelecionado}
                      >
                        <SelectTrigger className={errors.locationId ? "border-destructive" : ""}>
                          <SelectValue placeholder={clienteSelecionado ? "Selecione o local" : "Selecione um cliente primeiro"} />
                        </SelectTrigger>
                        <SelectContent>
                          {locaisCliente.map(local => (
                            <SelectItem key={local.id} value={local.id}>
                              {local.nome} - {local.endereco}, {local.numero}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {errors.locationId && <p className="text-sm text-destructive">{errors.locationId}</p>}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="tipoAtividadeCliente">Tipo de Atividade na O.S.</Label>
                      <Input
                        id="tipoAtividadeCliente"
                        value={tipoAtividadeCliente}
                        onChange={(event) => setTipoAtividadeCliente(event.target.value)}
                        placeholder="Ex: Empresa, Condomínio, Restaurante"
                        list="tipos-atividade-cliente"
                      />
                      <datalist id="tipos-atividade-cliente">
                        {TIPOS_AMBIENTE_CLIENTE.map((tipo) => <option key={tipo} value={tipo} />)}
                      </datalist>
                      <p className="text-xs text-muted-foreground">
                        Preenchido pelo tipo do local e editável para esta ordem de serviço.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="observacoesAcesso">Observações de Acesso</Label>
                      <Input
                        id="observacoesAcesso"
                        value={observacoesAcesso}
                        onChange={(e) => setObservacoesAcesso(e.target.value)}
                        placeholder="Portaria, autorização, pets, EPI, etc."
                      />
                    </div>
                  </div>

                  {localSelecionado && (
                    <div className="p-3 bg-muted/50 rounded-lg text-sm">
                      <p className="font-medium">{localSelecionado.nome}</p>
                      <p className="text-muted-foreground">
                        {localSelecionado.endereco}, {localSelecionado.numero} - {localSelecionado.bairro}
                      </p>
                      <p className="text-muted-foreground">
                        {localSelecionado.cidade}/{localSelecionado.estado} - CEP: {localSelecionado.cep}
                      </p>
                    </div>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowNovoLocalModal(true)}
                    disabled={!clienteSelecionado}
                    className="gap-2 bg-transparent"
                  >
                    <Plus className="h-4 w-4" />
                    Cadastrar novo local
                  </Button>
                </CardContent>
              </Card>

              {/* SECAO 3 - Agendamento */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-primary" />
                    Agendamento
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="date">Data Programada *</Label>
                      <Input
                        id="date"
                        type="date"
                        value={serviceRequest.schedule.date}
                        onChange={(e) => handleScheduleChange("date", e.target.value)}
                        className={errors["schedule.date"] ? "border-destructive" : ""}
                      />
                      {errors["schedule.date"] && <p className="text-sm text-destructive">{errors["schedule.date"]}</p>}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="startTime">Hora Início *</Label>
                      <Input
                        id="startTime"
                        type="time"
                        value={serviceRequest.schedule.startTime}
                        onChange={(e) => handleScheduleChange("startTime", e.target.value)}
                        className={errors["schedule.startTime"] ? "border-destructive" : ""}
                      />
                      {errors["schedule.startTime"] && <p className="text-sm text-destructive">{errors["schedule.startTime"]}</p>}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="endTime">Hora Fim *</Label>
                      <Input
                        id="endTime"
                        type="time"
                        value={serviceRequest.schedule.endTime}
                        onChange={(e) => handleScheduleChange("endTime", e.target.value)}
                        className={errors["schedule.endTime"] ? "border-destructive" : ""}
                      />
                      {errors["schedule.endTime"] && <p className="text-sm text-destructive">{errors["schedule.endTime"]}</p>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                                            <Label htmlFor="team">Responsáveis (Equipe/Técnico) *</Label>
                      <div className={`space-y-3 rounded-md border p-3 ${errors["schedule.teamIds"] ? "border-destructive" : "border-input"}`}>
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground mb-2">Técnico Individual</p>
                          <div className="flex flex-wrap gap-2">
                            {equipesData.filter(e => e.tipo === "tecnico_individual").map(eq => {
                              const selected = serviceRequest.schedule.teamIds.includes(eq.id)
                              return (
                                <Button
                                  key={eq.id}
                                  type="button"
                                  variant={selected ? "default" : "outline"}
                                  className="h-8"
                                  onClick={() => handleToggleResponsavel(eq.id)}
                                >
                                  {eq.nome}
                                </Button>
                              )
                            })}
                          </div>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground mb-2">Equipe de Limpeza</p>
                          <div className="flex flex-wrap gap-2">
                            {equipesData.filter(e => e.tipo === "equipe_limpeza").map(eq => {
                              const selected = serviceRequest.schedule.teamIds.includes(eq.id)
                              return (
                                <Button
                                  key={eq.id}
                                  type="button"
                                  variant={selected ? "default" : "outline"}
                                  className="h-8"
                                  onClick={() => handleToggleResponsavel(eq.id)}
                                >
                                  {eq.nome}
                                </Button>
                              )
                            })}
                          </div>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground mb-2">Equipe + Caminhão</p>
                          <div className="flex flex-wrap gap-2">
                            {equipesData.filter(e => e.tipo === "equipe_caminhao").map(eq => {
                              const selected = serviceRequest.schedule.teamIds.includes(eq.id)
                              return (
                                <Button
                                  key={eq.id}
                                  type="button"
                                  variant={selected ? "default" : "outline"}
                                  className="h-8"
                                  onClick={() => handleToggleResponsavel(eq.id)}
                                >
                                  {eq.nome}
                                </Button>
                              )
                            })}
                          </div>
                        </div>
                        {serviceRequest.schedule.teamIds.length > 0 && (
                          <p className="text-xs text-muted-foreground">
                            Selecionados: {nomesResponsaveisSelecionados.join(", ")}
                          </p>
                        )}
                      </div>
                      {errors["schedule.teamIds"] && <p className="text-sm text-destructive">{errors["schedule.teamIds"]}</p>}
                    </div>

                    {mostrarVeiculo && (
                      <div className="space-y-2">
                        <Label htmlFor="vehicle">Veículo *</Label>
                        <Select
                          value={serviceRequest.schedule.vehicleId}
                          onValueChange={(value) => handleScheduleChange("vehicleId", value)}
                        >
                          <SelectTrigger className={errors["schedule.vehicleId"] ? "border-destructive" : ""}>
                            <SelectValue placeholder="Selecione o veículo" />
                          </SelectTrigger>
                          <SelectContent>
                            {veiculosData.map(v => (
                              <SelectItem key={v.id} value={v.id}>
                                {v.placa} - {v.modelo}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {errors["schedule.vehicleId"] && <p className="text-sm text-destructive">{errors["schedule.vehicleId"]}</p>}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* SECAO 4 - Financeiro do Servico */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <DollarSign className="h-5 w-5 text-primary" />
                    Financeiro do Serviço
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <Label>Como este serviço será cobrado?</Label>
                    <RadioGroup
                      value={serviceRequest.billing.mode}
                      onValueChange={(value) => handleBillingChange("mode", value as BillingMode)}
                      className="flex flex-col gap-3"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="contrato" id="contrato" />
                        <Label htmlFor="contrato" className="font-normal cursor-pointer">Incluso em contrato</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="adicional" id="adicional" />
                        <Label htmlFor="adicional" className="font-normal cursor-pointer">Adicional (fora do contrato)</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="avulso" id="avulso" />
                        <Label htmlFor="avulso" className="font-normal cursor-pointer">Pagamento avulso</Label>
                      </div>
                    </RadioGroup>
                  </div>

                  <Separator />

                  {/* Campos condicionais baseados no modo de cobrança */}
                  {serviceRequest.billing.mode === "contrato" && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Vincular a Contrato *</Label>
                          <Select
                            value={serviceRequest.billing.contractId || ""}
                            onValueChange={(value) => {
                              handleBillingChange("contractId", value)
                              handleBillingChange("contractItemId", "")
                            }}
                            disabled={!serviceRequest.clientId || contratosDoCliente.length === 0}
                          >
                            <SelectTrigger className={errors["billing.contractId"] ? "border-destructive" : ""}>
                              <SelectValue placeholder={!serviceRequest.clientId ? "Selecione o cliente primeiro" : contratosDoCliente.length === 0 ? "Cliente sem contratos cadastrados" : "Selecione o contrato"} />
                            </SelectTrigger>
                            <SelectContent>
                              {contratosDoCliente.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  {c.numero} - {c.descricao}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {errors["billing.contractId"] && <p className="text-sm text-destructive">{errors["billing.contractId"]}</p>}
                        </div>

                        <div className="space-y-2">
                          <Label>Item do Contrato (serviço incluso) *</Label>
                          <Select
                            value={serviceRequest.billing.contractItemId || ""}
                            onValueChange={(value) => handleBillingChange("contractItemId", value)}
                            disabled={!contratoSelecionado}
                          >
                            <SelectTrigger className={errors["billing.contractItemId"] ? "border-destructive" : ""}>
                              <SelectValue placeholder="Selecione o item" />
                            </SelectTrigger>
                            <SelectContent>
                              {contratoSelecionado?.itens.map(item => (
                                <SelectItem key={item.id} value={item.id}>
                                  {item.nome}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {errors["billing.contractItemId"] && <p className="text-sm text-destructive">{errors["billing.contractItemId"]}</p>}
                        </div>
                      </div>
                      <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg text-sm text-blue-700 dark:text-blue-300">
                        Cobrança gerada pelo contrato
                      </div>
                    </div>
                  )}

                  {isBillingDireto(serviceRequest.billing.mode) && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="price">Valor do Serviço *</Label>
                          <Input
                            id="price"
                            value={serviceRequest.billing.price || ""}
                            onChange={(e) => handleBillingChange("price", e.target.value)}
                            placeholder="R$ 0,00"
                            className={errors["billing.price"] ? "border-destructive" : ""}
                          />
                          {errors["billing.price"] && <p className="text-sm text-destructive">{errors["billing.price"]}</p>}
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="paymentMethod">Forma de Pagamento *</Label>
                          <Select
                            value={serviceRequest.billing.paymentMethod || ""}
                            onValueChange={(value) => handleBillingChange("paymentMethod", value)}
                          >
                            <SelectTrigger className={errors["billing.paymentMethod"] ? "border-destructive" : ""}>
                              <SelectValue placeholder="Selecione" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pix">Pix</SelectItem>
                              <SelectItem value="dinheiro">Dinheiro</SelectItem>
                              <SelectItem value="cartao_credito">Cartão de crédito</SelectItem>
                              <SelectItem value="cartao_debito">Cartão de débito</SelectItem>
                              {serviceRequest.billing.paymentMethod === "cartao" ? (
                                <SelectItem value="cartao">Cartão (não especificado)</SelectItem>
                              ) : null}
                              <SelectItem value="boleto">Boleto</SelectItem>
                              <SelectItem value="transferencia">Transferência</SelectItem>
                            </SelectContent>
                          </Select>
                          {errors["billing.paymentMethod"] && <p className="text-sm text-destructive">{errors["billing.paymentMethod"]}</p>}
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="installments">Parcelas *</Label>
                          <Input
                            id="installments"
                            type="number"
                            min={1}
                            max={isFormaCartao(serviceRequest.billing.paymentMethod) ? MAX_PARCELAS_CARTAO : MAX_PARCELAS}
                            value={serviceRequest.billing.installments || "1"}
                            disabled={serviceRequest.billing.paymentMethod === "cartao_debito"}
                            onChange={(e) => handleBillingChange("installments", e.target.value)}
                            className={errors["billing.installments"] ? "border-destructive" : ""}
                          />
                          {errors["billing.installments"] ? (
                            <p className="text-sm text-destructive">{errors["billing.installments"]}</p>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              {isFormaCartao(serviceRequest.billing.paymentMethod)
                                ? "Cartão: um lançamento com baixa única; as parcelas definem a taxa."
                                : Number.parseInt(serviceRequest.billing.installments || "1", 10) > 1
                                  ? "Cada parcela entra no financeiro com vencimento mensal e baixa própria."
                                  : "Pagamento à vista."}
                            </p>
                          )}
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="billingDocument">Documento de cobrança *</Label>
                          <Select
                            value={serviceRequest.billing.billingDocument || ""}
                            onValueChange={(value) => handleBillingChange("billingDocument", value)}
                          >
                            <SelectTrigger className={errors["billing.billingDocument"] ? "border-destructive" : ""}>
                              <SelectValue placeholder="Selecione" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="recibo">Recibo</SelectItem>
                              <SelectItem value="nota_fiscal">Nota Fiscal</SelectItem>
                            </SelectContent>
                          </Select>
                          {errors["billing.billingDocument"] && <p className="text-sm text-destructive">{errors["billing.billingDocument"]}</p>}
                        </div>
                      </div>

                      {serviceRequest.billing.mode === "adicional" && (
                        <div className="space-y-2">
                          <Label htmlFor="additionalReason">Motivo do adicional *</Label>
                          <Textarea
                            id="additionalReason"
                            value={serviceRequest.billing.additionalReason || ""}
                            onChange={(e) => handleBillingChange("additionalReason", e.target.value)}
                            placeholder="Descreva o motivo do serviço adicional..."
                            rows={2}
                            className={errors["billing.additionalReason"] ? "border-destructive" : ""}
                          />
                          {errors["billing.additionalReason"] && <p className="text-sm text-destructive">{errors["billing.additionalReason"]}</p>}
                        </div>
                      )}

                      {isBillingDireto(serviceRequest.billing.mode) && (
                        <>
                          <div
                            onClick={() => handleBillingChange("registerRevenueInCashFlow", !serviceRequest.billing.registerRevenueInCashFlow)}
                            className={`w-full rounded-lg border-2 p-4 space-y-4 text-left transition-colors ${
                              serviceRequest.billing.registerRevenueInCashFlow
                                ? "border-green-500 bg-green-50"
                                : "border-dashed border-muted-foreground/30 hover:border-muted-foreground/60 hover:bg-muted/30"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-4">
                              <div className="flex items-center gap-3">
                                <div className={`rounded-lg p-2 ${serviceRequest.billing.registerRevenueInCashFlow ? "bg-green-100" : "bg-muted"}`}>
                                  <DollarSign className={`h-5 w-5 ${serviceRequest.billing.registerRevenueInCashFlow ? "text-green-600" : "text-muted-foreground"}`} />
                                </div>
                                <div>
                                  <p className={`font-semibold ${serviceRequest.billing.registerRevenueInCashFlow ? "text-green-700" : ""}`}>
                                    Cadastrar receita no fluxo de caixa?
                                  </p>
                                  <p className="text-sm text-muted-foreground">Se marcado, esta cobranca entra automaticamente no financeiro.</p>
                                </div>
                              </div>
                              <Checkbox
                                checked={serviceRequest.billing.registerRevenueInCashFlow || false}
                                onCheckedChange={(checked) => handleBillingChange("registerRevenueInCashFlow", checked === true)}
                                onClick={(e) => e.stopPropagation()}
                                className={serviceRequest.billing.registerRevenueInCashFlow ? "border-green-500 data-[state=checked]:bg-green-500" : ""}
                              />
                            </div>

                            {serviceRequest.billing.registerRevenueInCashFlow ? (
                              <div onClick={(event) => event.stopPropagation()}>
                                <div className="space-y-2">
                                  <Label>Categoria de receita</Label>
                                  <Select
                                    value={serviceRequest.billing.revenueCategoryId || "__none__"}
                                    onValueChange={(value) => handleBillingChange("revenueCategoryId", value === "__none__" ? "" : value)}
                                  >
                                    <SelectTrigger>
                                      <SelectValue placeholder="Selecione a categoria" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="__none__">Sem categoria</SelectItem>
                                      {categoriasFinanceirasReceita.map((categoria) => (
                                        <SelectItem key={categoria.id} value={categoria.id}>
                                          {categoria.nome}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>

                              </div>
                            ) : null}
                          </div>

                          {serviceRequest.billing.billingDocument === "recibo" && (
                            <div
                              onClick={() => handleBillingChange("issueReceipt", !serviceRequest.billing.issueReceipt)}
                              className={`w-full rounded-lg border-2 p-4 space-y-1 text-left transition-colors ${
                                serviceRequest.billing.issueReceipt
                                  ? "border-green-500 bg-green-50"
                                  : "border-dashed border-muted-foreground/30 hover:border-muted-foreground/60 hover:bg-muted/30"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                  <div className={`rounded-lg p-2 ${serviceRequest.billing.issueReceipt ? "bg-green-100" : "bg-muted"}`}>
                                    <Printer className={`h-5 w-5 ${serviceRequest.billing.issueReceipt ? "text-green-600" : "text-muted-foreground"}`} />
                                  </div>
                                  <div>
                                    <p className={`font-semibold ${serviceRequest.billing.issueReceipt ? "text-green-700" : ""}`}>
                                      Emitir Recibo
                                    </p>
                                    <p className="text-sm text-muted-foreground">Se marcado, um recibo de pagamento sera gerado e impresso ao confirmar o agendamento.</p>
                                  </div>
                                </div>
                                <Checkbox
                                  checked={serviceRequest.billing.issueReceipt || false}
                                  onCheckedChange={(checked) => handleBillingChange("issueReceipt", checked === true)}
                                  onClick={(e) => e.stopPropagation()}
                                  className={serviceRequest.billing.issueReceipt ? "border-green-500 data-[state=checked]:bg-green-500" : ""}
                                />
                              </div>
                            </div>
                          )}

                          {serviceRequest.billing.mode === "adicional" && (
                            <>
                          <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <Label htmlFor="approved" className="font-normal cursor-pointer">
                              Aprovado pelo cliente?
                            </Label>
                            <Switch
                              id="approved"
                              checked={serviceRequest.billing.approved || false}
                              onCheckedChange={(checked) => handleBillingChange("approved", checked)}
                            />
                          </div>

                          {!serviceRequest.billing.approved && (
                            <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-700 dark:text-amber-300">
                              <AlertTriangle className="h-4 w-4" />
                              <span className="text-sm">Serviço adicional pendente de aprovação</span>
                            </div>
                          )}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* SECAO 5 - Garantia */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Shield className="h-5 w-5 text-primary" />
                    Garantia
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="warranty">Garantia</Label>
                      <Input
                        id="warranty"
                        type="number"
                        min="1"
                        value={serviceRequest.warrantyDays}
                        onChange={(e) => handleInputChange("warrantyDays", e.target.value)}
                        placeholder="Ex: 90"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="warrantyUnit">Unidade da garantia</Label>
                      <Select
                        value={serviceRequest.warrantyUnit}
                        onValueChange={(value) => handleInputChange("warrantyUnit", value as ServiceRequest["warrantyUnit"])}
                      >
                        <SelectTrigger id="warrantyUnit">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="dias">Dias</SelectItem>
                          <SelectItem value="meses">Meses</SelectItem>
                          <SelectItem value="anos">Anos</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Padrões de garantia poderão ser definidos por tipo de serviço nas configurações.
                  </p>
                </CardContent>
              </Card>

              {/* SECAO 6 - Anexos */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Paperclip className="h-5 w-5 text-primary" />
                    Anexos
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Input
                      id="attachments"
                      type="file"
                      accept=".pdf,.doc,.docx"
                      multiple
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => document.getElementById('attachments')?.click()}
                      className="gap-2 bg-transparent"
                    >
                      <Upload className="h-4 w-4" />
                      Selecionar Arquivos
                    </Button>
                    <span className="text-sm text-muted-foreground">PDF, DOC ou DOCX</span>
                  </div>

                  {serviceRequest.attachments.length > 0 && (
                    <div className="space-y-2">
                      {serviceRequest.attachments.map((file, index) => (
                        <div key={index} className="flex items-center justify-between p-2 bg-muted/50 rounded-lg">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm">{file.name}</span>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeAttachment(index)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Resumo */}
              <Card className="bg-muted/30">
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg">Resumo da Solicitação</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Cliente</p>
                      <p className="font-medium">{clienteSelecionado?.nome || "-"}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Local</p>
                      <p className="font-medium">{localSelecionado?.nome || "-"}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Tipo de Serviço</p>
                      <p className="font-medium">{getTipoNome(serviceRequest.serviceType)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Data/Horário</p>
                      <p className="font-medium">
                        {serviceRequest.schedule.date
                          ? `${formatDateOnlyBR(serviceRequest.schedule.date)} ${serviceRequest.schedule.startTime} - ${serviceRequest.schedule.endTime}`
                          : "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Responsável</p>
                      <p className="font-medium">
                        {nomesResponsaveisSelecionados.join(", ") || "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Cobrança</p>
                      <p className="font-medium">
                        {isBillingDireto(serviceRequest.billing.mode)
                          ? `${getBillingModeLabel(serviceRequest.billing.mode)} - ${serviceRequest.billing.price || "-"}`
                          : getBillingModeLabel(serviceRequest.billing.mode)}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {currentStep === 2 && (
          <Card>
            <CardHeader>
              <CardTitle>Confirmação do Agendamento</CardTitle>
              <CardDescription>Revise as informações antes de avançar para a geração da OS</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Dados do Cliente
                  </h3>
                  <div className="space-y-2 text-sm p-4 bg-muted/50 rounded-lg">
                    <p><span className="text-muted-foreground">Nome:</span> {clienteSelecionado?.nome}</p>
                    <p><span className="text-muted-foreground">CPF/CNPJ:</span> {clienteSelecionado?.cpfCnpj}</p>
                    <p><span className="text-muted-foreground">Telefone:</span> {clienteSelecionado?.telefone}</p>
                    <p><span className="text-muted-foreground">E-mail:</span> {clienteSelecionado?.email}</p>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <ClipboardList className="h-4 w-4" />
                    Dados do Serviço
                  </h3>
                  <div className="space-y-2 text-sm p-4 bg-muted/50 rounded-lg">
                    <p><span className="text-muted-foreground">Serviço:</span> {serviceRequest.serviceName}</p>
                    <p><span className="text-muted-foreground">Tipo:</span> {getTipoNome(serviceRequest.serviceType)}</p>
                    <p><span className="text-muted-foreground">Local:</span> {localSelecionado?.nome}</p>
                    {serviceRequest.warrantyDays && (
                      <p><span className="text-muted-foreground">Garantia:</span> {getWarrantyLabel()}</p>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Agendamento
                  </h3>
                  <div className="space-y-2 text-sm p-4 bg-muted/50 rounded-lg">
                    <p><span className="text-muted-foreground">Data:</span> {formatDateOnlyBR(serviceRequest.schedule.date)}</p>
                    <p><span className="text-muted-foreground">Horário:</span> {serviceRequest.schedule.startTime} às {serviceRequest.schedule.endTime}</p>
                    <p><span className="text-muted-foreground">Responsável:</span> {nomesResponsaveisSelecionados.join(", ") || "-"}</p>
                    {serviceRequest.schedule.vehicleId && (
                      <p><span className="text-muted-foreground">Veículo:</span> {veiculosData.find(v => v.id === serviceRequest.schedule.vehicleId)?.placa}</p>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Financeiro
                  </h3>
                  <div className="space-y-2 text-sm p-4 bg-muted/50 rounded-lg">
                    <p><span className="text-muted-foreground">Cobrança:</span> {
                      getBillingModeLabel(serviceRequest.billing.mode)
                    }</p>
                    {serviceRequest.billing.mode !== "contrato" && (
                      <>
                        <p><span className="text-muted-foreground">Valor:</span> {serviceRequest.billing.price}</p>
                        <p><span className="text-muted-foreground">Pagamento:</span> {serviceRequest.billing.paymentMethod}</p>
                        <p><span className="text-muted-foreground">Documento:</span> {serviceRequest.billing.billingDocument === "nota_fiscal" ? "Nota Fiscal" : "Recibo"}</p>
                      </>
                    )}
                    {serviceRequest.billing.mode === "contrato" && (
                      <p><span className="text-muted-foreground">Contrato:</span> {contratoSelecionado?.numero}</p>
                    )}
                  </div>
                </div>

                {localSelecionado && (
                  <div className="md:col-span-2">
                    <h3 className="font-semibold mb-3 flex items-center gap-2">
                      <MapPin className="h-4 w-4" />
                      Endereço Completo
                    </h3>
                    <div className="text-sm p-4 bg-muted/50 rounded-lg">
                      <p>{localSelecionado.endereco}, {localSelecionado.numero} - {localSelecionado.bairro}</p>
                      <p>{localSelecionado.cidade}/{localSelecionado.estado} - CEP: {localSelecionado.cep}</p>
                      {observacoesAcesso && (
                        <p className="mt-2 text-muted-foreground"><span className="font-medium">Obs. de acesso:</span> {observacoesAcesso}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center pt-4">
                <Badge variant="outline" className="text-lg px-4 py-2">
                  Avance para revisar. O número será gerado somente ao finalizar e confirmar.
                </Badge>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ETAPA 3 - Geração da OS (oficial) */}
        {currentStep === 3 && (
          <div className="space-y-6">
            {/* CARD 1 - Identificação e Status da OS */}
<OSHeaderCard
  osNumber={osNumber}
  osType={getTipoOS() === "limpeza" ? "Limpeza de Reservatorios" : getTipoOS() === "desentupimento" ? "Pedido de Servico" : "Vetores (Dedetizacao)"}
  status={osStatus}
              dataGeracao={dataGeracao}
              onGerarOS={handleGerarOS}
              onVisualizarPDF={handleVisualizarPDF}
              onImprimir={handleImprimirOS}
              onMarcarEntregue={handleMarcarEntregue}
              clienteSelecionado={!!clienteSelecionado}
              agendamentoCompleto={!!serviceRequest.schedule.date && serviceRequest.schedule.teamIds.length > 0}
            />

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Award className="h-4 w-4 text-primary" />
                  Certificado de Garantia
                </CardTitle>
                <CardDescription>
                  Disponivel para servicos de controle de vetores, higienizacao de reservatorios e caixa de gordura.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={certificadoGerado ? "default" : "secondary"}>
                      {certificadoGerado ? "Certificado gerado" : podeGerarCertificado ? "Pronto para gerar" : "Nao aplicavel"}
                    </Badge>
                    {certificadoGerado && salvarCertificadoAgendado ? (
                      <Badge variant="outline">Sera salvo com a OS</Badge>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      id="salvar-certificado-agendado"
                      checked={salvarCertificadoAgendado}
                      onCheckedChange={setSalvarCertificadoAgendado}
                      disabled={!certificadoGerado}
                    />
                    <Label htmlFor="salvar-certificado-agendado" className="text-sm">
                      Salvar em servicos agendados
                    </Label>
                  </div>
                </div>
                <Button
                  type="button"
                  variant={certificadoGerado ? "outline" : "default"}
                  onClick={handleGerarCertificado}
                  disabled={!podeGerarCertificado}
                  className="gap-2"
                >
                  <Award className="h-4 w-4" />
                  {certificadoGerado ? "Atualizar certificado" : "Gerar certificado"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-primary" />
                  Execucao e Baixa do Servico
                </CardTitle>
                <CardDescription>
                  Revise os produtos utilizados no atendimento antes de finalizar o ciclo da OS.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="text-sm text-muted-foreground">
                  {consumos.length > 0
                    ? `${consumos.length} produto(s) utilizado(s) registrado(s).`
                    : "Nenhum produto utilizado registrado ainda."}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleOpenBaixaServicoModal}
                  className="gap-2 bg-transparent"
                >
                  <CheckCircle className="h-4 w-4" />
                  Dar baixa no servico
                </Button>
              </CardContent>
            </Card>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* CARD 2 - Dados do Cliente (somente leitura) */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <User className="h-5 w-5 text-primary" />
                    Dados do Cliente
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">Nome/Razão Social</span>
                      <span className="font-medium">{clienteSelecionado?.nome}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">CPF/CNPJ</span>
                      <span className="font-medium">{clienteSelecionado?.cpfCnpj}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">Telefone</span>
                      <span className="font-medium">{clienteSelecionado?.telefone}</span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-muted-foreground">E-mail</span>
                      <span className="font-medium">{clienteSelecionado?.email}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* CARD 3 - Local e Serviço (somente leitura) */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-primary" />
                    Local e Serviço
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">Local de Atendimento</span>
                      <span className="font-medium">{localSelecionado?.nome}</span>
                    </div>
                    <div className="py-2 border-b">
                      <span className="text-muted-foreground block mb-1">Endereço Completo</span>
                      <span className="font-medium text-xs">
                        {localSelecionado?.endereco}, {localSelecionado?.numero} - {localSelecionado?.bairro}, {localSelecionado?.cidade}/{localSelecionado?.estado} - CEP: {localSelecionado?.cep}
                      </span>
                    </div>
                    {observacoesAcesso && (
                      <div className="py-2 border-b">
                        <span className="text-muted-foreground block mb-1">Observações de Acesso</span>
                        <span className="font-medium">{observacoesAcesso}</span>
                      </div>
                    )}
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">Tipo de Serviço</span>
                      <span className="font-medium">{getTipoNome(serviceRequest.serviceType)}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b">
                      <span className="text-muted-foreground">Nome do Serviço</span>
                      <span className="font-medium">{serviceRequest.serviceName}</span>
                    </div>
                    <div className="py-2 border-b space-y-2">
                      <span className="text-muted-foreground block">Veiculo associado ao atendimento</span>
                      <Select
                        value={serviceRequest.schedule.vehicleId || "__none"}
                        onValueChange={(value) => handleScheduleChange("vehicleId", value === "__none" ? "" : value)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o veiculo (opcional)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none">Sem veiculo</SelectItem>
                          {veiculosData.map((veiculo) => (
                            <SelectItem key={veiculo.id} value={veiculo.id}>
                              {veiculo.placa} - {veiculo.modelo}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {serviceRequest.warrantyDays && (
                      <div className="flex justify-between py-2">
                        <span className="text-muted-foreground">Garantia</span>
                        <span className="font-medium">{getWarrantyLabel()}</span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* CARD 4 - Dados Técnicos da OS (editável) */}
            {isTipoPragas(serviceRequest.serviceType) ? (
              <VetoresForm
                dados={dadosTecnicosVetores}
                onChange={setDadosTecnicosVetores}
                produtosDisponiveis={opcoesProdutoEstoque}
              />
            ) : (isTipoReservatorioPotavel(serviceRequest.serviceType) || isTipoHigienizacao(serviceRequest.serviceType)) ? (
              <LimpezaForm
                dados={dadosTecnicosLimpeza}
                onChange={setDadosTecnicosLimpeza}
              />
            ) : getTipoOS() === "desentupimento" ? (
              <DesentupimentoForm
                dados={dadosTecnicosDesentupimento}
                onChange={setDadosTecnicosDesentupimento}
              />
            ) : (
              <Card>
                <CardContent className="py-8">
                  <div className="flex items-center gap-3 p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-5 w-5" />
                    <span>Template de OS ainda nao configurado para este tipo de servico. O modelo Vetores sera utilizado como padrao.</span>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* CARD 5 - Financeiro (somente leitura) */}
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-lg flex items-center gap-2">
                  <DollarSign className="h-5 w-5 text-primary" />
                  Financeiro
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 bg-muted/50 rounded-lg">
                    <p className="text-sm text-muted-foreground mb-1">Cobrança</p>
                    <p className="font-semibold">
                      {getBillingModeLabel(serviceRequest.billing.mode)}
                    </p>
                  </div>
                  {serviceRequest.billing.mode === "contrato" && contratoSelecionado && (
                    <>
                      <div className="p-4 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted-foreground mb-1">Contrato</p>
                        <p className="font-semibold">{contratoSelecionado.numero}</p>
                      </div>
                      <div className="p-4 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted-foreground mb-1">Item</p>
                        <p className="font-semibold">
                          {contratoSelecionado.itens.find(i => i.id === serviceRequest.billing.contractItemId)?.nome || "-"}
                        </p>
                      </div>
                    </>
                  )}
                  {isBillingDireto(serviceRequest.billing.mode) && (
                    <>
                      <div className="p-4 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted-foreground mb-1">Valor</p>
                        <p className="font-semibold">{serviceRequest.billing.price || "-"}</p>
                      </div>
                      <div className="p-4 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted-foreground mb-1">Forma de Pagamento</p>
                        <p className="font-semibold capitalize">{serviceRequest.billing.paymentMethod || "-"}</p>
                      </div>
                      {serviceRequest.billing.mode === "adicional" && (
                        <div className="p-4 bg-muted/50 rounded-lg">
                          <p className="text-sm text-muted-foreground mb-1">Aprovado?</p>
                          <Badge variant={serviceRequest.billing.approved ? "default" : "secondary"}>
                            {serviceRequest.billing.approved ? "Sim, aprovado" : "Pendente de aprovacao"}
                          </Badge>
                        </div>
                      )}
                      <div className={`p-4 rounded-lg ${serviceRequest.billing.registerRevenueInCashFlow ? "bg-green-50 border border-green-200" : "bg-muted/50"}`}>
                        <p className="text-sm text-muted-foreground mb-1">Registrar no financeiro?</p>
                        <Badge variant={serviceRequest.billing.registerRevenueInCashFlow ? "default" : "secondary"} className={serviceRequest.billing.registerRevenueInCashFlow ? "bg-green-600" : ""}>
                          {serviceRequest.billing.registerRevenueInCashFlow ? "Sim - sera lancado" : "Nao"}
                        </Badge>
                      </div>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* CARD 6 - Prévia do Documento (PDF Preview) */}
            <PdfPreviewMock
              status={osStatus}
              osNumber={osNumberPreview}
              tipoOS={getTipoOS()}
              cliente={clienteSelecionado ? {
                nome: clienteSelecionado.nome,
                cpfCnpj: clienteSelecionado.cpfCnpj,
                telefone: clienteSelecionado.telefone,
                email: clienteSelecionado.email,
                tipoAtividade: resolveClientActivity(tipoAtividadeCliente, resolveLocalActivity(localSelecionado))
              } : undefined}
              local={localSelecionado ? {
                endereco: `${localSelecionado.endereco}, ${localSelecionado.numero}`,
                bairro: localSelecionado.bairro,
                cidade: localSelecionado.cidade,
                estado: localSelecionado.estado,
                cep: localSelecionado.cep
              } : undefined}
              dadosTecnicos={getTipoOS() === "vetores" ? dadosTecnicosVetores : undefined}
              dadosTecnicosLimpeza={getTipoOS() === "limpeza" ? dadosTecnicosLimpeza : undefined}
              dadosTecnicosDesentupimento={getTipoOS() === "desentupimento" ? dadosTecnicosDesentupimento : undefined}
              dataServico={serviceRequest.schedule.date ? formatDateOnlyBR(serviceRequest.schedule.date) : undefined}
              consumos={getTipoOS() === "vetores" ? consumos : []}
              veiculo={veiculoSelecionado ? `${veiculoSelecionado.placa} - ${veiculoSelecionado.modelo}` : undefined}
              descricaoServico={serviceRequest.notes.trim() || serviceRequest.serviceName.trim()}
              mostrarDeclaracaoCupim={isServicoCupim}
              semGarantia={semGarantia}
              certificadoData={certificadoGerado ? certificadoGarantiaData : undefined}
              incluirCertificado={certificadoGerado && salvarCertificadoAgendado}
              onCaptureHtml={setOsDocumentoHtmlSnapshot}
            />

            {/* CARD 7 - Upload da OS Assinada (pós-execução) */}
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Upload className="h-5 w-5 text-primary" />
                  Upload da OS Assinada (Pós-execução)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="border-2 border-dashed rounded-lg p-6 text-center">
                  <p className="text-sm text-muted-foreground mb-4">
                    Após a execução, faça upload da OS assinada e digitalizada
                  </p>
                  <Input
                    id="osAssinada"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleUploadAssinado}
                    className="hidden"
                  />
                  <Button
                    variant="outline"
                    onClick={() => document.getElementById('osAssinada')?.click()}
                    className="gap-2 bg-transparent"
                  >
                    <Upload className="h-4 w-4" />
                    Selecionar arquivo (PDF/JPG/PNG)
                  </Button>
                  {arquivoAssinado && (
                    <div className="mt-4 p-3 bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 rounded-lg">
                      <div className="flex items-center justify-center gap-2 text-green-700 dark:text-green-400">
                        <CheckCircle className="h-4 w-4" />
                        <span className="font-medium">{arquivoAssinado.name}</span>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        <Dialog open={showBaixaServicoModal} onOpenChange={setShowBaixaServicoModal}>
          <DialogContent className="sm:max-w-[900px]">
            <DialogHeader>
              <DialogTitle>Dar baixa no servico</DialogTitle>
              <DialogDescription>
                Passo {baixaStep} de 2: informe os produtos utilizados e confirme o lancamento da OS.
              </DialogDescription>
            </DialogHeader>

            {baixaStep === 1 ? (
              <div className="space-y-4 py-2 max-h-[60vh] overflow-y-auto pr-2">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm font-medium text-muted-foreground px-1">
                  <span>Item de estoque</span>
                  <span>Quantidade consumida</span>
                  <span>Observacao</span>
                </div>
                {estoqueBase.map((item) => (
                  <div key={item.id} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start border rounded-lg p-3">
                    <div>
                      <p className="font-medium">{item.nome}</p>
                      <p className="text-xs text-muted-foreground">
                        Saldo mock: {item.estoqueAtual} {item.unidadePadrao} | Categoria: {item.categoria}
                      </p>
                    </div>
                    <Input
                      type="number"
                      min="0"
                      step="0.1"
                      value={baixaDraft[item.id]?.quantidade || ""}
                      onChange={(e) => handleBaixaDraftChange(item.id, "quantidade", e.target.value)}
                      placeholder={`Max ${item.estoqueAtual}`}
                    />
                    <Input
                      value={baixaDraft[item.id]?.observacao || ""}
                      onChange={(e) => handleBaixaDraftChange(item.id, "observacao", e.target.value)}
                      placeholder="Ex: area tecnica/fundos"
                    />
                  </div>
                ))}

                {baixaError && (
                  <p className="text-sm text-destructive">{baixaError}</p>
                )}
              </div>
            ) : (
              <div className="space-y-3 py-2 max-h-[60vh] overflow-y-auto pr-2">
                <p className="text-sm text-muted-foreground">
                  Revise os itens consumidos que serao gravados no estado local do servico:
                </p>
                <div className="space-y-2">
                  {itensSelecionadosBaixa.map(({ item, quantidade, observacao }) => (
                    <div key={item.id} className="border rounded-lg p-3 text-sm">
                      <p className="font-medium">{item.nome}</p>
                      <p className="text-muted-foreground">
                        Quantidade: {quantidade} {item.unidadePadrao}
                      </p>
                      {observacao && (
                        <p className="text-muted-foreground">Observacao: {observacao}</p>
                      )}
                    </div>
                  ))}
                </div>
                {itensSelecionadosBaixa.length === 0 && (
                  <p className="text-sm text-destructive">Nenhum item selecionado. Volte para o passo anterior.</p>
                )}
              </div>
            )}

            <DialogFooter>
              {baixaStep === 2 && (
                <Button type="button" variant="outline" onClick={() => setBaixaStep(1)}>
                  Voltar
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setShowBaixaServicoModal(false)}>
                Cancelar
              </Button>
              {baixaStep === 1 ? (
                <Button type="button" onClick={handleAvancarBaixaStep}>
                  Avancar
                </Button>
              ) : (
                <Button type="button" onClick={handleConfirmarBaixaServico} disabled={itensSelecionadosBaixa.length === 0}>
                  Confirmar baixa
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {/* Modal Novo Local */}
        <Dialog open={showNovoLocalModal} onOpenChange={setShowNovoLocalModal}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Cadastrar Novo Local</DialogTitle>
              <DialogDescription>
                Adicione um novo local de atendimento para o cliente selecionado.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="nomeLocal">Nome do Local *</Label>
                <Input
                  id="nomeLocal"
                  value={novoLocal.nome}
                  onChange={(e) => setNovoLocal(prev => ({ ...prev, nome: e.target.value }))}
                  placeholder="Ex: Filial Centro"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cep">CEP *</Label>
                  <Input
                    id="cep"
                    value={novoLocal.cep}
                    onChange={(e) => setNovoLocal(prev => ({ ...prev, cep: e.target.value }))}
                    placeholder="00000-000"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="estado">Estado *</Label>
                  <Input
                    id="estado"
                    value={novoLocal.estado}
                    onChange={(e) => setNovoLocal(prev => ({ ...prev, estado: e.target.value }))}
                    placeholder="SP"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2 space-y-2">
                  <Label htmlFor="endereco">Endereço *</Label>
                  <Input
                    id="endereco"
                    value={novoLocal.endereco}
                    onChange={(e) => setNovoLocal(prev => ({ ...prev, endereco: e.target.value }))}
                    placeholder="Rua/Av."
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="numero">Número *</Label>
                  <Input
                    id="numero"
                    value={novoLocal.numero}
                    onChange={(e) => setNovoLocal(prev => ({ ...prev, numero: e.target.value }))}
                    placeholder="123"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="bairro">Bairro *</Label>
                  <Input
                    id="bairro"
                    value={novoLocal.bairro}
                    onChange={(e) => setNovoLocal(prev => ({ ...prev, bairro: e.target.value }))}
                    placeholder="Bairro"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cidade">Cidade *</Label>
                  <Input
                    id="cidade"
                    value={novoLocal.cidade}
                    onChange={(e) => setNovoLocal(prev => ({ ...prev, cidade: e.target.value }))}
                    placeholder="Cidade"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowNovoLocalModal(false)} className="bg-transparent">
                Cancelar
              </Button>
              <Button onClick={handleAdicionarLocal}>
                Salvar Local
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

          </TabsContent>

          {/* Aba Servicos Agendados */}
          <TabsContent value="agendados" className="mt-0">
            <ServicosAgendadosContent
              servicos={servicosAgendados}
              onVerOS={handleVerOSAgendada}
              onImprimirOS={handleImprimirOSAgendada}
              onImprimirCertificado={handleImprimirCertificadoAgendado}
              onEditarOS={handleEditarOSAgendada}
              canEditOS={can("servicos.edit")}
              onCarregarServicos={carregarServicosDaLista}
              onVerRecibo={handleVerReciboAgendado}
              onAtualizarStatus={handleAtualizarStatusAgendada}
              onSolicitarBaixa={handleSolicitarBaixaAgendada}
              onSolicitarCancelamento={handleSolicitarCancelamento}
              onExcluirOS={handleExcluirOSAgendada}
            />
          </TabsContent>

          <TabsContent value="garantias" className="mt-0">
            <GarantiasContent
              garantias={garantiasServicos}
              onVerOS={handleVerOSGarantia}
              onRenovar={(garantia) => void handleRenovarGarantia(garantia)}
            />
          </TabsContent>

          {/* Aba Agenda */}
          <TabsContent value="agenda" className="mt-0">
            <AgendaCalendarContent servicos={servicosAgendados} />
          </TabsContent>
        </Tabs>
      </main>

      {/* Toast */}
      {showToast && (
        <div className="fixed bottom-24 right-4 bg-green-500 text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 animate-in slide-in-from-bottom-5 z-50">
          <CheckCircle className="h-5 w-5" />
          {toastMessage}
        </div>
      )}

      <Dialog open={showOSViewerModal} onOpenChange={setShowOSViewerModal}>
        <DialogContent className="max-h-[95vh] w-[96vw] overflow-y-auto sm:max-w-[1200px]">
          <DialogHeader>
            <DialogTitle>Preview da OS</DialogTitle>
            <DialogDescription>
              Visualizacao do documento salvo da ordem de servico.
            </DialogDescription>
          </DialogHeader>
          {selectedAgendadaOS && (
            <div className="space-y-4 text-sm">
              <div className="flex items-center gap-2">
                <Badge variant="default">{selectedAgendadaOS.osNumber}</Badge>
                <Badge className={agendadosStatusConfig[selectedAgendadaOS.status].color}>
                  {agendadosStatusConfig[selectedAgendadaOS.status].label}
                </Badge>
                <Badge variant={osStatusConfigMap[selectedAgendadaOS.osStatus]?.variant || "secondary"}>
                  {osStatusConfigMap[selectedAgendadaOS.osStatus]?.label || selectedAgendadaOS.osStatus}
                </Badge>
              </div>
              <Card>
                <CardContent className="pt-4 space-y-2">
                  <p><span className="text-muted-foreground">Servico:</span> {selectedAgendadaOS.servico}</p>
                  <p><span className="text-muted-foreground">Cliente:</span> {selectedAgendadaOS.cliente}</p>
                  <p><span className="text-muted-foreground">Local:</span> {selectedAgendadaOS.local}</p>
                  <p><span className="text-muted-foreground">Data:</span> {selectedAgendadaOS.data}</p>
                  <p><span className="text-muted-foreground">Horario:</span> {selectedAgendadaOS.horario}</p>
                  <p><span className="text-muted-foreground">Tecnico:</span> {selectedAgendadaOS.tecnico}</p>
                </CardContent>
              </Card>
              {selectedAgendadaOS.osDocumentoHtml ? (
                <div className="border rounded-lg overflow-hidden">
                  <iframe
                    title={`preview-${selectedAgendadaOS.osNumber}`}
                    srcDoc={buildOSDocumentHtml(selectedAgendadaOS.osDocumentoHtml, selectedAgendadaOS.osNumber)}
                    className="h-[58vh] w-full min-h-[520px]"
                  />
                </div>
              ) : (
                <p className="text-xs text-amber-600">Esta OS ainda nao possui anexo salvo.</p>
              )}
            </div>
          )}
          <DialogFooter>
            {selectedAgendadaOS?.osDocumentoHtml && (
              <>
                <Button
                  variant="outline"
                  onClick={() => openAndPrintSavedOS(selectedAgendadaOS.osDocumentoHtml || "", selectedAgendadaOS.osNumber)}
                  className="bg-transparent"
                >
                  <Printer className="mr-2 h-4 w-4" />
                  Imprimir O.S.
                </Button>
                {hasSavedCertificateHtml(selectedAgendadaOS.osDocumentoHtml) ? (
                  <Button
                    variant="outline"
                    onClick={() => openAndPrintSavedCertificate(selectedAgendadaOS.osDocumentoHtml || "", selectedAgendadaOS.osNumber)}
                    className="bg-transparent"
                  >
                    <Award className="mr-2 h-4 w-4" />
                    Imprimir certificado
                  </Button>
                ) : null}
              </>
            )}
            <Button variant="outline" onClick={() => setShowOSViewerModal(false)} className="bg-transparent">
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showBaixaAgendadaModal} onOpenChange={setShowBaixaAgendadaModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Dar baixa na OS</DialogTitle>
            <DialogDescription>
              Preencha os dados finais para concluir a ordem de servico.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>OS foi assinada?</Label>
              <RadioGroup value={baixaAgendadaAssinada} onValueChange={(v) => setBaixaAgendadaAssinada(v as "sim" | "nao")}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem id="baixa-assinada-sim" value="sim" />
                  <Label htmlFor="baixa-assinada-sim">Sim</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem id="baixa-assinada-nao" value="nao" />
                  <Label htmlFor="baixa-assinada-nao">Nao</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label htmlFor="baixa-responsavel">Responsavel</Label>
              <Input
                id="baixa-responsavel"
                value={baixaAgendadaResponsavel}
                onChange={(e) => setBaixaAgendadaResponsavel(e.target.value)}
                placeholder="Nome do responsavel"
              />
            </div>

            {baixaAgendadaAssinada === "sim" ? (
              <div className="space-y-2">
                <Label htmlFor="baixa-os-assinada">Anexar OS assinada</Label>
                <Input
                  id="baixa-os-assinada"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setBaixaAgendadaArquivo(e.target.files?.[0] || null)}
                />
                {baixaAgendadaArquivo ? (
                  <p className="text-xs text-muted-foreground">
                    Arquivo selecionado: {baixaAgendadaArquivo.name}
                  </p>
                ) : null}
              </div>
            ) : null}

            {baixaAgendadaError && <p className="text-sm text-destructive">{baixaAgendadaError}</p>}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowBaixaAgendadaModal(false)
                setBaixaAgendadaError("")
                setBaixaAgendadaArquivo(null)
              }}
              className="bg-transparent"
            >
              Cancelar
            </Button>
            <Button onClick={handleConfirmarBaixaAgendada}>Confirmar baixa</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Rodapé Fixo com Ações */}
      <Dialog open={showCancelamentoModal} onOpenChange={setShowCancelamentoModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar OS</DialogTitle>
            <DialogDescription>
              Informe o motivo do cancelamento e o responsavel por esta acao.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cancelamento-responsavel">Responsavel</Label>
              <Input
                id="cancelamento-responsavel"
                value={cancelamentoResponsavel}
                onChange={(e) => setCancelamentoResponsavel(e.target.value)}
                placeholder="Nome do responsavel"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cancelamento-motivo">Motivo do cancelamento</Label>
              <Textarea
                id="cancelamento-motivo"
                value={cancelamentoMotivo}
                onChange={(e) => setCancelamentoMotivo(e.target.value)}
                placeholder="Descreva o motivo do cancelamento"
                rows={4}
              />
            </div>

            {cancelamentoError ? <p className="text-sm text-destructive">{cancelamentoError}</p> : null}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowCancelamentoModal(false)
                setCancelamentoError("")
              }}
              className="bg-transparent"
            >
              Fechar
            </Button>
            <Button variant="destructive" onClick={handleConfirmarCancelamento}>
              Confirmar cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Gerenciar Tipos de Serviço */}
      <Dialog open={showTiposDialog} onOpenChange={setShowTiposDialog}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Tipos de Serviço</DialogTitle>
            <DialogDescription>
              Gerencie os tipos de serviço disponíveis para agendamento.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {tiposServico.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhum tipo cadastrado.</p>
              )}
              {tiposServico.map((tipo) => (
                <div key={tipo.id} className="flex items-center justify-between gap-2 p-2 border rounded-md bg-muted/30">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{tipo.nome}</p>
                    <p className="text-xs text-muted-foreground">
                      {tipo.categoria === "pragas" ? "Controle de Pragas" :
                       tipo.categoria === "reservatorio_potavel" ? "Reservatório Potável" : "Outro"}
                    </p>
                  </div>
                  {can("servicos.edit") && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                      onClick={() => handleExcluirTipo(tipo.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {can("servicos.edit") && (
              <div className="border-t pt-4 space-y-3">
                <p className="text-sm font-medium">Adicionar novo tipo</p>
                <div className="space-y-2">
                  <Input
                    placeholder="Nome do tipo (ex: Higienização de Ar-Condicionado)"
                    value={tipoForm.nome}
                    onChange={(e) => setTipoForm((prev) => ({ ...prev, nome: e.target.value }))}
                  />
                  <Select
                    value={tipoForm.categoria}
                    onValueChange={(v) => setTipoForm((prev) => ({ ...prev, categoria: v as TipoServico["categoria"] }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Categoria" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pragas">Controle de Pragas</SelectItem>
                      <SelectItem value="reservatorio_potavel">Reservatório Potável</SelectItem>
                      <SelectItem value="outro">Outro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {tipoFormError && <p className="text-sm text-destructive">{tipoFormError}</p>}
                <Button className="w-full" onClick={handleSalvarTipo}>
                  <Plus className="h-4 w-4 mr-2" />
                  Adicionar tipo
                </Button>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTiposDialog(false)} className="bg-transparent">
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showRascunhosDialog} onOpenChange={setShowRascunhosDialog}>
        <DialogContent className="max-h-[85vh] sm:max-w-[680px]">
          <DialogHeader>
            <DialogTitle>Rascunhos de O.S.</DialogTitle>
            <DialogDescription>
              Continue um preenchimento salvo anteriormente. Rascunhos não possuem número de O.S.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
            {isLoadingDrafts ? (
              <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                Carregando rascunhos...
              </div>
            ) : rascunhos.length === 0 ? (
              <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                Nenhum rascunho salvo.
              </div>
            ) : (
              rascunhos.map((rascunho) => (
                <div key={rascunho.id} className="rounded-lg border p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{rascunho.cliente || "Cliente ainda não selecionado"}</p>
                      <p className="truncate text-sm text-muted-foreground">{rascunho.servico || "Serviço ainda não informado"}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline">Etapa {rascunho.currentStep} de 3</Badge>
                        <span>
                          Salvo em {rascunho.updatedAt ? new Date(rascunho.updatedAt).toLocaleString("pt-BR") : "data não informada"}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" onClick={() => void handleRetomarRascunho(rascunho)}>
                        Continuar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="bg-transparent text-red-600"
                        onClick={() => void handleExcluirRascunho(rascunho)}
                      >
                        <Trash2 className="h-4 w-4" />
                        Excluir
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRascunhosDialog(false)} className="bg-transparent">
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {activeTab === "nova-solicitacao" && (
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t shadow-lg">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Button variant="outline" onClick={handleVoltar} className="gap-2 bg-transparent">
            <X className="h-4 w-4" />
            {currentStep === 1 ? "Cancelar" : "Voltar"}
          </Button>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button variant="outline" onClick={handleAbrirRascunhos} className="gap-2 bg-transparent">
              <ClipboardList className="h-4 w-4" />
              Rascunhos{rascunhos.length > 0 ? ` (${rascunhos.length})` : ""}
            </Button>
            <Button
              variant="outline"
              onClick={() => void handleSalvarRascunho()}
              className="gap-2 bg-transparent"
              disabled={isSavingDraft || Boolean(servicoEmEdicaoId)}
            >
              <FileText className="h-4 w-4" />
              {isSavingDraft ? "Salvando..." : rascunhoAtualId ? "Atualizar rascunho" : "Salvar rascunho"}
            </Button>
            
            {currentStep === 1 ? (
              <Button onClick={handleAvancar} className="gap-2">
                Avançar para Agendamento
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : currentStep === 2 ? (
              <Button onClick={async () => {
                // Auto-gerar OS ao avançar para etapa 3
                const generated = await handleGerarOS()
                if (generated) setCurrentStep(3)
              }} className="gap-2">
              {servicoEmEdicaoId ? "Revisar alterações" : "Revisar O.S."}
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button 
                onClick={handleConfirmarAgendamentoFinal} 
                className="gap-2"
                disabled={isFinalizandoAgendamento}
              >
                {servicoEmEdicaoId ? "Salvar alteracoes" : "Finalizar e Confirmar"}
                <CheckCircle className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  )
}
























































