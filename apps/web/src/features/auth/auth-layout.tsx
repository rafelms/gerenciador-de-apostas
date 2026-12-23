import type { ReactNode } from 'react'

import { Logo } from '@/components/logo'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface AuthLayoutProps {
  titulo: string
  descricao?: ReactNode
  children: ReactNode
  rodape?: ReactNode
}

/**
 * Moldura das telas públicas, um objetivo por tela. No desktop, um painel escuro com a
 * proposta do app à esquerda; no celular, só o formulário.
 */
export function AuthLayout({ titulo, descricao, children, rodape }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh">
      <aside className="m-3 hidden w-[44%] max-w-2xl flex-col justify-between rounded-2xl bg-tinta p-10 text-tinta-foreground lg:flex">
        <Logo className="text-2xl" escuro />
        <p className="max-w-md font-display text-5xl leading-[1.1] font-light tracking-tight text-balance">
          Cada aposta, cada prêmio, num número só.
        </p>
        <p className="text-sm text-tinta-muted">
          Gasto, prêmios, bolões e orçamento das suas loterias, só para convidados.
        </p>
      </aside>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
        <Logo className="text-2xl lg:hidden" />
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="text-2xl">
              <h1>{titulo}</h1>
            </CardTitle>
            {descricao && <CardDescription>{descricao}</CardDescription>}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
        {rodape && <div className="text-sm text-muted-foreground">{rodape}</div>}
      </main>
    </div>
  )
}
