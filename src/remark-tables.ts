import { gfmTableFromMarkdown, gfmTableToMarkdown } from 'mdast-util-gfm-table'
import { gfmTable } from 'micromark-extension-gfm-table'
import type { Processor } from 'unified'

export function remarkTables(this: Processor) {
  const data = this.data()
  const syntax = data.micromarkExtensions ??= []
  const parser = data.fromMarkdownExtensions ??= []
  const serializer = data.toMarkdownExtensions ??= []
  syntax.push(gfmTable())
  parser.push(gfmTableFromMarkdown())
  serializer.push(gfmTableToMarkdown())
}
