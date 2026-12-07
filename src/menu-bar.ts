export function connectMenuBar(
  region: HTMLElement,
  bar: HTMLElement,
  onCommand: (id: string) => void,
  returnToEditor: () => void,
  hideTouchMenu: () => void,
) {
  const triggers = Array.from(bar.querySelectorAll<HTMLButtonElement>('[aria-haspopup="menu"]'))
  const panels = triggers.map(trigger =>
    document.getElementById(trigger.getAttribute('aria-controls') ?? '') as HTMLElement,
  )
  let active = 0
  let expanded = false

  function items() {
    return Array.from(panels[active].querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
  }

  function show(index: number, open: boolean) {
    active = (index + triggers.length) % triggers.length
    expanded = open
    region.dataset.menuOpen = String(open)
    triggers.forEach((trigger, i) => {
      trigger.tabIndex = i === active ? 0 : -1
      trigger.setAttribute('aria-expanded', String(expanded && i === active))
      panels[i].hidden = !expanded || i !== active
    })
  }

  function focusTrigger() {
    triggers[active].focus()
  }

  function leave() {
    show(active, false)
    hideTouchMenu()
    returnToEditor()
  }

  triggers.forEach((trigger, index) => {
    trigger.addEventListener('click', event => {
      const open = !expanded || index !== active
      show(index, open)
      if (event.detail === 0 && open) items()[0]?.focus()
    })
  })

  bar.addEventListener('mousedown', event => {
    if (event.target instanceof Element && event.target.closest('button')) event.preventDefault()
  })
  bar.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>('.menu-items > button')
    if (!button || button.disabled) return
    leave()
    onCommand(button.id)
  })

  document.addEventListener('pointerdown', event => {
    if (event.target instanceof Node && !region.contains(event.target)) show(active, false)
  })
  region.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !region.contains(event.relatedTarget)) show(active, false)
  })

  bar.addEventListener('keydown', event => {
    const atTrigger = triggers.includes(event.target as HTMLButtonElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (expanded) {
        show(active, false)
        focusTrigger()
      } else leave()
      return
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      const direction = event.key === 'ArrowRight' ? 1 : -1
      show(active + direction, expanded)
      if (expanded) items()[0]?.focus()
      else focusTrigger()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (atTrigger) {
      if (event.key === 'Home' || event.key === 'End') {
        show(event.key === 'Home' ? 0 : triggers.length - 1, false)
        focusTrigger()
        return
      }
      show(active, true)
      const available = items()
      available[event.key === 'ArrowDown' ? 0 : available.length - 1]?.focus()
      return
    }
    const available = items()
    const current = available.indexOf(event.target as HTMLButtonElement)
    if (event.key === 'Home' || event.key === 'End') {
      available[event.key === 'Home' ? 0 : available.length - 1]?.focus()
    } else {
      const direction = event.key === 'ArrowDown' ? 1 : -1
      available[(current + direction + available.length) % available.length]?.focus()
    }
  })

  return () => {
    if (bar.contains(document.activeElement) || expanded) leave()
    else {
      show(0, false)
      focusTrigger()
    }
  }
}
