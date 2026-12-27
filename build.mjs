// Static site generator. Node built-ins only. Run: node build.mjs
// Reads data/career.json and writes out/: pages, .md twins, llms.txt, llms-full.txt, robots.txt, sitemap.xml.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const ROOT = new URL('.', import.meta.url).pathname
const OUT = join(ROOT, 'out')
const raw = readFileSync(join(ROOT, 'data/career.json'), 'utf8')
if (/TODO/.test(raw)) throw new Error('data/career.json still contains TODO')
const data = JSON.parse(raw)
const { site, person, services, arc, employment, engagements } = data

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const NOW = new Date()
const nowYear = NOW.getUTCFullYear() + NOW.getUTCMonth() / 12
const toYear = (ym) => (ym === 'now' ? nowYear : Number(ym.slice(0, 4)) + (Number(ym.slice(5, 7)) - 1) / 12)

let lastmod = NOW.toISOString().slice(0, 10)
try {
  lastmod = execFileSync('git', ['log', '-1', '--format=%cs', '--', 'data/career.json'], { cwd: ROOT, encoding: 'utf8' }).trim() || lastmod
} catch {}

const fmtMonths = (m, ongoing) => {
  const t = m % 12 === 0 ? `${m / 12} yr${m > 12 ? 's' : ''}` : m > 12 ? `${(m / 12).toFixed(1)} yrs` : `${m} mo`
  return ongoing ? `${t} to date` : t
}
const assistedMonths = (e) => (e.aiAssisted ? e.aiAssisted.toMonth - e.aiAssisted.fromMonth : 0)
const aiEngMonths = (e) => (e.aiEngineeringFromMonth == null ? 0 : e.months - e.aiEngineeringFromMonth)
const aiNote = (e) =>
  [assistedMonths(e) && `AI-assisted ${assistedMonths(e)} mo`, aiEngMonths(e) && `AI engineering ${aiEngMonths(e)} mo`].filter(Boolean).join(', ')

// ---- charts (static SVG, styled by style.css) ----
const x0 = 2000
const x1 = Math.ceil(nowYear) + 1
const sx = (y, w, l) => l + ((y - x0) / (x1 - x0)) * w

function arcSvg(total, cls) {
  const CH = 6.7
  const L = 10
  const W = total - 20
  const aria = `role="img" aria-label="Career arc from 2000: ${esc(arc.map((a) => a.label).join(', then '))}"`
  const bar = (a, x, y, w, h) => `<rect class="k-${a.kind}" x="${x.toFixed(1)}" y="${y}" width="${Math.max(3, w).toFixed(1)}" height="${h}"/>`
  const lbl = (a) => (a.kind === 'ai' ? 'ai' : 'em')
  if (total < 640) {
    const rh = 44
    let g = ''
    arc.forEach((a, i) => {
      const y = i * rh
      const xs = sx(toYear(a.start), W, L)
      const xe = sx(toYear(a.end), W, L)
      g += `<line class="rule" x1="${L}" x2="${L + W}" y1="${y + 8}" y2="${y + 8}"/>${bar(a, xs, y + 2, xe - xs, 12)}`
      g += `<text class="${lbl(a)}" x="${L}" y="${y + 28}">${esc(a.label)}</text><text class="mute" x="${L}" y="${y + 40}">${esc(a.note)}</text>`
    })
    return `<svg class="${cls}" viewBox="0 0 ${total} ${arc.length * rh + 16}" ${aria}>${g}</svg>`
  }
  // First pass: assign each label a lane (two above the bar, two below) so they never overlap.
  const lanes = [[], [], [], []]
  const laneDef = [[true, 0], [false, 0], [true, 30], [false, 30]]
  const items = arc.map((a) => {
    const xs = sx(toYear(a.start), W, L)
    const xe = sx(toYear(a.end), W, L)
    const len = Math.max(a.label.length, a.note.length) * CH
    const flip = xs + 5 + len > total
    const s = flip ? total - len : xs + 5
    const e = flip ? total : xs + 5 + len
    let li = lanes.findIndex((l) => l.every(([s2, e2]) => s > e2 + 12 || e < s2 - 12))
    if (li < 0) li = lanes.length - 1
    lanes[li].push([s, e])
    return { a, xs, xe, flip, li }
  })
  const B = lanes[2].length ? 90 : 60
  const H = B + (lanes[3].length ? 95 : 60)
  let g = ''
  items.forEach(({ a, xs, xe, flip, li }) => {
    const [up, off] = laneDef[li]
    const ly = up ? B - 12 - off : B + 36 + off
    const tx = flip ? total : xs + 5
    const anchor = flip ? ' text-anchor="end"' : ''
    g += bar(a, xs, B, xe - xs - 2, 18)
    g += `<line class="rule" x1="${(xs + 1).toFixed(1)}" x2="${(xs + 1).toFixed(1)}" y1="${up ? B - 8 - off : B + 18}" y2="${up ? B : B + 28 + off}"/>`
    g += `<text class="${lbl(a)}" x="${tx.toFixed(1)}" y="${ly}"${anchor}>${esc(a.label)}</text>`
    g += `<text class="mute" x="${tx.toFixed(1)}" y="${ly + (up ? -13 : 13)}"${anchor}>${esc(a.note)}</text>`
  })
  for (let y = 2000; y <= 2025; y += 5) g += `<text class="tick" x="${sx(y, W, L).toFixed(1)}" y="${B + 14}" text-anchor="middle">${y}</text>`
  return `<svg class="${cls}" viewBox="0 0 ${total} ${H}" ${aria}>${g}</svg>`
}

function durationBar(e) {
  const sc = 170 / 36
  const f = e.aiEngineeringFromMonth ?? e.months
  let g = `<line class="rule" x1="0" x2="170" y1="12" y2="12"/><rect class="k-contract" x="0" y="8" width="${(f * sc).toFixed(1)}" height="8"/>`
  if (e.aiEngineeringFromMonth != null) g += `<rect class="k-ai" x="${(f * sc).toFixed(1)}" y="8" width="${((e.months - f) * sc).toFixed(1)}" height="8"/>`
  if (e.aiAssisted) g += `<rect class="k-ai" x="${(e.aiAssisted.fromMonth * sc).toFixed(1)}" y="2" width="${(assistedMonths(e) * sc).toFixed(1)}" height="2"/>`
  return `<svg class="dur" viewBox="0 0 170 18" role="img" aria-label="${esc(fmtMonths(e.months, e.ongoing))}">${g}</svg>`
}

// ---- pages ----
const url = (p) => site.url + p
const contactLinks = [['LinkedIn', person.links.linkedin], ['GitHub', person.links.github]]
const agentLinks = ['/llms.txt', '/llms-full.txt', '/index.md', '/work.md', '/sitemap.xml']

const arcSection = `<section><h2>Career arc</h2>${arcSvg(900, 'arc-wide')}${arcSvg(400, 'arc-narrow')}</section>`
const servicesSection = `<section><h2>How I can help</h2><div class="grid3">${services.map((s) => `<div><h3>${esc(s.name)}</h3><p>${esc(s.summary)}</p></div>`).join('')}</div></section>`
const employmentSection = `<section><h2>Employment</h2>${employment
  .map((e) => `<div class="job"><h3>${esc(e.company)} <span class="mute mono">${esc(e.period)}</span></h3><div class="mute mono">${esc(e.title)}</div><p>${esc(e.summary)}</p></div>`)
  .join('')}</section>`
const engagementsSection = `<section><h2>Contract engagements</h2>
<p class="legend"><span class="k-contract-t">&#9632;</span> full-stack &nbsp; <span class="ai">&#9632;</span> AI engineering &nbsp; <span class="ai">&#9644;</span> thin line above = AI-assisted development. Bars share one scale (36 months = full).</p>
<table><thead><tr><th>Engagement</th><th>Role</th><th>Duration</th><th></th><th>AI</th><th>Stack</th></tr></thead><tbody>${engagements
  .map(
    (e) =>
      `<tr><td class="${e.aiEngineeringFromMonth != null ? 'ai' : 'em'}">${esc(e.label)}${e.startYear ? ` <span class="mute">${e.startYear}</span>` : ''}</td><td class="t">${esc(e.role)}</td><td>${durationBar(e)}</td><td class="t nw">${esc(fmtMonths(e.months, e.ongoing))}</td><td class="t ai">${esc(aiNote(e))}</td><td class="t">${esc(e.stack.join(', '))}</td></tr>`
  )
  .join('')}</tbody></table>
<div class="job-list">${engagements.map((e) => `<div class="job"><h3>${esc(e.label)}</h3><p>${esc(e.summary)}</p></div>`).join('')}</div></section>`

const footer = `<footer><div><div class="mute">contact</div>${contactLinks.map(([n, h]) => `<a href="${h}">${n}</a>`).join('<br>')}<br>${esc(person.location)}</div>
<div><div class="p">for agents</div>${agentLinks.map((a) => `<a href="${a}">${a}</a>`).join('<br>')}<div class="mute note">JSON-LD Person + ProfilePage embedded. AI crawlers allowed.</div></div></footer>`

const personLd = {
  '@type': 'Person',
  '@id': url('/#person'),
  name: person.name,
  url: url('/'),
  jobTitle: person.jobTitle,
  description: person.bio,
  homeLocation: { '@type': 'Place', name: person.location },
  knowsAbout: person.knowsAbout,
  sameAs: Object.values(person.links),
  makesOffer: services.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, description: s.summary, provider: { '@id': url('/#person') } } })),
}
const ld = (path, name) => ({
  '@context': 'https://schema.org',
  '@graph': [personLd, { '@type': 'ProfilePage', '@id': url(path), url: url(path), name, mainEntity: { '@id': url('/#person') }, dateModified: lastmod }],
})

const pages = [
  {
    path: '/',
    file: 'index.html',
    md: 'index.md',
    title: site.title,
    description: site.description,
    body: () => arcSection + servicesSection,
    markdown: () =>
      `# ${person.name}\n\n**${person.headline}.** ${person.subtitle}\n\n${person.bio}\n\n## Career arc\n\n${arc.map((a) => `- ${a.label} (${a.start.slice(0, 4)} to ${a.end === 'now' ? 'now' : a.end.slice(0, 4)}): ${a.note}`).join('\n')}\n\n## How I can help\n\n${services.map((s) => `- **${s.name}**: ${s.summary}`).join('\n')}\n\n## Contact\n\n${contactLinks.map(([n, h]) => `- [${n}](${h})`).join('\n')}\n- ${person.location}\n`,
  },
  {
    path: '/work/',
    file: 'work/index.html',
    md: 'work.md',
    title: `Work | ${person.name}, AI Engineer & Consultant`,
    description: `Employment and contract history of ${person.name}: from engineer to CTO to lead AI engineer, with the transition to AI-assisted and AI engineering work.`,
    body: () => employmentSection + engagementsSection,
    markdown: () =>
      `# Work | ${person.name}\n\n## Employment\n\n${employment.map((e) => `### ${e.company} (${e.period})\n${e.title}\n\n${e.summary}`).join('\n\n')}\n\n## Contract engagements\n\n${engagements
        .map((e) => `### ${e.label}${e.startYear ? ` (${e.startYear})` : ''}\n${e.role}, ${fmtMonths(e.months, e.ongoing)}${aiNote(e) ? `. ${aiNote(e)}` : ''}\n\n${e.summary}\n\nStack: ${e.stack.join(', ')}`)
        .join('\n\n')}\n`,
  },
]

const nav = (cur) => `<nav><a${cur === '/' ? ' class="on"' : ''} href="/">Home</a><a${cur === '/work/' ? ' class="on"' : ''} href="/work/">Work</a></nav>`

const render = (p) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${url(p.path)}">
<link rel="alternate" type="text/markdown" href="/${p.md}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="profile">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${url(p.path)}">
<meta name="twitter:card" content="summary">
<meta name="color-scheme" content="dark">
<link rel="stylesheet" href="/style.css">
<script type="application/ld+json">${JSON.stringify(ld(p.path, p.title))}</script>
</head>
<body>
<main>
<div class="mute prompt">robbdempsey.com <span class="p">$</span> cat ${p.md}</div>
<header><h1>${esc(person.name)}</h1><div class="ai">${esc(person.headline)}</div><div class="mute">${esc(person.subtitle)}</div>${nav(p.path)}</header>
<p class="bio">${esc(person.bio)}</p>
${p.body()}
${footer}
</main>
</body>
</html>
`

const css = `:root{--bg:#002b36;--bg2:#073642;--mute:#586e75;--body:#839496;--em:#93a1a1;--yellow:#b58900;--blue:#268bd2}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--body);font:17px/1.6 Georgia,"Iowan Old Style",serif}
main{max-width:900px;margin:0 auto;padding:32px 24px 80px}
a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}
h1,h2,h3{color:var(--em);font-weight:normal;margin:0}
h1{font-size:1.5rem;margin-top:1.2rem}h2{font-size:1.1rem;margin:3rem 0 .6rem}h3{font-size:1rem}
.mono,.prompt,nav,svg text,table,footer,.legend{font-family:ui-monospace,Menlo,monospace}
.prompt,header,nav,footer{font-size:14px}
.mute{color:var(--mute)}.ai{color:var(--yellow)}.em{color:var(--em)}.p{color:var(--yellow)}
nav{margin-top:.8rem}nav a{margin-right:1.2rem;color:var(--body)}nav a.on{color:var(--em);border-bottom:1px solid var(--yellow)}
.bio{font-size:1.05rem}
svg{width:100%;height:auto;display:block;overflow:visible}
svg text{font-size:11px;fill:var(--body)}svg .em{fill:var(--em)}svg .mute{fill:var(--mute)}svg .ai{fill:var(--yellow)}svg .tick{fill:#002b36;font-size:10px}
.rule{stroke:var(--bg2);stroke-width:1}
.k-employment{fill:var(--mute)}.k-contract{fill:var(--blue)}.k-ai{fill:var(--yellow)}.k-contract-t{color:var(--blue)}
.arc-narrow{display:none;max-width:480px}
@media(max-width:819px){.arc-wide{display:none}.arc-narrow{display:block}}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:1.5rem}@media(max-width:760px){.grid3{grid-template-columns:1fr}}
.grid3 p{font-size:.9rem;margin:.3rem 0}
.job .mono{font-size:.8rem}.job{margin:0 0 1.2rem}.job p{margin:.3rem 0}.job-list{margin-top:2rem}.job-list p{font-size:.9rem}
.legend{color:var(--mute);font-size:.8rem}
table{border-collapse:collapse;width:100%;font-size:.85rem;display:block;overflow-x:auto}
td,th{padding:.45rem .6rem .45rem 0;border-bottom:1px solid var(--bg2);text-align:left;vertical-align:middle}
th{color:var(--mute);font-weight:normal;font-size:.75rem}td.t{color:var(--mute);font-size:.78rem}td.nw{white-space:nowrap}
.dur{width:170px;height:18px;min-width:170px}
footer{margin-top:4rem;border-top:1px solid var(--bg2);padding-top:1.2rem;display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;font-size:13px}
footer .note{margin-top:.4rem}
`

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#002b36"/><text x="16" y="22" font-family="ui-monospace,Menlo,monospace" font-size="16" font-weight="700" text-anchor="middle" fill="#b58900">RD</text></svg>\n`

const llmsTxt = `# ${person.name}

> ${person.headline}. ${person.subtitle} ${person.location}.

${person.bio}

## Pages

- [Home](${url('/index.md')}): career arc and services
- [Work](${url('/work.md')}): employment and contract history, including the transition to AI engineering

## Optional

- [Full content in one file](${url('/llms-full.txt')})
- [LinkedIn](${person.links.linkedin})
- [GitHub](${person.links.github})
`

const robots = `User-agent: *
Allow: /

User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: CCBot
Allow: /

Sitemap: ${url('/sitemap.xml')}
`

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${url(p.path)}</loc><lastmod>${lastmod}</lastmod></url>`).join('\n')}
</urlset>
`

const notFound = render({ path: '/404', md: 'index.md', title: `Not found | ${person.name}`, description: 'Page not found.', body: () => '<section><h2>Not found</h2><p>That page does not exist. <a href="/">Go home</a>.</p></section>' }).replace('<link rel="canonical" href="https://robbdempsey.com/404">\n', '').replace('<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"')

// ---- write ----
rmSync(OUT, { recursive: true, force: true })
const write = (rel, content) => {
  const f = join(OUT, rel)
  mkdirSync(join(f, '..'), { recursive: true })
  writeFileSync(f, content)
}
for (const p of pages) {
  write(p.file, render(p))
  write(p.md, p.markdown())
}
write('style.css', css)
write('favicon.svg', favicon)
write('llms.txt', llmsTxt)
write('llms-full.txt', pages.map((p) => p.markdown()).join('\n---\n\n'))
write('robots.txt', robots)
write('sitemap.xml', sitemap)
write('404.html', notFound)

for (const f of ['index.html', 'work/index.html', 'index.md', 'work.md', 'llms.txt', 'llms-full.txt', 'robots.txt', 'sitemap.xml', 'style.css', '404.html']) {
  if (!existsSync(join(OUT, f))) throw new Error(`missing output: ${f}`)
}
console.log(`built ${pages.length} pages to out/`)
