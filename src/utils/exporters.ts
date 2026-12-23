import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';
import type {
  CalculatedSolution,
  PptTemplateApplyOptions,
  PptTemplateProfile,
  SolutionInput,
} from '../types';
import { DEFAULT_PPT_TEMPLATE_OPTIONS } from './pptTemplate';
import { svgElementToPngDataUrl } from './svgExport';

function safeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\s]+/g, '_').slice(0, 60) || 'token_factory_solution';
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportBomToCsv(solution: CalculatedSolution): string {
  const hasPricing = solution.tco.hasPricing;
  const header = hasPricing
    ? ['类别', '设备/软件名称', '参考规格', '数量', '单位', '单价(万元)', '小计(万元)', '备注']
    : ['类别', '设备/软件名称', '参考规格', '数量', '单位', '备注'];
  const lines = solution.bom.map((row) =>
    (hasPricing
      ? [
          row.categoryLabel,
          row.name,
          row.spec,
          row.quantity,
          row.unit,
          row.unitPriceWan ?? '未填价',
          row.subtotalWan ?? '未填价',
          row.remarks,
        ]
      : [row.categoryLabel, row.name, row.spec, row.quantity, row.unit, row.remarks]
    )
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );
  if (hasPricing) {
    lines.push(`"合计","","","","","","${solution.tco.capexWan}","CAPEX 总投资(万元)"`);
  }
  // Add UTF-8 BOM so Windows Excel opens Chinese cleanly
  const csvContent = '\uFEFF' + [header.join(','), ...lines].join('\r\n');
  const fileName = `${safeFileName(solution.input.name)}_BOM清单.csv`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, fileName);
  return fileName;
}

export function exportToExcel(solution: CalculatedSolution): string {
  const { input, compute, network, storage, racks, dcInfra, bom, tco, diagnostics } = solution;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Overview
  const overviewRows = [
    ['Token工厂架构方案总览', ''],
    ['方案名称', input.name],
    ['客户名称', input.customerName],
    ['项目标题', input.projectTitle],
    ['汇报品牌', input.brandName],
    ['生成日期', new Date().toLocaleString('zh-CN')],
    ['', ''],
    ['主力模型', `${compute.model.name} (${compute.precision})`],
    ['算力生态', compute.server.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA'],
    ['服务器机型', compute.server.name],
    ['服务器台数 / 总卡数', `${compute.totalGpuServers} 台 / ${compute.totalGpus} 卡`],
    ['总 HBM 显存 (GB)', compute.totalVramGB],
    ['PD 分离架构', compute.enablePdDisagg ? `启用 (Prefill ${compute.prefillServers}台 / Decode ${compute.decodeServers}台)` : '未启用'],
    ['并行策略', compute.parallelismLabel],
    ['集群调度平台', `${compute.orchestrator.name} (${compute.orchestratorGainSummary})`],
    ['推理引擎', compute.recommendedEngine],
    ['持续总吞吐 (Tokens/s)', compute.sustainedTotalTps],
    ['日产 Token 能力 (亿/天)', compute.dailyTokensBillion],
    ['最大显存并发 (路)', compute.maxConcurrencyByVram],
    ['预估 TTFT / TPOT (ms)', `${compute.estimatedTtftMs} / ${compute.estimatedTpotMs}`],
    ['', ''],
    ['计算 RDMA 网络', `${network.computePlane.fabricLabel} / ${network.computePlane.topologyLabel}`],
    ['安全边界模式', network.security.boundaryLabel],
    ['安全网关与运维设备', `Token网关 ${network.security.tokenGatewayCount}台 / 防火墙 ${network.security.firewallCount}台 / 堡垒机 ${network.security.bastionCount}台 / 网管NMS ${network.security.nmsNodeCount}台${network.security.airGapGateCount > 0 ? ' / 单向光闸 1套' : ''}`],
    ['交换机总数 (台)', network.totalSwitches],
    ['光模块总数 (只，含备件)', network.totalTransceivers],
    ['L3 并行存储可用容量 (TB)', storage.totalUsableTB],
    ['L3 聚合读带宽 (GB/s)', storage.aggregateReadGBps],
    ['模型冷启动预估 (秒)', storage.modelColdStartSec],
    ['', ''],
    ['机柜总数', dcInfra.totalRacks],
    ['IT 典型 / 峰值功耗 (kW)', `${dcInfra.totalItTypicalPowerKw} / ${dcInfra.totalItMaxPowerKw}`],
    ['含 PUE 总配电需求 (kW)', dcInfra.facilityPowerKw],
    ['制冷需求 (kW / RT)', `${dcInfra.coolingLoadKw} kW / ${dcInfra.coolingLoadRT} RT`],
    ...(tco.hasPricing
      ? [
          ['CAPEX 总投资 (万元)', tco.capexWan],
          [`${tco.depreciationYears}年总 TCO (万元)`, tco.totalTcoWan],
          ['单百万 Token 成本 (元/M)', tco.costPerMillionTokensRmb],
        ]
      : []),
    ...(compute.isMultiModel
      ? [
          ['', ''],
          [
            `同框架多模型混部明细 (${compute.multiModelMode === 'dedicated_pools' ? '独立算力池' : '分时显存混部'})`,
            `共 ${compute.deployedModels.length} 款模型`,
          ],
          ...compute.deployedModels.map((dm) => [
            `${dm.isPrimary ? '[主] ' : ''}${dm.model.name} (${dm.precision})`,
            `${dm.allocatedGpus}卡 (${dm.sharePct}%) | ${dm.parallelismLabel} | ${dm.primaryThroughputValue} | ${dm.dailyCapacityValue} | ${dm.vramFits ? '显存充足' : '显存不足'}`,
          ]),
        ]
      : []),
  ];
  const wsOverview = XLSX.utils.aoa_to_sheet(overviewRows);
  wsOverview['!cols'] = [{ wch: 28 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsOverview, '方案总览');

  // Sheet 2: BOM
  const bomData = tco.hasPricing
    ? [
        ['类别', '设备/软件名称', '参考规格', '数量', '单位', '单价(万元)', '小计(万元)', '备注'],
        ...bom.map((r) => [
          r.categoryLabel,
          r.name,
          r.spec,
          r.quantity,
          r.unit,
          r.unitPriceWan ?? '未填价',
          r.subtotalWan ?? '未填价',
          r.remarks,
        ]),
        ['合计', 'CAPEX 总投资', '', '', '', '', tco.capexWan, ''],
      ]
    : [
        ['类别', '设备/软件名称', '参考规格', '数量', '单位', '备注'],
        ...bom.map((r) => [r.categoryLabel, r.name, r.spec, r.quantity, r.unit, r.remarks]),
      ];
  const wsBom = XLSX.utils.aoa_to_sheet(bomData);
  wsBom['!cols'] = tco.hasPricing
    ? [{ wch: 14 }, { wch: 30 }, { wch: 36 }, { wch: 8 }, { wch: 6 }, { wch: 14 }, { wch: 14 }, { wch: 28 }]
    : [{ wch: 14 }, { wch: 30 }, { wch: 36 }, { wch: 8 }, { wch: 6 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, wsBom, '硬件与软件BOM清单');

  // Sheet 3: Rack Deployment
  const rackData: (string | number)[][] = [
    ['机柜名称', '角色', 'U位高度', '已用U位', '典型功耗(kW)', '限功率(kW)', '整柜重量(kg)', '设备清单摘要'],
    ...racks.map((r) => [
      r.name,
      r.roleLabel,
      r.heightU,
      r.usedU,
      r.totalPowerKw,
      r.powerLimitKw,
      r.totalWeightKg,
      r.units.map((u) => `U${u.startU}: ${u.label}`).join(' | '),
    ]),
  ];
  const wsRacks = XLSX.utils.aoa_to_sheet(rackData);
  wsRacks['!cols'] = [{ wch: 18 }, { wch: 16 }, { wch: 9 }, { wch: 9 }, { wch: 13 }, { wch: 12 }, { wch: 13 }, { wch: 64 }];
  XLSX.utils.book_append_sheet(wb, wsRacks, '机柜部署明细');

  // Sheet 4: TCO & Diagnostics
  const tcoData: (string | number)[][] = tco.hasPricing
    ? [
        ['TCO 测算项', '数值', '单位/说明'],
        ['CAPEX 总投资', tco.capexWan, '万元'],
        ['硬件 CAPEX', tco.hardwareCapexWan, '万元'],
        ['软件集群 CAPEX', tco.softwareCapexWan, '万元'],
        ['年电费 OPEX', tco.annualPowerOpexWan, `万元/年 (电价 ¥${input.electricityPriceRmb}/kWh, PUE ${input.pue})`],
        ['年维保 OPEX', tco.annualOmOpexWan, `万元/年 (按 CAPEX ${input.annualOmRatePct}%)`],
        [`${tco.depreciationYears}年 TCO 总成本`, tco.totalTcoWan, '万元'],
        ['月均分摊成本', tco.monthlyTotalCostWan, '万元/月'],
        ['自建单百万 Token 成本', tco.costPerMillionTokensRmb, '元 / M Tokens'],
        ['对标云端 API 单价', tco.cloudCostPerMillionTokensRmb, '元 / M Tokens'],
        ['相比云端节省比例', `${tco.savingsPct}%`, tco.paybackMonths ? `静态回本约 ${tco.paybackMonths} 个月` : '需提高利用率'],
        ['', '', ''],
        ['诊断级别', '检查维度', '诊断详情'],
        ...diagnostics.map((d) => [d.level === 'pass' ? '通过' : d.level === 'warn' ? '注意' : '告警', d.category, `${d.title}：${d.detail}`]),
      ]
    : [
        ['诊断级别', '检查维度', '诊断详情'],
        ...diagnostics.map((d) => [d.level === 'pass' ? '通过' : d.level === 'warn' ? '注意' : '告警', d.category, `${d.title}：${d.detail}`]),
      ];
  const wsTco = XLSX.utils.aoa_to_sheet(tcoData);
  wsTco['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsTco, tco.hasPricing ? 'TCO与诊断' : '架构诊断');

  const fileName = `${safeFileName(input.name)}_Token工厂方案.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function exportProjectJson(input: SolutionInput): string {
  const fileName = `${safeFileName(input.name)}.json`;
  const blob = new Blob([JSON.stringify(input, null, 2)], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, fileName);
  return fileName;
}

export function exportToMarkdown(solution: CalculatedSolution): string {
  const { input, compute, network, storage, racks, dcInfra, bom, tco, diagnostics } = solution;
  const md = `# ${input.projectTitle || input.name}

> **客户名称**：${input.customerName}  
> **方案品牌**：${input.brandName}  
> **生成日期**：${new Date().toLocaleDateString('zh-CN')}  
> **方案备注**：${input.notes || '无'}

---

## 一、核心指标总览

| 指标 | 数值 |
| :--- | :--- |
| 主力模型与精度 | ${compute.model.name} (${compute.precision}) |
| 算力生态与机型 | ${compute.server.ecosystem === 'Domestic' ? '国产信创' : 'NVIDIA'} · ${compute.server.name} |
| 集群规模 | ${compute.totalGpuServers} 台服务器 / ${compute.totalGpus} 卡 / ${compute.totalVramGB.toLocaleString()} GB 显存 |
| 部署架构 | ${compute.enablePdDisagg ? `PD 分离（Prefill ${compute.prefillServers}台 / Decode ${compute.decodeServers}台）` : '统一推理服务池'} |
| 推理引擎与并行策略 | ${compute.recommendedEngine} · ${compute.parallelismLabel} |
| 集群调度平台 | ${compute.orchestrator.name}（${compute.orchestratorGainSummary}） |
| 持续总吞吐 / 日产能力 | ${compute.sustainedTotalTps.toLocaleString()} tok/s · **${compute.dailyTokensBillion} 亿 Tokens/天** |
| 最大并发 / 预估延迟 | ${compute.maxConcurrencyByVram} 路 · TTFT ${compute.estimatedTtftMs} ms / TPOT ${compute.estimatedTpotMs} ms |
| 机柜规模与功耗 | ${dcInfra.totalRacks} 柜 (${input.rackHeightU}U) · IT 典型 ${dcInfra.totalItTypicalPowerKw} kW / 含PUE ${dcInfra.facilityPowerKw} kW |
${tco.hasPricing ? `| CAPEX / ${tco.depreciationYears}年 TCO | ¥${tco.capexWan.toLocaleString()} 万 / ¥${tco.totalTcoWan.toLocaleString()} 万 |\n| 单百万 Token 成本 | **¥${tco.costPerMillionTokensRmb.toFixed(2)} / M Tokens**（对标云端 ¥${tco.cloudCostPerMillionTokensRmb.toFixed(2)}，省 ${tco.savingsPct}%） |\n` : ''}
${compute.isMultiModel ? `
### 同框架多模型混部明细（${compute.multiModelMode === 'dedicated_pools' ? '独立算力池隔离' : '分时显存混部'}）

| 模型名称 | 模态 | 精度 | 分配卡数 / 占比 | 单实例权重 | 并行 / 引擎 | 吞吐 / 日产 | 显存状态 |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- | :---: |
${compute.deployedModels.map((dm) => `| ${dm.isPrimary ? '**[主]** ' : ''}${dm.model.name} | ${dm.modalityLabel} | ${dm.precision} | ${dm.allocatedGpus}卡 (${dm.sharePct}%) | ${dm.weightVramGB} GB | ${dm.parallelismLabel} · ${dm.engineLabel} | ${dm.primaryThroughputValue} / ${dm.dailyCapacityValue} | ${dm.vramFits ? '充足' : '不足'} |`).join('\n')}
` : ''}
---

## 二、多平面组网设计

- **计算面 (RDMA)**：${network.computePlane.fabricLabel} · ${network.computePlane.topologyLabel} · Spine ${network.computePlane.spineCount}台 / Leaf ${network.computePlane.leafCount}台 · 收敛比 ${network.computePlane.oversubscriptionLabel}
- **高速存储面**：${network.storagePlane.fabricLabel} · ${network.storagePlane.topologyLabel} · ${network.storagePlane.leafCount}台
- **业务与管理面**：${network.businessPlane.fabricLabel} · ${network.businessPlane.leafCount}台
- **安全边界与运维**：${network.security.boundaryLabel} · Token 网关 ${network.security.tokenGatewayCount}台 / 防火墙 NGFW ${network.security.firewallCount}台 / 堡垒机 ${network.security.bastionCount}台 / 网管 NMS ${network.security.nmsNodeCount}台${network.security.airGapGateCount > 0 ? ' / 单向光闸 1套' : ''}
- **带外管理面 (OOB)**：${network.oobPlane.enabled ? `${network.oobPlane.leafCount}台 48×1G` : '未单独启用'}
- **汇总**：交换机共 ${network.totalSwitches} 台，光模块共 ${network.totalTransceivers} 只（含5%备件），线缆共 ${network.totalCables} 根。

---

## 三、分级存储架构

- **软件栈建议**：${storage.softwareStack}
- **L3 并行存储**：${storage.parallelNodes} 台，总可用 ${storage.totalUsableTB} TB，聚合读带宽 ${storage.aggregateReadGBps} GB/s
- **预估模型冷启动耗时**：~${storage.modelColdStartSec} 秒
- **归档审计节点**：${storage.archiveNodes} 台（保留 ${input.auditRetentionDays} 天）

---

## 四、机柜部署概要

| 机柜名称 | 角色 | 已用 U 位 | 典型功耗 | 限功率 | 总重 |
| :--- | :--- | :---: | :---: | :---: | :---: |
${racks.map((r) => `| ${r.name} | ${r.roleLabel} | ${r.usedU}/${r.heightU}U | ${r.totalPowerKw} kW | ${r.powerLimitKw} kW | ${r.totalWeightKg} kg |`).join('\n')}

---

## 五、硬件与软件 BOM 清单

${tco.hasPricing
  ? `| 类别 | 设备/软件 | 规格 | 数量 | 单位 | 单价(万) | 小计(万) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
${bom.map((b) => `| ${b.categoryLabel} | ${b.name} | ${b.spec} | ${b.quantity} | ${b.unit} | ${b.unitPriceWan ?? '未填价'} | ${b.subtotalWan ?? '未填价'} |`).join('\n')}
| **合计** | **CAPEX 总投资** | | | | | **${tco.capexWan}** |`
  : `| 类别 | 设备/软件 | 规格 | 数量 | 单位 | 备注 |
| :--- | :--- | :--- | :---: | :---: | :--- |
${bom.map((b) => `| ${b.categoryLabel} | ${b.name} | ${b.spec} | ${b.quantity} | ${b.unit} | ${b.remarks} |`).join('\n')}`
}

---

## 六、架构合理性诊断

${diagnostics.map((d) => `- [${d.level === 'pass' ? '通过' : d.level === 'warn' ? '注意' : '告警'}] **${d.category} · ${d.title}**：${d.detail}${d.suggestion ? `（建议：${d.suggestion}）` : ''}`).join('\n')}
`;
  const fileName = `${safeFileName(input.name)}_架构方案.md`;
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  downloadBlob(blob, fileName);
  return fileName;
}

export interface ExportSvgRefs {
  overall: SVGSVGElement | null;
  network: SVGSVGElement | null;
  rack: SVGSVGElement | null;
  storage: SVGSVGElement | null;
  exploded?: SVGSVGElement | null;
}

export async function exportToPptx(
  solution: CalculatedSolution,
  svgRefs: ExportSvgRefs,
  template?: PptTemplateProfile | null,
  templateOptions?: Partial<PptTemplateApplyOptions>
): Promise<string> {
  const { input, compute, network, storage, dcInfra, bom, tco, diagnostics } = solution;
  const opts: PptTemplateApplyOptions = { ...DEFAULT_PPT_TEMPLATE_OPTIONS, ...templateOptions };
  const useTplColors = Boolean(template && opts.applyColorsAndFonts);
  const useCoverBgImg = Boolean(template && opts.applyBackgrounds && template.coverBgDataUrl);
  const useContentBgImg = Boolean(template && opts.applyBackgrounds && template.contentBgDataUrl);
  const useLogo = Boolean(template && opts.applyLogo && template.logoDataUrl);
  const keepTemplateHeader = Boolean(useContentBgImg && opts.preserveTemplateHeader);

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pptx.author = input.brandName || 'TokenFactory Studio';
  pptx.title = input.projectTitle || input.name;

  const BRAND = input.brandName || 'TokenFactory Solutions';
  const DARK = useTplColors && template ? template.darkColor : '0F172A';
  const BLUE = useTplColors && template ? template.primaryColor : '1D4ED8';
  const ACCENT2 = useTplColors && template ? template.secondaryColor : '0891B2';
  const SUB = useTplColors && template ? template.subTextColor : '475569';
  const LIGHT_BG = useTplColors && template ? template.lightBgColor : 'F8FAFC';
  const FONT_MAJOR = useTplColors && template ? template.majorFont || 'Microsoft YaHei' : 'Microsoft YaHei';
  const FONT_MINOR = useTplColors && template ? template.minorFont || 'Microsoft YaHei' : 'Microsoft YaHei';
  const CONTENT_DARK = Boolean(useTplColors && template && template.isContentDark && !useContentBgImg);
  const HEADER_TEXT_COLOR = keepTemplateHeader
    ? template?.isContentDark
      ? 'FFFFFF'
      : DARK
    : 'FFFFFF';
  const HEADER_SUB_COLOR = keepTemplateHeader
    ? template?.isContentDark
      ? 'CBD5E1'
      : SUB
    : '94A3B8';

  const applyContentBg = (slide: PptxGenJS.Slide, preferPureWhite = false) => {
    if (useContentBgImg && template?.contentBgDataUrl) {
      slide.background = { data: template.contentBgDataUrl };
    } else if (useTplColors && template?.contentBgColor) {
      slide.background = { color: template.contentBgColor };
    } else {
      slide.background = { color: preferPureWhite ? 'FFFFFF' : LIGHT_BG };
    }
  };

  const addLogoIfPresent = (slide: PptxGenJS.Slide, y = 0.16, maxH = 0.44) => {
    if (!useLogo || !template?.logoDataUrl) return;
    const aspect = template.logoAspect ?? 2.4;
    const h = maxH;
    const w = Math.min(2.1, Math.max(0.45, h * aspect));
    slide.addImage({
      data: template.logoDataUrl,
      x: 12.88 - w,
      y,
      w,
      h,
    });
  };

  const addHeader = (slide: PptxGenJS.Slide, title: string, subtitle?: string) => {
    if (!keepTemplateHeader) {
      slide.addShape('rect', { x: 0, y: 0, w: 13.333, h: 0.78, fill: { color: DARK } });
      slide.addShape('rect', { x: 0, y: 0.76, w: 13.333, h: 0.04, fill: { color: BLUE } });
    } else {
      slide.addShape('rect', { x: 0.45, y: 0.76, w: 12.43, h: 0.025, fill: { color: BLUE } });
    }
    slide.addText(title, {
      x: 0.45,
      y: 0.14,
      w: 9.5,
      h: 0.36,
      fontSize: 18,
      bold: true,
      color: HEADER_TEXT_COLOR,
      fontFace: FONT_MAJOR,
    });
    if (subtitle) {
      slide.addText(subtitle, {
        x: 0.45,
        y: 0.46,
        w: 10.2,
        h: 0.24,
        fontSize: 10.5,
        color: HEADER_SUB_COLOR,
        fontFace: FONT_MINOR,
      });
    }
    if (useLogo && template?.logoDataUrl) {
      addLogoIfPresent(slide, 0.16, 0.44);
    } else {
      slide.addText(BRAND, {
        x: 10.6,
        y: 0.25,
        w: 2.3,
        h: 0.28,
        fontSize: 10,
        color: keepTemplateHeader ? SUB : 'CBD5E1',
        align: 'right',
        fontFace: FONT_MINOR,
      });
    }
  };

  const addFooter = (slide: PptxGenJS.Slide, pageNum: number) => {
    slide.addText(`${input.customerName}  |  ${input.projectTitle || input.name}  |  P${pageNum}`, {
      x: 0.45,
      y: 7.12,
      w: 12.4,
      h: 0.25,
      fontSize: 9,
      color: CONTENT_DARK ? 'CBD5E1' : '94A3B8',
      align: 'right',
      fontFace: FONT_MINOR,
    });
  };

  // Slide 1: Cover
  const s1 = pptx.addSlide();
  const coverIsDark = useCoverBgImg
    ? Boolean(template?.isCoverDark ?? true)
    : useTplColors && template
    ? template.isCoverDark
    : true;
  if (useCoverBgImg && template?.coverBgDataUrl) {
    s1.background = { data: template.coverBgDataUrl };
    // Subtle translucent scrim so title text remains readable over rich corporate cover artwork
    s1.addShape('roundRect', {
      x: 0.65,
      y: 1.75,
      w: 12.0,
      h: 3.1,
      fill: { color: coverIsDark ? DARK : 'FFFFFF', transparency: coverIsDark ? 35 : 22 },
      line: { color: BLUE, pt: 1 },
      rectRadius: 0.12,
    });
  } else {
    s1.background = { color: template?.coverBgColor && useTplColors ? template.coverBgColor : DARK };
    s1.addShape('rect', { x: 0, y: 0, w: 0.22, h: 7.5, fill: { color: BLUE } });
  }
  if (useLogo && template?.logoDataUrl) {
    addLogoIfPresent(s1, 0.42, 0.62);
  }
  s1.addShape('rect', { x: 0.9, y: 2.02, w: 1.4, h: 0.08, fill: { color: ACCENT2 } });
  s1.addText(input.projectTitle || input.name, {
    x: 0.9,
    y: 2.28,
    w: 11.4,
    h: 1.35,
    fontSize: 34,
    bold: true,
    color: coverIsDark ? 'FFFFFF' : DARK,
    fontFace: FONT_MAJOR,
  });
  s1.addText(
    `面向 ${input.customerName}  ·  ${compute.isMultiModel ? `${compute.model.name} 等 ${compute.deployedModels.length} 款混部` : `${compute.model.name} (${compute.precision})`}  ·  ${compute.totalGpuServers} 台 / ${compute.totalGpus} 卡 ${compute.server.gpuModel}`,
    {
      x: 0.9,
      y: 3.85,
      w: 11.4,
      h: 0.58,
      fontSize: 15.5,
      color: coverIsDark ? 'E2E8F0' : SUB,
      fontFace: FONT_MINOR,
    }
  );
  s1.addText(`${BRAND}    |    ${new Date().toLocaleDateString('zh-CN')}`, {
    x: 0.9,
    y: 6.32,
    w: 10,
    h: 0.4,
    fontSize: 13,
    color: coverIsDark ? 'CBD5E1' : SUB,
    fontFace: FONT_MINOR,
  });

  // Slide 2: Executive KPI Dashboard
  const s2 = pptx.addSlide();
  applyContentBg(s2, false);
  addHeader(s2, '方案核心指标总览', `${compute.model.name} · ${compute.server.name}`);
  const kpis = [
    { label: '算力规模', val: `${compute.totalGpuServers} 台 / ${compute.totalGpus} 卡`, sub: `总显存 ${compute.totalVramGB} GB` },
    { label: compute.workload.primaryThroughputLabel, val: compute.workload.primaryThroughputValue, sub: `峰值约 ${compute.peakTotalTps.toLocaleString()} tok/s` },
    { label: compute.workload.dailyCapacityLabel, val: compute.workload.dailyCapacityValue, sub: `年产约 ${compute.annualTokensTrillion} 万亿等效` },
    { label: '最大并发 / 延迟', val: `${compute.maxConcurrencyByVram} 路`, sub: compute.workload.latencyValue },
    { label: '机柜与功耗', val: `${dcInfra.totalRacks} 柜 · ${dcInfra.totalItTypicalPowerKw} kW`, sub: `含PUE(${dcInfra.pue}) ${dcInfra.facilityPowerKw} kW` },
    ...(tco.hasPricing
      ? [
          { label: 'CAPEX 总投资', val: `¥${tco.capexWan.toLocaleString()} 万`, sub: `${tco.depreciationYears}年TCO ¥${tco.totalTcoWan.toLocaleString()} 万` },
          { label: tco.unitCostLabel, val: `¥${tco.selfUnitCostRmb.toFixed(2)}/${tco.unitCostUnit}`, sub: `对标云端 ¥${tco.cloudUnitCostRmb.toFixed(2)} (省${tco.savingsPct}%)` },
        ]
      : [
          { label: '集群调度平台', val: compute.orchestrator.shortName, sub: compute.orchestratorGainSummary },
          { label: '安全边界模式', val: network.security.boundaryLabel, sub: `光模块 ${network.totalTransceivers} 只` },
        ]),
    { label: '组网与存储', val: `${network.totalSwitches} 交换机 · ${storage.totalUsableTB} TB`, sub: `冷启动 ~${storage.modelColdStartSec}s` },
  ];
  kpis.forEach((k, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = 0.5 + col * 3.12;
    const y = 1.15 + row * 2.02;
    s2.addShape('roundRect', { x, y, w: 2.9, h: 1.72, fill: { color: 'FFFFFF' }, line: { color: 'E2E8F0', pt: 1 }, rectRadius: 0.1 });
    s2.addShape('rect', { x, y, w: 2.9, h: 0.08, fill: { color: row === 0 ? BLUE : ACCENT2 } });
    s2.addText(k.label, { x: x + 0.2, y: y + 0.22, w: 2.5, h: 0.28, fontSize: 11.5, color: SUB, fontFace: FONT_MINOR });
    s2.addText(k.val, { x: x + 0.2, y: y + 0.62, w: 2.5, h: 0.5, fontSize: 17.5, bold: true, color: DARK, fontFace: FONT_MAJOR });
    s2.addText(k.sub, { x: x + 0.2, y: y + 1.2, w: 2.5, h: 0.34, fontSize: 9.8, color: '64748B', fontFace: FONT_MINOR });
  });

  s2.addShape('roundRect', { x: 0.5, y: 5.38, w: 12.33, h: 1.42, fill: { color: 'FFFFFF' }, line: { color: BLUE, pt: 1 }, rectRadius: 0.08 });
  s2.addText('架构要点与软件栈', { x: 0.75, y: 5.54, w: 4, h: 0.28, fontSize: 12, bold: true, color: BLUE, fontFace: FONT_MAJOR });
  s2.addText(
    `• 部署模式：${compute.enablePdDisagg ? `PD分离架构（Prefill ${compute.prefillServers}台 / Decode ${compute.decodeServers}台）` : '统一推理服务池'} · 并行策略：${compute.parallelismLabel}\n` +
      `• 计算网络：${network.computePlane.fabricLabel} · ${network.computePlane.topologyLabel} · 安全边界：${network.security.boundaryLabel}\n` +
      `• 推荐软件栈：调度 ${compute.orchestrator.shortName}（${compute.orchestratorGainSummary}） · 引擎 ${compute.server.recommendedSoftware} · 存储 ${storage.softwareStack}`,
    { x: 0.75, y: 5.88, w: 11.8, h: 0.82, fontSize: 10.8, color: DARK, fontFace: FONT_MINOR }
  );
  addFooter(s2, 2);

  let pageNo = 3;

  // Optional Multi-Model Co-Deployment Slide
  if (compute.isMultiModel) {
    const sMm = pptx.addSlide();
    applyContentBg(sMm, true);
    addHeader(
      sMm,
      '同框架多模型混部算力池规划',
      `${compute.deployedModels.length} 款模型协同部署 · ${compute.multiModelMode === 'dedicated_pools' ? '独立算力池隔离' : '分时显存弹性混部'}`
    );
    const mmRows: PptxGenJS.TableRow[] = [
      [
        { text: '模型名称', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
        { text: '模态', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
        { text: '精度', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF', align: 'center' } },
        { text: '分配卡数', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF', align: 'right' } },
        { text: '权重显存', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF', align: 'right' } },
        { text: '并行 / 引擎', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
        { text: '吞吐 / 日产', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
      ],
      ...compute.deployedModels.slice(0, 10).map((dm, i) => {
        const fill = { color: i % 2 === 0 ? 'F8FAFC' : 'FFFFFF' };
        return [
          { text: `${dm.isPrimary ? '[主] ' : ''}${dm.model.name.split('(')[0].trim()}`, options: { fill, bold: dm.isPrimary } },
          { text: dm.modalityLabel, options: { fill } },
          { text: dm.precision, options: { fill, align: 'center' as const } },
          { text: `${dm.allocatedGpus}卡 (${dm.sharePct}%)`, options: { fill, align: 'right' as const } },
          { text: `${dm.weightVramGB} GB`, options: { fill, align: 'right' as const } },
          { text: `${dm.parallelismLabel} · ${dm.engineLabel}`, options: { fill, fontSize: 8.8 } },
          { text: `${dm.primaryThroughputValue} / ${dm.dailyCapacityValue}`, options: { fill, fontSize: 8.8 } },
        ];
      }),
    ];
    sMm.addTable(mmRows, {
      x: 0.45,
      y: 1.05,
      w: 12.43,
      colW: [2.5, 1.35, 0.75, 1.4, 1.15, 2.48, 2.8],
      fontSize: 9.5,
      fontFace: FONT_MINOR,
      border: { pt: 0.5, color: 'CBD5E1' },
      rowH: 0.44,
    });
    addFooter(sMm, pageNo++);
  }

  // Diagram slides helper
  const diagramSlides: { title: string; subtitle: string; el: SVGSVGElement | null; aspect: number }[] = [
    { title: 'Token工厂总体分层逻辑架构图', subtitle: '接入网关 / 推理调度与PD分离 / 算力底座 / 多平面网络 / 分级存储', el: svgRefs.overall, aspect: 1400 / 840 },
    { title: '多平面高速组网拓扑图', subtitle: `${network.computePlane.fabricLabel} · ${network.computePlane.topologyLabel}`, el: svgRefs.network, aspect: 1400 / 820 },
    { title: '服务器机柜 U 位布局与功耗视图', subtitle: `${dcInfra.totalRacks} 柜 · ${input.rackHeightU}U · 限功率 ${input.rackPowerLimitKw} kW`, el: svgRefs.rack, aspect: 1400 / 840 },
    { title: '分级存储架构与数据流视图', subtitle: `推荐软件栈：${storage.softwareStack} · 冷启动约 ${storage.modelColdStartSec}s`, el: svgRefs.storage, aspect: 1400 / 780 },
    { title: '服务器硬件爆炸图与关键点剖析', subtitle: `${compute.server.formFactor} · ${compute.server.name}`, el: svgRefs.exploded ?? null, aspect: 1400 / 840 },
  ];

  for (const ds of diagramSlides) {
    if (!ds.el) continue;
    const pngDataUrl = await svgElementToPngDataUrl(ds.el, 2.0, '#FFFFFF');
    const slide = pptx.addSlide();
    applyContentBg(slide, true);
    addHeader(slide, ds.title, ds.subtitle);
    const maxW = 12.4;
    const maxH = 6.0;
    let imgW = maxW;
    let imgH = imgW / ds.aspect;
    if (imgH > maxH) {
      imgH = maxH;
      imgW = imgH * ds.aspect;
    }
    slide.addImage({
      data: pngDataUrl,
      x: (13.333 - imgW) / 2,
      y: 0.94 + (maxH - imgH) / 2,
      w: imgW,
      h: imgH,
    });
    addFooter(slide, pageNo++);
  }

  // BOM Table Slides (auto-paginated so no BOM items are ever truncated)
  const bomPageSize = tco.hasPricing ? 12 : 13;
  const bomChunks: typeof bom[] = [];
  for (let offset = 0; offset < bom.length; offset += bomPageSize) {
    bomChunks.push(bom.slice(offset, offset + bomPageSize));
  }
  if (bomChunks.length === 0) {
    bomChunks.push([]);
  }
  const totalBomPages = bomChunks.length;

  bomChunks.forEach((chunk, chunkIdx) => {
    const isLastBomPage = chunkIdx === totalBomPages - 1;
    const pageSuffix = totalBomPages > 1 ? `（${chunkIdx + 1}/${totalBomPages}）` : '';
    const sBom = pptx.addSlide();
    applyContentBg(sBom, true);
    addHeader(
      sBom,
      `${tco.hasPricing ? '硬件与软件 BOM 清单与投资估算' : '硬件与软件 BOM 配置清单'}${pageSuffix}`,
      tco.hasPricing
        ? `共 ${bom.length} 项物料 · CAPEX 合计：¥${tco.capexWan.toLocaleString()} 万元`
        : `共 ${bom.length} 项物料 · 纯技术配置清单（未填写报价）`
    );
    const tableRows: PptxGenJS.TableRow[] = tco.hasPricing
      ? [
          [
            { text: '类别', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
            { text: '设备 / 软件名称', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
            { text: '参考规格', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
            { text: '数量', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF', align: 'right' } },
            { text: '单价(万)', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF', align: 'right' } },
            { text: '小计(万)', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF', align: 'right' } },
          ],
          ...chunk.map((b, i) => {
            const fill = { color: i % 2 === 0 ? 'F8FAFC' : 'FFFFFF' };
            return [
              { text: b.categoryLabel, options: { fill } },
              { text: b.name, options: { fill } },
              { text: b.spec, options: { fill, fontSize: 9 } },
              { text: `${b.quantity} ${b.unit}`, options: { fill, align: 'right' as const } },
              { text: b.unitPriceWan !== null ? String(b.unitPriceWan) : '未填', options: { fill, align: 'right' as const } },
              { text: b.subtotalWan !== null ? String(b.subtotalWan) : '未填', options: { fill, bold: true, align: 'right' as const } },
            ];
          }),
          ...(isLastBomPage
            ? [
                [
                  { text: '合计', options: { bold: true, fill: { color: 'EFF6FF' }, color: BLUE } },
                  { text: 'CAPEX 总投资估算', options: { bold: true, fill: { color: 'EFF6FF' }, color: BLUE } },
                  { text: '', options: { fill: { color: 'EFF6FF' } } },
                  { text: '', options: { fill: { color: 'EFF6FF' } } },
                  { text: '', options: { fill: { color: 'EFF6FF' } } },
                  { text: `¥${tco.capexWan.toLocaleString()} 万`, options: { bold: true, fill: { color: 'EFF6FF' }, color: BLUE, align: 'right' as const } },
                ],
              ]
            : []),
        ]
      : [
          [
            { text: '类别', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
            { text: '设备 / 软件名称', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
            { text: '参考规格', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
            { text: '数量', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF', align: 'right' } },
            { text: '备注', options: { bold: true, fill: { color: DARK }, color: 'FFFFFF' } },
          ],
          ...chunk.map((b, i) => {
            const fill = { color: i % 2 === 0 ? 'F8FAFC' : 'FFFFFF' };
            return [
              { text: b.categoryLabel, options: { fill } },
              { text: b.name, options: { fill } },
              { text: b.spec, options: { fill, fontSize: 9 } },
              { text: `${b.quantity} ${b.unit}`, options: { fill, align: 'right' as const } },
              { text: b.remarks, options: { fill, fontSize: 8.5 } },
            ];
          }),
        ];
    sBom.addTable(tableRows, {
      x: 0.45,
      y: 1.02,
      w: 12.43,
      colW: tco.hasPricing ? [1.35, 3.2, 4.18, 1.1, 1.2, 1.4] : [1.4, 3.3, 4.13, 1.1, 2.5],
      fontSize: 9.5,
      fontFace: FONT_MINOR,
      border: { pt: 0.5, color: 'CBD5E1' },
      rowH: 0.36,
    });
    addFooter(sBom, pageNo++);
  });

  // DC Infra, TCO & Diagnostics Slide
  const sDiag = pptx.addSlide();
  applyContentBg(sDiag, false);
  addHeader(
    sDiag,
    tco.hasPricing ? '机房基础设施、TCO 与合规诊断' : '机房基础设施与合规诊断',
    tco.hasPricing ? `折旧周期 ${tco.depreciationYears} 年 · 电价 ¥${input.electricityPriceRmb}/kWh` : `PUE ${dcInfra.pue} · ${dcInfra.totalRacks} 机柜`
  );
  sDiag.addShape('roundRect', { x: 0.45, y: 1.08, w: tco.hasPricing ? 6.0 : 12.4, h: 2.6, fill: { color: 'FFFFFF' }, line: { color: 'E2E8F0', pt: 1 }, rectRadius: 0.08 });
  sDiag.addText('机房资源需求', { x: 0.7, y: 1.26, w: 4, h: 0.3, fontSize: 13, bold: true, color: DARK, fontFace: FONT_MAJOR });
  sDiag.addText(
    `• 机柜总数：${dcInfra.totalRacks} 柜（${input.rackHeightU}U，预估占地 ${dcInfra.estimatedAreaSqm} m²）\n` +
      `• IT 典型 / 峰值功耗：${dcInfra.totalItTypicalPowerKw} / ${dcInfra.totalItMaxPowerKw} kW\n` +
      `• 含 PUE(${dcInfra.pue}) 总配电：${dcInfra.facilityPowerKw} kW · 建议 UPS ≥ ${dcInfra.upsCapacityKva} kVA\n` +
      `• 制冷需求：${dcInfra.coolingLoadKw} kW（${dcInfra.coolingLoadRT} RT）\n` +
      `• 设备总重：${(dcInfra.totalWeightKg / 1000).toFixed(2)} 吨（均载约 ${dcInfra.avgFloorLoadKgPerSqm} kg/m²）`,
    { x: 0.7, y: 1.66, w: tco.hasPricing ? 5.5 : 11.8, h: 1.85, fontSize: 11.5, color: SUB, lineSpacingMultiple: 1.45, fontFace: FONT_MINOR }
  );

  if (tco.hasPricing) {
    sDiag.addShape('roundRect', { x: 6.85, y: 1.08, w: 6.0, h: 2.6, fill: { color: 'FFFFFF' }, line: { color: 'E2E8F0', pt: 1 }, rectRadius: 0.08 });
    sDiag.addText('TCO 与 Token 成本测算', { x: 7.1, y: 1.26, w: 4, h: 0.3, fontSize: 13, bold: true, color: DARK, fontFace: FONT_MAJOR });
    sDiag.addText(
      `• CAPEX 总投资：¥${tco.capexWan.toLocaleString()} 万元（硬件 ¥${tco.hardwareCapexWan}万 / 软件 ¥${tco.softwareCapexWan}万）\n` +
        `• 年电费 + 维保 OPEX：¥${tco.annualOpexWan} 万元/年（电费 ¥${tco.annualPowerOpexWan}万）\n` +
        `• ${tco.depreciationYears}年 TCO 总成本：¥${tco.totalTcoWan.toLocaleString()} 万元（月均 ¥${tco.monthlyTotalCostWan}万）\n` +
        `• 自建单百万 Token 成本：¥${tco.costPerMillionTokensRmb.toFixed(2)} / M Tokens\n` +
        `• 对比云端 API (¥${tco.cloudCostPerMillionTokensRmb.toFixed(2)}/M)：省 ${tco.savingsPct}%`,
      { x: 7.1, y: 1.66, w: 5.5, h: 1.85, fontSize: 11.5, color: SUB, lineSpacingMultiple: 1.45, fontFace: FONT_MINOR }
    );
  }

  sDiag.addShape('roundRect', { x: 0.45, y: 3.92, w: 12.4, h: 2.9, fill: { color: 'FFFFFF' }, line: { color: 'E2E8F0', pt: 1 }, rectRadius: 0.08 });
  sDiag.addText('架构合理性诊断结论', { x: 0.7, y: 4.12, w: 5, h: 0.3, fontSize: 13, bold: true, color: DARK, fontFace: FONT_MAJOR });
  const diagText = diagnostics
    .slice(0, 7)
    .map((d) => `${d.level === 'pass' ? '✔' : d.level === 'warn' ? '▲' : '✖'} [${d.category}] ${d.title} — ${d.detail}`)
    .join('\n');
  sDiag.addText(diagText, { x: 0.7, y: 4.52, w: 11.9, h: 2.15, fontSize: 10.5, color: SUB, lineSpacingMultiple: 1.45, fontFace: FONT_MINOR });
  addFooter(sDiag, pageNo++);

  // Closing Slide (matches uploaded template or built-in theme)
  const sEnd = pptx.addSlide();
  if (useCoverBgImg && template?.coverBgDataUrl) {
    sEnd.background = { data: template.coverBgDataUrl };
  } else {
    sEnd.background = { color: template?.coverBgColor && useTplColors ? template.coverBgColor : DARK };
    sEnd.addShape('rect', { x: 0, y: 0, w: 0.22, h: 7.5, fill: { color: BLUE } });
  }
  if (useLogo && template?.logoDataUrl) {
    addLogoIfPresent(sEnd, 0.42, 0.62);
  }
  sEnd.addText('感谢聆听 · 期待合作', {
    x: 0.85,
    y: 2.75,
    w: 11.6,
    h: 0.9,
    fontSize: 34,
    bold: true,
    align: 'center',
    color: coverIsDark ? 'FFFFFF' : DARK,
    fontFace: FONT_MAJOR,
  });
  sEnd.addText(`${BRAND}  ·  ${input.customerName} 专属 AI Token 工厂方案`, {
    x: 0.85,
    y: 3.8,
    w: 11.6,
    h: 0.45,
    fontSize: 14,
    align: 'center',
    color: coverIsDark ? 'CBD5E1' : SUB,
    fontFace: FONT_MINOR,
  });

  const fileName = `${safeFileName(input.name)}_Token工厂架构方案.pptx`;
  await pptx.writeFile({ fileName });
  return fileName;
}
