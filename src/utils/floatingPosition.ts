// Posición de un panel flotante (position: fixed) que se calcula al abrirlo, según dónde está el
// botón en la pantalla. Se escribe en una hoja de estilos propia, con una regla para ese panel, en
// lugar de un style en línea. Hay un solo panel abierto a la vez, así que alcanza con una regla.
let sheet: CSSStyleSheet | null = null

export function placeFloating(id: string, top: number, left: number) {
  if (!sheet) {
    sheet = new CSSStyleSheet()
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }
  sheet.replaceSync(`#${CSS.escape(id)} { top: ${Math.round(top)}px; left: ${Math.round(left)}px; }`)
}
