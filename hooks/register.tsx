import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit } from '../types'

const limit = atom({ plugin: 'limit-bar', key: 'limit' } as const, null)
const week = atom({ plugin: 'limit-bar', key: 'week' } as const, null)
const context = atom({ plugin: 'limit-bar', key: 'context' } as const, null)

// Kontext-Zeile: gelb ab 70 %, rot ab 90 % des Kontextfensters.

const TEXT_WIDTH = 24
const SVG_WIDTH = 220
const SVG_HEIGHT = 10
const DAY_MS = 24 * 60 * 60 * 1000
const WARN_MARGIN = 2
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

const HEX = { green: '#2fa866', yellow: '#e0a526', red: '#e0524d' } as const

const pad = (n: number) => String(n).padStart(2, '0')
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const clamp = (p: number) => Math.max(0, Math.min(100, p))

const parse = (iso?: string) => {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

const resetText = (iso?: string) => {
  const d = parse(iso)
  if (!d) return ''
  const isToday = d.toDateString() === new Date().toDateString()
  return isToday ? clock(d) : `${DAYS[d.getDay()]} ${clock(d)}`
}

// Tagesbudget: Tag n beginnt n-1 Tage nach dem Wochenstart (Reset minus 7 Tage); bis Tagesende sind n/7 der Woche erlaubt.
const budgetFor = (iso?: string) => {
  const reset = parse(iso)
  if (!reset) return null
  const elapsed = Date.now() - (reset.getTime() - 7 * DAY_MS)
  const day = Math.min(7, Math.max(1, Math.floor(elapsed / DAY_MS) + 1))
  return { day, budget: (day * 100) / 7 }
}

// Wochenprognose: bisheriges Tempo linear bis zum Reset hochrechnen. Erst ab einem halben Tag Wochenverlauf und >0 % Verbrauch.
const forecastFor = (iso: string | undefined, percent: number) => {
  const reset = parse(iso)
  if (!reset || percent <= 0) return null
  const start = reset.getTime() - 7 * DAY_MS
  const elapsed = Date.now() - start
  if (elapsed < DAY_MS / 2) return null
  const projected = (percent / elapsed) * 7 * DAY_MS
  const hitAt = projected >= 100 ? new Date(start + (100 / percent) * elapsed) : null

  return { projected, hitAt }
}

const colorFor = (p: number) => (p >= 90 ? 'red' : p >= 70 ? 'yellow' : 'green')

const pick = (rows: { kind: string; percentUsed: number; resetsAt?: string }[], kind: string): Limit | null => {
  const row = rows.find(r => r.kind === kind)
  return row ? { percent: row.percentUsed, resetsAt: row.resetsAt } : null
}

const svgBar = (percent: number, color: keyof typeof HEX, budget: number | null) => {
  const fill = (percent / 100) * SVG_WIDTH
  const mark = budget === null ? '' : `<rect x="${Math.min(SVG_WIDTH - 2, (budget / 100) * SVG_WIDTH).toFixed(1)}" y="0" width="2" height="${SVG_HEIGHT + 6}" rx="1" fill="#8d949e"/>`

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_WIDTH}" height="${SVG_HEIGHT + 6}" viewBox="0 0 ${SVG_WIDTH} ${SVG_HEIGHT + 6}">` +
    `<rect x="0" y="3" width="${SVG_WIDTH}" height="${SVG_HEIGHT}" rx="5" fill="#8d949e" fill-opacity="0.28"/>` +
    (fill > 0 ? `<rect x="0" y="3" width="${Math.max(fill, 6).toFixed(1)}" height="${SVG_HEIGHT}" rx="5" fill="${HEX[color]}"/>` : '') +
    mark +
    '</svg>'
  )
}

const textBar = (percent: number, color: string, budget: number | null, Text: any) => {
  const filled = Math.round((percent / 100) * TEXT_WIDTH)
  const marker = budget === null ? -1 : Math.min(TEXT_WIDTH - 1, Math.max(0, Math.round((budget / 100) * TEXT_WIDTH) - 1))
  const cells = Array.from({ length: TEXT_WIDTH }, (_, i) => (i === marker ? '│' : i < filled ? '█' : '░')).join('')

  return <Text color={color}>{cells}</Text>
}

export const register: Register = on => {
  on('session.measure', async ($, e, next) => {
    await update($, limit, () => pick(e.rateLimits, 'five_hour'))
    await update($, week, () => pick(e.rateLimits, 'seven_day'))
    await update($, context, () => e.context.percent ?? null)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current = await read($, limit)
    const weekly = await read($, week)
    const fill = await read($, context)
    const els = $.ui.resolve(e) as any
    const { Box, Text, Svg } = els
    const isDesktop = e.surface === 'desktop' && Svg

    if (current === null) {
      return (
        <Box>
          <Text dimColor>5h-Limit: noch keine Daten (erscheint nach der ersten Antwort)</Text>
        </Box>
      )
    }

    const p5 = clamp(current.percent)
    const c5 = colorFor(p5)
    const r5 = resetText(current.resetsAt)

    const pw = weekly ? clamp(weekly.percent) : 0
    const plan = weekly ? budgetFor(weekly.resetsAt) : null
    const left = plan ? plan.budget - pw : 0
    const cw = !plan ? colorFor(pw) : left < 0 ? 'red' : left <= WARN_MARGIN ? 'yellow' : 'green'
    const rw = weekly ? resetText(weekly.resetsAt) : ''
    const fc = weekly ? forecastFor(weekly.resetsAt, pw) : null
    const fcText = fc ? `Prognose ${Math.round(fc.projected)} %${fc.hitAt ? ` · Limit ${DAYS[fc.hitAt.getDay()]} ${clock(fc.hitAt)}` : ''}` : ''
    const fcColor = fc ? (fc.projected >= 100 ? 'red' : fc.projected >= 90 ? 'yellow' : 'green') : 'green'

    const label = (text: string) => (
      <Box width={7} flexShrink={0}>
        <Text dimColor bold>{text}</Text>
      </Box>
    )

    const bar = (percent: number, color: string, budget: number | null, alt: string) =>
      isDesktop ? (
        <Box flexShrink={0}>
          <Svg source={svgBar(percent, color as keyof typeof HEX, budget)} alt={alt} width={SVG_WIDTH} height={SVG_HEIGHT + 6} />
        </Box>
      ) : (
        <Box flexShrink={0}>{textBar(percent, color, budget, Text)}</Box>
      )

    return (
      <Box flexDirection="column" paddingX={1} gap={0}>
        <Box flexDirection="row" alignItems="center" columnGap={2}>
          {label('5 Std.')}
          {bar(p5, c5, null, `5-Stunden-Limit zu ${Math.round(p5)} Prozent verbraucht`)}
          <Box width={6} flexShrink={0}>
            <Text color={c5} bold>{`${Math.round(current.percent)} %`}</Text>
          </Box>
          <Text dimColor wrap="truncate-end">{r5 ? `Reset ${r5}` : ''}</Text>
        </Box>
        {weekly ? (
          <Box flexDirection="row" alignItems="center" columnGap={2}>
            {label('Woche')}
            {bar(pw, cw, plan ? plan.budget : null, `Wochenlimit zu ${Math.round(pw)} Prozent verbraucht`)}
            <Box width={6} flexShrink={0}>
              <Text color={cw} bold>{`${Math.round(weekly.percent)} %`}</Text>
            </Box>
            {plan ? (
              <Text color={cw} wrap="truncate-end">
                {`Tag ${plan.day}/7 · Budget ${Math.round(plan.budget)} % · ${left >= 0 ? `${Math.round(left)} % übrig` : `${Math.round(-left)} % drüber`}`}
              </Text>
            ) : null}
            {fcText ? (
              <Box flexShrink={0}>
                <Text color={fcColor} wrap="truncate-end">{fcText}</Text>
              </Box>
            ) : null}
            <Box flexShrink={0}>
              <Text dimColor wrap="truncate-end">{rw ? `Reset ${rw}` : ''}</Text>
            </Box>
          </Box>
        ) : null}
        {fill !== null ? (
          <Box flexDirection="row" alignItems="center" columnGap={2}>
            {label('Kontext')}
            {bar(clamp(fill), colorFor(fill), null, `Kontext zu ${Math.round(fill)} Prozent gefüllt`)}
            <Box width={6} flexShrink={0}>
              <Text color={colorFor(fill)} bold>{`${Math.round(fill)} %`}</Text>
            </Box>
            <Text dimColor wrap="truncate-end">des Kontextfensters belegt</Text>
          </Box>
        ) : null}
      </Box>
    )
  })
}
