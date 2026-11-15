let sheet: CSSStyleSheet | null = null

export function placeFloating(id: string, top: number, left: number) {
  if (!sheet) {
    sheet = new CSSStyleSheet()
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }
  sheet.replaceSync(`#${CSS.escape(id)} { top: ${Math.round(top)}px; left: ${Math.round(left)}px; }`)
}
