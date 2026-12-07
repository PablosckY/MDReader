export type Format =
  | 'heading1' | 'heading2' | 'heading3' | 'heading4' | 'heading5' | 'heading6' | 'paragraph'
  | 'bold' | 'italic' | 'inlineCode' | 'list' | 'ordered' | 'quote'
  | 'link' | 'autoLink' | 'image' | 'table' | 'codeBlock' | 'rule' | 'lineBreak'
  | 'reference' | 'comment'
export type FormatData = { text?: string; value?: string; id?: string }

const headingPrefix = /^ {0,3}#{1,6}(?:[\t ]+|$)/
const prefixes: Partial<Record<Format, { text: string; pattern: RegExp }>> = {
  paragraph: { text: '', pattern: headingPrefix },
  list: { text: '- ', pattern: /^[-+*] +/ },
  ordered: { text: '1. ', pattern: /^\d{1,9}[.)] +/ },
  quote: { text: '> ', pattern: /^> ?/ },
}

const marks: Partial<Record<Format, string>> = { bold: '**', italic: '_', inlineCode: String.fromCharCode(96) }
const safeLabel = (value: string) => value.replace(/[\\[\]]/g, '\\$&')
const destination = (value: string) => '<' + value.replace(/</g, '%3C').replace(/>/g, '%3E') + '>'

export function formatSource(source: HTMLTextAreaElement, format: Format, data: FormatData = {}) {
  const text = source.value
  let { selectionStart: start, selectionEnd: end } = source
  const selected = text.slice(start, end)
  const heading = format.startsWith('heading') ? Number(format.slice(7)) : 0
  const prefix = heading ? { text: '#'.repeat(heading) + ' ', pattern: headingPrefix } : prefixes[format]
  const mark = marks[format]
  let replacement: string
  let selectFrom: number
  let selectTo: number

  if (mark) {
    if (selected && text.slice(start - mark.length, start) === mark && text.startsWith(mark, end)) {
      start -= mark.length
      end += mark.length
      replacement = selected
      selectFrom = start
      selectTo = start + selected.length
    } else if (selected) {
      const nonEmptyLines = selected.split('\n').map(line => line.trim()).filter(Boolean)
      const remove = nonEmptyLines.length > 0 && nonEmptyLines.every(line =>
        line.length > 2 * mark.length && line.startsWith(mark) && line.endsWith(mark),
      )
      replacement = selected.replace(/^([ \t]*)(\S.*?)([ \t]*)$/gm, (_, before, line, after) => {
        return before + (remove ? line.slice(mark.length, -mark.length) : mark + line + mark) + after
      })
      selectFrom = start
      selectTo = start + replacement.length
    } else {
      replacement = mark + mark
      selectFrom = selectTo = start + mark.length
    }
  } else if (prefix) {
    const hadSelection = start !== end
    const caret = start
    const selectedLast = hadSelection && text[end - 1] === '\n' ? end - 1 : end
    start = start ? text.lastIndexOf('\n', start - 1) + 1 : 0
    const nextBreak = text.indexOf('\n', selectedLast)
    end = nextBreak < 0 ? text.length : nextBreak
    const lines = text.slice(start, end).split('\n')
    const nonEmptyLines = lines.filter(line => line.trim())
    const remove = nonEmptyLines.length > 0 && nonEmptyLines.every(line => prefix.pattern.test(line))
    replacement = lines.map(line => {
      if (!line.trim() && lines.length > 1) return line
      if (heading || format === 'paragraph') return prefix.text + line.replace(prefix.pattern, '')
      if (remove) return line.replace(prefix.pattern, '')
      return prefix.pattern.test(line) ? line : prefix.text + line
    }).join('\n')
    const caretOffset = Math.max(0, Math.min(replacement.length, caret - start + replacement.length - (end - start)))
    selectFrom = hadSelection ? start : start + caretOffset
    selectTo = hadSelection ? start + replacement.length : selectFrom
  } else {
    const value = data.value ?? ''
    const label = data.text ?? selected
    const ticks = String.fromCharCode(96)
    const fence = ticks.repeat(Math.max(3, ...Array.from(selected.matchAll(/\x60+/g), m => m[0].length + 1)))
    const templates: Partial<Record<Format, string>> = {
      link: '[' + safeLabel(label || value) + '](' + destination(value) + ')',
      autoLink: destination(value),
      image: '![' + safeLabel(label) + '](' + destination(value) + ')',
      table: '| Columna 1 | Columna 2 |\n| --- | --- |\n| ' + selected.replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|') + ' |  |',
      codeBlock: fence + value + '\n' + selected + '\n' + fence,
      rule: '---',
      lineBreak: '\\\n',
      comment: '<!-- ' + value.replace(/-->/g, '-- >') + ' -->',
      reference: '[' + safeLabel(label || value) + '][' + data.id + ']',
    }
    replacement = templates[format] ?? ''
    const block = ['table', 'codeBlock', 'rule', 'comment'].includes(format)
    if (block) {
      const before = text.slice(0, start)
      const after = text.slice(end)
      replacement = (before && !before.endsWith('\n\n') ? '\n\n' : '') + replacement +
        (after && !after.startsWith('\n\n') ? '\n\n' : '\n')
    }
    selectFrom = selectTo = start + replacement.length
    if (format === 'reference') {
      replacement += text.slice(end)
      const separator = replacement.endsWith('\n\n') ? '' : replacement.endsWith('\n') ? '\n' : '\n\n'
      replacement += separator + '[' + data.id + ']: ' + destination(value) + '\n'
      end = text.length
    }
    if (format === 'codeBlock' && !selected) selectFrom = selectTo = start + replacement.indexOf('\n', replacement.indexOf(fence)) + 1
  }

  source.focus()
  source.setSelectionRange(start, end)
  // Use the desktop browser's native typing history for toolbar edits.
  if (!document.execCommand('insertText', false, replacement)) {
    source.setRangeText(replacement, start, end)
  }
  source.setSelectionRange(selectFrom, selectTo)
}
