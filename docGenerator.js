const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, ShadingType, VerticalAlign,
  Header, Footer, PageNumber, LevelFormat, ImageRun,
} = require("docx");
const fs = require("fs");
const path = require("path");

const BLUE = "1F4E79";
const BLUE_LIGHT = "2E75B6";
const GREY_BORDER = "BFBFBF";

const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: GREY_BORDER };
const cellBorders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };
const dashedBorder = { style: BorderStyle.DASHED, size: 4, color: "808080" };

// Header column split measured from the official template: ~23.5% logo / ~76.5% title (≈3/4)
const USABLE_WIDTH_TWIPS = 10440; // 8.5in Letter page - 0.625in margins each side
const HEADER_LOGO_COL = 2450;
const HEADER_TEXT_COL = USABLE_WIDTH_TWIPS - HEADER_LOGO_COL;

const LOGO_W = 134;
const LOGO_H = Math.round(LOGO_W * (320 / 527));

function sectionHeader(text) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: BLUE },
            margins: { top: 100, bottom: 100, left: 150, right: 150 },
            children: [new Paragraph({ children: [new TextRun({ text, bold: true, color: "FFFFFF", size: 21 })] })],
          }),
        ],
      }),
    ],
  });
}

function bullet(text) {
  return new Paragraph({ numbering: { reference: "bullet-list", level: 0 }, spacing: { after: 60 }, children: [new TextRun({ text, size: 21 })] });
}

function para(text) {
  return new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text, size: 21 })] });
}

function labelValueRow(label, value) {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 20, type: WidthType.PERCENTAGE },
        borders: cellBorders,
        shading: { type: ShadingType.CLEAR, fill: "F2F2F2" },
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 80, bottom: 80, left: 100, right: 100 },
        children: [new Paragraph({ children: [new TextRun({ text: label, bold: true, size: 20 })] })],
      }),
      new TableCell({
        width: { size: 80, type: WidthType.PERCENTAGE },
        borders: cellBorders,
        margins: { top: 80, bottom: 80, left: 100, right: 100 },
        children: [new Paragraph({ children: [new TextRun({ text: value || "—", size: 20 })] })],
      }),
    ],
  });
}

function twoColListTable(pairs) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { insideHorizontal: thinBorder, insideVertical: thinBorder, top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
    rows: [
      new TableRow({
        children: pairs.map(([header]) =>
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: "F2F2F2" },
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: header, bold: true, size: 20 })] })],
          })
        ),
      }),
      new TableRow({
        children: pairs.map(([, items]) =>
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 100, bottom: 100, left: 120, right: 120 },
            children: (items && items.filter(Boolean).length)
              ? items.filter(Boolean).map((it) => new Paragraph({ numbering: { reference: "bullet-list", level: 0 }, spacing: { after: 60 }, children: [new TextRun({ text: it, size: 19 })] }))
              : [new Paragraph({ children: [new TextRun({ text: "—", size: 19 })] })],
          })
        ),
      }),
    ],
  });
}

function buildTitleBlockTable(logoBuffer) {
  return new Table({
    width: { size: USABLE_WIDTH_TWIPS, type: WidthType.DXA },
    columnWidths: [HEADER_LOGO_COL, HEADER_TEXT_COL],
    borders: { top: dashedBorder, bottom: dashedBorder, left: dashedBorder, right: dashedBorder, insideHorizontal: noBorder, insideVertical: dashedBorder },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: HEADER_LOGO_COL, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 100, bottom: 100, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new ImageRun({ data: logoBuffer, transformation: { width: LOGO_W, height: LOGO_H }, type: "png" })],
              }),
            ],
          }),
          new TableCell({
            width: { size: HEADER_TEXT_COL, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 100, bottom: 100, left: 150, right: 150 },
            children: [
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "F57 INFORME SEMANAL DE SEGUIMIENTO Y", bold: true, size: 26 })] }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "EJECUCIÓN DEL PROYECTO V01", bold: true, size: 26 })] }),
            ],
          }),
        ],
      }),
    ],
  });
}

/**
 * Decodes a "data:image/xxx;base64,...." string into a Buffer + docx image type.
 */
function decodeDataUrl(dataUrl) {
  const match = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(dataUrl || "");
  if (!match) return null;
  const type = match[1].startsWith("jp") ? "jpg" : "png";
  return { buffer: Buffer.from(match[2], "base64"), type };
}

/**
 * Builds the F57 report as a .docx Buffer from wizard form data.
 * @param {object} data - shape matches the wizard's `form` state (see app/page.jsx)
 */
async function generateDocxBuffer(data) {
  const logoBuffer = fs.readFileSync(path.join(process.cwd(), "public", "logo-telecom.png"));

  const header = new Header({ children: [buildTitleBlockTable(logoBuffer), new Paragraph({ text: "", spacing: { after: 120 } })] });

  const footer = new Footer({
    children: [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                shading: { type: ShadingType.CLEAR, fill: BLUE },
                margins: { top: 60, bottom: 60, left: 150, right: 150 },
                children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Documento de uso público", bold: true, color: "FFFFFF", size: 18 })] })],
              }),
            ],
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 60 },
        children: [
          new TextRun({ text: "Página ", size: 18 }),
          new TextRun({ children: [PageNumber.CURRENT], size: 18 }),
          new TextRun({ text: " de ", size: 18 }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18 }),
        ],
      }),
    ],
  });

  const children = [];

  children.push(
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: (data.proyecto || "").toUpperCase(), bold: true, size: 24 })] }),
    new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: `Semana del Informe: del ${data.semanaInicio || "—"} al ${data.semanaFin || "—"}.`, bold: true, size: 21 })] }),

    sectionHeader("Estado General del Proyecto:  (Detalle el estado del proyecto en cuanto presupuesto, recursos, tiempo y alcance)"),
    new Paragraph({ text: "", spacing: { after: 60 } }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { insideHorizontal: thinBorder, insideVertical: thinBorder, top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
      rows: [
        labelValueRow("Presupuesto", data.estado?.presupuesto),
        labelValueRow("Recursos", data.estado?.recursos),
        labelValueRow("Cronograma", data.estado?.cronograma),
        labelValueRow("Alcance", data.estado?.alcance),
      ],
    }),
    new Paragraph({ text: "", spacing: { after: 200 } }),

    sectionHeader("Participantes:"),
    new Paragraph({ text: "", spacing: { after: 60 } }),
    ...(data.participantes || []).filter((p) => p.nombre).map((p) => bullet(`${p.cargo || "Participante"}: ${p.nombre}`)),
    new Paragraph({ text: "", spacing: { after: 200 } }),

    sectionHeader("Trabajo Realizado:  (Ingrese descripción del trabajo realizado durante el periodo del informe)"),
    new Paragraph({ text: "", spacing: { after: 60 } }),
    para(data.trabajoRealizado || "—"),
    new Paragraph({ children: [new TextRun({ text: "Avance del Período", bold: true, size: 21 })], spacing: { after: 80 } }),
    ...((data.avancePeriodo || []).filter(Boolean).length ? data.avancePeriodo.filter(Boolean).map(bullet) : [para("—")]),
    new Paragraph({ text: "", spacing: { after: 200 } }),

    sectionHeader("Resumen de Ejecución del Proyecto:  (Actualice el rendimiento del periodo)"),
    new Paragraph({ text: "", spacing: { after: 60 } }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      columnWidths: [1500, 3300, 1300, 3540],
      borders: { insideHorizontal: thinBorder, insideVertical: thinBorder, top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder },
      rows: [
        new TableRow({
          tableHeader: true,
          children: ["Nivel", "Actividad", "Cantidad", "Observaciones"].map((h, i) =>
            new TableCell({
              width: { size: [1500, 3300, 1300, 3540][i], type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, fill: BLUE_LIGHT },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: "FFFFFF", size: 20 })] })],
            })
          ),
        }),
        ...(data.resumenRows || []).filter((r) => r.nivel || r.actividad).map((r) =>
          new TableRow({
            children: [
              new TableCell({ width: { size: 1500, type: WidthType.DXA }, borders: cellBorders, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new Paragraph({ children: [new TextRun({ text: `Nivel ${r.nivel}`, size: 19 })] })] }),
              new TableCell({ width: { size: 3300, type: WidthType.DXA }, borders: cellBorders, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new Paragraph({ children: [new TextRun({ text: r.actividad || "—", size: 19 })] })] }),
              new TableCell({ width: { size: 1300, type: WidthType.DXA }, borders: cellBorders, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new Paragraph({ children: [new TextRun({ text: String(r.cantidad ?? "0"), size: 19 })] })] }),
              new TableCell({ width: { size: 3540, type: WidthType.DXA }, borders: cellBorders, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new Paragraph({ children: [new TextRun({ text: r.observaciones || "—", size: 19 })] })] }),
            ],
          })
        ),
      ],
    }),
    new Paragraph({ text: "", spacing: { after: 200 } }),

    sectionHeader("Conclusiones, Riesgos u Obstáculos  (Describir puntos más importantes y las dificultades de la semana):"),
    new Paragraph({ text: "", spacing: { after: 60 } }),
    twoColListTable([
      ["Logros", data.conclusiones?.logros],
      ["Observaciones", data.conclusiones?.observaciones],
    ]),
    new Paragraph({ text: "", spacing: { after: 100 } }),
    twoColListTable([
      ["Pendientes", data.conclusiones?.pendientes],
      ["Dificultades y obstáculos", data.conclusiones?.dificultades],
    ]),
    new Paragraph({ text: "", spacing: { after: 200 } }),

    sectionHeader("Registro Fotográfico:")
  );

  children.push(new Paragraph({ text: "", spacing: { after: 60 } }));

  const fotos = (data.fotos || []).filter((f) => f.dataUrl);
  if (fotos.length === 0) {
    children.push(para("No se adjuntaron fotografías para este período."));
  } else {
    const rows = [];
    for (let i = 0; i < fotos.length; i += 2) {
      const pair = [fotos[i], fotos[i + 1]];
      rows.push(
        new TableRow({
          children: [0, 1].map((c) => {
            const foto = pair[c];
            if (!foto) return new TableCell({ width: { size: 50, type: WidthType.PERCENTAGE }, children: [new Paragraph({ text: "" })] });
            const decoded = decodeDataUrl(foto.dataUrl);
            return new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 100, bottom: 200, left: 100, right: 100 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: decoded
                    ? [new ImageRun({ data: decoded.buffer, transformation: { width: 260, height: 175 }, type: decoded.type })]
                    : [new TextRun({ text: "[ imagen no válida ]", color: "999999", size: 18 })],
                }),
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Figura ${i + c + 1} — ${foto.comentario || ""} (${foto.categoria || "Otros"})`, italics: true, size: 18 })] }),
              ],
            });
          }),
        })
      );
    }
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { insideHorizontal: noBorder, insideVertical: noBorder, top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
        rows,
      })
    );
  }

  children.push(
    new Paragraph({ text: "", spacing: { after: 400 } }),
    new Paragraph({ children: [new TextRun({ text: `Nombre de quién realiza el Informe: ${data.firmaNombre || "—"}`, size: 21 })], spacing: { after: 60 } }),
    new Paragraph({ children: [new TextRun({ text: `Cargo: ${data.firmaCargo || "—"}`, size: 21 })], spacing: { after: 200 } }),
    new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "808080" } }, spacing: { before: 400 }, children: [new TextRun({ text: "                                                                                          " })] }),
    new Paragraph({ children: [new TextRun({ text: "Firma", italics: true, size: 18, color: "808080" })] })
  );

  const doc = new Document({
    numbering: {
      config: [{ reference: "bullet-list", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }] }],
    },
    sections: [
      {
        properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 900, bottom: 1000, left: 900, right: 900 } } },
        headers: { default: header },
        footers: { default: footer },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

module.exports = { generateDocxBuffer };
