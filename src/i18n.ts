import es from '../locales/es.json'
import en from '../locales/en.json'

export type Message = keyof typeof es
export type Language = 'es' | 'en'
const messages: Record<Language, Record<Message, string>> = { es, en }

export const isLanguage = (value: unknown): value is Language => value === 'es' || value === 'en'

export function t(message: Message) {
  return messages[document.documentElement.lang === 'en' ? 'en' : 'es'][message]
}

export function errorMessage(error: unknown): Message {
  if (error instanceof Error && Object.hasOwn(es, error.message)) return error.message as Message
  return 'actionFailed'
}

export function applyLanguage(language: Language) {
  document.documentElement.lang = language
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach(element => {
    element.textContent = t(element.dataset.i18n as Message)
  })
  for (const attribute of ['aria-label', 'title', 'placeholder']) {
    const key = 'data-i18n-' + attribute
    document.querySelectorAll('[' + key + ']').forEach(element => {
      element.setAttribute(attribute, t(element.getAttribute(key) as Message))
    })
  }
}
