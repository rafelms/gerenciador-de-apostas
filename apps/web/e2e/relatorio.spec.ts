import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import {
  clienteAnonimo,
  criarUsuario,
  entrarPelaTela,
  limparUsuariosDeTeste,
  SENHA_TESTE,
  semRolagemHorizontal,
} from './helpers'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

test.afterAll(async () => {
  await limparUsuariosDeTeste()
})

const PERIODO = '/relatorio?de=2026-12-01&ate=2026-12-31'

/**
 * Três dias: 02/12 (simples), 10/12 (simples, o "dia do meio") e 22/12 (bolão de 1 cota de 38,
 * nº 35, dividido com Carla, que pagou, e Diego, pendente). Observação e local são
 * identificáveis para provar que nunca saem. Nomes fictícios.
 */
async function prepararApostas() {
  const { email } = await criarUsuario('membro')
  const api = clienteAnonimo()
  await api.auth.signInWithPassword({ email, password: SENHA_TESTE })
  const salvar = async (dia: string, extra: Record<string, unknown>) => {
    const { data, error } = await api.rpc('salvar_aposta', {
      p_aposta: {
        modalidade_slug: 'megasena',
        tipo: 'simples',
        concurso_inicial: 3100,
        qtd_concursos: 1,
        data_aposta: dia,
        valor_pago_centavos: 600,
        local_compra: 'LOJA-SECRETA',
        observacao: 'OBS-SECRETA',
        participantes: [],
        ...extra,
      } as never,
    })
    expect(error).toBeNull()
    return data as string
  }
  await salvar('2026-12-02', { jogos: [[1, 2, 3, 4, 5, 6]] })
  await salvar('2026-12-10', { jogos: [[10, 11, 12, 13, 14, 15]] })
  const bolao = await salvar('2026-12-22', {
    tipo: 'bolao',
    bolao_total_cotas: 38,
    bolao_cotas_usuario: 1,
    bolao_numero_cota: 35,
    valor_cota_centavos: 600,
    tarifa_centavos: 0,
    jogos: [[20, 21, 22, 23, 24, 25]],
    participantes: [
      { nome: 'Eu', peso: 1, eh_usuario: true },
      { nome: 'Carla', peso: 1, eh_usuario: false },
      { nome: 'Diego', peso: 1, eh_usuario: false },
    ],
  })
  const { data: pessoas } = await api
    .from('participantes')
    .select('id, nome')
    .eq('aposta_id', bolao)
  const carla = pessoas!.find((p) => p.nome === 'Carla')!
  const { error } = await api.rpc('marcar_pagamentos', {
    p_participante_ids: [carla.id],
    p_pago: true,
  })
  expect(error).toBeNull()
  return email
}

async function abrir(page: Page, email: string, rota = PERIODO) {
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  await page.goto(rota)
  await expect(page.getByRole('heading', { name: 'Relatório', level: 1 })).toBeVisible()
}

/** A parte da tela; a versão impressa fica escondida e também tem esses textos. */
const tela = (page: Page) => page.locator('#relatorio-tela')

const copiado = (page: Page) => page.evaluate(() => navigator.clipboard.readText())

/**
 * Clica em "Copiar texto" e devolve o que foi para a área de transferência. O aviso de um clique
 * anterior ainda pode estar na tela, então o que vale é o conteúdo mudar, não o aviso aparecer.
 */
async function copiarTexto(page: Page) {
  const antes = await copiado(page).catch(() => '')
  await page.getByRole('button', { name: 'Copiar texto' }).click()
  await expect.poll(() => copiado(page)).not.toBe(antes)
  return copiado(page)
}

test('Relatório: dias separados, dia do meio desmarcado, texto sem nomes por padrão', async ({
  page,
}) => {
  const email = await prepararApostas()
  await abrir(page, email)

  // Na tela aparece tudo: dia, tipo, cota, números, quem divide e quem pagou.
  for (const dia of ['02/12/2026', '10/12/2026', '22/12/2026'])
    await expect(page.getByRole('heading', { name: dia })).toBeVisible()
  await expect(tela(page).getByText('Bolão · 1 cota de 38 (cota nº 35)')).toBeVisible()
  await expect(tela(page).getByText('Aposta simples').first()).toBeVisible()
  await expect(tela(page).getByText('Carla')).toBeVisible()
  await expect(tela(page).getByText('pagou em 22/12/2026')).toBeVisible()
  await expect(tela(page).getByText('pendente')).toBeVisible()
  await expect(tela(page).getByText('Jogo 1: 20 21 22 23 24 25')).toBeVisible()
  await semRolagemHorizontal(page)

  await expect(tela(page).getByText('3 apostas marcadas em 3 dias.')).toBeVisible()
  await page.getByRole('checkbox', { name: 'Marcar o dia 10/12/2026' }).click()
  await expect(tela(page).getByText('2 apostas marcadas em 2 dias.')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Marcar o dia 10/12/2026' })).not.toBeChecked()

  const texto = await copiarTexto(page)
  expect(texto).toContain('Apostas de 02/12/2026')
  expect(texto).toContain('Apostas de 22/12/2026')
  expect(texto).not.toContain('10/12/2026')
  expect(texto).not.toContain('10 11 12 13 14 15')
  expect(texto).toContain('Mega-Sena · concurso 3100 · Aposta simples')
  expect(texto).toContain('Mega-Sena · concurso 3100 · Bolão · 1 cota de 38 (cota nº 35)')
  expect(texto).toContain('Dividida entre 3 pessoas')
  // Nunca saem: nomes (sem a opção), pagamento, observação, local e valores.
  expect(texto).not.toMatch(/Carla|Diego|pagou|pendente|OBS-SECRETA|LOJA-SECRETA|R\$/)

  // Marcar o dia de novo devolve a aposta.
  await page.getByRole('checkbox', { name: 'Marcar o dia 10/12/2026' }).click()
  await expect(tela(page).getByText('3 apostas marcadas em 3 dias.')).toBeVisible()
})

test('Relatório: "Incluir nomes" e "Incluir quem pagou" no texto e na versão impressa', async ({
  page,
}) => {
  const email = await prepararApostas()
  await abrir(page, email)

  const nomes = page.getByRole('checkbox', { name: 'Incluir nomes' })
  const pagou = page.getByRole('checkbox', { name: 'Incluir quem pagou' })
  await expect(nomes).not.toBeChecked()
  await expect(pagou).not.toBeChecked()
  await expect(pagou).toBeDisabled()

  await nomes.click()
  await expect(pagou).toBeEnabled()
  let texto = await copiarTexto(page)
  expect(texto).toContain('Divisão: Eu, Carla, Diego')
  expect(texto).not.toMatch(/pagou|pendente/)

  await pagou.click()
  texto = await copiarTexto(page)
  expect(texto).toContain('Divisão: Eu, Carla (pagou em 22/12/2026), Diego (pendente)')

  // Impressão: as mesmas opções, sem menu, filtros nem botões.
  await page.emulateMedia({ media: 'print' })
  const impresso = page.locator('#relatorio-impresso')
  await expect(impresso).toBeVisible()
  await expect(impresso).toContainText('Apostas de 22/12/2026')
  await expect(impresso).toContainText('Bolão · 1 cota de 38 (cota nº 35)')
  await expect(impresso).toContainText('Divisão: Eu, Carla (pagou em 22/12/2026), Diego (pendente)')
  await expect(page.getByRole('heading', { name: 'Relatório', level: 1 })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Gerar PDF' })).toBeHidden()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Divisão' })).toBeHidden()
  await page.emulateMedia({ media: 'screen' })

  // Desligar os nomes também desliga "quem pagou".
  await nomes.click()
  await expect(pagou).not.toBeChecked()
  await expect(pagou).toBeDisabled()
  texto = await copiarTexto(page)
  expect(texto).not.toMatch(/Carla|Diego|pagou|pendente/)

  // A versão impressa volta a não ter nomes nem pagamento (nem no DOM).
  await page.emulateMedia({ media: 'print' })
  await expect(impresso).toContainText('Dividida entre 3 pessoas')
  expect(await impresso.innerHTML()).not.toMatch(
    /Carla|Diego|pagou|pendente|OBS-SECRETA|LOJA-SECRETA/,
  )
})

test('Relatório: o PDF sai claro mesmo no tema escuro', async ({ page }) => {
  const email = await prepararApostas()
  await page.emulateMedia({ colorScheme: 'dark' })
  await abrir(page, email)
  await page.emulateMedia({ colorScheme: 'dark', media: 'print' })
  const cores = await page.evaluate(() => {
    const el = document.querySelector('#relatorio-impresso')!
    return {
      fundo: getComputedStyle(document.body).backgroundColor,
      texto: getComputedStyle(el).color,
    }
  })
  expect(cores).toEqual({ fundo: 'rgb(255, 255, 255)', texto: 'rgb(0, 0, 0)' })

  // A classe .dark continua aplicada, e mesmo assim o esquema de cores do papel é o claro:
  // senão a margem da folha sai quase preta com "gráficos de plano de fundo" ligado.
  const esquema = await page.evaluate(() => ({
    escuro: document.documentElement.classList.contains('dark'),
    esquema: getComputedStyle(document.documentElement).colorScheme,
  }))
  expect(esquema).toEqual({ escuro: true, esquema: 'light' })
})

test('Relatório: apostas iguais têm rótulos diferentes pela posição no dia', async ({ page }) => {
  const email = await prepararApostas()
  const api = clienteAnonimo()
  await api.auth.signInWithPassword({ email, password: SENHA_TESTE })
  const { error } = await api.rpc('salvar_aposta', {
    p_aposta: {
      modalidade_slug: 'megasena',
      tipo: 'simples',
      concurso_inicial: 3100,
      qtd_concursos: 1,
      data_aposta: '2026-12-02',
      valor_pago_centavos: 600,
      jogos: [[7, 8, 9, 10, 11, 12]],
      participantes: [],
    } as never,
  })
  expect(error).toBeNull()
  await abrir(page, email)
  await expect(
    page.getByRole('checkbox', { name: 'Incluir aposta 1, Mega-Sena, concurso 3100' }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('checkbox', { name: 'Incluir aposta 2, Mega-Sena, concurso 3100' }),
  ).toBeVisible()
  await page.getByRole('checkbox', { name: 'Incluir aposta 2, Mega-Sena, concurso 3100' }).click()
  await expect(tela(page).getByText('3 apostas marcadas em 3 dias.')).toBeVisible()
})

test('Relatório: erro ao carregar e "Tentar de novo" traz as apostas', async ({ page }) => {
  const email = await prepararApostas()
  await entrarPelaTela(page, email)
  await expect(page).toHaveURL('/')
  let falhar = true
  await page.route(/\/rest\/v1\/apostas\?/, async (rota) => {
    if (falhar) await rota.fulfill({ status: 500, json: { message: 'falha simulada' } })
    else await rota.continue()
  })
  await page.goto(PERIODO)
  await expect(tela(page).getByText('Não foi possível carregar as apostas')).toBeVisible()
  falhar = false
  await tela(page).getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(tela(page).getByRole('heading', { name: '22/12/2026' })).toBeVisible()
  await expect(tela(page).getByText('Não foi possível carregar as apostas')).toHaveCount(0)
})

test('Relatório: filtro Divididas e Não divididas', async ({ page }) => {
  const email = await prepararApostas()
  await abrir(page, email)
  await page.getByRole('combobox', { name: 'Divisão' }).selectOption('divididas')
  await expect(page.getByRole('heading', { name: '22/12/2026' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '02/12/2026' })).toHaveCount(0)
  await expect(tela(page).getByText('1 aposta marcada em 1 dia.')).toBeVisible()
  await page.getByRole('combobox', { name: 'Divisão' }).selectOption('nao-divididas')
  await expect(page.getByRole('heading', { name: '22/12/2026' })).toHaveCount(0)
  await expect(tela(page).getByText('2 apostas marcadas em 2 dias.')).toBeVisible()
})

test('Relatório: outro usuário não vê as apostas; período sem apostas e erro nas datas', async ({
  page,
}) => {
  await prepararApostas()
  const { email } = await criarUsuario('membro')
  await abrir(page, email)
  await expect(tela(page).getByText('Nenhuma aposta nesse período')).toBeVisible()
  await expect(tela(page).getByText('Mega-Sena')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Copiar texto' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Gerar PDF' })).toBeDisabled()

  await page.goto('/relatorio?de=2026-12-31&ate=2026-12-01')
  await expect(tela(page).getByText('A data final não pode ser antes da inicial.')).toBeVisible()
})

test('Relatório: compartilhar (cancelar não é erro) e gerar PDF abrem os diálogos do navegador', async ({
  page,
}) => {
  const email = await prepararApostas()
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    w.__chamadas = []
    navigator.share = (dados) => {
      ;(w.__chamadas as unknown[]).push(dados)
      return (w.__cancelar as boolean | undefined)
        ? Promise.reject(new DOMException('cancelado', 'AbortError'))
        : Promise.resolve()
    }
    window.print = () => {
      w.__imprimiu = true
    }
  })
  await abrir(page, email)

  await page.evaluate(() => ((window as unknown as Record<string, unknown>).__cancelar = true))
  await page.getByRole('button', { name: 'Compartilhar' }).click()
  await expect(page.getByText('Não foi possível compartilhar.')).toHaveCount(0)
  const chamadas = await page.evaluate(
    () => (window as unknown as { __chamadas: { text: string }[] }).__chamadas,
  )
  expect(chamadas).toHaveLength(1)
  expect(chamadas[0]!.text).toContain('Apostas de 02/12/2026')

  await page.getByRole('button', { name: 'Gerar PDF' }).click()
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).__imprimiu)).toBe(
    true,
  )
})

test('Relatório: sem violações do axe, nos dois temas, com dados', async ({ page }) => {
  const email = await prepararApostas()
  await abrir(page, email)
  for (const tema of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: tema })
    // Recarrega: medir no meio da transição de cores dá contraste falso.
    await page.goto(PERIODO)
    await expect(tela(page).getByText('3 apostas marcadas em 3 dias.')).toBeVisible()
    const r = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      r.violations.map(
        (v) =>
          `${tema} ${v.id}: ${v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).join(' | ')}`,
      ),
    ).toEqual([])
  }
})
