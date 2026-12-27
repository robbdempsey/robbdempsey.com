// Verifies the built site in out/. Node built-ins only. Run after: node build.mjs
// Contract: the files search engines and agents read exist, are non-empty, and every internal link resolves.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const OUT = join(new URL('.', import.meta.url).pathname, '..', 'out')
const ORIGIN = 'https://robbdempsey.com'
const errors = []
const fail = (msg) => errors.push(msg)

const required = ['index.html', 'index.md', 'work/index.html', 'work.md', 'llms.txt', 'llms-full.txt', 'robots.txt', 'sitemap.xml', 'style.css', '404.html']
for (const f of required) {
  const p = join(OUT, f)
  if (!existsSync(p)) fail(`missing: ${f}`)
  else if (statSync(p).size === 0) fail(`empty: ${f}`)
}

// Maps an internal path (/, /work/, /llms.txt) to the file that serves it.
const resolves = (path) => {
  const clean = path.split('#')[0].split('?')[0]
  if (clean === '') return true
  const rel = clean.replace(/^\//, '')
  const candidates = clean.endsWith('/') ? [join(rel, 'index.html')] : [rel, join(rel, 'index.html')]
  return candidates.some((c) => existsSync(join(OUT, c)) && statSync(join(OUT, c)).isFile())
}

const internal = (url) => {
  if (url.startsWith(ORIGIN)) return url.slice(ORIGIN.length) || '/'
  if (url.startsWith('/') && !url.startsWith('//')) return url
  return null
}

const check = (source, url) => {
  const path = internal(url)
  if (path !== null && !resolves(path)) fail(`${source}: broken link ${url}`)
}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))

if (existsSync(OUT)) {
  for (const file of walk(OUT).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(file, 'utf8')
    const name = file.slice(OUT.length + 1)
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) check(name, m[1])
    if (name !== '404.html' && !/<link rel="canonical" href="[^"]+"/.test(html)) fail(`${name}: no canonical link`)
    if (!/<meta name="description" content="[^"]+"/.test(html)) fail(`${name}: no meta description`)
    if (!/application\/ld\+json/.test(html) && name === 'index.html') fail(`${name}: no JSON-LD`)
  }

  for (const f of ['sitemap.xml', 'llms.txt', 'llms-full.txt', 'robots.txt']) {
    const p = join(OUT, f)
    if (!existsSync(p)) continue
    const text = readFileSync(p, 'utf8')
    const urls =
      f === 'sitemap.xml'
        ? [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
        : [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1])
    if (f === 'sitemap.xml' && urls.length === 0) fail('sitemap.xml: no <loc> entries')
    for (const u of urls) check(f, u)
    if (f === 'robots.txt' && !/^Sitemap:\s*\S+/m.test(text)) fail('robots.txt: no Sitemap line')
  }
}

if (errors.length) {
  console.error(`verify failed (${errors.length}):\n- ${errors.join('\n- ')}`)
  process.exit(1)
}
console.log('verify ok')
