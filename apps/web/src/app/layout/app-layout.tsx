import { AvisoOffline } from '@/components/aviso-offline'
import { Outlet } from 'react-router'

import { BarraInferior } from './barra-inferior'
import { BarraSuperior } from './barra-superior'
import { BarraLateral } from './barra-lateral'
import { useNotificacoesAoVivo } from '@/features/notificacoes/use-notificacoes'

/**
 * Casca do app autenticado.
 * Mobile: barra superior + conteúdo + barra inferior flutuante (pílula escura).
 * Desktop (≥ lg): painel lateral escuro (com avisos e conta no rodapé) + conteúdo.
 */
export function AppLayout() {
  useNotificacoesAoVivo()
  return (
    <div className="min-h-dvh lg:pl-[17rem] print:pl-0">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <BarraLateral />
      <BarraSuperior />
      <main
        id="conteudo"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] outline-none lg:px-8 lg:pt-10 lg:pb-16 print:max-w-none print:p-0"
      >
        <div className="print:hidden">
          <AvisoOffline />
        </div>
        <Outlet />
      </main>
      <BarraInferior />
    </div>
  )
}
