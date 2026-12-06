
import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import { formatMXN } from '../../domain/costing'
import type {
    TechnicalSheet,
    TechnicalSheetLogos,
} from '../../domain/technicalSheet'

// Identidad visual del documento
const GREEN: [number, number, number] = [23, 61, 50]
const GOLD: [number, number, number] = [180, 154, 99]
const LIGHT: [number, number, number] = [237, 243, 239]
const DARK: [number, number, number] = [51, 65, 61]
const GRAY: [number, number, number] = [105, 117, 110]

const MARGIN = 15

const quantityFormat = new Intl.NumberFormat('es-MX', {
    maximumFractionDigits: 3,
})

function quantity(value: number): string {
    return quantityFormat.format(value)
}

function money(value: number): string {
    return formatMXN(value).replace(/\s/g, ' ')
}

// Conserva las proporciones originales del logotipo PNG.
function 
    drawLogo(
        doc: jsPDF,
        image: string | undefined,
        x: number,
        y: number,
        size: number
    ) 
{
    if (!image) return

    const properties = doc.getImageProperties(image)
    const ratio = Math.min(
        size / properties.width,
        size / properties.height
    )

const width = properties.width * ratio
const height = properties.height * ratio

    doc.addImage(
        image,
        'PNG',
        x + (size - width) / 2,
        y + (size - height) / 2,
        width,
        height
    )
}

export function generateTechnicalSheetPdf(
    sheet: TechnicalSheet,
    logos: TechnicalSheetLogos = {}
): jsPDF {
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'letter',
        compress: true,
    })

    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    const contentWidth = pageWidth - MARGIN * 2
    const cost = sheet.costing

    doc.setProperties({
        title: `Ficha técnica - ${sheet.recipeName}`,
        subject: 'Ficha técnica gastronómica',
        author: 'Gestor Gastronómico',
        creator: 'Gestor Gastronómico Offline-First',
        keywords: 'gastronomía, receta, costeo, ficha técnica',
    })

    const date = new Intl.DateTimeFormat('es-MX', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(sheet.generatedAt)

    const margins = {
        top: 39,
        bottom: 25,
        left: MARGIN,
        right: MARGIN,
    }

    function nextY(): number {
        const table = (
        doc as jsPDF & {
            lastAutoTable?: { finalY: number }
        }
        ).lastAutoTable

        return (table?.finalY ?? 39) + 5
    }

  // Título principal de la receta
    autoTable(doc, {
        startY: 39,
        margin: margins,
        theme: 'plain',
        body: [
        ['FICHA TÉCNICA GASTRONÓMICA'],
        [sheet.recipeName],
        [`Formato académico provisional | ${date}`],
        ],
        styles: {
        font: 'helvetica',
        cellPadding: 1.5,
        overflow: 'linebreak',
        },
        didParseCell: ({ cell, row }) => {
        if (row.index === 0) {
            cell.styles.fontSize = 10
            cell.styles.fontStyle = 'bold'
            cell.styles.textColor = GOLD
        } else if (row.index === 1) {
            cell.styles.fontSize = 24
            cell.styles.fontStyle = 'bold'
            cell.styles.textColor = GREEN
        } else {
            cell.styles.fontSize = 9
            cell.styles.textColor = GRAY
        }
        },
    })

    // Resumen ejecutivo de porciones y costos
    autoTable(doc, {
        startY: nextY(),
        margin: margins,
        theme: 'plain',
        head: [[
        'PORCIONES BASE',
        'PORCIONES FINALES',
        'COSTO TOTAL',
        'COSTO / PORCIÓN',
        ]],
        body: [[
        String(cost.baseServings),
        String(cost.desiredServings),
        money(cost.totalCost),
        money(cost.costPerServing),
        ]],
        styles: {
        font: 'helvetica',
        halign: 'center',
        cellPadding: 3,
        fillColor: LIGHT,
        textColor: GREEN,
        },
        headStyles: {
        fontSize: 8,
        fillColor: LIGHT,
        textColor: GREEN,
        },
        bodyStyles: {
        fontSize: 14,
        fontStyle: 'bold',
        },
        pageBreak: 'avoid',
    })

    // Tabla principal de ingredientes
    autoTable(doc, {
        startY: nextY(),
        margin: margins,
        theme: 'striped',
        head: [
        [{
            content: '01 / INGREDIENTES Y COSTEO',
            colSpan: 5,
        }],
        [
            'Ingrediente',
            'Cantidad neta',
            'Merma',
            'Cantidad bruta',
            'Costo MXN',
        ],
        ],
        body: cost.ingredients.map(line => [
        line.name,
        `${quantity(line.scaledNetQuantity)} ${line.recipeUnit}`,
        `${quantity(line.wastePercent)}%`,
        `${quantity(line.grossQuantity)} ${line.recipeUnit}`,
        money(line.ingredientCost),
        ]),
        foot: [[
        {
            content: 'COSTO TOTAL ESTIMADO',
            colSpan: 4,
        },
        {
            content: money(cost.totalCost),
            styles: { halign: 'right' },
        },
        ]],
        styles: {
        font: 'helvetica',
        fontSize: 9,
        cellPadding: 2,
        textColor: DARK,
        overflow: 'linebreak',
        valign: 'middle',
        },
        headStyles: {
        fillColor: GREEN,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        },
        alternateRowStyles: {
        fillColor: LIGHT,
        },
        footStyles: {
        fillColor: LIGHT,
        textColor: GREEN,
        fontStyle: 'bold',
        },
        columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        },
        rowPageBreak: 'avoid',
        showHead: 'everyPage',
        showFoot: 'lastPage',
    })

    // Secciones de texto con paginación automática.
    function addSection(title: string, content: string) {
    autoTable(doc, {
        startY: nextY(),
        margin: margins,
        theme: 'plain',
        head: [[title]],
        body: content.split(/\r?\n/).map(line => [line]),
        rowPageBreak: 'avoid',
        showHead: 'everyPage',
        styles: {
        font: 'helvetica',
        fontSize: 10,
        cellPadding: {
            top: 0.8,
            bottom: 0.8,
            left: 3,
            right: 3,
        },
        overflow: 'linebreak',
        textColor: DARK,
        },
        headStyles: {
        fillColor: LIGHT,
        textColor: GREEN,
        fontStyle: 'bold',
        cellPadding: 2.5,
        },
    })
}


    addSection(
        '02 / PROCEDIMIENTO DE PREPARACIÓN',
        sheet.preparation.trim() ||
        'Procedimiento pendiente de registrar.'
    )

    addSection(
        '03 / OBSERVACIONES',
        sheet.observations.trim() ||
        'Sin observaciones registradas.'
    )

    // Encabezado y pie institucional en todas las páginas.
    const totalPages = doc.getNumberOfPages()

    for (let page = 1; page <= totalPages; page++) {
        doc.setPage(page)

        doc.setFillColor(...GREEN)
        doc.rect(0, 0, pageWidth, 3, 'F')

        drawLogo(doc, logos.institution, MARGIN, 8, 23)
        drawLogo(
        doc,
        logos.gastronomy,
        pageWidth - MARGIN - 23,
        8,
        23
        )

        doc.setTextColor(...GREEN)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10)

        doc.text(
        'INSTITUTO TECNOLÓGICO SUPERIOR',
        pageWidth / 2,
        14,
        { align: 'center' }
        )

        doc.text(
        'DE TEPOSCOLULA',
        pageWidth / 2,
        19,
        { align: 'center' }
        )

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)

        doc.text(
        'Licenciatura en Gastronomía',
        pageWidth / 2,
        25,
        { align: 'center' }
        )

        doc.setDrawColor(...GOLD)
        doc.setLineWidth(0.6)
        doc.line(
        MARGIN,
        35,
        MARGIN + contentWidth,
        35
        )

        // Pie de página
        doc.setLineWidth(0.3)
        doc.line(
        MARGIN,
        pageHeight - 21,
        pageWidth - MARGIN,
        pageHeight - 21
        )

        doc.setTextColor(...GRAY)
        doc.setFontSize(8)

        doc.text(
        'GESTOR GASTRONÓMICO / OFFLINE-FIRST',
        MARGIN,
        pageHeight - 15
        )

        doc.setFontSize(7)

        doc.text(
        'Costos estimados en MXN. Sin gastos indirectos.',
        MARGIN,
        pageHeight - 11
        )

        doc.text(
        'Cantidades redondeadas para presentación. Validación académica pendiente.',
        MARGIN,
        pageHeight - 7
        )

        doc.setFontSize(8)

        doc.text(
        `${page} / ${totalPages}`,
        pageWidth - MARGIN,
        pageHeight - 15,
        { align: 'right' }
        )
    }

    return doc
    }

    export function downloadTechnicalSheetPdf(
    sheet: TechnicalSheet,
    logos: TechnicalSheetLogos = {}
    ): void {
    const filename = sheet.recipeName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase()
        .slice(0, 100)

    generateTechnicalSheetPdf(sheet, logos).save(
        `ficha-tecnica-${filename || 'receta'}.pdf`
    )
}
