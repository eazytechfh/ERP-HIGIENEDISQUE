export type ServicosListFilters = {
  search: string
  status: string
  assinatura: string
  inicio: string
  fim: string
  page: number
  pageSize: number
}

// O filtro e a ordenação são aplicados antes da paginação, no servidor.
export function buildServicosListQuery(client: { from: (table: string) => any }, filters: ServicosListFilters) {
  let query = client.from('servicos').select('*', { count: 'exact' }).is('deleted_at', null)
  const term = filters.search.trim().replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  if (term) {
    const pattern = `"%${term}%"`
    query = query.or(['cliente', 'os_number', 'servico', 'tecnico', 'local'].map((field) => `${field}.ilike.${pattern}`).join(','))
  }
  if (filters.status !== 'todos') query = query.eq('status', filters.status === 'concluido' ? 'executado' : filters.status)
  if (filters.assinatura === 'assinadas') query = query.eq('os_assinada', true)
  if (filters.assinatura === 'sem_assinatura') query = query.or('os_assinada.eq.false,os_assinada.is.null')
  if (filters.inicio) query = query.gte('data', filters.inicio)
  if (filters.fim) query = query.lte('data', filters.fim)
  const start = (Math.max(1, filters.page) - 1) * filters.pageSize
  return query.order('data', { ascending: false }).order('id', { ascending: false }).range(start, start + filters.pageSize - 1)
}
