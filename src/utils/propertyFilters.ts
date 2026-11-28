import { Property } from '../types';

export interface FilterOptionItem {
  value: string;
  count: number;
  isExisting: boolean;
}

export interface ExtractedFilterOptions {
  societies: FilterOptionItem[];
  blocks: FilterOptionItem[];
  marlas: FilterOptionItem[];
  files: FilterOptionItem[];
  installments: FilterOptionItem[];
}

export interface PropertyMultiFilterCriteria {
  propertyTypeFilter?: 'All' | 'House' | 'Plot';
  statusFilter?: string;
  selectedSocieties?: string[];
  societySearchText?: string;
  selectedBlocks?: string[];
  blockSearchText?: string;
  selectedMarlas?: string[];
  marlaSearchText?: string;
  selectedFiles?: string[];
  fileSearchText?: string;
  selectedInstallments?: string[];
  installmentSearchText?: string;
  townQuery?: string;
  phaseQuery?: string;
  plotNumberQuery?: string;
  searchQuery?: string;
  minPrice?: number | '';
  maxPrice?: number | '';
}

export const FILE_TYPE_OPTIONS = [
  'Open File',
  'Affidavit File',
  'Allocation File',
  'Transfer File',
  'Balloted File',
  'Possession File',
] as const;

export const FILE_FILTER_SPECIAL_OPTIONS = [
  'Any File',
  ...FILE_TYPE_OPTIONS,
  'On-Ground / No File',
] as const;

export const INSTALLMENT_PLAN_OPTIONS = [
  'Cash / Lump Sum',
  'On Installments',
  'Monthly Installments',
  'Quarterly Installments',
  'Half-Yearly Installments',
  'Yearly Installments',
] as const;

export const INSTALLMENT_FILTER_OPTIONS = [
  'Any Installment Plan',
  'On Installments',
  'Monthly Installments',
  'Quarterly Installments',
  'Half-Yearly Installments',
  'Yearly Installments',
  'Cash / Lump Sum',
] as const;

const PRESET_MARLA_SIZES = [
  '3 Marla',
  '5 Marla',
  '7 Marla',
  '8 Marla',
  '10 Marla',
  '12 Marla',
  '1 Kanal',
  '2 Kanal',
  '4 Marla Commercial',
  '8 Marla Commercial',
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeText(val?: string | null): string {
  return String(val || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeBlockCode(val?: string | null): string {
  return normalizeText(val).replace(/^block\s+/i, '');
}

function parseMarlaNumeric(sizeStr?: string | null): number | null {
  const lower = normalizeText(sizeStr);
  if (!lower) return null;
  const kanalMatch = lower.match(/^([\d.]+)\s*kanal(?:\b|$)/);
  if (kanalMatch) {
    const n = parseFloat(kanalMatch[1]);
    return Number.isFinite(n) ? n * 20 : null;
  }
  const marlaMatch = lower.match(/^([\d.]+)\s*marla(?:\b|$)/);
  if (marlaMatch) {
    const n = parseFloat(marlaMatch[1]);
    return Number.isFinite(n) ? n : null;
  }
  if (/^[\d.]+$/.test(lower)) {
    const n = parseFloat(lower);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function hasWordBoundaryMatch(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  const regex = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(needle)}(?:[^a-z0-9]|$)`, 'i');
  return regex.test(haystack);
}

export function extractFilterOptions(properties: Property[]): ExtractedFilterOptions {
  const buildFromCounts = (
    countsMap: Map<string, { label: string; count: number }>,
    presets: readonly string[] = [],
    preservePresetOrder: boolean = false
  ): FilterOptionItem[] => {
    const items: FilterOptionItem[] = [];
    const seen = new Set<string>();

    if (preservePresetOrder) {
      for (const preset of presets) {
        const key = normalizeText(preset);
        const found = countsMap.get(key);
        items.push({
          value: found ? found.label : preset,
          count: found ? found.count : 0,
          isExisting: Boolean(found && found.count > 0),
        });
        seen.add(key);
      }
      for (const [key, entry] of countsMap.entries()) {
        if (!seen.has(key)) {
          items.push({ value: entry.label, count: entry.count, isExisting: true });
        }
      }
      return items;
    }

    const existingItems = Array.from(countsMap.values())
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, undefined, { numeric: true }))
      .map((entry) => {
        seen.add(normalizeText(entry.label));
        return { value: entry.label, count: entry.count, isExisting: true };
      });

    const presetItems: FilterOptionItem[] = [];
    for (const preset of presets) {
      const key = normalizeText(preset);
      if (!seen.has(key)) {
        seen.add(key);
        presetItems.push({ value: preset, count: 0, isExisting: false });
      }
    }

    return [...existingItems, ...presetItems];
  };

  const socCounts = new Map<string, { label: string; count: number }>();
  const blockCounts = new Map<string, { label: string; count: number }>();
  const marlaCounts = new Map<string, { label: string; count: number }>();
  const fileCounts = new Map<string, { label: string; count: number }>();
  const instCounts = new Map<string, { label: string; count: number }>();

  const addCount = (map: Map<string, { label: string; count: number }>, raw?: string | null) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const key = normalizeText(clean);
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { label: clean, count: 1 });
    }
  };

  for (const p of properties) {
    addCount(socCounts, p.society);
    addCount(blockCounts, p.block);
    addCount(marlaCounts, p.plot_size);
    if (p.file_type) addCount(fileCounts, p.file_type);
    if (p.installment_plan) addCount(instCounts, p.installment_plan);
  }

  // Compute accurate counts for Files & Installments special options too
  const filePresetItems: FilterOptionItem[] = FILE_FILTER_SPECIAL_OPTIONS.map((opt) => ({
    value: opt,
    count: properties.filter((p) => matchesSingleFileOption(p, opt)).length,
    isExisting: properties.some((p) => matchesSingleFileOption(p, opt)),
  }));
  const seenFileKeys = new Set(filePresetItems.map((i) => normalizeText(i.value)));
  for (const [key, entry] of fileCounts.entries()) {
    if (!seenFileKeys.has(key)) {
      filePresetItems.push({ value: entry.label, count: entry.count, isExisting: true });
    }
  }

  const instPresetItems: FilterOptionItem[] = INSTALLMENT_FILTER_OPTIONS.map((opt) => ({
    value: opt,
    count: properties.filter((p) => matchesSingleInstallmentOption(p, opt)).length,
    isExisting: properties.some((p) => matchesSingleInstallmentOption(p, opt)),
  }));
  const seenInstKeys = new Set(instPresetItems.map((i) => normalizeText(i.value)));
  for (const [key, entry] of instCounts.entries()) {
    if (!seenInstKeys.has(key)) {
      instPresetItems.push({ value: entry.label, count: entry.count, isExisting: true });
    }
  }

  return {
    societies: buildFromCounts(socCounts),
    blocks: buildFromCounts(blockCounts),
    marlas: buildFromCounts(marlaCounts, PRESET_MARLA_SIZES),
    files: filePresetItems,
    installments: instPresetItems,
  };
}

export function matchesSingleSocietyOption(p: Property, selected: string): boolean {
  const pSoc = normalizeText(p.society);
  const sel = normalizeText(selected);
  if (!sel) return true;
  if (!pSoc) return false;
  return pSoc === sel || hasWordBoundaryMatch(pSoc, sel);
}

export function matchesSingleBlockOption(p: Property, selected: string): boolean {
  const pBlock = normalizeText(p.block);
  const sel = normalizeText(selected);
  if (!sel) return true;
  if (!pBlock) return false;
  if (pBlock === sel) return true;
  const pCode = normalizeBlockCode(p.block);
  const selCode = normalizeBlockCode(selected);
  if (pCode && selCode && pCode === selCode) return true;
  return hasWordBoundaryMatch(pBlock, sel);
}

export function matchesSingleMarlaOption(p: Property, selected: string): boolean {
  const pSize = normalizeText(p.plot_size);
  const sel = normalizeText(selected);
  if (!sel) return true;

  if (pSize === sel) return true;
  if (pSize && hasWordBoundaryMatch(pSize, sel)) return true;

  // Check exact numeric marla equivalency when selection is standard e.g. "5 Marla" or "1 Kanal"
  const selMarla = parseMarlaNumeric(selected);
  if (selMarla !== null && !sel.includes('commercial')) {
    const pSizeMarla = parseMarlaNumeric(p.plot_size);
    if (pSizeMarla !== null && pSizeMarla === selMarla && !pSize.includes('commercial')) {
      return true;
    }
    if (typeof p.marla_count === 'number' && p.marla_count === selMarla && !pSize.includes('commercial')) {
      return true;
    }
  }

  return false;
}

export function matchesSingleFileOption(p: Property, selected: string): boolean {
  const sel = normalizeText(selected);
  if (!sel) return true;

  const pFile = normalizeText(p.file_type);
  const combinedText = normalizeText(
    `${p.file_type || ''} ${p.plot_size || ''} ${p.plot_number || ''} ${p.notes || ''} ${p.description || ''}`
  );

  const hasExplicitFile = Boolean(pFile && pFile !== 'none' && pFile !== 'on-ground / no file');
  const hasImplicitFile =
    /\bfile\b/i.test(combinedText) ||
    /\baffidavit\b/i.test(combinedText) ||
    /\ballocation\b/i.test(combinedText) ||
    /\bopen file\b/i.test(combinedText);

  if (sel === 'any file') {
    return hasExplicitFile || hasImplicitFile;
  }

  if (sel === 'on-ground / no file') {
    return !hasExplicitFile && !hasImplicitFile;
  }

  if (pFile && (pFile === sel || hasWordBoundaryMatch(pFile, sel))) {
    return true;
  }

  const baseKeyword = sel.replace(/\s+file$/i, '').trim();
  if (hasWordBoundaryMatch(combinedText, sel)) return true;
  if (baseKeyword && baseKeyword.length >= 4 && hasWordBoundaryMatch(combinedText, baseKeyword)) {
    return true;
  }

  return false;
}

export function matchesSingleInstallmentOption(p: Property, selected: string): boolean {
  const sel = normalizeText(selected);
  if (!sel) return true;

  const pInst = normalizeText(p.installment_plan);
  const combinedText = normalizeText(
    `${p.installment_plan || ''} ${p.notes || ''} ${p.description || ''}`
  );

  const isCashPlan = pInst === 'cash / lump sum';
  const hasInstallmentPlan =
    (Boolean(pInst) && !isCashPlan) ||
    /\binstallment/i.test(combinedText) ||
    /\bqist\b/i.test(combinedText) ||
    /\bdown payment\b/i.test(combinedText);

  if (sel === 'any installment plan' || sel === 'on installments') {
    return hasInstallmentPlan;
  }

  if (sel === 'cash / lump sum') {
    if (isCashPlan) return true;
    if (hasInstallmentPlan) return false;
    return !pInst || /\bcash\b|\blump sum\b|\bfull payment\b/i.test(combinedText);
  }

  if (pInst && (pInst === sel || hasWordBoundaryMatch(pInst, sel))) {
    return true;
  }

  const baseKeyword = sel.replace(/\s+installments?$/i, '').trim();
  if (hasWordBoundaryMatch(combinedText, sel)) return true;
  if (baseKeyword && baseKeyword.length >= 4 && hasWordBoundaryMatch(combinedText, baseKeyword)) {
    return true;
  }

  return false;
}

export function filterProperties(
  properties: Property[],
  criteria: PropertyMultiFilterCriteria
): Property[] {
  const {
    propertyTypeFilter = 'All',
    statusFilter = 'All',
    selectedSocieties = [],
    societySearchText = '',
    selectedBlocks = [],
    blockSearchText = '',
    selectedMarlas = [],
    marlaSearchText = '',
    selectedFiles = [],
    fileSearchText = '',
    selectedInstallments = [],
    installmentSearchText = '',
    townQuery = '',
    phaseQuery = '',
    plotNumberQuery = '',
    searchQuery = '',
    minPrice = '',
    maxPrice = '',
  } = criteria;

  const seenIds = new Set<string>();
  const cleanTown = normalizeText(townQuery);
  const cleanPhase = normalizeText(phaseQuery);
  const cleanPlotNum = normalizeText(plotNumberQuery);
  const cleanGeneralSearch = normalizeText(searchQuery);

  const cleanSocText = normalizeText(societySearchText);
  const cleanBlkText = normalizeText(blockSearchText);
  const cleanMarlaText = normalizeText(marlaSearchText);
  const cleanFileText = normalizeText(fileSearchText);
  const cleanInstText = normalizeText(installmentSearchText);

  const filtered: Property[] = [];

  for (const p of properties) {
    if (seenIds.has(p.property_id)) continue;
    seenIds.add(p.property_id);

    // 1. Property Type (House / Plot / All)
    if (propertyTypeFilter === 'House' && p.property_type !== 'House') continue;
    if (propertyTypeFilter === 'Plot' && p.property_type !== 'Plot') continue;

    // 2. Status filter
    if (statusFilter !== 'All' && p.status !== statusFilter) continue;

    // 3. Price Range filter
    if (minPrice !== '' && Number(minPrice) > 0 && p.price < Number(minPrice)) continue;
    if (maxPrice !== '' && Number(maxPrice) > 0 && p.price > Number(maxPrice)) continue;

    // 4. Multiple Societies filter (OR within Societies)
    if (selectedSocieties.length > 0 || cleanSocText) {
      const matchesSelected = selectedSocieties.some((s) => matchesSingleSocietyOption(p, s));
      const matchesTyped = cleanSocText ? normalizeText(p.society).includes(cleanSocText) : false;
      if (!matchesSelected && !matchesTyped) continue;
    }

    // 5. Multiple Blocks filter (OR within Blocks)
    if (selectedBlocks.length > 0 || cleanBlkText) {
      const matchesSelected = selectedBlocks.some((b) => matchesSingleBlockOption(p, b));
      const matchesTyped = cleanBlkText ? normalizeText(p.block).includes(cleanBlkText) : false;
      if (!matchesSelected && !matchesTyped) continue;
    }

    // 6. Multiple Marla filter (OR within Marla)
    if (selectedMarlas.length > 0 || cleanMarlaText) {
      const matchesSelected = selectedMarlas.some((m) => matchesSingleMarlaOption(p, m));
      const matchesTyped = cleanMarlaText
        ? normalizeText(p.plot_size).includes(cleanMarlaText) ||
          (typeof p.marla_count === 'number' && String(p.marla_count) === cleanMarlaText)
        : false;
      if (!matchesSelected && !matchesTyped) continue;
    }

    // 7. Multiple Files filter (OR within Files)
    if (selectedFiles.length > 0 || cleanFileText) {
      const matchesSelected = selectedFiles.some((f) => matchesSingleFileOption(p, f));
      const matchesTyped = cleanFileText
        ? normalizeText(`${p.file_type || ''} ${p.notes || ''} ${p.description || ''}`).includes(cleanFileText)
        : false;
      if (!matchesSelected && !matchesTyped) continue;
    }

    // 8. Multiple Installments filter (OR within Installments)
    if (selectedInstallments.length > 0 || cleanInstText) {
      const matchesSelected = selectedInstallments.some((inst) => matchesSingleInstallmentOption(p, inst));
      const matchesTyped = cleanInstText
        ? normalizeText(`${p.installment_plan || ''} ${p.notes || ''} ${p.description || ''}`).includes(cleanInstText)
        : false;
      if (!matchesSelected && !matchesTyped) continue;
    }

    // 9. Phase, Town, Plot Number
    if (cleanTown && !normalizeText(p.town).includes(cleanTown)) continue;
    if (cleanPhase && !normalizeText(p.phase).includes(cleanPhase)) continue;
    if (cleanPlotNum && !normalizeText(p.plot_number).includes(cleanPlotNum)) continue;

    // 10. General search query
    if (cleanGeneralSearch) {
      const haystack = normalizeText(
        [
          p.society,
          p.plot_number,
          p.block,
          p.phase,
          p.town,
          p.plot_size,
          p.status,
          p.property_type || '',
          p.file_type || '',
          p.installment_plan || '',
          p.notes,
          p.description || '',
        ].join(' ')
      );
      if (!haystack.includes(cleanGeneralSearch)) continue;
    }

    filtered.push(p);
  }

  return filtered;
}
