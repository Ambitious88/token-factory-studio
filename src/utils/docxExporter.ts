import JSZip from 'jszip';
import { buildServerKeyPoints } from '../engine/serverAnatomy';
import type { CalculatedSolution, DiagnosticItem, KeyPointStatus } from '../types';
import { svgElementToPngDataUrl } from './svgExport';
import type { ExportSvgRefs } from './exporters';

export interface DocxDiagramImage {
  key: 'overall' | 'exploded' | 'network' | 'storage' | 'rack';
  caption: string;
  dataUrl: string;
  aspect: number; // width / height
}

// A4 page: 11906 x 16838 dxa; margins left/right 1345 dxa (~2.37 cm) => printable width = 9216 dxa (~16.25 cm = 5852160 EMU)
const PAGE_CONTENT_DXA = 9216;
const MAX_IMAGE_WIDTH_EMU = 5760000; // ~16.0 cm
const MAX_IMAGE_HEIGHT_EMU = 3650000; // ~10.1 cm

const COLOR_DARK = '0F172A';
const COLOR_PRIMARY = '1D4ED8';
const COLOR_SUB = '475569';
const COLOR_MUTED = '64748B';
const COLOR_BORDER = 'CBD5E1';
const COLOR_ZEBRA = 'F8FAFC';
const COLOR_CALLOUT_BG = 'EFF6FF';
const COLOR_WARN_BG = 'FFFBEB';
const COLOR_WARN_BORDER = 'D97706';
const COLOR_PASS_BG = 'ECFDF5';
const COLOR_PASS_BORDER = '059669';
const COLOR_ERR_BG = 'FFF1F2';
const COLOR_ERR_BORDER = 'E11D48';

function safeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\s]+/g, '_').slice(0, 60) || 'token_factory_solution';
}

function escapeXml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function base64ToUint8Array(dataUrl: string): Uint8Array | null {
  const idx = dataUrl.indexOf('base64,');
  if (idx < 0) return null;
  const b64 = dataUrl.slice(idx + 7).replace(/\s+/g, '');
  if (!b64) return null;
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function runXml(
  text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    sizeHalfPt?: number;
    color?: string;
    font?: string;
  }
): string {
  const font = opts?.font ?? 'Microsoft YaHei';
  const rPrParts = [
    `<w:rFonts w:ascii="${escapeXml(font)}" w:hAnsi="${escapeXml(font)}" w:eastAsia="${escapeXml(font)}" w:cs="${escapeXml(font)}"/>`,
    opts?.bold ? '<w:b/><w:bCs/>' : '',
    opts?.italic ? '<w:i/><w:iCs/>' : '',
    opts?.sizeHalfPt ? `<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>` : '',
    opts?.color ? `<w:color w:val="${opts.color}"/>` : '',
  ].join('');
  return `<w:r><w:rPr>${rPrParts}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function paragraphXml(
  runs: string,
  opts?: {
    style?: string;
    align?: 'left' | 'center' | 'right' | 'both';
    spaceBefore?: number;
    spaceAfter?: number;
    line?: number;
    indentLeft?: number;
    firstLine?: number;
    keepNext?: boolean;
    pageBreakBefore?: boolean;
    shading?: string;
    leftBorder?: { color: string; sz: number };
    bottomBorder?: { color: string; sz: number };
  }
): string {
  const pPr: string[] = [];
  if (opts?.style) pPr.push(`<w:pStyle w:val="${opts.style}"/>`);
  if (opts?.keepNext) pPr.push('<w:keepNext/>');
  if (opts?.pageBreakBefore) pPr.push('<w:pageBreakBefore/>');
  if (opts?.leftBorder || opts?.bottomBorder) {
    const b: string[] = [];
    if (opts.leftBorder) {
      b.push(`<w:left w:val="single" w:sz="${opts.leftBorder.sz}" w:space="10" w:color="${opts.leftBorder.color}"/>`);
    }
    if (opts.bottomBorder) {
      b.push(`<w:bottom w:val="single" w:sz="${opts.bottomBorder.sz}" w:space="4" w:color="${opts.bottomBorder.color}"/>`);
    }
    pPr.push(`<w:pBdr>${b.join('')}</w:pBdr>`);
  }
  if (opts?.shading) {
    pPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${opts.shading}"/>`);
  }
  const spBefore = opts?.spaceBefore ?? 0;
  const spAfter = opts?.spaceAfter ?? 120;
  const line = opts?.line ?? 320;
  pPr.push(`<w:spacing w:before="${spBefore}" w:after="${spAfter}" w:line="${line}" w:lineRule="auto"/>`);
  if (opts?.indentLeft || opts?.firstLine) {
    const indAttrs = [
      opts.indentLeft ? `w:left="${opts.indentLeft}"` : '',
      opts.firstLine ? `w:firstLine="${opts.firstLine}"` : '',
    ]
      .filter(Boolean)
      .join(' ');
    pPr.push(`<w:ind ${indAttrs}/>`);
  }
  if (opts?.align) {
    pPr.push(`<w:jc w:val="${opts.align}"/>`);
  }
  return `<w:p><w:pPr>${pPr.join('')}</w:pPr>${runs}</w:p>`;
}

function pageBreakXml(): string {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

function heading1Xml(title: string, newPage = true): string {
  return paragraphXml(
    runXml(title, { bold: true, sizeHalfPt: 30, color: COLOR_DARK }),
    {
      style: 'Heading1',
      spaceBefore: 160,
      spaceAfter: 180,
      line: 300,
      keepNext: true,
      pageBreakBefore: newPage,
      shading: COLOR_CALLOUT_BG,
      leftBorder: { color: COLOR_PRIMARY, sz: 24 },
      bottomBorder: { color: 'BFDBFE', sz: 6 },
    }
  );
}

function heading2Xml(title: string): string {
  return paragraphXml(
    runXml(title, { bold: true, sizeHalfPt: 25, color: COLOR_PRIMARY }),
    {
      style: 'Heading2',
      spaceBefore: 200,
      spaceAfter: 100,
      line: 280,
      keepNext: true,
      bottomBorder: { color: 'E2E8F0', sz: 4 },
    }
  );
}

function bodyParaXml(text: string): string {
  return paragraphXml(runXml(text, { sizeHalfPt: 21, color: COLOR_DARK }), {
    align: 'both',
    spaceBefore: 40,
    spaceAfter: 120,
    line: 340,
    firstLine: 420,
  });
}

function bulletXml(lead: string, content: string): string {
  return paragraphXml(
    runXml('●  ', { bold: true, sizeHalfPt: 18, color: COLOR_PRIMARY }) +
      runXml(lead, { bold: true, sizeHalfPt: 20, color: COLOR_DARK }) +
      runXml(content, { sizeHalfPt: 20, color: COLOR_SUB }),
    {
      spaceBefore: 30,
      spaceAfter: 70,
      line: 320,
      indentLeft: 280,
    }
  );
}

function calloutBoxXml(
  title: string,
  lines: string[],
  variant: 'info' | 'pass' | 'warn' | 'err' = 'info'
): string {
  const palette =
    variant === 'pass'
      ? { bg: COLOR_PASS_BG, border: COLOR_PASS_BORDER, titleCol: '047857' }
      : variant === 'warn'
      ? { bg: COLOR_WARN_BG, border: COLOR_WARN_BORDER, titleCol: 'B45309' }
      : variant === 'err'
      ? { bg: COLOR_ERR_BG, border: COLOR_ERR_BORDER, titleCol: 'BE123C' }
      : { bg: COLOR_CALLOUT_BG, border: COLOR_PRIMARY, titleCol: COLOR_PRIMARY };

  const innerParagraphs = [
    paragraphXml(runXml(title, { bold: true, sizeHalfPt: 21, color: palette.titleCol }), {
      spaceBefore: 20,
      spaceAfter: 60,
      line: 280,
    }),
    ...lines.map((line) =>
      paragraphXml(runXml(line, { sizeHalfPt: 19, color: COLOR_DARK }), {
        spaceBefore: 10,
        spaceAfter: 40,
        line: 300,
      })
    ),
  ].join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${PAGE_CONTENT_DXA}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="${palette.border}"/>
        <w:left w:val="single" w:sz="24" w:space="0" w:color="${palette.border}"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="${palette.border}"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="${palette.border}"/>
      </w:tblBorders>
      <w:tblCellMar>
        <w:top w:w="110" w:type="dxa"/>
        <w:left w:w="180" w:type="dxa"/>
        <w:bottom w:w="110" w:type="dxa"/>
        <w:right w:w="160" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="${PAGE_CONTENT_DXA}"/></w:tblGrid>
    <w:tr>
      <w:trPr><w:cantSplit/></w:trPr>
      <w:tc>
        <w:tcPr>
          <w:tcW w:w="${PAGE_CONTENT_DXA}" w:type="dxa"/>
          <w:shd w:val="clear" w:color="auto" w:fill="${palette.bg}"/>
        </w:tcPr>
        ${innerParagraphs}
      </w:tc>
    </w:tr>
  </w:tbl>${paragraphXml('', { spaceBefore: 0, spaceAfter: 80, line: 200 })}`;
}

interface TableCellSpec {
  text: string;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  color?: string;
  fill?: string;
}

function buildTableXml(
  headers: string[],
  rows: (string | TableCellSpec)[][],
  colPctWeights: number[],
  opts?: {
    highlightLastRow?: boolean;
    colAligns?: ('left' | 'center' | 'right')[];
    fontSizeHalfPt?: number;
  }
): string {
  const totalWeight = colPctWeights.reduce((s, w) => s + w, 0) || 1;
  const colWidths = colPctWeights.map((w) => Math.max(420, Math.round((w / totalWeight) * PAGE_CONTENT_DXA)));
  // Adjust last column so sum matches PAGE_CONTENT_DXA exactly
  const widthSum = colWidths.reduce((s, w) => s + w, 0);
  colWidths[colWidths.length - 1] += PAGE_CONTENT_DXA - widthSum;

  const fontSz = opts?.fontSizeHalfPt ?? 18;
  const gridXml = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');

  const headerCells = headers
    .map((h, idx) => {
      const align = opts?.colAligns?.[idx] ?? 'left';
      return `<w:tc>
        <w:tcPr>
          <w:tcW w:w="${colWidths[idx]}" w:type="dxa"/>
          <w:shd w:val="clear" w:color="auto" w:fill="${COLOR_DARK}"/>
          <w:vAlign w:val="center"/>
        </w:tcPr>
        ${paragraphXml(runXml(h, { bold: true, sizeHalfPt: fontSz, color: 'FFFFFF' }), {
          align,
          spaceBefore: 40,
          spaceAfter: 40,
          line: 240,
        })}
      </w:tc>`;
    })
    .join('');

  const headerRow = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${headerCells}</w:tr>`;

  const bodyRows = rows
    .map((row, rIdx) => {
      const isLast = opts?.highlightLastRow && rIdx === rows.length - 1;
      const defaultFill = isLast ? COLOR_CALLOUT_BG : rIdx % 2 === 0 ? 'FFFFFF' : COLOR_ZEBRA;
      const cells = row
        .map((cell, cIdx) => {
          const spec: TableCellSpec = typeof cell === 'string' ? { text: cell } : cell;
          const align = spec.align ?? opts?.colAligns?.[cIdx] ?? 'left';
          const fill = spec.fill ?? defaultFill;
          const bold = spec.bold ?? isLast;
          const color = spec.color ?? (isLast ? COLOR_PRIMARY : COLOR_DARK);
          return `<w:tc>
            <w:tcPr>
              <w:tcW w:w="${colWidths[cIdx]}" w:type="dxa"/>
              <w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>
              <w:vAlign w:val="center"/>
            </w:tcPr>
            ${paragraphXml(runXml(spec.text, { bold, sizeHalfPt: fontSz, color }), {
              align,
              spaceBefore: 35,
              spaceAfter: 35,
              line: 250,
            })}
          </w:tc>`;
        })
        .join('');
      return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells}</w:tr>`;
    })
    .join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${PAGE_CONTENT_DXA}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="${COLOR_DARK}"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="${COLOR_BORDER}"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="${COLOR_DARK}"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="${COLOR_BORDER}"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
      </w:tblBorders>
      <w:tblCellMar>
        <w:top w:w="70" w:type="dxa"/>
        <w:left w:w="100" w:type="dxa"/>
        <w:bottom w:w="70" w:type="dxa"/>
        <w:right w:w="100" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>
    <w:tblGrid>${gridXml}</w:tblGrid>
    ${headerRow}
    ${bodyRows}
  </w:tbl>${paragraphXml('', { spaceBefore: 0, spaceAfter: 100, line: 200 })}`;
}

function imageFigureXml(relId: string, docPrId: number, name: string, caption: string, aspect: number): string {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.2 ? aspect : 16 / 9;
  let cx = MAX_IMAGE_WIDTH_EMU;
  let cy = Math.round(cx / safeAspect);
  if (cy > MAX_IMAGE_HEIGHT_EMU) {
    cy = MAX_IMAGE_HEIGHT_EMU;
    cx = Math.round(cy * safeAspect);
  }
  const safeName = escapeXml(name);
  const drawing = `<w:r>
    <w:drawing>
      <wp:inline distT="0" distB="0" distL="0" distR="0"
        xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
        <wp:extent cx="${cx}" cy="${cy}"/>
        <wp:effectExtent l="0" t="0" r="0" b="0"/>
        <wp:docPr id="${docPrId}" name="${safeName}"/>
        <wp:cNvGraphicFramePr>
          <a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>
        </wp:cNvGraphicFramePr>
        <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
          <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:nvPicPr>
                <pic:cNvPr id="${docPrId}" name="${safeName}"/>
                <pic:cNvPicPr/>
              </pic:nvPicPr>
              <pic:blipFill>
                <a:blip r:embed="${relId}"/>
                <a:stretch><a:fillRect/></a:stretch>
              </pic:blipFill>
              <pic:spPr>
                <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
                <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
              </pic:spPr>
            </pic:pic>
          </a:graphicData>
        </a:graphic>
      </wp:inline>
    </w:drawing>
  </w:r>`;

  return (
    paragraphXml(drawing, { align: 'center', spaceBefore: 100, spaceAfter: 60, keepNext: true, line: 240 }) +
    paragraphXml(runXml(caption, { italic: true, sizeHalfPt: 18, color: COLOR_MUTED }), {
      align: 'center',
      spaceBefore: 0,
      spaceAfter: 160,
      line: 240,
    })
  );
}

function keyPointStatusLabel(status: KeyPointStatus): { text: string; color: string; fill: string } {
  if (status === 'optimal') return { text: '核心优势', color: '047857', fill: COLOR_PASS_BG };
  if (status === 'attention') return { text: '重点关注', color: 'B45309', fill: COLOR_WARN_BG };
  return { text: '关键瓶颈', color: 'BE123C', fill: COLOR_ERR_BG };
}

function diagLevelLabel(level: DiagnosticItem['level']): { text: string; color: string; fill: string } {
  if (level === 'pass') return { text: '通过', color: '047857', fill: COLOR_PASS_BG };
  if (level === 'warn') return { text: '注意', color: 'B45309', fill: COLOR_WARN_BG };
  return { text: '告警', color: 'BE123C', fill: COLOR_ERR_BG };
}

function buildScenarioBackground(solution: CalculatedSolution): string {
  const { input, compute, network } = solution;
  const ecoText = compute.server.ecosystem === 'Domestic' ? '全国产信创自主可控' : '高性能 NVIDIA GPU';
  const secText = network.security.boundaryLabel;

  if (compute.isMultiModel) {
    const names = compute.deployedModels.map((dm) => dm.model.name.split('(')[0].trim()).join('、');
    return `面向「${input.customerName}」的多模态融合人工智能业务建设需求，本方案规划在一套统一集群调度平台（${compute.orchestrator.name}）下同框架混部 ${compute.deployedModels.length} 款模型（包括 ${names}），采用「${compute.multiModelMode === 'dedicated_pools' ? '独立算力池物理隔离' : '分时显存弹性混部'}」策略，基于 ${ecoText} 算力底座与「${secText}」安全边界，构建集约高效、弹性可扩展、安全合规的企业级 AI Token 工厂。`;
  }

  const mod = compute.workload.modality;
  if (mod === 'video') {
    return `面向「${input.customerName}」的 AI 视频与音画内容批量生产需求，本方案基于 ${compute.model.name}（${compute.precision} 量化）构建专用视频 DiT 生成工厂，按 ${input.videoResolution ?? '720P'} 分辨率、单条 ${input.videoDurationSec ?? 5} 秒、${input.diffusionSteps ?? 30} 步去噪基准规划算力、无损网络与高吞吐素材归档存储，实现日均 ${compute.workload.dailyCapacityValue} 的稳定工业化出片能力。`;
  }
  if (mod === 'image') {
    return `面向「${input.customerName}」的商业视觉与高并发 AI 出图业务需求，本方案基于 ${compute.model.name}（${compute.precision}）搭建图像生成 DiT 工厂，支持 ${input.imageResolution ?? '1K'} 分辨率批量生成，单张耗时约 ${compute.workload.latencyValue}，日产出图可达 ${compute.workload.dailyCapacityValue}，全面替代高成本外拍与重复美工修图流程。`;
  }
  if (mod === 'audio' || mod === 'asr') {
    return `面向「${input.customerName}」的高并发智能语音合成与识别业务需求，本方案基于 ${compute.model.name}（${compute.precision}）构建低延迟语音中心，提供 ${compute.workload.primaryThroughputValue} 实时流并发能力与 ${compute.workload.dailyCapacityValue} 日处理时长，满足呼叫中心、有声内容及实时语音互动场景 SLA。`;
  }
  return `面向「${input.customerName}」的企业级私有化大模型推理与智能体（Agent / Copilot / 知识库 RAG）平台建设需求，本方案以 ${compute.model.name}（${compute.precision} 量化）为主力推理模型，围绕目标并发 ${input.targetConcurrency} 路、平均上下文 ${input.avgPromptTokens}+${input.avgOutputTokens} Tokens、TTFT ≤ ${input.targetTtftMs}ms 与 TPOT ≤ ${input.targetTpotMs}ms 的服务等级目标（SLA），基于 ${ecoText} 算力底座与「${secText}」安全体系，提供从硬件选型、多平面组网、分级存储到机房部署及运维验收的端到端交付蓝图。`;
}

function buildCoreXml(title: string, author: string, nowIso: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${escapeXml(title)}</dc:title>
  <dc:creator>${escapeXml(author)}</dc:creator>
  <cp:lastModifiedBy>${escapeXml(author)}</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>
</cp:coreProperties>`;
}

function buildAppXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>TokenFactory Studio</Application>
</Properties>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Microsoft YaHei" w:hAnsi="Microsoft YaHei" w:eastAsia="Microsoft YaHei" w:cs="Microsoft YaHei"/>
        <w:sz w:val="21"/>
        <w:szCs w:val="21"/>
        <w:color w:val="${COLOR_DARK}"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="100" w:line="320" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="30"/><w:szCs w:val="30"/><w:color w:val="${COLOR_DARK}"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="25"/><w:szCs w:val="25"/><w:color w:val="${COLOR_PRIMARY}"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:keepNext/><w:outlineLvl w:val="2"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="22"/><w:szCs w:val="22"/><w:color w:val="${COLOR_DARK}"/></w:rPr>
  </w:style>
</w:styles>`;
}

function buildHeaderXml(title: string, brand: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="CBD5E1"/></w:pBdr>
      <w:tabs><w:tab w:val="right" w:pos="${PAGE_CONTENT_DXA}"/></w:tabs>
      <w:spacing w:before="0" w:after="60"/>
    </w:pPr>
    ${runXml(title, { sizeHalfPt: 16, color: COLOR_MUTED })}
    <w:r><w:tab/></w:r>
    ${runXml(brand, { bold: true, sizeHalfPt: 16, color: COLOR_PRIMARY })}
  </w:p>
</w:hdr>`;
}

function buildFooterXml(customerName: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="CBD5E1"/></w:pBdr>
      <w:tabs><w:tab w:val="right" w:pos="${PAGE_CONTENT_DXA}"/></w:tabs>
      <w:spacing w:before="60" w:after="0"/>
    </w:pPr>
    ${runXml(`${customerName} · 技术方案书（机密）`, { sizeHalfPt: 16, color: COLOR_MUTED })}
    <w:r><w:tab/></w:r>
    ${runXml('第 ', { sizeHalfPt: 16, color: COLOR_MUTED })}
    <w:fldSimple w:instr="PAGE"/>
    ${runXml(' 页 / 共 ', { sizeHalfPt: 16, color: COLOR_MUTED })}
    <w:fldSimple w:instr="NUMPAGES"/>
    ${runXml(' 页', { sizeHalfPt: 16, color: COLOR_MUTED })}
  </w:p>
</w:ftr>`;
}

export async function buildTechnicalProposalDocxBlob(
  solution: CalculatedSolution,
  diagramImages: DocxDiagramImage[] = []
): Promise<Blob> {
  const { input, compute, network, storage, racks, dcInfra, bom, tco, diagnostics } = solution;
  const keyPoints = buildServerKeyPoints(solution);
  const title = input.projectTitle || input.name || 'Token 工厂智算平台技术方案书';
  const brand = input.brandName || 'TokenFactory Solutions';
  const dateStr = new Date().toLocaleDateString('zh-CN');
  const nowIso = new Date().toISOString();

  const zip = new JSZip();

  // Register embedded PNG diagrams
  const imageMap = new Map<DocxDiagramImage['key'], { relId: string; docPrId: number; caption: string; aspect: number }>();
  const relEntries: string[] = [
    '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>',
    '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>',
  ];

  let imgIdx = 1;
  for (const img of diagramImages) {
    const bytes = base64ToUint8Array(img.dataUrl);
    if (!bytes || bytes.length === 0) continue;
    const relId = `rIdImg${imgIdx}`;
    const mediaName = `diagram_${img.key}_${imgIdx}.png`;
    zip.file(`word/media/${mediaName}`, bytes);
    relEntries.push(
      `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>`
    );
    imageMap.set(img.key, { relId, docPrId: 100 + imgIdx, caption: img.caption, aspect: img.aspect });
    imgIdx += 1;
  }

  const embedDiagram = (key: DocxDiagramImage['key'], fallbackNote: string): string => {
    const found = imageMap.get(key);
    if (found) {
      return imageFigureXml(found.relId, found.docPrId, `diagram_${key}`, found.caption, found.aspect);
    }
    return calloutBoxXml('架构图示说明', [fallbackNote], 'info');
  };

  const parts: string[] = [];

  // =========================================================================
  // COVER PAGE
  // =========================================================================
  parts.push(
    paragraphXml(runXml('AI 智算基础设施建设 · 完整版技术方案书', { bold: true, sizeHalfPt: 22, color: 'FFFFFF' }), {
      align: 'center',
      spaceBefore: 0,
      spaceAfter: 480,
      line: 360,
      shading: COLOR_DARK,
      bottomBorder: { color: COLOR_PRIMARY, sz: 24 },
    })
  );
  parts.push(
    paragraphXml(runXml(title, { bold: true, sizeHalfPt: 52, color: COLOR_DARK }), {
      align: 'center',
      spaceBefore: 420,
      spaceAfter: 200,
      line: 360,
    })
  );
  parts.push(
    paragraphXml(
      runXml(
        `${compute.isMultiModel ? `多模型融合部署（${compute.deployedModels.length} 款模型）` : `${compute.model.name} (${compute.precision})`}  ·  ${compute.totalGpuServers} 台 / ${compute.totalGpus} 卡 ${compute.server.gpuModel}`,
        { sizeHalfPt: 24, color: COLOR_PRIMARY, bold: true }
      ),
      {
        align: 'center',
        spaceBefore: 60,
        spaceAfter: 160,
        line: 320,
      }
    )
  );
  parts.push(
    paragraphXml(
      runXml(
        `算力生态：${compute.server.ecosystem === 'Domestic' ? '国产信创自主可控' : 'NVIDIA 高性能计算'}  |  安全边界：${network.security.boundaryLabel}  |  制冷：${dcInfra.coolingType === 'liquid' ? '液冷' : '风冷'}`,
        { sizeHalfPt: 20, color: COLOR_SUB }
      ),
      {
        align: 'center',
        spaceBefore: 0,
        spaceAfter: 560,
        line: 280,
      }
    )
  );

  // Cover Metadata Table
  parts.push(
    buildTableXml(
      ['文档属性', '方案核心信息'],
      [
        ['客户名称', input.customerName || '示例客户'],
        ['方案名称', input.name],
        ['编制单位 / 品牌', brand],
        ['文档版本 / 状态', 'V1.0（正式汇报交付版）'],
        ['编制日期', dateStr],
        ['主力模型与精度', compute.isMultiModel ? `${compute.model.name} 等 ${compute.deployedModels.length} 款混部 (${compute.precision})` : `${compute.model.name} (${compute.precision})`],
        ['集群硬件规模', `${compute.totalGpuServers} 台 ${compute.server.name}（共 ${compute.totalGpus} 卡 · ${compute.totalVramGB.toLocaleString()} GB 显存）`],
        ['机房与配电规模', `${dcInfra.totalRacks} 柜 (${input.rackHeightU}U) · IT 典型 ${dcInfra.totalItTypicalPowerKw} kW / 含 PUE(${dcInfra.pue}) ${dcInfra.facilityPowerKw} kW`],
        ...(tco.hasPricing ? [['总投资估算 (CAPEX)', `¥ ${tco.capexWan.toLocaleString()} 万元（${tco.depreciationYears}年 TCO ¥${tco.totalTcoWan.toLocaleString()} 万元）`]] : []),
        ['保密级别', '商业机密 · 仅供项目评审与内部决策使用'],
      ],
      [30, 70],
      { fontSizeHalfPt: 19 }
    )
  );

  if (input.notes?.trim()) {
    parts.push(calloutBoxXml('方案编制备注', [input.notes.trim()], 'info'));
  }

  parts.push(
    paragraphXml(
      runXml(`本方案由 ${brand} 编制，相关性能与功耗数据基于工程模型测算，具体交付以现场机房勘测及联合压测结果为准。`, {
        sizeHalfPt: 17,
        color: COLOR_MUTED,
      }),
      { align: 'center', spaceBefore: 360, spaceAfter: 0 }
    )
  );

  // =========================================================================
  // TABLE OF CONTENTS & EXECUTIVE READING GUIDE
  // =========================================================================
  parts.push(pageBreakXml());
  parts.push(
    paragraphXml(runXml('目  录', { bold: true, sizeHalfPt: 34, color: COLOR_DARK }), {
      align: 'center',
      spaceBefore: 120,
      spaceAfter: 200,
    })
  );
  parts.push(
    `<w:p><w:pPr><w:spacing w:before="40" w:after="160"/></w:pPr><w:fldSimple w:instr='TOC \\o "1-3" \\h \\z \\u'>${runXml('（在 Word / WPS 中右键此处选择「更新域」即可自动刷新精准页码）', { sizeHalfPt: 18, color: COLOR_MUTED, italic: true })}</w:fldSimple></w:p>`
  );

  parts.push(
    buildTableXml(
      ['章节', '章节标题', '核心交付内容概要'],
      [
        ['第 1 章', '项目概述与建设目标', '业务背景分析、核心 SLA 与产能 KPI 汇总、架构设计原则'],
        ['第 2 章', '总体技术架构设计', '五层逻辑架构图、推理引擎与集群调度平台优化、多模型混部池规划'],
        ['第 3 章', 'AI 算力底座与硬件工程设计', '算力机型规格、并行策略推演、服务器硬件爆炸解剖与八大工程核查点'],
        ['第 4 章', '多平面高速组网与安全边界设计', '物理隔离四平面拓扑图、交换机/光模块规划、DMZ/等保安全防护闭环'],
        ['第 5 章', '分级存储架构与数据流转设计', 'L1–L4 四级存储金字塔、KV 卸载/模型冷启动/审计日志三大数据流'],
        ['第 6 章', '机房基础设施与机柜部署设计', '机房供电制冷承重指标、U 位立面布局图、全量机柜部署明细与勘测清单'],
        ['第 7 章', '硬件与软件配置 BOM 清单', tco.hasPricing ? '全量分类设备/软件数量、单价、小计与 CAPEX 总投资汇总' : '全量分类硬件、网络、存储、安全与软件配置数量清单'],
        ['第 8 章', tco.hasPricing ? '经济性分析与 TCO 测算' : '成本结构框架与降本增效路径', tco.hasPricing ? 'CAPEX/OPEX/TCO 构成、云端对比节省比例、回本周期与利用率敏感性分析' : '全生命周期成本构成要素、调度/量化/PUE 降本杠杆与后续报价测算指引'],
        ['第 9 章', '架构合理性诊断与风险评估', `全维度 ${diagnostics.length} 项自动化工程体检结论与针对性规避措施`],
        ['第 10 章', '项目实施计划、测试验收与运维保障', '五阶段交付里程碑、软硬件与性能验收测试标准、7×24 全栈运维体系'],
      ],
      [14, 34, 52],
      { fontSizeHalfPt: 18 }
    )
  );

  // =========================================================================
  // CHAPTER 1: 项目概述与建设目标
  // =========================================================================
  parts.push(heading1Xml('第 1 章  项目概述与建设目标', true));
  parts.push(heading2Xml('1.1 项目背景与业务需求分析'));
  parts.push(bodyParaXml(buildScenarioBackground(solution)));
  parts.push(
    bodyParaXml(
      `综合业务负载特征，本集群按每日有效高负载运行 ${input.dutyCycleHoursPerDay} 小时规划，${compute.enablePdDisagg ? `启用 Prefill / Decode 分离架构（Prefill ${compute.prefillServers} 台 / Decode ${compute.decodeServers} 台）以消除长提示词首字计算对解码流式输出的干扰` : '采用统一推理服务池以简化运维并最大化单机显存复用'}；${input.enableHaRedundancy ? `同时配置 N+1 节点高可用冗余（含 ${compute.haSpareServers} 台冗余余量），保障单节点故障维护期间核心业务连续性。` : '当前按紧凑型无额外备机规划，后续支持按节点平滑横向扩容。'}`
    )
  );

  parts.push(heading2Xml('1.2 核心建设目标与关键性能指标（KPI）'));
  parts.push(
    buildTableXml(
      ['核心维度', '指标名称', '本方案规划值', '说明 / 达标状态'],
      [
        ['模型规格', '主力模型与量化精度', `${compute.model.name} (${compute.precision})`, `${compute.workload.modalityLabel} · ${compute.model.kvType}`],
        ['算力规模', '算力节点与总卡数', `${compute.totalGpuServers} 台 / ${compute.totalGpus} 卡`, `${compute.server.gpuModel} · 总显存 ${compute.totalVramGB.toLocaleString()} GB`],
        ['吞吐产能', compute.workload.primaryThroughputLabel, compute.workload.primaryThroughputValue, `峰值约 ${compute.peakTotalTps.toLocaleString()} tok/s`],
        ['日产能力', compute.workload.dailyCapacityLabel, compute.workload.dailyCapacityValue, `按 ${input.dutyCycleHoursPerDay}h/天，年产约 ${compute.annualTokensTrillion} 万亿等效 Tokens`],
        ['延迟与并发', `${compute.workload.latencyLabel} / 最大并发`, `${compute.workload.latencyValue} / ${compute.maxConcurrencyByVram} 路`, `目标并发 ${input.targetConcurrency} 路（${compute.meetsSlaConcurrency ? '满足 SLA' : '建议扩充并发余量'}）`],
        ['软件调度', '集群调度与推理引擎', `${compute.orchestrator.shortName} + ${compute.recommendedEngine}`, compute.orchestratorGainSummary],
        ['网络规模', '计算 RDMA 与交换机', `${network.computePlane.fabricLabel} / 共 ${network.totalSwitches} 台交换机`, `光模块 ${network.totalTransceivers} 只 · 线缆 ${network.totalCables} 根`],
        ['存储性能', 'L3 并行存储与冷启动', `可用 ${storage.totalUsableTB} TB · 读 ${storage.aggregateReadGBps} GB/s`, `模型冷启动约 ${storage.modelColdStartSec} 秒`],
        ['机房基建', '机柜数量与配电制冷', `${dcInfra.totalRacks} 柜 (${input.rackHeightU}U) · IT ${dcInfra.totalItTypicalPowerKw} kW`, `含 PUE(${dcInfra.pue}) ${dcInfra.facilityPowerKw} kW · 冷量 ${dcInfra.coolingLoadRT} RT`],
        ...(tco.hasPricing
          ? [
              ['投资与成本', `CAPEX / ${tco.unitCostLabel}`, `¥${tco.capexWan.toLocaleString()}万 / ¥${tco.selfUnitCostRmb.toFixed(2)}/${tco.unitCostUnit}`, `较云端基准省 ${tco.savingsPct}%${tco.paybackMonths ? `，约 ${tco.paybackMonths} 个月回本` : ''}`],
            ]
          : []),
      ],
      [15, 23, 30, 32],
      { fontSizeHalfPt: 17 }
    )
  );

  parts.push(heading2Xml('1.3 方案核心亮点与设计原则'));
  parts.push(
    bulletXml('极致算效与软硬协同：', `采用 ${compute.orchestrator.name}（${compute.orchestratorGainSummary}）搭配 ${compute.recommendedEngine}，结合 ${compute.precision} 量化${compute.server.supportsNativeFp4 && compute.precision === 'FP4' ? '与 Blackwell 原生 FP4 Tensor Core 硬件加速' : ''}，充分释放单卡显存带宽与计算密度。`)
  );
  parts.push(
    bulletXml('物理多平面无阻塞互联：', `计算 RDMA、高速存储、业务管理与带外 OOB 四平面物理隔离，${network.computePlane.enabled ? `计算面采用 ${network.computePlane.fabricLabel}（${network.computePlane.topologyLabel}，收敛比 ${network.computePlane.oversubscriptionLabel}）` : '单机内高速互联免除跨机转发损耗'}，消除集群横向扩展通信瓶颈。`)
  );
  parts.push(
    bulletXml('四级存储与极速弹性：', `构建 L1 HBM → L2 主机 DDR5 → L3 全闪并行存储（${storage.aggregateReadGBps} GB/s）→ L4 温冷审计归档四级体系，实现 ~${storage.modelColdStartSec} 秒模型冷启动加载与 ${input.auditRetentionDays} 天全链路合规留存。`)
  );
  parts.push(
    bulletXml('纵深安全合规闭环：', `严格落实「${network.security.boundaryLabel}」边界防护策略，${network.security.summaryNote}，确保核心模型权重与业务数据资产可控可审计。`)
  );

  // =========================================================================
  // CHAPTER 2: 总体技术架构设计
  // =========================================================================
  parts.push(heading1Xml('第 2 章  总体技术架构设计', true));
  parts.push(heading2Xml('2.1 Token 工厂五层逻辑架构'));
  parts.push(
    bodyParaXml(
      '本方案采用业界成熟的五层解耦架构加右侧统一运维安全治理体系进行顶层设计，确保接入层、推理调度层、算力底座层、多平面网络层及分级存储层各司其职、独立演进：'
    )
  );
  parts.push(bulletXml('Layer 01 · 接入与 AI 网关层：', `统一承接企业内部应用、Agent 平台与外部 API 请求，提供 OpenAI / Anthropic 兼容协议转换、租户鉴权、Token 计量计费、分级限流熔断与内容安全护栏过滤。`));
  parts.push(bulletXml('Layer 02 · 推理调度引擎层：', `部署 ${compute.orchestrator.name} 与 ${compute.recommendedEngine}，实现前缀缓存亲和路由（Prefix-Aware Routing）、动态连续批处理（Continuous Batching）${compute.enablePdDisagg ? '及 Prefill/Decode 计算解耦' : ''}。`));
  parts.push(bulletXml('Layer 03 · AI 算力底座层：', `由 ${compute.totalGpuServers} 台 ${compute.server.name} 组成，提供 ${compute.totalGpus} 张算力卡、${compute.totalVramGB.toLocaleString()} GB 显存池及 ${(compute.totalHostRamGB / 1024).toFixed(1)} TB DDR5 主机内存池。`));
  parts.push(bulletXml('Layer 04 · 高速多平面网络层：', `通过计算面、存储面、业务面与带外管理面四平面隔离，共规划 ${network.totalSwitches} 台交换机与 ${network.totalTransceivers} 只光模块（含 5% 备件），保障 RDMA 低时延与业务安全隔离。`));
  parts.push(bulletXml('Layer 05 · 分级存储与机房底座层：', `配置 ${storage.parallelNodes} 台全闪并行存储节点与 ${storage.archiveNodes} 台归档节点，落地于 ${dcInfra.totalRacks} 个 ${input.rackHeightU}U 机柜，配电与制冷预留充分安全裕量。`));

  parts.push(embedDiagram('overall', '总体分层逻辑架构图可在 TokenFactory Studio「总体架构」视图中导出高清 PNG/SVG。'));

  parts.push(heading2Xml('2.2 推理软件栈与集群调度平台选型'));
  parts.push(
    buildTableXml(
      ['软件层级', '推荐选型', '核心作用与本方案收益'],
      [
        ['集群调度平台', compute.orchestrator.name, `${compute.orchestratorGainSummary}；${compute.orchestrator.summary}`],
        ['推理计算引擎', compute.recommendedEngine, `并行策略：${compute.parallelismLabel}；适配 ${compute.server.recommendedSoftware}`],
        ['PD 分离与 KV 缓存', compute.enablePdDisagg ? '启用 PD 分离 + RDMA KV 传输' : '统一服务池模式', `${input.enableKvOffload ? `已启用 L2/L3 KV Cache 多级卸载，估算缓存命中收益提升 ~${storage.kvCacheHitBoostPct}%` : '活跃 KV 常驻 L1 HBM 显存，低时延直出'}`],
        ['共享存储软件栈', storage.softwareStack, `聚合读带宽 ${storage.aggregateReadGBps} GB/s，支撑多版本模型仓库与弹性扩容`],
        ['监控与可观测栈', 'Prometheus + Grafana + DCGM/NPU Exporter', '实时采集 TTFT/TPOT/ITL、显存占用、KV 命中率、RDMA 丢包与光模块健康度'],
      ],
      [20, 32, 48],
      { fontSizeHalfPt: 17 }
    )
  );

  parts.push(heading2Xml('2.3 模型部署与多模型混部规划'));
  if (compute.isMultiModel) {
    parts.push(
      bodyParaXml(
        `本方案在同一集群推理调度框架下协同部署 ${compute.deployedModels.length} 款模型，采用「${compute.multiModelMode === 'dedicated_pools' ? '独立算力池物理隔离' : '分时显存弹性换入换出'}」模式，通过统一 AI 网关按 Model-ID 自动路由并实施租户队列限流。各模型算力池分配与实测推演指标如下表所示：`
      )
    );
    parts.push(
      buildTableXml(
        ['模型名称', '模态', '精度', '分配卡数/占比', '单实例权重', '并行 / 引擎', '吞吐 / 日产', '显存状态'],
        compute.deployedModels.map((dm) => [
          `${dm.isPrimary ? '[主] ' : ''}${dm.model.name.split('(')[0].trim()}`,
          dm.modalityLabel,
          dm.precision,
          `${dm.allocatedGpus}卡 (${dm.sharePct}%)`,
          `${dm.weightVramGB} GB`,
          `${dm.parallelismLabel} · ${dm.engineLabel}`,
          `${dm.primaryThroughputValue} / ${dm.dailyCapacityValue}`,
          {
            text: dm.vramFits ? '充足' : '不足',
            align: 'center',
            bold: true,
            color: dm.vramFits ? '047857' : 'BE123C',
            fill: dm.vramFits ? COLOR_PASS_BG : COLOR_ERR_BG,
          },
        ]),
        [18, 12, 7, 13, 10, 16, 16, 8],
        { fontSizeHalfPt: 16 }
      )
    );
  } else {
    parts.push(
      buildTableXml(
        ['模型参数项', '配置规格', '工程含义说明'],
        [
          ['主力模型名称', compute.model.name, compute.model.description],
          ['模型厂商 / 模态', `${compute.model.vendor} / ${compute.workload.modalityLabel}`, `${compute.model.isMoE ? `MoE 稀疏架构（总参 ${compute.model.totalParamsB}B / 激活 ${compute.model.activeParamsB}B）` : `Dense 稠密架构（${compute.model.totalParamsB}B）`}`],
          ['KV 架构与上下文', `${compute.model.kvType} · 最大 ${compute.model.maxContextK >= 1000 ? `${compute.model.maxContextK / 1000}M` : `${compute.model.maxContextK}K`} Tokens`, compute.kvCachePerReqMB > 0 ? `当前平均上下文单并发 KV 仅占 ${compute.kvCachePerReqMB} MB` : '生成式/编码器按帧或批处理占用显存'],
          ['部署精度与权重占用', `${compute.precision}（约 ${compute.bytesPerParam} Bytes/Param）`, `单实例模型权重与激活约需 ${compute.weightVramPerInstanceGB} GB 显存`],
          ['实例规划与并行度', `${compute.instanceCount} 实例 · ${compute.parallelismLabel}`, `单实例最小需 ${compute.minGpusPerInstance} 卡（跨 ${compute.serversPerInstance} 台节点）`],
        ],
        [22, 32, 46],
        { fontSizeHalfPt: 17 }
      )
    );
  }

  // =========================================================================
  // CHAPTER 3: AI 算力底座与硬件工程设计
  // =========================================================================
  parts.push(heading1Xml('第 3 章  AI 算力底座与硬件工程设计', true));
  parts.push(heading2Xml('3.1 算力服务器选型与核心硬件规格'));
  const srv = compute.server;
  parts.push(
    bodyParaXml(
      `本方案选用 ${srv.name}（${srv.referenceModel}）作为核心推理计算节点，共配置 ${compute.totalGpuServers} 台，聚合提供 ${compute.totalGpus} 张 ${srv.gpuModel} 加速卡、${compute.totalVramGB.toLocaleString()} GB 高速显存、${(compute.totalHostRamGB / 1024).toFixed(1)} TB DDR5 主机内存及 ${compute.totalLocalNvmeTB} TB 本地企业级 NVMe 高速缓存。`
    )
  );
  parts.push(
    buildTableXml(
      ['规格类别', '单台节点配置', '集群总量 / 工程备注'],
      [
        ['机型与形态', `${srv.name} (${srv.formFactor})`, `生态：${srv.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA'} · 共 ${compute.totalGpuServers} 台`],
        ['加速卡与显存', `${srv.gpuCount}× ${srv.gpuModel} (${srv.vramPerGpuGB} GB/卡)`, `单机 ${srv.gpuCount * srv.vramPerGpuGB} GB / 集群 ${compute.totalVramGB.toLocaleString()} GB (${(compute.totalVramGB / 1024).toFixed(2)} TB)`],
        ['显存带宽与算力', `${srv.hbmBandwidthTBps} TB/s/卡 · ${srv.fp8TflopsPerGpu} TFLOPS FP8/卡`, srv.supportsNativeFp4 ? '支持硬件原生 FP4 Tensor Core 加速' : '推荐使用 FP8 / BF16 精度运行'],
        ['卡间互联总线', srv.interconnect, srv.hasNvlinkOrHccs ? '高速域全互联，跨卡 TP/EP 通信损耗低' : `PCIe ${srv.pcieGen ?? 5}.0 Switch P2P，建议 BIOS 开启 Above 4G / 关闭 ACS`],
        ['主机内存与本地盘', `${srv.hostRamGB} GB DDR5 · ${srv.localNvmeTB} TB NVMe`, `集群主机内存 ${(compute.totalHostRamGB / 1024).toFixed(1)} TB / 本地 NVMe ${compute.totalLocalNvmeTB} TB`],
        ['高速网卡配置', `计算 ${srv.rdmaNicCount}×${srv.rdmaNicSpeedGbps}G RDMA · 存储 ${srv.storageNicCount}×${srv.storageNicSpeedGbps}G`, '建议 RDMA 网卡与 GPU 同 PCIe Switch 亲和直连（PIX 拓扑）'],
        ['结构、供电与散热', `${srv.unitHeightU}U · 典型 ${srv.typicalPowerKw} kW / 峰值 ${srv.maxPowerKw} kW · ${srv.weightKg} kg`, `${srv.cooling === 'liquid' ? 'DLC 冷板液冷' : '高静压风冷'} · ${srv.psuSpec ?? '钛金 N+N 冗余电源'}`],
      ],
      [20, 40, 40],
      { fontSizeHalfPt: 17 }
    )
  );

  parts.push(heading2Xml('3.2 算力规模测算与并行切分策略'));
  parts.push(
    bodyParaXml(
      `基于单实例模型权重 ${compute.weightVramPerInstanceGB} GB 及 ${compute.server.vramPerGpuGB} GB/卡 显存容量，单实例至少需要 ${compute.minGpusPerInstance} 张加速卡（占用 ${compute.serversPerInstance} 台节点），集群总计部署 ${compute.instanceCount} 个并行实例，采用「${compute.parallelismLabel}」切分策略。在当前配置下，集群显存利用率约 ${compute.vramUtilizationPct}%，估算最大显存并发可达 ${compute.maxConcurrencyByVram} 路，持续吞吐 ${compute.workload.primaryThroughputValue}，完全兼顾峰值弹性与长上下文稳定性。`
    )
  );

  parts.push(heading2Xml('3.3 服务器硬件解剖与八大工程关键点核查'));
  parts.push(embedDiagram('exploded', '服务器硬件爆炸解剖图与八大工程关键点可在「爆炸解剖」视图查看。'));
  parts.push(
    buildTableXml(
      ['序号', '工程关键点', '状态', '当前规格指标', '评估结论与售前交付验收要点'],
      keyPoints.map((kp) => {
        const st = keyPointStatusLabel(kp.status);
        return [
          { text: `①②③④⑤⑥⑦⑧`[kp.index - 1] ?? String(kp.index), align: 'center', bold: true },
          kp.title,
          { text: st.text, align: 'center', bold: true, color: st.color, fill: st.fill },
          kp.metricValue,
          `${kp.currentEvaluation} 验收要点：${kp.deliveryTips.join('；')}`,
        ];
      }),
      [7, 19, 10, 18, 46],
      { fontSizeHalfPt: 16 }
    )
  );

  // =========================================================================
  // CHAPTER 4: 多平面高速组网与安全边界设计
  // =========================================================================
  parts.push(heading1Xml('第 4 章  多平面高速组网与安全边界设计', true));
  parts.push(heading2Xml('4.1 物理隔离四平面组网架构'));
  parts.push(
    bodyParaXml(
      `为彻底隔离跨机分布式推理通信、模型权重高速分发、南北向业务调用与带外管理流量，本方案规划四张逻辑/物理隔离网络平面，共配置交换机 ${network.totalSwitches} 台、光模块 ${network.totalTransceivers} 只（含 5% 备件）及光纤/网线 ${network.totalCables} 根，网络设备总功耗约 ${network.totalSwitchPowerKw} kW。`
    )
  );
  parts.push(embedDiagram('network', '多平面安全组网拓扑图可在「组网拓扑」视图中导出高清图纸。'));

  const netPlanes = [network.computePlane, network.storagePlane, network.businessPlane, network.oobPlane];
  parts.push(
    buildTableXml(
      ['网络平面', '状态', '协议速率与拓扑', 'Spine / Leaf 数量', '接入端口与收敛比', '光模块与线缆'],
      netPlanes.map((p) => [
        p.name,
        {
          text: p.enabled ? '独立物理网' : '逻辑复用',
          align: 'center',
          bold: true,
          color: p.enabled ? COLOR_PRIMARY : COLOR_MUTED,
        },
        `${p.fabricLabel} · ${p.topologyLabel}`,
        `${p.spineCount} Spine / ${p.leafCount} Leaf`,
        `${p.totalHostPorts} 口 · ${p.oversubscriptionLabel}`,
        `${p.transceiverCount} 只 (${p.transceiverSpec}) / ${p.cableCount} 根`,
      ]),
      [16, 11, 24, 15, 16, 18],
      { fontSizeHalfPt: 16 }
    )
  );

  parts.push(heading2Xml('4.2 网络安全边界与等保合规体系'));
  const sec = network.security;
  parts.push(
    bodyParaXml(
      `当前方案安全边界定级为「${sec.boundaryLabel}」。${sec.summaryNote}。所有算力节点严禁直接暴露公网，外部或跨区调用必须经过边界防火墙清洗与 DMZ Token 网关鉴权审计，运维人员统一通过 MFA 堡垒机访问交换机 CLI、操作系统 SSH 与服务器 BMC 带外口，满足等保 2.0/三级运维审计规范。`
    )
  );
  parts.push(
    buildTableXml(
      ['安全与管控组件', '规划数量', '部署区域与核心安全职能'],
      [
        ['AI Token 网关节点 (HA)', `${sec.tokenGatewayCount} 台`, sec.tokenGatewayCount > 0 ? '部署于 DMZ 区，负责 TLS 卸载、API Key 鉴权、多租户限流、Token 计量与模型路由' : '紧凑内网模式，由 K8s 控制节点复用提供基础 API 入口'],
        ['边界下一代防火墙 NGFW/WAF', `${sec.firewallCount} 台`, sec.firewallCount > 0 ? '内外网边界隔离、IPS 入侵防御、防 DDoS 与 API WAF 应用层防护' : '当前纯内网模式未单设独立边界防火墙'],
        ['运维安全审计堡垒机 (Bastion)', `${sec.bastionCount} 台`, sec.bastionCount > 0 ? '统一纳管 SSH / RDP / 交换机 CLI / BMC 带外口，强制 MFA 双因子与全程录屏审计' : '建议 4 台及以上生产集群补配堡垒机满足等保审计'],
        ['网络管理与智算监控节点 (NMS/UFM)', `${sec.nmsNodeCount} 台`, sec.nmsNodeCount > 0 ? '负责 IB UFM 子网管理或 RoCE PFC/ECN 遥测、交换机配置自动备份与光模块告警' : '由管理控制节点复用承载基础监控'],
        ['单向光闸 / 安全隔离网闸', `${sec.airGapGateCount} 套`, sec.airGapGateCount > 0 ? '等保三级物理气隙专网专用，承担离线模型权重与补丁包安全摆渡与查杀' : '非物理气隙模式无需配置'],
      ],
      [28, 12, 60],
      { fontSizeHalfPt: 17 }
    )
  );

  parts.push(heading2Xml('4.3 无损网络调优与工程布线规范'));
  parts.push(
    bulletXml(
      input.rdmaFabric.startsWith('IB') ? 'InfiniBand 子网管理：' : 'RoCEv2 无损流控调优：',
      input.rdmaFabric.startsWith('IB')
        ? '部署双机冗余 UFM/OpenSM 子网管理器，开启自适应路由（Adaptive Routing）与 SHARP 集合通信卸载，定期巡检链路误码率（BER）。'
        : '交换机与网卡侧联合配置统一 PFC 优先级队列（如 Queue 3/4）、ECN 显式拥塞标记水线与 DCQCN 拥塞控制参数，严防 PFC 死锁导致尾延迟抖动。'
    )
  );
  parts.push(
    bulletXml('Rail-Optimized 亲和布线：', '同编号 RDMA 网卡（NIC 0..7）严格按 Rail 编号直连对应 Leaf 交换机，确保跨节点 All-Reduce 与 PD KV 传输优先在一跳 Leaf 内完成，降低 Spine 转发压力。')
  );

  // =========================================================================
  // CHAPTER 5: 分级存储架构与数据流转设计
  // =========================================================================
  parts.push(heading1Xml('第 5 章  分级存储架构与数据流转设计', true));
  parts.push(heading2Xml('5.1 四级存储池架构规划'));
  parts.push(
    bodyParaXml(
      `面向大模型推理权重快速分发、KV Cache 多级卸载与合规审计留存需求，本方案构建 L1–L4 四级热温冷存储池。L3 全闪并行存储配置 ${storage.parallelNodes} 台 ${storage.storageSpec.name}，L4 归档审计配置 ${storage.archiveNodes} 台 ${storage.archiveSpec.name}，集群共享存储总可用容量 ${storage.totalUsableTB} TB，聚合读带宽 ${storage.aggregateReadGBps} GB/s，推荐存储软件栈为「${storage.softwareStack}」。`
    )
  );
  parts.push(embedDiagram('storage', '分级存储架构与数据流视图可在「存储流转」视图中导出高清图纸。'));
  parts.push(
    buildTableXml(
      ['层级', '存储池名称', '核心介质', '可用容量', '聚合带宽', '典型时延', '核心业务职责'],
      storage.tiers.map((t) => [
        { text: t.tier, align: 'center', bold: true, color: COLOR_PRIMARY },
        t.name.replace(/^L\d · /, ''),
        t.medium,
        { text: t.capacityTB >= 1 ? `${t.capacityTB} TB` : `${Math.round(t.capacityTB * 1024)} GB`, align: 'right' },
        { text: t.bandwidthGBps >= 1000 ? `${(t.bandwidthGBps / 1000).toFixed(1)} TB/s` : `${t.bandwidthGBps} GB/s`, align: 'right' },
        { text: t.latencyLabel, align: 'center' },
        t.role,
      ]),
      [8, 16, 17, 11, 11, 11, 26],
      { fontSizeHalfPt: 16 }
    )
  );

  parts.push(heading2Xml('5.2 核心数据流与容量测算'));
  parts.push(bulletXml('数据流 01 · KV Cache 热温复用：', `${input.enableKvOffload ? `已启用多级卸载，规划卸载池 ${storage.requiredKvOffloadTB} TB，多轮对话与系统 Prompt 前缀缓存命中率可提升约 ${storage.kvCacheHitBoostPct}%。` : '当前未启用跨节点 L3 KV 卸载，活跃 KV 常驻 L1 HBM 与本地 L2 DRAM。'}`));
  parts.push(bulletXml('数据流 02 · 模型权重仓与极速冷启动：', `按保留 ${input.modelVersionsCount} 套模型版本及 1.5× 冗余估算，模型仓库需约 ${storage.requiredModelWeightTB} TB；依托 L3 ${storage.aggregateReadGBps} GB/s 读带宽，集群模型冷启动加载预估仅需 ~${storage.modelColdStartSec} 秒。`));
  parts.push(bulletXml('数据流 03 · Token 审计与数据飞轮：', `按合规留存 ${input.auditRetentionDays} 天测算，日志或生成成品留存预计占用 ${storage.requiredAuditTB} TB，支持脱敏后回流评测与 SFT 微调迭代。`));

  // =========================================================================
  // CHAPTER 6: 数据中心机房基础设施与机柜部署
  // =========================================================================
  parts.push(heading1Xml('第 6 章  数据中心机房基础设施与机柜部署', true));
  parts.push(heading2Xml('6.1 机房供电、制冷与承重资源需求'));
  parts.push(
    buildTableXml(
      ['机房指标', '规划数值', '工程建设与勘测建议'],
      [
        ['机柜总规模与占地', `${dcInfra.totalRacks} 柜（${dcInfra.rackSpecLabel}）· 预估占地 ${dcInfra.estimatedAreaSqm} m²`, dcInfra.unifiedRacks > 0 ? `融合一体柜 ${dcInfra.unifiedRacks} 柜` : `算力柜 ${dcInfra.computeRacks} 柜 + 网络/存储核心柜 ${dcInfra.coreRacks} 柜`],
        ['IT 典型 / 峰值功耗', `${dcInfra.totalItTypicalPowerKw} kW / ${dcInfra.totalItMaxPowerKw} kW`, `单柜平均功耗 ${dcInfra.avgPowerPerRackKw} kW，最高单柜 ${dcInfra.maxPowerPerRackKw} kW`],
        ['含 PUE 总配电与 UPS', `${dcInfra.facilityPowerKw} kW（按 PUE ${dcInfra.pue}）`, `建议配置 UPS 容量 ≥ ${dcInfra.upsCapacityKva} kVA，双路 A+B 工业母排/PDU 冗余供电`],
        ['制冷冷量与散热模式', `${dcInfra.coolingLoadKw} kW（${dcInfra.coolingLoadRT} RT）`, dcInfra.coolingType === 'liquid' ? '需具备一次侧/二次侧液冷管路、CDU N+1 冗余与漏液检测系统' : '建议采用冷通道封闭与下送风精密空调，严格控制进风温度 ≤ 24℃'],
        ['设备总重与楼面荷载', `${(dcInfra.totalWeightKg / 1000).toFixed(2)} 吨 · 均载约 ${dcInfra.avgFloorLoadKgPerSqm} kg/m²`, '常规高密 IDC 承重标准 ≥ 1000–1200 kg/m²，超重区域需提前做结构加固核算'],
      ],
      [22, 34, 44],
      { fontSizeHalfPt: 17 }
    )
  );

  parts.push(heading2Xml('6.2 服务器机柜 U 位排布设计'));
  parts.push(embedDiagram('rack', '服务器机柜 U 位布局与功耗视图可在「机柜布局」视图中导出高清图纸。'));
  parts.push(
    buildTableXml(
      ['机柜名称', '机柜角色', 'U 位占用', '典型功耗/限额', '整柜重量', '核心上架设备摘要'],
      racks.map((r) => [
        r.name,
        r.roleLabel,
        { text: `${r.usedU}/${r.heightU}U`, align: 'center' },
        { text: `${r.totalPowerKw}/${r.powerLimitKw} kW`, align: 'right' },
        { text: `${r.totalWeightKg} kg`, align: 'right' },
        r.units.slice(0, 6).map((u) => `U${u.startU}:${u.label}`).join('；') + (r.units.length > 6 ? ` 等共${r.units.length}台` : ''),
      ]),
      [15, 13, 10, 14, 10, 38],
      { fontSizeHalfPt: 16 }
    )
  );

  parts.push(heading2Xml('6.3 机房改造与施工勘测核查要点'));
  parts.push(bulletXml('机柜深度与理线空间：', 'AI GPU 服务器深度普遍达 850–1050mm，必须选用 ≥1200mm 深、800mm 宽的高密服务器机柜，确保前后门关闭后光纤弯曲半径 ≥ 30mm。'));
  parts.push(bulletXml('配电端子与双路冗余：', '每台算力服务器电源模块交叉接入 A/B 两路独立 PDU，核验单相/三相工业插座电流规格及 12V-2x6 高功率线缆原厂认证。'));
  parts.push(bulletXml('气流组织与盲板封堵：', dcInfra.coolingType === 'liquid' ? '施工前需完成 CDU 冷媒水质电导率检测、管路保压测试、快换接头（QD）防滴漏校验及机柜底部漏液检测绳铺设。' : '全部空闲 U 位必须安装封堵盲板，严禁机柜内部冷热气流短循环导致高功耗 GPU 触发降频保护。'));

  // =========================================================================
  // CHAPTER 7: 硬件与软件配置 BOM 清单
  // =========================================================================
  parts.push(heading1Xml('第 7 章  硬件与软件配置 BOM 清单', true));
  parts.push(
    bodyParaXml(
      tco.hasPricing
        ? `本方案共涵盖 ${bom.length} 项软硬件及基础设施物料，依据当前填报价格测算，CAPEX 总投资估算为 ¥${tco.capexWan.toLocaleString()} 万元（其中硬件投资 ¥${tco.hardwareCapexWan.toLocaleString()} 万元，集群调度软件投资 ¥${tco.softwareCapexWan.toLocaleString()} 万元，不含机房土建改造费用）。`
        : `本方案共涵盖 ${bom.length} 项软硬件及基础设施物料。当前文档为纯技术配置清单模式（未填报商务报价），各设备数量与规格已与架构图、组网拓扑及机柜布局严格保持一致。`
    )
  );

  if (tco.hasPricing) {
    parts.push(
      buildTableXml(
        ['类别', '设备 / 软件名称', '参考规格', '数量', '单价(万)', '小计(万)', '备注'],
        [
          ...bom.map((b) => [
            b.categoryLabel,
            b.name,
            b.spec,
            { text: `${b.quantity} ${b.unit}`, align: 'right' as const },
            { text: b.unitPriceWan !== null ? String(b.unitPriceWan) : '未填', align: 'right' as const },
            { text: b.subtotalWan !== null ? String(b.subtotalWan) : '未填', align: 'right' as const, bold: true },
            b.remarks,
          ]),
          [
            '合计',
            'CAPEX 总投资估算',
            `硬件 ¥${tco.hardwareCapexWan.toLocaleString()}万 + 软件 ¥${tco.softwareCapexWan.toLocaleString()}万`,
            '',
            '',
            { text: `¥${tco.capexWan.toLocaleString()}`, align: 'right' as const, bold: true },
            '单位：万元人民币',
          ],
        ],
        [11, 22, 23, 8, 9, 10, 17],
        { highlightLastRow: true, fontSizeHalfPt: 16 }
      )
    );
  } else {
    parts.push(
      buildTableXml(
        ['类别', '设备 / 软件名称', '参考规格', '数量', '单位', '工程备注'],
        bom.map((b) => [
          b.categoryLabel,
          b.name,
          b.spec,
          { text: String(b.quantity), align: 'right' as const, bold: true },
          { text: b.unit, align: 'center' as const },
          b.remarks,
        ]),
        [12, 24, 28, 8, 6, 22],
        { fontSizeHalfPt: 16 }
      )
    );
  }

  // =========================================================================
  // CHAPTER 8: 经济性分析与 TCO 测算
  // =========================================================================
  if (tco.hasPricing) {
    parts.push(heading1Xml('第 8 章  经济性分析与 TCO 测算', true));
    parts.push(heading2Xml('8.1 全生命周期投资与运维成本构成'));
    parts.push(
      bodyParaXml(
        `按 ${tco.depreciationYears} 年资产折旧周期、工业电价 ¥${input.electricityPriceRmb}/kWh、机房 PUE ${input.pue} 及年维保费率 ${input.annualOmRatePct}% 测算，本集群 ${tco.depreciationYears} 年总拥有成本（TCO）为 ¥${tco.totalTcoWan.toLocaleString()} 万元，月均分摊 ¥${tco.monthlyTotalCostWan.toLocaleString()} 万元。自建${tco.unitCostLabel}约为 ¥${tco.selfUnitCostRmb.toFixed(2)}/${tco.unitCostUnit}，对标云端商业 API（¥${tco.cloudUnitCostRmb.toFixed(2)}/${tco.unitCostUnit}）可${tco.savingsPct >= 0 ? `节省 ${tco.savingsPct}%` : `高出 ${Math.abs(tco.savingsPct)}%`}。`
      )
    );
    parts.push(
      buildTableXml(
        ['测算科目', '估算金额 / 指标', '测算口径与说明'],
        [
          ['CAPEX 一次性总投资', `¥ ${tco.capexWan.toLocaleString()} 万元`, `硬件 ¥${tco.hardwareCapexWan.toLocaleString()} 万 + 软件集群 ¥${tco.softwareCapexWan.toLocaleString()} 万`],
          ['年电费 OPEX', `¥ ${tco.annualPowerOpexWan.toLocaleString()} 万元/年`, `含 PUE 配电 ${dcInfra.facilityPowerKw} kW × 8760h × ¥${input.electricityPriceRmb}/kWh`],
          ['年维保 OPEX', `¥ ${tco.annualOmOpexWan.toLocaleString()} 万元/年`, `按 CAPEX × ${input.annualOmRatePct}% 估算`],
          [`${tco.depreciationYears} 年期总 TCO`, `¥ ${tco.totalTcoWan.toLocaleString()} 万元`, `月均摊销 ¥${tco.monthlyTotalCostWan.toLocaleString()} 万元/月`],
          [tco.unitCostLabel, `¥ ${tco.selfUnitCostRmb.toFixed(2)} / ${tco.unitCostUnit}`, `对标云端 ¥${tco.cloudUnitCostRmb.toFixed(2)}/${tco.unitCostUnit}（${tco.savingsPct >= 0 ? `省 ${tco.savingsPct}%` : `高于云端`}）`],
          ['静态回本周期', tco.paybackMonths ? `约 ${tco.paybackMonths} 个月` : '需进一步提升业务利用率', `对标云端年支出约 ¥${tco.annualCloudApiCostWan.toLocaleString()} 万元`],
        ],
        [24, 26, 50],
        { fontSizeHalfPt: 17 }
      )
    );

    parts.push(heading2Xml('8.2 不同集群利用率下的单位成本敏感性分析'));
    parts.push(
      buildTableXml(
        ['集群平均利用率', '日均等效产出', `自建单位成本 (元/${tco.unitCostUnit})`, `云端基准 (元/${tco.unitCostUnit})`, '经济性结论'],
        tco.utilizationCurve.map((pt) => {
          const cheaper = pt.selfCostPerM <= pt.cloudCostPerM;
          return [
            { text: `${pt.utilizationPct}%`, align: 'center', bold: true },
            { text: `${pt.dailyTokensBillion} 亿 Tokens/天`, align: 'right' },
            { text: `¥${pt.selfCostPerM.toFixed(2)}`, align: 'right', bold: true, color: cheaper ? '047857' : 'B45309' },
            { text: `¥${pt.cloudCostPerM.toFixed(2)}`, align: 'right' },
            cheaper ? '自建显著优于云端调用' : '建议聚合多业务线提升利用率',
          ];
        }),
        [16, 22, 20, 18, 24],
        { fontSizeHalfPt: 17 }
      )
    );
  } else {
    parts.push(heading1Xml('第 8 章  成本结构框架与降本增效路径', true));
    parts.push(
      calloutBoxXml(
        '商务报价说明',
        [
          '当前技术方案书处于纯技术评审模式，暂未填报硬件与软件商务单价，因此不展示估算金额。',
          '如需生成含精准 CAPEX、3–5 年 TCO、单位 Token 成本与云端对比回本周期的商务完整版，可在 TokenFactory Studio 顶部「价格表」中录入或上传 Excel 报价表后重新一键导出。',
        ],
        'info'
      )
    );
    parts.push(heading2Xml('8.1 智算 Token 工厂核心降本杠杆'));
    parts.push(bulletXml('调度与缓存红利：', `采用 ${compute.orchestrator.name}（${compute.orchestratorGainSummary}）与前缀缓存复用，可在不增加硬件投入的前提下显著摊薄单百万 Token 分摊成本。`));
    parts.push(bulletXml('低比特量化加速：', `当前采用 ${compute.precision} 精度部署，相比 BF16 显存占用大幅降低，有效减少所需加速卡数量与机柜配电开销。`));
    parts.push(bulletXml('能效与利用率治理：', `机房按 PUE ${dcInfra.pue} 规划，建议上线后通过多租户分时复用（白天在线交互 + 夜间离线批处理/微调）将 GPU 综合利用率稳定维持在 55% 以上。`));
  }

  // =========================================================================
  // CHAPTER 9: 架构合理性诊断与风险评估
  // =========================================================================
  parts.push(heading1Xml('第 9 章  架构合理性诊断与风险评估', true));
  const passCount = diagnostics.filter((d) => d.level === 'pass').length;
  const warnCount = diagnostics.filter((d) => d.level === 'warn').length;
  const errCount = diagnostics.filter((d) => d.level === 'error').length;

  parts.push(
    calloutBoxXml(
      `方案工程合规体检总评：通过 ${passCount} 项 · 提示优化 ${warnCount} 项 · 需处理告警 ${errCount} 项`,
      [
        errCount > 0
          ? '当前方案存在工程告警项，建议在正式采购与施工前优先按下方整改建议调整配置。'
          : warnCount > 0
          ? '方案整体架构合理可落地，无阻断性工程错误；建议结合客户预算与机房条件评估下方优化提示。'
          : '方案显存余量、机房散热供电、多平面组网、存储性能与安全合规均通过全部工程核查，可直接进入交付阶段。',
      ],
      errCount > 0 ? 'err' : warnCount > 0 ? 'warn' : 'pass'
    )
  );

  parts.push(
    buildTableXml(
      ['状态', '检查维度', '诊断条目', '详细说明与落地优化建议'],
      diagnostics.map((d) => {
        const lv = diagLevelLabel(d.level);
        return [
          { text: lv.text, align: 'center', bold: true, color: lv.color, fill: lv.fill },
          d.category,
          { text: d.title, bold: true },
          `${d.detail}${d.suggestion ? ` 【建议】${d.suggestion}` : ''}`,
        ];
      }),
      [9, 15, 24, 52],
      { fontSizeHalfPt: 16 }
    )
  );

  // =========================================================================
  // CHAPTER 10: 项目实施计划、测试验收与运维保障体系
  // =========================================================================
  parts.push(heading1Xml('第 10 章  项目实施计划、测试验收与运维保障体系', true));
  parts.push(heading2Xml('10.1 分阶段项目实施里程碑计划'));
  parts.push(
    buildTableXml(
      ['阶段', '工作内容与关键动作', '主要交付物', '建议周期'],
      [
        ['第一阶段\n勘测深化', '机房电力、承重、制冷及线槽勘测；确认 IP/VLAN/安全策略与设备机柜 U 位最终蓝图', '《机房勘测报告》《深化设计施工图》', '第 1 周'],
        ['第二阶段\n到货上架', '服务器、交换机、存储与安全设备到货开箱验收；按重设备下置原则上架、双路接电与光纤标签布线', '《设备到货签收单》《机柜布线台账》', '第 2–3 周'],
        ['第三阶段\n底座联调', `刷写 BIOS/BMC/固件；安装 ${compute.server.ecosystem === 'Domestic' ? 'CANN/驱动' : 'CUDA/驱动'}；完成 RDMA 无损流控、${storage.softwareStack} 存储与安全边界联调`, '《基础平台联调测试报告》', '第 4 周'],
        ['第四阶段\n模型与压测', `部署 ${compute.orchestrator.shortName}、${compute.recommendedEngine} 及全部模型权重；开展并发压测、TTFT/TPOT 调优与等保安全渗透校验`, '《推理性能压测报告》《安全合规基线报告》', '第 5 周'],
        ['第五阶段\n培训验收', '试运行监控值守、故障切换演练；面向客户运维与研发团队开展操作培训并签署正式终验', '《运维手册》《培训记录》《项目终验报告》', '第 6 周'],
      ],
      [14, 46, 28, 12],
      { fontSizeHalfPt: 16 }
    )
  );

  parts.push(heading2Xml('10.2 核心验收测试标准'));
  parts.push(
    buildTableXml(
      ['验收维度', '核心测试项与命令工具', '验收合格标准'],
      [
        ['算力硬件与互联', compute.server.ecosystem === 'Domestic' ? 'npu-smi info / HCCL 集合通信带宽测试' : 'nvidia-smi topo -m / nccl-tests all_reduce_perf', '全部加速卡识别正常、ECC 开启、卡间互联带宽达标且满载无降频'],
        ['高速 RDMA 网络', 'ib_write_bw / perftest / PFC & ECN 压测统计', '跨节点点对点带宽达到标称线速 ≥ 90%，满载零丢包无 PFC 死锁'],
        ['分级存储性能', 'fio / mdtest 顺序读与并发加载测试', `L3 聚合读带宽达标，单套模型权重冷启动加载时间接近 ~${storage.modelColdStartSec}s 预期`],
        ['推理吞吐与 SLA', '多并发流式压测（模拟真实输入/输出分布）', `并发稳定运行，TTFT / TPOT 满足业务 SLA（参考值 ${compute.workload.latencyValue}）`],
        ['高可用与安全合规', '单节点/单交换机拔线切换演练 + 堡垒机审计回放', '故障节点自动剔除不中断在线业务；公网无法直连算力网段，操作全程可追溯'],
      ],
      [18, 34, 48],
      { fontSizeHalfPt: 16 }
    )
  );

  parts.push(heading2Xml('10.3 全栈运维监控与售后服务保障'));
  parts.push(bulletXml('全栈指标可观测：', '统一监控 GPU/NPU 温度与显存利用率、TTFT/TPOT 尾延迟、KV Cache 命中率、RDMA 端口错包及光模块光功率，建立分级阈值告警（钉钉/企微/邮件/大屏）。'));
  parts.push(bulletXml('7×24 应急与备件机制：', '提供 7×24 小时远程技术支持，建立关键易损件（光模块、风扇、电源模块、NVMe 盘）本地备件库，保障核心故障快速恢复。'));
  parts.push(bulletXml('模型持续演进与赋能：', '提供模型权重灰度升级、量化参数调优及推理引擎版本迭代指引，帮助客户团队逐步掌握自主运营能力。'));

  // Build final document.xml
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${parts.join('\n    ')}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHeader"/>
      <w:footerReference w:type="default" r:id="rIdFooter"/>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1345" w:bottom="1440" w:left="1345" w:header="720" w:footer="720" w:gutter="0"/>
      <w:titlePg/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relEntries.join('\n  ')}
</Relationships>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('docProps/core.xml', buildCoreXml(title, brand, nowIso));
  zip.file('docProps/app.xml', buildAppXml());
  zip.file('word/document.xml', documentXml);
  zip.file('word/styles.xml', buildStylesXml());
  zip.file('word/header1.xml', buildHeaderXml(title, brand));
  zip.file('word/footer1.xml', buildFooterXml(input.customerName || '示例客户'));
  zip.file('word/_rels/document.xml.rels', docRelsXml);

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE',
  });
}

export async function exportToWord(
  solution: CalculatedSolution,
  svgRefs: ExportSvgRefs
): Promise<string> {
  const diagramDefs: {
    key: DocxDiagramImage['key'];
    caption: string;
    el: SVGSVGElement | null | undefined;
    aspect: number;
  }[] = [
    { key: 'overall', caption: '图 2-1  Token 工厂总体分层逻辑架构图', el: svgRefs.overall, aspect: 1400 / 840 },
    { key: 'exploded', caption: '图 3-1  算力服务器硬件爆炸图与八大工程关键点剖析', el: svgRefs.exploded, aspect: 1400 / 840 },
    { key: 'network', caption: '图 4-1  多平面高速安全组网拓扑图', el: svgRefs.network, aspect: 1400 / 820 },
    { key: 'storage', caption: '图 5-1  分级存储架构与数据流转视图', el: svgRefs.storage, aspect: 1400 / 780 },
    { key: 'rack', caption: '图 6-1  服务器机柜 U 位布局与功耗视图', el: svgRefs.rack, aspect: 1400 / 840 },
  ];

  const images: DocxDiagramImage[] = [];
  for (const d of diagramDefs) {
    if (!d.el) continue;
    try {
      const dataUrl = await svgElementToPngDataUrl(d.el, 2.0, '#FFFFFF');
      images.push({ key: d.key, caption: d.caption, dataUrl, aspect: d.aspect });
    } catch {
      // Skip individual diagram render failures without aborting the entire Word export
    }
  }

  const blob = await buildTechnicalProposalDocxBlob(solution, images);
  const fileName = `${safeFileName(solution.input.name)}_完整版技术方案书.docx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return fileName;
}
