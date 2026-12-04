// Moves each GFM footnote next to its reference, as a Tufte-style sidenote.
// quartz/styles/custom.scss puts the sidenotes in a margin column.
import { visit, SKIP } from "unist-util-visit"

export const manifest = { category: "transformer" }

const REFERENCE_PREFIX = "user-content-fnref-"
// A note with a table is a <div>. These parents accept a <div> (a <p> is changed into one).
const BLOCK_NOTE_PARENTS = new Set(["p", "li", "div", "td", "th", "blockquote"])

const isElement = (node, tagName) => node?.type === "element" && node.tagName === tagName
const element = (tagName, properties, children) => ({
  type: "element",
  tagName,
  properties,
  children,
})
const isBackref = (node) =>
  isElement(node, "a") && node.properties.dataFootnoteBackref !== undefined

function withoutBackref(children) {
  const kept = children.filter((child) => !isBackref(child))
  const last = kept.at(-1)
  if (last?.type === "text") last.value = last.value.trimEnd()
  return kept
}

// Returns null for a footnote with a list or code: it stays in the footnote list.
function parseFootnote(item) {
  // After a table, the back link is a direct child of the <li>, outside any paragraph.
  const blocks = item.children.filter(
    (child) => !isBackref(child) && (child.type !== "text" || child.value.trim()),
  )
  if (!blocks.every((block) => isElement(block, "p") || isElement(block, "table"))) return null
  return { blocks, hasTable: blocks.some((block) => isElement(block, "table")) }
}

function noteChildren({ blocks, hasTable }, number) {
  const marker = [
    element("sup", {}, [{ type: "text", value: number }]),
    { type: "text", value: " " },
  ]
  if (!hasTable) {
    return [
      ...marker,
      ...blocks.flatMap((paragraph, index) => [
        ...(index > 0 ? [element("br", {}, [])] : []),
        ...withoutBackref(structuredClone(paragraph.children)),
      ]),
    ]
  }
  const children = blocks.map((block) =>
    isElement(block, "p")
      ? element("p", {}, withoutBackref(structuredClone(block.children)))
      : structuredClone(block),
  )
  if (isElement(children[0], "p")) children[0].children.unshift(...marker)
  else children.unshift(element("p", {}, marker))
  return children
}

function sidenote(reference, number, footnote) {
  const id = String(reference.properties.id).replace(REFERENCE_PREFIX, "sidenote-")
  return [
    element("label", { htmlFor: id, className: ["sidenote-ref"] }, [
      element("sup", {}, [{ type: "text", value: number }]),
    ]),
    element("input", { type: "checkbox", id, className: ["sidenote-toggle"] }, []),
    element(
      footnote.hasTable ? "div" : "span",
      { className: ["sidenote"] },
      noteChildren(footnote, number),
    ),
  ]
}

const rehypeSidenotes = () => (tree) => {
  let section, sectionParent
  visit(tree, "element", (node, index, parent) => {
    if (node.tagName === "section" && node.properties.dataFootnotes !== undefined) {
      section = node
      sectionParent = parent
      return SKIP
    }
  })
  const list = section?.children.find((child) => isElement(child, "ol"))
  if (!list) return

  const footnotes = new Map()
  for (const item of list.children) {
    if (!isElement(item, "li")) continue
    const footnote = parseFootnote(item)
    if (footnote) footnotes.set(String(item.properties.id), footnote)
  }

  const moved = new Set()
  const kept = new Set()
  visit(tree, "element", (node, index, parent) => {
    if (node === section) return SKIP
    const link =
      node.tagName === "sup" ? node.children.find((child) => isElement(child, "a")) : undefined
    if (link?.properties.dataFootnoteRef === undefined) return
    const footnoteId = String(link.properties.href).replace(/^#/, "")
    const footnote = footnotes.get(footnoteId)
    if (!footnote) return
    if (footnote.hasTable && !BLOCK_NOTE_PARENTS.has(parent.tagName)) {
      kept.add(footnoteId)
      return
    }
    if (footnote.hasTable && parent.tagName === "p") {
      parent.tagName = "div"
      parent.properties.className = [...(parent.properties.className ?? []), "sidenote-paragraph"]
    }
    const number = link.children.map((child) => child.value ?? "").join("")
    const replacement = sidenote(link, number, footnote)
    parent.children.splice(index, 1, ...replacement)
    moved.add(footnoteId)
    return [SKIP, index + replacement.length]
  })

  list.children = list.children.filter((item) => {
    const id = String(item.properties?.id)
    return !isElement(item, "li") || !moved.has(id) || kept.has(id)
  })
  if (!list.children.some((item) => isElement(item, "li"))) {
    sectionParent.children.splice(sectionParent.children.indexOf(section), 1)
  }
}

export const transformer = () => ({
  name: "Sidenotes",
  htmlPlugins: () => [rehypeSidenotes],
})
