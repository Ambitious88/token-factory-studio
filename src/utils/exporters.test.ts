import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import { calculateSolution } from '../engine/calculator';
import { buildTechnicalProposalDocxBlob } from './docxExporter';
import { isColorDark, parsePptxTemplateBuffer } from './pptTemplate';

// Minimal valid 1x1 PNG (base64)
const TINY_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_B64}`;

describe('PPT template parser & Word technical proposal exporter', () => {
  it('parses uploaded .pptx template colors, fonts, dimensions, backgrounds, and logo', async () => {
    const zip = new JSZip();
    zip.file(
      'ppt/presentation.xml',
      `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`
    );
    zip.file(
      'ppt/theme/theme1.xml',
      `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <a:themeElements>
          <a:clrScheme name="CorpBlue">
            <a:dk1><a:srgbClr val="111827"/></a:dk1>
            <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
            <a:dk2><a:srgbClr val="1E293B"/></a:dk2>
            <a:lt2><a:srgbClr val="F1F5F9"/></a:lt2>
            <a:accent1><a:srgbClr val="C8102E"/></a:accent1>
            <a:accent2><a:srgbClr val="0EA5E9"/></a:accent2>
          </a:clrScheme>
          <a:fontScheme name="CorpFont">
            <a:majorFont><a:latin typeface="Calibri"/><a:ea typeface="PingFang SC"/></a:majorFont>
            <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/></a:minorFont>
          </a:fontScheme>
        </a:themeElements>
      </a:theme>`
    );
    zip.file(
      'ppt/slides/slide1.xml',
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <p:cSld>
          <p:bg><p:bgPr><a:blipFill><a:blip r:embed="rIdCover"/></a:blipFill></p:bgPr></p:bg>
        </p:cSld>
      </p:sld>`
    );
    zip.file(
      'ppt/slides/_rels/slide1.xml.rels',
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdCover" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/cover.png"/>
      </Relationships>`
    );
    zip.file(
      'ppt/slides/slide2.xml',
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <p:cSld>
          <p:bg><p:bgPr><a:blipFill><a:blip r:embed="rIdContentBg"/></a:blipFill></p:bgPr></p:bg>
          <p:spTree>
            <p:pic>
              <p:blipFill><a:blip r:embed="rIdLogo"/></p:blipFill>
              <p:spPr><a:xfrm><a:off x="10200000" y="180000"/><a:ext cx="1400000" cy="450000"/></a:xfrm></p:spPr>
            </p:pic>
          </p:spTree>
        </p:cSld>
      </p:sld>`
    );
    zip.file(
      'ppt/slides/_rels/slide2.xml.rels',
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdContentBg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/content.png"/>
        <Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/>
      </Relationships>`
    );
    zip.file('ppt/media/cover.png', TINY_PNG_B64, { base64: true });
    zip.file('ppt/media/content.png', TINY_PNG_B64, { base64: true });
    zip.file('ppt/media/logo.png', TINY_PNG_B64, { base64: true });

    const buf = await zip.generateAsync({ type: 'arraybuffer' });
    const parsed = await parsePptxTemplateBuffer(buf, '企业标准汇报模板.pptx');

    expect(parsed.fileName).toBe('企业标准汇报模板.pptx');
    expect(parsed.aspectLabel).toBe('16:9 宽屏');
    expect(parsed.primaryColor).toBe('C8102E');
    expect(parsed.secondaryColor).toBe('0EA5E9');
    expect(parsed.darkColor).toBe('1E293B');
    expect(parsed.majorFont).toBe('PingFang SC');
    expect(parsed.minorFont).toBe('Microsoft YaHei');
    expect(parsed.coverBgDataUrl).toContain('data:image/png;base64,');
    expect(parsed.contentBgDataUrl).toContain('data:image/png;base64,');
    expect(parsed.logoDataUrl).toContain('data:image/png;base64,');
    expect(parsed.logoAspect).toBeGreaterThan(2.5);
    expect(isColorDark('0F172A')).toBe(true);
    expect(isColorDark('F8FAFC')).toBe(false);
  });

  it('generates a complete 10-chapter Word (.docx) proposal with embedded diagrams and respects pricing mode', async () => {
    const input = createInputFromTemplate(BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-multimodal-aigc-factory')!);
    input.customerName = '星辰传媒集团 <测试 & 验证>';
    const unpricedSol = calculateSolution(input);

    const unpricedBlob = await buildTechnicalProposalDocxBlob(unpricedSol, [
      { key: 'overall', caption: '图 2-1 总体架构图', dataUrl: TINY_PNG_DATA_URL, aspect: 1400 / 840 },
      { key: 'network', caption: '图 4-1 组网拓扑图', dataUrl: TINY_PNG_DATA_URL, aspect: 1400 / 820 },
    ]);

    const unpricedZip = await JSZip.loadAsync(await unpricedBlob.arrayBuffer());
    expect(unpricedZip.file('[Content_Types].xml')).not.toBeNull();
    expect(unpricedZip.file('_rels/.rels')).not.toBeNull();
    expect(unpricedZip.file('word/document.xml')).not.toBeNull();
    expect(unpricedZip.file('word/styles.xml')).not.toBeNull();
    expect(unpricedZip.file('word/header1.xml')).not.toBeNull();
    expect(unpricedZip.file('word/footer1.xml')).not.toBeNull();
    expect(unpricedZip.file('word/media/diagram_overall_1.png')).not.toBeNull();
    expect(unpricedZip.file('word/media/diagram_network_2.png')).not.toBeNull();

    const docXml = await unpricedZip.file('word/document.xml')!.async('string');
    expect(docXml).toContain('第 1 章');
    expect(docXml).toContain('第 10 章');
    expect(docXml).toContain('星辰传媒集团 &lt;测试 &amp; 验证&gt;');
    expect(docXml).toContain('纯技术配置清单模式');
    expect(docXml).toContain('图 2-1 总体架构图');

    // Priced mode includes CAPEX & TCO sensitivity chapters
    const pricedSol = calculateSolution(input, undefined, {
      [`srv-${input.serverId}`]: 82,
      'sw-cluster-node': 3,
    });
    const pricedBlob = await buildTechnicalProposalDocxBlob(pricedSol, []);
    const pricedZip = await JSZip.loadAsync(await pricedBlob.arrayBuffer());
    const pricedDocXml = await pricedZip.file('word/document.xml')!.async('string');
    expect(pricedDocXml).toContain('第 8 章  经济性分析与 TCO 测算');
    expect(pricedDocXml).toContain('CAPEX 总投资估算');
    expect(pricedDocXml).toContain('不同集群利用率下的单位成本敏感性分析');
  });
});
