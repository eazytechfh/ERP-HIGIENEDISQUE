export type ServicosListFilters = {
  search: string
  searchField?: 'todos' | 'cliente' | 'os_number' | 'servico' | 'tecnico' | 'local'
  sort?: 'created_desc' | 'updated_desc' | 'created_asc' | 'updated_asc' | 'data_desc' | 'data_asc'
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
    const fields = ['cliente', 'os_number', 'servico', 'tecnico', 'local'] as const
    const searchFields = filters.searchField && filters.searchField !== 'todos' && fields.includes(filters.searchField)
      ? [filters.searchField]
      : fields
    query = query.or(searchFields.map((field) => `${field}.ilike.${pattern}`).join(','))
  }
  if (filters.status !== 'todos') query = query.eq('status', filters.status === 'concluido' ? 'executado' : filters.status)
  if (filters.assinatura === 'assinadas') query = query.eq('os_assinada', true)
  if (filters.assinatura === 'sem_assinatura') query = query.or('os_assinada.eq.false,os_assinada.is.null')
  if (filters.inicio) query = query.gte('data', filters.inicio)
  if (filters.fim) query = query.lte('data', filters.fim)
  const start = (Math.max(1, filters.page) - 1) * filters.pageSize
  const sort = filters.sort ?? 'data_desc'
  const column = sort.startsWith('created_') ? 'created_at' : sort.startsWith('updated_') ? 'updated_at' : 'data'
  const ascending = sort.endsWith('_asc')
  return query.order(column, { ascending }).order('id', { ascending }).range(start, start + filters.pageSize - 1)
}
