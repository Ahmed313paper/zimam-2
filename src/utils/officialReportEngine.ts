import { jsPDF } from 'jspdf';
import { Language, OfficialHeader, Section } from '../types/zimam';
import {
  A4_PAGE_HEIGHT,
  A4_PAGE_WIDTH,
  A4_ROW_HEIGHT,
  BuiltReportDocument,
  computeA4PageCapacities,
  PaginatedProjectGroupSlice,
  paginateProjectGroupBlocks,
  paginateRowsForPages,
  PROJECT_GROUP_BLOCK_GAP,
  PROJECT_GROUP_HEADER_HEIGHT,
  PROJECT_GROUP_SUBHEAD_HEIGHT,
  ReportCell,
  ReportKpiItem,
  ReportStyleId,
  ReportTableColumn,
  ReportTableRow,
} from './officialReportData';

const A4_WIDTH = A4_PAGE_WIDTH;
const A4_HEIGHT = A4_PAGE_HEIGHT;
const MOBILE_WIDTH = 1080;

interface Palette {
  pageBg: string;
  headerBg: string;
  headerText: string;
  headerSub: string;
  accent: string;
  border: string;
  borderStrong: string;
  thBg: string;
  thText: string;
  zebraBg: string;
  textPrimary: string;
  textMuted: string;
  kpiBg: string;
}

function getPalette(styleId: ReportStyleId): Palette {
  if (styleId === 'classic') {
    return {
      pageBg: '#FFFFFF',
      headerBg: '#FFFFFF',
      headerText: '#09090B',
      headerSub: '#3F3F46',
      accent: '#18181B',
      border: '#D4D4D8',
      borderStrong: '#18181B',
      thBg: '#E4E4E7',
      thText: '#09090B',
      zebraBg: '#F4F4F5',
      textPrimary: '#09090B',
      textMuted: '#52525B',
      kpiBg: '#F4F4F5',
    };
  }
  if (styleId === 'academic') {
    return {
      pageBg: '#FFFFFF',
      headerBg: '#1E293B',
      headerText: '#FFFFFF',
      headerSub: '#CBD5E1',
      accent: '#EA580C',
      border: '#CBD5E1',
      borderStrong: '#1E293B',
      thBg: '#1E293B',
      thText: '#FFFFFF',
      zebraBg: '#F8FAFC',
      textPrimary: '#0F172A',
      textMuted: '#475569',
      kpiBg: '#F8FAFC',
    };
  }
  // mobile card
  return {
    pageBg: '#FFFFFF',
    headerBg: '#181512',
    headerText: '#FFFFFF',
    headerSub: '#E4DDD5',
    accent: '#EA580C',
    border: '#E4E4E7',
    borderStrong: '#EA580C',
    thBg: '#FFF7ED',
    thText: '#9A3412',
    zebraBg: '#FAFAFA',
    textPrimary: '#18181B',
    textMuted: '#52525B',
    kpiBg: '#FFF7ED',
  };
}

function getBadgeColors(
  tone: ReportCell['badgeTone'] | ReportKpiItem['tone'],
  styleId: ReportStyleId
): { bg: string; fg: string } {
  if (styleId === 'classic') {
    if (tone === 'red') return { bg: '#E4E4E7', fg: '#09090B' };
    if (tone === 'green') return { bg: '#F4F4F5', fg: '#09090B' };
    return { bg: 'transparent', fg: '#09090B' };
  }
  switch (tone) {
    case 'green':
      return { bg: '#DCFCE7', fg: '#15803D' };
    case 'red':
      return { bg: '#FEE2E2', fg: '#B91C1C' };
    case 'amber':
      return { bg: '#FEF3C7', fg: '#B45309' };
    case 'orange':
      return { bg: '#FFEDD5', fg: '#C2410C' };
    default:
      return { bg: '#F1F5F9', fg: '#334155' };
  }
}

async function loadImageElement(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateToFit(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

export async function renderReportPagesToCanvases(params: {
  doc: BuiltReportDocument;
  styleId: ReportStyleId;
  officialHeader: OfficialHeader;
  section?: Section;
  language: Language;
}): Promise<HTMLCanvasElement[]> {
  const { doc, styleId, officialHeader, section, language } = params;
  const isAr = language === 'ar';
  const fontFamily = 'Alexandria, "Plus Jakarta Sans", system-ui, sans-serif';

  // Ensure webfonts (Alexandria / Plus Jakarta Sans) are loaded before painting
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const logoImg = await loadImageElement(officialHeader.logoDataUrl);
  const pal = getPalette(styleId);

  const isMobile = styleId === 'mobile';
  const width = isMobile ? MOBILE_WIDTH : A4_WIDTH;
  const padX = isMobile ? 48 : 64;
  const contentW = width - padX * 2;

  const hasKpis = doc.kpis.length > 0;
  const a4Metrics = computeA4PageCapacities(hasKpis);
  const isGroupedProjects =
    doc.templateId === 'projects' && Array.isArray(doc.projectGroups);
  const groupHeaderH = isMobile ? 56 : PROJECT_GROUP_HEADER_HEIGHT;
  const subHeadH = isMobile ? 42 : PROJECT_GROUP_SUBHEAD_HEIGHT;
  const groupRowH = isMobile ? 54 : A4_ROW_HEIGHT;
  const groupGap = PROJECT_GROUP_BLOCK_GAP;

  const groupedPages: PaginatedProjectGroupSlice[][] = isGroupedProjects
    ? isMobile
      ? [
          (doc.projectGroups || []).map((block) => ({
            block,
            rows: block.rows,
            isContinuation: false,
          })),
        ]
      : paginateProjectGroupBlocks({
          blocks: doc.projectGroups || [],
          page1StartY:
            48 + 190 + 20 + 104 + 18 + (hasKpis ? 88 + 20 : 0),
          contStartY: 48 + 66 + 20,
          maxBottomY: a4Metrics.maxTableBottomY,
          groupHeaderH,
          subHeadH,
          rowH: groupRowH,
          blockGap: groupGap,
        })
    : [];

  const pagesToRender = isMobile
    ? doc.pages
    : paginateRowsForPages(doc.rows, a4Metrics.page1Rows, a4Metrics.continuationRows);
  const totalPages = isGroupedProjects ? groupedPages.length : pagesToRender.length;

  const canvases: HTMLCanvasElement[] = [];

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const pageRows = isGroupedProjects ? [] : pagesToRender[pageIdx];
    const pageGroupSlices = isGroupedProjects ? groupedPages[pageIdx] || [] : [];
    const isContinuation = pageIdx > 0;

    // Layout vertical dimensions
    const topHeaderH = isContinuation ? 66 : isMobile ? 210 : 190;
    const titleBannerH = isContinuation ? 0 : isMobile ? 118 : 104;
    const kpiStripH = isContinuation || !hasKpis ? 0 : isMobile ? 110 : 88;
    const theadH = isMobile ? 64 : 52;
    const rowH = isMobile ? 58 : A4_ROW_HEIGHT;
    const footerSafeH = 140;

    const groupedMobileHeight = isGroupedProjects
      ? pageGroupSlices.reduce((acc, slice, idx) => {
          const blockH =
            slice.rows.length === 0
              ? groupHeaderH + groupRowH
              : groupHeaderH + subHeadH + slice.rows.length * groupRowH;
          return acc + blockH + (idx > 0 ? groupGap : 0);
        }, 0)
      : 0;

    const minBodyHeight = isMobile
      ? 38 +
        (isContinuation
          ? 86
          : topHeaderH + 20 + titleBannerH + 18 + (kpiStripH > 0 ? kpiStripH + 20 : 0)) +
        (isGroupedProjects
          ? Math.max(220, groupedMobileHeight)
          : theadH + Math.max(4, pageRows.length) * rowH) +
        footerSafeH +
        40
      : A4_HEIGHT;
    const height = isMobile ? Math.max(1280, minBodyHeight) : A4_HEIGHT;

    const footerTopY = height - 135;
    const maxTableBottomY = footerTopY - 30;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    // Pure white page background
    ctx.fillStyle = pal.pageBg;
    ctx.fillRect(0, 0, width, height);
    ctx.direction = isAr ? 'rtl' : 'ltr';
    ctx.textBaseline = 'middle';

    let curY = isMobile ? 38 : 48;

    // 1. TOP FORMAL HEADER
    if (!isContinuation) {
      if (styleId === 'academic' || styleId === 'mobile') {
        drawRoundedRect(ctx, padX, curY, contentW, topHeaderH, 16);
        ctx.fillStyle = pal.headerBg;
        ctx.fill();
        // Accent bottom edge
        ctx.fillStyle = pal.accent;
        ctx.fillRect(padX + 16, curY + topHeaderH - 5, contentW - 32, 5);
      } else {
        // Classic B&W crisp double-rule header box
        ctx.strokeStyle = pal.borderStrong;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(padX, curY, contentW, topHeaderH);
      }

      const hPad = 26;
      const rightX = isAr ? width - padX - hPad : padX + hPad;
      const leftX = isAr ? padX + hPad : width - padX - hPad;
      const colMaxW = (contentW - 180) / 2;

      // Start Column (Right in RTL): University, College, Dept, Stage & Section
      ctx.fillStyle = pal.headerText;
      ctx.textAlign = 'start';
      const uniName =
        officialHeader.university || (isAr ? 'الجامعة / الكلية' : 'University / College');
      ctx.font = `800 ${isMobile ? 24 : 21}px ${fontFamily}`;
      ctx.fillText(truncateToFit(ctx, uniName, colMaxW), rightX, curY + 42);

      ctx.fillStyle = pal.headerSub;
      ctx.font = `600 ${isMobile ? 19 : 16}px ${fontFamily}`;
      const colDept = [officialHeader.college, officialHeader.department]
        .filter(Boolean)
        .join(' • ');
      if (colDept) {
        ctx.fillText(truncateToFit(ctx, colDept, colMaxW), rightX, curY + 82);
      }

      const stageSec = [
        officialHeader.stage,
        section?.name || officialHeader.sectionLabel,
      ]
        .filter(Boolean)
        .join(' — ');
      if (stageSec) {
        ctx.fillText(truncateToFit(ctx, stageSec, colMaxW), rightX, curY + 118);
      }

      if (officialHeader.academicYear) {
        ctx.font = `600 ${isMobile ? 17 : 15}px ${fontFamily}`;
        ctx.fillText(
          truncateToFit(
            ctx,
            `${isAr ? 'العام الدراسي:' : 'Academic Year:'} \u2066${officialHeader.academicYear}\u2069`,
            colMaxW
          ),
          rightX,
          curY + 152
        );
      }

      // Center Logo
      const logoSize = isMobile ? 110 : 104;
      const logoX = width / 2 - logoSize / 2;
      const logoY = curY + (topHeaderH - logoSize) / 2;
      if (logoImg) {
        const ratio = Math.min(logoSize / logoImg.width, logoSize / logoImg.height);
        const dw = logoImg.width * ratio;
        const dh = logoImg.height * ratio;
        ctx.drawImage(
          logoImg,
          width / 2 - dw / 2,
          curY + (topHeaderH - dh) / 2,
          dw,
          dh
        );
      } else {
        // Subtle geometric ZIMAM seal placeholder if no college logo uploaded
        drawRoundedRect(ctx, logoX + 12, logoY + 12, logoSize - 24, logoSize - 24, 16);
        ctx.fillStyle = styleId === 'classic' ? '#F4F4F5' : 'rgba(234, 88, 12, 0.16)';
        ctx.fill();
        ctx.strokeStyle = styleId === 'classic' ? '#18181B' : '#EA580C';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = styleId === 'classic' ? '#18181B' : '#FB923C';
        ctx.font = `800 22px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.fillText(isAr ? 'زِمام' : 'ZIMAM', width / 2, curY + topHeaderH / 2);
      }

      // End Column (Left in RTL): Subject, Professor, Date
      ctx.textAlign = 'end';
      ctx.fillStyle = pal.headerText;
      ctx.font = `700 ${isMobile ? 20 : 17}px ${fontFamily}`;
      ctx.fillText(
        truncateToFit(ctx, `${isAr ? 'المادة:' : 'Subject:'} ${doc.metaSubject}`, colMaxW),
        leftX,
        curY + 46
      );

      ctx.fillStyle = pal.headerSub;
      ctx.font = `600 ${isMobile ? 19 : 16}px ${fontFamily}`;
      ctx.fillText(
        truncateToFit(ctx, `${isAr ? 'الأستاذ:' : 'Instructor:'} ${doc.metaProfessor}`, colMaxW),
        leftX,
        curY + 88
      );

      ctx.fillText(
        truncateToFit(ctx, `${isAr ? 'التاريخ:' : 'Date:'} \u2066${doc.metaDate}\u2069`, colMaxW),
        leftX,
        curY + 130
      );

      curY += topHeaderH + 20;
    } else {
      // Compact continuation header on Page 2, 3...
      drawRoundedRect(ctx, padX, curY, contentW, 66, 12);
      ctx.fillStyle = styleId === 'classic' ? '#F4F4F5' : '#1E293B';
      ctx.fill();
      if (styleId === 'classic') {
        ctx.strokeStyle = pal.borderStrong;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.fillStyle = styleId === 'classic' ? '#09090B' : '#FFFFFF';
      ctx.font = `800 ${isMobile ? 21 : 19}px ${fontFamily}`;
      ctx.textAlign = 'start';
      ctx.fillText(
        `${doc.title} — ${doc.subtitle}`,
        isAr ? width - padX - 24 : padX + 24,
        curY + 33
      );

      ctx.textAlign = 'end';
      ctx.font = `600 ${isMobile ? 18 : 16}px ${fontFamily}`;
      ctx.fillText(
        isAr ? `تابع (صفحة ${pageIdx + 1})` : `Continued (Page ${pageIdx + 1})`,
        isAr ? padX + 24 : width - padX - 24,
        curY + 33
      );

      curY += 86;
    }

    // 2. REPORT TITLE BANNER (Page 1)
    if (!isContinuation) {
      drawRoundedRect(ctx, padX, curY, contentW, titleBannerH, 12);
      ctx.fillStyle = styleId === 'classic' ? '#FFFFFF' : '#FFF7ED';
      ctx.fill();
      ctx.strokeStyle = styleId === 'classic' ? pal.borderStrong : '#FDBA74';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = pal.textPrimary;
      ctx.font = `800 ${isMobile ? 30 : 28}px ${fontFamily}`;
      ctx.fillText(doc.title, width / 2, curY + (isMobile ? 42 : 38));

      ctx.fillStyle = styleId === 'classic' ? pal.textMuted : '#C2410C';
      ctx.font = `700 ${isMobile ? 20 : 18}px ${fontFamily}`;
      ctx.fillText(doc.subtitle, width / 2, curY + (isMobile ? 84 : 74));

      curY += titleBannerH + 18;

      // 3. KPI STRIP
      if (doc.kpis.length > 0) {
        const gap = 12;
        const kpiW = (contentW - gap * (doc.kpis.length - 1)) / doc.kpis.length;
        doc.kpis.forEach((kpi, kIdx) => {
          const x = isAr
            ? width - padX - kpiW - kIdx * (kpiW + gap)
            : padX + kIdx * (kpiW + gap);
          const badge = getBadgeColors(kpi.tone, styleId);

          drawRoundedRect(ctx, x, curY, kpiW, kpiStripH, 10);
          ctx.fillStyle = styleId === 'classic' ? pal.kpiBg : badge.bg || pal.kpiBg;
          ctx.fill();
          ctx.strokeStyle = pal.border;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.fillStyle = pal.textMuted;
          ctx.font = `600 ${isMobile ? 17 : 14}px ${fontFamily}`;
          ctx.fillText(
            truncateToFit(ctx, kpi.label, kpiW - 14),
            x + kpiW / 2,
            curY + (isMobile ? 34 : 26)
          );

          ctx.fillStyle = styleId === 'classic' ? pal.textPrimary : badge.fg;
          ctx.font = `800 ${isMobile ? 26 : 22}px ${fontFamily}`;
          ctx.fillText(
            truncateToFit(ctx, kpi.value, kpiW - 14),
            x + kpiW / 2,
            curY + (isMobile ? 74 : 59)
          );
        });
        curY += kpiStripH + 20;
      }
    }

    // 4. TABLE HEADER + ROWS (or Grouped Project Blocks for Template 2)
    if (isGroupedProjects) {
      if (doc.emptyNotice && pageGroupSlices.length === 0) {
        drawRoundedRect(ctx, padX, curY + 24, contentW, 130, 12);
        ctx.fillStyle = pal.zebraBg;
        ctx.fill();
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = pal.textMuted;
        ctx.font = `700 ${isMobile ? 22 : 19}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.fillText(doc.emptyNotice, width / 2, curY + 89);
      } else {
        const blockCols = doc.columns.filter((c) => c.key !== 'group');
        const blockTotalWeight =
          blockCols.reduce((sum, c) => sum + c.widthWeight, 0) || 1;
        const blockColRects: { col: ReportTableColumn; x: number; w: number }[] = [];
        let bOffset = 0;
        for (const col of blockCols) {
          const colW = (col.widthWeight / blockTotalWeight) * contentW;
          const colX = isAr
            ? width - padX - bOffset - colW
            : padX + bOffset;
          blockColRects.push({ col, x: colX, w: colW });
          bOffset += colW;
        }

        pageGroupSlices.forEach((slice, sIdx) => {
          // Enforce 28px vertical blank gap between consecutive group blocks
          if (sIdx > 0) {
            curY += groupGap;
          }

          if (!isMobile && curY + groupHeaderH > maxTableBottomY) return;

          const blockStartY = curY;

          // Group Block Header Bar (Group Name, Project Title, Crown Leader, Member Count)
          ctx.fillStyle =
            styleId === 'classic'
              ? '#E4E4E7'
              : styleId === 'academic'
                ? '#1E293B'
                : '#FFF7ED';
          ctx.fillRect(padX, curY, contentW, groupHeaderH);

          // Accent stripe on top of header bar for Academic & Mobile
          if (styleId !== 'classic') {
            ctx.fillStyle = pal.accent;
            ctx.fillRect(padX, curY, contentW, 4);
          }

          const gTitleText = slice.block.projectName
            ? `${slice.block.label} — ${slice.block.projectName}`
            : slice.block.label;
          const contSuffix = slice.isContinuation
            ? isAr
              ? ' (تابع)'
              : ' (cont.)'
            : '';

          const headerStartX = isAr ? width - padX - 18 : padX + 18;
          const headerEndX = isAr ? padX + 18 : width - padX - 18;

          ctx.fillStyle =
            styleId === 'classic'
              ? '#09090B'
              : styleId === 'academic'
                ? '#FFFFFF'
                : '#9A3412';
          ctx.font = `800 ${isMobile ? 20 : 17}px ${fontFamily}`;
          ctx.textAlign = 'start';
          ctx.fillText(
            truncateToFit(ctx, `${gTitleText}${contSuffix}`, contentW * 0.56),
            headerStartX,
            curY + groupHeaderH / 2
          );

          const rightMetaParts: string[] = [];
          if (slice.block.leaderName) {
            rightMetaParts.push(`👑 ${slice.block.leaderName}`);
          }
          rightMetaParts.push(
            `${slice.block.memberCount} ${isAr ? 'أعضاء' : 'members'}`
          );

          ctx.fillStyle =
            styleId === 'classic'
              ? '#3F3F46'
              : styleId === 'academic'
                ? '#FDBA74'
                : '#C2410C';
          ctx.font = `700 ${isMobile ? 17 : 14}px ${fontFamily}`;
          ctx.textAlign = 'end';
          ctx.fillText(
            truncateToFit(ctx, rightMetaParts.join('  •  '), contentW * 0.4),
            headerEndX,
            curY + groupHeaderH / 2
          );

          curY += groupHeaderH;

          if (slice.rows.length === 0) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(padX, curY, contentW, groupRowH);
            ctx.fillStyle = pal.textMuted;
            ctx.font = `600 ${isMobile ? 17 : 14}px ${fontFamily}`;
            ctx.textAlign = 'center';
            ctx.fillText(
              isAr ? 'لا يوجد أعضاء في هذا الكروب بعد' : 'No members in this group yet',
              width / 2,
              curY + groupRowH / 2
            );
            curY += groupRowH;
          } else {
            // Group Column Sub-Header
            ctx.fillStyle =
              styleId === 'classic'
                ? '#F4F4F5'
                : styleId === 'academic'
                  ? '#F1F5F9'
                  : '#FFEDD5';
            ctx.fillRect(padX, curY, contentW, subHeadH);
            ctx.strokeStyle = pal.border;
            ctx.lineWidth = 1;
            ctx.strokeRect(padX, curY, contentW, subHeadH);

            ctx.fillStyle = pal.textPrimary;
            ctx.font = `700 ${isMobile ? 16 : 13.5}px ${fontFamily}`;

            blockColRects.forEach(({ col, x, w }, cIdx) => {
              if (cIdx > 0) {
                const lineX = isAr ? x + w : x;
                ctx.beginPath();
                ctx.moveTo(lineX, curY);
                ctx.lineTo(lineX, curY + subHeadH);
                ctx.strokeStyle = pal.border;
                ctx.lineWidth = 1;
                ctx.stroke();
              }
              const align = col.align || 'start';
              ctx.textAlign = align;
              const textX =
                align === 'center'
                  ? x + w / 2
                  : align === 'end'
                    ? isAr
                      ? x + 14
                      : x + w - 14
                    : isAr
                      ? x + w - 14
                      : x + 14;
              ctx.fillText(
                truncateToFit(ctx, col.label, w - 18),
                textX,
                curY + subHeadH / 2
              );
            });

            curY += subHeadH;

            // Member Rows inside this Group Block
            slice.rows.forEach((row: ReportTableRow, rIdx: number) => {
              if (!isMobile && curY + groupRowH > maxTableBottomY) return;
              const isZebra = rIdx % 2 === 1;
              ctx.fillStyle = isZebra ? pal.zebraBg : '#FFFFFF';
              ctx.fillRect(padX, curY, contentW, groupRowH);

              ctx.strokeStyle = pal.border;
              ctx.lineWidth = 1;
              ctx.strokeRect(padX, curY, contentW, groupRowH);

              blockColRects.forEach(({ col, x, w }, cIdx) => {
                if (cIdx > 0) {
                  const lineX = isAr ? x + w : x;
                  ctx.beginPath();
                  ctx.moveTo(lineX, curY);
                  ctx.lineTo(lineX, curY + groupRowH);
                  ctx.strokeStyle = pal.border;
                  ctx.lineWidth = 1;
                  ctx.stroke();
                }

                const cell = row[col.key] || { text: '' };
                if (!cell.text) return;

                const align = col.align || 'start';
                const fontSize = isMobile ? 18 : 15;
                ctx.font = `${cell.bold ? '700' : '500'} ${fontSize}px ${fontFamily}`;

                if (cell.badgeTone && cell.badgeTone !== 'neutral' && styleId !== 'classic') {
                  const colors = getBadgeColors(cell.badgeTone, styleId);
                  const pillW = Math.min(w - 16, ctx.measureText(cell.text).width + 24);
                  const pillH = isMobile ? 32 : 27;
                  const pillX = x + (w - pillW) / 2;
                  const pillY = curY + (groupRowH - pillH) / 2;

                  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
                  ctx.fillStyle = colors.bg;
                  ctx.fill();
                  ctx.fillStyle = colors.fg;
                  ctx.textAlign = 'center';
                  ctx.fillText(
                    truncateToFit(ctx, cell.text, pillW - 10),
                    x + w / 2,
                    curY + groupRowH / 2
                  );
                } else {
                  ctx.fillStyle = pal.textPrimary;
                  ctx.textAlign = align;
                  const textX =
                    align === 'center'
                      ? x + w / 2
                      : align === 'end'
                        ? isAr
                          ? x + 14
                          : x + w - 14
                        : isAr
                          ? x + w - 14
                          : x + 14;
                  ctx.fillText(
                    truncateToFit(ctx, cell.text, w - 22),
                    textX,
                    curY + groupRowH / 2
                  );
                }
              });

              curY += groupRowH;
            });
          }

          // Distinct outer frame around each group block
          ctx.strokeStyle = pal.borderStrong;
          ctx.lineWidth = 2;
          ctx.strokeRect(padX, blockStartY, contentW, curY - blockStartY);
        });
      }
    } else {
      const totalWeight = doc.columns.reduce((sum, c) => sum + c.widthWeight, 0) || 1;
      const colRects: { col: ReportTableColumn; x: number; w: number }[] = [];
      let runningOffset = 0;

      for (const col of doc.columns) {
        const colW = (col.widthWeight / totalWeight) * contentW;
        const colX = isAr
          ? width - padX - runningOffset - colW
          : padX + runningOffset;
        colRects.push({ col, x: colX, w: colW });
        runningOffset += colW;
      }

      // Table Header Bar
      ctx.fillStyle = pal.thBg;
      ctx.fillRect(padX, curY, contentW, theadH);
      ctx.strokeStyle = pal.borderStrong;
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, curY, contentW, theadH);

      ctx.fillStyle = pal.thText;
      ctx.font = `800 ${isMobile ? 19 : 16}px ${fontFamily}`;

      colRects.forEach(({ col, x, w }, cIdx) => {
        if (cIdx > 0) {
          const lineX = isAr ? x + w : x;
          ctx.beginPath();
          ctx.moveTo(lineX, curY);
          ctx.lineTo(lineX, curY + theadH);
          ctx.strokeStyle = styleId === 'academic' ? 'rgba(255,255,255,0.2)' : pal.border;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        const align = col.align || 'start';
        ctx.textAlign = align;
        const textX =
          align === 'center'
            ? x + w / 2
            : align === 'end'
              ? isAr
                ? x + 14
                : x + w - 14
              : isAr
                ? x + w - 14
                : x + 14;
        ctx.fillText(truncateToFit(ctx, col.label, w - 20), textX, curY + theadH / 2);
      });

      curY += theadH;

      // Empty notice or Table Rows (clamped strictly above maxTableBottomY)
      if (doc.emptyNotice && pageRows.length === 0) {
        drawRoundedRect(ctx, padX, curY + 24, contentW, 130, 12);
        ctx.fillStyle = pal.zebraBg;
        ctx.fill();
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = pal.textMuted;
        ctx.font = `700 ${isMobile ? 22 : 19}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.fillText(doc.emptyNotice, width / 2, curY + 89);
      } else {
        const maxFitRows = isMobile
          ? pageRows.length
          : Math.max(0, Math.floor((maxTableBottomY - curY) / rowH));
        const safePageRows = pageRows.slice(0, maxFitRows);

        safePageRows.forEach((row: ReportTableRow, rIdx: number) => {
          if (curY + rowH > maxTableBottomY) return;
          const isZebra = rIdx % 2 === 1;
          ctx.fillStyle = isZebra ? pal.zebraBg : '#FFFFFF';
          ctx.fillRect(padX, curY, contentW, rowH);

          ctx.strokeStyle = pal.border;
          ctx.lineWidth = 1;
          ctx.strokeRect(padX, curY, contentW, rowH);

          colRects.forEach(({ col, x, w }, cIdx) => {
            if (cIdx > 0) {
              const lineX = isAr ? x + w : x;
              ctx.beginPath();
              ctx.moveTo(lineX, curY);
              ctx.lineTo(lineX, curY + rowH);
              ctx.strokeStyle = pal.border;
              ctx.lineWidth = 1;
              ctx.stroke();
            }

            const cell = row[col.key] || { text: '' };
            if (!cell.text) return;

            const align = col.align || 'start';
            const fontSize = isMobile ? 19 : 15;
            ctx.font = `${cell.bold ? '700' : '500'} ${fontSize}px ${fontFamily}`;

            if (cell.badgeTone && cell.badgeTone !== 'neutral' && styleId !== 'classic') {
              const colors = getBadgeColors(cell.badgeTone, styleId);
              const pillW = Math.min(w - 16, ctx.measureText(cell.text).width + 24);
              const pillH = isMobile ? 34 : 27;
              const pillX = x + (w - pillW) / 2;
              const pillY = curY + (rowH - pillH) / 2;

              drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
              ctx.fillStyle = colors.bg;
              ctx.fill();
              ctx.fillStyle = colors.fg;
              ctx.textAlign = 'center';
              ctx.fillText(truncateToFit(ctx, cell.text, pillW - 10), x + w / 2, curY + rowH / 2);
            } else {
              ctx.fillStyle = pal.textPrimary;
              ctx.textAlign = align;
              const textX =
                align === 'center'
                  ? x + w / 2
                  : align === 'end'
                    ? isAr
                      ? x + 14
                      : x + w - 14
                    : isAr
                      ? x + w - 14
                      : x + 14;
              ctx.fillText(truncateToFit(ctx, cell.text, w - 22), textX, curY + rowH / 2);
            }
          });

          curY += rowH;
        });
      }
    }

    // 5. MANDATORY FULL BOTTOM FORMAL FOOTER ON EVERY PAGE (140px safe zone)
    ctx.beginPath();
    ctx.moveTo(padX, footerTopY);
    ctx.lineTo(width - padX, footerTopY);
    ctx.strokeStyle = pal.borderStrong;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const footerRowY = footerTopY + 38;
    const repValue = officialHeader.repName?.trim() || '—';
    const repLabel = isAr ? `ممثل الشعبة: ${repValue}` : `Section Rep: ${repValue}`;
    const signatureLabel = isAr
      ? 'توقيع أستاذ المادة: ____________________'
      : 'Instructor Signature: ____________________';
    const pageLabel = isAr
      ? `صفحة ${pageIdx + 1} من ${totalPages}`
      : `Page ${pageIdx + 1} of ${totalPages}`;

    // Right edge (x = width - padX)
    ctx.fillStyle = pal.textPrimary;
    ctx.font = `700 ${isMobile ? 17 : 15}px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(truncateToFit(ctx, repLabel, contentW * 0.34), width - padX, footerRowY);

    // Center (x = width / 2)
    ctx.fillStyle = pal.textMuted;
    ctx.font = `700 ${isMobile ? 16 : 14}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(pageLabel, width / 2, footerRowY);

    ctx.fillStyle = pal.textMuted;
    ctx.font = `600 ${isMobile ? 13 : 12}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText('ZIMAM • MIRVA', width / 2, footerTopY + 78);

    // Left edge (x = padX)
    ctx.fillStyle = pal.textPrimary;
    ctx.font = `700 ${isMobile ? 17 : 15}px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText(truncateToFit(ctx, signatureLabel, contentW * 0.36), padX, footerRowY);

    canvases.push(canvas);
  }

  return canvases;
}

export function exportCanvasesToPDF(
  canvases: HTMLCanvasElement[],
  filename: string
): void {
  if (canvases.length === 0) return;
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;

  canvases.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    const ratio = canvas.height / canvas.width;
    let renderW = pageW;
    let renderH = pageW * ratio;
    if (renderH > pageH) {
      renderH = pageH;
      renderW = pageH / ratio;
    }
    const offsetX = (pageW - renderW) / 2;
    const offsetY = 0;
    pdf.addImage(imgData, 'JPEG', offsetX, offsetY, renderW, renderH);
  });

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function exportCanvasesToPNG(
  canvases: HTMLCanvasElement[],
  baseFilename: string
): void {
  const cleanBase = baseFilename.replace(/\.png$/i, '');
  canvases.forEach((canvas, idx) => {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download =
      canvases.length > 1 ? `${cleanBase}-p${idx + 1}.png` : `${cleanBase}.png`;
    a.click();
  });
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function shareReportCanvases(
  canvases: HTMLCanvasElement[],
  doc: BuiltReportDocument,
  baseFilename: string
): Promise<'shared' | 'downloaded'> {
  if (canvases.length > 0 && typeof navigator !== 'undefined' && navigator.share) {
    try {
      const files: File[] = [];
      for (let i = 0; i < canvases.length; i++) {
        const blob = await canvasToBlob(canvases[i]);
        if (blob) {
          const name =
            canvases.length > 1 ? `${baseFilename}-p${i + 1}.png` : `${baseFilename}.png`;
          files.push(new File([blob], name, { type: 'image/png' }));
        }
      }
      if (files.length > 0 && navigator.canShare?.({ files })) {
        await navigator.share({
          files,
          title: doc.title,
          text: doc.telegramSummary,
        });
        return 'shared';
      }
    } catch {
      // Fall back to clean download
    }
  }
  exportCanvasesToPNG(canvases, baseFilename);
  return 'downloaded';
}
