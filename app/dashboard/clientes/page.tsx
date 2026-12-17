"use client"

import { ErpHeader } from "@/components/erp-header"
import { TIPOS_AMBIENTE_CLIENTE } from "@/lib/cadastro-options"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Search, Plus, Edit, UserPlus, Users, Trash2, MapPin, Phone,
  Building2, FileText, Upload, ChevronRight, Home, Save, X, Download, Eye
} from 'lucide-react'
import { ConfirmActionDialog, type ConfirmDetailItem } from "@/components/ui/confirm-action-dialog"
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ensureFlowStoreInitialized, loadFlowContratos, saveFlowContratos, setFlowClientes } from "@/lib/flow-store"
import { isApiMode } from "@/lib/runtime-config"
import { CLIENTE_COLUMNS_DUPLICATAS, countClientesSupabase, deleteClienteSupabase, getClienteSupabase, listClientesCompletosSupabase, listClientesPaginaSupabase, listClientesSupabase, upsertClienteSupabase, type ClienteInput } from "@/lib/supabase/clientes-repo"
import { readClientesFirstPageCache, writeClientesFirstPageCache } from "@/lib/clientes-list-cache"
import { listContratosResumoClientesSupabase, type ContratoSupabaseItem } from "@/lib/supabase/contratos-repo"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { clienteMatchesSearch } from "@/lib/supabase/clientes-search"
import { useAccess } from "@/components/access-provider"

// Types
type TipoCliente = "pf" | "pj"
type StatusCliente = "Ativo" | "Inativo" | "Suspenso"
type TipoContrato = "Recorrente" | "Avulso" | ""
type SituacaoContrato = "Em dia" | "A vencer" | "Vencido" | ""
type FiltroContrato = "todos" | "com_contrato" | "sem_contrato" | "em_dia" | "a_vencer" | "vencido"

type LocalAtendimento = {
  id: string
  nome: string
  cep: string
  endereco: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  estado: string
  tipoAmbiente: string
  tipoAtividade: string
}

type Contato = {
  id: string
  nome: string
  cargo: string
  telefone: string
  email: string
  principal: boolean
}

type ClienteArquivo = {
  id: string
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

type Cliente = {
  id: string
  tipoCliente: TipoCliente
  nome: string
  nomeFantasia: string
  telefone: string
  email: string
  status: StatusCliente
  cpf: string
  cnpj: string
  inscricaoEstadual: string
  inscricaoMunicipal: string
  locais: LocalAtendimento[]
  contatos: Contato[]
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
  tipoContrato: TipoContrato
  dataInicioContrato: string
  dataFimContrato: string
  situacaoContrato: SituacaoContrato
  observacoesInternas: string
  arquivos: ClienteArquivo[]
}

const clienteInicial: Omit<Cliente, 'id'> = {
  tipoCliente: "pf",
  nome: "",
  nomeFantasia: "",
  telefone: "",
  email: "",
  status: "Ativo",
  cpf: "",
  cnpj: "",
  inscricaoEstadual: "",
  inscricaoMunicipal: "",
  locais: [],
  contatos: [],
  canalPreferencial: "whatsapp",
  horariosContato: "",
  notifAgendamentos: true,
  notifLembretes: true,
  notifCertificados: false,
  notifCobrancas: true,
  horariosAtendimento: "",
  autorizacaoPrevia: false,
  epiEspecifico: false,
  possuiPets: false,
  observacoesOperacionais: "",
  possuiContrato: false,
  tipoContrato: "",
  dataInicioContrato: "",
  dataFimContrato: "",
  situacaoContrato: "",
  observacoesInternas: "",
  arquivos: []
}

const localInicial: Omit<LocalAtendimento, 'id'> = {
  nome: "",
  cep: "",
  endereco: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  estado: "",
  tipoAmbiente: "",
  tipoAtividade: ""
}

const contatoInicial: Omit<Contato, 'id'> = {
  nome: "",
  cargo: "",
  telefone: "",
  email: "",
  principal: false
}

type GrupoDuplicata = {
  chave: string
  tipo: "cpf" | "cnpj" | "nome"
  clientes: Cliente[]
}

export default function ClientesPage() {
  const router = useRouter()
  const { can, profile } = useAccess()
  const [activeTab, setActiveTab] = useState<"consultar" | "cadastrar" | "duplicatas">("consultar")
  const [searchTerm, setSearchTerm] = useState("")
  const [contractFilter, setContractFilter] = useState<FiltroContrato>("todos")
  const [statusFilter, setStatusFilter] = useState<StatusCliente | "todos">("todos")
  const [editingClient, setEditingClient] = useState<Cliente | null>(null)
  
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [contratosSupabase, setContratosSupabase] = useState<ContratoSupabaseItem[]>([])
  const [clientesLoaded, setClientesLoaded] = useState(false)
  const [loadError, setLoadError] = useState("")
  const clientesRequestIdRef = useRef(0)
  const [isSavingCliente, setIsSavingCliente] = useState(false)
  const [confirmCliente, setConfirmCliente] = useState<{
    open: boolean
    action: "salvar" | "contrato" | "servico" | null
    details: ConfirmDetailItem[]
    warningMessage?: string
  }>({ open: false, action: null, details: [] })
  const [currentPage, setCurrentPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [isLoadingPage, setIsLoadingPage] = useState(false)
  const [isRefreshingFirstPage, setIsRefreshingFirstPage] = useState(false)
  const [countKnown, setCountKnown] = useState(false)
  const [countUnavailable, setCountUnavailable] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [appliedSearchTerm, setAppliedSearchTerm] = useState("")
  const PAGE_SIZE = 20
  const apiMode = isApiMode()
  const clienteIdsConsultaContratosKey = useMemo(
    () => clientes.map((cliente) => String(cliente.id)).filter(Boolean).join(","),
    [clientes],
  )

  // Estados da aba de duplicatas
  const [duplicatasGrupos, setDuplicatasGrupos] = useState<GrupoDuplicata[]>([])
  const [isLoadingDuplicatas, setIsLoadingDuplicatas] = useState(false)
  const [isDeletingDuplicata, setIsDeletingDuplicata] = useState<string | null>(null)
  const [duplicatasVerificadas, setDuplicatasVerificadas] = useState(false)

  const loadClientes = useCallback(async (page: number, search: string, status: string, userId: string) => {
    if (!apiMode) return
    const requestId = ++clientesRequestIdRef.current
    const normalizedSearch = search.trim()
    const isFirstPage = page === 1 && !normalizedSearch && status === "todos"
    const cached = isFirstPage ? readClientesFirstPageCache(userId) : null
    if (page === 1 && !normalizedSearch && typeof cached?.count !== "number") {
      setTotalCount(0)
      setCountKnown(false)
    }
    if (cached) {
      setClientes(cached.rows as Cliente[])
      if (typeof cached.count === "number") {
        setTotalCount(cached.count)
        setCountKnown(true)
      }
      setClientesLoaded(true)
      setAppliedSearchTerm("")
    }
    setIsLoadingPage(!cached)
    setIsRefreshingFirstPage(Boolean(cached))
    setCountUnavailable(false)
    setLoadError("")
    try {
      if (!normalizedSearch) {
        const rows = await listClientesPaginaSupabase(page, status)
        if (requestId !== clientesRequestIdRef.current) return
        setClientes(rows as Cliente[])
        setClientesLoaded(true)
        setAppliedSearchTerm("")
        setIsLoadingPage(false)
        if (isFirstPage) writeClientesFirstPageCache(userId, { rows, count: cached?.count ?? null, savedAt: Date.now() })
        if (page !== 1) return
        try {
          const count = await countClientesSupabase(status)
          if (requestId !== clientesRequestIdRef.current) return
          setTotalCount(count)
          setCountKnown(true)
          if (isFirstPage) writeClientesFirstPageCache(userId, { rows, count, savedAt: Date.now() })
        } catch (countError) {
          console.error("Falha ao atualizar contagem de clientes", countError)
          if (requestId === clientesRequestIdRef.current) setCountUnavailable(true)
        }
        return
      }
      const clientesResult = await listClientesSupabase({
        page,
        pageSize: PAGE_SIZE,
        search: normalizedSearch || undefined,
        status,
      })
      if (requestId !== clientesRequestIdRef.current) return
      setClientes(clientesResult.data as Cliente[])
      setTotalCount(clientesResult.count)
      setCountKnown(true)
      setAppliedSearchTerm(normalizedSearch)
    } catch (error) {
      if (requestId !== clientesRequestIdRef.current) return
      console.error("Falha ao carregar clientes no Supabase", error)
      if (!cached) {
        setClientes([])
        setTotalCount(0)
        setCountKnown(false)
        setAppliedSearchTerm(normalizedSearch)
        setLoadError("Não foi possível concluir a busca de clientes. Tente novamente.")
      } else {
        setLoadError("Não foi possível atualizar os clientes. Exibindo a última lista salva nesta sessão.")
      }
    } finally {
      if (requestId === clientesRequestIdRef.current) {
        setIsLoadingPage(false)
        setIsRefreshingFirstPage(false)
        setClientesLoaded(true)
      }
    }
  }, [apiMode])

  useEffect(() => {
    if (!apiMode) return
    if (!clienteIdsConsultaContratosKey) {
      setContratosSupabase([])
      return
    }
    let mounted = true
    listContratosResumoClientesSupabase(clienteIdsConsultaContratosKey.split(","))
      .then((contratos) => { if (mounted) setContratosSupabase(contratos) })
      .catch((error) => {
        console.error("Falha ao carregar contratos dos clientes", error)
        if (mounted) setContratosSupabase([])
    })
    return () => { mounted = false }
  }, [apiMode, clienteIdsConsultaContratosKey])

  // Carga inicial (modo local)
  useEffect(() => {
    if (apiMode) return
    const store = ensureFlowStoreInitialized("operacional")
    const localClientes = Array.isArray(store.clientes) ? (store.clientes as Cliente[]) : []
    setClientes(localClientes)
    setTotalCount(localClientes.length)
    setContratosSupabase([])
    setClientesLoaded(true)
  }, [apiMode])

  // Carga paginada com debounce na busca; a primeira página usa cache da sessão.
  useEffect(() => {
    if (!apiMode || !profile?.userId) return
    const timer = setTimeout(() => {
      loadClientes(currentPage, searchTerm, statusFilter, profile.userId)
    }, searchTerm ? 350 : 0)
    return () => clearTimeout(timer)
  }, [searchTerm, statusFilter, currentPage, apiMode, profile?.userId, loadClientes])


  useEffect(() => {
    if (!clientesLoaded || apiMode) return
    setFlowClientes(clientes as any[])
  }, [clientes, clientesLoaded, apiMode])

  const [formData, setFormData] = useState<Omit<Cliente, 'id'>>(clienteInicial)

  // Handlers
  const handleInputChange = (field: keyof Omit<Cliente, 'id'>, value: unknown) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const addLocal = () => {
    const novoLocal: LocalAtendimento = {
      id: Date.now().toString(),
      ...localInicial
    }
    setFormData(prev => ({ ...prev, locais: [...prev.locais, novoLocal] }))
  }

  const updateLocal = (id: string, field: keyof LocalAtendimento, value: string) => {
    setFormData(prev => ({
      ...prev,
      locais: prev.locais.map(l => l.id === id ? { ...l, [field]: value } : l)
    }))
  }

  const removeLocal = (id: string) => {
    setFormData(prev => ({ ...prev, locais: prev.locais.filter(l => l.id !== id) }))
  }

  const addContato = () => {
    const novoContato: Contato = {
      id: Date.now().toString(),
      ...contatoInicial
    }
    setFormData(prev => ({ ...prev, contatos: [...prev.contatos, novoContato] }))
  }

  const updateContato = (id: string, field: keyof Contato, value: string | boolean) => {
    setFormData(prev => ({
      ...prev,
      contatos: prev.contatos.map(c => c.id === id ? { ...c, [field]: value } : c)
    }))
  }

  const removeContato = (id: string) => {
    setFormData(prev => ({ ...prev, contatos: prev.contatos.filter(c => c.id !== id) }))
  }

// Validação dos campos obrigatórios
const isFormValid = () => {
  // Campos obrigatórios básicos
  if (!formData.nome.trim()) return false
  if (!formData.telefone.trim()) return false
  if (!formData.email.trim()) return false
  
  // Validação condicional PF/PJ
  if (formData.tipoCliente === "pj" && !formData.cnpj.trim()) return false
  
  return true
}

const handleOpenConfirmCliente = (action: "salvar" | "contrato" | "servico") => {
  if (!isFormValid()) {
    alert("Por favor, preencha todos os campos obrigatorios: Nome, Telefone, E-mail e CNPJ (para Pessoa Juridica)")
    return
  }

  const docValue = formData.tipoCliente === "pj"
    ? (formData.cnpj?.trim() || "")
    : (formData.cpf?.trim() || "")

  // Verificar duplicidade por CNPJ/CPF (apenas para novos registros)
  let warningMessage: string | undefined
  if (!editingClient && docValue) {
    const jaExiste = clientes.some((c) => {
      const docExistente = (c as any).cnpj?.trim() || (c as any).cpf?.trim() || ""
      return docExistente && docExistente === docValue
    })
    if (jaExiste) {
      warningMessage = `Já existe um cliente cadastrado com o documento "${docValue}". Verifique se não é um cadastro duplicado.`
    }
  }

  const actionLabels = {
    salvar: "Salvar cliente",
    contrato: "Salvar e criar contrato",
    servico: "Salvar e criar serviço",
  }

  setConfirmCliente({
    open: true,
    action,
    warningMessage,
    details: [
      { label: "Nome", value: formData.nome || "" },
      { label: "Tipo", value: formData.tipoCliente === "pj" ? "Pessoa Jurídica" : "Pessoa Física" },
      ...(docValue ? [{ label: formData.tipoCliente === "pj" ? "CNPJ" : "CPF", value: docValue }] : []),
      { label: "Telefone", value: formData.telefone || "" },
      { label: "E-mail", value: formData.email || "" },
      { label: "Ação", value: actionLabels[action] },
    ],
  })
}

const handleSubmit = async (action: "salvar" | "contrato" | "servico") => {
  if (!isFormValid()) {
    alert("Por favor, preencha todos os campos obrigatorios: Nome, Telefone, E-mail e CNPJ (para Pessoa Juridica)")
    return
  }

  setIsSavingCliente(true)

  try {
    let clienteId: string

    if (apiMode) {
      const payload: ClienteInput = {
        ...(formData as ClienteInput),
        id: editingClient?.id,
      }

      const saved = await upsertClienteSupabase(payload)
      const savedCliente = saved as Cliente

      setClientes((prev) => {
        if (editingClient?.id) {
          return prev.map((c) => (c.id === editingClient.id ? savedCliente : c))
        }
        return [savedCliente, ...prev]
      })

      clienteId = String(saved.id)
      setEditingClient(null)
    } else {
      if (editingClient) {
        setClientes((prev) => prev.map((c) => (c.id === editingClient.id ? { ...formData, id: editingClient.id } : c)))
        clienteId = editingClient.id
        setEditingClient(null)
      } else {
        clienteId = Date.now().toString()
        const novoCliente: Cliente = {
          id: clienteId,
          ...formData,
        }
        setClientes((prev) => [...prev, novoCliente])
      }
    }

    setFormData(clienteInicial)

    if (action === "salvar") {
      setActiveTab("consultar")
      if (apiMode && profile?.userId) {
        if (currentPage === 1) void loadClientes(1, searchTerm, statusFilter, profile.userId)
        else setCurrentPage(1)
      }
    } else if (action === "contrato") {
      router.push(`/dashboard/clientes/contratos?clienteId=${clienteId}`)
    } else if (action === "servico") {
      router.push(`/dashboard/servicos?clienteId=${clienteId}`)
    }
  } catch (error) {
    console.error("Falha ao salvar cliente", error)
    alert("Falha ao salvar cliente. Verifique permissões/perfil e tente novamente.")
  } finally {
    setIsSavingCliente(false)
  }
}

  const handleEdit = async (cliente: Cliente) => {
    if (apiMode) {
      try {
        const full = await getClienteSupabase(cliente.id) as Cliente
        const { id, ...rest } = full
        setFormData(rest)
        setEditingClient(full)
      } catch {
        const { id, ...rest } = cliente
        setFormData(rest)
        setEditingClient(cliente)
      }
    } else {
      const { id, ...rest } = cliente
      setFormData(rest)
      setEditingClient(cliente)
    }
    setActiveTab("cadastrar")
  }

  const handleDelete = async (cliente: Cliente) => {
    const confirmed = window.confirm(`Excluir o cliente "${cliente.nome}"? Esta ação não pode ser desfeita.`)
    if (!confirmed) return

    try {
      if (apiMode) {
        await deleteClienteSupabase(cliente.id)
      }

      setClientes((prev) => prev.filter((c) => c.id !== cliente.id))
      if (apiMode && profile?.userId) {
        if (currentPage === 1) void loadClientes(1, searchTerm, statusFilter, profile.userId)
        else setCurrentPage(1)
      }

      if (!apiMode) {
        const contratosFiltrados = loadFlowContratos().filter((contrato) => contrato.clienteId !== String(cliente.id))
        saveFlowContratos(contratosFiltrados)
      }

      if (editingClient?.id === cliente.id) {
        setFormData(clienteInicial)
        setEditingClient(null)
        setActiveTab("consultar")
      }
    } catch (error) {
      console.error("Falha ao excluir cliente", error)
      alert(error instanceof Error ? error.message : "Falha ao excluir cliente. Tente novamente.")
    }
  }

  const handleCancel = () => {
    setFormData(clienteInicial)
    setEditingClient(null)
    setActiveTab("consultar")
  }

  const verificarDuplicatas = async () => {
    if (!apiMode) return
    setIsLoadingDuplicatas(true)
    setDuplicatasVerificadas(false)
    try {
      const result = await listClientesSupabase({ pageSize: 9999, columns: CLIENTE_COLUMNS_DUPLICATAS })
      const todos = result.data as Cliente[]

      const grupos: GrupoDuplicata[] = []

      // Agrupa por nome normalizado
      const porNome = new Map<string, Cliente[]>()
      todos.forEach((c) => {
        const nome = c.nome.trim().toLowerCase().replace(/\s+/g, " ")
        if (!nome) return
        const lista = porNome.get(nome) || []
        lista.push(c)
        porNome.set(nome, lista)
      })

      // Dentro de cada grupo de mesmo nome, verifica se algum par compartilha
      // telefone, CPF, CNPJ ou e-mail — critério: nome + pelo menos 1 campo igual
      porNome.forEach((lista, chave) => {
        if (lista.length < 2) return

        const normaliza = (v?: string) => (v || "").trim().replace(/\D/g, "")
        const normalizaEmail = (v?: string) => (v || "").trim().toLowerCase()

        // Marca quais clientes têm match com pelo menos outro do grupo
        const temMatch = lista.map((c, i) =>
          lista.some((outro, j) => {
            if (i === j) return false
            const tel1 = normaliza(c.telefone); const tel2 = normaliza(outro.telefone)
            const cpf1 = normaliza((c as any).cpf); const cpf2 = normaliza((outro as any).cpf)
            const cnpj1 = normaliza((c as any).cnpj); const cnpj2 = normaliza((outro as any).cnpj)
            const email1 = normalizaEmail(c.email); const email2 = normalizaEmail(outro.email)
            return (tel1.length >= 8 && tel1 === tel2) ||
                   (cpf1.length >= 11 && cpf1 === cpf2) ||
                   (cnpj1.length >= 14 && cnpj1 === cnpj2) ||
                   (email1.length > 3 && email1 === email2)
          })
        )

        const duplicados = lista.filter((_, i) => temMatch[i])
        if (duplicados.length >= 2) {
          grupos.push({ chave, tipo: "nome", clientes: duplicados })
        }
      })

      setDuplicatasGrupos(grupos)
    } catch (error) {
      console.error("Falha ao buscar duplicatas", error)
    } finally {
      setIsLoadingDuplicatas(false)
      setDuplicatasVerificadas(true)
    }
  }

  const handleExcluirDuplicata = async (cliente: Cliente, grupoIndex: number) => {
    const confirmed = window.confirm(
      `Excluir "${cliente.nome}" (ID: ${cliente.id})?\n\nEsta ação é segura — o registro vai para a lixeira e pode ser recuperado via banco de dados se necessário.`
    )
    if (!confirmed) return

    setIsDeletingDuplicata(cliente.id)
    try {
      await deleteClienteSupabase(cliente.id)
      // Remove o cliente do grupo na UI
      setDuplicatasGrupos((prev) => {
        const novo = [...prev]
        novo[grupoIndex] = {
          ...novo[grupoIndex],
          clientes: novo[grupoIndex].clientes.filter((c) => c.id !== cliente.id),
        }
        // Remove o grupo se sobrou só 1 cliente (não é mais duplicata)
        return novo.filter((g) => g.clientes.length > 1)
      })
      // Também remove da lista principal
      setClientes((prev) => prev.filter((c) => c.id !== cliente.id))
    } catch (error) {
      console.error("Falha ao excluir duplicata", error)
      alert(error instanceof Error ? error.message : "Falha ao excluir cliente. Tente novamente.")
    } finally {
      setIsDeletingDuplicata(null)
    }
  }


  const baixarArquivoCliente = async (arquivo: ClienteArquivo) => {
    if (arquivo?.storageBucket && arquivo?.storagePath) {
      try {
        const supabase = getSupabaseBrowserClient()
        const { data, error } = await supabase.storage.from(arquivo.storageBucket).createSignedUrl(arquivo.storagePath, 60)
        if (error) throw error
        window.open(data.signedUrl, "_blank", "noopener,noreferrer")
        return
      } catch (error) {
        console.error("Falha ao abrir arquivo do cliente no storage", error)
      }
    }

    if (!arquivo?.conteudoBase64 || !arquivo?.mimeType) return
    const href = `data:${arquivo.mimeType};base64,${arquivo.conteudoBase64}`
    const link = document.createElement("a")
    link.href = href
    link.download = arquivo.nome || "arquivo"
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  const calcularSituacaoContrato = (dataFimContrato: string, fallback: SituacaoContrato = ""): SituacaoContrato => {
    if (!dataFimContrato) return fallback

    const hoje = new Date()
    hoje.setHours(0, 0, 0, 0)

    const fim = new Date(`${dataFimContrato}T00:00:00`)
    if (Number.isNaN(fim.getTime())) return fallback

    const msPorDia = 1000 * 60 * 60 * 24
    const diffDays = Math.floor((fim.getTime() - hoje.getTime()) / msPorDia)

    if (diffDays < 0) return "Vencido"
    if (diffDays <= 30) return "A vencer"
    return "Em dia"
  }

  const formatarDataContrato = (value?: string) => {
    if (!value) return "-"
    const [y, m, d] = value.split("-")
    if (!y || !m || !d) return value
    return `${d}/${m}/${y}`
  }

  const getSituacaoCliente = (cliente: Cliente): SituacaoContrato => {
    if (!cliente.possuiContrato) return ""
    return calcularSituacaoContrato(cliente.dataFimContrato, cliente.situacaoContrato)
  }

  const contratosPorCliente = useMemo(() => {
    const source = apiMode
      ? contratosSupabase.map((contrato) => ({
          id: contrato.id,
          clienteId: contrato.clienteId,
          numero: contrato.numero,
          descricao: contrato.descricao,
          status: contrato.status,
          dataInicio: contrato.dataInicio,
          dataTermino: contrato.dataTermino,
        }))
      : loadFlowContratos()

    const map = new Map<string, typeof source[number]>()
    source.forEach((contrato) => {
      if (!contrato?.clienteId) return
      const current = map.get(String(contrato.clienteId))
      if (!current) {
        map.set(String(contrato.clienteId), contrato)
        return
      }

      const currentDate = current.dataTermino || current.dataInicio || ""
      const nextDate = contrato.dataTermino || contrato.dataInicio || ""
      if (nextDate > currentDate) {
        map.set(String(contrato.clienteId), contrato)
      }
    })
    return map
  }, [apiMode, contratosSupabase])

  const getContratoResumoCliente = (cliente: Cliente) => {
    const contrato = contratosPorCliente.get(String(cliente.id))
    if (contrato) {
      const situacao = calcularSituacaoContrato(contrato.dataTermino || "", cliente.situacaoContrato)
      return {
        possuiContrato: true,
        numero: contrato.numero || "",
        situacao,
      }
    }

    return {
      possuiContrato: Boolean(cliente.possuiContrato),
      numero: "",
      situacao: getSituacaoCliente(cliente),
    }
  }

  const getContratoArquivoCliente = (cliente: Cliente) => {
    const arquivos = Array.isArray(cliente.arquivos) ? cliente.arquivos : []
    const contratoAtual = contratosPorCliente.get(String(cliente.id))
    const porContratoAtual = contratoAtual
      ? arquivos.filter((arquivo) => arquivo.contratoId && String(arquivo.contratoId) === String(contratoAtual.id))
      : []

    const candidatos = (porContratoAtual.length > 0 ? porContratoAtual : arquivos).filter((arquivo) =>
      String(arquivo.origem || "").includes("contrato"),
    )

    return candidatos.sort((a, b) => String(b.criadoEm || "").localeCompare(String(a.criadoEm || "")))[0] || null
  }

  const contratosPorId = new Map(loadFlowContratos().map((contrato) => [String(contrato.id), contrato]))

  const csvEscape = (value: unknown) => {
    const text = value == null ? "" : String(value)
    const escaped = text.replace(/"/g, '""')
    return '"' + escaped + '"'
  }

  const exportarClientesCsv = async () => {
    if (filteredClientes.length === 0) {
      alert("Não há clientes para exportar com os filtros atuais.")
      return
    }

    setIsExportingCsv(true)
    try {
      const sourceClientes = apiMode
        ? await listClientesCompletosSupabase(filteredClientes.map((cliente) => String(cliente.id))) as Cliente[]
        : filteredClientes

    const header = [
      "id",
      "tipoCliente",
      "nome",
      "nomeFantasia",
      "telefone",
      "email",
      "status",
      "cpf",
      "cnpj",
      "inscricaoEstadual",
      "inscricaoMunicipal",
      "canalPreferencial",
      "horariosContato",
      "notifAgendamentos",
      "notifLembretes",
      "notifCertificados",
      "notifCobrancas",
      "horariosAtendimento",
      "autorizacaoPrevia",
      "epiEspecifico",
      "possuiPets",
      "observacoesOperacionais",
      "possuiContrato",
      "tipoContrato",
      "dataInicioContrato",
      "dataFimContrato",
      "situacaoContrato",
      "situacaoContratoCalculada",
      "observacoesInternas",
      "locaisJson",
      "contatosJson",
      "arquivosJson",
      "qtdLocais",
      "qtdContatos",
      "qtdArquivos",
    ]

    const rows = sourceClientes.map((cliente) => {
      const situacaoCalculada = getSituacaoCliente(cliente)
      const values = [
        cliente.id,
        cliente.tipoCliente,
        cliente.nome,
        cliente.nomeFantasia,
        cliente.telefone,
        cliente.email,
        cliente.status,
        cliente.cpf,
        cliente.cnpj,
        cliente.inscricaoEstadual,
        cliente.inscricaoMunicipal,
        cliente.canalPreferencial,
        cliente.horariosContato,
        cliente.notifAgendamentos,
        cliente.notifLembretes,
        cliente.notifCertificados,
        cliente.notifCobrancas,
        cliente.horariosAtendimento,
        cliente.autorizacaoPrevia,
        cliente.epiEspecifico,
        cliente.possuiPets,
        cliente.observacoesOperacionais,
        cliente.possuiContrato,
        cliente.tipoContrato,
        cliente.dataInicioContrato,
        cliente.dataFimContrato,
        cliente.situacaoContrato,
        situacaoCalculada,
        cliente.observacoesInternas,
        JSON.stringify(Array.isArray(cliente.locais) ? cliente.locais : []),
        JSON.stringify(Array.isArray(cliente.contatos) ? cliente.contatos : []),
        JSON.stringify(Array.isArray(cliente.arquivos) ? cliente.arquivos : []),
        Array.isArray(cliente.locais) ? cliente.locais.length : 0,
        Array.isArray(cliente.contatos) ? cliente.contatos.length : 0,
        Array.isArray(cliente.arquivos) ? cliente.arquivos.length : 0,
      ]
      return values.map((v) => csvEscape(v)).join(';')
    })

    const csv = [header.map((h) => csvEscape(h)).join(';'), ...rows].join('\n')
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    const date = new Date().toISOString().slice(0, 10)
    link.href = url
    link.download = "clientes_filtrados_" + date + ".csv"
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    } catch (error) {
      console.error("Falha ao exportar clientes", error)
      alert("Não foi possível exportar os clientes. Tente novamente.")
    } finally {
      setIsExportingCsv(false)
    }
  }

  const filteredClientes = useMemo(() => clientes.filter((cliente) => {
    // A busca no modo API já foi aplicada no servidor. No modo local, replica a
    // mesma semântica e considera também o número do contrato.
    if (!apiMode && searchTerm.trim()) {
      const contratoResumo = getContratoResumoCliente(cliente)
      const term = searchTerm.trim().toLowerCase()
      const matchesContrato = contratoResumo.numero?.toLowerCase().includes(term)
      if (!matchesContrato && !clienteMatchesSearch(cliente, searchTerm)) return false
    }

    if (contractFilter === "todos") return true
    const contratoResumo = getContratoResumoCliente(cliente)
    const situacaoCliente = contratoResumo.situacao
    switch (contractFilter) {
      case "com_contrato": return contratoResumo.possuiContrato
      case "sem_contrato": return !contratoResumo.possuiContrato
      case "em_dia": return contratoResumo.possuiContrato && situacaoCliente === "Em dia"
      case "a_vencer": return contratoResumo.possuiContrato && situacaoCliente === "A vencer"
      case "vencido": return contratoResumo.possuiContrato && situacaoCliente === "Vencido"
      default: return true
    }
  }), [clientes, searchTerm, contractFilter, apiMode])

  const buscaEmAndamento = apiMode && (
    isLoadingPage || searchTerm.trim() !== appliedSearchTerm
  )
  const activeSearchTerm = apiMode ? appliedSearchTerm : searchTerm.trim()
  const resultCount = apiMode && contractFilter === "todos" ? totalCount : filteredClientes.length

  return (
    <div className="min-h-screen bg-muted/30">
      <ErpHeader />
      <main className="container mx-auto px-4 py-8">
        {/* Breadcrumbs */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
          <Home className="h-4 w-4" />
          <span>Dashboard</span>
          <ChevronRight className="h-4 w-4" />
          <span>Clientes</span>
          {activeTab === "cadastrar" && (
            <>
              <ChevronRight className="h-4 w-4" />
              <span className="text-foreground">{editingClient ? "Editar Cliente" : "Novo Cliente"}</span>
            </>
          )}
        </div>

        {/* Page Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground mb-2">
            {activeTab === "cadastrar" 
              ? (editingClient ? "Editar Cliente" : "Cadastro de Cliente")
              : "Clientes"
            }
          </h1>
          <p className="text-muted-foreground">
            {activeTab === "cadastrar" 
              ? "Registro de novos clientes no sistema"
              : "Gerencie os clientes da HIGIENE DISQUE"
            }
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          <Button
            variant={activeTab === "consultar" ? "default" : "outline"}
            onClick={() => {
              setActiveTab("consultar")
              setEditingClient(null)
              setFormData(clienteInicial)
            }}
            className="gap-2"
          >
            <Users className="h-4 w-4" />
            Consultar Clientes
          </Button>
          <Button
            variant={activeTab === "cadastrar" ? "default" : "outline"}
            onClick={() => setActiveTab("cadastrar")}
            className="gap-2"
          >
            <UserPlus className="h-4 w-4" />
            Cadastrar Cliente
          </Button>
          <Button
            variant="outline"
            onClick={() => router.push("/dashboard/clientes/contratos")}
            className="gap-2"
          >
            <FileText className="h-4 w-4" />
            Cadastrar Contrato
          </Button>
          <Button
            variant={activeTab === "duplicatas" ? "default" : "outline"}
            onClick={() => {
              setActiveTab("duplicatas")
              setEditingClient(null)
              setFormData(clienteInicial)
            }}
            className="gap-2"
          >
            <Trash2 className="h-4 w-4" />
            Gerenciar Duplicatas
          </Button>
        </div>

        {/* Consultar */}
        {activeTab === "consultar" ? (
          <Card>
            <CardHeader>
              <CardTitle>Clientes Cadastrados</CardTitle>
              <CardDescription>Busque e gerencie seus clientes</CardDescription>
            </CardHeader>
            <CardContent>
              {loadError ? (
                <Alert variant="destructive" className="mb-4">
                  <AlertDescription>{loadError}</AlertDescription>
                </Alert>
              ) : null}

              <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(320px,1fr)_190px_170px]">
                <div className="relative md:col-span-2 xl:col-span-1">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    aria-label="Pesquisar clientes"
                    placeholder="Nome, telefone, CPF/CNPJ, e-mail, endereço ou contrato"
                    value={searchTerm}
                    onChange={(e) => { setCurrentPage(1); setSearchTerm(e.target.value) }}
                    className="px-10"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      aria-label="Limpar busca"
                      title="Limpar busca"
                      onClick={() => { setCurrentPage(1); setSearchTerm("") }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <Select value={contractFilter} onValueChange={(v) => setContractFilter(v as FiltroContrato)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Filtrar por contrato" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Contrato: Todos</SelectItem>
                    <SelectItem value="com_contrato">Com contrato</SelectItem>
                    <SelectItem value="sem_contrato">Sem contrato</SelectItem>
                    <SelectItem value="em_dia">Em dia</SelectItem>
                    <SelectItem value="a_vencer">A vencer</SelectItem>
                    <SelectItem value="vencido">Vencido</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={(v) => { setCurrentPage(1); setStatusFilter(v as StatusCliente | "todos") }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Filtrar por status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Status: Todos</SelectItem>
                    <SelectItem value="Ativo">Ativo</SelectItem>
                    <SelectItem value="Inativo">Inativo</SelectItem>
                    <SelectItem value="Suspenso">Suspenso</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
                <div className="text-sm text-muted-foreground" aria-live="polite">
                  {buscaEmAndamento
                    ? "Buscando clientes..."
                    : apiMode && !countKnown && !activeSearchTerm
                      ? countUnavailable ? "Clientes carregados · total indisponível" : `Clientes carregados · contando total...${isRefreshingFirstPage ? " · atualizando lista" : ""}`
                    : activeSearchTerm
                      ? `${resultCount} cliente${resultCount === 1 ? "" : "s"} encontrado${resultCount === 1 ? "" : "s"} para “${activeSearchTerm}”`
                      : `${resultCount} cliente${resultCount === 1 ? "" : "s"} cadastrado${resultCount === 1 ? "" : "s"}${isRefreshingFirstPage ? " · atualizando lista" : ""}`}
                </div>
                <Button type="button" variant="outline" className="gap-2" onClick={() => void exportarClientesCsv()} disabled={buscaEmAndamento || isExportingCsv}>
                  <Download className="h-4 w-4" />
                  Exportar CSV
                </Button>
              </div>

              {apiMode && totalCount > PAGE_SIZE && (
                <div className="flex items-center justify-between mb-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1 || buscaEmAndamento}
                  >
                    ← Anterior
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Página {currentPage} de {Math.ceil(totalCount / PAGE_SIZE)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(Math.ceil(totalCount / PAGE_SIZE), p + 1))}
                    disabled={currentPage >= Math.ceil(totalCount / PAGE_SIZE) || buscaEmAndamento}
                  >
                    Próxima →
                  </Button>
                </div>
              )}

              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Nome / Razão Social</TableHead>
                      <TableHead>Telefone</TableHead>
                      <TableHead>E-mail</TableHead>
                      <TableHead>CPF/CNPJ</TableHead>
                      <TableHead>Contrato</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {buscaEmAndamento ? (
                      <TableRow>
                        <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                          Buscando clientes...
                        </TableCell>
                      </TableRow>
                    ) : filteredClientes.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                          Nenhum cliente encontrado
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredClientes.map((cliente) => (
                        <TableRow key={cliente.id}>
                          {(() => {
                            const contratoResumo = getContratoResumoCliente(cliente)
                            const contratoArquivo = getContratoArquivoCliente(cliente)
                            const contratoAtual = contratosPorCliente.get(String(cliente.id))
                            return (
                              <>
                          <TableCell>
                            <Badge variant="outline">
                              {cliente.tipoCliente === "pf" ? "PF" : "PJ"}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-medium">{cliente.nome}</TableCell>
                          <TableCell>{cliente.telefone}</TableCell>
                          <TableCell>{cliente.email}</TableCell>
                          <TableCell>{cliente.tipoCliente === "pf" ? cliente.cpf : cliente.cnpj}</TableCell>
                          <TableCell>
                            {contratoResumo.possuiContrato ? (
                              <div className="flex flex-col gap-1">
                                {contratoResumo.numero ? <span className="text-xs text-muted-foreground">{contratoResumo.numero}</span> : null}
                                <Badge variant={contratoResumo.situacao === "Em dia" ? "default" : contratoResumo.situacao === "A vencer" ? "secondary" : "destructive"}>
                                  {contratoResumo.situacao || "Com contrato"}
                                </Badge>
                              </div>
                            ) : (
                              <span className="text-muted-foreground text-sm">Sem contrato</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={cliente.status === "Ativo" ? "default" : cliente.status === "Suspenso" ? "secondary" : "outline"}>
                              {cliente.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {contratoArquivo ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => void baixarArquivoCliente(contratoArquivo)}
                                  title="Ver contrato"
                                >
                                  <Eye className="h-4 w-4 text-primary" />
                                </Button>
                              ) : null}
                              {can("contratos.edit")
                                && can("clientes.edit")
                                && can("contratos.generate")
                                && apiMode
                                && contratoAtual ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => router.push(
                                    `/dashboard/clientes/contratos?clienteId=${encodeURIComponent(String(cliente.id))}&contratoId=${encodeURIComponent(String(contratoAtual.id))}`,
                                  )}
                                  title="Editar contrato"
                                >
                                  <FileText className="h-4 w-4 text-primary" />
                                </Button>
                              ) : null}
                              <Button variant="ghost" size="sm" onClick={() => handleEdit(cliente)} title="Editar cliente">
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => handleDelete(cliente)} title="Excluir cliente">
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          </TableCell>
                              </>
                            )
                          })()}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        ) : activeTab === "duplicatas" ? (
          /* Duplicatas */
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-destructive" />
                Gerenciar Clientes Duplicados
              </CardTitle>
              <CardDescription>
                Detecta clientes com o mesmo CPF, CNPJ ou nome idêntico. O cliente excluído vai para a lixeira (soft delete) e pode ser recuperado via banco de dados se necessário.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!apiMode ? (
                <Alert variant="destructive">
                  <AlertDescription>Disponível apenas no modo API (Supabase).</AlertDescription>
                </Alert>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <Button onClick={() => void verificarDuplicatas()} disabled={isLoadingDuplicatas} className="gap-2">
                      <Search className="h-4 w-4" />
                      {isLoadingDuplicatas ? "Verificando..." : "Verificar Duplicatas"}
                    </Button>
                    {duplicatasVerificadas && (
                      <p className="text-sm text-muted-foreground">
                        {duplicatasGrupos.length === 0
                          ? "Nenhuma duplicata encontrada."
                          : `${duplicatasGrupos.length} grupo(s) com duplicatas encontrado(s).`}
                      </p>
                    )}
                  </div>

                  {duplicatasGrupos.length > 0 && (
                    <div className="space-y-6">
                      {duplicatasGrupos.map((grupo, grupoIndex) => (
                        <div key={`${grupo.tipo}-${grupo.chave}`} className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 space-y-3">
                          <div className="flex items-center gap-2">
                            <Badge variant="destructive" className="text-xs">DUPLICATA</Badge>
                            <span className="text-sm font-medium text-muted-foreground">
                              Nome: &quot;{grupo.chave}&quot;
                            </span>
                            <span className="text-xs text-muted-foreground">— {grupo.clientes.length} registros</span>
                          </div>
                          <div className="rounded-md border overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>ID</TableHead>
                                  <TableHead>Nome</TableHead>
                                  <TableHead>Telefone</TableHead>
                                  <TableHead>E-mail</TableHead>
                                  <TableHead>CPF/CNPJ</TableHead>
                                  <TableHead>Status</TableHead>
                                  <TableHead className="text-right">Ação</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {grupo.clientes.map((cliente) => (
                                  <TableRow key={cliente.id}>
                                    <TableCell className="text-xs text-muted-foreground font-mono">{cliente.id}</TableCell>
                                    <TableCell className="font-medium">{cliente.nome}</TableCell>
                                    <TableCell>{cliente.telefone || "-"}</TableCell>
                                    <TableCell>{cliente.email || "-"}</TableCell>
                                    <TableCell className="font-mono text-xs">
                                      {cliente.tipoCliente === "pj" ? (cliente as any).cnpj || "-" : (cliente as any).cpf || "-"}
                                    </TableCell>
                                    <TableCell>
                                      <Badge variant={cliente.status === "Ativo" ? "default" : "secondary"}>
                                        {cliente.status}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <Button
                                        variant="destructive"
                                        size="sm"
                                        disabled={isDeletingDuplicata === cliente.id}
                                        onClick={() => void handleExcluirDuplicata(cliente, grupoIndex)}
                                      >
                                        {isDeletingDuplicata === cliente.id ? "Excluindo..." : "Excluir"}
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Revise os registros acima e exclua o(s) que forem duplicata. O excluído vai para a lixeira (pode ser recuperado pelo banco se necessário).
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          /* Cadastrar */
          <div className="space-y-6 pb-32">
            {/* BLOCO 1 - Tipo de Cliente */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  Tipo de Cliente
                </CardTitle>
              </CardHeader>
              <CardContent>
                <RadioGroup 
                  value={formData.tipoCliente} 
                  onValueChange={(v) => handleInputChange("tipoCliente", v as TipoCliente)}
                  className="flex gap-6"
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="pf" id="pf" />
                    <Label htmlFor="pf" className="cursor-pointer">Pessoa Física</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="pj" id="pj" />
                    <Label htmlFor="pj" className="cursor-pointer">Pessoa Jurídica</Label>
                  </div>
                </RadioGroup>
              </CardContent>
            </Card>

            {/* BLOCO 2 - Identificação */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  Identificação do Cliente
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="nome">{formData.tipoCliente === "pf" ? "Nome Completo" : "Razão Social"} *</Label>
                    <Input
                      id="nome"
                      required
                      value={formData.nome}
                      onChange={(e) => handleInputChange("nome", e.target.value)}
                      placeholder={formData.tipoCliente === "pf" ? "Nome completo" : "Razão social da empresa"}
                    />
                  </div>

                  {formData.tipoCliente === "pj" && (
                    <div className="space-y-2">
                      <Label htmlFor="nomeFantasia">Nome Fantasia</Label>
                      <Input
                        id="nomeFantasia"
                        value={formData.nomeFantasia}
                        onChange={(e) => handleInputChange("nomeFantasia", e.target.value)}
                        placeholder="Nome fantasia"
                      />
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="telefone">Telefone Principal *</Label>
                    <Input
                      id="telefone"
                      required
                      value={formData.telefone}
                      onChange={(e) => handleInputChange("telefone", e.target.value)}
                      placeholder="(11) 98765-4321"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">E-mail Principal *</Label>
                    <Input
                      id="email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => handleInputChange("email", e.target.value)}
                      placeholder="email@exemplo.com"
                    />
                  </div>

                  {formData.tipoCliente === "pf" ? (
                    <div className="space-y-2">
                      <Label htmlFor="cpf">CPF</Label>
                      <Input
                        id="cpf"
                        value={formData.cpf}
                        onChange={(e) => handleInputChange("cpf", e.target.value)}
                        placeholder="000.000.000-00"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="cnpj">CNPJ *</Label>
                        <Input
                          id="cnpj"
                          required
                          value={formData.cnpj}
                          onChange={(e) => handleInputChange("cnpj", e.target.value)}
                          placeholder="00.000.000/0001-00"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="ie">Inscrição Estadual</Label>
                        <Input
                          id="ie"
                          value={formData.inscricaoEstadual}
                          onChange={(e) => handleInputChange("inscricaoEstadual", e.target.value)}
                          placeholder="Inscrição estadual"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="im">Inscrição Municipal</Label>
                        <Input
                          id="im"
                          value={formData.inscricaoMunicipal}
                          onChange={(e) => handleInputChange("inscricaoMunicipal", e.target.value)}
                          placeholder="Inscrição municipal"
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="status">Status do Cliente *</Label>
                    <Select
                      value={formData.status}
                      onValueChange={(v) => handleInputChange("status", v as StatusCliente)}
                    >
                      <SelectTrigger id="status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Ativo">Ativo</SelectItem>
                        <SelectItem value="Inativo">Inativo</SelectItem>
                        <SelectItem value="Suspenso">Suspenso</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* BLOCO 3 - Locais de Atendimento */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-primary" />
                  Local(is) de Atendimento
                </CardTitle>
                <CardDescription>Cadastre os locais onde os serviços serão realizados</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {formData.locais.map((local, index) => (
                  <div key={local.id} className="p-4 border rounded-lg bg-muted/30 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm text-muted-foreground">Local {index + 1}</span>
                      <Button variant="ghost" size="sm" onClick={() => removeLocal(local.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="space-y-2">
                        <Label>Nome do Local</Label>
                        <Input
                          value={local.nome}
                          onChange={(e) => updateLocal(local.id, "nome", e.target.value)}
                          placeholder="Ex: Matriz, Bloco A"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>CEP</Label>
                        <Input
                          value={local.cep}
                          onChange={(e) => updateLocal(local.id, "cep", e.target.value)}
                          placeholder="00000-000"
                        />
                      </div>
                      <div className="space-y-2 lg:col-span-2">
                        <Label>Endereço</Label>
                        <Input
                          value={local.endereco}
                          onChange={(e) => updateLocal(local.id, "endereco", e.target.value)}
                          placeholder="Rua, Avenida..."
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Número</Label>
                        <Input
                          value={local.numero}
                          onChange={(e) => updateLocal(local.id, "numero", e.target.value)}
                          placeholder="Nº"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Complemento</Label>
                        <Input
                          value={local.complemento}
                          onChange={(e) => updateLocal(local.id, "complemento", e.target.value)}
                          placeholder="Apto, Sala..."
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Bairro</Label>
                        <Input
                          value={local.bairro}
                          onChange={(e) => updateLocal(local.id, "bairro", e.target.value)}
                          placeholder="Bairro"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Cidade</Label>
                        <Input
                          value={local.cidade}
                          onChange={(e) => updateLocal(local.id, "cidade", e.target.value)}
                          placeholder="Cidade"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Estado</Label>
                        <Select
                          value={local.estado}
                          onValueChange={(v) => updateLocal(local.id, "estado", v)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="UF" />
                          </SelectTrigger>
                          <SelectContent>
                            {["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"].map(uf => (
                              <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Tipo de Ambiente</Label>
                        <Select
                          value={local.tipoAmbiente}
                          onValueChange={(v) => updateLocal(local.id, "tipoAmbiente", v)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            {TIPOS_AMBIENTE_CLIENTE.map((tipo) => (
                              <SelectItem key={tipo} value={tipo}>{tipo}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2 lg:col-span-2">
                        <Label>Tipo de Atividade na O.S.</Label>
                        <Input
                          value={local.tipoAtividade || ""}
                          onChange={(e) => updateLocal(local.id, "tipoAtividade", e.target.value)}
                          placeholder="Ex: Empresa, Condomínio, Restaurante"
                          list={`tipos-atividade-local-${local.id}`}
                        />
                        <datalist id={`tipos-atividade-local-${local.id}`}>
                          {TIPOS_AMBIENTE_CLIENTE.map((tipo) => <option key={tipo} value={tipo} />)}
                        </datalist>
                      </div>
                    </div>
                  </div>
                ))}
                <Button variant="outline" onClick={addLocal} className="gap-2 bg-transparent">
                  <Plus className="h-4 w-4" />
                  Adicionar novo local
                </Button>
              </CardContent>
            </Card>

            {/* BLOCO 4 - Contatos */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Phone className="h-5 w-5 text-primary" />
                  Contatos do Cliente
                </CardTitle>
                <CardDescription>Cadastre os contatos adicionais do cliente</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {formData.contatos.map((contato, index) => (
                  <div key={contato.id} className="p-4 border rounded-lg bg-muted/30 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm text-muted-foreground">Contato {index + 1}</span>
                      <Button variant="ghost" size="sm" onClick={() => removeContato(contato.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                      <div className="space-y-2">
                        <Label>Nome</Label>
                        <Input
                          value={contato.nome}
                          onChange={(e) => updateContato(contato.id, "nome", e.target.value)}
                          placeholder="Nome do contato"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Cargo/Função</Label>
                        <Select
                          value={contato.cargo}
                          onValueChange={(v) => updateContato(contato.id, "cargo", v)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Síndico">Síndico</SelectItem>
                            <SelectItem value="Zelador">Zelador</SelectItem>
                            <SelectItem value="Financeiro">Financeiro</SelectItem>
                            <SelectItem value="Compras">Compras</SelectItem>
                            <SelectItem value="Responsável Técnico">Responsável Técnico</SelectItem>
                            <SelectItem value="Outro">Outro</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Telefone</Label>
                        <Input
                          value={contato.telefone}
                          onChange={(e) => updateContato(contato.id, "telefone", e.target.value)}
                          placeholder="(11) 99999-9999"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>E-mail</Label>
                        <Input
                          value={contato.email}
                          onChange={(e) => updateContato(contato.id, "email", e.target.value)}
                          placeholder="email@exemplo.com"
                        />
                      </div>
                      <div className="flex items-end pb-2">
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id={`principal-${contato.id}`}
                            checked={contato.principal}
                            onCheckedChange={(v) => updateContato(contato.id, "principal", v as boolean)}
                          />
                          <Label htmlFor={`principal-${contato.id}`} className="cursor-pointer text-sm">
                            Contato principal
                          </Label>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <Button variant="outline" onClick={addContato} className="gap-2 bg-transparent">
                  <Plus className="h-4 w-4" />
                  Adicionar contato
                </Button>
              </CardContent>
            </Card>

            {/* BLOCO 5 - Preferências de Comunicação */}
            <Card>
              <CardHeader>
                <CardTitle>Preferências de Comunicação</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label>Canal Preferencial</Label>
                    <RadioGroup 
                      value={formData.canalPreferencial} 
                      onValueChange={(v) => handleInputChange("canalPreferencial", v)}
                      className="flex gap-4"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="whatsapp" id="whatsapp" />
                        <Label htmlFor="whatsapp" className="cursor-pointer">WhatsApp</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="email" id="email-pref" />
                        <Label htmlFor="email-pref" className="cursor-pointer">E-mail</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="telefone" id="telefone-pref" />
                        <Label htmlFor="telefone-pref" className="cursor-pointer">Telefone</Label>
                      </div>
                    </RadioGroup>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="horariosContato">Horários permitidos para contato</Label>
                    <Input
                      id="horariosContato"
                      value={formData.horariosContato}
                      onChange={(e) => handleInputChange("horariosContato", e.target.value)}
                      placeholder="Ex: 08:00 às 18:00, dias úteis"
                    />
                  </div>
                </div>
                <div className="space-y-3">
                  <Label>Receber notificações automáticas</Label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="notifAgendamentos"
                        checked={formData.notifAgendamentos}
                        onCheckedChange={(v) => handleInputChange("notifAgendamentos", v as boolean)}
                      />
                      <Label htmlFor="notifAgendamentos" className="cursor-pointer">Agendamentos</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="notifLembretes"
                        checked={formData.notifLembretes}
                        onCheckedChange={(v) => handleInputChange("notifLembretes", v as boolean)}
                      />
                      <Label htmlFor="notifLembretes" className="cursor-pointer">Lembretes</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="notifCertificados"
                        checked={formData.notifCertificados}
                        onCheckedChange={(v) => handleInputChange("notifCertificados", v as boolean)}
                      />
                      <Label htmlFor="notifCertificados" className="cursor-pointer">Certificados</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="notifCobrancas"
                        checked={formData.notifCobrancas}
                        onCheckedChange={(v) => handleInputChange("notifCobrancas", v as boolean)}
                      />
                      <Label htmlFor="notifCobrancas" className="cursor-pointer">Cobranças</Label>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* BLOCO 6 - Regras Operacionais */}
            <Card>
              <CardHeader>
                <CardTitle>Regras Operacionais do Cliente</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="horariosAtendimento">Horários permitidos para atendimento</Label>
                    <Input
                      id="horariosAtendimento"
                      value={formData.horariosAtendimento}
                      onChange={(e) => handleInputChange("horariosAtendimento", e.target.value)}
                      placeholder="Ex: Segunda a Sexta, 08:00 às 17:00"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="flex items-center justify-between p-4 border rounded-lg">
                    <Label htmlFor="autorizacaoPrevia" className="cursor-pointer">Necessita autorização prévia?</Label>
                    <Switch
                      id="autorizacaoPrevia"
                      checked={formData.autorizacaoPrevia}
                      onCheckedChange={(v) => handleInputChange("autorizacaoPrevia", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-4 border rounded-lg">
                    <Label htmlFor="epiEspecifico" className="cursor-pointer">Exige uso específico de EPI?</Label>
                    <Switch
                      id="epiEspecifico"
                      checked={formData.epiEspecifico}
                      onCheckedChange={(v) => handleInputChange("epiEspecifico", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between p-4 border rounded-lg">
                    <Label htmlFor="possuiPets" className="cursor-pointer">Possui pets no local?</Label>
                    <Switch
                      id="possuiPets"
                      checked={formData.possuiPets}
                      onCheckedChange={(v) => handleInputChange("possuiPets", v)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="observacoesOperacionais">Observações operacionais</Label>
                  <Textarea
                    id="observacoesOperacionais"
                    value={formData.observacoesOperacionais}
                    onChange={(e) => handleInputChange("observacoesOperacionais", e.target.value)}
                    placeholder="Informações importantes para a equipe de campo..."
                    rows={3}
                  />
                </div>
              </CardContent>
            </Card>
            {/* BLOCO 7 - Observações e Anexos */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5 text-primary" />
                  Observações Internas e Anexos
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="observacoesInternas">Observações internas</Label>
                  <Textarea
                    id="observacoesInternas"
                    value={formData.observacoesInternas}
                    onChange={(e) => handleInputChange("observacoesInternas", e.target.value)}
                    placeholder="Anotações internas sobre o cliente..."
                    rows={4}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Upload de arquivos</Label>
                  <div className="border-2 border-dashed rounded-lg p-8 text-center hover:bg-muted/50 transition-colors cursor-pointer">
                    <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground mb-1">
                      Arraste arquivos aqui ou clique para selecionar
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Contratos, documentos, plantas, fotos (PDF, DOCX, JPG, PNG)
                    </p>                    <Input
                      type="file"
                      multiple
                      className="hidden"
                      accept=".pdf,.docx,.doc,.jpg,.jpeg,.png"
                    />
                  </div>
                </div>

                {Array.isArray(formData.arquivos) && formData.arquivos.length > 0 && (
                  <div className="space-y-2">
                    <Label>Arquivos anexados ao cliente</Label>
                    <div className="space-y-2">
                      {formData.arquivos.map((arquivo) => (                        <div key={arquivo.id} className="flex items-center justify-between border rounded-md p-2 gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium break-all">{arquivo.nome}</p>
                            <p className="text-xs text-muted-foreground">{arquivo.origem || "arquivo"}</p>
                            {(() => {
                              const contrato = arquivo.contratoId ? contratosPorId.get(String(arquivo.contratoId)) : null
                              const inicio = contrato?.dataInicio || formData.dataInicioContrato
                              const termino = contrato?.dataTermino || formData.dataFimContrato
                              const situacao = calcularSituacaoContrato(termino || "", formData.situacaoContrato)
                              const mostrarResumoContrato = (arquivo.origem || "").includes("contrato") || Boolean(arquivo.contratoId)
                              if (!mostrarResumoContrato) return null

                              return (
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                  <span className="text-muted-foreground">Início: {formatarDataContrato(inicio)}</span>
                                  <span className="text-muted-foreground">Término: {formatarDataContrato(termino)}</span>
                                  <Badge variant={situacao === "Em dia" ? "default" : situacao === "A vencer" ? "secondary" : "destructive"} className="h-5">
                                    {situacao || "-"}
                                  </Badge>
                                </div>
                              )
                            })()}
                          </div>
                          <Button type="button" variant="outline" size="sm" onClick={() => baixarArquivoCliente(arquivo)} className="gap-2 shrink-0">
                            <Download className="h-4 w-4" />
                            Baixar
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Diálogo de confirmação de cadastro de cliente */}
            <ConfirmActionDialog
              open={confirmCliente.open}
              title={editingClient ? "Confirmar edição do cliente" : "Confirmar cadastro do cliente"}
              description={editingClient
                ? "Revise os dados abaixo antes de salvar as alterações."
                : "Revise os dados antes de cadastrar. Verifique se o cliente já não existe no sistema."
              }
              details={confirmCliente.details}
              warningMessage={confirmCliente.warningMessage}
              confirmLabel={isSavingCliente ? "Salvando..." : "Confirmar"}
              isLoading={isSavingCliente}
              onConfirm={() => {
                if (confirmCliente.action) {
                  void handleSubmit(confirmCliente.action).then(() => {
                    setConfirmCliente({ open: false, action: null, details: [] })
                  })
                }
              }}
              onCancel={() => setConfirmCliente({ open: false, action: null, details: [] })}
            />

            {/* BLOCO 9 - Ações (Fixo no rodapé) */}
            <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-4 shadow-lg z-50">
              <div className="container mx-auto flex flex-wrap gap-3 justify-end">
                <Button variant="outline" onClick={handleCancel} className="gap-2 bg-transparent">
                  <X className="h-4 w-4" />
                  Cancelar
                </Button>
<Button
    variant="secondary"
    onClick={() => handleOpenConfirmCliente("contrato")}
    className="gap-2"
    disabled={!isFormValid() || isSavingCliente}
  >
    <FileText className="h-4 w-4" />
    Salvar e cadastrar contrato
  </Button>
  <Button
    variant="secondary"
    onClick={() => handleOpenConfirmCliente("servico")}
    className="gap-2"
    disabled={!isFormValid() || isSavingCliente}
  >
    <Plus className="h-4 w-4" />
    Salvar e cadastrar serviço
  </Button>
  <Button
    onClick={() => handleOpenConfirmCliente("salvar")}
    className="gap-2"
    disabled={!isFormValid() || isSavingCliente}
  >
    <Save className="h-4 w-4" />
    Salvar cliente
  </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
























