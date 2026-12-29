// Chaves do TanStack Query num lugar só (invalidação previsível após mutações).
export const chaves = {
  modalidades: ['modalidades'] as const,
  ultimoConcurso: (modalidadeId: number) => ['concursos', 'ultimo', modalidadeId] as const,
  concurso: (modalidadeId: number, numero: number) => ['concursos', modalidadeId, numero] as const,
  apostas: ['apostas'] as const,
  listaApostas: (filtros: object) => ['apostas', 'lista', filtros] as const,
  aposta: (id: string) => ['apostas', 'detalhe', id] as const,
  // Sob 'apostas': salvar, excluir ou conferir apostas refaz o dashboard.
  dashboard: (inicio: string | null, fim: string | null, modalidadeId: number | null) =>
    ['apostas', 'dashboard', inicio, fim, modalidadeId] as const,
  // Sob 'apostas': invalidar as apostas também refaz a conferência exibida.
  conferencia: (apostaId: string) => ['apostas', 'conferencia', apostaId] as const,
  calendario: (mes: string) => ['apostas', 'calendario', mes] as const,
  // Sob 'apostas': o gasto do mês muda quando uma aposta é salva ou excluída.
  orcamento: (mes: string) => ['apostas', 'orcamento', mes] as const,
  configPremio: ['configuracoes', 'premio'] as const,
  notificacoes: ['notificacoes'] as const,
  resultados: ['concursos', 'resultados'] as const,
  concursosDoUsuario: ['apostas', 'concursos-do-usuario'] as const,
  // Sob 'apostas': salvar, excluir ou confirmar pagamento refaz o relatório.
  relatorio: (de: string, ate: string) => ['apostas', 'relatorio', de, ate] as const,
  // Aba Mega da Virada. 'painel': o formato mudou, e a cópia antiga pode estar no aparelho.
  viradaApostas: ['apostas', 'virada', 'painel'] as const,
  viradaResultado: ['concursos', 'virada'] as const,
}
