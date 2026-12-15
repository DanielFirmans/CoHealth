/**
 * 8 Strava-inspired transparent PNG sticker templates branded for CoHealth:
 * 1. `run.stravapill.sticker`   - Pill Cluster
 * 2. `run.stravastack.sticker`  - Centered Stack
 * 3. `run.stravastrip.sticker`  - Horizontal Minimal Strip
 * 4. `run.stravatime.sticker`   - Start Time Pill
 * 5. `run.stravasplits.sticker` - KM Splits Bar
 * 6. `run.stravatag.sticker`    - Receipt Tag
 * 7. `run.stravaspec.sticker`   - Dotted Spec Table
 * 8. `run.stravabadge.sticker`  - Big Sport Icon
 *
 * Every template is transparent (`background: { kind: 'transparent' }`), renders with `CoHealth`
 * via `k.brand`, respects user accent color overrides (`$accent`), and supports `MetricCustomizer`
 * (`run._custom` + `run.slot1Val`..`run.slot3Val`).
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
const SLOT2: Cell[] = [...EFFORT, { ...CELL.hr, when: all(NO_EFFORT, has('run.hrAvg')) }];
const SLOT3: Cell[] = [
  { ...CELL.elev, when: has('run.elevGainM') },
  { ...CELL.hr, when: all(lacks('run.elevGainM'), has('run.hrAvg')) },
  { ...CELL.kcal, when: all(lacks('run.elevGainM'), lacks('run.hrAvg'), has('run.kcal')) },
];

interface StatStyle {
  w?: Dim;
  size: number;
  unitSize: number;
  labelSize: number;
  color?: string;
  labelColor?: string;
  align?: 'left' | 'center' | 'right';
  font?: 'display' | 'body' | 'mono';
  minSize?: number;
}

function statCell(k: Kit, cell: Cell, o: StatStyle): LayerJson {
  return k.stat({ w: o.w ?? 'auto', h: 'auto' }, cell.value, {
    unit: cell.unit ? tl(cell.unit) : undefined,
    label: tl(cell.label),
    size: o.size,
    unitSize: o.unitSize,
    labelSize: o.labelSize,
    weight: 800,
    font: o.font,
    color: o.color ?? '$fg',
    labelColor: o.labelColor ?? '$fgSoft',
    labelPos: 'above',
    align: o.align ?? 'left',
    gap: 8,
    shadow: true,
    minSize: o.minSize ?? 32,
    when: cellWhen(cell),
  });
}

function customHero(k: Kit, o: StatStyle): LayerJson {
  return k.stat({ w: o.w ?? 'auto', h: 'auto' }, '{run.heroVal}', {
    unit: '{run.heroUnit?}',
    label: '{run.heroLabel?}',
    size: o.size,
    unitSize: o.unitSize,
    labelSize: o.labelSize,
    weight: 800,
    font: o.font,
    color: o.color ?? '$fg',
    labelColor: o.labelColor ?? '$fgSoft',
    labelPos: 'above',
    align: o.align ?? 'left',
    gap: 8,
    shadow: true,
    minSize: o.minSize ?? 48,
    when: has('run._custom'),
  });
}

function customSlot(k: Kit, idx: 1 | 2 | 3, o: StatStyle): LayerJson {
  return k.stat({ w: o.w ?? 'auto', h: 'auto' }, `{run.slot${idx}Val}`, {
    unit: `{run.slot${idx}Unit?}`,
    label: `{run.slot${idx}Label?}`,
    size: o.size,
    unitSize: o.unitSize,
    labelSize: o.labelSize,
    weight: 800,
    font: o.font,
    color: o.color ?? '$fg',
    labelColor: o.labelColor ?? '$fgSoft',
    labelPos: 'above',
    align: o.align ?? 'left',
    gap: 6,
    shadow: true,
    minSize: o.minSize ?? 28,
    when: has(`run.slot${idx}Val`),
  });
}

function heroGroup(k: Kit, o: StatStyle, align: 'start' | 'center' | 'end' = 'start'): LayerJson {
  return k.group(
    { w: o.w ?? 'auto', h: 'auto' },
    [customHero(k, o), ...HERO.map((c) => statCell(k, c, o))],
    { dir: 'column', align },
  );
}

function slotGroup(k: Kit, idx: 1 | 2 | 3, cells: Cell[], o: StatStyle, align: 'start' | 'center' | 'end' = 'start'): LayerJson {
  return k.group(
    { w: o.w ?? 'auto', h: 'auto' },
    [customSlot(k, idx, o), ...cells.map((c) => statCell(k, c, o))],
    { dir: 'column', align },
  );
}

function stickerShell(id: string, titleKey: string, name: string, height: number, layers: LayerJson[], tags: string[]) {
  return template({
    id: `run.${id}.sticker`,
    name: `Run, ${name} sticker`,
    titleKey: `stickers:tpl.run.${titleKey}`,
    kind: 'run',
    style: 'sticker',
    aspect: 'free',
    height,
    background: { kind: 'transparent' },
    dark: STICKER.dark,
    light: STICKER.light,
    layers,
    constraints: { maxLayers: 80 },
    meta: { transparent: true, tags: ['overlay', 'strava', ...tags] },
  });
}

/** 1. Pill Cluster: translucent frosted pills with rounded edges & orange accent value. */
function pillCluster() {
  const k = kit('sp');
  const pillStyle = { fill: '$bg/72', stroke: { color: '$fg/25', width: 2 }, radius: 36, padding: 28 } as const;
  return stickerShell(
    'stravapill',
    'stravapill',
    'Pill cluster',
    760,
    [
      k.group(
        { x: 64, y: 48, w: 952, h: 'auto' },
        [
          k.group(
            { w: 'auto', h: 'auto' },
            [
              k.icon({ w: 30, h: 30 }, 'run', '$accent'),
              k.text({ w: 'auto' }, '{run.sport}', { size: 28, weight: 800, upper: true, ls: 2, color: '$fg', minSize: 22 }),
            ],
            { dir: 'row', gap: 12, align: 'center', fill: '$bg/75', radius: 999, padding: 18 },
          ),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              k.group({ w: 'fill', h: 'auto' }, [heroGroup(k, { w: 'fill', size: 84, unitSize: 34, labelSize: 24, color: '$accent' })], pillStyle),
            ],
            { dir: 'row', gap: 16 },
          ),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              k.group({ w: 'fill', h: 'auto' }, [slotGroup(k, 1, SLOT1, { w: 'fill', size: 54, unitSize: 26, labelSize: 22 })], pillStyle),
              k.group({ w: 'fill', h: 'auto' }, [slotGroup(k, 2, SLOT2, { w: 'fill', size: 54, unitSize: 26, labelSize: 22 })], pillStyle),
            ],
            { dir: 'row', gap: 18 },
          ),
          k.brand({ w: 'auto', h: 42 }, 'lockup', { size: 42 }),
        ],
        { dir: 'column', gap: 22, align: 'start' },
      ),
    ],
    ['pill', 'cluster'],
  );
}

/** 2. Centered Stack: classic Strava centered vertical typography stack over transparent background. */
function centeredStack() {
  const k = kit('ss');
  return stickerShell(
    'stravastack',
    'stravastack',
    'Centered stack',
    1020,
    [
      k.group(
        { x: 80, y: 56, w: 920, h: 'auto' },
        [
          heroGroup(k, { w: 'fill', size: 120, unitSize: 44, labelSize: 28, align: 'center', color: '$fg', labelColor: '$accent' }, 'center'),
          k.shape({ w: 120, h: 6 }, 'rect', { fill: '$accent', radius: 3 }),
          slotGroup(k, 1, SLOT1, { w: 'fill', size: 84, unitSize: 34, labelSize: 26, align: 'center' }, 'center'),
          slotGroup(k, 2, SLOT2, { w: 'fill', size: 84, unitSize: 34, labelSize: 26, align: 'center' }, 'center'),
          slotGroup(k, 3, SLOT3, { w: 'fill', size: 70, unitSize: 30, labelSize: 24, align: 'center' }, 'center'),
          k.brand({ w: 'auto', h: 46 }, 'lockup', { size: 46 }),
        ],
        { dir: 'column', gap: 34, align: 'center' },
      ),
    ],
    ['centered', 'stack'],
  );
}

/** 3. Horizontal Minimal Strip: ultra-clean 3-column Strava horizontal bar for photo bottoms. */
function horizontalStrip() {
  const k = kit('sh');
  return stickerShell(
    'stravastrip',
    'stravastrip',
    'Horizontal strip',
    360,
    [
      k.group(
        { x: 48, y: 48, w: 984, h: 'auto' },
        [
          k.group(
            { w: 'fill', h: 'auto' },
            [
              heroGroup(k, { w: 'fill', size: 68, unitSize: 28, labelSize: 22, color: '$accent', align: 'left' }),
              slotGroup(k, 1, SLOT1, { w: 'fill', size: 68, unitSize: 28, labelSize: 22, align: 'center' }, 'center'),
              slotGroup(k, 2, SLOT2, { w: 'fill', size: 68, unitSize: 28, labelSize: 22, align: 'right' }, 'end'),
            ],
            { dir: 'row', gap: 20, align: 'end', justify: 'between' },
          ),
          k.shape({ w: 'fill', h: 3 }, 'rect', { fill: '$fg/40', radius: 2 }),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              k.text({ w: 'fill' }, '{run.sport}', { size: 26, weight: 700, upper: true, ls: 2, color: '$fgSoft', shadow: true, minSize: 22 }),
              k.brand({ w: 'auto', h: 38 }, 'lockup', { size: 38 }),
            ],
            { dir: 'row', align: 'center', justify: 'between' },
          ),
        ],
        { dir: 'column', gap: 20 },
      ),
    ],
    ['strip', 'minimal'],
  );
}

/** 4. Start Time Pill: sport + date/time badge over bold split metrics. */
function startTimePill() {
  const k = kit('st');
  return stickerShell(
    'stravatime',
    'stravatime',
    'Start time pill',
    620,
    [
      k.group(
        { x: 64, y: 52, w: 952, h: 'auto' },
        [
          k.group(
            { w: 'auto', h: 'auto' },
            [
              k.icon({ w: 28, h: 28 }, 'flash', '$accent'),
              k.text({ w: 'auto' }, '{date|date:medium}', { size: 26, weight: 700, color: '$fg', minSize: 22 }),
            ],
            { dir: 'row', gap: 12, align: 'center', fill: '$bg/78', stroke: { color: '$accent/80', width: 2 }, radius: 999, padding: 18 },
          ),
          heroGroup(k, { w: 'fill', size: 112, unitSize: 42, labelSize: 26, color: '$fg' }),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              slotGroup(k, 1, SLOT1, { w: 'fill', size: 58, unitSize: 26, labelSize: 22 }),
              slotGroup(k, 2, SLOT2, { w: 'fill', size: 58, unitSize: 26, labelSize: 22 }),
            ],
            { dir: 'row', gap: 28 },
          ),
          k.brand({ w: 'auto', h: 42 }, 'lockup', { size: 42 }),
        ],
        { dir: 'column', gap: 24, align: 'start' },
      ),
    ],
    ['time', 'date'],
  );
}

/** 5. KM Splits / Effort Bar: compact Strava-style route + bars + key metrics overlay. */
function splitsBar() {
  const k = kit('sk');
  return stickerShell(
    'stravasplits',
    'stravasplits',
    'Splits bar',
    860,
    [
      k.group(
        { x: 64, y: 48, w: 952, h: 'auto' },
        [
          k.group(
            { w: 'fill', h: 'auto' },
            [
              k.text({ w: 'fill' }, '{run.sport}', { size: 30, weight: 800, upper: true, ls: 2, color: '$accent', shadow: true, minSize: 22 }),
              k.brand({ w: 'auto', h: 40 }, 'lockup', { size: 40 }),
            ],
            { dir: 'row', align: 'center', justify: 'between' },
          ),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              k.route({ x: 0, y: 0, w: 900, h: 240 }, { color: '$bg/45', strokeWidth: 14, padding: 20 }, { when: has('run.route') }),
              k.route({ x: 0, y: 0, w: 900, h: 240 }, { color: '$accent', strokeWidth: 8, padding: 20, markers: true }, { when: has('run.route') }),
            ],
            { when: has('run.route') },
          ),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              heroGroup(k, { w: 'fill', size: 78, unitSize: 30, labelSize: 22, color: '$fg' }),
              slotGroup(k, 1, SLOT1, { w: 'fill', size: 60, unitSize: 26, labelSize: 22 }),
              slotGroup(k, 2, SLOT2, { w: 'fill', size: 60, unitSize: 26, labelSize: 22 }),
            ],
            { dir: 'row', gap: 20, align: 'end', fill: '$bg/76', radius: 32, padding: 28 },
          ),
        ],
        { dir: 'column', gap: 24 },
      ),
    ],
    ['splits', 'route'],
  );
}

/** 6. Receipt Tag: monospace Strava-style transparent telemetry ticket. */
function receiptTag() {
  const k = kit('sr');
  return stickerShell(
    'stravatag',
    'stravatag',
    'Receipt tag',
    860,
    [
      k.group(
        { x: 110, y: 48, w: 860, h: 'auto' },
        [
          k.group(
            { w: 'fill', h: 'auto' },
            [
              k.text({ w: 'fill' }, '{run.sport}', { size: 30, weight: 800, font: 'mono', upper: true, ls: 3, color: '$accent', minSize: 22 }),
              k.text({ w: 'auto' }, '{date|date:short}', { size: 24, weight: 600, font: 'mono', color: '$fgSoft', minSize: 22 }),
            ],
            { dir: 'row', align: 'center', justify: 'between' },
          ),
          k.shape({ w: 'fill', h: 2 }, 'line', { stroke: { color: '$fg/40', width: 2, dash: [10, 8] } }),
          heroGroup(k, { w: 'fill', size: 88, unitSize: 34, labelSize: 24, font: 'mono', color: '$fg' }),
          k.shape({ w: 'fill', h: 2 }, 'line', { stroke: { color: '$fg/35', width: 2, dash: [10, 8] } }),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              slotGroup(k, 1, SLOT1, { w: 'fill', size: 52, unitSize: 24, labelSize: 22, font: 'mono' }),
              slotGroup(k, 2, SLOT2, { w: 'fill', size: 52, unitSize: 24, labelSize: 22, font: 'mono' }),
            ],
            { dir: 'row', gap: 20 },
          ),
          slotGroup(k, 3, SLOT3, { w: 'fill', size: 48, unitSize: 24, labelSize: 22, font: 'mono', color: '$accent' }),
          k.shape({ w: 'fill', h: 2 }, 'line', { stroke: { color: '$fg/40', width: 2, dash: [10, 8] } }),
          k.brand({ w: 'auto', h: 38 }, 'lockup', { size: 38 }),
        ],
        {
          dir: 'column',
          gap: 22,
          fill: '$bg/82',
          stroke: { color: '$fg/28', width: 2 },
          radius: 28,
          padding: 36,
        },
      ),
    ],
    ['receipt', 'mono'],
  );
}

/** 7. Dotted Spec Table: clean 2x2 grid with hairline dividers over transparent canvas. */
function dottedSpecTable() {
  const k = kit('sd');
  return stickerShell(
    'stravaspec',
    'stravaspec',
    'Spec table',
    760,
    [
      k.group(
        { x: 64, y: 48, w: 952, h: 'auto' },
        [
          k.group(
            { w: 'fill', h: 'auto' },
            [
              heroGroup(k, { w: 'fill', size: 82, unitSize: 32, labelSize: 24, color: '$accent' }),
              slotGroup(k, 1, SLOT1, { w: 'fill', size: 82, unitSize: 32, labelSize: 24 }),
            ],
            { dir: 'row', gap: 28 },
          ),
          k.shape({ w: 'fill', h: 2 }, 'line', { stroke: { color: '$fg/45', width: 2, dash: [6, 8] } }),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              slotGroup(k, 2, SLOT2, { w: 'fill', size: 74, unitSize: 30, labelSize: 24 }),
              slotGroup(k, 3, SLOT3, { w: 'fill', size: 74, unitSize: 30, labelSize: 24 }),
            ],
            { dir: 'row', gap: 28 },
          ),
          k.shape({ w: 'fill', h: 2 }, 'line', { stroke: { color: '$fg/45', width: 2, dash: [6, 8] } }),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              k.text({ w: 'fill' }, '{run.sport}', { size: 26, weight: 700, upper: true, ls: 2, color: '$fgSoft', shadow: true, minSize: 22 }),
              k.brand({ w: 'auto', h: 40 }, 'lockup', { size: 40 }),
            ],
            { dir: 'row', align: 'center', justify: 'between' },
          ),
        ],
        { dir: 'column', gap: 26 },
      ),
    ],
    ['table', 'spec'],
  );
}

/** 8. Big Sport Icon: bold orange circular sport emblem with hero metric + two compact stats. */
function bigSportIcon() {
  const k = kit('sb');
  return stickerShell(
    'stravabadge',
    'stravabadge',
    'Sport emblem',
    820,
    [
      k.group(
        { x: 80, y: 48, w: 920, h: 'auto' },
        [
          k.group(
            { w: 156, h: 156 },
            [
              k.shape({ x: 0, y: 0, w: 156, h: 156 }, 'ellipse', { fill: '$accent' }),
              k.icon({ x: 38, y: 38, w: 80, h: 80 }, 'run', '$bg'),
            ],
          ),
          heroGroup(k, { w: 'fill', size: 112, unitSize: 42, labelSize: 26, align: 'center', color: '$fg', labelColor: '$accent' }, 'center'),
          k.group(
            { w: 'fill', h: 'auto' },
            [
              slotGroup(k, 1, SLOT1, { w: 'fill', size: 62, unitSize: 26, labelSize: 22, align: 'center' }, 'center'),
              slotGroup(k, 2, SLOT2, { w: 'fill', size: 62, unitSize: 26, labelSize: 22, align: 'center' }, 'center'),
            ],
            { dir: 'row', gap: 24, align: 'center', justify: 'center' },
          ),
          k.brand({ w: 'auto', h: 42 }, 'lockup', { size: 42 }),
        ],
        { dir: 'column', gap: 26, align: 'center' },
      ),
    ],
    ['badge', 'icon'],
  );
}

export const RUN_STRAVA_STYLE_TEMPLATES = [
  pillCluster(),
  centeredStack(),
  horizontalStrip(),
  startTimePill(),
  splitsBar(),
  receiptTag(),
  dottedSpecTable(),
  bigSportIcon(),
];
