const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell } = require('electron')
const { randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const fs = require('node:fs/promises')
const path = require('node:path')
const { fileURLToPath } = require('node:url')
const locales = { es: require('../locales/es.json'), en: require('../locales/en.json') }

const filters = [{ name: 'Markdown', extensions: ['md', 'markdown'] }]
const markdownExtension = /\.(md|markdown)$/i
const pending = []
const documents = new Map()
let window
let closing = false
let language = 'es'
const validAppearance = value => ['light', 'dark', 'system'].includes(value)
const validLanguage = value => value === 'es' || value === 'en'
const appearanceFile = () => path.join(app.getPath('userData'), 'appearance.json')
const languageFile = () => path.join(app.getPath('userData'), 'language.json')
const t = key => locales[language][key]
const bugReportForm = 'https://docs.google.com/forms/d/e/1FAIpQLSdaZ3s47ROw4INRJkVAiJGftbmm5abJdpIRP1q25_IKcIsG3A/viewform'
const bugReportVersionField = 'entry.2008892872'

function loadAppearance() {
  try {
    const { style } = JSON.parse(readFileSync(appearanceFile(), 'utf8'))
    if (validAppearance(style)) nativeTheme.themeSource = style
  } catch {
    // A missing or corrupt preference falls back to the system appearance.
  }
}

function loadLanguage() {
  try {
    const saved = JSON.parse(readFileSync(languageFile(), 'utf8')).language
    if (validLanguage(saved)) language = saved
  } catch {
    // Keep the Spanish default when there is no valid preference.
  }
}

function titleBarColors() {
  return nativeTheme.shouldUseDarkColors
    ? { color: '#202622', symbolColor: '#e7ede7' }
    : { color: '#fcfbf7', symbolColor: '#242b26' }
}

function updateWindowAppearance() {
  if (!window || window.isDestroyed()) return
  window.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#171c19' : '#fffefa')
  if (process.platform === 'win32') window.setTitleBarOverlay({ ...titleBarColors(), height: 36 })
}

function requestOpen(file) {
  pending.push(file)
  window?.webContents.send('document:available')
}

function sendArguments(argv, cwd) {
  for (const arg of argv.slice(app.isPackaged ? 1 : 2)) {
    if (arg.startsWith('-') || !markdownExtension.test(arg)) continue
    try {
      requestOpen(arg.startsWith('file:') ? fileURLToPath(arg) : path.resolve(cwd, arg))
    } catch {
      // Ignore malformed file URLs from the shell.
    }
  }
}

async function openDocument(file) {
  if (!markdownExtension.test(file)) throw new Error('chooseMarkdown')
  const actualPath = await fs.realpath(file)
  const stat = await fs.stat(actualPath)
  if (!stat.isFile()) throw new Error('notAFile')
  const bytes = await fs.readFile(actualPath)
  const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  const id = randomUUID()
  documents.set(id, { path: actualPath, original: content })
  return { id, name: path.basename(file), content }
}

async function replaceFile(file, content, original) {
  const existing = await fs.stat(file).catch((error) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  const temporary = path.join(path.dirname(file), '.' + randomUUID() + '.tmp')
  try {
    await fs.writeFile(temporary, content, { flag: 'wx', mode: existing?.mode ?? 0o666 })
    if (existing) await fs.chmod(temporary, existing.mode)
    if (original !== undefined && await fs.readFile(file, 'utf8') !== original) {
      throw new Error('fileChanged')
    }
    await fs.rename(temporary, file)
  } finally {
    await fs.unlink(temporary).catch(() => {})
  }
}

function registerHandlers() {
  function handle(channel, callback) {
    ipcMain.handle(channel, async (event, ...args) => {
      if (event.sender !== window?.webContents || event.senderFrame !== event.sender.mainFrame) {
        return { error: 'operationUnavailable' }
      }
      try {
        return { value: await callback(...args) }
      } catch (error) {
        const messages = {
          EACCES: 'fileReadPermission',
          EPERM: 'fileWritePermission',
          EBUSY: 'fileBusy',
          ENOENT: 'fileMissing',
          ERR_ENCODING_INVALID_ENCODED_DATA: 'fileEncoding',
        }
        if (Object.hasOwn(messages, error.code)) return { error: messages[error.code] }
        return { error: error.code ? 'fileAccessFailed' : error.message }
      }
    })
  }

  handle('document:select', async () => {
    const { filePaths } = await dialog.showOpenDialog(window, {
      title: t('openDialog'), buttonLabel: t('open'), filters, properties: ['openFile'],
    })
    return filePaths.length ? openDocument(filePaths[0]) : null
  })

  handle('document:drop', (filename) => {
    if (filename === '') throw new Error('dropFromManager')
    if (typeof filename !== 'string' || !path.isAbsolute(filename)) {
      throw new Error('invalidDropPath')
    }
    return openDocument(filename)
  })

  handle('document:pending', () => pending.length > 0)
  handle('document:take', () => pending.length ? openDocument(pending.shift()) : null)
  handle('document:discard-request', () => { pending.shift() })
  handle('document:release', (id) => { documents.delete(id) })

  handle('document:save', async (id, content) => {
    if (typeof content !== 'string') throw new Error('invalidDocument')
    const current = documents.get(id)
    if (id !== null && !current) throw new Error('reopenToSave')
    let file = current?.path
    if (!file) {
      const selected = await dialog.showSaveDialog(window, {
        title: t('saveDialog'), buttonLabel: t('save'), defaultPath: t('untitled') + '.md', filters,
      })
      if (selected.canceled || !selected.filePath) return null
      file = selected.filePath
      if (!markdownExtension.test(file)) throw new Error('markdownExtension')
      file = await fs.realpath(file).catch((error) => {
        if (error.code === 'ENOENT') return file
        throw error
      })
    }
    await replaceFile(file, content, current?.original)
    const documentId = id ?? randomUUID()
    documents.set(documentId, { path: file, original: content })
    return { id: documentId, name: path.basename(file) }
  })

  handle('editor:clipboard', (command) => {
    if (!['cut', 'copy', 'paste'].includes(command)) throw new Error('unknownEdit')
    window.webContents[command]()
  })

  handle('appearance:read', () => nativeTheme.themeSource)
  handle('appearance:write', async (style) => {
    if (!validAppearance(style)) throw new Error('unknownAppearance')
    await replaceFile(appearanceFile(), JSON.stringify({ style }) + '\n')
    nativeTheme.themeSource = style
    updateWindowAppearance()
  })

  handle('language:read', () => language)
  handle('language:write', async (next) => {
    if (!validLanguage(next)) throw new Error('unknownLanguage')
    await replaceFile(languageFile(), JSON.stringify({ language: next }) + '\n')
    language = next
  })

  handle('report:open-form', () => {
    const url = new URL(bugReportForm)
    url.searchParams.set('usp', 'pp_url')
    url.searchParams.set(bugReportVersionField, app.getVersion())
    return shell.openExternal(url.href)
  })

  handle('window:close', () => {
    closing = true
    setImmediate(() => window?.close())
  })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('open-file', (event, file) => {
    event.preventDefault()
    requestOpen(file)
    if (app.isReady() && !window) createWindow()
  })
  sendArguments(process.argv, process.cwd())
  app.on('second-instance', (_event, argv, cwd) => {
    sendArguments(argv, cwd)
    if (!window) createWindow()
    if (window.isMinimized()) window.restore()
    window.focus()
  })
  app.whenReady().then(() => {
    loadAppearance()
    loadLanguage()
    nativeTheme.on('updated', updateWindowAppearance)
    Menu.setApplicationMenu(null)
    registerHandlers()
    createWindow()
    app.on('activate', () => { if (!window) createWindow() })
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

function createWindow() {
  closing = false
  window = new BrowserWindow({
    title: app.getName(),
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    width: 1100,
    height: 780,
    minWidth: 390,
    minHeight: 420,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#171c19' : '#fffefa',
    ...(process.platform === 'win32' ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: { ...titleBarColors(), height: 36 },
    } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.on('close', (event) => {
    if (closing || !window.webContents || window.webContents.isLoading()) return
    event.preventDefault()
    window.webContents.send('window:close-request')
  })
  window.on('closed', () => {
    window = undefined
    documents.clear()
  })
  window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}
