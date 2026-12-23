import JSZip from 'jszip';
import type { PptTemplateApplyOptions, PptTemplateProfile } from '../types';

export const PPT_TEMPLATE_STORAGE_KEY = 'token_factory_ppt_template_v1';

export const DEFAULT_PPT_TEMPLATE_OPTIONS: PptTemplateApplyOptions = {
  applyColorsAndFonts: true,
  applyBackgrounds: true,
  applyLogo: true,
  preserveTemplateHeader: true,
};

const RASTER_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
};

function normalizeHex(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw.trim().replace(/^#/, '').toUpperCase();
  return /^[0-9A-F]{6}$/.test(cleaned) ? cleaned : fallback;
}

export function isColorDark(hex: string): boolean {
  const clean = normalizeHex(hex, '0F172A');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance < 145;
}

function extractColorFromSchemeTag(xml: string, tagName: string): string | undefined {
  const blockMatch = xml.match(new RegExp(`<a:${tagName}\\b[^>]*>([\\s\\S]*?)</a:${tagName}>`, 'i'));
  if (!blockMatch) return undefined;
  const inner = blockMatch[1];
  const srgb = inner.match(/<a:srgbClr\b[^>]*\bval="([0-9A-Fa-f]{6})"/i);
  if (srgb) return srgb[1].toUpperCase();
  const sys = inner.match(/<a:sysClr\b[^>]*\blastClr="([0-9A-Fa-f]{6})"/i);
  if (sys) return sys[1].toUpperCase();
  return undefined;
}

function extractFontFromScheme(xml: string, section: 'majorFont' | 'minorFont'): string {
  const blockMatch = xml.match(new RegExp(`<a:${section}\\b[^>]*>([\\s\\S]*?)</a:${section}>`, 'i'));
  if (!blockMatch) return 'Microsoft YaHei';
  const inner = blockMatch[1];
  const ea = inner.match(/<a:ea\b[^>]*\btypeface="([^"]+)"/i)?.[1]?.trim();
  if (ea && !ea.startsWith('+') && !ea.startsWith('@')) return ea;
  const hans = inner.match(/<a:font\b[^>]*\bscript="Hans"[^>]*\btypeface="([^"]+)"/i)?.[1]?.trim();
  if (hans) return hans;
  const latin = inner.match(/<a:latin\b[^>]*\btypeface="([^"]+)"/i)?.[1]?.trim();
  if (latin && !latin.startsWith('+')) return latin;
  return 'Microsoft YaHei';
}

function resolveZipPath(baseFilePath: string, relativeTarget: string): string {
  if (relativeTarget.startsWith('/')) {
    return relativeTarget.replace(/^\/+/, '');
  }
  const baseParts = baseFilePath.split('/').slice(0, -1);
  const relParts = relativeTarget.split('/');
  const out = [...baseParts];
  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join('/');
}

async function parseRelsMap(zip: JSZip, partPath: string): Promise<Map<string, { target: string; type: string }>> {
  const parts = partPath.split('/');
  const fileName = parts.pop() ?? '';
  const relsPath = [...parts, '_rels', `${fileName}.rels`].join('/');
  const relsFile = zip.file(relsPath);
  const map = new Map<string, { target: string; type: string }>();
  if (!relsFile) return map;
  const xml = await relsFile.async('string');
  const regex = /<Relationship\b([^>]+)\/?>/gi;
  let match: RegExpExecArray | null = regex.exec(xml);
  while (match) {
    const attrs = match[1];
    const id = attrs.match(/\bId="([^"]+)"/i)?.[1];
    const target = attrs.match(/\bTarget="([^"]+)"/i)?.[1];
    const type = attrs.match(/\bType="([^"]+)"/i)?.[1] ?? '';
    if (id && target && !/^https?:\/\//i.test(target)) {
      map.set(id, { target: resolveZipPath(partPath, target), type });
    }
    match = regex.exec(xml);
  }
  return map;
}

async function readRasterDataUrl(zip: JSZip, mediaPath: string): Promise<string | undefined> {
  const ext = mediaPath.split('.').pop()?.toLowerCase() ?? '';
  const mime = RASTER_MIME_BY_EXT[ext];
  if (!mime) return undefined;
  const entry = zip.file(mediaPath);
  if (!entry) return undefined;
  const base64 = await entry.async('base64');
  if (!base64) return undefined;
  return `data:${mime};base64,${base64}`;
}

interface ExtractedVisuals {
  bgDataUrl?: string;
  bgColor?: string;
  logoDataUrl?: string;
  logoAspect?: number;
}

async function inspectPartVisuals(
  zip: JSZip,
  partPath: string,
  slideCx: number,
  slideCy: number
): Promise<ExtractedVisuals> {
  const entry = zip.file(partPath);
  if (!entry) return {};
  const xml = await entry.async('string');
  const rels = await parseRelsMap(zip, partPath);
  const result: ExtractedVisuals = {};

  // 1. Explicit <p:bg> background fill (image or solid color)
  const bgMatch = xml.match(/<p:bg\b[^>]*>([\s\S]*?)<\/p:bg>/i);
  if (bgMatch) {
    const bgXml = bgMatch[1];
    const blipId = bgXml.match(/<a:blip\b[^>]*\br:embed="([^"]+)"/i)?.[1];
    if (blipId) {
      const target = rels.get(blipId)?.target;
      if (target) {
        result.bgDataUrl = await readRasterDataUrl(zip, target);
      }
    }
    const solid = bgXml.match(/<a:solidFill>[\s\S]*?<a:srgbClr\b[^>]*\bval="([0-9A-Fa-f]{6})"/i)?.[1];
    if (solid) {
      result.bgColor = solid.toUpperCase();
    }
  }

  // 2. Picture elements <p:pic> — distinguish full-bleed background images vs corner/header logos
  const slideArea = Math.max(1, slideCx * slideCy);
  const picRegex = /<p:pic\b[^>]*>([\s\S]*?)<\/p:pic>/gi;
  let picMatch: RegExpExecArray | null = picRegex.exec(xml);
  while (picMatch) {
    const picXml = picMatch[1];
    const embedId = picXml.match(/<a:blip\b[^>]*\br:embed="([^"]+)"/i)?.[1];
    const extMatch = picXml.match(/<a:ext\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/i);
    const offMatch = picXml.match(/<a:off\b[^>]*\bx="(-?\d+)"[^>]*\by="(-?\d+)"/i);

    if (embedId && extMatch) {
      const cx = Number(extMatch[1]);
      const cy = Number(extMatch[2]);
      const y = offMatch ? Number(offMatch[2]) : 0;
      const areaRatio = (cx * cy) / slideArea;
      const target = rels.get(embedId)?.target;

      if (target) {
        if (!result.bgDataUrl && areaRatio >= 0.55) {
          result.bgDataUrl = await readRasterDataUrl(zip, target);
        } else if (
          !result.logoDataUrl &&
          areaRatio >= 0.0015 &&
          areaRatio <= 0.16 &&
          cy > 0 &&
          (y < slideCy * 0.28 || y > slideCy * 0.72)
        ) {
          const dataUrl = await readRasterDataUrl(zip, target);
          if (dataUrl) {
            result.logoDataUrl = dataUrl;
            result.logoAspect = Math.max(0.4, Math.min(6, cx / cy));
          }
        }
      }
    }
    picMatch = picRegex.exec(xml);
  }

  return result;
}

export async function parsePptxTemplateBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<PptTemplateProfile> {
  const zip = await JSZip.loadAsync(buffer);

  const presFile = zip.file('ppt/presentation.xml');
  if (!presFile) {
    throw new Error('无效的 PPTX 模板文件：未找到 ppt/presentation.xml，请确认文件为 .pptx 或 .potx 格式。');
  }

  // 1. Slide dimensions & slide count
  const presXml = await presFile.async('string');
  const sldSzMatch = presXml.match(/<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/i);
  const slideCx = sldSzMatch ? Number(sldSzMatch[1]) : 12192000; // 13.333 in
  const slideCy = sldSzMatch ? Number(sldSzMatch[2]) : 6858000;  // 7.5 in
  const slideWidthIn = Math.round((slideCx / 914400) * 1000) / 1000;
  const slideHeightIn = Math.round((slideCy / 914400) * 1000) / 1000;
  const ratio = slideWidthIn / Math.max(1, slideHeightIn);
  const aspectLabel =
    Math.abs(ratio - 16 / 9) < 0.1
      ? '16:9 宽屏'
      : Math.abs(ratio - 4 / 3) < 0.1
      ? '4:3 标准'
      : `${slideWidthIn.toFixed(1)}×${slideHeightIn.toFixed(1)} in`;

  const slideFiles = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  // 2. Theme colors & fonts
  const themePath =
    Object.keys(zip.files)
      .filter((p) => /^ppt\/theme\/theme\d+\.xml$/i.test(p))
      .sort()[0] ?? 'ppt/theme/theme1.xml';
  const themeXml = (await zip.file(themePath)?.async('string')) ?? '';

  const dk1 = normalizeHex(extractColorFromSchemeTag(themeXml, 'dk1'), '0F172A');
  const lt1 = normalizeHex(extractColorFromSchemeTag(themeXml, 'lt1'), 'FFFFFF');
  const dk2 = normalizeHex(extractColorFromSchemeTag(themeXml, 'dk2'), dk1);
  const lt2 = normalizeHex(extractColorFromSchemeTag(themeXml, 'lt2'), 'F8FAFC');
  const accent1 = normalizeHex(extractColorFromSchemeTag(themeXml, 'accent1'), '1D4ED8');
  const accent2 = normalizeHex(extractColorFromSchemeTag(themeXml, 'accent2'), '0891B2');
  const accent3 = extractColorFromSchemeTag(themeXml, 'accent3');
  const accent4 = extractColorFromSchemeTag(themeXml, 'accent4');

  const majorFont = extractFontFromScheme(themeXml, 'majorFont');
  const minorFont = extractFontFromScheme(themeXml, 'minorFont');

  // 3. Visual extraction chain: slide1 -> slide1 layout -> master, slide2 -> slide2 layout -> master
  const masterPath =
    Object.keys(zip.files)
      .filter((p) => /^ppt\/slideMasters\/slideMaster\d+\.xml$/i.test(p))
      .sort()[0] ?? 'ppt/slideMasters/slideMaster1.xml';

  const masterVisuals = await inspectPartVisuals(zip, masterPath, slideCx, slideCy);

  const findLinkedLayout = async (slidePath: string): Promise<string | undefined> => {
    const rels = await parseRelsMap(zip, slidePath);
    for (const rel of rels.values()) {
      if (rel.type.includes('slideLayout') || /slideLayout\d+\.xml$/i.test(rel.target)) {
        return rel.target;
      }
    }
    return undefined;
  };

  let coverVisuals: ExtractedVisuals = {};
  let coverLayoutVisuals: ExtractedVisuals = {};
  if (slideFiles[0]) {
    coverVisuals = await inspectPartVisuals(zip, slideFiles[0], slideCx, slideCy);
    const coverLayout = await findLinkedLayout(slideFiles[0]);
    if (coverLayout) {
      coverLayoutVisuals = await inspectPartVisuals(zip, coverLayout, slideCx, slideCy);
    }
  } else {
    coverLayoutVisuals = await inspectPartVisuals(zip, 'ppt/slideLayouts/slideLayout1.xml', slideCx, slideCy);
  }

  let contentVisuals: ExtractedVisuals = {};
  let contentLayoutVisuals: ExtractedVisuals = {};
  if (slideFiles[1]) {
    contentVisuals = await inspectPartVisuals(zip, slideFiles[1], slideCx, slideCy);
    const contentLayout = await findLinkedLayout(slideFiles[1]);
    if (contentLayout) {
      contentLayoutVisuals = await inspectPartVisuals(zip, contentLayout, slideCx, slideCy);
    }
  } else {
    contentLayoutVisuals = await inspectPartVisuals(zip, 'ppt/slideLayouts/slideLayout2.xml', slideCx, slideCy);
  }

  const coverBgDataUrl = coverVisuals.bgDataUrl ?? coverLayoutVisuals.bgDataUrl ?? masterVisuals.bgDataUrl;
  const contentBgDataUrl = contentVisuals.bgDataUrl ?? contentLayoutVisuals.bgDataUrl ?? masterVisuals.bgDataUrl;
  const coverBgColor = coverVisuals.bgColor ?? coverLayoutVisuals.bgColor ?? masterVisuals.bgColor;
  const contentBgColor = contentVisuals.bgColor ?? contentLayoutVisuals.bgColor ?? masterVisuals.bgColor;

  const logoSource = [masterVisuals, contentLayoutVisuals, contentVisuals, coverLayoutVisuals, coverVisuals].find(
    (v) => Boolean(v.logoDataUrl)
  );

  // Determine dark/light polarity cleanly
  const darkColor = isColorDark(dk2) ? dk2 : isColorDark(dk1) ? dk1 : '0F172A';
  const lightBgColor = !isColorDark(lt2) ? lt2 : !isColorDark(lt1) ? lt1 : 'F8FAFC';
  const effectiveCoverColor = coverBgColor ?? darkColor;
  const effectiveContentColor = contentBgColor ?? lightBgColor;

  const swatches = Array.from(
    new Set([accent1, accent2, darkColor, accent3, accent4, lightBgColor].filter((c): c is string => Boolean(c)))
  ).slice(0, 5);

  return {
    id: `ppt-tpl-${Date.now()}`,
    fileName,
    uploadedAt: new Date().toISOString(),
    slideWidthIn,
    slideHeightIn,
    aspectLabel,
    primaryColor: accent1,
    secondaryColor: accent2,
    darkColor,
    lightBgColor,
    textColor: isColorDark(dk1) ? dk1 : '0F172A',
    subTextColor: '475569',
    swatches,
    majorFont,
    minorFont,
    isCoverDark: isColorDark(effectiveCoverColor),
    isContentDark: isColorDark(effectiveContentColor),
    coverBgColor,
    contentBgColor,
    coverBgDataUrl,
    contentBgDataUrl,
    logoDataUrl: logoSource?.logoDataUrl,
    logoAspect: logoSource?.logoAspect,
    slideCount: slideFiles.length,
  };
}

export async function parsePptxTemplateFile(file: File): Promise<PptTemplateProfile> {
  const buf = await file.arrayBuffer();
  return parsePptxTemplateBuffer(buf, file.name);
}

export function loadSavedPptTemplate(): PptTemplateProfile | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(PPT_TEMPLATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PptTemplateProfile>;
    if (!parsed || typeof parsed.fileName !== 'string' || typeof parsed.primaryColor !== 'string') {
      return null;
    }
    return parsed as PptTemplateProfile;
  } catch {
    return null;
  }
}

export function savePptTemplate(profile: PptTemplateProfile | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (!profile) {
      localStorage.removeItem(PPT_TEMPLATE_STORAGE_KEY);
      return;
    }
    const serialized = JSON.stringify(profile);
    // Avoid blowing localStorage quota with huge multi-MB template images
    if (serialized.length <= 2_200_000) {
      localStorage.setItem(PPT_TEMPLATE_STORAGE_KEY, serialized);
    } else {
      const slim: PptTemplateProfile = {
        ...profile,
        coverBgDataUrl: undefined,
        contentBgDataUrl: undefined,
      };
      localStorage.setItem(PPT_TEMPLATE_STORAGE_KEY, JSON.stringify(slim));
    }
  } catch {
    // ignore storage quota errors
  }
}
