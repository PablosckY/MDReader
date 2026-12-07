import { native, type Appearance } from './files'
import { applyLanguage, isLanguage, t, type Language } from './i18n'

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
const appearanceKey = 'mdreader-appearance'
const isAppearance = (value: unknown): value is Appearance =>
  value === 'light' || value === 'dark' || value === 'system'

export function connectAppearance(dialog: HTMLDialogElement) {
  const options = dialog.querySelector<HTMLFieldSetElement>('fieldset')!
  const choices = Array.from(options.querySelectorAll<HTMLInputElement>('input[type="radio"]'))
  const status = dialog.querySelector<HTMLElement>('#appearance-status')!
  let style: Appearance = 'system'

  function apply() {
    document.documentElement.dataset.theme = style === 'system'
      ? (systemDark.matches ? 'dark' : 'light')
      : style
    for (const choice of choices) choice.checked = choice.value === style
  }

  systemDark.addEventListener('change', apply)
  apply()
  async function load() {
    try {
      const saved = native ? await native.readAppearance() : localStorage.getItem(appearanceKey)
      if (isAppearance(saved)) style = saved
    } catch {
      // The app can follow the system if no preference can be read.
    }
    apply()
  }
  options.disabled = true
  void load().finally(() => { options.disabled = false })

  dialog.addEventListener('close', () => { status.hidden = true })
  options.addEventListener('change', event => {
    if (!(event.target instanceof HTMLInputElement) || !isAppearance(event.target.value)) return
    const next = event.target.value
    options.disabled = true
    status.hidden = true
    void (async () => {
      try {
        if (native) await native.writeAppearance(next)
        else localStorage.setItem(appearanceKey, next)
        style = next
      } catch {
        status.textContent = t('appearanceSaveFailed')
        status.hidden = false
      } finally {
        apply()
        options.disabled = false
        if (dialog.open) choices.find(choice => choice.checked)?.focus()
      }
    })()
  })
}

export async function connectLanguage(dialog: HTMLDialogElement, refresh: () => void) {
  const select = dialog.querySelector<HTMLSelectElement>('#language-select')!
  const status = dialog.querySelector<HTMLElement>('#language-status')!
  const key = 'mdreader-language'
  let language: Language = 'es'
  try {
    const saved = native ? await native.readLanguage() : localStorage.getItem(key)
    if (isLanguage(saved)) language = saved
  } catch {
    // Keep the Spanish default when preferences cannot be read.
  }

  function apply() {
    select.value = language
    applyLanguage(language)
    refresh()
  }
  apply()

  dialog.addEventListener('close', () => { status.hidden = true })
  select.addEventListener('change', async () => {
    const next = select.value
    if (!isLanguage(next)) return
    const hadFocus = document.activeElement === select
    select.disabled = true
    status.hidden = true
    try {
      if (native) await native.writeLanguage(next)
      else localStorage.setItem(key, next)
      language = next
      apply()
    } catch {
      select.value = language
      status.textContent = t('languageSaveFailed')
      status.hidden = !dialog.open
    } finally {
      select.disabled = false
      if (hadFocus && dialog.open && document.activeElement === document.body) select.focus()
    }
  })
}
