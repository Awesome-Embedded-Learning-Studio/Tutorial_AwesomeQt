import { exec } from 'child_process'
import {
  cpSync, mkdirSync, rmSync, writeFileSync,
  readdirSync, readFileSync, existsSync,
  symlinkSync, statSync,
} from 'fs'
import { join, resolve, relative, basename, dirname } from 'path'
import { createHash } from 'crypto'
import { pathToFileURL } from 'node:url'
import MiniSearch from 'minisearch'

// ── CLI Flags ───────────────────────────────────────────────

const FORCE_REBUILD = process.argv.includes('--force') || process.argv.includes('--clean')
const CONCURRENCY = parseInt(process.env.BUILD_CONCURRENCY || '4', 10)

// ── Configuration ───────────────────────────────────────────

interface Volume {
  name: string
  srcDir: string
  urlPrefix: string
}

const VOLUMES: Volume[] = [
  { name: 'gui', srcDir: 'gui', urlPrefix: '/gui' },
  { name: 'journey', srcDir: 'journey', urlPrefix: '/journey' },
  { name: 'develop', srcDir: 'develop', urlPrefix: '/develop' },
  { name: 'new-beginner-01-base', srcDir: 'beginner/01-qtbase', urlPrefix: '/beginner/01-qtbase' },
  { name: 'new-beginner-02-gui', srcDir: 'beginner/02-qtgui', urlPrefix: '/beginner/02-qtgui' },
  { name: 'new-beginner-03-widgets', srcDir: 'beginner/03-qtwidgets', urlPrefix: '/beginner/03-qtwidgets' },
  { name: 'new-beginner-04-network', srcDir: 'beginner/04-qtnetwork', urlPrefix: '/beginner/04-qtnetwork' },
  { name: 'new-beginner-05-other', srcDir: 'beginner/05-other-modules', urlPrefix: '/beginner/05-other-modules' },
  { name: 'new-beginner-06-qml', srcDir: 'beginner/06-qml', urlPrefix: '/beginner/06-qml' },
  { name: 'new-expert', srcDir: 'expert', urlPrefix: '/expert' },
  { name: 'cheatsheet', srcDir: 'cheatsheet', urlPrefix: '/cheatsheet' },
  // 旧版教程归档在 tutorial/legacy/ 下：原样保留、停止维护，只改路径不改内容。
  // 卷名不变，缓存目录沿用；目录哈希变了，首次构建会全量重建一次。
  { name: 'beginner-00-env', srcDir: 'legacy/beginner/00-environment-setup', urlPrefix: '/legacy/beginner/00-environment-setup' },
  { name: 'beginner-01-base', srcDir: 'legacy/beginner/01-qtbase', urlPrefix: '/legacy/beginner/01-qtbase' },
  { name: 'beginner-02-gui', srcDir: 'legacy/beginner/02-qtgui', urlPrefix: '/legacy/beginner/02-qtgui' },
  { name: 'beginner-03-widgets', srcDir: 'legacy/beginner/03-qtwidgets', urlPrefix: '/legacy/beginner/03-qtwidgets' },
  { name: 'beginner-04-network', srcDir: 'legacy/beginner/04-qtnetwork', urlPrefix: '/legacy/beginner/04-qtnetwork' },
  { name: 'beginner-05-other', srcDir: 'legacy/beginner/05-other-modules', urlPrefix: '/legacy/beginner/05-other-modules' },
  { name: 'beginner-06-qml', srcDir: 'legacy/beginner/06-qml', urlPrefix: '/legacy/beginner/06-qml' },
  { name: 'engineering-instances', srcDir: 'legacy/engineering/instances', urlPrefix: '/legacy/engineering/instances' },
  { name: 'advanced', srcDir: 'legacy/advanced', urlPrefix: '/legacy/advanced' },
  { name: 'expert', srcDir: 'legacy/expert', urlPrefix: '/legacy/expert' },
]

const PROJECT_ROOT = resolve(import.meta.dirname, '..')
const SITE_DIR = join(PROJECT_ROOT, 'site')
const MAIN_VP = join(SITE_DIR, '.vitepress')
const BUILD_TMP = join(MAIN_VP, '.build-tmp')
const CACHE_DIR = join(MAIN_VP, '.build-cache')
const MANIFEST_PATH = join(CACHE_DIR, 'manifest.json')
const DIST_FINAL = join(MAIN_VP, 'dist')
const DOCUMENTS = join(PROJECT_ROOT, 'tutorial')

// ── Logging ─────────────────────────────────────────────────

function ts(): string {
  return new Date().toISOString().substring(11, 19)
}

function log(msg: string) { console.log(`[${ts()}] ${msg}`) }
function logStep(msg: string) {
  console.log(`\n[${ts()}] ${'═'.repeat(60)}`)
  log(`  ${msg}`)
  console.log(`[${ts()}] ${'═'.repeat(60)}`)
}

function memMB(): string {
  const m = process.memoryUsage()
  return `RSS=${(m.rss / 1024 / 1024).toFixed(0)}MB Heap=${(m.heapUsed / 1024 / 1024).toFixed(0)}/${(m.heapTotal / 1024 / 1024).toFixed(0)}MB`
}

// ── Helpers ─────────────────────────────────────────────────

function ensureClean(dir: string) {
  if (existsSync(dir)) rmSync(dir, { recursive: true })
  mkdirSync(dir, { recursive: true })
}

function symlinkDir(target: string, link: string) {
  if (existsSync(link)) rmSync(link, { recursive: true })
  symlinkSync(target, link, 'dir')
}

function countMdFiles(dir: string): number {
  let count = 0
  try {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue
      const full = join(dir, e.name)
      if (e.isDirectory()) count += countMdFiles(full)
      else if (e.name.endsWith('.md')) count++
    }
  } catch { /* ignore */ }
  return count
}

function hashDir(dir: string): string {
  const h = createHash('sha256')
  function walk(d: string) {
    try {
      const entries = readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
      for (const e of entries) {
        if (e.name.startsWith('.')) continue
        const full = join(d, e.name)
        if (e.isDirectory()) { walk(full); continue }
        const s = statSync(full)
        h.update(`${relative(dir, full)}:${s.size}:${s.mtimeMs}\n`)
      }
    } catch { /* ignore */ }
  }
  walk(dir)
  return h.digest('hex').substring(0, 16)
}

// 主题/配置共享哈希：theme/ 与 config/ 任一文件变动 → 所有 per-volume 缓存失效。
// per-volume cacheKey 默认只哈希 docs 目录；改主题/CSS/head/nav/sidebar 后若不并入此哈希，
// 缓存不失效、会输出旧皮（曾踩坑：改 custom.css 后 8/10 卷仍挂旧 CSS，须 --force 才全量重建）。
const SHARED_HASH = hashDir(join(MAIN_VP, 'theme')) + hashDir(join(MAIN_VP, 'config'))

// ── Manifest ────────────────────────────────────────────────

interface ManifestEntry { hash: string; timestamp: string }
type Manifest = Record<string, ManifestEntry>

function readManifest(): Manifest {
  if (FORCE_REBUILD) {
    log('  --force: discarding build cache')
    if (existsSync(CACHE_DIR)) rmSync(CACHE_DIR, { recursive: true })
    return {}
  }
  if (!existsSync(MANIFEST_PATH)) return {}
  try { return JSON.parse(readFileSync(MANIFEST_PATH, 'utf-8')) } catch { return {} }
}

function writeManifest(manifest: Manifest) {
  mkdirSync(CACHE_DIR, { recursive: true })
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2))
}

// ── Config Generators ───────────────────────────────────────

// 各卷直达页面也需要渲染导航和目录，避免客户端接管时与静态 HTML 不一致。
function generateConfig(absSiteDir: string, absSrcDir: string, output: string): string {
  const relSrc = relative(absSiteDir, absSrcDir)
  const relOut = relative(absSiteDir, join(BUILD_TMP, 'output', output))
  const vpDir = join(absSiteDir, '.vitepress')
  const relNav = relative(vpDir, join(MAIN_VP, 'config', 'nav')).replace(/\\/g, '/')
  const relSidebar = relative(vpDir, join(MAIN_VP, 'config', 'sidebar')).replace(/\\/g, '/')
  const relShared = relative(vpDir, join(MAIN_VP, 'config', 'shared')).replace(/\\/g, '/')

  return `import { defineConfig } from 'vitepress'
import { navZh } from '${relNav}'
import { buildSidebar } from '${relSidebar}'
import { sharedBase, sharedMarkdown, sharedThemeBase } from '${relShared}'

export default defineConfig({
  srcDir: '${relSrc.replace(/\\/g, '/')}',
  outDir: '${relOut.replace(/\\/g, '/')}',
  ignoreDeadLinks: true,
  ...sharedBase,
  markdown: sharedMarkdown,
  themeConfig: { ...sharedThemeBase, nav: navZh, sidebar: buildSidebar() },
})
`
}

// ── Build Tasks ─────────────────────────────────────────────

interface BuildTask {
  id: string
  vol: Volume
  cacheKey: string
  cached: boolean
}

function prepareTask(vol: Volume, manifest: Manifest): BuildTask {
  const volDocDir = join(DOCUMENTS, vol.srcDir)
  const docsHash = existsSync(volDocDir) ? hashDir(volDocDir) : ''
  const cacheKey = docsHash + '|' + SHARED_HASH
  const prev = manifest[vol.name]
  const cached = !FORCE_REBUILD && prev && prev.hash === cacheKey && existsSync(join(CACHE_DIR, 'output', vol.name))
  return { id: vol.name, vol, cacheKey, cached }
}

function execAsync(cmd: string, opts?: { cwd?: string }): Promise<void> {
  return new Promise((resolve, reject) => {
    exec(cmd, { cwd: opts?.cwd ?? PROJECT_ROOT }, (err, stdout, stderr) => {
      if (stdout) process.stdout.write(stdout)
      if (stderr) process.stderr.write(stderr)
      if (err) reject(err)
      else resolve()
    })
  })
}

async function buildVolume(task: BuildTask): Promise<string> {
  const { id, vol } = task
  const volDocDir = join(DOCUMENTS, vol.srcDir)
  const volSrcDir = join(BUILD_TMP, `src-${id}`)
  const tmpSite = join(BUILD_TMP, `site-${id}`)
  const volOutput = join(BUILD_TMP, 'output', id)
  const cachedOutput = join(CACHE_DIR, 'output', id)

  if (task.cached) {
    log(`  ${id}: ✓ cached (unchanged)`)
    mkdirSync(volOutput, { recursive: true })
    cpSync(cachedOutput, volOutput, { recursive: true })
    return volOutput
  }

  const mdCount = countMdFiles(volDocDir)
  log(`  ${id}: building ${mdCount} files...`)

  // Preserve directory structure so VitePress outputs to the correct URL path
  // e.g. beginner/03-qtwidgets/*.md stays under beginner/03-qtwidgets/ in output
  mkdirSync(join(volSrcDir, ...vol.srcDir.split('/')), { recursive: true })
  if (existsSync(volDocDir)) {
    cpSync(volDocDir, join(volSrcDir, ...vol.srcDir.split('/')), { recursive: true })
  }

  mkdirSync(join(tmpSite, '.vitepress'), { recursive: true })
  writeFileSync(join(tmpSite, '.vitepress', 'config.ts'), generateConfig(tmpSite, volSrcDir, vol.name))
  symlinkDir(join(MAIN_VP, 'theme'), join(tmpSite, '.vitepress', 'theme'))
  symlinkDir(join(MAIN_VP, 'plugins'), join(tmpSite, '.vitepress', 'plugins'))
  symlinkDir(join(MAIN_VP, 'public'), join(tmpSite, '.vitepress', 'public'))

  const t0 = Date.now()
  await execAsync(`pnpm exec vitepress build ${relative(PROJECT_ROOT, tmpSite)}`)
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1)

  if (!existsSync(volOutput)) throw new Error(`${id}: output dir not found after build`)
  log(`  ${id}: ✓ built in ${elapsed}s (${mdCount} files, ${memMB()})`)

  mkdirSync(join(CACHE_DIR, 'output'), { recursive: true })
  if (existsSync(cachedOutput)) rmSync(cachedOutput, { recursive: true })
  cpSync(volOutput, cachedOutput, { recursive: true })

  return volOutput
}

async function runParallel<T>(tasks: T[], fn: (t: T) => Promise<void>, limit: number): Promise<void> {
  let idx = 0
  const workers: Promise<void>[] = []
  for (let i = 0; i < Math.min(limit, tasks.length); i++) {
    workers.push((async () => {
      while (idx < tasks.length) {
        const task = tasks[idx++]
        if (task) await fn(task)
      }
    })())
  }
  await Promise.all(workers)
}

// ── Cross-Volume Data Unification ────────────────────────────

function unifyCrossVolumeData(distDir: string) {
  logStep('Step 3.5/4: Unifying cross-volume hash maps & site data')

  const htmlFiles: string[] = []
  function walk(d: string) {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name)
      if (e.isDirectory()) walk(full)
      else if (e.name.endsWith('.html')) htmlFiles.push(full)
    }
  }
  walk(distDir)
  log(`  Found ${htmlFiles.length} HTML files`)

  const mergedHashMap: Record<string, string> = {}
  let rootSiteDataExpr = ''

  for (const f of htmlFiles) {
    const c = readFileSync(f, 'utf-8')

    const hmMatch = c.match(/__VP_HASH_MAP__\s*=\s*JSON\.parse\("(.+?)"\)/)
    if (hmMatch) {
      try {
        const mapObj: Record<string, string> = JSON.parse(new Function(`return "${hmMatch[1]}"`)())
        Object.assign(mergedHashMap, mapObj)
      } catch { /* skip */ }
    }

    if (f === join(distDir, 'index.html')) {
      const sdMatch = c.match(/__VP_SITE_DATA__\s*=\s*JSON\.parse\("(.+?)"\)/)
      if (sdMatch) rootSiteDataExpr = sdMatch[1]
    }
  }

  log(`  Merged hash map: ${Object.keys(mergedHashMap).length} entries`)
  log(`  Root site data: ${rootSiteDataExpr ? 'found' : 'MISSING'}`)

  const hmJsLiteral = JSON.stringify(JSON.stringify(mergedHashMap))

  let patched = 0
  for (const f of htmlFiles) {
    let c = readFileSync(f, 'utf-8')
    let changed = false

    const hmReplace = c.replace(
      /__VP_HASH_MAP__\s*=\s*JSON\.parse\(".+?"\)/,
      `__VP_HASH_MAP__=JSON.parse(${hmJsLiteral})`
    )
    if (hmReplace !== c) { c = hmReplace; changed = true }

    if (rootSiteDataExpr && f !== join(distDir, 'index.html')) {
      const sdReplace = c.replace(
        /__VP_SITE_DATA__\s*=\s*JSON\.parse\(".+?"\)/,
        `__VP_SITE_DATA__=JSON.parse("${rootSiteDataExpr}")`
      )
      if (sdReplace !== c) { c = sdReplace; changed = true }
    }

    if (changed) {
      writeFileSync(f, c)
      patched++
    }
  }
  log(`  Patched ${patched} files with unified data`)
}

// ── Search Index Merge ──────────────────────────────────────

interface SearchDoc {
  /** 页内锚点网址，如 /Tutorial_AwesomeQt/legacy/advanced/01-qtbase/foo#小节标题 */
  id: string
  title: string
  titles: string[]
  text: string
}

interface SerializedMiniSearch {
  documentIds?: Record<string, string>
  storedFields?: Record<string, Record<string, unknown>>
}

type MiniSearchOptions = ConstructorParameters<typeof MiniSearch>[0]

let searchIndexSeq = 0

// 读一个分卷的本地搜索索引，还原成建索引用的文档。
// 索引文件是 VitePress 的 localSearchPlugin 生成的 ES 模块，default 导出就是索引的 JSON 字符串。
// 不用正则去抠字面量：VitePress 1.6.x 写的是多行模板字符串，更早的版本压成一行，格式随版本变。
// 这里把它当模块 import 进来取 default，转义交给运行时，和浏览器加载它时的行为一致。
// 先拷成 .mjs 再导入，保证不受外层 package.json 里 type 的影响。
async function extractSearchDocs(indexPath: string): Promise<SearchDoc[]> {
  const tmpFile = join(BUILD_TMP, `search-index-${searchIndexSeq++}.mjs`)
  cpSync(indexPath, tmpFile)
  let data: SerializedMiniSearch
  try {
    const mod: { default: unknown } = await import(pathToFileURL(tmpFile).href)
    data = JSON.parse(String(mod.default)) as SerializedMiniSearch
  } catch (err) {
    log(`  ⚠ Could not parse: ${relative(PROJECT_ROOT, indexPath)} (${err instanceof Error ? err.message : err})`)
    return []
  }
  const docs: SearchDoc[] = []
  for (const [idStr, url] of Object.entries(data.documentIds ?? {})) {
    const fields = data.storedFields?.[idStr]
    if (!fields) continue
    docs.push({
      id: url,
      title: String(fields.title ?? ''),
      titles: Array.isArray(fields.titles) ? fields.titles.map(String) : [],
      text: String(fields.text ?? ''),
    })
  }
  return docs
}

// 建索引时的选项要跟 VitePress 给每个卷建索引时用的一致，不然查询端的分词对不上索引里的词。
// VitePress 的写法是 new MiniSearch({ fields, storeFields, ...miniSearch.options })，
// 其中 miniSearch.options 来自 config/shared.ts，这里取同一份，只把 storeFields 固定成不存正文。
async function buildSearchIndexJs(docs: SearchDoc[]): Promise<string> {
  const { sharedThemeBase } = await import(pathToFileURL(join(MAIN_VP, 'config', 'shared.ts')).href)
  const miniSearchOptions = sharedThemeBase.search.options.miniSearch?.options ?? {}
  const options: MiniSearchOptions = { fields: ['title', 'titles', 'text'], ...miniSearchOptions }
  options.storeFields = ['title', 'titles']
  const ms = new MiniSearch<SearchDoc>(options)
  ms.addAll(docs)
  const json = JSON.stringify(ms.toJSON())
  return `const e=${JSON.stringify(json)};export{e as default};`
}

function findAllSearchIndexFiles(dir: string): string[] {
  const result: string[] = []
  const chunksDir = join(dir, 'assets', 'chunks')
  if (!existsSync(chunksDir)) return result
  for (const f of readdirSync(chunksDir)) {
    if (/^@localSearchIndexroot\.[^.]+\.js$/.test(f)) {
      result.push(join(chunksDir, f))
    }
  }
  return result
}

async function mergeSearchIndexes(outputDirs: string[], finalDist: string) {
  logStep('Step 3/4: Merging search indexes')

  const allDocs: SearchDoc[] = []
  for (const dir of outputDirs) {
    const chunksDir = join(dir, 'assets', 'chunks')
    if (!existsSync(chunksDir)) continue
    for (const f of readdirSync(chunksDir)) {
      if (!/^@localSearchIndexroot\.[^.]+\.js$/.test(f)) continue
      const docs = await extractSearchDocs(join(chunksDir, f))
      log(`  ${relative(PROJECT_ROOT, dir)}: ${docs.length} docs`)
      allDocs.push(...docs)
    }
  }

  if (allDocs.length === 0) { log('  No search docs found, skipping'); return }

  const seen = new Set<string>()
  const uniqueDocs = allDocs.filter(d => {
    if (seen.has(d.id)) return false
    seen.add(d.id)
    return true
  })
  log(`  Merging ${uniqueDocs.length} unique docs (dropped ${allDocs.length - uniqueDocs.length} duplicates)...`)

  const js = await buildSearchIndexJs(uniqueDocs)
  const allTargets = findAllSearchIndexFiles(finalDist)
  if (allTargets.length === 0) { log('  ⚠ No target index files in final dist!'); return }

  // 每个卷的页面引用的是自己那一卷的索引文件名，所以只留一份完整的，其余改成转发，
  // 全站任意页面打开搜索时加载到的都是同一份完整索引。
  writeFileSync(allTargets[0], js)
  const canonicalName = basename(allTargets[0])
  const stub = `export{default}from"./${canonicalName}";`
  for (let i = 1; i < allTargets.length; i++) {
    writeFileSync(allTargets[i], stub)
  }
  const canonicalMB = (Buffer.byteLength(js, 'utf-8') / 1024 / 1024).toFixed(2)
  log(`  ✓ 1 canonical + ${allTargets.length - 1} stubs (canonical ${canonicalMB} MB)`)
}

// ── Sitemap ────────────────────────────────────────────────
// 多卷构建下 VitePress 内置 sitemap 会按卷碎片（11 份各覆盖一卷），所以扫 dist 全部 .html
// 自己生成一份完整的 sitemap.xml。cleanUrls：index.html → 目录、foo.html → foo。
function generateSitemap(distDir: string) {
  const SITE = 'https://awesome-embedded-learning-studio.github.io'
  const BASE = '/Tutorial_AwesomeQt/'
  const htmlFiles: string[] = []
  function walk(d: string) {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name)
      if (e.isDirectory()) walk(full)
      else if (e.name.endsWith('.html') && e.name !== '404.html') htmlFiles.push(full)
    }
  }
  walk(distDir)
  const urls = htmlFiles.map(f => {
    let rel = relative(distDir, f).replace(/\\/g, '/')
    if (rel === 'index.html') rel = ''
    else if (rel.endsWith('/index.html')) rel = rel.slice(0, -'index.html'.length)
    else rel = rel.replace(/\.html$/, '')
    return `${SITE}${BASE}${rel}`
  }).sort()
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n') + '\n' +
    '</urlset>\n'
  writeFileSync(join(distDir, 'sitemap.xml'), xml)
  log(`  sitemap.xml generated: ${urls.length} URLs`)
}

// ── Main ────────────────────────────────────────────────────

async function main() {
  logStep('Split Build — VitePress per-volume build')
  log(`  Project:     ${PROJECT_ROOT}`)
  log(`  Concurrency: ${CONCURRENCY}`)
  log(`  Force:       ${FORCE_REBUILD}`)
  log(`  Memory:      ${memMB()}`)
  const start = Date.now()

  ensureClean(BUILD_TMP)
  ensureClean(DIST_FINAL)
  mkdirSync(join(BUILD_TMP, 'output'), { recursive: true })

  const manifest = readManifest()

  // ── Step 1: Build root ──────────────────────────────────
  logStep('Step 1/4: Building root site (index pages)')

  const rootSrcDir = join(BUILD_TMP, 'root-src')
  mkdirSync(rootSrcDir, { recursive: true })
  // 没有独立分卷的路线页随首页构建。
  for (const f of ['index.md', 'meta/roadmap.md', 'beginner/roadmap.md']) {
    const s = join(DOCUMENTS, f)
    if (existsSync(s)) cpSync(s, join(rootSrcDir, f))
  }
  // Copy layer index pages（新版 beginner/expert/journey 入口页 + 旧版 legacy 各层入口页，路径与 VOLUMES 的前缀一致）
  for (const layer of ['beginner', 'expert', 'journey', 'legacy', 'legacy/beginner', 'legacy/engineering', 'legacy/advanced', 'legacy/expert']) {
    const s = join(DOCUMENTS, `${layer}/index.md`)
    if (existsSync(s)) {
      mkdirSync(join(rootSrcDir, layer), { recursive: true })
      cpSync(s, join(rootSrcDir, layer, 'index.md'))
    }
  }

  // 拷公共静态资源（favicon 等）。VitePress 的 public 目录是 <srcDir>/public；多卷构建里
  // 根构建的 srcDir=rootSrcDir，把 tutorial/public 复制进来，根产物就带上 favicon，合并进 dist
  // 后全站可访问 /Tutorial_AwesomeQt/favicon.ico（dev 与 build:single 则原生认 tutorial/public）。
  const publicSrc = join(DOCUMENTS, 'public')
  if (existsSync(publicSrc)) {
    cpSync(publicSrc, join(rootSrcDir, 'public'), { recursive: true })
  }

  const rootTmpSite = join(BUILD_TMP, 'site-root')
  mkdirSync(join(rootTmpSite, '.vitepress'), { recursive: true })
  writeFileSync(join(rootTmpSite, '.vitepress', 'config.ts'), generateConfig(rootTmpSite, rootSrcDir, 'root'))
  symlinkDir(join(MAIN_VP, 'theme'), join(rootTmpSite, '.vitepress', 'theme'))
  symlinkDir(join(MAIN_VP, 'plugins'), join(rootTmpSite, '.vitepress', 'plugins'))
  symlinkDir(join(MAIN_VP, 'public'), join(rootTmpSite, '.vitepress', 'public'))

  const rootT0 = Date.now()
  await execAsync('pnpm exec vitepress build .', { cwd: rootTmpSite })
  const rootOutput = join(BUILD_TMP, 'output', 'root')
  if (existsSync(rootOutput)) cpSync(rootOutput, DIST_FINAL, { recursive: true })
  log(`  Root: ${((Date.now() - rootT0) / 1000).toFixed(1)}s`)

  // ── Step 2: Build volumes in parallel ────────────────────
  logStep('Step 2/4: Building volumes (parallel)')

  const tasks: BuildTask[] = []
  for (const vol of VOLUMES) {
    const volDocDir = join(DOCUMENTS, vol.srcDir)
    if (!existsSync(volDocDir)) continue
    if (countMdFiles(volDocDir) === 0) continue
    tasks.push(prepareTask(vol, manifest))
  }

  const cachedCount = tasks.filter(t => t.cached).length
  const buildCount = tasks.length - cachedCount
  log(`  Tasks: ${tasks.length} total, ${cachedCount} cached, ${buildCount} to build`)
  log(`  Concurrency: ${CONCURRENCY}\n`)

  const outputDirs: string[] = [rootOutput]
  const newManifest: Manifest = {}

  await runParallel(tasks, async (task) => {
    const volOutput = await buildVolume(task)
    outputDirs.push(volOutput)
    cpSync(volOutput, DIST_FINAL, { recursive: true })
    newManifest[task.id] = { hash: task.cacheKey, timestamp: new Date().toISOString() }
  }, CONCURRENCY)

  // ── Step 3: Merge search indexes ────────────────────────
  await mergeSearchIndexes(outputDirs, DIST_FINAL)

  // ── Step 3.5: Unify hash maps and site data ─────────────
  unifyCrossVolumeData(DIST_FINAL)

  // ── Step 3.6: Generate sitemap (多卷合并后统一生成) ─────
  generateSitemap(DIST_FINAL)

  // 旧书签用相对地址跳转，保留部署前缀。跳转页不加入站点地图或搜索索引。
  const redirects = {
    'beginner/00-environment-setup/index.html': '../../develop/',
    'beginner/00-environment-setup/00-qt6-install.html': '../../develop/01-install-qt',
    'beginner/00-environment-setup/01-ide-setup.html': '../../develop/05-ide-setup',
    'beginner/00-environment-setup/02-cmake-first-project.html': '../../develop/02-cmake-first-project',
    'gui/01-first-window/01-install-qt.html': '../../develop/01-install-qt',
    'develop/install-qt.html': '01-install-qt',
    'develop/cmake-first-project.html': '02-cmake-first-project',
    'develop/ide-setup.html': '05-ide-setup',
    'develop/03-ide-setup.html': '05-ide-setup',
    'gui/01-first-window/01-first-window-with-cmake.html': '../../develop/02-cmake-first-project',
    'gui/01-first-window/02-debug-in-qt-creator.html': '../../develop/04-debug-in-qt-creator',
    'gui/01-first-window/02-first-window-with-cmake.html': '../../develop/02-cmake-first-project',
    'gui/01-first-window/03-debug-in-qt-creator.html': '../../develop/04-debug-in-qt-creator',
    'gui/01-first-window/03-preview-and-font-size.html': '01-preview-and-font-size',
    'gui/01-first-window/04-first-signal-slot.html': '02-first-signal-slot',
    'gui/01-first-window/05-increase-button-and-logs.html': '03-increase-button-and-logs',
    'gui/01-first-window/06-redesign-in-designer.html': '04-redesign-in-designer',
    'gui/01-first-window/07-from-compile-error-to-docs.html': '05-from-compile-error-to-docs',
    'gui/01-first-window/08-objects-in-debugger.html': '06-objects-in-debugger',
    'gui/01-first-window/04-preview-and-font-size.html': '01-preview-and-font-size',
    'gui/01-first-window/05-first-signal-slot.html': '02-first-signal-slot',
    'gui/01-first-window/06-increase-button-and-logs.html': '03-increase-button-and-logs',
    'gui/01-first-window/07-redesign-in-designer.html': '04-redesign-in-designer',
    'gui/01-first-window/08-from-compile-error-to-docs.html': '05-from-compile-error-to-docs',
    'gui/01-first-window/09-objects-in-debugger.html': '06-objects-in-debugger',
  }
  for (const [oldPage, target] of Object.entries(redirects)) {
    const output = join(DIST_FINAL, oldPage)
    mkdirSync(dirname(output), { recursive: true })
    writeFileSync(output, `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta http-equiv="refresh" content="0;url=${target}">
<title>Qt 开发环境与工具</title><a href="${target}">打开新页面</a></html>`)
  }

  // ── Step 4: Finalize ────────────────────────────────────
  logStep('Step 4/4: Finalizing')
  rmSync(BUILD_TMP, { recursive: true })
  writeManifest(newManifest)

  let outputFiles = 0
  function countFiles(d: string) { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) countFiles(join(d, e.name)); else outputFiles++ } }
  countFiles(DIST_FINAL)

  const elapsed = ((Date.now() - start) / 1000).toFixed(1)
  log(`\n  ═══ Build Summary ═══`)
  log(`  Status:   ✓ SUCCESS`)
  log(`  Time:     ${elapsed}s (${cachedCount} cached, ${buildCount} built)`)
  log(`  Output:   ${relative(PROJECT_ROOT, DIST_FINAL)} (${outputFiles} files)`)
  log(`  Memory:   ${memMB()}`)
  log(`  Tip:      Use --force for full rebuild, BUILD_CONCURRENCY=N to adjust parallelism`)
}

main().catch((err) => {
  log('\n  BUILD FAILED')
  console.error(err)
  process.exit(1)
})
