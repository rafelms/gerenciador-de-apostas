import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import {
  admin,
  clienteAnonimo,
  criarUsuario,
  entrarPelaTela,
  limparUsuariosDeTeste,
  semRolagemHorizontal,
  SENHA_TESTE,
} from './helpers'

test.afterAll(async () => {
  await limparUsuariosDeTeste()
})

/** Aposta de R$ 10,00 dividida entre "Eu" e os nomes informados. */
async function apostaDividida(email: string, nomes: string[]) {
  const cliente = clienteAnonimo()
  await cliente.auth.signInWithPassword({ email, password: SENHA_TESTE })
  const { data, error } = await cliente.rpc('salvar_aposta', {
    p_aposta: {
      modalidade_slug: 'megasena',
      tipo: 'simples',
      concurso_inicial: 3070,
      data_aposta: '2026-10-14',
      valor_pago_centavos: 1000,
      jogos: [[1, 2, 3, 4, 5, 6]],
      participantes: [
        { nome: 'Eu', eh_usuario: true },
        ...nomes.map((nome) => ({ nome, eh_usuario: false })),
      ],
    },
  })
  if (error) throw error
  return data as string
}

const linha = (page: Page, nome: string) =>
  page.getByRole('table', { name: /Divisão do valor pago/ }).getByRole('row', { name: nome })

/** Marca as pessoas e abre a confirmação (uma só para todas). */
async function abrirConfirmacao(page: Page, ...nomes: string[]) {
  for (const nome of nomes) await page.getByRole('checkbox', { name: nome, exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar pagamento' }).click()
  return page.getByRole('alertdialog')
}

test('confirma o pagamento de uma pessoa depois de 5 s, e editar a aposta não apaga', async ({
  page,
}, info) => {
  const { email } = await criarUsuario('membro')
  const id = await apostaDividida(email, ['João', 'Ana'])
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto(`/apostas/${id}`)

  await expect(page.getByRole('checkbox')).toHaveCount(3) // João, Ana e "todas"; "Eu" não tem
  await expect(linha(page, 'João')).toContainText('Pagamento pendente')
  await page.getByText('João', { exact: true }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0) // marcar só seleciona
  const dialogo = await abrirConfirmacao(page)
  await expect(dialogo).toContainText('João pagou a parte?')
  await expect(dialogo).toContainText('R$ 3,33')
  const confirmar = dialogo.getByRole('button', { name: /^Confirmar/ })
  await expect(confirmar).toBeDisabled()
  const axe = await new AxeBuilder({ page }).include('[role="alertdialog"]').analyze()
  expect(axe.violations).toEqual([])
  await page.waitForTimeout(3000)
  await expect(confirmar).toBeDisabled()
  await expect(confirmar).toBeEnabled({ timeout: 4000 })
  await confirmar.click()

  // Sem data detalhada, vale o dia da aposta.
  await expect(dialogo).toBeHidden()
  await expect(linha(page, 'João')).toContainText('Pago em 14/10/2026')
  await expect(linha(page, 'João')).toContainText(
    /Confirmado em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/,
  )
  await expect(linha(page, 'Ana')).toContainText('Pagamento pendente')
  await semRolagemHorizontal(page)

  // Editar outra coisa na aposta mantém o pagamento e a data.
  const antes = await linha(page, 'João').innerText()
  await page.getByRole('link', { name: 'Editar' }).click()
  if (info.project.name === 'mobile') {
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Próximo' }).click()
  }
  await page.getByLabel(/Observação/).fill('Bolão do trabalho')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText('Bolão do trabalho')).toBeVisible()
  await page.reload()
  // A cópia do cache aparece primeiro: espera a releitura.
  await expect.poll(() => linha(page, 'João').innerText()).toBe(antes)
  await expect(page.getByRole('checkbox', { name: 'João' })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Ana', exact: true })).toBeVisible()
})

test('cancelar não grava; desfazer volta para pendente', async ({ page }) => {
  const { email } = await criarUsuario('membro')
  const id = await apostaDividida(email, ['Ana'])
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto(`/apostas/${id}`)

  await abrirConfirmacao(page, 'Ana')
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(linha(page, 'Ana')).toContainText('Pagamento pendente')
  await expect(page.getByRole('button', { name: 'Confirmar pagamento' })).toBeFocused()

  await admin
    .from('participantes')
    .update({ pago_em: '2026-12-22T17:05:00Z' })
    .eq('aposta_id', id)
    .eq('nome', 'Ana')
  await page.reload()
  await expect(linha(page, 'Ana')).toContainText('Pago em 14/10/2026')
  await expect(linha(page, 'Ana')).toContainText('Confirmado em 22/12/2026 às 14:05')
  await page.getByRole('button', { name: 'Desfazer pagamento de Ana' }).click()
  await page.getByRole('button', { name: /^Desfazer$/ }).click({ timeout: 8000 })
  await expect(page.getByRole('checkbox', { name: 'Ana', exact: true })).not.toBeChecked()
  await expect(linha(page, 'Ana')).toContainText('Pagamento pendente')
})

test('detalhar data grava o dia em que a pessoa pagou', async ({ page }) => {
  const { email } = await criarUsuario('membro')
  const id = await apostaDividida(email, ['Ana'])
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto(`/apostas/${id}`)

  const dialogo = await abrirConfirmacao(page, 'Ana')
  await dialogo.getByLabel('Detalhar data (opcional)').fill('2026-10-20')
  await dialogo.getByRole('button', { name: /^Confirmar$/ }).click({ timeout: 8000 })

  await expect(dialogo).toBeHidden()
  await expect(linha(page, 'Ana')).toContainText('Pago em 20/10/2026')
  await expect(linha(page, 'Ana')).toContainText('Confirmado em')
  await semRolagemHorizontal(page)
})

test('recarregar logo depois de confirmar não volta para pendente', async ({ page }) => {
  const { email } = await criarUsuario('membro')
  const id = await apostaDividida(email, ['Ana'])
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto(`/apostas/${id}`)

  const dialogo = await abrirConfirmacao(page, 'Ana')
  await dialogo.getByRole('button', { name: /^Confirmar$/ }).click({ timeout: 8000 })
  await expect(dialogo).toBeHidden()
  await page.reload()

  await expect(linha(page, 'Ana')).toContainText('Pago em 14/10/2026')
})

test('nome comprido sem espaço não alarga a página', async ({ page }) => {
  const nome = 'W'.repeat(60)
  const { email } = await criarUsuario('membro')
  const id = await apostaDividida(email, [nome])
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto(`/apostas/${id}`)

  await expect(linha(page, nome)).toContainText('Pagamento pendente')
  await semRolagemHorizontal(page)

  const dialogo = await abrirConfirmacao(page, nome)
  await semRolagemHorizontal(page)
  await dialogo.getByRole('button', { name: /^Confirmar$/ }).click({ timeout: 8000 })
  await expect(dialogo).toBeHidden()
  await expect(linha(page, nome)).toContainText('Pago em 14/10/2026')
  await semRolagemHorizontal(page)
})

test('várias pessoas de uma vez: seleciona, confirma uma vez e grava todas', async ({ page }) => {
  const { email } = await criarUsuario('membro')
  const nomes = ['Marcia', 'Diego', 'Carla', 'Wesley', 'Arthur']
  const id = await apostaDividida(email, nomes)
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto(`/apostas/${id}`)
  await expect(page.getByText('0 de 5 pessoas pagaram')).toBeVisible()

  let dialogo = await abrirConfirmacao(page, 'Marcia', 'Diego')
  await expect(dialogo.getByRole('listitem')).toHaveCount(2)
  await dialogo.getByLabel('Detalhar data (opcional)').fill('2026-10-20')
  const axe = await new AxeBuilder({ page }).include('[role="alertdialog"]').analyze()
  expect(axe.violations).toEqual([])
  await dialogo.getByRole('button', { name: /^Confirmar$/ }).click({ timeout: 8000 })
  await expect(dialogo).toBeHidden()
  for (const nome of ['Marcia', 'Diego'])
    await expect(linha(page, nome)).toContainText('Pago em 20/10/2026')
  await expect(page.getByText('2 de 5 pessoas pagaram')).toBeVisible()
  await expect(page.getByText('Marque quem já pagou.')).toBeVisible()

  await page.getByRole('checkbox', { name: 'Selecionar todas as pessoas pendentes' }).click()
  await expect(page.getByText('3 selecionadas')).toBeVisible()
  await semRolagemHorizontal(page)
  dialogo = await abrirConfirmacao(page)
  await dialogo.getByRole('button', { name: /^Confirmar$/ }).click({ timeout: 8000 })
  await expect(page.getByText('5 de 5 pessoas pagaram')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Divisão' })).toBeFocused()
})
