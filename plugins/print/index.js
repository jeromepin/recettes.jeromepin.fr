// Adds an "Imprimer" button to each page. The print styles are in quartz/styles/custom.scss.
export const manifest = { category: "transformer" }

const button = {
  type: "element",
  tagName: "button",
  properties: { type: "button", className: ["print-button"] },
  children: [{ type: "text", value: "Imprimer" }],
}

const hasClass = (node, className) =>
  node.type === "element" && (node.properties.className ?? []).includes(className)

const rehypePrintButton = () => (tree, file) => {
  if (file.data.slug === "index") return
  const recipeMeta = tree.children.find((child) => hasClass(child, "recipe-meta"))
  if (!recipeMeta) {
    tree.children.unshift({
      type: "element",
      tagName: "div",
      properties: { className: ["print-row"] },
      children: [structuredClone(button)],
    })
    return
  }
  // The source link has `margin-left: auto`: the button goes before it, at the right of the box.
  const source = recipeMeta.children.findIndex((child) => hasClass(child, "recipe-source"))
  recipeMeta.children.splice(
    source === -1 ? recipeMeta.children.length : source,
    0,
    structuredClone(button),
  )
}

// Quartz swaps the page content on navigation, so the listener is on the document.
const script = `document.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest(".print-button")) window.print()
})`

export const transformer = () => ({
  name: "Print",
  htmlPlugins: () => [rehypePrintButton],
  externalResources: () => ({
    js: [{ contentType: "inline", loadTime: "afterDOMReady", script }],
  }),
})
