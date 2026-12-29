import { NavLink } from 'react-router'

import { Logo } from '@/components/logo'
import { useAuth } from '@/features/auth/auth-provider'
import { cn } from '@/lib/utils'
import { MenuConta, Sino } from './barra-superior'
import { gruposVisiveis, navPrincipal, type ItemNav } from './navegacao'

function LinkLateral({ item }: { item: ItemNav }) {
  const Icone = item.icone
  return (
    <NavLink
      to={item.rota}
      end={item.rota === '/' || item.rota === '/apostas'}
      className={({ isActive }) =>
        cn(
          'flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-150',
          isActive
            ? 'bg-white/12 text-tinta-foreground [&_svg]:text-menta'
            : 'text-tinta-muted hover:bg-white/8 hover:text-tinta-foreground',
        )
      }
    >
      <Icone className="size-5" aria-hidden="true" />
      {item.rotulo}
    </NavLink>
  )
}

/** Painel lateral escuro e flutuante, visível só no desktop (≥ lg). */
export function BarraLateral() {
  const { ehAdmin } = useAuth()

  return (
    <aside className="fixed inset-y-3 left-3 z-30 hidden w-64 flex-col rounded-2xl bg-tinta text-tinta-foreground shadow-card lg:flex dark:border print:hidden">
      <div className="flex h-18 shrink-0 items-center px-6">
        <Logo className="text-xl" escuro />
      </div>
      <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 pb-3">
        <ul className="grid gap-0.5">
          {navPrincipal.map((item) => (
            <li key={item.rota}>
              <LinkLateral item={item} />
            </li>
          ))}
        </ul>
        {gruposVisiveis(ehAdmin).map((grupo) => (
          <div key={grupo.titulo} className="mt-4">
            <h2 className="mb-1 px-3 font-sans text-xs text-tinta-muted">{grupo.titulo}</h2>
            <ul className="grid gap-0.5">
              {grupo.itens.map((item) => (
                <li key={item.rota}>
                  <LinkLateral item={item} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-1 border-t border-white/10 p-3">
        <MenuConta comNome />
        <Sino className="text-tinta-muted hover:bg-white/8 hover:text-tinta-foreground" />
      </div>
    </aside>
  )
}
