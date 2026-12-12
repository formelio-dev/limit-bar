import { expect, mock, test } from 'claude-code/testing'

const NOW = Date.parse('2030-01-10T12:00:00Z')
const DAY_MS = 24 * 60 * 60 * 1000
const BAND = {
  plugin: 'limit-bar',
  component: 'AbovePrompt',
  requestId: 'band',
  viewport: { columns: 160, rows: 40 },
  props: { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 155 },
} as const

const measure = ($: any, on: any, input: Record<string, unknown>) => {
  on('session.measure', () => ({ changed: [] }))

  return $.session.measure(input)
}

const rowText = async (ui: any) => ((await ui.findAll({ type: 'Text' })) as { text?: string }[]).map(t => t.text ?? '').join(' | ')

test('Ohne Messwerte steht nur der Hinweis „noch keine Daten“', async ($, on) => {
  mock.clock(on, { now: NOW })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)

  expect(await rowText(ui)).toContain('noch keine Daten')
})

test('Zeilen „5 Std.“ und „Kontext“ zeigen Prozentwerte, auf Desktop und im Terminal', async ($, on) => {
  mock.clock(on, { now: NOW })
  await measure($, on, {
    rateLimits: [{ kind: 'five_hour', percentUsed: 10 }],
    context: { percent: 50 },
  })

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    const row = await rowText(ui)
    expect(row).toContain('5 Std.')
    expect(row).toContain('10 %')
    expect(row).toContain('Kontext')
    expect(row).toContain('50 %')
    expect(row).not.toContain('Woche')
    await ui.unmount()
  }
})

test('Zeile „Woche“ zeigt Tag, Tagesbudget und Rest', async ($, on) => {
  mock.clock(on, { now: NOW })
  // Reset in 4,5 Tagen: die Woche läuft seit 2,5 Tagen, also Tag 3 von 7 mit 43 % Budget.
  const resetsAt = new Date(Date.now() + 4.5 * DAY_MS).toISOString()
  await measure($, on, {
    rateLimits: [
      { kind: 'five_hour', percentUsed: 10 },
      { kind: 'seven_day', percentUsed: 30, resetsAt },
    ],
    context: { percent: 50 },
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const row = await rowText(ui)
  expect(row).toContain('Woche')
  expect(row).toContain('30 %')
  expect(row).toContain('Tag 3/7 · Budget 43 % · 13 % übrig')
  expect(row).toContain('Prognose')
})
