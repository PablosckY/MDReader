import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { _electron as electron } from 'playwright-core'
import electronPath from 'electron'

const cache = path.resolve('.build-cache')
await mkdir(cache, { recursive: true })
const temp = await mkdtemp(path.join(cache, 'test-'))
const input = path.join(temp, 'Notas de proyecto.md')
const newFile = path.join(temp, 'Documento nuevo.md')
const secondFile = path.join(temp, 'Otra nota.md')
const htmlFile = path.join(temp, 'Con HTML.md')
const droppedFile = path.join(temp, 'Arrastrado.md')
const invalidFile = path.join(temp, 'Texto.txt')
const profilePath = path.join(temp, 'profile')
const appearanceFile = path.join(profilePath, 'appearance.json')
const languageFile = path.join(profilePath, 'language.json')
const content = '# Notas de proyecto\r\n\r\nOrganiza **las ideas** y vuelve a ellas cuando quieras.\r\n\r\n## Próximos pasos\r\n\r\n- Revisar el borrador\r\n- Añadir referencias\r\n\r\n> Las buenas ideas empiezan con una nota.\r\n'
await writeFile(input, '\uFEFF' + content)
await writeFile(secondFile, '# Otra nota\n')
await writeFile(htmlFile, '# Nota con HTML\n\n<!-- conservar -->\n')
await writeFile(droppedFile, '# Archivo arrastrado\n\nTexto arrastrado.\n')
await writeFile(invalidFile, 'Texto que no se debe abrir')
await mkdir(profilePath)
await writeFile(appearanceFile, '{"style":"dark"}\n')

const packaged = process.argv[2] ? path.resolve(process.argv[2]) : null
const executablePath = packaged ?? electronPath
const profile = '--user-data-dir=' + profilePath
const baseArgs = packaged ? [profile] : ['.', profile]
const app = await electron.launch({ executablePath, args: [...baseArgs, input] })
let englishPreference

try {
  const page = await app.firstWindow()
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const editor = page.getByRole('textbox', { name: 'Editor visual Markdown' })
  const code = page.getByRole('textbox', { name: 'Código Markdown' })
  const codeTab = page.getByRole('tab', { name: 'Código' })
  const visualTab = page.getByRole('tab', { name: 'Visual', exact: true })
  const save = page.locator('#save-file')
  const newButton = page.locator('#new-file')
  const tools = page.locator('#tools')
  const windowsTitleBar = process.platform === 'win32'
  const reportButton = page.getByRole('button', { name: 'Reportar un error', exact: true })
  const formatting = page.locator('#formatting')
  const opacity = locator => locator.evaluate(el => getComputedStyle(el).opacity)
  const revealTools = () => page.mouse.move(16, 3)
  const revealFormat = async () => {
    const bounds = await page.locator('#bottom-tools').boundingBox()
    await page.mouse.move(bounds.x + 16, bounds.y + bounds.height - 2)
  }
  const dismissTools = () => page.mouse.move(16, 130)
  const openMenu = async name => {
    await page.waitForFunction(() => !document.getElementById('open-file').disabled)
    await revealTools()
    await page.waitForFunction(() => getComputedStyle(document.getElementById('tools')).opacity === '1')
    assert.equal(await opacity(formatting), '0')
    const menu = tools.getByRole('menuitem', { name, exact: true })
    const bounds = await menu.boundingBox()
    const x = bounds.x + bounds.width / 2
    await page.mouse.move(x, 3)
    await page.mouse.move(x, bounds.y + bounds.height / 2, { steps: 5 })
    if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click()
    await tools.getByRole('menu', { name, exact: true }).waitFor()
  }
  const clickTool = async (button, menu = 'Archivo') => {
    await openMenu(menu)
    await button.click()
  }
  const clickFormat = async name => {
    await revealFormat()
    assert.equal(await opacity(formatting), '1')
    assert.equal(await opacity(tools), windowsTitleBar ? '1' : '0')
    const tabStrip = await page.getByRole('tablist').boundingBox()
    const trigger = formatting.getByRole('button', { name, exact: true })
    const bounds = await trigger.boundingBox()
    assert.ok(Math.abs(bounds.y + bounds.height / 2 - tabStrip.y - tabStrip.height / 2) < 3)
    await trigger.click()
  }
  const waitForDocument = name => page.waitForFunction(
    name => document.title === name + ' · MDReader', name,
  )

  await editor.getByRole('heading', { name: 'Notas de proyecto' }).waitFor()
  await waitForDocument('Notas de proyecto.md')
  if (windowsTitleBar) {
    const captionFits = () => page.evaluate(() => {
      const overlay = navigator.windowControlsOverlay
      if (!overlay?.visible) return false
      const space = overlay.getTitlebarAreaRect()
      const bar = document.getElementById('tools').getBoundingClientRect()
      const report = document.getElementById('report-bug').getBoundingClientRect()
      return space.width > 0 && space.width < innerWidth &&
        bar.left >= space.left - 1 && bar.right <= space.right + 1 &&
        bar.top >= space.top - 1 && bar.bottom <= space.bottom + 1 &&
        report.right <= space.right && space.right - report.right <= 8 &&
        report.left >= bar.right && report.top >= space.top && report.bottom <= space.bottom
    })
    assert.ok(await captionFits())
    assert.equal(await page.locator('#window-caption').innerText(), 'Notas de proyecto.md · MDReader')
    const dragRegion = locator => locator.evaluate(el => {
      const style = getComputedStyle(el)
      return style.getPropertyValue('app-region') || style.getPropertyValue('-webkit-app-region')
    })
    assert.equal(await dragRegion(page.locator('#top-tools')), 'drag')
    assert.equal(await dragRegion(tools), 'no-drag')
    assert.equal(await dragRegion(reportButton), 'no-drag')
    assert.equal(await reportButton.locator('svg').count(), 1)
    assert.equal(await reportButton.innerText(), '')
    assert.equal(await reportButton.getAttribute('title'), 'Reportar un error')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize())
    assert.ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized()))
    assert.ok(await captionFits())
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].unmaximize())
  }
  await dismissTools()
  assert.equal(await opacity(tools), windowsTitleBar ? '1' : '0')
  assert.equal(await opacity(formatting), '0')
  await page.keyboard.press('Tab')
  assert.equal(await opacity(tools), '1')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'file-menu')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'edit-menu')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'shortcut-help')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  const about = page.getByRole('dialog', { name: 'Acerca de MDReader' })
  await about.waitFor()
  const appVersion = JSON.parse(await readFile('package.json', 'utf8')).version
  assert.equal(await about.locator('#about-version').innerText(), 'Versión ' + appVersion)
  await page.waitForFunction(() => document.querySelector('#about-icon').naturalWidth === 512)
  await about.getByRole('button', { name: 'Cerrar' }).click()
  await about.waitFor({ state: 'hidden' })

  await openMenu('Edición')
  const editMenu = tools.getByRole('menu', { name: 'Edición', exact: true })
  await editMenu.getByRole('separator').waitFor()
  const optionsItem = editMenu.getByRole('menuitem', { name: 'Opciones…', exact: true })
  assert.ok(await optionsItem.evaluate(el => el.previousElementSibling?.getAttribute('role') === 'separator'))
  await optionsItem.click()
  const options = page.getByRole('dialog', { name: 'Opciones', exact: true })
  const styleOptions = options.getByRole('group', { name: 'Estilo' })
  await styleOptions.waitFor()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  assert.ok(await styleOptions.getByRole('radio', { name: 'Oscuro' }).isChecked())
  assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme), 'dark')
  for (const [label, style] of [['Claro', 'light'], ['Oscuro', 'dark'], ['Sistema', 'system']]) {
    const choice = styleOptions.getByRole('radio', { name: label, exact: true })
    await choice.check()
    await page.waitForFunction(() => !document.getElementById('appearance-options').disabled)
    assert.ok(await choice.isChecked())
    assert.equal(await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource), style)
    assert.equal(JSON.parse(await readFile(appearanceFile, 'utf8')).style, style)
    const expected = style === 'system'
      ? await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : style
    assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme), expected)
  }
  await options.getByRole('button', { name: 'Cerrar' }).click()
  await options.waitFor({ state: 'hidden' })

  if (windowsTitleBar) {
    await app.evaluate(({ shell }) => {
      const original = shell.openExternal
      globalThis.reportCheck = new Promise((resolve, reject) => {
        let deadline
        shell.openExternal = async url => {
          shell.openExternal = original
          clearTimeout(deadline)
          resolve(url)
        }
        deadline = setTimeout(() => reject(new Error('The report link did not open.')), 7000)
      })
      globalThis.reportCheck.catch(() => {})
    })
    await reportButton.click()
    const opened = await app.evaluate(() => globalThis.reportCheck)
    const form = new URL(opened)
    assert.equal(form.origin, 'https://docs.google.com')
    assert.match(form.pathname, /^\/forms\/d\/e\/[\w-]+\/viewform$/)
    assert.deepEqual([...form.searchParams], [['usp', 'pp_url'], ['entry.2008892872', appVersion]])
    assert.ok(!opened.includes('@'))
    assert.equal(await page.getByRole('dialog').count(), 0)
  }

  await clickTool(optionsItem, 'Edición')
  await options.getByRole('combobox', { name: 'Idioma' }).selectOption('en')
  const englishOptions = page.getByRole('dialog', { name: 'Options', exact: true })
  await englishOptions.getByRole('group', { name: 'Appearance' }).waitFor()
  assert.equal(await englishOptions.getByRole('combobox', { name: 'Language' }).inputValue(), 'en')
  englishPreference = await readFile(languageFile, 'utf8')
  assert.equal(JSON.parse(englishPreference).language, 'en')
  await englishOptions.getByRole('button', { name: 'Close' }).click()
  const englishEditor = page.getByRole('textbox', { name: 'Visual Markdown editor' })
  await englishEditor.getByRole('heading', { name: 'Notas de proyecto' }).waitFor()
  await englishEditor.focus()
  assert.equal(await englishEditor.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
  await page.getByRole('tab', { name: 'Code', exact: true }).click()
  const englishCode = page.getByRole('textbox', { name: 'Markdown source' })
  await englishCode.focus()
  assert.equal(await englishCode.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
  assert.equal(await englishCode.getAttribute('placeholder'), 'Write Markdown…')
  assert.equal(await englishCode.inputValue(), content.replace(/\r\n/g, '\n'))
  await clickFormat('Link')
  const linkDialog = page.getByRole('dialog', { name: 'Link', exact: true })
  await linkDialog.getByRole('textbox', { name: 'Address', exact: true }).waitFor()
  await linkDialog.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('tab', { name: 'Visual', exact: true }).click()
  await app.evaluate(({ dialog }) => {
    const original = dialog.showOpenDialog
    dialog.showOpenDialog = async (_window, options) => {
      globalThis.pickerCheck = options
      dialog.showOpenDialog = original
      return { canceled: true, filePaths: [] }
    }
  })
  await clickTool(tools.getByRole('menuitem', { name: 'Open…', exact: true }), 'File')
  await page.waitForFunction(() => !document.getElementById('open-file').disabled)
  const pickerOptions = await app.evaluate(() => globalThis.pickerCheck)
  assert.equal(pickerOptions.title, 'Open Markdown file')
  assert.equal(pickerOptions.buttonLabel, 'Open')
  if (windowsTitleBar) {
    await app.evaluate(({ shell }) => {
      const original = shell.openExternal
      shell.openExternal = async () => {
        shell.openExternal = original
        throw new Error('Simulated browser launch failure')
      }
    })
    const bug = page.getByRole('button', { name: 'Report a bug', exact: true })
    await bug.click()
    await page.getByRole('status').getByText('Could not open the bug report form.').waitFor()
  }
  await clickTool(tools.getByRole('menuitem', { name: 'Options…', exact: true }), 'Edit')
  await englishOptions.getByRole('combobox', { name: 'Language' }).selectOption('es')
  await options.getByRole('button', { name: 'Cerrar' }).click()
  assert.equal(JSON.parse(await readFile(languageFile, 'utf8')).language, 'es')
  if (windowsTitleBar) {
    await page.getByRole('status').getByText('No se pudo abrir el formulario de informes.').waitFor()
    await codeTab.click()
    await visualTab.click()
  }

  const viewport = await page.locator('body').boundingBox()
  const surface = await editor.boundingBox()
  const tabs = await page.getByRole('tablist').boundingBox()
  assert.ok(surface.width >= viewport.width - 20 && surface.height > viewport.height * 0.85)
  assert.ok(Math.abs(tabs.x + tabs.width / 2 - viewport.width / 2) < 2)
  assert.ok(tabs.y + tabs.height >= viewport.height - 10)
  assert.deepEqual(await formatting.locator('button').evaluateAll(buttons => buttons.map(button => button.dataset.format)), [
    'heading1', 'heading2', 'heading3', 'heading4', 'heading5', 'heading6', 'paragraph', 'bold', 'italic', 'inlineCode',
    'list', 'ordered', 'quote', 'codeBlock', 'rule', 'lineBreak', 'link', 'autoLink', 'image', 'table', 'reference', 'comment',
  ])
  await codeTab.click()
  assert.equal(await code.inputValue(), content.replace(/\r\n/g, '\n'))
  await visualTab.click()
  await clickTool(save)
  assert.equal(await readFile(input, 'utf8'), '\uFEFF' + content)
  await mkdir('release', { recursive: true })
  await dismissTools()
  assert.equal(await opacity(tools), windowsTitleBar ? '1' : '0')
  assert.equal(await opacity(formatting), '0')
  await revealFormat()
  await page.screenshot({ path: path.resolve('release/Prototipo-Windows.png') })

  await codeTab.click()
  await code.fill('Texto con formato')
  await clickTool(page.locator('#select-edit'), 'Edición')
  assert.deepEqual(await code.evaluate(el => [el.selectionStart, el.selectionEnd]), [0, 'Texto con formato'.length])
  await app.evaluate(({ BrowserWindow }) => {
    const contents = BrowserWindow.getAllWindows()[0].webContents
    const actions = ['cut', 'copy', 'paste']
    contents.testClipboard = { actions, originals: actions.map(action => contents[action]), calls: [] }
    for (const action of actions) {
      const record = () => contents.testClipboard.calls.push(action)
      contents[action] = record
      if (contents[action] !== record) throw new Error('Clipboard test could not intercept ' + action)
    }
  })
  for (const action of ['cut', 'copy', 'paste']) {
    await clickTool(page.locator('#' + action + '-edit'), 'Edición')
  }
  const clipboardCommands = await app.evaluate(({ BrowserWindow }) => {
    const contents = BrowserWindow.getAllWindows()[0].webContents
    const { actions, originals, calls } = contents.testClipboard
    actions.forEach((action, index) => { contents[action] = originals[index] })
    delete contents.testClipboard
    return calls
  })
  assert.deepEqual(clipboardCommands, ['cut', 'copy', 'paste'])
  await code.press('ControlOrMeta+A')
  const formats = [
    ['Negrita', '**Texto con formato**'],
    ['Cursiva', '_Texto con formato_'],
    ['Título 1', '# Texto con formato'],
    ['Lista con viñetas', '- Texto con formato'],
    ['Cita', '> Texto con formato'],
  ]
  for (const [name, expected] of formats) {
    await code.fill('Texto con formato')
    await code.press('ControlOrMeta+A')
    await clickFormat(name)
    assert.equal(await code.inputValue(), expected)
  }
  await clickTool(page.locator('#undo-edit'), 'Edición')
  assert.equal(await code.inputValue(), 'Texto con formato')
  await clickTool(page.locator('#redo-edit'), 'Edición')
  assert.equal(await code.inputValue(), '> Texto con formato')
  await clickTool(page.locator('#undo-edit'), 'Edición')
  await code.press('ControlOrMeta+A')
  await code.press('ControlOrMeta+B')
  assert.equal(await code.inputValue(), '**Texto con formato**')
  await code.press('ControlOrMeta+B')
  await code.press('ControlOrMeta+I')
  assert.equal(await code.inputValue(), '_Texto con formato_')
  await code.fill('# Título desde código\n\nPárrafo original.\n')
  await visualTab.click()
  await editor.getByRole('heading', { name: 'Título desde código' }).waitFor()
  await editor.getByText('Párrafo original.').click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' Editado visualmente.')
  await clickTool(page.locator('#undo-edit'), 'Edición')
  await editor.getByText('Párrafo original.', { exact: true }).waitFor()
  await clickTool(page.locator('#redo-edit'), 'Edición')
  await editor.getByText('Párrafo original. Editado visualmente.', { exact: true }).waitFor()
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press('ControlOrMeta+B')
  assert.equal(await editor.locator('strong').textContent(), 'Párrafo original. Editado visualmente.')
  await codeTab.click()
  assert.match(await code.inputValue(), /Editado visualmente/)
  await visualTab.click()
  await clickTool(save)
  await waitForDocument('Notas de proyecto.md')
  assert.equal(await readFile(input, 'utf8'), '\uFEFF# Título desde código\r\n\r\n**Párrafo original. Editado visualmente.**\r\n')

  await codeTab.click()
  await code.fill('Cambios aún sin guardar')
  await page.keyboard.press('ControlOrMeta+N')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
  assert.equal(await code.inputValue(), 'Cambios aún sin guardar')
  await clickTool(newButton)
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
  await waitForDocument('Sin título')
  assert.equal(await code.inputValue(), '')

  await app.evaluate(({ dialog }, filename) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: filename })
  }, newFile)
  await code.fill('# Documento nuevo\n')
  await clickTool(save)
  await waitForDocument('Documento nuevo.md')
  assert.equal(await readFile(newFile, 'utf8'), '# Documento nuevo\n')

  const secondProcess = spawn(executablePath, [...baseArgs, secondFile], { windowsHide: true, stdio: 'ignore' })
  await waitForDocument('Otra nota.md')
  assert.equal(await code.inputValue(), '# Otra nota\n')
  secondProcess.unref()
  await writeFile(secondFile, '# Cambio externo\n')
  await code.fill('# Mis cambios\n')
  await clickTool(save)
  await page.getByRole('status').getByText(/cambió fuera/).waitFor()
  assert.equal(await readFile(secondFile, 'utf8'), '# Cambio externo\n')

  await app.evaluate(({ dialog }, filename) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filename] })
  }, htmlFile)
  await page.keyboard.press('ControlOrMeta+O')
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
  await waitForDocument('Con HTML.md')
  await visualTab.click()
  if ((await editor.getAttribute('contenteditable')) === 'false') {
    await page.getByRole('status').getByText(/conservar el contenido/).waitFor()
  }
  await codeTab.click()
  assert.match(await code.inputValue(), /<!-- conservar -->/)

  const cdp = await page.context().newCDPSession(page)
  async function dropFile(filename) {
    await page.waitForFunction(() => !document.getElementById('open-file').disabled)
    const event = { x: 200, y: 150, data: { items: [], files: [filename], dragOperationsMask: 1 } }
    await cdp.send('Input.dispatchDragEvent', { ...event, type: 'dragEnter' })
    await cdp.send('Input.dispatchDragEvent', { ...event, type: 'dragOver' })
    await page.locator('#drop-area').waitFor({ state: 'visible' })
    await cdp.send('Input.dispatchDragEvent', { ...event, type: 'drop' })
    await page.locator('#drop-area').waitFor({ state: 'hidden' })
  }
  await dropFile(invalidFile)
  await page.getByRole('status').getByText(/Suelta un archivo .md/).waitFor()
  await code.fill('Mantener mis cambios')
  await dropFile(droppedFile)
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
  assert.equal(await code.inputValue(), 'Mantener mis cambios')
  await dropFile(droppedFile)
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
  await waitForDocument('Arrastrado.md')
  assert.match(await code.inputValue(), /Texto arrastrado/)
  await page.keyboard.press('ControlOrMeta+Tab')
  await editor.getByRole('heading', { name: 'Archivo arrastrado' }).waitFor()

  await dropFile(input)
  await editor.getByRole('heading', { name: 'Título desde código' }).waitFor()
  await page.keyboard.press('ControlOrMeta+Tab')
  await code.fill('# Guardado en el archivo soltado\n')
  await page.keyboard.press('ControlOrMeta+S')
  await waitForDocument('Notas de proyecto.md')
  assert.equal(await readFile(input, 'utf8'), '\uFEFF# Guardado en el archivo soltado\r\n')
  await cdp.detach()

  const insertWithValue = async (name, value) => {
    await clickFormat(name)
    await page.locator('#format-value').fill(value)
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
    await page.locator('#format-dialog').waitFor({ state: 'hidden' })
  }
  const literalMarkdown = '~~Palabra~~\n\n- [x] Pendiente\n\nhttps://example.com\n'
  await code.fill(literalMarkdown)
  await visualTab.click()
  assert.equal(await editor.getAttribute('contenteditable'), 'true')
  assert.match(await editor.innerText(), /~~Palabra~~[\s\S]*\[x\] Pendiente/)
  assert.equal(await editor.locator('a, del, input').count(), 0)
  await codeTab.click()
  assert.equal(await code.inputValue(), literalMarkdown)
  await code.fill('Contexto')
  await visualTab.click()
  await editor.getByText('Contexto').click()
  await insertWithValue('Referencia de enlace', 'https://example.com')
  await editor.locator('[data-reference="enlace-1"]').waitFor()
  await codeTab.click()
  assert.match(await code.inputValue(), /\[enlace-1\]: https:\/\/example.com/)
  await visualTab.click()
  assert.equal(await editor.getAttribute('contenteditable'), 'true')

  await codeTab.click()
  await code.fill('Tabla de ejemplo')
  await visualTab.click()
  await clickFormat('Tabla')
  await editor.locator('table').waitFor()
  await codeTab.click()
  assert.match(await code.inputValue(), /\|[\s\S]*\|/)
  await code.fill('| Nombre | Valor |\n| --- | ---: |\n| MDReader | 1 |\n')
  await visualTab.click()
  await editor.locator('table').getByText('MDReader').waitFor()
  await dismissTools()
  await page.keyboard.press('F10')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'file-menu')
  assert.equal(await opacity(tools), '1')
  await page.keyboard.press('Escape')
  await clickTool(page.locator('#exit-app'))
  await page.getByRole('dialog', { name: 'Cambios sin guardar' }).getByRole('button', { name: 'Cancelar' }).click()

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(390, 500))
  await page.waitForFunction(() => innerWidth <= 390)
  await revealFormat()
  const narrowTabs = await page.getByRole('tablist').boundingBox()
  const leftTools = await page.locator('.format-left').boundingBox()
  const rightTools = await page.locator('.format-right').boundingBox()
  assert.ok(leftTools.x >= 0 && leftTools.x + leftTools.width <= narrowTabs.x)
  assert.ok(rightTools.x >= narrowTabs.x + narrowTabs.width && rightTools.x + rightTools.width <= 390)
  const buttonsFit = () => formatting.locator('button').evaluateAll(buttons => buttons.every(button => {
    const box = button.getBoundingClientRect()
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight
  }))
  assert.ok(await buttonsFit())
  const compact = await page.context().newCDPSession(page)
  await compact.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 500, deviceScaleFactor: 1, mobile: false })
  await page.waitForFunction(() => innerWidth === 320)
  await revealFormat()
  assert.equal(await opacity(formatting), '1')
  assert.ok(await buttonsFit())
  await compact.detach()

  assert.deepEqual(errors, [])
} finally {
  await app.evaluate(({ BrowserWindow }) => {
    for (const window of BrowserWindow.getAllWindows()) window.destroy()
  }).catch(() => {})
  await app.close().catch(() => {})
}

await writeFile(languageFile, englishPreference)
const reopenedApp = await electron.launch({ executablePath, args: baseArgs })
try {
  const page = await reopenedApp.firstWindow()
  await page.getByRole('textbox', { name: 'Visual Markdown editor' }).waitFor({ timeout: 7000 })
  assert.equal(await page.title(), 'Untitled · MDReader')
  const visualPlaceholder = await page.locator('.milkdown .editor > p').evaluate(el => getComputedStyle(el, '::before').content)
  assert.equal(visualPlaceholder, '"Start writing…"')
} finally {
  await reopenedApp.close()
}
console.log('OK: enlace de Google Forms, interfaz bilingüe, edición sin recuadro, formatos, archivos y teclado.')
