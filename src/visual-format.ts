import { type Editor, editorViewCtx } from '@milkdown/kit/core'
import {
  createCodeBlockCommand, insertHardbreakCommand, insertHrCommand, insertImageCommand, linkSchema,
  toggleEmphasisCommand, toggleInlineCodeCommand, toggleStrongCommand, turnIntoTextCommand,
  wrapInBlockquoteCommand, wrapInBulletListCommand, wrapInHeadingCommand, wrapInOrderedListCommand,
} from '@milkdown/kit/preset/commonmark'
import {
  autoInsertSpanPlugin, exitTable, goToNextTableCellCommand, goToPrevTableCellCommand, insertTableCommand,
  insertTableInputRule, keepTableAlignPlugin, tableCellSchema, tableEditingPlugin, tableHeaderRowSchema,
  tableHeaderSchema, tableKeymap, tablePasteRule, tableRowSchema, tableSchema,
} from '@milkdown/kit/preset/gfm'
import { $markSchema, $nodeSchema, $remark, callCommand } from '@milkdown/kit/utils'
import { remarkTables } from './remark-tables'
import type { Format, FormatData } from './source-format'

export const visualTables = [
  $remark('remarkTables', () => remarkTables),
  tableSchema, tableHeaderRowSchema, tableRowSchema, tableHeaderSchema, tableCellSchema,
  insertTableCommand, goToNextTableCellCommand, goToPrevTableCellCommand, exitTable,
  tableKeymap, insertTableInputRule, tablePasteRule, keepTableAlignPlugin, autoInsertSpanPlugin, tableEditingPlugin,
].flat()

export const referenceDefinition = $nodeSchema('definition', () => ({
  group: 'block',
  atom: true,
  attrs: {
    identifier: { default: '' },
    label: { default: null },
    url: { default: '' },
    title: { default: null },
  },
  toDOM: node => [
    'div',
    { 'data-reference': node.attrs.identifier, class: 'reference-definition' },
    '[' + (node.attrs.label ?? node.attrs.identifier) + '] ' + node.attrs.url,
  ],
  parseMarkdown: {
    match: node => node.type === 'definition',
    runner: (state, { identifier, label, url, title }, type) => {
      state.addNode(type, { identifier, label, url, title })
    },
  },
  toMarkdown: {
    match: node => node.type.name === 'definition',
    runner: (state, node) => state.addNode('definition', undefined, undefined, node.attrs),
  },
}))

export const referenceLink = $markSchema('link_reference', () => ({
  attrs: {
    identifier: { default: '' },
    label: { default: null },
    referenceType: { default: 'full' },
  },
  toDOM: mark => ['span', { class: 'reference-link', title: '[' + mark.attrs.identifier + ']' }, 0],
  parseMarkdown: {
    match: node => node.type === 'linkReference',
    runner: (state, { children, identifier, label, referenceType }, type) => {
      state.openMark(type, { identifier, label, referenceType })
      if (children) state.next(children)
      state.closeMark(type)
    },
  },
  toMarkdown: {
    match: mark => mark.type.name === 'link_reference',
    runner: (state, mark) => { state.withMark(mark, 'linkReference', undefined, mark.attrs) },
  },
}))

export function formatVisual(editor: Editor, format: Format, data: FormatData = {}) {
  if (format.startsWith('heading')) {
    const level = Number(format.slice(7))
    editor.action(callCommand(wrapInHeadingCommand.key, level))
    return
  }

  const commands: Partial<Record<Format, () => unknown>> = {
    paragraph: () => editor.action(callCommand(turnIntoTextCommand.key)),
    bold: () => editor.action(callCommand(toggleStrongCommand.key)),
    italic: () => editor.action(callCommand(toggleEmphasisCommand.key)),
    inlineCode: () => editor.action(callCommand(toggleInlineCodeCommand.key)),
    list: () => editor.action(callCommand(wrapInBulletListCommand.key)),
    ordered: () => editor.action(callCommand(wrapInOrderedListCommand.key)),
    quote: () => editor.action(callCommand(wrapInBlockquoteCommand.key)),
    codeBlock: () => editor.action(callCommand(createCodeBlockCommand.key, data.value ?? '')),
    rule: () => editor.action(callCommand(insertHrCommand.key)),
    lineBreak: () => editor.action(callCommand(insertHardbreakCommand.key)),
    table: () => editor.action(callCommand(insertTableCommand.key, { row: 2, col: 2 })),
    image: () => editor.action(callCommand(insertImageCommand.key, { src: data.value, alt: data.text })),
  }
  const command = commands[format]
  if (command) {
    command()
    return
  }

  editor.action(ctx => {
    const view = ctx.get(editorViewCtx)
    const { state } = view
    const { schema, selection, tr } = state
    const { from, to } = selection
    const value = data.value ?? ''

    if (format === 'comment') {
      tr.insert(to, schema.nodes.html.create({ value: '<!-- ' + value.replace(/-->/g, '-- >') + ' -->' }))
    } else if (format === 'link' || format === 'autoLink' || format === 'reference') {
      const label = format === 'autoLink' ? value : data.text || value
      const mark = format === 'reference'
        ? schema.marks.link_reference.create({ identifier: data.id, label: data.id, referenceType: 'full' })
        : linkSchema.type(ctx).create({ href: value })
      if (from !== to && state.doc.textBetween(from, to, ' ') === label) {
        tr.addMark(from, to, mark)
      } else {
        tr.replaceSelectionWith(schema.text(label, [mark]), false)
      }
      if (format === 'reference') {
        tr.insert(tr.doc.content.size, schema.nodes.definition.create({
          identifier: data.id, label: data.id, url: value,
        }))
      }
    }

    if (tr.docChanged) view.dispatch(tr.scrollIntoView())
  })
}
