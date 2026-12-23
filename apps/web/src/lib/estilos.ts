import { cn } from './utils'

/** Opção de um grupo de escolha: contorno na cor primária quando marcada (o estado vai em aria). */
export const classeOpcao = (ativa: boolean) =>
  cn(
    'border transition-colors duration-150',
    ativa
      ? 'border-primary bg-accent inset-ring-1 inset-ring-primary'
      : 'border-input bg-card hover:bg-accent/60',
  )
