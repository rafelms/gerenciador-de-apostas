import {
  CalendarDays,
  FileDown,
  FileUp,
  Home,
  type LucideIcon,
  Microscope,
  PartyPopper,
  PiggyBank,
  Plus,
  Scale,
  Send,
  ShieldCheck,
  Ticket,
  Trophy,
} from 'lucide-react'

import { viradaNoMenu } from '@/features/virada/virada'
import { hojeIso } from '@/lib/formatadores'

export interface ItemNav {
  rota: string
  rotulo: string
  icone: LucideIcon
  /** Só aparece para admin. */
  admin?: boolean
}

// Bottom nav do mobile (seção 12.5): exatamente 5 itens, "Nova" no centro.
export const navPrincipal: ItemNav[] = [
  { rota: '/', rotulo: 'Início', icone: Home },
  { rota: '/apostas', rotulo: 'Apostas', icone: Ticket },
  { rota: '/apostas/nova', rotulo: 'Nova', icone: Plus },
  { rota: '/calendario', rotulo: 'Calendário', icone: CalendarDays },
]

export interface GrupoNav {
  titulo: string
  itens: ItemNav[]
}

// O resto do app, agrupado por finalidade: barra lateral no desktop, menu "Mais" no celular.
// Avisos e Configurações não entram aqui: moram no sino e no menu da conta.
export const navGrupos: GrupoNav[] = [
  {
    titulo: 'Sorteios',
    itens: [
      // Aba temporária do concurso especial; sai do menu uma semana depois do sorteio.
      ...(viradaNoMenu(hojeIso())
        ? [{ rota: '/virada', rotulo: 'Mega da Virada', icone: PartyPopper }]
        : []),
      { rota: '/resultados', rotulo: 'Resultados', icone: Trophy },
    ],
  },
  {
    titulo: 'Ferramentas',
    itens: [
      { rota: '/orcamento', rotulo: 'Orçamento', icone: PiggyBank },
      { rota: '/analisador', rotulo: 'Analisador', icone: Microscope },
      { rota: '/simulador-rateio', rotulo: 'Simular divisão', icone: Scale },
    ],
  },
  {
    titulo: 'Dados',
    itens: [
      { rota: '/importar', rotulo: 'Importar', icone: FileUp },
      { rota: '/exportar', rotulo: 'Exportar', icone: FileDown },
      { rota: '/relatorio', rotulo: 'Relatório', icone: Send },
      { rota: '/admin', rotulo: 'Admin', icone: ShieldCheck, admin: true },
    ],
  },
]

export const gruposVisiveis = (ehAdmin: boolean): GrupoNav[] =>
  navGrupos.map((g) => ({ ...g, itens: g.itens.filter((i) => !i.admin || ehAdmin) }))
