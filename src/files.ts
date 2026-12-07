import type { Language } from './i18n'

export type DocumentInfo = { id: string; name: string }
export type DocumentFile = DocumentInfo & { content: string }
export type ClipboardCommand = 'cut' | 'copy' | 'paste'
export type Appearance = 'light' | 'dark' | 'system'

export interface MarkdownFiles {
  select(): Promise<DocumentFile | null>
  openDropped(file: File): Promise<DocumentFile>
  hasPending(): Promise<boolean>
  takePending(): Promise<DocumentFile | null>
  discardPending(): Promise<void>
  release(id: string): Promise<void>
  save(id: string | null, content: string): Promise<DocumentInfo | null>
  clipboard(command: ClipboardCommand): Promise<void>
  readAppearance(): Promise<Appearance>
  writeAppearance(style: Appearance): Promise<void>
  readLanguage(): Promise<Language>
  writeLanguage(language: Language): Promise<void>
  openBugReport(): Promise<void>
  close(): Promise<void>
  onOpen(callback: () => void): void
  onClose(callback: () => void): void
}

declare global {
  interface Window {
    markdownFiles?: MarkdownFiles
  }
}

export const native = window.markdownFiles
