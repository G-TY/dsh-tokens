/**
 * dsh-tokens — a token vault for DeepSeek Harness.
 *
 * Values live in DSH's credential store (never in this plugin's file). The
 * plugin only keeps an *index* of references with human metadata, so other
 * sessions can discover what exists. Two consumers read the same index:
 *
 *   - the sidebar panel, through this Host route, and
 *   - the `token_vault` tool + system-prompt section, through the Host service.
 *
 * That single-index design is deliberate: a token added in the panel is
 * immediately readable by any agent session, and an agent never needs a
 * separate "remember this token" path.
 */
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const name = 'dsh-tokens'

/** `webServer` is optional: profiles without the web GUI still get the tool. */
export const inject = []

const ROUTE = '/dsh-tokens/api'
const INDEX_VERSION = 1
const MAX_BODY_BYTES = 64 * 1024
const VALUE_MAX = 16 * 1024
const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/

/** First-run seeds: adopt tokens that already exist, without copying them. */
const SEEDS = [
  {
    ref: 'GITHUB_TOKEN',
    name: 'GitHub',
    provider: 'GitHub',
    note: '手动写入的全局 GitHub token（gh 与 REST 通用）',
  },
  {
    ref: 'DSH_GITHUB_TOKEN',
    name: 'GitHub（面板登录）',
    provider: 'GitHub',
    note: 'dsh-github 面板 Device Flow 登录生成的 OAuth token',
  },
]

function dshHome() {
  const home = process.env.DSH_HOME
  return home && home !== '' ? home : path.join(os.homedir(), '.dsh')
}

function indexFile() {
  return path.join(dshHome(), 'dsh-tokens.json')
}

function nowIso() {
  return new Date().toISOString()
}

function messageOf(error) {
  if (!error) return '未知错误'
  return String(error.message || error)
}

function httpError(message, code) {
  const error = new Error(message)
  error.code = code
  return error
}

function reply(res, status, payload) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(payload))
}

/** The page talks to us same-origin; token values must not be reachable elsewhere. */
function trustedRequest(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  const origin = req.headers.origin
  const host = req.headers.host
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return false
    } catch {
      return false
    }
  }
  return true
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('request body is too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** One-line human text: trim, collapse whitespace, cap the length. */
function cleanText(value, fallback, max) {
  if (typeof value !== 'string') return fallback
  const text = value.replace(/\s+/g, ' ').trim()
  return text === '' ? fallback : text.slice(0, max)
}

/** New value when the caller gave one, otherwise keep what the entry already has. */
function metaOr(value, fallback) {
  if (typeof value === 'string' && value.trim() !== '') return value
  return typeof fallback === 'string' ? fallback : ''
}

function normalizeIndex(input) {
  const source = input && typeof input === 'object' ? input : {}
  const tokens = []
  const seen = new Set()
  const raw = Array.isArray(source.tokens) ? source.tokens : []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const ref = typeof item.ref === 'string' ? item.ref.trim() : ''
    if (!REF_PATTERN.test(ref) || seen.has(ref)) continue
    seen.add(ref)
    const createdAt = typeof item.createdAt === 'string' && item.createdAt !== '' ? item.createdAt : nowIso()
    tokens.push({
      ref,
      name: cleanText(item.name, ref, 80),
      provider: cleanText(item.provider, '', 40),
      note: cleanText(item.note, '', 300),
      createdAt,
      updatedAt: typeof item.updatedAt === 'string' && item.updatedAt !== '' ? item.updatedAt : createdAt,
    })
  }
  tokens.sort((a, b) => (a.createdAt === b.createdAt ? a.ref.localeCompare(b.ref) : a.createdAt < b.createdAt ? -1 : 1))
  return { version: INDEX_VERSION, seeded: source.seeded === true, tokens }
}

class Vault {
  constructor(ctx) {
    this.ctx = ctx
    this.file = indexFile()
    this.state = { version: INDEX_VERSION, seeded: false, tokens: [] }
    this.loading = null
  }

  /** The credential store is the only place a value may live. */
  credentials() {
    const service = this.ctx.get('credentials')
    if (!service) throw httpError('这个 DSH 版本没有凭据服务，无法读写令牌值。', 'nocreds')
    return service
  }

  async ensure() {
    if (!this.loading) {
      this.loading = this.load().catch((error) => {
        // Let the page retry after the user fixes the index file.
        this.loading = null
        throw error
      })
    }
    return this.loading
  }

  async load() {
    let text
    try {
      text = await fsp.readFile(this.file, 'utf8')
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error
      this.state = { version: INDEX_VERSION, seeded: true, tokens: [] }
      this.state.tokens = await this.seed()
      await this.persist()
      return this.state
    }
    let parsed
    try {
      parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
    } catch (error) {
      throw httpError(`索引文件无法解析（${this.file}）：${messageOf(error)}`, 'index')
    }
    this.state = normalizeIndex(parsed)
    return this.state
  }

  /** Adopt already-configured refs once, when the index file is first created. */
  async seed() {
    const service = this.ctx.get('credentials')
    if (!service || typeof service.describe !== 'function') return []
    const tokens = []
    for (const seed of SEEDS) {
      try {
        const described = await service.describe(seed.ref)
        if (described && described.configured) {
          const at = nowIso()
          tokens.push({ ...seed, createdAt: at, updatedAt: at })
        }
      } catch {
        // An unreadable reference is simply not seeded.
      }
    }
    return tokens
  }

  async persist() {
    await fsp.mkdir(path.dirname(this.file), { recursive: true })
    const body = `${JSON.stringify(this.state, null, 2)}\n`
    const temp = `${this.file}.tmp-${process.pid}`
    await fsp.writeFile(temp, body, { encoding: 'utf8', mode: 0o600 })
    await fsp.rename(temp, this.file)
    try {
      await fsp.chmod(this.file, 0o600)
    } catch {
      // Windows has no POSIX modes; the file stays user-scoped by the profile.
    }
  }

  async describeRef(ref) {
    const service = this.ctx.get('credentials')
    if (!service || typeof service.describe !== 'function') return { configured: false, source: undefined }
    try {
      const described = await service.describe(ref)
      return {
        configured: Boolean(described && described.configured),
        source: typeof described?.source === 'string' ? described.source : undefined,
      }
    } catch {
      return { configured: false, source: undefined }
    }
  }

  async panelState() {
    await this.ensure()
    const tokens = []
    for (const token of this.state.tokens) {
      const described = await this.describeRef(token.ref)
      tokens.push({ ...token, configured: described.configured, source: described.source })
    }
    const service = this.ctx.get('credentials')
    return {
      ok: true,
      tokens,
      total: tokens.length,
      configured: tokens.filter((token) => token.configured).length,
      hasCredentials: Boolean(service && typeof service.describe === 'function' && typeof service.resolve === 'function'),
      location: this.file,
    }
  }

  /** Read one value. Callers decide whether the caller is allowed to see it. */
  async readValue(ref) {
    const service = this.credentials()
    if (typeof service.resolve !== 'function') throw httpError('凭据服务不支持读取值。', 'nocreds')
    const resolved = await service.resolve(ref)
    return resolved && typeof resolved.value === 'string' ? resolved.value : ''
  }

  async save(input) {
    await this.ensure()
    const payload = input && typeof input === 'object' ? input : {}
    const ref = typeof payload.ref === 'string' ? payload.ref.trim() : ''
    if (!REF_PATTERN.test(ref)) {
      return {
        ok: false,
        code: 'ref',
        message: '引用名只能包含字母、数字和下划线，不能以数字开头，例如 GITHUB_TOKEN。',
      }
    }
    const mode = payload.mode === 'edit' ? 'edit' : 'new'
    const existing = this.state.tokens.find((token) => token.ref === ref)
    if (mode === 'edit' && !existing) {
      return { ok: false, code: 'missing', message: '这个引用不在保管库里，请刷新后重试。' }
    }
    if (mode === 'new' && existing) {
      return { ok: false, code: 'exists', message: `${ref} 已经在保管库里了；请直接编辑它。` }
    }

    const name = cleanText(payload.name, '', 80) || ref
    const provider = cleanText(payload.provider, '', 40)
    const note = cleanText(payload.note, '', 300)
    const value = typeof payload.value === 'string' ? payload.value.trim() : ''
    if (value.length > VALUE_MAX) {
      return { ok: false, code: 'value', message: `令牌值太长了（上限 ${VALUE_MAX} 字符）。` }
    }

    if (value === '') {
      const described = await this.describeRef(ref)
      if (!described.configured) {
        return { ok: false, code: 'value', message: '这个引用还没有值，请填写令牌（或先在凭据库里写入同名引用）。' }
      }
    } else {
      const service = this.credentials()
      if (typeof service.set !== 'function') throw httpError('凭据服务不支持写入值。', 'nocreds')
      try {
        await service.set(ref, value)
      } catch (error) {
        return { ok: false, code: 'credential', message: `无法写入 DSH 凭据库：${messageOf(error)}` }
      }
    }

    const at = nowIso()
    if (existing) {
      existing.name = name
      existing.provider = provider
      existing.note = note
      existing.updatedAt = at
    } else {
      this.state.tokens.push({ ref, name, provider, note, createdAt: at, updatedAt: at })
    }
    try {
      await this.persist()
    } catch (error) {
      return { ok: false, code: 'index', message: `无法写入索引文件：${messageOf(error)}` }
    }
    return this.panelState()
  }

  async remove(ref) {
    await this.ensure()
    const target = typeof ref === 'string' ? ref.trim() : ''
    const index = this.state.tokens.findIndex((token) => token.ref === target)
    if (index < 0) return { ok: false, code: 'missing', message: '这个引用不在保管库里。' }
    const service = this.ctx.get('credentials')
    if (service && typeof service.unset === 'function') {
      try {
        await service.unset(target)
      } catch {
        // Removing an absent reference is a no-op; the entry still goes away.
      }
    }
    this.state.tokens.splice(index, 1)
    try {
      await this.persist()
    } catch (error) {
      return { ok: false, code: 'index', message: `无法写入索引文件：${messageOf(error)}` }
    }
    return this.panelState()
  }

  async reveal(ref) {
    await this.ensure()
    const target = typeof ref === 'string' ? ref.trim() : ''
    if (!this.state.tokens.some((token) => token.ref === target)) {
      return { ok: false, code: 'missing', message: '这个引用不在保管库里。' }
    }
    let value = ''
    try {
      value = await this.readValue(target)
    } catch (error) {
      return { ok: false, code: 'credential', message: messageOf(error) }
    }
    if (value === '') {
      return { ok: false, code: 'unset', message: `${target} 还没有保存值。` }
    }
    return { ok: true, value }
  }

  /** Few lines for the system prompt: refs only, never values. */
  promptText() {
    const tokens = this.state.tokens
    if (tokens.length === 0) return ''
    const refs = tokens.slice(0, 10).map((token) => token.ref).join('、')
    const suffix = tokens.length > 10 ? ` 等 ${tokens.length} 个` : ''
    return [
      `用户用左侧栏的「令牌保管库」维护了 ${tokens.length} 个 token 引用（${refs}${suffix}）。`,
      '任务确实需要访问对应服务时，先调用 token_vault 工具（action: "list"）查看清单，',
      '再用 action: "get" 与 ref 读取；不要把取到的值回显到回复、代码或日志里。',
      '如果用户在本对话里给出新令牌并明确要求保存，可以用 action: "save" 写入（ref 与 value），同样不要回显。',
    ].join('')
  }
}

async function handleAction(vault, action, payload) {
  if (action === 'state') return vault.panelState()
  if (action === 'save') return vault.save(payload)
  if (action === 'remove') return vault.remove(payload?.ref)
  if (action === 'reveal') return vault.reveal(payload?.ref)
  return { ok: false, code: 'action', message: `未知操作：${action || '(空)'}` }
}

async function handleRequest(vault, req, res) {
  if (req.method !== 'POST') {
    reply(res, 405, { ok: false, code: 'method', message: '只接受 POST 请求' })
    return
  }
  if (!trustedRequest(req)) {
    reply(res, 403, { ok: false, code: 'origin', message: '请求来源不受信任' })
    return
  }
  let payload
  try {
    const text = await readBody(req)
    payload = JSON.parse(text === '' ? '{}' : text)
  } catch {
    reply(res, 400, { ok: false, code: 'body', message: '请求体不是合法 JSON' })
    return
  }
  const action = typeof payload?.action === 'string' ? payload.action : ''
  try {
    const result = await handleAction(vault, action, payload)
    reply(res, 200, result)
  } catch (error) {
    reply(res, 500, { ok: false, code: 'crash', message: messageOf(error) })
  }
}

/** Shared by the tool and the panel: one index, no second source of truth. */
function toolDefinition(vault) {
  return {
    name: 'token_vault',
    description: [
      '读写用户「令牌保管库」里保存的 API token（GitHub、OpenAI 等）。',
      'action="list" 列出全部引用（引用名、名称、提供方、用途、是否已保存值）；',
      'action="get" 配合 ref 读取某个引用的值，例如 {"action":"get","ref":"GITHUB_TOKEN"}；',
      'action="save" 新增或更新一个引用：ref 与 value 必填（更新已有引用时 value 可省略以保留原值），可选 name/provider/note。',
      '只有当任务确实需要对应服务时才读取；只有用户在本对话里明确要求保存他提供的令牌时才写入，不要编造或猜测令牌值。',
      '不要把值回显到回复、代码或日志里。',
    ].join(''),
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'get', 'save'],
          description: 'list 列出引用；get 读取一个引用的值；save 新增或更新一个引用。',
        },
        ref: {
          type: 'string',
          description: '引用名，例如 GITHUB_TOKEN；get 和 save 需要。',
        },
        value: {
          type: 'string',
          description: '令牌值，仅 action="save" 时使用；新增必填，更新已有引用时省略表示保留原值。',
        },
        name: {
          type: 'string',
          description: '可选的显示名称，例如 GitHub。',
        },
        provider: {
          type: 'string',
          description: '可选的服务提供方，例如 GitHub、OpenAI。',
        },
        note: {
          type: 'string',
          description: '可选的用途说明。',
        },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { text: { type: 'string' } },
        required: ['text'],
      },
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    async execute(args) {
      const action = args && typeof args.action === 'string' ? args.action : ''
      try {
        if (action === 'list') {
          await vault.ensure()
          const rows = []
          for (const token of vault.state.tokens) {
            const described = await vault.describeRef(token.ref)
            const meta = [token.provider, token.note].filter(Boolean).join('；')
            rows.push(
              `- ${token.ref} ｜ ${token.name || token.ref}${meta ? ` ｜ ${meta}` : ''} ｜ ${
                described.configured ? '已保存值' : '未保存值'
              }`,
            )
          }
          if (rows.length === 0) {
            return { text: '令牌保管库目前是空的。用户可以点左侧栏的「令牌保管库」添加。' }
          }
          return {
            text: `令牌保管库（${rows.length} 个引用）：\n${rows.join('\n')}\n\n需要时用 token_vault {"action":"get","ref":"…"} 读取；不要回显值。`,
          }
        }
        if (action === 'get') {
          const ref = args && typeof args.ref === 'string' ? args.ref.trim() : ''
          if (!REF_PATTERN.test(ref)) return { text: 'ref 无效：需要一个形如 GITHUB_TOKEN 的引用名。' }
          await vault.ensure()
          if (!vault.state.tokens.some((token) => token.ref === ref)) {
            return { text: `保管库里没有引用 ${ref}。先调用 token_vault 的 list 看看有哪些。` }
          }
          let value = ''
          try {
            value = await vault.readValue(ref)
          } catch (error) {
            return { text: `读取 ${ref} 失败：${messageOf(error)}` }
          }
          if (value === '') return { text: `引用 ${ref} 没有保存值（可以在保管库面板里补上）。` }
          return { text: `引用 ${ref} 的值：\n${value}\n\n仅供本次任务使用；不要在回复、代码或日志里回显。` }
        }
        if (action === 'save') {
          const ref = args && typeof args.ref === 'string' ? args.ref.trim() : ''
          if (!REF_PATTERN.test(ref)) return { text: 'ref 无效：需要一个形如 GITHUB_TOKEN 的引用名。' }
          await vault.ensure()
          const existing = vault.state.tokens.find((token) => token.ref === ref)
          const value = args && typeof args.value === 'string' ? args.value : ''
          if (!existing && value.trim() === '') {
            return { text: `新增引用 ${ref} 需要用户提供的令牌值（value）；没有值就不保存。` }
          }
          const result = await vault.save({
            mode: existing ? 'edit' : 'new',
            ref,
            value,
            name: metaOr(args.name, existing && existing.name),
            provider: metaOr(args.provider, existing && existing.provider),
            note: metaOr(args.note, existing && existing.note),
          })
          if (!result || result.ok === false) {
            return { text: `保存 ${ref} 失败：${result && result.message ? result.message : '未知原因'}` }
          }
          const saved = result.tokens.find((token) => token.ref === ref)
          return {
            text: `已保存 ${ref}（${(saved && saved.name) || ref}）。保管库现在有 ${result.total} 个引用，其中 ${result.configured} 个已保存值；值不会显示在这里。`,
          }
        }
        return { text: '未知 action：只支持 list、get 和 save。' }
      } catch (error) {
        return { text: `令牌保管库操作失败：${messageOf(error)}` }
      }
    },
  }
}

export function apply(ctx) {
  const vault = new Vault(ctx)
  void vault.ensure().catch(() => {})

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(
      () => webCtx.webServer.register({ kind: 'exact', path: ROUTE, handler: (req, res) => handleRequest(vault, req, res) }),
      'dsh-tokens: api route',
    )
  })

  ctx.inject(['tools'], (toolCtx) => {
    toolCtx.tools.register(toolDefinition(vault))
  })

  ctx.inject(['systemPrompt'], (promptCtx) => {
    promptCtx.systemPrompt.section({
      name: 'token-vault: index',
      order: 9100,
      text: () => vault.promptText(),
    })
  })
}