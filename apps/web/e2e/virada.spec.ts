import { expect, test } from '@playwright/test'

import {
  clienteAnonimo,
  criarUsuario,
  entrarPelaTela,
  limparUsuariosDeTeste,
  SENHA_TESTE,
  semRolagemHorizontal,
} from './helpers'

test.afterAll(async () => {
  await limparUsuariosDeTeste()
})

test('Mega da Virada: confere na hora, mostra quem falta pagar e abre a aposta preenchida', async ({
  page,
}, info) => {
  const { email } = await criarUsuario('membro')

  // Duas apostas no concurso 3100 (uma dividida) e outra em outro concurso (esta não entra).
  const api = clienteAnonimo()
  await api.auth.signInWithPassword({ email, password: SENHA_TESTE })
  const salvar = async (concurso: number, jogos: number[][], pessoas: string[]) => {
    const { error } = await api.rpc('salvar_aposta', {
      p_aposta: {
        modalidade_slug: 'megasena',
        tipo: 'simples',
        concurso_inicial: concurso,
        qtd_concursos: 1,
        data_aposta: '2026-11-21',
        valor_pago_centavos: jogos.length * 600,
        jogos,
        participantes:
          pessoas.length === 0
            ? []
            : ['Eu', ...pessoas].map((nome, i) => ({ nome, peso: 1, eh_usuario: i === 0 })),
      },
    })
    expect(error).toBeNull()
  }
  await salvar(3100, [[1, 2, 3, 4, 5, 6]], [])
  await salvar(
    3100,
    [
      [1, 2, 3, 4, 30, 31],
      [40, 41, 42, 43, 44, 45],
    ],
    ['Carla', 'Diego'],
  )
  await salvar(3090, [[1, 2, 3, 4, 5, 60]], [])

  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto('/virada')

  await expect(page.getByRole('heading', { name: 'Mega da Virada', level: 1 })).toBeVisible()
  await expect(page.getByText('R$ 1 bilhão')).toBeVisible()
  await expect(page.getByText('1 em 16.687.953')).toBeVisible()
  await expect(page.getByText('Cobrem 14 das 60 dezenas')).toBeVisible()
  await expect(page.getByText('2 apostas, 3 jogos')).toBeVisible()
  await expect(page.getByText('Apostas a fazer')).toHaveCount(0)

  // Conferência na hora: uma dezena por vez, até o limite de 6.
  const volante = page.getByRole('group', { name: 'Dezenas sorteadas' })
  const melhores = page.getByRole('list', { name: 'Melhores jogos' })
  await volante.getByRole('button', { name: 'Dezena 01' }).click()
  await expect(page.getByText('Melhor jogo: 1 acerto')).toBeVisible()
  for (const d of ['02', '03', '04', '05', '59'])
    await volante.getByRole('button', { name: `Dezena ${d}` }).click()
  await expect(page.getByText('2 jogos premiados')).toBeVisible()
  await expect(melhores).toContainText('Quina')
  await expect(melhores).toContainText('Quadra')
  await expect(volante.getByRole('button', { name: 'Dezena 06' })).toBeDisabled()
  await semRolagemHorizontal(page)
  await page.getByRole('button', { name: 'Limpar' }).click()
  await expect(melhores).toHaveCount(0)

  // Falta receber: R$ 12,00 por 3. Confirmar na aposta tira a pessoa da lista.
  const receber = page.getByRole('list', { name: 'Falta receber' })
  await expect(page.getByText(/R\$\s8,00 de quem divide/)).toBeVisible()
  await expect(receber).toContainText('Diego')
  await page.getByRole('list', { name: 'Apostas de Carla' }).getByRole('link').click()
  await page.getByRole('checkbox', { name: 'Carla', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar pagamento' }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: /^Confirmar$/ })
    .click({ timeout: 8000 })
  await expect(page.getByText('1 de 2 pessoas pagaram')).toBeVisible()
  await page.goBack()
  await expect(receber).toContainText('Diego')
  await expect(receber).not.toContainText('Carla')

  // Nova aposta já vem com a modalidade e o concurso.
  await page.getByRole('link', { name: 'Nova aposta' }).first().click()
  await expect(page).toHaveURL(/concurso=3100/)
  // No mobile o formulário tem etapas; o viewport vem do projeto, não de olhar a tela, que
  // pode ainda estar carregando (esqueleto sem o botão). O clique espera o botão aparecer.
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Próximo' }).click()
  await expect(page.getByLabel('Concurso', { exact: true })).toHaveValue('3100')
})

test('Mega da Virada: sem apostas, só convida a registrar', async ({ page }) => {
  const { email } = await criarUsuario('membro')
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto('/virada')
  await expect(page.getByText('Nenhuma aposta registrada ainda')).toBeVisible()
  await expect(page.getByText('Conferir na hora')).toHaveCount(0)
  await expect(page.getByText('Falta receber')).toHaveCount(0)
})
