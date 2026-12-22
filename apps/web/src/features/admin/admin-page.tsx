import { BarChart3, ChevronRight, Crosshair, Settings, Trophy, Users } from 'lucide-react'
import { Link } from 'react-router'

import { CabecalhoPagina } from '@/components/cabecalho-pagina'

const areas = [
  {
    rota: '/admin/usuarios',
    titulo: 'Usuários',
    descricao: 'Convidar, desativar e reativar (máx. 5).',
    icone: Users,
  },
  {
    rota: '/admin/resultados',
    titulo: 'Resultados',
    descricao: 'Sincronizar e lançar resultado manual.',
    icone: Trophy,
  },
  {
    rota: '/admin/configuracoes',
    titulo: 'Configurações do sistema',
    descricao: 'IR, prazos e preços.',
    icone: Settings,
  },
  {
    rota: '/admin/metricas',
    titulo: 'Métricas',
    descricao: 'Gasto, recuperado e ROI por usuário (só agregados).',
    icone: BarChart3,
  },
  {
    rota: '/admin/aposta-certa',
    titulo: 'Aposta certa, concurso errado',
    descricao: 'Quais apostas de um usuário teriam ganhado em outro concurso.',
    icone: Crosshair,
  },
]

export function AdminPage() {
  return (
    <>
      <CabecalhoPagina
        titulo="Administração"
        descricao="Você vê apenas dados cadastrais e métricas agregadas de outros usuários."
      />
      <ul className="max-w-2xl divide-y overflow-hidden rounded-2xl bg-card shadow-card dark:border">
        {areas.map(({ rota, titulo, descricao, icone: Icone }) => (
          <li key={titulo}>
            <Link
              to={rota}
              className="flex min-h-18 items-center gap-4 px-5 py-3 transition-colors duration-150 hover:bg-accent/50 focus-visible:-outline-offset-2"
            >
              <Icone className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{titulo}</span>
                <span className="block text-sm text-muted-foreground">{descricao}</span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
