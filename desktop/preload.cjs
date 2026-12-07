const { contextBridge, ipcRenderer, webUtils } = require('electron')

async function invoke(channel, ...args) {
  const { value, error } = await ipcRenderer.invoke(channel, ...args)
  if (error) throw new Error(error)
  return value
}

contextBridge.exposeInMainWorld('markdownFiles', {
  select: () => invoke('document:select'),
  openDropped: async (file) => {
    const filename = webUtils.getPathForFile(file)
    return invoke('document:drop', filename)
  },
  hasPending: () => invoke('document:pending'),
  takePending: () => invoke('document:take'),
  discardPending: () => invoke('document:discard-request'),
  release: (id) => invoke('document:release', id),
  save: (id, content) => invoke('document:save', id, content),
  clipboard: (command) => invoke('editor:clipboard', command),
  readAppearance: () => invoke('appearance:read'),
  writeAppearance: (style) => invoke('appearance:write', style),
  readLanguage: () => invoke('language:read'),
  writeLanguage: (language) => invoke('language:write', language),
  openBugReport: () => invoke('report:open-form'),
  close: () => invoke('window:close'),
  onOpen: (callback) => ipcRenderer.on('document:available', () => callback()),
  onClose: (callback) => ipcRenderer.on('window:close-request', () => callback()),
})
