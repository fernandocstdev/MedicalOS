import { crc32, deflateRawSync } from 'node:zlib';

/** Una celda. Los montos, las fechas (`2026-12-08`) y los meses (`2026-12`) llevan su formato de Excel. */
export type Cell = string | number | null | { money: string | number } | { date: string } | { month: string };

/** Una hoja. `header` va en negritas y queda fijo al bajar. */
export interface Sheet { name: string; header?: string[]; rows: Cell[][] }

/** Estilos de `styles.xml`, por posición. */
const STYLE = { plain: 0, bold: 1, money: 2, date: 3, month: 4 };

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

/**
 * Libro de Excel (.xlsx) sin dependencias. El texto va como cadena, nunca como fórmula: lo que escriba alguien
 * (`=…`) no se ejecuta al abrirlo.
 */
export function toXlsx(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const ids = sheets.map((_, index) => index + 1);
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + `${ids.map((id) => `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets>${sheets.map(({ name }, index) => `<sheet name="${escape(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${PACKAGE}/relationships">${ids.map((id) => `<Relationship Id="rId${id}" Type="${RELS}/worksheet" Target="worksheets/sheet${id}.xml"/>`).join('')}<Relationship Id="rId${ids.length + 1}" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="mm/yyyy"/></numFmts>`
      + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>'
      + '<cellXfs count="5"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/>'
      + `${[164, 165, 166].map((id) => `<xf xfId="0" numFmtId="${id}" applyNumberFormat="1"/>`).join('')}</cellXfs></styleSheet>`],
    ...sheets.map((sheet, index): [string, string] => [`xl/worksheets/sheet${index + 1}.xml`, sheetXml(sheet)]),
  ]);
}

function sheetXml({ header, rows }: Sheet): string {
  const columns = Math.max(header?.length ?? 0, ...rows.map((row) => row.length));
  const widths  = Array.from({ length: columns }, (_, column) =>
    Math.min(60, 2 + Math.max(10, header?.[column]?.length ?? 0, ...rows.map((row) => { const cell = row[column]; return typeof cell === 'string' ? cell.length : 0; }))));
  const line = (cells: string[], row: number) => `<row r="${row}">${cells.join('')}</row>`;
  const first = header ? 2 : 1;
  return `${XML}<worksheet xmlns="${MAIN}">`
    + (header ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '')
    + `<cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>`
    + (header ? line(header.map((label, column) => cellXml(label, `${letter(column)}1`, STYLE.bold)), 1) : '')
    + `${rows.map((row, index) => line(row.map((cell, column) => cellXml(cell, `${letter(column)}${first + index}`)), first + index)).join('')}</sheetData></worksheet>`;
}

function cellXml(cell: Cell, ref: string, style = STYLE.plain): string {
  if (cell === null) return '';
  if (typeof cell === 'string') return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(cell)}</t></is></c>`;
  const [value, format] = typeof cell === 'number' ? [cell, style]
    : 'money' in cell ? [Number(cell.money), STYLE.money]
    : 'date'  in cell ? [serial(cell.date), STYLE.date]
    : [serial(`${cell.month}-01`), STYLE.month];
  return `<c r="${ref}" s="${format}"><v>${value}</v></c>`;
}

/** Excel cuenta los días desde el 30 de diciembre de 1899. */
const serial = (date: string) => (Date.parse(`${date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000;

/** Hasta la Z: ningún reporte llega a 26 columnas. */
const letter = (column: number) => String.fromCharCode(65 + column);

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Sin los caracteres de control que XML no admite y que harían ilegible el archivo. */
const escape = (value: string) => value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (char) => ENTITIES[char]);

/** Un .xlsx es un ZIP. Nombres solo en ASCII y fecha fija (1 de enero de 1980). */
function zip(files: [name: string, content: string][]): Uint8Array<ArrayBuffer> {
  const local: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, 'utf8'), packed = deflateRawSync(data), path = Buffer.from(name, 'ascii');
    // Lo que comparten el encabezado de cada archivo y el del índice: versión, opciones, método, fecha, CRC y tamaños
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(8, 4);
    common.writeUInt16LE(0x21, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(path.length, 22);
    const position = Buffer.alloc(14);
    position.writeUInt32LE(offset, 10);
    const entry = [Buffer.from('PK\x03\x04', 'latin1'), common, path, packed];
    local.push(...entry);
    central.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, position, path);
    offset += entry.reduce((size, part) => size + part.length, 0);
  }
  const index = Buffer.concat(central), end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, index, end]));
}
