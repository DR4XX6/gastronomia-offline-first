import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import { formatMXN } from '../../domain/costing'
import type { TechnicalSheet, TechnicalSheetLogos } from '../../domain/technicalSheet'

// Paleta institucional: papel blanco, marfil puntual y acentos de bajo consumo.
type RGB = [number, number, number]
const WINE: RGB = [110, 33, 50]
const DEEP: RGB = [74, 20, 33]
const GOLD: RGB = [200, 169, 107]
const IVORY: RGB = [248, 244, 236]
const LINE: RGB = [217, 212, 204]
const INK: RGB = [44, 37, 37]
const MUTED: RGB = [100, 92, 90]
const MARGIN = 15
const INSTITUTION = 'Instituto Tecnológico Superior de Teposcolula'
const DEGREE = 'Licenciatura en Gastronomía'
const quantityFormat = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 })

function quantity(value: number): string {
    return quantityFormat.format(value)
}

function money(value: number): string {
    return formatMXN(value).replace(/\s/g, ' ')
}

function drawLogo(doc: jsPDF, image: string | undefined, x: number, y: number, size: number) {
    if (!image) return
    const properties = doc.getImageProperties(image)
    const ratio = Math.min(size / properties.width, size / properties.height)
    const width = properties.width * ratio
    const height = properties.height * ratio
    doc.addImage(image, 'PNG', x + (size - width) / 2, y + (size - height) / 2, width, height)
}

export function generateTechnicalSheetPdf(
    sheet: TechnicalSheet,
    logos: TechnicalSheetLogos = {}
): jsPDF {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter', compress: true })
    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    const contentWidth = pageWidth - MARGIN * 2
    const cost = sheet.costing
    const margins = { top: 36, bottom: 26, left: MARGIN, right: MARGIN }

    doc.setProperties({
        title: `Ficha técnica - ${sheet.recipeName}`,
        subject: 'Ficha técnica gastronómica',
        author: 'Gestor Gastronómico',
        creator: 'Gestor Gastronómico Offline-First',
        keywords: 'gastronomía, receta, costeo, ficha técnica',
    })

    const date = new Intl.DateTimeFormat('es-MX', {
        day: '2-digit', month: '2-digit', year: 'numeric',
    }).format(sheet.generatedAt)

    function nextY(gap = 5): number {
        const table = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        return (table?.finalY ?? margins.top) + gap
    }

    // Nombre de la receta en tipografía editorial; AutoTable conserva el ajuste de texto.
    autoTable(doc, {
        startY: margins.top, margin: margins, theme: 'plain',
        body: [[sheet.recipeName], [`Formato académico provisional · ${date}`]],
        styles: { font: 'helvetica', cellPadding: 1.5, overflow: 'linebreak', halign: 'center', fillColor: false },
        didParseCell: ({ cell, row }) => {
            if (row.index === 0) {
                cell.styles.font = 'times'
                cell.styles.fontSize = 25
                cell.styles.fontStyle = 'bold'
                cell.styles.textColor = DEEP
            } else {
                cell.styles.fontSize = 9
                cell.styles.textColor = MUTED
            }
        },
    })

    // Resumen sin bloques oscuros. Cuatro columnas de ancho idéntico.
    autoTable(doc, {
        startY: nextY(4), margin: margins, theme: 'plain',
        head: [['Porciones base', 'Porciones finales', 'Costo total', 'Costo por porción']],
        body: [[String(cost.baseServings), String(cost.desiredServings), money(cost.totalCost), money(cost.costPerServing)]],
        styles: { font: 'helvetica', halign: 'center', cellPadding: 2.5, fillColor: false, overflow: 'linebreak' },
        headStyles: { fontSize: 8, fontStyle: 'normal', textColor: MUTED, lineWidth: { top: 0.2 }, lineColor: GOLD },
        bodyStyles: { font: 'times', fontSize: 15, fontStyle: 'bold', textColor: DEEP, lineWidth: { bottom: 0.2 }, lineColor: GOLD },
        columnStyles: {
            0: { cellWidth: contentWidth / 4 }, 1: { cellWidth: contentWidth / 4 },
            2: { cellWidth: contentWidth / 4 }, 3: { cellWidth: contentWidth / 4 },
        },
        pageBreak: 'avoid',
    })

    // Tabla con fondo blanco y únicamente el encabezado y total en marfil.
    autoTable(doc, {
        startY: nextY(6), margin: margins, theme: 'plain',
        head: [
            [{ content: 'Ingredientes y costeo', colSpan: 5 }],
            ['Ingrediente', 'Cantidad neta', 'Merma', 'Cantidad bruta', 'Costo MXN'],
        ],
        body: cost.ingredients.map(line => [
            line.name,
            `${quantity(line.scaledNetQuantity)} ${line.recipeUnit}`,
            `${quantity(line.wastePercent)}%`,
            `${quantity(line.grossQuantity)} ${line.recipeUnit}`,
            money(line.ingredientCost),
        ]),
        foot: [[
            { content: 'Costo total estimado', colSpan: 4 },
            { content: money(cost.totalCost), styles: { halign: 'right' } },
        ]],
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.3, textColor: INK, fillColor: false, overflow: 'linebreak', valign: 'middle' },
        headStyles: { fillColor: IVORY, textColor: WINE, fontStyle: 'bold', lineColor: LINE, lineWidth: { bottom: 0.18 } },
        bodyStyles: { lineColor: LINE, lineWidth: { bottom: 0.12 } },
        footStyles: { fillColor: IVORY, textColor: DEEP, fontStyle: 'bold', lineColor: GOLD, lineWidth: { top: 0.25 } },
        didParseCell: ({ cell, row, section, column }) => {
            if (section === 'head' && row.index === 0) {
                cell.styles.font = 'times'
                cell.styles.fontSize = 15
                cell.styles.fillColor = false
                cell.styles.textColor = DEEP
                cell.styles.lineWidth = { bottom: 0.25 }
                cell.styles.lineColor = GOLD
            } else if (section === 'head' && column.index > 0) {
                cell.styles.halign = 'right'
            }
        },
        columnStyles: {
            1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' },
        },
        rowPageBreak: 'avoid', showHead: 'everyPage', showFoot: 'lastPage',
    })

    autoTable(doc, {
        startY: nextY(1.5), margin: margins, theme: 'plain',
        body: [['Costos directos estimados en MXN, sin gastos indirectos. Cantidades redondeadas para presentación.']],
        styles: { font: 'helvetica', fontSize: 8, textColor: MUTED, cellPadding: 1, fillColor: false, overflow: 'linebreak' },
        pageBreak: 'avoid',
    })

    function addSection(title: string, content: string) {
        autoTable(doc, {
            startY: nextY(5), margin: margins, theme: 'plain',
            head: [[title]], body: content.split(/\r?\n/).map(line => [line]),
            showHead: 'everyPage', rowPageBreak: 'avoid',
            styles: { font: 'helvetica', fontSize: 10, cellPadding: { top: 1, bottom: 1, left: 1.5, right: 1.5 }, overflow: 'linebreak', textColor: INK, fillColor: false },
            headStyles: { font: 'times', fontSize: 15, textColor: DEEP, fontStyle: 'bold', cellPadding: { top: 1.5, bottom: 2.5, left: 1.5, right: 1.5 }, lineColor: GOLD, lineWidth: { bottom: 0.2 } },
        })
    }

    addSection('Procedimiento de preparación', sheet.preparation.trim() || 'Sin procedimiento registrado.')
    addSection('Observaciones', sheet.observations.trim() || 'Sin observaciones registradas.')

    // Encabezado y pie en cada página; se reserva espacio para ambos PNG opcionales.
    const totalPages = doc.getNumberOfPages()
    for (let page = 1; page <= totalPages; page++) {
        doc.setPage(page)
        drawLogo(doc, logos.institution, MARGIN, 7, 23)
        drawLogo(doc, logos.gastronomy, pageWidth - MARGIN - 23, 7, 23)

        doc.setTextColor(...DEEP)
        doc.setFont('times', 'normal')
        doc.setFontSize(16)
        doc.text('Ficha técnica gastronómica', pageWidth / 2, 19, { align: 'center' })
        doc.setDrawColor(...GOLD)
        doc.setLineWidth(0.3)
        doc.line(MARGIN, 32, pageWidth - MARGIN, 32)

        // Solo identificación institucional, sin firma del desarrollador ni leyendas técnicas.
        doc.setLineWidth(0.2)
        doc.line(MARGIN, pageHeight - 22, pageWidth - MARGIN, pageHeight - 22)
        doc.setFont('times', 'bold')
        doc.setTextColor(...DEEP)
        doc.setFontSize(10)
        doc.text(INSTITUTION, pageWidth / 2, pageHeight - 16, { align: 'center' })
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(...MUTED)
        doc.setFontSize(8)
        doc.text(DEGREE, pageWidth / 2, pageHeight - 11, { align: 'center' })
        doc.text(`${page} / ${totalPages}`, pageWidth - MARGIN, pageHeight - 7, { align: 'right' })
    }
    return doc
}

export function downloadTechnicalSheetPdf(sheet: TechnicalSheet, logos: TechnicalSheetLogos = {}): void {
    const filename = sheet.recipeName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase()
        .slice(0, 100)
    generateTechnicalSheetPdf(sheet, logos).save(`ficha-tecnica-${filename || 'receta'}.pdf`)
}
