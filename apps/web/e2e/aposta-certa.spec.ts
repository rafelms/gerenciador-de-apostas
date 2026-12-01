import { expect, test } from '@playwright/test'

import {
  admin,
  clienteAnonimo,
  criarUsuario,
  entrarComoAdminComMfa,
  entrarPelaTela,
  semRolagemHorizontal,
  SENHA_TESTE,
} from './helpers'

// Concursos FICTÍCIOS do seed: Mega 3068 = 5 12 23 34 45 56 · Mega 3069 = 3 17 22 31 40 58.
async function semearApostas(email: string) {
  const cliente = clienteAnonimo()
  await cliente.auth.signInWithPassword({ email, password: SENHA_TESTE })
  const aposta = (concurso: number, data: string, dezenas: number[]) =>
    cliente.rpc('salvar_aposta', {
      p_aposta: {
        modalidade_slug: 'megasena',
        tipo: 'simples',
        concurso_inicial: concurso,
        qtd_concursos: 1,
        data_aposta: data,
        valor_pago_centavos: 600,
        jogos: [dezenas],
        participantes: [],
      } as never,
    })
  // Jogada no 3069 (0 acertos), mas é exatamente o resultado do 3068: teria levado a Sena.
  const a = await aposta(3069, '2026-10-10', [5, 12, 23, 34, 45, 56])
  // Jogada no 3068 (0 acertos), mas acerta 5 no 3069: teria feito a Quina.
  const b = await aposta(3068, '2026-10-08', [1, 3, 17, 22, 31, 40])
  if (a.error || b.error) throw a.error ?? b.error
}

test.describe('Aposta certa, concurso errado (admin)', () => {
  test('admin confere as apostas de um usuário contra outros concursos', async ({ page }) => {
    const { id, email } = await criarUsuario('membro')
    const nome = `Membro Aposta Certa ${id.slice(0, 6)}`
    await admin.from('profiles').update({ nome }).eq('id', id)
    await semearApostas(email)

    await entrarComoAdminComMfa(page)
    await page.goto('/admin')
    await page.getByRole('link', { name: /Aposta certa, concurso errado/ }).click()
    await expect(page).toHaveURL('/admin/aposta-certa')
    await expect(
      page.getByRole('heading', { name: 'Aposta certa, concurso errado', level: 1 }),
    ).toBeVisible()

    await page.getByLabel('Usuário').selectOption({ label: nome })
    await page.getByLabel('Modalidade').selectOption('megasena')
    await page.getByLabel('Apostas mais recentes').fill('10')
    await expect(page.getByText('Use um número de 20 a 200.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conferir' })).toBeDisabled()
    await page.getByLabel('Apostas mais recentes').fill('20')
    await page.getByRole('button', { name: 'Conferir' }).click()
    await expect(page).toHaveURL(`/admin/aposta-certa?usuario=${id}&modalidade=megasena&qtd=20`)

    const lista = page.getByRole('list', { name: 'Apostas conferidas em outros concursos' })
    const cartoes = lista.locator(':scope > li')
    await expect(cartoes).toHaveCount(2)
    // A que chegou mais perto vem primeiro.
    await expect(cartoes.nth(0)).toContainText('Prêmio máximo')
    await expect(cartoes.nth(0)).toContainText('6 acertos · Sena')
    await expect(cartoes.nth(0)).toContainText('3068')
    await expect(cartoes.nth(0)).toContainText('concurso 3069')
    await expect(cartoes.nth(1)).toContainText('5 acertos · Quina')
    await expect(cartoes.nth(1)).toContainText('Teria prêmio')

    await page.getByLabel('Mostrar').selectOption('maximo')
    await expect(cartoes).toHaveCount(1)
    await semRolagemHorizontal(page)
  })

  test('membro não abre a tela', async ({ page }) => {
    const { email } = await criarUsuario('membro')
    await entrarPelaTela(page, email)
    await expect(page).toHaveURL('/')
    await page.goto('/admin/aposta-certa')
    await expect(page).toHaveURL('/')
  })
})
