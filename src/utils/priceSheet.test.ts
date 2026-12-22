import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES, createInputFromTemplate } from '../data/templates';
import { calculateSolution, getDefaultCatalog } from '../engine/calculator';
import { buildPriceSheetTemplateRows, parsePriceSheetBuffer } from './priceSheet';

describe('Price sheet template & batch parser', () => {
  it('includes cluster software per-node row and catalog servers in template rows', () => {
    const catalog = getDefaultCatalog();
    const input = createInputFromTemplate(BUILTIN_TEMPLATES[0]);
    const sol = calculateSolution(input, catalog, { 'sw-cluster-node': 2.5 });
    const rows = buildPriceSheetTemplateRows(sol, catalog, { 'sw-cluster-node': 2.5 });

    expect(rows[0].key).toBe('sw-cluster-node');
    expect(rows[0].unit).toBe('节点');
    expect(rows[0].unitPriceWan).toBe(2.5);
    expect(rows.some((r) => r.key === 'srv-nv-8xrtxpro6000-pcie')).toBe(true);
    expect(rows.some((r) => r.key === 'srv-nv-8xrtx5090-pcie')).toBe(true);
  });

  it('parses uploaded xlsx buffer by key & name while ignoring blank cells', () => {
    const catalog = getDefaultCatalog();
    const input = createInputFromTemplate(BUILTIN_TEMPLATES[0]);
    const sol = calculateSolution(input, catalog);

    const aoa: (string | number)[][] = [
      ['物料编码(Key)', '类别', '设备/软件名称', '规格说明', '计价单位', '单价(万元)'],
      ['sw-cluster-node', '软件与调度', '推理集群调度软件（按节点计价）', '', '节点', 3.2],
      ['srv-nv-8xrtxpro6000-pcie', '算力服务器', '', '', '台', 85],
      ['', '算力服务器', catalog.servers.find((s) => s.id === 'nv-8xrtx5090-pcie')!.name, '', '台', '¥34万'],
      ['infra-racks', '机柜与配套', '标准机柜', '', '套', ''],
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '价格表');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const parsed = parsePriceSheetBuffer(out, catalog, sol.bom);
    expect(parsed.matchedCount).toBe(3);
    expect(parsed.skippedCount).toBe(1);
    expect(parsed.prices['sw-cluster-node']).toBe(3.2);
    expect(parsed.prices['srv-nv-8xrtxpro6000-pcie']).toBe(85);
    expect(parsed.prices['srv-nv-8xrtx5090-pcie']).toBe(34);
    expect(parsed.prices['infra-racks']).toBeUndefined();
  });
});
