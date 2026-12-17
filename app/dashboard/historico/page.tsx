"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ErpHeader } from "@/components/erp-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Search, CheckCircle2, Clock, XCircle, Bell, Calendar, FileText, Eye, Paperclip, ChevronLeft, ChevronRight, Trash2, Upload, Loader2, AlertCircle } from "lucide-react"
import { useAccess } from "@/components/access-provider"
import { toIsoDate } from "@/lib/flow-store"
import { compareClientesByName } from "@/lib/clientes-sort"
import { buscarClientesDocumentoSupabase, CLIENTE_COLUMNS_SELETOR, countClientesSupabase, listClientesPaginaSupabase, listClientesSupabase } from "@/lib/supabase/clientes-repo"
import { readClientesFirstPageCache, writeClientesFirstPageCache } from "@/lib/clientes-list-cache"
import { mapClienteToServicoView } from "@/lib/supabase/clientes-view"
import {
  attachOrReplaceOSAssinadaServicoSupabase,
  getServicoDocumentoHtmlSupabase,
  getOSAssinadaArquivoUrl,
  listServicosHistoricoSupabase,
  OS_ASSINADA_ALLOWED_MIME_TYPES,
  removeOSAssinadaServicoSupabase,
  type ServicoSupabaseItem,
} from "@/lib/supabase/servicos-repo"
import { extrairGarantiasServico, type GarantiaServicoItem, type SituacaoGarantia } from "@/lib/garantias-servicos"
import { buildPrintDocument, openPrintWindow, splitSavedOSDocumentHtml } from "@/components/os-generation/print-utils"

type ClienteResumo = {
  id: string
  nome: string
  telefone: string
  email: string
  empresa: string
  cpfCnpj: string
}

type ServicoHistorico = {
  id: string
  createdAt: string
  updatedAt: string
  osNumber: string
  clienteId: string
  nome: string
  data: string
  rawStatus: ServicoSupabaseItem["status"]
  status: "Realizado" | "Programado" | "Cancelado" | "Em execucao"
  valor: number
  observacao: string
  cliente: string
  local: string
  horario: string
  tecnico: string
  osDocumentoHtml: string
  osAssinada: boolean
  osAssinadaNome: string
  osAssinadaStorageBucket: string
  osAssinadaStoragePath: string
  garantias: GarantiaServicoItem[]
}

const statusMap: Record<string, ServicoHistorico["status"]> = {
  executado: "Realizado",
  agendado: "Programado",
  cancelado: "Cancelado",
  em_execucao: "Em execucao",
}

const PAGE_SIZE = 20

type ListaClientesModo = "com_servicos" | "todos"
type HistoricoSearchField = "todos" | "nome" | "telefone" | "email" | "cpf_cnpj" | "endereco" | "contrato" | "os_number" | "servico" | "tecnico" | "local"
type HistoricoSort = "created_desc" | "updated_desc" | "created_asc" | "updated_asc" | "data_desc" | "data_asc" | "nome_asc"

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
}

export default function HistoricoPage() {
  const { can, profile } = useAccess()
  const [listaClientesModo, setListaClientesModo] = useState<ListaClientesModo>("com_servicos")
  const [searchTerm, setSearchTerm] = useState("")
  const [searchField, setSearchField] = useState<HistoricoSearchField>("todos")
  const [sortOrder, setSortOrder] = useState<HistoricoSort>("created_desc")
  const [selectedCliente, setSelectedCliente] = useState<ClienteResumo | null>(null)
  const [clientes, setClientes] = useState<ClienteResumo[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [clientesCountKnown, setClientesCountKnown] = useState(false)
  const [clientesCountUnavailable, setClientesCountUnavailable] = useState(false)
  const [clientesHasMore, setClientesHasMore] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [isLoadingClientes, setIsLoadingClientes] = useState(false)
  const [isLoadingServicos, setIsLoadingServicos] = useState(true)
  const [servicos, setServicos] = useState<ServicoHistorico[]>([])
  const [selectedServico, setSelectedServico] = useState<ServicoHistorico | null>(null)
  const [showOSDialog, setShowOSDialog] = useState(false)
  const [isLoadingDocumento, setIsLoadingDocumento] = useState(false)
  const [documentoError, setDocumentoError] = useState(false)
  const [servicoParaExcluirAnexo, setServicoParaExcluirAnexo] = useState<ServicoHistorico | null>(null)
  const [isDeletingAnexo, setIsDeletingAnexo] = useState(false)
  const [uploadingServicoId, setUploadingServicoId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null)

  const clientesRequestIdRef = useRef(0)
  const documentoRequestIdRef = useRef(0)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadTargetServicoRef = useRef<ServicoHistorico | null>(null)

  const canExcluirAnexo = can("servicos.edit") && (can("servicos.generate_os") || can("servicos.delete"))
  const canAnexarOuSubstituir = can("servicos.edit") && can("servicos.generate_os")

  const loadClientes = useCallback(async (page: number, search: string, field: HistoricoSearchField, sort: HistoricoSort) => {
    const requestId = ++clientesRequestIdRef.current
    const isCachedFirstPage = page === 1 && !search.trim() && field === "todos" && sort === "created_desc" && Boolean(profile?.userId)
    const cached = isCachedFirstPage ? readClientesFirstPageCache(profile!.userId, "created_desc") : null
    const mapRows = (rows: Awaited<ReturnType<typeof listClientesPaginaSupabase>>) => rows.map((c) => {
      const view = mapClienteToServicoView(c)
      return { id: view.id, nome: view.nome, telefone: view.telefone, email: view.email, empresa: view.empresa, cpfCnpj: view.cpfCnpj }
    })
    if (cached) {
      setClientes(mapRows(cached.rows))
      if (typeof cached.count === "number") {
        setTotalCount(cached.count)
        setClientesCountKnown(true)
      }
    }
    if (page === 1 && !search.trim() && typeof cached?.count !== "number") {
      setTotalCount(0)
      setClientesCountKnown(false)
    }
    setIsLoadingClientes(!cached)
    setClientesCountUnavailable(false)
    try {
      if (search.trim() && field === "cpf_cnpj") {
        const result = await buscarClientesDocumentoSupabase({
          page, pageSize: PAGE_SIZE, search,
          sort: sort as "nome_asc" | "created_desc" | "updated_desc" | "created_asc" | "updated_asc",
          columns: CLIENTE_COLUMNS_SELETOR,
        })
        if (requestId !== clientesRequestIdRef.current) return
        setClientes(mapRows(result.data))
        setClientesHasMore(result.hasMore)
        setClientesCountKnown(false)
        return
      }
      if (!search.trim()) {
        const rows = await listClientesPaginaSupabase(page, "todos", sort as "nome_asc" | "created_desc" | "updated_desc" | "created_asc" | "updated_asc", CLIENTE_COLUMNS_SELETOR)
        if (requestId !== clientesRequestIdRef.current) return
        setClientes(mapRows(rows))
        setIsLoadingClientes(false)
        if (isCachedFirstPage) writeClientesFirstPageCache(profile!.userId, { rows, count: cached?.count ?? null, savedAt: Date.now() }, "created_desc")
        if (page === 1) {
          try {
            const count = await countClientesSupabase()
            if (requestId !== clientesRequestIdRef.current) return
            setTotalCount(count)
            setClientesCountKnown(true)
            if (isCachedFirstPage) writeClientesFirstPageCache(profile!.userId, { rows, count, savedAt: Date.now() }, "created_desc")
          } catch (countError) {
            console.error("Falha ao atualizar contagem de clientes no histórico", countError)
            if (requestId === clientesRequestIdRef.current) setClientesCountUnavailable(true)
          }
        }
        return
      }
      const result = await listClientesSupabase({ page, pageSize: PAGE_SIZE, search: search || undefined, searchField: field as "todos" | "nome" | "telefone" | "email" | "cpf_cnpj" | "endereco" | "contrato", sort: sort as "nome_asc" | "created_desc" | "updated_desc" | "created_asc" | "updated_asc", columns: CLIENTE_COLUMNS_SELETOR })
      if (requestId !== clientesRequestIdRef.current) return
      setClientes(mapRows(result.data))
      setTotalCount(result.count)
      setClientesCountKnown(true)
      setClientesHasMore(false)
    } catch (error) {
      if (requestId !== clientesRequestIdRef.current) return
      console.error("Falha ao carregar clientes no historico", error)
      if (!cached) {
        setClientes([])
        setTotalCount(0)
        setClientesCountKnown(false)
        setClientesHasMore(false)
      }
    } finally {
      if (requestId === clientesRequestIdRef.current) setIsLoadingClientes(false)
    }
  }, [profile?.userId])

  // Busca paginada no cadastro completo de clientes.
  useEffect(() => {
    if (listaClientesModo !== "todos" || !profile?.userId) return
    const timer = setTimeout(() => {
      loadClientes(currentPage, searchTerm, searchField, sortOrder)
    }, searchTerm ? 600 : 0)
    return () => clearTimeout(timer)
  }, [currentPage, listaClientesModo, loadClientes, searchTerm, searchField, sortOrder, profile?.userId])

  // Carrega todos os serviços sem o HTML pesado das OS.
  useEffect(() => {
    let mounted = true
    listServicosHistoricoSupabase()
      .then((rows) => {
        if (!mounted) return
        setServicos(
          rows.map((s) => ({
            id: s.id,
            createdAt: s.createdAt,
            updatedAt: s.updatedAt,
            osNumber: s.osNumber,
            clienteId: s.clienteId,
            nome: s.servico,
            data: toIsoDate(s.data) || s.data,
            rawStatus: s.status,
            status: statusMap[s.status] ?? "Programado",
            valor: 0,
            observacao: s.baixaObservacao || `OS ${s.osNumber} registrada no sistema`,
            cliente: s.cliente,
            local: s.local,
            horario: s.horario,
            tecnico: s.tecnico,
            osDocumentoHtml: s.osDocumentoHtml,
            osAssinada: s.osAssinada,
            osAssinadaNome: s.osAssinadaNome,
            osAssinadaStorageBucket: s.osAssinadaStorageBucket,
            osAssinadaStoragePath: s.osAssinadaStoragePath,
            garantias: extrairGarantiasServico(s),
          }))
        )
      })
      .catch((err) => {
        console.error("Falha ao carregar servicos no historico", err)
        if (mounted) setFeedback({ type: "error", message: "Não foi possível carregar o histórico de serviços." })
      })
      .finally(() => {
        if (mounted) setIsLoadingServicos(false)
      })
    return () => { mounted = false }
  }, [])

  const servicosPorCliente = useMemo(() => {
    const counts = new Map<string, number>()
    for (const servico of servicos) {
      if (!servico.clienteId) continue
      counts.set(servico.clienteId, (counts.get(servico.clienteId) || 0) + 1)
    }
    return counts
  }, [servicos])

  const clientesComServicos = useMemo(() => {
    const unicos = new Map<string, ClienteResumo>()
    for (const servico of servicos) {
      if (!servico.clienteId || unicos.has(servico.clienteId)) continue
      unicos.set(servico.clienteId, {
        id: servico.clienteId,
        nome: servico.cliente || "Cliente sem nome",
        telefone: "",
        email: "",
        empresa: "",
        cpfCnpj: "",
      })
    }
    return Array.from(unicos.values()).sort(compareClientesByName)
  }, [servicos])

  const clientesComServicosFiltrados = useMemo(() => {
    const termo = normalizeSearch(searchTerm)
    if (!termo) return clientesComServicos
    const matches = new Set(servicos.filter((servico) => {
      const campos = searchField === "todos"
        ? [servico.cliente, servico.osNumber, servico.nome, servico.tecnico, servico.local]
        : [searchField === "nome" ? servico.cliente : searchField === "os_number" ? servico.osNumber : searchField === "servico" ? servico.nome : searchField === "tecnico" ? servico.tecnico : servico.local]
      return campos.some((campo) => normalizeSearch(campo).includes(termo))
    }).map((servico) => servico.clienteId))
    return clientesComServicos.filter((cliente) => matches.has(cliente.id))
  }, [clientesComServicos, searchTerm, searchField, servicos])

  const clientesComServicosOrdenados = useMemo(() => {
    if (sortOrder === "nome_asc") return [...clientesComServicosFiltrados].sort(compareClientesByName)
    const column = sortOrder.startsWith("created_") ? "createdAt" : sortOrder.startsWith("updated_") ? "updatedAt" : "data"
    const ascending = sortOrder.endsWith("_asc")
    const keys = new Map<string, string>()
    for (const servico of servicos) {
      if (!servico.clienteId) continue
      const value = servico[column]
      const current = keys.get(servico.clienteId)
      if (!current || (ascending ? value < current : value > current)) keys.set(servico.clienteId, value)
    }
    return [...clientesComServicosFiltrados].sort((a, b) => {
      const comparison = (keys.get(a.id) || "").localeCompare(keys.get(b.id) || "")
      return (ascending ? comparison : -comparison) || compareClientesByName(a, b)
    })
  }, [clientesComServicosFiltrados, servicos, sortOrder])

  const clientesComServicosPaginados = useMemo(() => {
    const inicio = (currentPage - 1) * PAGE_SIZE
    return clientesComServicosOrdenados.slice(inicio, inicio + PAGE_SIZE)
  }, [clientesComServicosOrdenados, currentPage])

  const clientesVisiveis = listaClientesModo === "com_servicos" ? clientesComServicosPaginados : clientes
  const totalClientesVisiveis = listaClientesModo === "com_servicos" ? clientesComServicosFiltrados.length : totalCount
  const carregandoLista = listaClientesModo === "com_servicos" ? isLoadingServicos : isLoadingClientes

  const notificacoes = useMemo(() => {
    return servicos.map((s) => ({
      id: `n-${s.id}`,
      clienteId: String(s.clienteId ?? ""),
      servico: s.nome,
      dataEnvio: toIsoDate(s.data) || s.data,
      tipo: `Atualizacao de OS: ${s.status}`,
    }))
  }, [servicos])

  const clienteServicos = selectedCliente ? servicos.filter((s) => s.clienteId === selectedCliente.id) : []
  const clienteNotificacoes = selectedCliente ? notificacoes.filter((n) => n.clienteId === selectedCliente.id) : []

  const servicosRealizados = clienteServicos.filter((s) => s.status === "Realizado").length
  const servicosProgramados = clienteServicos.filter((s) => s.status === "Programado" || s.status === "Em execucao").length
  const servicosCancelados = clienteServicos.filter((s) => s.status === "Cancelado").length
  const totalPages = Math.ceil(totalClientesVisiveis / PAGE_SIZE)
  const documentoSearchSemContagem = listaClientesModo === "todos" && searchField === "cpf_cnpj" && Boolean(searchTerm.trim())

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Realizado": return "bg-green-500/10 text-green-700 border-green-200"
      case "Programado":
      case "Em execucao": return "bg-blue-500/10 text-blue-700 border-blue-200"
      case "Cancelado": return "bg-red-500/10 text-red-700 border-red-200"
      default: return ""
    }
  }

  const garantiaColor: Record<SituacaoGarantia, string> = {
    vencida: "border-red-200 bg-red-50 text-red-700",
    a_vencer: "border-amber-200 bg-amber-50 text-amber-700",
    vigente: "border-green-200 bg-green-50 text-green-700",
  }

  const garantiaLabel: Record<SituacaoGarantia, string> = {
    vencida: "Vencida",
    a_vencer: "A vencer",
    vigente: "Vigente",
  }

  const formatDate = (dateString: string) => {
    const iso = toIsoDate(dateString)
    const date = new Date(`${iso || dateString}T00:00:00`)
    if (Number.isNaN(date.getTime())) return dateString
    return date.toLocaleDateString("pt-BR")
  }

  const buildOSDocumentHtml = (contentHtml: string, osNumberValue: string) =>
    buildPrintDocument(contentHtml, osNumberValue)

  const handleVerOS = async (servico: ServicoHistorico) => {
    const requestId = ++documentoRequestIdRef.current
    setSelectedServico(servico)
    setShowOSDialog(true)
    setDocumentoError(false)
    setIsLoadingDocumento(true)
    try {
      const osDocumentoHtml = await getServicoDocumentoHtmlSupabase(servico.id)
      if (requestId !== documentoRequestIdRef.current) return
      setSelectedServico((current) => current?.id === servico.id ? { ...current, osDocumentoHtml } : current)
    } catch (error) {
      if (requestId !== documentoRequestIdRef.current) return
      console.error("Falha ao carregar documento da OS", error)
      setDocumentoError(true)
    } finally {
      if (requestId === documentoRequestIdRef.current) setIsLoadingDocumento(false)
    }
  }

  const handleImprimirOS = () => {
    if (!selectedServico?.osDocumentoHtml) return
    const { serviceOrderHtml } = splitSavedOSDocumentHtml(selectedServico.osDocumentoHtml)
    if (!serviceOrderHtml) return
    openPrintWindow(serviceOrderHtml, `OS ${selectedServico.osNumber}`)
  }

  const showFeedbackMessage = useCallback((type: "success" | "error", message: string) => {
    setFeedback({ type, message })
    if (type === "success") {
      setTimeout(() => {
        setFeedback((current) => (current?.message === message ? null : current))
      }, 4000)
    }
  }, [])

  const applyUpdatedServicoAttachment = useCallback((updated: ServicoSupabaseItem) => {
    setServicos((prev) =>
      prev.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              osAssinada: updated.osAssinada,
              osAssinadaNome: updated.osAssinadaNome,
              osAssinadaStorageBucket: updated.osAssinadaStorageBucket,
              osAssinadaStoragePath: updated.osAssinadaStoragePath,
            }
          : item,
      ),
    )
    setSelectedServico((prev) =>
      prev && prev.id === updated.id
        ? {
            ...prev,
            osAssinada: updated.osAssinada,
            osAssinadaNome: updated.osAssinadaNome,
            osAssinadaStorageBucket: updated.osAssinadaStorageBucket,
            osAssinadaStoragePath: updated.osAssinadaStoragePath,
          }
        : prev,
    )
  }, [])

  const handleAbrirAnexoAssinado = async (servico: ServicoHistorico) => {
    if (!servico.osAssinadaStorageBucket || !servico.osAssinadaStoragePath) return
    try {
      const signedUrl = await getOSAssinadaArquivoUrl(servico.osAssinadaStorageBucket, servico.osAssinadaStoragePath)
      window.open(signedUrl, "_blank", "noopener,noreferrer")
    } catch (error) {
      console.error("Falha ao abrir anexo assinado da OS", error)
      showFeedbackMessage("error", error instanceof Error ? error.message : "Falha ao abrir anexo assinado da OS.")
    }
  }

  const handleConfirmarExclusaoAnexo = async () => {
    if (!servicoParaExcluirAnexo) return
    setIsDeletingAnexo(true)
    setFeedback(null)
    try {
      const updated = await removeOSAssinadaServicoSupabase({
        servicoId: servicoParaExcluirAnexo.id,
        osNumber: servicoParaExcluirAnexo.osNumber,
        clienteId: servicoParaExcluirAnexo.clienteId,
        statusAtual: servicoParaExcluirAnexo.rawStatus,
        arquivoNome: servicoParaExcluirAnexo.osAssinadaNome,
        storageBucket: servicoParaExcluirAnexo.osAssinadaStorageBucket,
        storagePath: servicoParaExcluirAnexo.osAssinadaStoragePath,
      })
      applyUpdatedServicoAttachment(updated)
      showFeedbackMessage("success", `Anexo assinado da ${servicoParaExcluirAnexo.osNumber} excluído com sucesso.`)
      setServicoParaExcluirAnexo(null)
    } catch (error) {
      console.error("Falha ao excluir anexo assinado da OS", error)
      showFeedbackMessage("error", error instanceof Error ? error.message : "Falha ao excluir anexo assinado da OS.")
    } finally {
      setIsDeletingAnexo(false)
    }
  }

  const handleIniciarUploadAnexo = (servico: ServicoHistorico) => {
    if (!canAnexarOuSubstituir || uploadingServicoId) return
    uploadTargetServicoRef.current = servico
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
      fileInputRef.current.click()
    }
  }

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    const targetServico = uploadTargetServicoRef.current
    uploadTargetServicoRef.current = null
    if (!file || !targetServico) return

    if (!OS_ASSINADA_ALLOWED_MIME_TYPES.includes(file.type as (typeof OS_ASSINADA_ALLOWED_MIME_TYPES)[number])) {
      showFeedbackMessage("error", "Formato inválido. Envie um arquivo PDF, JPG ou PNG.")
      return
    }

    const isReplacement = Boolean(targetServico.osAssinada && targetServico.osAssinadaStoragePath)
    setUploadingServicoId(targetServico.id)
    setFeedback(null)
    try {
      const updated = await attachOrReplaceOSAssinadaServicoSupabase({
        servicoId: targetServico.id,
        osNumber: targetServico.osNumber,
        clienteId: targetServico.clienteId,
        arquivo: file,
        previousStorageBucket: isReplacement ? targetServico.osAssinadaStorageBucket : undefined,
        previousStoragePath: isReplacement ? targetServico.osAssinadaStoragePath : undefined,
        previousArquivoNome: isReplacement ? targetServico.osAssinadaNome : undefined,
      })
      applyUpdatedServicoAttachment(updated)
      showFeedbackMessage(
        "success",
        isReplacement
          ? `Anexo assinado da ${targetServico.osNumber} substituído com sucesso.`
          : `Anexo assinado da ${targetServico.osNumber} enviado com sucesso.`,
      )
    } catch (error) {
      console.error("Falha ao enviar anexo assinado da OS", error)
      showFeedbackMessage("error", error instanceof Error ? error.message : "Falha ao enviar anexo assinado da OS.")
    } finally {
      setUploadingServicoId(null)
    }
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <ErpHeader />
      <main className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="mb-2 text-3xl font-bold text-foreground">Histórico de Serviços</h1>
          <p className="text-muted-foreground">Visualize os serviços interligados ao cadastro e as OS geradas.</p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={(e) => void handleFileSelected(e)}
          className="hidden"
        />

        {feedback && (
          <Alert
            variant={feedback.type === "error" ? "destructive" : "default"}
            className={`mb-6 ${feedback.type === "success" ? "border-green-200 bg-green-50 text-green-800" : ""}`}
          >
            {feedback.type === "error" ? (
              <AlertCircle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-green-600" />
            )}
            <AlertDescription>{feedback.message}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Painel esquerdo — lista paginada de clientes */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Selecionar Cliente</CardTitle>
              <CardDescription>
                {listaClientesModo === "com_servicos"
                  ? `${totalClientesVisiveis.toLocaleString("pt-BR")} cliente(s) com serviço`
                  : documentoSearchSemContagem ? "Resultados de CPF ou CNPJ"
                  : clientesCountKnown
                    ? `${totalCount.toLocaleString("pt-BR")} clientes cadastrados`
                    : clientesCountUnavailable ? "Total de clientes indisponível" : "Contando clientes..."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs
                value={listaClientesModo}
                onValueChange={(value) => {
                  setListaClientesModo(value as ListaClientesModo)
                  setSearchTerm("")
                  setSearchField("todos")
                  setSortOrder("created_desc")
                  setCurrentPage(1)
                }}
                className="mb-3"
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="com_servicos">
                    Com serviços ({clientesComServicos.length})
                  </TabsTrigger>
                  <TabsTrigger value="todos">Todos</TabsTrigger>
                </TabsList>
              </Tabs>
              <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Pesquisar por</label>
                  <Select value={searchField} onValueChange={(value) => { setSearchField(value as HistoricoSearchField); setCurrentPage(1) }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos</SelectItem>
                      <SelectItem value="nome">Cliente</SelectItem>
                      {listaClientesModo === "com_servicos" ? (
                        <>
                          <SelectItem value="os_number">Número da OS</SelectItem>
                          <SelectItem value="servico">Serviço</SelectItem>
                          <SelectItem value="tecnico">Técnico</SelectItem>
                          <SelectItem value="local">Local</SelectItem>
                        </>
                      ) : (
                        <>
                          <SelectItem value="telefone">Telefone</SelectItem>
                          <SelectItem value="email">E-mail</SelectItem>
                          <SelectItem value="cpf_cnpj">CPF ou CNPJ</SelectItem>
                          <SelectItem value="endereco">Endereço</SelectItem>
                          <SelectItem value="contrato">Número do contrato</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Ordenar por</label>
                  <Select value={sortOrder} onValueChange={(value) => { setSortOrder(value as HistoricoSort); setCurrentPage(1) }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="created_desc">Adicionados recentemente</SelectItem>
                      <SelectItem value="updated_desc">Atualizados recentemente</SelectItem>
                      <SelectItem value="created_asc">Adicionados há mais tempo</SelectItem>
                      <SelectItem value="updated_asc">Atualizados há mais tempo</SelectItem>
                      {listaClientesModo === "com_servicos" ? (
                        <>
                          <SelectItem value="data_desc">Serviço mais recente</SelectItem>
                          <SelectItem value="data_asc">Serviço mais antigo</SelectItem>
                        </>
                      ) : null}
                      <SelectItem value="nome_asc">Nome: A a Z</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="mb-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Digite o termo para pesquisar..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value)
                      setCurrentPage(1)
                    }}
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="max-h-[520px] space-y-2 overflow-y-auto">
                {carregandoLista ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">Carregando...</p>
                ) : clientesVisiveis.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    {listaClientesModo === "com_servicos" ? "Nenhum cliente com serviço encontrado" : "Nenhum cliente encontrado"}
                  </p>
                ) : (
                  clientesVisiveis.map((cliente) => (
                    <div
                      key={cliente.id}
                      onClick={() => setSelectedCliente(cliente)}
                      className={`cursor-pointer rounded-lg border p-3 transition-all hover:shadow-md ${
                        selectedCliente?.id === cliente.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-foreground text-sm">{cliente.nome}</h3>
                        {listaClientesModo === "com_servicos" ? (
                          <Badge variant="secondary" className="shrink-0 text-[11px]">
                            {servicosPorCliente.get(cliente.id) || 0} serviço(s)
                          </Badge>
                        ) : null}
                      </div>
                      {cliente.empresa && cliente.empresa !== cliente.nome && (
                        <p className="text-xs text-muted-foreground">{cliente.empresa}</p>
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">{cliente.telefone || cliente.cpfCnpj}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Paginação */}
              {(documentoSearchSemContagem ? currentPage > 1 || clientesHasMore : totalPages > 1) && (
                <div className="mt-3 flex items-center justify-between border-t pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1 || carregandoLista}
                    className="gap-1 px-2"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Ant.
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {documentoSearchSemContagem ? `Página ${currentPage}` : `${currentPage}/${totalPages}`}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCurrentPage((p) => documentoSearchSemContagem ? p + 1 : Math.min(totalPages, p + 1))}
                    disabled={(documentoSearchSemContagem ? !clientesHasMore : currentPage >= totalPages) || carregandoLista}
                    className="gap-1 px-2"
                  >
                    Próx.
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Painel direito */}
          <div className="space-y-6 lg:col-span-2">
            {!selectedCliente ? (
              <Card>
                <CardContent className="flex items-center justify-center py-16">
                  <div className="text-center">
                    <FileText className="mx-auto mb-4 h-16 w-16 text-muted-foreground" />
                    <p className="text-muted-foreground">Selecione um cliente para visualizar o histórico</p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Card>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-4">
                        <div className="rounded-full bg-green-500/10 p-3"><CheckCircle2 className="h-6 w-6 text-green-600" /></div>
                        <div><p className="text-2xl font-bold text-foreground">{servicosRealizados}</p><p className="text-sm text-muted-foreground">Realizados</p></div>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-4">
                        <div className="rounded-full bg-blue-500/10 p-3"><Clock className="h-6 w-6 text-blue-600" /></div>
                        <div><p className="text-2xl font-bold text-foreground">{servicosProgramados}</p><p className="text-sm text-muted-foreground">Programados</p></div>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-4">
                        <div className="rounded-full bg-red-500/10 p-3"><XCircle className="h-6 w-6 text-red-600" /></div>
                        <div><p className="text-2xl font-bold text-foreground">{servicosCancelados}</p><p className="text-sm text-muted-foreground">Cancelados</p></div>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Serviços Cadastrados</CardTitle>
                    <CardDescription>Histórico completo de serviços para {selectedCliente.nome}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {clienteServicos.length === 0 ? (
                        <p className="py-8 text-center text-muted-foreground">Nenhum serviço cadastrado para este cliente</p>
                      ) : (
                        clienteServicos.map((servico) => (
                          <div key={servico.id} className="rounded-lg border border-border p-4 transition-shadow hover:shadow-md">
                            <div className="mb-2 flex items-start justify-between gap-3">
                              <div>
                                <h4 className="font-semibold text-foreground">{servico.nome}</h4>
                                <div className="mt-1 flex items-center gap-2">
                                  <Calendar className="h-3 w-3 text-muted-foreground" />
                                  <span className="text-sm text-muted-foreground">{formatDate(servico.data)}</span>
                                  <span className="text-xs text-muted-foreground">{servico.osNumber}</span>
                                </div>
                              </div>
                              <Badge className={getStatusColor(servico.status)}>{servico.status}</Badge>
                            </div>
                            {servico.garantias.length > 0 && (
                              <div className="mb-3 rounded-md border bg-muted/20 p-3">
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Garantias</p>
                                <div className="flex flex-wrap gap-2">
                                  {servico.garantias.map((garantia) => (
                                    <div key={garantia.id} className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-xs">
                                      <span className="font-medium">{garantia.cobertura}</span>
                                      <Badge variant="outline" className={garantiaColor[garantia.situacao]}>{garantiaLabel[garantia.situacao]}</Badge>
                                      <span className="text-muted-foreground">até {formatDate(garantia.vencimento)}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            <p className="mb-3 text-sm text-muted-foreground">{servico.observacao}</p>
                            <div className="flex flex-wrap gap-2">
                              <Button variant="outline" size="sm" onClick={() => void handleVerOS(servico)}>
                                <Eye className="mr-2 h-4 w-4" />
                                Ver OS
                              </Button>
                              {servico.osAssinada && servico.osAssinadaStoragePath ? (
                                <>
                                  <Button variant="outline" size="sm" onClick={() => void handleAbrirAnexoAssinado(servico)}>
                                    <Paperclip className="mr-2 h-4 w-4" />
                                    Ver anexo assinado
                                  </Button>
                                  {canAnexarOuSubstituir ? (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={uploadingServicoId === servico.id || isDeletingAnexo}
                                      onClick={() => handleIniciarUploadAnexo(servico)}
                                    >
                                      {uploadingServicoId === servico.id ? (
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                      ) : (
                                        <Upload className="mr-2 h-4 w-4" />
                                      )}
                                      Substituir anexo
                                    </Button>
                                  ) : null}
                                  {canExcluirAnexo ? (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={uploadingServicoId === servico.id || isDeletingAnexo}
                                      onClick={() => setServicoParaExcluirAnexo(servico)}
                                      className="text-destructive hover:text-destructive"
                                    >
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      Excluir anexo
                                    </Button>
                                  ) : null}
                                </>
                              ) : canAnexarOuSubstituir ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={uploadingServicoId === servico.id}
                                  onClick={() => handleIniciarUploadAnexo(servico)}
                                >
                                  {uploadingServicoId === servico.id ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  ) : (
                                    <Upload className="mr-2 h-4 w-4" />
                                  )}
                                  Anexar OS assinada
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Histórico de Notificacoes</CardTitle>
                    <CardDescription>Registro das atualizacoes de OS por cliente</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {clienteNotificacoes.length === 0 ? (
                        <p className="py-8 text-center text-muted-foreground">Nenhuma notificacao registrada para este cliente</p>
                      ) : (
                        clienteNotificacoes.map((notificacao) => (
                          <div key={notificacao.id} className="flex items-start gap-3 rounded-lg bg-muted/50 p-3">
                            <div className="mt-1 rounded-full bg-primary/10 p-2"><Bell className="h-4 w-4 text-primary" /></div>
                            <div className="flex-1">
                              <p className="text-sm font-medium text-foreground">{notificacao.tipo}</p>
                              <p className="text-sm text-muted-foreground">
                                Atualizacao no serviço <span className="font-medium">{notificacao.servico}</span> em {formatDate(notificacao.dataEnvio)}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>

        <Dialog open={showOSDialog} onOpenChange={setShowOSDialog}>
          <DialogContent className="max-h-[95vh] w-[96vw] overflow-y-auto sm:max-w-[1200px]">
            <DialogHeader>
              <DialogTitle>Preview da OS</DialogTitle>
              <DialogDescription>Visualizacao do documento salvo da ordem de serviço.</DialogDescription>
            </DialogHeader>
            {selectedServico && (
              <div className="space-y-4 text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant="default">{selectedServico.osNumber}</Badge>
                  <Badge className={getStatusColor(selectedServico.status)}>{selectedServico.status}</Badge>
                </div>
                <Card>
                  <CardContent className="space-y-2 pt-4">
                    <p><span className="text-muted-foreground">Serviço:</span> {selectedServico.nome}</p>
                    <p><span className="text-muted-foreground">Cliente:</span> {selectedServico.cliente}</p>
                    <p><span className="text-muted-foreground">Local:</span> {selectedServico.local || "-"}</p>
                    <p><span className="text-muted-foreground">Data:</span> {formatDate(selectedServico.data)}</p>
                    <p><span className="text-muted-foreground">Horario:</span> {selectedServico.horario || "-"}</p>
                    <p><span className="text-muted-foreground">Técnico:</span> {selectedServico.tecnico || "-"}</p>
                    <p><span className="text-muted-foreground">OS assinada:</span> {selectedServico.osAssinada ? (selectedServico.osAssinadaNome || "Arquivo anexado") : "Nao"}</p>
                  </CardContent>
                </Card>
                {isLoadingDocumento ? (
                  <p className="text-xs text-muted-foreground">Carregando documento da OS...</p>
                ) : documentoError ? (
                  <p className="text-xs text-destructive">Não foi possível carregar o documento da OS.</p>
                ) : selectedServico.osDocumentoHtml ? (
                  <div className="overflow-hidden rounded-lg border">
                    <iframe
                      title={`preview-${selectedServico.osNumber}`}
                      srcDoc={buildOSDocumentHtml(selectedServico.osDocumentoHtml, selectedServico.osNumber)}
                      className="h-[58vh] w-full min-h-[520px]"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-amber-600">Esta OS ainda não possui documento salvo.</p>
                )}
              </div>
            )}
            <DialogFooter className="flex-wrap gap-2">
              {selectedServico?.osAssinada && selectedServico.osAssinadaStoragePath ? (
                <>
                  <Button variant="outline" onClick={() => void handleAbrirAnexoAssinado(selectedServico)} className="bg-transparent">
                    <Paperclip className="mr-2 h-4 w-4" />
                    Ver anexo assinado
                  </Button>
                  {canAnexarOuSubstituir ? (
                    <Button
                      variant="outline"
                      disabled={uploadingServicoId === selectedServico.id || isDeletingAnexo}
                      onClick={() => handleIniciarUploadAnexo(selectedServico)}
                      className="bg-transparent"
                    >
                      {uploadingServicoId === selectedServico.id ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="mr-2 h-4 w-4" />
                      )}
                      Substituir anexo
                    </Button>
                  ) : null}
                  {canExcluirAnexo ? (
                    <Button
                      variant="outline"
                      disabled={uploadingServicoId === selectedServico.id || isDeletingAnexo}
                      onClick={() => setServicoParaExcluirAnexo(selectedServico)}
                      className="bg-transparent text-destructive hover:text-destructive"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Excluir anexo
                    </Button>
                  ) : null}
                </>
              ) : selectedServico && canAnexarOuSubstituir ? (
                <Button
                  variant="outline"
                  disabled={uploadingServicoId === selectedServico.id}
                  onClick={() => handleIniciarUploadAnexo(selectedServico)}
                  className="bg-transparent"
                >
                  {uploadingServicoId === selectedServico.id ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 h-4 w-4" />
                  )}
                  Anexar OS assinada
                </Button>
              ) : null}
              {selectedServico?.osDocumentoHtml ? (
                <Button variant="outline" onClick={handleImprimirOS} className="bg-transparent">
                  Imprimir OS
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setShowOSDialog(false)} className="bg-transparent">
                Fechar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmActionDialog
          open={Boolean(servicoParaExcluirAnexo)}
          title="Excluir anexo assinado"
          description="Tem certeza que deseja excluir o anexo assinado desta Ordem de Serviço?"
          details={
            servicoParaExcluirAnexo
              ? [
                  { label: "OS", value: servicoParaExcluirAnexo.osNumber },
                  { label: "Serviço", value: servicoParaExcluirAnexo.nome },
                  { label: "Cliente", value: servicoParaExcluirAnexo.cliente },
                  { label: "Arquivo", value: servicoParaExcluirAnexo.osAssinadaNome || "Anexo assinado" },
                ]
              : undefined
          }
          warningMessage="O arquivo será removido do armazenamento e a OS voltará a constar sem assinatura digitalizada."
          confirmLabel="Excluir anexo"
          cancelLabel="Cancelar"
          isLoading={isDeletingAnexo}
          onConfirm={() => void handleConfirmarExclusaoAnexo()}
          onCancel={() => {
            if (!isDeletingAnexo) setServicoParaExcluirAnexo(null)
          }}
        />
      </main>
    </div>
  )
}
