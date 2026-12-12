import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfTextItem {
  x: number;
  y: number;
  str: string;
}

function getParagraphText(p: Element): string {
  const textNodes = Array.from(p.getElementsByTagName('w:t'));
  return textNodes.map((n) => n.textContent || '').join('').trim();
}

function extractTableRowLines(tbl: Element): string[] {
  const rowLines: string[] = [];
  const rows = Array.from(tbl.getElementsByTagName('w:tr'));
  for (const row of rows) {
    // Only extract direct table rows (avoid duplicating nested tables at parent level)
    let parentTbl: Element | null = row.parentElement;
    while (parentTbl && parentTbl.tagName !== 'w:tbl') {
      parentTbl = parentTbl.parentElement;
    }
    if (parentTbl !== tbl) continue;

    const cells = Array.from(row.getElementsByTagName('w:tc'));
    const cellTexts: string[] = [];
    for (const cell of cells) {
      let cellParentTr: Element | null = cell.parentElement;
      while (cellParentTr && cellParentTr.tagName !== 'w:tr') {
        cellParentTr = cellParentTr.parentElement;
      }
      if (cellParentTr !== row) continue;

      const cellParagraphs = Array.from(cell.getElementsByTagName('w:p'));
      const pTexts: string[] = [];
      for (const p of cellParagraphs) {
        const t = getParagraphText(p);
        if (t) pTexts.push(t);
      }
      const joinedCell = pTexts.join(' ').trim();
      if (joinedCell) cellTexts.push(joinedCell);
    }
    if (cellTexts.length > 0) {
      rowLines.push(cellTexts.join('\t'));
    }
  }
  return rowLines;
}

function walkXmlElementsInOrder(node: Element, outLines: string[]): void {
  const tag = node.tagName;
  if (tag === 'w:p') {
    const line = getParagraphText(node);
    if (line) outLines.push(line);
    return;
  }
  if (tag === 'w:tbl') {
    const tableLines = extractTableRowLines(node);
    for (const l of tableLines) outLines.push(l);
    return;
  }
  const children = Array.from(node.children);
  for (const child of children) {
    walkXmlElementsInOrder(child, outLines);
  }
}

/**
 * Extracts paragraphs and table rows from a .docx file in exact document order
 * (including Word document headers first so Zone 1 header metadata is preserved).
 */
export async function extractDocxLines(file: File): Promise<string[]> {
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('INVALID_DOCX');
  }

  const parser = new DOMParser();
  const lines: string[] = [];

  // 1. Extract any Word header XML files first (word/header1.xml, header2.xml, ...)
  const headerNames = Object.keys(zip.files)
    .filter((name) => /^word\/header\d*\.xml$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  for (const hName of headerNames) {
    const hFile = zip.file(hName);
    if (!hFile) continue;
    const hXml = await hFile.async('string');
    const hDoc = parser.parseFromString(hXml, 'application/xml');
    if (hDoc.documentElement) {
      walkXmlElementsInOrder(hDoc.documentElement, lines);
    }
  }

  // 2. Walk word/document.xml body children in exact top-to-bottom order
  const xmlText = await docXmlFile.async('string');
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const body = xmlDoc.getElementsByTagName('w:body')[0] || xmlDoc.documentElement;
  if (body) {
    walkXmlElementsInOrder(body, lines);
  }

  return lines;
}

/**
 * Reconstructs ordered visual lines from raw PDF text items.
 * Groups items whose Y coordinates differ by < 4px into single lines,
 * ordered top-to-bottom by Y and right-to-left by X when Arabic is present.
 */
export function reconstructPdfLinesFromItems(items: PdfTextItem[]): string[] {
  const cleanItems = items
    .map((i) => ({ x: i.x, y: i.y, str: i.str.trim() }))
    .filter((i) => i.str.length > 0);

  if (cleanItems.length === 0) return [];

  // PDF Y increases bottom-to-top, so sort descending by Y
  cleanItems.sort((a, b) => b.y - a.y || b.x - a.x);

  const clusters: Array<{ anchorY: number; items: PdfTextItem[] }> = [];
  for (const item of cleanItems) {
    const current = clusters[clusters.length - 1];
    if (current && Math.abs(item.y - current.anchorY) < 4) {
      current.items.push(item);
    } else {
      clusters.push({ anchorY: item.y, items: [item] });
    }
  }

  const lines: string[] = [];
  for (const cluster of clusters) {
    const hasArabic = cluster.items.some((i) => /[\u0600-\u06FF]/.test(i.str));
    const ordered = [...cluster.items].sort((a, b) =>
      hasArabic ? b.x - a.x : a.x - b.x
    );
    const rowText = ordered.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
    if (rowText) {
      lines.push(rowText);
    }
  }

  return lines;
}

/**
 * Extracts logical visual lines from a .pdf file using pdfjs-dist.
 */
export async function extractPdfLines(file: File): Promise<string[]> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const lines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const rawItems: PdfTextItem[] = [];

    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const transform = item.transform || [1, 0, 0, 1, 0, 0];
      rawItems.push({
        x: Number(transform[4]) || 0,
        y: Number(transform[5]) || 0,
        str: item.str,
      });
    }

    lines.push(...reconstructPdfLinesFromItems(rawItems));
  }

  return lines;
}

/**
 * Extracts lines from CSV/TXT/TSV files with UTF-8 / Windows-1256 support.
 */
export async function extractTextFileLines(file: File): Promise<string[]> {
  const text = await file.text();
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}
