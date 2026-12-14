"use client"

// Antes, as janelas de impressao/exportacao de OS reescreviam a mao um
// subconjunto fixo de classes Tailwind. Toda classe nova usada nos
// componentes de OS precisava de uma entrada correspondente nessa lista, ou
// ela era descartada silenciosamente na impressao mesmo aparecendo certo na
// previa dentro do app. Aqui, em vez de duplicar CSS, clonamos as folhas de
// estilo reais que o Next.js ja injetou no <head> do app — a impressao fica
// sempre em sincronia com o app, sem manutencao manual.
//
// Le o CSS ja carregado (via cssRules) em vez de clonar as tags <link>, que
// disparariam um novo download assincrono dentro da janela de impressao e
// podiam perder a corrida contra o print() (saindo sem nenhum estilo).
function getAppStylesheetHtml(): string {
  if (typeof document === "undefined") return ""
  const blocks: string[] = []
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const cssText = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join("\n")
      if (cssText) blocks.push(`<style>${cssText}</style>`)
    } catch {
      // Folha de estilo cross-origin sem CORS (ex.: fonte externa) nao
      // permite ler cssRules; mantem como <link> igual antes.
      const href = (sheet as CSSStyleSheet).href
      if (href) blocks.push(`<link rel="stylesheet" href="${href}">`)
    }
  }
  return blocks.join("\n")
}

type PrintOptions = {
  page?: "service-order" | "certificate"
  extraStyle?: string
}

const OS_SECTION_START = "<!-- HD_OS_SECTION_START -->"
const OS_SECTION_END = "<!-- HD_OS_SECTION_END -->"
const CERTIFICATE_SECTION_START = "<!-- HD_CERTIFICATE_SECTION_START -->"
const CERTIFICATE_SECTION_END = "<!-- HD_CERTIFICATE_SECTION_END -->"

export const OS_TEMPLATE_VERSION = "2026-12-14.1"

export function isOutdatedOSTemplateError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "details" in error && error.details === "OS_TEMPLATE_OUTDATED"
}

export type SavedOSDocumentSections = {
  serviceOrderHtml: string
  certificateHtml: string
}

export function composeSavedOSDocumentHtml(serviceOrderHtml: string, certificateHtml = ""): string {
  const templateMarker = `<!-- HD_OS_TEMPLATE_VERSION:${OS_TEMPLATE_VERSION} -->`
  const serviceOrderSection = `${templateMarker}${OS_SECTION_START}${serviceOrderHtml}${OS_SECTION_END}`
  if (!certificateHtml) return serviceOrderSection

  return `${serviceOrderSection}${CERTIFICATE_SECTION_START}${certificateHtml}${CERTIFICATE_SECTION_END}`
}

function extractMarkedSection(contentHtml: string, start: string, end: string): string {
  const startIndex = contentHtml.indexOf(start)
  if (startIndex < 0) return ""
  const contentStart = startIndex + start.length
  const endIndex = contentHtml.indexOf(end, contentStart)
  if (endIndex < 0) return ""
  return contentHtml.slice(contentStart, endIndex).trim()
}

export function splitSavedOSDocumentHtml(contentHtml: string): SavedOSDocumentSections {
  if (!contentHtml) return { serviceOrderHtml: "", certificateHtml: "" }

  const markedServiceOrder = extractMarkedSection(contentHtml, OS_SECTION_START, OS_SECTION_END)
  if (markedServiceOrder) {
    return {
      serviceOrderHtml: markedServiceOrder,
      certificateHtml: extractMarkedSection(contentHtml, CERTIFICATE_SECTION_START, CERTIFICATE_SECTION_END),
    }
  }

  // Compatibilidade com documentos gravados antes da separacao. Neles, a OS
  // e o certificado eram dois elementos de primeiro nivel no mesmo HTML.
  if (typeof DOMParser !== "undefined") {
    const parsed = new DOMParser().parseFromString(`<body>${contentHtml}</body>`, "text/html")
    const certificatePage = parsed.querySelector(".certificado-a5-page")
    if (certificatePage) {
      let certificateRoot: Element = certificatePage
      while (certificateRoot.parentElement && certificateRoot.parentElement !== parsed.body) {
        certificateRoot = certificateRoot.parentElement
      }
      const certificateHtml = certificateRoot.outerHTML
      certificateRoot.remove()
      return {
        serviceOrderHtml: parsed.body.innerHTML.trim(),
        certificateHtml,
      }
    }
  }

  return { serviceOrderHtml: contentHtml, certificateHtml: "" }
}

export function hasSavedCertificateHtml(contentHtml: string): boolean {
  if (!contentHtml) return false
  if (contentHtml.includes(CERTIFICATE_SECTION_START)) return true
  return contentHtml.includes("certificado-a5-page")
}

type PrintImage = {
  complete: boolean
  addEventListener: (type: "load" | "error", listener: () => void, options?: { once?: boolean }) => void
  removeEventListener: (type: "load" | "error", listener: () => void) => void
}

export function waitForPrintImages(images: Iterable<PrintImage>, timeoutMs = 3_000): Promise<void> {
  const pending = Array.from(images).filter((image) => !image.complete)
  if (pending.length === 0) return Promise.resolve()

  return new Promise((resolve) => {
    let remaining = pending.length
    let finished = false
    const listeners = new Map<PrintImage, () => void>()

    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      for (const [image, listener] of listeners) {
        image.removeEventListener("load", listener)
        image.removeEventListener("error", listener)
      }
      resolve()
    }

    const timeout = setTimeout(finish, timeoutMs)
    for (const image of pending) {
      let imageReady = false
      const onReady = () => {
        if (imageReady) return
        imageReady = true
        remaining -= 1
        if (remaining === 0) finish()
      }
      listeners.set(image, onReady)
      image.addEventListener("load", onReady, { once: true })
      image.addEventListener("error", onReady, { once: true })
      if (image.complete) onReady()
    }
  })
}

function getBaseStyle(page: NonNullable<PrintOptions["page"]>): string {
  const pageSize = page === "certificate" ? "A5 landscape" : "A4"
  // margin: 0 pede pagina sem nenhuma borda (impressao "sangrada"). O driver
  // "Salvar como PDF" aceita isso de boa, mas quase nenhuma impressora fisica
  // consegue marcar tinta ate a borda do papel: ela tem uma margem de
  // hardware fixa (tipicamente 3-5mm) e simplesmente corta o que cai nela -
  // foi isso que cortou o topo/esquerda do certificado impresso. Uma margem
  // pequena e nao-zero fica dentro do que praticamente qualquer impressora
  // consegue imprimir de verdade.
  const pageMargin = page === "certificate" ? "1mm 4mm 4mm 4mm" : "5mm"
  // vw/vh nao tem um viewport consistente entre motores de impressao: alguns
  // resolvem contra a pagina @page (210mm x 148mm), outros contra a janela de
  // tela do browser que abriu o print (muito maior). Esse descompasso fazia
  // fonte/padding calculados em vw ficarem enormes enquanto a caixa em si
  // ficava do tamanho certo, cortando o certificado a ~1/4 da folha impressa.
  // mm/px sao unidades absolutas: resolvem igual em qualquer viewport, entao
  // usamos exatamente as mesmas dimensoes da folha A5 (@page) sem nenhuma
  // conta em vw/vh. max-width/max-height garantem que a folha encolha para
  // caber dentro da area imprimivel reduzida pela margem acima, sem cortar.
  const certificateDimensions = page === "certificate"
    ? "width: 210mm !important; height: 148mm !important; max-width: 100% !important; max-height: 100% !important; padding: 4mm !important; font-size: 9px !important;"
    : "width: 210mm; height: 148mm; padding: 5mm;"
  return `
  @page { size: ${pageSize}; margin: ${pageMargin}; }
  * { box-sizing: border-box; }
  html, body { width: 100%; height: 100%; }
  body { font-family: Arial, sans-serif; margin: 0; padding: 0; }
  body.certificate-print { display: flex; align-items: center; justify-content: center; }
  .os-a4-page { width: 200mm; min-height: 287mm; margin: 0 auto; }
  .certificado-a5-page { ${certificateDimensions} margin: 0 auto; break-inside: avoid; page-break-inside: avoid; overflow: hidden; }
  .certificate-company-title { white-space: nowrap; }
  .certificate-client-field { white-space: normal; }
  @media print {
    body { margin: 0; padding: 0; }
    .no-print { display: none; }
  }
`
}

export function buildPrintDocument(bodyHtml: string, title: string, options: PrintOptions = {}): string {
  const origin = typeof window !== "undefined" ? window.location.origin : ""
  const page = options.page ?? "service-order"
  const baseStyle = getBaseStyle(page)
  const bodyClass = page === "certificate" ? ' class="certificate-print"' : ""
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <base href="${origin}/" />
  ${getAppStylesheetHtml()}
  <style>${baseStyle}${options.extraStyle ?? ""}</style>
</head>
<body${bodyClass}>
  ${bodyHtml}
</body>
</html>`
}

export function buildCertificatePrintDocument(bodyHtml: string, title: string): string {
  return buildPrintDocument(bodyHtml, title, { page: "certificate" })
}

// A4 (297mm) menos as margens verticais de @page (5mm + 5mm), com folga de 1% para
// diferencas de arredondamento entre a tela e o motor de impressao.
const SERVICE_ORDER_MAX_HEIGHT_PX = ((297 - 10) * 96) / 25.4 * 0.99

// Garante que a OS ocupe sempre uma unica folha: se o conteudo (muitos produtos,
// textos longos, declaracoes) passar da altura util da pagina, reduz a escala da
// pagina proporcionalmente em vez de deixar o excedente cair numa segunda folha.
function fitServiceOrderToSinglePage(targetDocument: Document) {
  const pages = Array.from(targetDocument.querySelectorAll<HTMLElement>(".os-a4-page"))
  for (const page of pages) {
    page.style.zoom = ""
    const height = page.getBoundingClientRect().height
    if (height > SERVICE_ORDER_MAX_HEIGHT_PX) {
      page.style.zoom = String(SERVICE_ORDER_MAX_HEIGHT_PX / height)
    }
  }
}

export function openPrintDocument(documentHtml: string): boolean {
  const printWindow = window.open("", "_blank")
  if (!printWindow) return false

  // Nao use document.write() aqui. Em Chromium, escrever sobre o documento
  // inicial da nova janela pode destruir o contexto JavaScript que originou
  // a chamada. Quando o print() roda depois do carregamento das imagens, o
  // navegador pode entao rejeita-lo com "callback is no longer runnable".
  // Copiar head/body preserva o mesmo Window e o mesmo contexto durante todo
  // o fluxo de impressao.
  const parsedDocument = new DOMParser().parseFromString(documentHtml, "text/html")
  const targetDocument = printWindow.document
  targetDocument.documentElement.lang = parsedDocument.documentElement.lang
  targetDocument.head.innerHTML = parsedDocument.head.innerHTML
  targetDocument.body.className = parsedDocument.body.className
  targetDocument.body.innerHTML = parsedDocument.body.innerHTML

  let printed = false
  const triggerPrint = async () => {
    if (printed) return
    printed = true
    await waitForPrintImages(Array.from(printWindow.document.images))
    fitServiceOrderToSinglePage(printWindow.document)
    if (printWindow.closed) return
    printWindow.focus()
    printWindow.print()
  }

  void triggerPrint()
  return true
}

export function openPrintWindow(bodyHtml: string, title: string, options: PrintOptions = {}): boolean {
  return openPrintDocument(buildPrintDocument(bodyHtml, title, options))
}

export function openCertificatePrintWindow(bodyHtml: string, title: string): boolean {
  return openPrintDocument(buildCertificatePrintDocument(bodyHtml, title))
}
