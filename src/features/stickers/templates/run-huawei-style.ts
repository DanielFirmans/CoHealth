/**
 * 4 Huawei Health–inspired workout share templates rebranded for CoHealth (`CoHealth` mark + HD Ring):
 * 1. `run.hwroute.story`   - Centered Route + 4-column bottom stats bar
 * 2. `run.hwbig.story`     - Big Stacked Numerals top-left + Mini Route bottom-right (3–4 flexible stats)
 * 3. `run.hwcompact.story` - Compact Stats bottom-left + Mini Route bottom-right (ideal over Photo/Video)
 * 4. `run.hwstack.story`   - Centered Accent Route + Vertical Centered Stack (3–4 flexible stats)
 *
 * All 4 use transparent canvas (`background: { kind: 'transparent' }`) so StickerSheet can layer them over
 * AMOLED Black, Transparent PNG, Custom Photo, or Custom Video (with MP4 export).
 */
import { all, has, is, lacks, not, tl } from './blocks';
import { kit, template } from './dsl';
import type { Cond, Dim, Kit, LayerJson } from './dsl';
import { STICKER } from './palette';

interface Cell {
  bind: string;
  value: string;
  label: string;
  unit?: string;
  when?: Cond;
}

const SWIM = is('run.category', 'swim');
const NO_DISTANCE = lacks('run.distanceM');
const NO_EFFORT = all(lacks('run.paceSecKm'), lacks('run.pace100Sec'), lacks('run.speedKmh'));

const CELL = {
  distKm: { bind: 'run.distanceM', value: '{run.distanceM|km}', label: 'label.distance', unit: 'unit.km', when: all(has('run.distanceM'), not(SWIM)) },
  distM: { bind: 'run.distanceM', value: '{run.distanceM|int}', label: 'label.distance', unit: 'unit.m', when: all(has('run.distanceM'), SWIM) },
  duration: { bind: 'run.movingSec', value: '{run.movingSec|dur}', label: 'label.duration' },
  pace: { bind: 'run.paceSecKm', value: '{run.paceSecKm|pace}', label: 'label.avgPace', unit: 'unit.perKm' },
  pace100: { bind: 'run.pace100Sec', value: '{run.pace100Sec|pace}', label: 'label.avgPace', unit: 'unit.per100m' },
  speed: { bind: 'run.speedKmh', value: '{run.speedKmh|num:1}', label: 'label.avgSpeed', unit: 'unit.kmh' },
  hr: { bind: 'run.hrAvg', value: '{run.hrAvg|int}', label: 'label.avgHrShort', unit: 'unit.bpm' },
  kcal: { bind: 'run.kcal', value: '{run.kcal|int}', label: 'label.kcal', unit: 'unit.kcal' },
  elev: { bind: 'run.elevGainM', value: '{run.elevGainM|int}', label: 'label.elevation', unit: 'unit.m' },
} satisfies Record<string, Cell>;

const cellWhen = (cell: Cell): Cond =>
  cell.when ? all(lacks('run._custom'), cell.when) : all(lacks('run._custom'), has(cell.bind));

const HERO: Cell[] = [CELL.distKm, CELL.distM, { ...CELL.duration, when: NO_DISTANCE }];
const EFFORT: Cell[] = [CELL.pace, CELL.pace100, CELL.speed];
const SLOT1: Cell[] = [{ ...CELL.duration, when: has('run.distanceM') }, { ...CELL.kcal, when: all(NO_DISTANCE, has('run.kcal')) }];
const SLOT2: Cell[] = [
  { ...CELL.kcal, when: has('run.kcal') },
  ...EFFORT,
];
const SLOT3: Cell[] = [
  ...EFFORT,
  { ...CELL.elev, when: all(NO_EFFORT, has('run.elevGainM')) },
  { ...CELL.hr, when: all(NO_EFFORT, lacks('run.elevGainM'), has('run.hrAvg')) },
];

interface StatOpts {
  w?: Dim;
  size: number;
  unitSize: number;
  labelSize: number;
  color?: string;
  labelColor?: string;
  align?: 'left' | 'center' | 'right';
  labelPos?: 'above' | 'below';
  minSize?: number;
}

function statCell(k: Kit, cell: Cell, o: StatOpts): LayerJson {
  return k.stat({ w: o.w ?? 'auto', h: 'auto' }, cell.value, {
    unit: cell.unit ? tl(cell.unit) : undefined,
    label: tl(cell.label),
    size: o.size,
    unitSize: o.unitSize,
    labelSize: o.labelSize,
    weight: 800,
    color: o.color ?? '$fg',
    labelColor: o.labelColor ?? '$fgSoft',
    labelPos: o.labelPos ?? 'below',
    align: o.align ?? 'left',
    gap: 8,
    shadow: true,
    minSize: o.minSize ?? 32,
    when: cellWhen(cell),
  });
}

function customHero(k: Kit, o: StatOpts): LayerJson {
  return k.stat({ w: o.w ?? 'auto', h: 'auto' }, '{run.heroVal}', {
    unit: '{run.heroUnit?}',
    label: '{run.heroLabel?}',
    size: o.size,
    unitSize: o.unitSize,
    labelSize: o.labelSize,
    weight: 800,
    color: o.color ?? '$fg',
    labelColor: o.labelColor ?? '$fgSoft',
    labelPos: o.labelPos ?? 'below',
    align: o.align ?? 'left',
    gap: 8,
    shadow: true,
    minSize: o.minSize ?? 44,
    when: has('run._custom'),
  });
}

function customSlot(k: Kit, idx: 1 | 2 | 3, o: StatOpts): LayerJson {
  return k.stat({ w: o.w ?? 'auto', h: 'auto' }, `{run.slot${idx}Val}`, {
    unit: `{run.slot${idx}Unit?}`,
    label: `{run.slot${idx}Label?}`,
    size: o.size,
    unitSize: o.unitSize,
    labelSize: o.labelSize,
    weight: 800,
    color: o.color ?? '$fg',
    labelColor: o.labelColor ?? '$fgSoft',
    labelPos: o.labelPos ?? 'below',
    align: o.align ?? 'left',
    gap: 8,
    shadow: true,
    minSize: o.minSize ?? 30,
    when: all(has('run._custom'), has(`run.slot${idx}Val`)),
  });
}

function heroGroup(k: Kit, o: StatOpts): LayerJson {
  return k.group(
    { w: o.w ?? 'auto', h: 'auto' },
    [...HERO.map((c) => statCell(k, c, o)), customHero(k, o)],
    { dir: 'column', gap: 0, align: o.align === 'center' ? 'center' : 'start' },
  );
}

function slotGroup(k: Kit, idx: 1 | 2 | 3, fallback: Cell[], o: StatOpts): LayerJson {
  return k.group(
    { w: o.w ?? 'auto', h: 'auto' },
    [...fallback.map((c) => statCell(k, c, o)), customSlot(k, idx, o)],
    { dir: 'column', gap: 0, align: o.align === 'center' ? 'center' : 'start' },
  );
}

function huaweiShell(name: string, titleKey: string, label: string, layers: LayerJson[], tags: string[]) {
  return template({
    id: `run.${name}.story`,
    name: `Run, ${label}`,
    titleKey: `stickers:tpl.run.${titleKey}`,
    kind: 'run',
    style: 'sticker',
    aspect: 'story',
    background: { kind: 'transparent' },
    dark: STICKER.dark,
    light: STICKER.light,
    layers,
    constraints: { maxLayers: 80 },
    meta: { transparent: true, tags: ['overlay', 'huawei', ...tags] },
  });
}

/** 1. Huawei Route Centered: tall centered route + sport & date + 4-col bottom bar + CoHealth mark. */
function huaweiRoute() {
  const k = kit('hwr');
  return huaweiShell(
    'hwroute',
    'hwroute',
    'Centered GPS route with 4-column bottom stats bar',
    [
      k.route(
        { x: 180, y: 270, w: 720, h: 780 },
        { color: '$fg', width: 10, ends: true },
        { when: has('run.route') },
      ),
      k.group(
        { x: 90, y: 1120, w: 900, h: 'auto' },
        [
          k.text({ w: 'fill' }, '{run.sport}', { size: 42, weight: 800, color: '$fg', align: 'center', shadow: true, minSize: 28 }),
          k.text({ w: 'fill' }, '{date|date:short}', { size: 28, weight: 600, color: '$fgSoft', align: 'center', shadow: true, minSize: 22 }),
        ],
        { dir: 'column', gap: 10, align: 'center' },
      ),
      k.group(
        { x: 64, y: 1320, w: 952, h: 'auto' },
        [
          heroGroup(k, { w: 'fill', size: 52, unitSize: 24, labelSize: 22, align: 'center', minSize: 32 }),
          slotGroup(k, 1, SLOT1, { w: 'fill', size: 52, unitSize: 24, labelSize: 22, align: 'center', minSize: 32 }),
          slotGroup(k, 2, SLOT2, { w: 'fill', size: 52, unitSize: 24, labelSize: 22, align: 'center', minSize: 32 }),
          slotGroup(k, 3, SLOT3, { w: 'fill', size: 52, unitSize: 24, labelSize: 22, align: 'center', minSize: 32 }),
        ],
        { dir: 'row', gap: 12, align: 'start' },
      ),
      k.brand({ x: 80, y: 1550, w: 'auto', h: 48 }, 'lockup', { size: 48 }),
    ],
    ['route', 'clean'],
  );
}

/** 2. Huawei Big Numerals: huge bold stacked numerals top-left + mini route bottom-right. */
function huaweiBigStats() {
  const k = kit('hwb');
  return huaweiShell(
    'hwbig',
    'hwbig',
    'Giant stacked numerals top-left with mini route bottom-right',
    [
      k.group(
        { x: 80, y: 280, w: 920, h: 'auto' },
        [
          heroGroup(k, { size: 128, unitSize: 44, labelSize: 26, color: '$fg', minSize: 72 }),
          slotGroup(k, 1, SLOT1, { size: 112, unitSize: 40, labelSize: 26, color: '$fg', minSize: 64 }),
          slotGroup(k, 2, SLOT2, { size: 104, unitSize: 38, labelSize: 26, color: '$fg', minSize: 60 }),
          slotGroup(k, 3, SLOT3, { size: 68, unitSize: 28, labelSize: 24, color: '$accent', minSize: 44 }),
          k.text({ w: 'auto' }, '{run.sport} · {date|date:short}', {
            size: 30,
            weight: 700,
            color: '$fgSoft',
            shadow: true,
            minSize: 22,
          }),
        ],
        { dir: 'column', gap: 22, align: 'start' },
      ),
      k.route(
        { x: 700, y: 1320, w: 300, h: 300 },
        { color: '$fg', width: 10, ends: true },
        { when: has('run.route') },
      ),
      k.brand({ x: 80, y: 1550, w: 'auto', h: 48 }, 'lockup', { size: 48 }),
    ],
    ['big', 'editorial'],
  );
}

/** 3. Huawei Compact Bottom: leaves top 65% clear for Photo/Video + bottom-left stats + mini route. */
function huaweiCompact() {
  const k = kit('hwc');
  return huaweiShell(
    'hwcompact',
    'hwcompact',
    'Compact bottom HUD leaving canvas open for photo or video',
    [
      k.group(
        { x: 80, y: 1150, w: 620, h: 'auto' },
        [
          k.text({ w: 'auto' }, '{run.sport} · {date|date:short}', {
            size: 32,
            weight: 800,
            color: '$fg',
            shadow: true,
            minSize: 24,
          }),
          heroGroup(k, { size: 88, unitSize: 34, labelSize: 24, color: '$fg', minSize: 54 }),
        ],
        { dir: 'column', gap: 10, align: 'start' },
      ),
      k.route(
        { x: 720, y: 1120, w: 280, h: 280 },
        { color: '$fg', width: 9, ends: true },
        { when: has('run.route') },
      ),
      k.group(
        { x: 80, y: 1380, w: 920, h: 'auto' },
        [
          slotGroup(k, 1, SLOT1, { w: 'fill', size: 48, unitSize: 24, labelSize: 22, minSize: 30 }),
          slotGroup(k, 2, SLOT2, { w: 'fill', size: 48, unitSize: 24, labelSize: 22, minSize: 30 }),
          slotGroup(k, 3, SLOT3, { w: 'fill', size: 48, unitSize: 24, labelSize: 22, minSize: 30 }),
        ],
        { dir: 'row', gap: 16, align: 'start' },
      ),
      k.brand({ x: 80, y: 1550, w: 'auto', h: 48 }, 'lockup', { size: 48 }),
    ],
    ['compact', 'photo', 'video'],
  );
}

/** 4. Huawei Accent Stack: centered bold accent route + vertical centered stack of stats. */
function huaweiStack() {
  const k = kit('hws');
  return huaweiShell(
    'hwstack',
    'hwstack',
    'Centered accent route and vertical stat stack',
    [
      k.route(
        { x: 240, y: 260, w: 600, h: 460 },
        { color: '$accent', width: 12, ends: true },
        { when: has('run.route') },
      ),
      k.group(
        { x: 90, y: 760, w: 900, h: 'auto' },
        [
          k.text({ w: 'fill' }, '{run.sport}', { size: 36, weight: 800, upper: true, ls: 3, color: '$accent', align: 'center', shadow: true, minSize: 24 }),
          heroGroup(k, { w: 'fill', size: 108, unitSize: 38, labelSize: 24, align: 'center', labelPos: 'above', minSize: 64 }),
          slotGroup(k, 1, SLOT1, { w: 'fill', size: 74, unitSize: 30, labelSize: 22, align: 'center', labelPos: 'above', minSize: 48 }),
          slotGroup(k, 2, SLOT2, { w: 'fill', size: 74, unitSize: 30, labelSize: 22, align: 'center', labelPos: 'above', minSize: 48 }),
          slotGroup(k, 3, SLOT3, { w: 'fill', size: 64, unitSize: 28, labelSize: 22, align: 'center', labelPos: 'above', minSize: 42 }),
          k.brand({ w: 'auto', h: 46 }, 'lockup', { size: 46 }),
        ],
        { dir: 'column', gap: 22, align: 'center' },
      ),
    ],
    ['stack', 'accent'],
  );
}

export const RUN_HUAWEI_STYLE_TEMPLATES = [huaweiRoute(), huaweiBigStats(), huaweiCompact(), huaweiStack()];
