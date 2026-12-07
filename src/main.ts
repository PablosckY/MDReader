import { Editor, defaultValueCtx, editorViewCtx, editorViewOptionsCtx, rootCtx, rootAttrsCtx } from '@milkdown/kit/core'
import { commonmark } from '@milkdown/kit/preset/commonmark'
import { history, redoCommand, undoCommand } from '@milkdown/kit/plugin/history'
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener'
import { AllSelection } from '@milkdown/kit/prose/state'
import { callCommand, getMarkdown, replaceAll } from '@milkdown/kit/utils'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import { native, type ClipboardCommand, type DocumentFile } from './files'
import { formatSource, type Format, type FormatData } from './source-format'
import { formatVisual, referenceDefinition, referenceLink, visualTables } from './visual-format'
import { remarkTables } from './remark-tables'
import { connectMenuBar } from './menu-bar'
import { connectAppearance, connectLanguage } from './window-options'
import { errorMessage, t, type Message } from './i18n'
import { version } from '../package.json'
import appIcon from '../build/icon.png?inline'
import './styles.css'

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const notice = element('notice')
const windowCaption = element('window-caption')
const host = element('visual-editor')
const formatting = element('formatting')
const source = element<HTMLTextAreaElement>('source')
const unsaved = element<HTMLDialogElement>('unsaved')
const formatDialog = element<HTMLDialogElement>('format-dialog')
const aboutDialog = element<HTMLDialogElement>('about-dialog')
const shortcutDialog = element<HTMLDialogElement>('shortcut-dialog')
const optionsDialog = element<HTMLDialogElement>('options-dialog')
const modalOpen = () => Boolean(document.querySelector('dialog[open]'))
const browserPicker = element<HTMLInputElement>('browser-file')
const dropArea = element('drop-area')
const saveButton = element<HTMLButtonElement>('save-file')
const newButton = element<HTMLButtonElement>('new-file')
const openButton = element<HTMLButtonElement>('open-file')
const bothTabs = [element<HTMLButtonElement>('tab-visual'), element<HTMLButtonElement>('tab-code')]
const panels = [element('panel-visual'), element('panel-code')]

const markdownParser = unified().use(remarkParse).use(remarkTables)
const normalize = (content: string) => content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
const structure = (content: string) => JSON.stringify(
  markdownParser.parse(content),
  (key, value) => key === 'position' ? undefined : value,
)

let info: { id: string; name: string } | null = null
let browserName: string | null = null
let originalRaw = ''
let saved = ''
let markdown = ''
let fromVisual: string | null = null
let initialVisual = ''
let visualSource = ''
let visualAllowed = true
let updatingVisual = false
let busy = false
let editor: Editor
let tab = 0
let noticeMessage: Message | null = null

function showNotice(message: Message | null = null, error = false) {
  noticeMessage = message
  notice.textContent = message ? t(message) : ''
  notice.dataset.kind = error ? 'error' : 'note'
  notice.hidden = !message
}

function renderStatus() {
  const dirty = markdown !== saved
  const name = info?.name ?? browserName ?? t('untitled')
  document.title = (dirty ? '• ' : '') + name + ' · MDReader'
  windowCaption.textContent = document.title
  host.dataset.empty = String(!markdown && visualAllowed)
}

const overlay = (navigator as Navigator & {
  windowControlsOverlay?: EventTarget & { visible: boolean }
}).windowControlsOverlay

if (native && overlay) {
  const updateTitleBar = () => document.documentElement.classList.toggle('windows-titlebar', overlay.visible)
  updateTitleBar()
  overlay.addEventListener('geometrychange', updateTitleBar)
}

function updateMarkdown(text: string) {
  markdown = text
  renderStatus()
}

function readVisual() {
  if (tab !== 0 || !visualAllowed || updatingVisual || !editor) return
  const result = editor.action(getMarkdown())
  if (result === fromVisual) return
  fromVisual = result
  updateMarkdown(result === initialVisual ? visualSource : result.trim() ? result : '')
}

function loadVisual() {
  const currentVisual = fromVisual === initialVisual ? visualSource : fromVisual?.trim() ? fromVisual : ''
  if (visualAllowed && fromVisual !== null && markdown === currentVisual) return
  updatingVisual = true
  try {
    visualAllowed = true
    editor.action(replaceAll(markdown, true))
    initialVisual = editor.action(getMarkdown())
    visualSource = markdown
    fromVisual = initialVisual
    visualAllowed = structure(markdown) === structure(initialVisual)
  } catch {
    visualAllowed = false
    editor.action(replaceAll('', true))
  } finally {
    updatingVisual = false
  }
  editor.action(ctx => ctx.get(editorViewCtx).setProps({ editable: () => visualAllowed && !busy }))
  showNotice(visualAllowed ? null : 'useSource')
  renderStatus()
}

function switchTab(next: number) {
  if (next !== tab) {
    readVisual()
    tab = next
    bothTabs.forEach((button, index) => {
      button.setAttribute('aria-selected', String(index === next))
      button.tabIndex = index === next ? 0 : -1
      panels[index].hidden = index !== next
    })
  }
  if (next === 0) loadVisual()
  else {
    source.value = markdown
    showNotice()
  }
  updateFormatAvailability()
}

function updateFormatAvailability() {
  formatting.querySelectorAll('button').forEach(button => {
    button.disabled = busy || (tab === 0 && !visualAllowed)
  })
}

function connectToolPanel(area: HTMLElement, trigger: HTMLButtonElement) {
  function setExpanded(expanded: boolean) {
    area.dataset.expanded = String(expanded)
    trigger.setAttribute('aria-expanded', String(expanded))
  }

  trigger.addEventListener('click', () => setExpanded(area.dataset.expanded !== 'true'))
  document.addEventListener('pointerdown', event => {
    if (event.target instanceof Node && !area.contains(event.target)) setExpanded(false)
  })
  area.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    setExpanded(false)
    focusEditor()
  })
  return () => setExpanded(false)
}

const formatFields: Partial<Record<Format, { value: Message; label?: Message; optional?: boolean }>> = {
  link: { label: 'linkText', value: 'address' },
  autoLink: { value: 'webOrEmail' },
  image: { label: 'altText', value: 'pathOrUrl' },
  codeBlock: { value: 'codeLanguage', optional: true },
  reference: { label: 'linkText', value: 'address' },
  comment: { value: 'commentText' },
}

async function collectFormatData(format: Format): Promise<FormatData | null> {
  const fields = formatFields[format]
  if (!fields) return {}
  const selected = tab === 1
    ? source.value.slice(source.selectionStart, source.selectionEnd)
    : editor.action(ctx => {
      const { doc, selection } = ctx.get(editorViewCtx).state
      return doc.textBetween(selection.from, selection.to, ' ')
    })
  const label = element<HTMLInputElement>('format-label')
  const value = element<HTMLInputElement>('format-value')
  element('format-title').textContent = t(format)
  element('format-label-field').hidden = !fields.label
  element('format-label-text').textContent = fields.label ? t(fields.label) : ''
  element('format-value-text').textContent = t(fields.value)
  label.value = fields.label ? selected : ''
  value.value = format === 'codeBlock' ? '' : fields.label ? '' : selected.trim()
  value.required = !fields.optional
  formatDialog.returnValue = 'cancel'
  const decision = await new Promise<string>(resolve => {
    formatDialog.addEventListener('close', () => resolve(formatDialog.returnValue), { once: true })
    formatDialog.showModal()
    const firstField = fields.label && !label.value ? label : value
    firstField.focus()
  })
  if (decision !== 'insert') return null
  let content = value.value.trim()
  if (!content && !fields.optional) return null
  if (format === 'autoLink' && !/^[\w+.-]+:|@/.test(content)) content = 'https://' + content
  if (format === 'codeBlock') content = content.replace(/\s|\x60/g, '')
  let id: string | undefined
  if (format === 'reference') {
    const stem = 'enlace-'
    let index = 1
    while (markdown.includes(stem + index)) index++
    id = stem + index
  }
  return { text: label.value.trim(), value: content, id }
}

function encode(text: string) {
  if (text === saved) return originalRaw
  const result = originalRaw.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text
  return originalRaw.startsWith('\uFEFF') ? '\uFEFF' + result : result
}

async function setDocument(file?: DocumentFile) {
  const previous = info
  info = file ? { id: file.id, name: file.name } : null
  browserName = null
  originalRaw = file?.content ?? ''
  saved = normalize(originalRaw)
  markdown = saved
  fromVisual = null
  source.value = markdown
  switchTab(tab)
  renderStatus()
  if (previous) await native?.release(previous.id)
}

async function save() {
  readVisual()
  const raw = encode(markdown)
  if (native) {
    if (info && markdown === saved) return true
    const result = await native.save(info?.id ?? null, raw)
    if (!result) return false
    info = result
  } else {
    const url = URL.createObjectURL(new Blob([raw], { type: 'text/markdown;charset=utf-8' }))
    const download = document.createElement('a')
    browserName ??= t('untitled') + '.md'
    download.href = url
    download.download = browserName
    download.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  saved = markdown
  originalRaw = raw
  if (tab !== 0 || visualAllowed) showNotice(native ? null : 'downloadStarted')
  renderStatus()
  return true
}

async function confirmChange() {
  readVisual()
  if (markdown === saved) return true
  const decision = await new Promise<string>(resolve => {
    unsaved.returnValue = 'cancel'
    unsaved.addEventListener('close', () => resolve(unsaved.returnValue), { once: true })
    unsaved.showModal()
  })
  if (decision === 'save') return save()
  return decision === 'discard'
}

async function run(action: () => Promise<unknown>) {
  if (busy || modalOpen()) return
  busy = true
  updateFormatAvailability()
  source.readOnly = true
  newButton.disabled = openButton.disabled = saveButton.disabled = true
  editor.action(ctx => ctx.get(editorViewCtx).setProps({ editable: () => false }))
  try {
    await action()
  } catch (error) {
    showNotice(errorMessage(error), true)
  } finally {
    busy = false
    updateFormatAvailability()
    source.readOnly = false
    newButton.disabled = openButton.disabled = saveButton.disabled = false
    editor.action(ctx => ctx.get(editorViewCtx).setProps({ editable: () => visualAllowed }))
    drainPending()
  }
}

function drainPending() {
  if (!native || busy || modalOpen() || !editor) return
  const files = native
  void files.hasPending().then(pending => {
    if (!pending || busy || modalOpen()) return
    void run(async () => {
      if (!await confirmChange()) {
        await files.discardPending()
        return
      }
      const file = await files.takePending()
      if (file) await setDocument(file)
    })
  }).catch(() => showNotice('checkPendingFailed', true))
}

function focusEditor() {
  if (tab === 1) source.focus()
  else if (visualAllowed) editor.action(ctx => ctx.get(editorViewCtx).focus())
  else bothTabs[0].focus()
}

function newFile() {
  void run(async () => {
    if (!await confirmChange()) return
    await setDocument()
  }).then(() => { if (!busy) focusEditor() })
}

function openFile() {
  void run(async () => {
    if (!await confirmChange()) return
    if (native) {
      const file = await native.select()
      if (file) await setDocument(file)
    } else browserPicker.click()
  })
}

function closeApp() {
  void run(async () => {
    if (await confirmChange()) await native?.close()
  })
}

async function editDocument(command: ClipboardCommand | 'undo' | 'redo' | 'selectAll') {
  if (busy || modalOpen() || (tab === 0 && !visualAllowed)) return
  focusEditor()
  if (command === 'undo' || command === 'redo') {
    if (tab === 1) {
      document.execCommand(command)
      updateMarkdown(source.value)
    } else {
      editor.action(callCommand(command === 'undo' ? undoCommand.key : redoCommand.key))
      readVisual()
    }
    return
  }
  if (command === 'selectAll') {
    if (tab === 1) source.select()
    else editor.action(ctx => {
      const view = ctx.get(editorViewCtx)
      view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)))
    })
    return
  }
  if (native) await native.clipboard(command)
  else if (command !== 'paste') document.execCommand(command)
  else {
    const value = await navigator.clipboard.readText()
    if (tab === 1) {
      if (!document.execCommand('insertText', false, value)) source.setRangeText(value, source.selectionStart, source.selectionEnd, 'end')
      updateMarkdown(source.value)
    } else editor.action(ctx => ctx.get(editorViewCtx).pasteText(value))
  }
}

async function loadBrowserFile(file: File) {
  const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer())
  await setDocument()
  browserName = file.name
  originalRaw = raw
  saved = normalize(raw)
  updateMarkdown(saved)
  switchTab(tab)
}

function connectFileDrop() {
  function showDropTarget(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    event.stopPropagation()
    const unavailable = busy || modalOpen()
    event.dataTransfer.dropEffect = unavailable ? 'none' : 'copy'
    dropArea.hidden = unavailable
  }

  window.addEventListener('dragenter', showDropTarget, true)
  window.addEventListener('dragover', showDropTarget, true)
  window.addEventListener('dragleave', event => {
    if (!event.relatedTarget) dropArea.hidden = true
  }, true)
  window.addEventListener('blur', () => { dropArea.hidden = true })
  window.addEventListener('drop', event => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    event.stopPropagation()
    dropArea.hidden = true
    if (busy || modalOpen()) return

    const files = event.dataTransfer.files
    if (files.length !== 1) {
      showNotice('dropOne', true)
      return
    }
    const file = files[0]
    if (!/\.(md|markdown)$/i.test(file.name)) {
      showNotice('dropMarkdown', true)
      return
    }
    void run(async () => {
      if (!await confirmChange()) return
      if (native) await setDocument(await native.openDropped(file))
      else await loadBrowserFile(file)
      focusEditor()
    })
  }, true)
}

async function start() {
  const onMac = navigator.userAgent.includes('Macintosh')
  function shortcutText(key: string) {
    if (onMac && key === 'Y') return '⌘⇧Z'
    return (onMac ? '⌘' : 'Ctrl+') + key
  }
  function shortcutHint(button: HTMLElement | null, label: Message, key: string) {
    button?.setAttribute('title', t(label) + ' (' + shortcutText(key) + ')')
    button?.setAttribute('aria-keyshortcuts', (onMac ? 'Meta+' : 'Control+') + key)
  }
  await connectLanguage(optionsDialog, () => {
    host.style.setProperty('--visual-placeholder', JSON.stringify(t('visualPlaceholder')))
    editor?.action(ctx => {
      const view = ctx.get(editorViewCtx)
      view.setProps({ attributes: { ...view.props.attributes, 'aria-label': t('visualLabel') } })
    })
    element('about-version').textContent = t('version') + ' ' + version
    element('appearance-status').textContent = t('appearanceSaveFailed')
    if (noticeMessage) notice.textContent = t(noticeMessage)
    shortcutHint(newButton, 'newFile', 'N')
    shortcutHint(openButton, 'open', 'O')
    shortcutHint(saveButton, 'save', 'S')
    shortcutHint(formatting.querySelector('[data-format="bold"]'), 'bold', 'B')
    shortcutHint(formatting.querySelector('[data-format="italic"]'), 'italic', 'I')
    for (const button of bothTabs) shortcutHint(button, 'switchTab', 'Tab')
    renderStatus()
  })
  connectAppearance(optionsDialog)
  editor = await Editor.make()
    .config(ctx => {
      ctx.set(rootCtx, host)
      ctx.set(rootAttrsCtx, { class: 'milkdown' })
      ctx.set(defaultValueCtx, '')
      ctx.update(editorViewOptionsCtx, options => ({
        ...options,
        attributes: { role: 'textbox', 'aria-label': t('visualLabel'), 'aria-multiline': 'true' },
      }))
      ctx.get(listenerCtx).updated(() => readVisual())
    })
    .use(commonmark)
    .use(visualTables)
    .use(referenceDefinition)
    .use(referenceLink)
    .use(history)
    .use(listener)
    .create()

  host.setAttribute('aria-busy', 'false')
  switchTab(0)
  const top = element('top-tools')
  const hideTouchMenu = connectToolPanel(top, element('show-tools'))
  function edit(command: Parameters<typeof editDocument>[0]) {
    void editDocument(command).catch(() => showNotice('editFailed', true))
  }
  const commands: Record<string, () => void> = {
    'new-file': newFile,
    'open-file': openFile,
    'save-file': () => void run(save),
    'exit-app': closeApp,
    'undo-edit': () => edit('undo'),
    'redo-edit': () => edit('redo'),
    'cut-edit': () => edit('cut'),
    'copy-edit': () => edit('copy'),
    'paste-edit': () => edit('paste'),
    'select-edit': () => edit('selectAll'),
    'options-edit': () => optionsDialog.showModal(),
    'shortcut-help': () => shortcutDialog.showModal(),
    'about-help': () => aboutDialog.showModal(),
  }
  const focusMenu = connectMenuBar(top, element('tools'), command => commands[command]?.(), focusEditor, hideTouchMenu)
  element<HTMLImageElement>('about-icon').src = appIcon
  element<HTMLButtonElement>('exit-app').disabled = !native
  element('report-bug').addEventListener('click', () => {
    void native?.openBugReport().catch(() => showNotice('reportOpenFailed', true))
  })
  for (const dialog of [aboutDialog, shortcutDialog, optionsDialog]) {
    dialog.addEventListener('close', () => {
      focusEditor()
      drainPending()
    })
  }
  const closeFormat = connectToolPanel(element('bottom-tools'), element('show-format'))
  async function applyFormat(format: Format) {
    if (busy || formatDialog.open || (tab === 0 && !visualAllowed)) return
    const data = formatFields[format] ? await collectFormatData(format) : {}
    if (!data) {
      focusEditor()
      drainPending()
      return
    }
    if (tab === 1) {
      formatSource(source, format, data)
      updateMarkdown(source.value)
    } else {
      formatVisual(editor, format, data)
      focusEditor()
      readVisual()
    }
    closeFormat()
    drainPending()
  }
  formatting.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
    button.addEventListener('mousedown', event => event.preventDefault())
    button.addEventListener('click', () => {
      void applyFormat(button.dataset.format as Format).catch(() => showNotice('formatFailed', true))
    })
  })
  host.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('a')) event.preventDefault()
  })

  bothTabs.forEach((button, index) => {
    button.addEventListener('click', () => switchTab(index))
    button.addEventListener('keydown', event => {
      const targets: Record<string, number> = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }
      if (!(event.key in targets)) return
      event.preventDefault()
      const next = targets[event.key]
      switchTab(next)
      bothTabs[next].focus()
    })
  })
  source.addEventListener('input', () => updateMarkdown(source.value))
  browserPicker.addEventListener('change', () => {
    const file = browserPicker.files?.[0]
    browserPicker.value = ''
    if (!file) return
    void run(() => loadBrowserFile(file))
  })
  connectFileDrop()

  document.querySelectorAll<HTMLElement>('kbd[data-shortcut]').forEach(label => {
    const key = label.dataset.shortcut ?? ''
    label.textContent = shortcutText(key)
    const shortcut = onMac && key === 'Y' ? 'Meta+Shift+Z' : (onMac ? 'Meta+' : 'Control+') + key
    label.closest('button')?.setAttribute('aria-keyshortcuts', shortcut)
  })

  const shortcuts: Record<string, () => void> = {
    n: newFile,
    o: openFile,
    s: () => void run(save),
    b: () => void applyFormat('bold'),
    i: () => void applyFormat('italic'),
    tab: () => {
      if (busy) return
      switchTab(1 - tab)
      if (tab === 0 && !visualAllowed) bothTabs[0].focus()
      else focusEditor()
    },
  }
  window.addEventListener('keydown', event => {
    if (event.isComposing || modalOpen()) return
    if (event.key === 'F10' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      event.preventDefault()
      focusMenu()
      return
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return
    if (event.shiftKey && event.key !== 'Tab') return
    const action = shortcuts[event.key.toLowerCase()]
    if (!action) return
    event.preventDefault()
    event.stopPropagation()
    action()
  }, true)
  if (native) {
    native.onClose(closeApp)
  }
  native?.onOpen(drainPending)
  if (!native) {
    window.addEventListener('beforeunload', event => {
      readVisual()
      if (markdown !== saved) event.preventDefault()
    })
  }
  renderStatus()
  drainPending()
}

void start().catch(() => showNotice('editorFailed', true))
