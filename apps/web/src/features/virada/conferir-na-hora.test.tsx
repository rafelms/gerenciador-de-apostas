import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ConferirNaHora } from './conferir-na-hora'

it('com o resultado do concurso, mostra as dezenas dele no lugar do volante', () => {
  render(
    <MemoryRouter>
      <ConferirNaHora
        jogos={[{ apostaId: 'a', ordem: 2, dezenas: [1, 2, 3, 4, 5, 6] }]}
        datas={{ a: '2026-12-22' }}
        resultado={[1, 2, 3, 4, 50, 60]}
      />
    </MemoryRouter>,
  )
  expect(screen.queryByRole('group', { name: 'Dezenas sorteadas' })).not.toBeInTheDocument()
  expect(screen.getByText('1 jogo premiado')).toBeInTheDocument()
  expect(screen.getByText('Quadra')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Jogo 2 da aposta de 22/12/2026' })).toHaveAttribute(
    'href',
    '/apostas/a',
  )
})
