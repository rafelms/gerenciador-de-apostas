import { Bell, LogOut, Settings } from 'lucide-react'
import { Link, useNavigate } from 'react-router'

import { Logo } from '@/components/logo'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/auth-provider'
import { useNotificacoes } from '@/features/notificacoes/use-notificacoes'

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/)
  return (
    (partes[0]?.[0] ?? '') + (partes.length > 1 ? (partes.at(-1)?.[0] ?? '') : '')
  ).toUpperCase()
}

/** Sino com a contagem de avisos não lidos. */
export function Sino({ className }: { className?: string }) {
  const { naoLidas } = useNotificacoes()
  return (
    <Link
      to="/notificacoes"
      className={cn(
        'relative flex size-11 shrink-0 items-center justify-center rounded-full transition-colors duration-150',
        className,
      )}
      aria-label={
        naoLidas > 0
          ? `Notificações, ${naoLidas} não ${naoLidas === 1 ? 'lida' : 'lidas'}`
          : 'Notificações'
      }
    >
      <Bell className="size-5" aria-hidden="true" />
      {naoLidas > 0 && (
        <span
          className="absolute top-0.5 right-0.5 flex min-w-5 items-center justify-center rounded-full bg-perigo-600 px-1 text-xs leading-5 font-semibold text-white tabular-nums"
          aria-hidden="true"
        >
          {naoLidas > 9 ? '9+' : naoLidas}
        </span>
      )}
    </Link>
  )
}

/** Menu da conta: Configurações e Sair. `comNome` mostra o nome ao lado das iniciais. */
export function MenuConta({ comNome = false }: { comNome?: boolean }) {
  const { perfil, sair } = useAuth()
  const navigate = useNavigate()
  // O nome acessível começa pelo texto visível (as iniciais): WCAG 2.5.3.
  const sigla = perfil ? iniciais(perfil.nome) : '?'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'flex min-h-11 min-w-11 items-center gap-2.5 rounded-full text-left',
          comNome && 'flex-1 overflow-hidden pr-3 hover:bg-white/8',
        )}
      >
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold',
            comNome ? 'bg-white/12' : 'mx-auto bg-tinta text-tinta-foreground dark:bg-muted',
          )}
        >
          {sigla}
        </span>
        {comNome && <span className="truncate text-sm font-medium">{perfil?.nome}</span>}
        <span className="sr-only">, menu da conta</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={comNome ? 'start' : 'end'} className="w-56">
        <DropdownMenuLabel className="truncate">{perfil?.nome}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-11" onSelect={() => navigate('/configuracoes')}>
          <Settings aria-hidden="true" /> Configurações
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" onSelect={() => void sair()}>
          <LogOut aria-hidden="true" /> Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Barra superior do celular: marca, avisos e conta. No desktop isso fica na barra lateral. */
export function BarraSuperior() {
  return (
    <header className="sticky top-0 z-20 bg-background/95 backdrop-blur lg:hidden print:hidden">
      <div className="flex h-16 items-center gap-1 px-4">
        <Link to="/" aria-label="LotoGestor — início">
          <Logo className="text-base" />
        </Link>
        <div className="flex-1" />
        <Sino className="hover:bg-accent" />
        <MenuConta />
      </div>
    </header>
  )
}
