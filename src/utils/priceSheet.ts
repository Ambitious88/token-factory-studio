import * as XLSX from 'xlsx';
import type { BomItem, CalculatedSolution } from '../types';
import type { CatalogData } from '../engine/calculator';

export interface PriceSheetRow {
  key: string;
  categoryLabel: string;
  name: string;
  spec: string;
  unit: string;
  unitPriceWan: number | '';
}

export interface ParsedPriceSheetResult {
  prices: Record<string, number>;
  matchedCount: number;
  skippedCount: number;
  warnings: string[];
}

export function buildPriceSheetTemplateRows(
  solution: CalculatedSolution,
  catalog: CatalogData,
  mergedPrices: Record<string, number>
): PriceSheetRow[] {
  const rows: PriceSheetRow[] = [];
  const seenKeys = new Set<string>();

  const push = (key: string, categoryLabel: string, name: string, spec: string, unit: string) => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    const cur = mergedPrices[key];
    rows.push({
      key,
      categoryLabel,
      name,
      spec,
      unit,
      unitPriceWan: Number.isFinite(cur) ? cur : '',
    });
  };

  // 1. Always put Cluster Software (per GPU compute node) at the top
  push(
    'sw-cluster-node',
    '软件与调度',
    '推理集群调度软件（按节点计价）',
    '适用于 GPUStack / NVIDIA Dynamo / SGLang+Mooncake / MindIE Motor 等',
    '节点'
  );

  // 2. All items from the current solution BOM
  for (const item of solution.bom) {
    push(item.key, item.categoryLabel, item.name, item.spec, item.unit);
  }

  // 3. Remaining catalog servers so multi-chip Wizard Step 2 comparisons can also be priced
  for (const srv of catalog.servers) {
    push(
      `srv-${srv.id}`,
      '算力服务器',
      srv.name,
      `${srv.gpuCount}×${srv.gpuModel} | ${srv.unitHeightU}U | ${srv.typicalPowerKw}kW`,
      '台'
    );
  }

  return rows;
}

export function downloadPriceSheetTemplate(
  solution: CalculatedSolution,
  catalog: CatalogData,
  mergedPrices: Record<string, number>
): string {
  const rows = buildPriceSheetTemplateRows(solution, catalog, mergedPrices);
  const aoa: (string | number)[][] = [
    ['物料编码(Key)', '类别', '设备/软件名称', '规格说明', '计价单位', '单价(万元)'],
    ...rows.map((r) => [r.key, r.categoryLabel, r.name, r.spec, r.unit, r.unitPriceWan]),
  ];

  const guideAoa: string[][] = [
    ['填写说明', ''],
    ['1. 物料编码(Key)', '请勿修改此列，系统优先按 Key 精确匹配导入。'],
    ['2. 单价(万元)', '单位为「万元人民币」。留空的行表示暂不报价，系统不会显示价格。'],
    ['3. 软件集群计价', 'Key 为 sw-cluster-node 的行按 GPU/NPU 计算节点数量计费（万元/节点）。'],
    ['4. 批量导入', '支持 .xlsx / .xls / .csv 格式；保存后在软件内点击「批量上传价格表」即可自动匹配导入。'],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 36 }, { wch: 42 }, { wch: 10 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws, '价格表');

  const wsGuide = XLSX.utils.aoa_to_sheet(guideAoa);
  wsGuide['!cols'] = [{ wch: 20 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, '填写说明');

  const fileName = 'TokenFactory_价格表模板.xlsx';
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function parsePriceSheetBuffer(
  buffer: ArrayBuffer,
  catalog: CatalogData,
  currentBom: BomItem[]
): ParsedPriceSheetResult {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return { prices: {}, matchedCount: 0, skippedCount: 0, warnings: ['未找到可读取的工作表。'] };
  }

  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<(string | number | undefined)[]>(ws, { header: 1, defval: '' });
  if (rawRows.length < 2) {
    return { prices: {}, matchedCount: 0, skippedCount: 0, warnings: ['表格内容为空或缺少数据行。'] };
  }

  // Locate columns by header text (flexible matching)
  const header = rawRows[0].map((c) => String(c ?? '').trim().toLowerCase());
  const keyIdx = header.findIndex((h) => h.includes('key') || h.includes('编码') || h.includes('物料代码'));
  const nameIdx = header.findIndex((h) => h.includes('名称') || h.includes('name') || h.includes('设备'));
  const priceIdx = header.findIndex(
    (h) => h.includes('单价') || h.includes('价格') || h.includes('price') || h.includes('报价')
  );

  if (priceIdx === -1) {
    return {
      prices: {},
      matchedCount: 0,
      skippedCount: 0,
      warnings: ['未识别到「单价 / 价格」列，请使用标准模板或确保表头包含“单价(万元)”。'],
    };
  }

  // Build lookup maps
  const knownKeys = new Set<string>(['sw-cluster-node']);
  const nameToKey = new Map<string, string>();
  const register = (key: string, name: string) => {
    knownKeys.add(key);
    const norm = name.trim().toLowerCase();
    if (norm) nameToKey.set(norm, key);
  };

  register('sw-cluster-node', '推理集群调度软件（按节点计价）');
  for (const item of currentBom) register(item.key, item.name);
  for (const srv of catalog.servers) register(`srv-${srv.id}`, srv.name);
  for (const sw of catalog.switches) register(sw.id, sw.name);
  for (const st of catalog.storages) register(`st-${st.id}`, st.name);

  const prices: Record<string, number> = {};
  const warnings: string[] = [];
  let matchedCount = 0;
  let skippedCount = 0;

  for (let i = 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!row || row.length === 0) continue;

    const rawPrice = row[priceIdx];
    const priceText = String(rawPrice ?? '').trim().replace(/[¥￥,，万]/g, '');
    if (!priceText) {
      skippedCount += 1;
      continue;
    }
    const priceNum = Number(priceText);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      warnings.push(`第 ${i + 1} 行单价无效（「${rawPrice}」），已跳过。`);
      skippedCount += 1;
      continue;
    }

    const rawKey = keyIdx >= 0 ? String(row[keyIdx] ?? '').trim() : '';
    const rawName = nameIdx >= 0 ? String(row[nameIdx] ?? '').trim() : '';

    let resolvedKey: string | null = null;
    if (rawKey) {
      if (knownKeys.has(rawKey) || rawKey.startsWith('srv-') || rawKey.startsWith('sw-') || rawKey.startsWith('st-') || rawKey.startsWith('sec-') || rawKey.startsWith('opt-') || rawKey.startsWith('cbl-') || rawKey === 'mgmt-nodes' || rawKey === 'infra-racks') {
        resolvedKey = rawKey;
      }
    }
    if (!resolvedKey && rawName) {
      const normName = rawName.toLowerCase();
      if (nameToKey.has(normName)) {
        resolvedKey = nameToKey.get(normName)!;
      } else if (normName.includes('集群调度软件') || normName.includes('软件集群') || normName === '软件') {
        resolvedKey = 'sw-cluster-node';
      } else {
        for (const [knownName, k] of nameToKey.entries()) {
          if (knownName.includes(normName) || normName.includes(knownName)) {
            resolvedKey = k;
            break;
          }
        }
      }
    }

    if (!resolvedKey) {
      warnings.push(`第 ${i + 1} 行未能匹配到物料（Key:「${rawKey || '-'}」名称:「${rawName || '-'}」），已跳过。`);
      skippedCount += 1;
      continue;
    }

    prices[resolvedKey] = Math.round(priceNum * 1000) / 1000;
    matchedCount += 1;
  }

  return { prices, matchedCount, skippedCount, warnings };
}

export async function parsePriceSheetFile(
  file: File,
  catalog: CatalogData,
  currentBom: BomItem[]
): Promise<ParsedPriceSheetResult> {
  const buf = await file.arrayBuffer();
  return parsePriceSheetBuffer(buf, catalog, currentBom);
}
