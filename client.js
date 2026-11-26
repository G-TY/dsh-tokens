/**
 * dsh-tokens — the web half.
 *
 * A sidebar entry that opens a panel for the token vault. It only ever sees
 * refs, notes and a masked "stored" flag; values are fetched one at a time by
 * an explicit reveal, and every mutation goes back through the Host route.
 */
window.__ModuleLoader__.load({
  id: 'dsh-tokens',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-tokens'
    const PANEL_ID = 'tokens'
    const API = '/dsh-tokens/api'
    const REF_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/

    // ------------------------------------------------------------- locale

    const zh = {
      nav: '令牌保管库',
      title: '令牌保管库',
      add: '添加令牌',
      refresh: '刷新',
      search: '搜索名称、引用或用途…',
      emptyTitle: '还没有令牌',
      emptyBody: '添加第一个 token。值存进 DSH 凭据库，这里只保留引用与说明。',
      unset: '未保存值',
      reveal: '显示',
      hide: '隐藏',
      edit: '编辑',
      delete: '删除',
      confirmDelete: '删除这个引用？',
      confirmDeleteBody: '凭据库里的同名值也会被移除。',
      cancel: '取消',
      save: '保存',
      saving: '保存中…',
      saved: '已保存',
      removed: '已删除',
      copied: '已复制',
      copy: '复制',
      copyFailed: '复制失败，请手动选择',
      loadFailed: '加载失败：',
      retry: '重试',
      formNew: '添加令牌',
      formEdit: '编辑令牌',
      name: '名称',
      ref: '引用名',
      refHelp: '字母、数字或下划线，不能以数字开头。其他会话用这个名字取用。',
      refLocked: '引用名创建后不能修改。',
      provider: '提供方',
      note: '用途说明',
      value: '令牌值',
      valueKeep: '留空表示保留已有值。值不会写进索引文件。',
      notice: '令牌值保存在 DSH 凭据库（.credentials.yaml），这里只保留引用名和说明。',
      noMatch: '没有匹配的令牌。',
      noCreds: '当前 DSH 没有凭据服务：只能记录引用，无法保存值。',
      countLabel: '已存储 {0}/{1}',
      location: '引用索引：',
      invalidRef: '引用名无效：字母、数字、下划线，不能以数字开头。',
      exists: '这个引用名已存在。',
      source: '来源',
      sourceEnv: '环境变量',
      sourceStore: '凭据库',
    }

    const en = {
      nav: 'Token vault',
      title: 'Token vault',
      add: 'Add token',
      refresh: 'Refresh',
      search: 'Search name, ref or note…',
      emptyTitle: 'No tokens yet',
      emptyBody: 'Add your first token. The value goes into the DSH credential store; only the reference and note stay here.',
      unset: 'No value',
      reveal: 'Reveal',
      hide: 'Hide',
      edit: 'Edit',
      delete: 'Delete',
      confirmDelete: 'Delete this entry?',
      confirmDeleteBody: 'The stored credential of the same name is removed too.',
      cancel: 'Cancel',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      removed: 'Deleted',
      copied: 'Copied',
      copy: 'Copy',
      copyFailed: 'Copy failed — select it manually',
      loadFailed: 'Failed to load:',
      retry: 'Retry',
      formNew: 'Add token',
      formEdit: 'Edit token',
      name: 'Name',
      ref: 'Reference',
      refHelp: 'Letters, digits or underscore; must not start with a digit. Sessions read the token by this name.',
      refLocked: 'The reference cannot change after creation.',
      provider: 'Provider',
      note: 'Note',
      value: 'Token value',
      valueKeep: 'Leave blank to keep the current value. Values are never written to the index file.',
      notice: 'Values live in the DSH credential store (.credentials.yaml); only refs and notes stay here.',
      noMatch: 'No matching token.',
      noCreds: 'This DSH has no credential service: refs can be listed, but values cannot be stored.',
      countLabel: '{0}/{1} stored',
      location: 'Index file:',
      invalidRef: 'Invalid reference: letters, digits, underscore; must not start with a digit.',
      exists: 'That reference already exists.',
      source: 'Source',
      sourceEnv: 'environment',
      sourceStore: 'credential store',
    }

    // -------------------------------------------------------------- icons

    const ICONS = {
      key: [
        h('circle', { key: 'c', cx: 8.5, cy: 15.5, r: 4.5 }),
        h('path', { key: 'a', d: 'M11.7 12.3 20 4' }),
        h('path', { key: 'b', d: 'M16.5 7.5 20 11' }),
        h('path', { key: 'd', d: 'M19 5 22 8' }),
      ],
      plus: [h('path', { key: 'a', d: 'M12 5v14' }), h('path', { key: 'b', d: 'M5 12h14' })],
      search: [
        h('circle', { key: 'c', cx: 11, cy: 11, r: 6.5 }),
        h('path', { key: 'a', d: 'M16 16l5 5' }),
      ],
      refresh: [
        h('path', { key: 'a', d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8' }),
        h('path', { key: 'b', d: 'M21 3v5h-5' }),
      ],
      eye: [
        h('path', { key: 'a', d: 'M2.6 12S6 5.6 12 5.6 21.4 12 21.4 12 18 18.4 12 18.4 2.6 12 2.6 12Z' }),
        h('circle', { key: 'c', cx: 12, cy: 12, r: 3 }),
      ],
      eyeOff: [
        h('path', { key: 'a', d: 'M2.6 12S6 5.6 12 5.6 21.4 12 21.4 12 18 18.4 12 18.4 2.6 12 2.6 12Z' }),
        h('circle', { key: 'c', cx: 12, cy: 12, r: 3 }),
        h('path', { key: 'd', d: 'M4 4l16 16' }),
      ],
      copy: [
        h('rect', { key: 'r', x: 9, y: 9, width: 11, height: 11, rx: 2 }),
        h('path', { key: 'a', d: 'M5 15V5a2 2 0 0 1 2-2h10' }),
      ],
      edit: [
        h('path', { key: 'a', d: 'M12 20h9' }),
        h('path', { key: 'b', d: 'M16.6 3.4a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z' }),
      ],
      trash: [
        h('path', { key: 'a', d: 'M3.5 6h17' }),
        h('path', { key: 'b', d: 'M9 6V4h6v2' }),
        h('path', { key: 'c', d: 'M18.5 6l-1 14h-11l-1-14' }),
        h('path', { key: 'd', d: 'M10 11v6' }),
        h('path', { key: 'e', d: 'M14 11v6' }),
      ],
      close: [
        h('path', { key: 'a', d: 'M18 6 6 18' }),
        h('path', { key: 'b', d: 'M6 6l12 12' }),
      ],
      check: [h('path', { key: 'a', d: 'M20 6 9 17l-5-5' })],
      info: [
        h('circle', { key: 'c', cx: 12, cy: 12, r: 9 }),
        h('path', { key: 'a', d: 'M12 11v5' }),
        h('path', { key: 'b', d: 'M12 8h.01' }),
      ],
      alert: [
        h('path', { key: 'a', d: 'M12 3 2.7 19.5h18.6Z' }),
        h('path', { key: 'b', d: 'M12 9v5' }),
        h('path', { key: 'c', d: 'M12 17.5h.01' }),
      ],
      shield: [
        h('path', { key: 'a', d: 'M12 3l7 3v5.5c0 4.3-2.9 7.2-7 8.5-4.1-1.3-7-4.2-7-8.5V6Z' }),
        h('path', { key: 'b', d: 'M9 12l2 2 4-4' }),
      ],
      lock: [
        h('rect', { key: 'r', x: 4, y: 10, width: 16, height: 10, rx: 2 }),
        h('path', { key: 'a', d: 'M8 10V7a4 4 0 0 1 8 0v3' }),
      ],
    }

    function Icon({ name, size = 16 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        ICONS[name] || ICONS.key,
      )
    }

    // ------------------------------------------------------------ network

    async function request(action, payload) {
      let response
      try {
        response = await fetch(API, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, ...payload }),
        })
      } catch (cause) {
        throw new Error(`无法连接保管库服务：${String((cause && cause.message) || cause)}`)
      }
      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }
      if (!data) throw new Error(`保管库服务返回了无法解析的内容（HTTP ${response.status}）`)
      if (data.ok === false) {
        const error = new Error(data.message || '操作失败')
        error.code = data.code
        throw error
      }
      if (!response.ok) throw new Error(data.message || `HTTP ${response.status}`)
      return data
    }

    // --------------------------------------------------------------- form

    function field(label, control, help) {
      return h(
        'div',
        { className: 'tk-field' },
        h('span', { className: 'tk-label' }, label),
        control,
        help ? h('span', { className: 'tk-help' }, help) : null,
      )
    }

    function Form({ t, initial, onSubmit, onCancel }) {
      const isEdit = initial.mode === 'edit'
      const [name, setName] = React.useState(initial.name || '')
      const [ref, setRef] = React.useState(initial.ref || '')
      const [provider, setProvider] = React.useState(initial.provider || '')
      const [note, setNote] = React.useState(initial.note || '')
      const [value, setValue] = React.useState('')
      const [showValue, setShowValue] = React.useState(false)
      const [error, setError] = React.useState('')
      const [saving, setSaving] = React.useState(false)
      const nameInput = React.useRef(null)

      React.useEffect(() => {
        if (nameInput.current && nameInput.current.focus) nameInput.current.focus()
      }, [])

      const submit = async (event) => {
        if (event && event.preventDefault) event.preventDefault()
        if (saving) return
        const cleanRef = ref.trim()
        if (!REF_RE.test(cleanRef)) {
          setError(t('invalidRef'))
          return
        }
        setSaving(true)
        setError('')
        try {
          await onSubmit({ mode: initial.mode, ref: cleanRef, name, provider, note, value })
        } catch (cause) {
          setError(String((cause && cause.message) || cause))
        } finally {
          setSaving(false)
        }
      }

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onCancel()
        } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault()
          void submit()
        }
      }

      return h(
        'div',
        {
          className: 'tk-scrim',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) onCancel()
          },
          onKeyDown,
        },
        h(
          'div',
          {
            className: 'tk-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': isEdit ? t('formEdit') : t('formNew'),
          },
          h(
            'div',
            { className: 'tk-dialogHead' },
            h(
              'div',
              { className: 'tk-dialogTitle' },
              h(Icon, { name: 'shield', size: 15 }),
              isEdit ? t('formEdit') : t('formNew'),
            ),
            h(
              'button',
              { type: 'button', className: 'tk-iconBtn', onClick: onCancel, 'aria-label': t('cancel') },
              h(Icon, { name: 'close', size: 15 }),
            ),
          ),
          h(
            'form',
            { className: 'tk-form', onSubmit: submit },
            field(
              t('name'),
              h('input', {
                ref: nameInput,
                className: 'tk-input',
                value: name,
                maxLength: 80,
                onChange: (event) => setName(event.target.value),
              }),
            ),
            field(
              t('ref'),
              h('input', {
                className: 'tk-input tk-mono',
                value: ref,
                maxLength: 64,
                readOnly: isEdit,
                autoCapitalize: 'off',
                autoCorrect: 'off',
                spellCheck: false,
                onChange: (event) => setRef(event.target.value),
              }),
              isEdit ? t('refLocked') : t('refHelp'),
            ),
            field(
              t('provider'),
              h('input', {
                className: 'tk-input',
                value: provider,
                maxLength: 40,
                onChange: (event) => setProvider(event.target.value),
              }),
            ),
            field(
              t('note'),
              h('input', {
                className: 'tk-input',
                value: note,
                maxLength: 300,
                onChange: (event) => setNote(event.target.value),
              }),
            ),
            field(
              t('value'),
              h(
                'div',
                { className: 'tk-valueWrap' },
                h('input', {
                  className: 'tk-input tk-mono',
                  type: showValue ? 'text' : 'password',
                  value,
                  autoComplete: 'off',
                  spellCheck: false,
                  onChange: (event) => setValue(event.target.value),
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'tk-eye',
                    onClick: () => setShowValue((current) => !current),
                    title: showValue ? t('hide') : t('reveal'),
                    'aria-label': showValue ? t('hide') : t('reveal'),
                  },
                  h(Icon, { name: showValue ? 'eyeOff' : 'eye', size: 14 }),
                ),
              ),
              t('valueKeep'),
            ),
            error
              ? h(
                  'div',
                  { className: 'tk-formError' },
                  h(Icon, { name: 'alert', size: 13 }),
                  h('span', null, error),
                )
              : null,
            h(
              'div',
              { className: 'tk-dialogFoot' },
              h(
                'button',
                { type: 'button', className: 'tk-btn tk-btn--ghost', onClick: onCancel },
                t('cancel'),
              ),
              h(
                'button',
                { type: 'submit', className: 'tk-btn tk-btn--primary', disabled: saving },
                saving ? t('saving') : t('save'),
              ),
            ),
          ),
        ),
      )
    }

    // -------------------------------------------------------------- panel

    function Panel({ t }) {
      const [state, setState] = React.useState(null)
      const [error, setError] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [query, setQuery] = React.useState('')
      const [form, setForm] = React.useState(null)
      const [pendingDelete, setPendingDelete] = React.useState('')
      const [revealed, setRevealed] = React.useState({})
      const [toast, setToast] = React.useState('')
      const toastTimer = React.useRef(null)

      const say = React.useCallback((message) => {
        setToast(message)
        if (toastTimer.current) clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setToast(''), 2600)
      }, [])

      React.useEffect(
        () => () => {
          if (toastTimer.current) clearTimeout(toastTimer.current)
        },
        [],
      )

      const load = React.useCallback(async () => {
        setBusy(true)
        try {
          const data = await request('state')
          setState(data)
          setError('')
        } catch (cause) {
          setError(String((cause && cause.message) || cause))
        } finally {
          setBusy(false)
        }
      }, [])

      React.useEffect(() => {
        void load()
      }, [load])

      const save = async (values) => {
        const data = await request('save', values)
        setState(data)
        setForm(null)
        setPendingDelete('')
        say(t('saved'))
      }

      const remove = async (ref) => {
        setBusy(true)
        try {
          const data = await request('remove', { ref })
          setState(data)
          setPendingDelete('')
          setRevealed((current) => {
            const next = { ...current }
            delete next[ref]
            return next
          })
          say(t('removed'))
        } catch (cause) {
          say(String((cause && cause.message) || cause))
        } finally {
          setBusy(false)
        }
      }

      const toggleReveal = async (ref) => {
        if (revealed[ref]) {
          setRevealed((current) => {
            const next = { ...current }
            delete next[ref]
            return next
          })
          return
        }
        try {
          const data = await request('reveal', { ref })
          setRevealed((current) => ({ ...current, [ref]: data.value }))
        } catch (cause) {
          say(String((cause && cause.message) || cause))
        }
      }

      const copy = async (text) => {
        try {
          if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
            throw new Error('clipboard unavailable')
          }
          await navigator.clipboard.writeText(text)
          say(t('copied'))
        } catch {
          say(t('copyFailed'))
        }
      }

      const tokens = (state && state.tokens) || []
      const needle = query.trim().toLowerCase()
      const shown =
        needle === ''
          ? tokens
          : tokens.filter((token) =>
              `${token.name} ${token.ref} ${token.provider} ${token.note}`.toLowerCase().includes(needle),
            )
      const configured = state ? state.configured : 0
      const total = state ? state.total : 0
      const hasCreds = !state || state.hasCredentials !== false

      const header = h(
        'div',
        { className: 'tk-head' },
        h(
          'div',
          { className: 'tk-headRow' },
          h(
            'div',
            { className: 'tk-headTitle' },
            h('span', { className: 'tk-headIcon' }, h(Icon, { name: 'shield', size: 16 })),
            h('span', null, t('title')),
          ),
          total > configured
            ? h('span', { className: 'tk-chip' }, t('countLabel').replace('{0}', String(configured)).replace('{1}', String(total)))
            : null,
          h('span', { className: 'tk-spacer' }),
          h(
            'button',
            {
              type: 'button',
              className: 'tk-iconBtn',
              onClick: () => void load(),
              disabled: busy,
              title: t('refresh'),
              'aria-label': t('refresh'),
            },
            h('span', { className: busy ? 'tk-spin' : undefined }, h(Icon, { name: 'refresh', size: 15 })),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'tk-btn tk-btn--primary',
              onClick: () => setForm({ mode: 'new' }),
              disabled: !hasCreds,
            },
            h(Icon, { name: 'plus', size: 14 }),
            t('add'),
          ),
        ),
      )

      const banner = error
        ? h(
            'div',
            { className: 'tk-banner tk-banner--error' },
            h(Icon, { name: 'alert', size: 15 }),
            h('span', { className: 'tk-bannerText' }, `${t('loadFailed')} ${error}`),
            h('button', { type: 'button', className: 'tk-btn tk-btn--ghost', onClick: () => void load() }, t('retry')),
          )
        : null

      const noCreds =
        state && state.hasCredentials === false
          ? h(
              'div',
              { className: 'tk-banner tk-banner--warn' },
              h(Icon, { name: 'shield', size: 15 }),
              h('span', { className: 'tk-bannerText' }, t('noCreds')),
            )
          : null

      const empty = h(
        'div',
        { className: 'tk-empty' },
        h('div', { className: 'tk-emptyIcon' }, h(Icon, { name: 'shield', size: 26 })),
        h('div', { className: 'tk-emptyTitle' }, t('emptyTitle')),
        h('div', { className: 'tk-emptyBody' }, t('emptyBody')),
        h(
          'button',
          {
            type: 'button',
            className: 'tk-btn tk-btn--primary',
            onClick: () => setForm({ mode: 'new' }),
            disabled: !hasCreds,
          },
          h(Icon, { name: 'plus', size: 14 }),
          t('add'),
        ),
      )

      const card = (token) => {
        const secret = revealed[token.ref]
        const deleting = pendingDelete === token.ref
        return h(
          'div',
          { className: `tk-card${deleting ? ' tk-card--deleting' : ''}`, key: token.ref },
          h(
            'div',
            { className: 'tk-cardTop' },
            h('span', { className: `tk-dot${token.configured ? ' tk-dot--on' : ''}` }),
            h('span', { className: 'tk-name' }, token.name || token.ref),
            token.provider ? h('span', { className: 'tk-tag' }, token.provider) : null,
            h('span', { className: 'tk-spacer' }),
            token.configured ? null : h('span', { className: 'tk-state' }, t('unset')),
          ),
          h(
            'div',
            { className: 'tk-cardMain' },
            h(
              'div',
              { className: 'tk-refRow' },
              h('code', { className: 'tk-ref' }, token.ref),
              h(
                'button',
                {
                  type: 'button',
                  className: 'tk-iconBtn tk-iconBtn--sm',
                  onClick: () => void copy(token.ref),
                  title: t('copy'),
                  'aria-label': t('copy'),
                },
                h(Icon, { name: 'copy', size: 12 }),
              ),
            ),
            token.note ? h('div', { className: 'tk-note' }, token.note) : null,
            secret
              ? h(
                  'div',
                  { className: 'tk-secret' },
                  h(
                    'div',
                    { className: 'tk-secretHead' },
                    h('code', { className: 'tk-secretValue' }, secret),
                    h(
                      'button',
                      { type: 'button', className: 'tk-btn tk-btn--mini', onClick: () => void copy(secret) },
                      h(Icon, { name: 'copy', size: 12 }),
                      t('copy'),
                    ),
                    h(
                      'span',
                      { className: 'tk-secretSource' },
                      `${t('source')}：${token.source === 'env' ? t('sourceEnv') : t('sourceStore')}`,
                    ),
                  ),
                )
              : null,
          ),
          deleting
            ? h(
                'div',
                { className: 'tk-confirm' },
                h('div', { className: 'tk-confirmText' }, `${t('confirmDelete')} ${t('confirmDeleteBody')}`),
                h(
                  'div',
                  { className: 'tk-confirmActs' },
                  h(
                    'button',
                    { type: 'button', className: 'tk-btn tk-btn--ghost', onClick: () => setPendingDelete('') },
                    t('cancel'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'tk-btn tk-btn--danger',
                      disabled: busy,
                      onClick: () => void remove(token.ref),
                    },
                    t('delete'),
                  ),
                ),
              )
            : h(
                'div',
                { className: 'tk-acts' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'tk-btn tk-btn--mini tk-btn--solid',
                    onClick: () => void toggleReveal(token.ref),
                    disabled: !token.configured,
                    title: secret ? t('hide') : t('reveal'),
                  },
                  h(Icon, { name: secret ? 'eyeOff' : 'eye', size: 13 }),
                  secret ? t('hide') : t('reveal'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'tk-btn tk-btn--mini tk-btn--solid',
                    onClick: () =>
                      setForm({
                        mode: 'edit',
                        ref: token.ref,
                        name: token.name,
                        provider: token.provider,
                        note: token.note,
                      }),
                  },
                  h(Icon, { name: 'edit', size: 13 }),
                  t('edit'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'tk-btn tk-btn--mini tk-btn--danger',
                    onClick: () => setPendingDelete(token.ref),
                  },
                  h(Icon, { name: 'trash', size: 13 }),
                  t('delete'),
                ),
              ),
        )
      }

      const body = h(
        'div',
        { className: 'tk-body' },
        banner,
        noCreds,
        h(
          'div',
          { className: 'tk-notice' },
          h(Icon, { name: 'shield', size: 14 }),
          h('span', null, t('notice')),
        ),
        tokens.length > 0
          ? h(
              'div',
              { className: 'tk-search' },
              h(Icon, { name: 'search', size: 14 }),
              h('input', {
                className: 'tk-searchInput',
                value: query,
                placeholder: t('search'),
                onChange: (event) => setQuery(event.target.value),
              }),
              query !== ''
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'tk-iconBtn tk-iconBtn--sm',
                      onClick: () => setQuery(''),
                      'aria-label': t('cancel'),
                    },
                    h(Icon, { name: 'close', size: 12 }),
                  )
                : null,
            )
          : null,
        tokens.length === 0 && !busy ? empty : null,
        shown.length > 0 ? h('div', { className: 'tk-list' }, shown.map(card)) : null,
        tokens.length > 0 && shown.length === 0 ? h('div', { className: 'tk-noMatch' }, t('noMatch')) : null,
        state
          ? h(
              'div',
              { className: 'tk-foot' },
              h(
                'div',
                { className: 'tk-footRow' },
                h(Icon, { name: 'lock', size: 12 }),
                h('span', null, t('location')),
                h('code', { className: 'tk-footPath' }, state.location),
              ),
            )
          : null,
      )

      return h(
        'div',
        { className: 'tk-root' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'tk-frame' },
          header,
          body,
          form
            ? h(Form, {
                key: `${form.mode}:${form.ref || 'new'}`,
                t,
                initial: form,
                onSubmit: save,
                onCancel: () => setForm(null),
              })
            : null,
          toast
            ? h(
                'div',
                { className: 'tk-toast' },
                h(Icon, { name: 'check', size: 13 }),
                h('span', null, toast),
              )
            : null,
        ),
      )
    }

    // --------------------------------------------------------------- styles

    const CSS = `
.tk-root{box-sizing:border-box;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;position:relative;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}
.tk-frame{box-sizing:border-box;position:relative;flex:1;min-height:0;display:flex;flex-direction:column;padding-top:calc(var(--dsh-frame-top-clearance,0px) + 6px)}
.tk-head{flex:none;display:flex;flex-direction:column;gap:6px;padding:0 16px 10px}
.tk-headRow{display:flex;align-items:center;gap:8px;min-height:32px}
.tk-headTitle{display:inline-flex;align-items:center;gap:8px;font-size:16px;font-weight:650;letter-spacing:.1px}
.tk-headIcon{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-brand-primary)}
.tk-chip{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:18px;white-space:nowrap}
.tk-spacer{flex:1 1 auto}
.tk-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:10px;padding:0 16px 28px}
.tk-banner{display:flex;align-items:center;gap:8px;padding:8px 11px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:18px}
.tk-banner--error{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.tk-banner--warn{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}
.tk-bannerText{flex:1;min-width:0;word-break:break-word}
.tk-notice{display:flex;align-items:flex-start;gap:8px;padding:8px 11px;border-radius:9px;border:1px dashed var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.tk-notice svg,.tk-banner svg,.tk-footRow svg{flex:none}
.tk-search{box-sizing:border-box;flex:none;display:flex;align-items:center;gap:7px;height:30px;padding:0 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.tk-search:focus-within{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}
.tk-searchInput{flex:1;min-width:0;height:100%;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px}
.tk-searchInput::placeholder{color:var(--dsw-alias-label-secondary)}
.tk-list{display:flex;flex-direction:column;gap:12px}
.tk-card{box-sizing:border-box;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"top top" "main acts" "confirm confirm";border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);box-shadow:0 1px 2px rgba(0,0,0,.05);transition:border-color .12s,background-color .12s}
.tk-card--deleting{border-color:var(--dsw-alias-state-error-primary)}
.tk-cardTop{grid-area:top;display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap;padding:8px 13px;background:var(--dsw-alias-bg-layer-2);border-bottom:1px solid var(--dsw-alias-border-l1)}
.tk-cardMain{grid-area:main;display:flex;flex-direction:column;gap:6px;min-width:0;padding:10px 0 12px 13px}
.tk-dot{flex:none;width:7px;height:7px;border-radius:999px;background:var(--dsw-alias-state-idle-primary)}
.tk-dot--on{background:var(--dsw-alias-state-success-primary)}
.tk-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.5px;font-weight:650}
.tk-tag{display:inline-flex;align-items:center;height:18px;padding:0 7px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10.5px;white-space:nowrap}
.tk-state{font-size:11px;font-weight:600;color:var(--dsw-alias-state-warn-primary);white-space:nowrap}
.tk-refRow{display:flex;align-items:center;gap:4px;min-width:0}
.tk-ref{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 6px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:16px}
.tk-note{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;word-break:break-word}
.tk-secret{display:flex;flex-direction:column;gap:6px;margin-top:3px;padding:8px 10px;border-radius:8px;border:1px dashed var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base)}
.tk-secretHead{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.tk-secretHead .tk-btn{flex:none}
.tk-secretValue{flex:0 1 auto;max-width:100%;min-width:0;color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:17px;white-space:pre-wrap;word-break:break-all}
.tk-secretSource{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}
.tk-acts{grid-area:acts;display:flex;align-items:flex-start;justify-content:flex-end;gap:6px;flex-wrap:wrap;align-self:start;padding:10px 13px 0 10px}
.tk-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 11px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap;transition:background-color .12s,border-color .12s,color .12s}
.tk-btn:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay)}
.tk-btn:disabled{opacity:.45;cursor:not-allowed}
.tk-btn--primary{border-color:var(--dsw-alias-label-primary);background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);font-weight:600}
.tk-btn--primary:hover{border-color:var(--dsw-alias-label-primary);background:var(--dsw-alias-label-primary);opacity:.92}
.tk-btn--ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
.tk-btn--ghost:hover{border-color:var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.tk-btn--mini{height:24px;padding:0 8px;border-radius:7px;border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11.5px}
.tk-btn--mini:hover{border-color:var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.tk-btn--on{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-border-l2)}
.tk-btn--solid{border-color:var(--dsw-alias-label-primary);background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);font-weight:600}
.tk-btn--solid:hover{border-color:var(--dsw-alias-label-primary);background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);opacity:.9}
.tk-btn--danger{border-color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-state-error-primary);color:#fff;font-weight:600}
.tk-btn--danger:hover{border-color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-state-error-primary);color:#fff}
.tk-btn--dangerGhost{color:var(--dsw-alias-state-error-primary)}
.tk-btn--dangerGhost:hover{border-color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary)}
.tk-iconBtn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color .12s,color .12s,border-color .12s}
.tk-iconBtn:not(:disabled):hover{border-color:var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.tk-iconBtn:disabled{opacity:.4;cursor:default}
.tk-iconBtn--sm{width:22px;height:22px;border-radius:6px}
.tk-spin{display:inline-flex;animation:tk-spin .9s linear infinite}
@keyframes tk-spin{to{transform:rotate(360deg)}}
.tk-empty{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:6px;padding:40px 20px;border-radius:12px;border:1px dashed var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);text-align:center}
.tk-emptyIcon{display:flex;align-items:center;justify-content:center;width:48px;height:48px;margin-bottom:2px;border-radius:14px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-brand-primary)}
.tk-emptyTitle{font-size:14px;font-weight:650}
.tk-emptyBody{max-width:340px;margin-bottom:6px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.tk-noMatch{padding:20px;border-radius:9px;border:1px dashed var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:12px;text-align:center}
.tk-foot{display:flex;flex-direction:column;gap:5px;padding:6px 2px 0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.tk-footRow{display:flex;align-items:center;gap:6px;min-width:0}
.tk-footPath{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px}
.tk-confirm{grid-area:confirm;display:flex;flex-direction:column;gap:8px;padding:9px 13px 11px;border-top:1px solid var(--dsw-alias-border-l1)}
.tk-confirmText{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.tk-confirmActs{display:flex;justify-content:flex-end;gap:8px}
.tk-scrim{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(8,11,16,.4);animation:tk-fade .12s ease-out}
.tk-dialog{box-sizing:border-box;width:min(520px,100%);max-height:calc(100% - 24px);overflow:auto;display:flex;flex-direction:column;padding:16px 18px 18px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);box-shadow:0 24px 64px rgba(0,0,0,.34)}
.tk-dialogHead{display:flex;align-items:center;gap:8px;margin-bottom:12px}
.tk-dialogTitle{flex:1;display:inline-flex;align-items:center;gap:7px;font-size:14px;font-weight:650}
.tk-form{display:flex;flex-direction:column;gap:12px}
.tk-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.tk-label{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650;letter-spacing:.04em;text-transform:uppercase}
.tk-input{box-sizing:border-box;width:100%;height:32px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:0}
.tk-input:focus{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}
.tk-input:read-only{opacity:.72}
.tk-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}
.tk-valueWrap{position:relative;display:flex}
.tk-valueWrap .tk-input{padding-right:36px}
.tk-eye{position:absolute;right:4px;top:2px;display:flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.tk-eye:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.tk-help{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.tk-formError{display:flex;align-items:flex-start;gap:6px;padding:7px 9px;border-radius:7px;border:1px solid var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);font-size:11.5px;line-height:17px}
.tk-formError svg{flex:none;margin-top:1px}
.tk-dialogFoot{display:flex;align-items:center;gap:8px;margin-top:4px}
.tk-toast{position:absolute;left:50%;bottom:26px;z-index:40;transform:translateX(-50%);display:flex;align-items:center;gap:8px;max-width:min(560px,90%);padding:9px 13px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:18px;box-shadow:0 12px 32px rgba(0,0,0,.28)}
.tk-toast svg{flex:none;color:var(--dsw-alias-state-success-primary)}
@keyframes tk-fade{from{opacity:0}to{opacity:1}}
@media (max-width:760px){.tk-head{padding-left:12px;padding-right:12px}.tk-body{padding-left:12px;padding-right:12px}}
@media (max-width:560px){.tk-card{grid-template-columns:minmax(0,1fr);grid-template-areas:"top" "main" "acts" "confirm"}.tk-cardMain{padding:10px 13px 2px}.tk-acts{padding:4px 13px 12px}}
`

    // ---------------------------------------------------------------- plugin

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        let t = (key) => zh[key] ?? key
        try {
          ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-tokens: locale')
          t = ctx.locale.bind(NS)
        } catch {
          // Locale is best-effort; the panel still runs with the zh defaults.
        }

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            { name: 'main', key: PANEL_ID, locale: NS, inject: () => ({ t }) },
            () => h(Panel, { t }),
          ),
        )

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: 40, label: () => t('nav'), locale: NS },
            (owner = {}) =>
              h('span', { style: { display: 'inline-flex' } }, h(Icon, { name: 'shield', size: owner.size ?? 16 })),
          ),
        )
      },
    }
  },
})