import { getT, type Locale } from '@/i18n';
import { formatDuration, formatKm, formatNumber, formatPace } from '../core/format';
import type { JsonObject } from '../subject';

export interface MetricFormatResult {
  value: string;
  unit?: string;
  label: string;
}

type TranslateFn = (key: string) => string;

function tr(key: string, locale: Locale, t?: TranslateFn): string {
  if (t) return t(key);
  const cleanKey = key.startsWith('stickers:') ? key.slice('stickers:'.length) : key;
  return getT(locale, 'stickers')(cleanKey as never) as string;
}

const pos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function formatMetric(
  run: JsonObject,
  metricId: string,
  locale: Locale = 'id',
  t?: TranslateFn,
  options?: { allowZero?: boolean },
): MetricFormatResult | null {
  const isSwim = run.category === 'swim';
  const allowZero = options?.allowZero === true;
  const zero = (value: string, labelKey: string, unitKey?: string): MetricFormatResult | null =>
    allowZero ? { value, ...(unitKey ? { unit: tr(unitKey, locale, t) } : {}), label: tr(labelKey, locale, t) } : null;

  switch (metricId) {
    case 'time': {
      const sec = pos(run.movingSec) ? run.movingSec : pos(run.elapsedSec) ? run.elapsedSec : null;
      if (sec === null) return zero('0:00', 'label.time');
      return { value: formatDuration(sec), label: tr('label.time', locale, t) };
    }
    case 'distance': {
      if (!pos(run.distanceM)) {
        return isSwim
          ? zero('0', 'label.distance', 'unit.m')
          : zero(formatKm(0, locale, 2), 'label.distance', 'unit.km');
      }
      return isSwim
        ? { value: formatNumber(run.distanceM, locale, 0), unit: tr('unit.m', locale, t), label: tr('label.distance', locale, t) }
        : { value: formatKm(run.distanceM, locale, 2), unit: tr('unit.km', locale, t), label: tr('label.distance', locale, t) };
    }
    case 'pace': {
      const p = isSwim ? (pos(run.pace100Sec) ? run.pace100Sec : run.paceSecKm) : (pos(run.paceSecKm) ? run.paceSecKm : run.pace100Sec);
      if (!pos(p)) return zero('0:00', 'label.pace', isSwim ? 'unit.per100m' : 'unit.perKm');
      return isSwim
        ? { value: formatPace(p), unit: tr('unit.per100m', locale, t), label: tr('label.pace', locale, t) }
        : { value: formatPace(p), unit: tr('unit.perKm', locale, t), label: tr('label.pace', locale, t) };
    }
    case 'fastPace':
      return pos(run.paceFastestSec)
        ? { value: formatPace(run.paceFastestSec), unit: tr('unit.perKm', locale, t), label: tr('label.bestPace', locale, t) }
        : zero('0:00', 'label.bestPace', 'unit.perKm');
    case 'speed':
      return pos(run.speedKmh)
        ? { value: formatNumber(run.speedKmh, locale, 1), unit: tr('unit.kmh', locale, t), label: tr('label.speed', locale, t) }
        : zero(formatNumber(0, locale, 1), 'label.speed', 'unit.kmh');
    case 'maxSpeed':
      return pos(run.maxSpeedKmh)
        ? { value: formatNumber(run.maxSpeedKmh, locale, 1), unit: tr('unit.kmh', locale, t), label: tr('label.maxSpeed', locale, t) }
        : zero(formatNumber(0, locale, 1), 'label.maxSpeed', 'unit.kmh');
    case 'hr':
      // The card's short label, as the fixed cards print it: the picker chip says "average", the card has no room for it.
      return pos(run.hrAvg)
        ? { value: formatNumber(run.hrAvg, locale, 0), unit: tr('unit.bpm', locale, t), label: tr('label.hr', locale, t) }
        : zero('0', 'label.hr', 'unit.bpm');
    case 'hrMax':
      return pos(run.hrMax)
        ? { value: formatNumber(run.hrMax, locale, 0), unit: tr('unit.bpm', locale, t), label: tr('label.maxHr', locale, t) }
        : zero('0', 'label.maxHr', 'unit.bpm');
    case 'minHr':
      return pos(run.minHr)
        ? { value: formatNumber(run.minHr, locale, 0), unit: tr('unit.bpm', locale, t), label: tr('label.minHr', locale, t) }
        : zero('0', 'label.minHr', 'unit.bpm');
    case 'kcal':
      return pos(run.kcal)
        ? { value: formatNumber(run.kcal, locale, 0), unit: tr('unit.kcal', locale, t), label: tr('label.kcal', locale, t) }
        : zero('0', 'label.kcal', 'unit.kcal');
    case 'elevation':
      return num(run.elevGainM)
        ? { value: formatNumber(run.elevGainM, locale, 0), unit: tr('unit.m', locale, t), label: tr('label.elevation', locale, t) }
        : zero('0', 'label.elevation', 'unit.m');
    case 'elevLoss':
      return num(run.elevLossM)
        ? { value: formatNumber(run.elevLossM, locale, 0), unit: tr('unit.m', locale, t), label: tr('label.elevLoss', locale, t) }
        : zero('0', 'label.elevLoss', 'unit.m');
    case 'cadence': {
      const unitKey = run.category === 'ride' ? 'unit.rpm' : 'unit.spm';
      return pos(run.cadence)
        ? { value: formatNumber(run.cadence, locale, 0), unit: tr(unitKey, locale, t), label: tr('label.cadence', locale, t) }
        : zero('0', 'label.cadence', unitKey);
    }
    case 'power':
      return pos(run.power)
        ? { value: formatNumber(run.power, locale, 0), unit: tr('unit.watt', locale, t), label: tr('label.power', locale, t) }
        : zero('0', 'label.power', 'unit.watt');
    case 'maxPower':
      return pos(run.maxPower)
        ? { value: formatNumber(run.maxPower, locale, 0), unit: tr('unit.watt', locale, t), label: tr('label.maxPower', locale, t) }
        : zero('0', 'label.maxPower', 'unit.watt');
    case 'steps':
      return pos(run.steps) ? { value: formatNumber(run.steps, locale, 0), label: tr('label.steps', locale, t) } : zero('0', 'label.steps');
    case 'jumps':
      return pos(run.jumps) ? { value: formatNumber(run.jumps, locale, 0), label: tr('label.jumps', locale, t) } : zero('0', 'label.jumps');
    case 'jumpRate':
      return pos(run.jumpRate)
        ? { value: formatNumber(run.jumpRate, locale, 0), unit: tr('unit.perMin', locale, t), label: tr('label.jumpRate', locale, t) }
        : zero('0', 'label.jumpRate', 'unit.perMin');
    case 'longestStreak':
      return pos(run.longestStreak) ? { value: formatNumber(run.longestStreak, locale, 0), label: tr('label.longestStreak', locale, t) } : zero('0', 'label.longestStreak');
    case 'interruptions':
      return pos(run.interruptions) ? { value: formatNumber(run.interruptions, locale, 0), label: tr('label.interruptions', locale, t) } : zero('0', 'label.interruptions');
    case 'laps':
      return pos(run.laps) ? { value: formatNumber(run.laps, locale, 0), label: tr('label.laps', locale, t) } : zero('0', 'label.laps');
    case 'swolf':
      return pos(run.swolf) ? { value: formatNumber(run.swolf, locale, 0), label: tr('label.swolf', locale, t) } : zero('0', 'label.swolf');
    case 'strokes':
      return pos(run.strokes) ? { value: formatNumber(run.strokes, locale, 0), label: tr('label.strokes', locale, t) } : zero('0', 'label.strokes');
    case 'strokeRate':
      return pos(run.strokeRate)
        ? { value: formatNumber(run.strokeRate, locale, 0), unit: tr('unit.spm', locale, t), label: tr('label.strokeRate', locale, t) }
        : zero('0', 'label.strokeRate', 'unit.spm');
    case 'pool':
      return pos(run.poolM)
        ? { value: formatNumber(run.poolM, locale, 0), unit: tr('unit.m', locale, t), label: tr('label.pool', locale, t) }
        : zero('0', 'label.pool', 'unit.m');
    case 'swimStyle':
      return typeof run.swimStyle === 'string' && run.swimStyle.length > 0
        ? { value: run.swimStyle, label: tr('label.swimStyle', locale, t) }
        : zero('--', 'label.swimStyle');
    case 'volume':
      // `run.volume` is already in the person's weight unit (`run.unit`: kg or lb).
      return pos(run.volume)
        ? { value: formatNumber(run.volume, locale, 0), unit: typeof run.unit === 'string' ? run.unit : undefined, label: tr('label.volume', locale, t) }
        : allowZero
          ? { value: '0', unit: typeof run.unit === 'string' ? run.unit : 'kg', label: tr('label.volume', locale, t) }
          : null;
    case 'sets':
      return pos(run.sets) ? { value: formatNumber(run.sets, locale, 0), label: tr('label.sets', locale, t) } : zero('0', 'label.sets');
    case 'reps':
      return pos(run.reps) ? { value: formatNumber(run.reps, locale, 0), label: tr('label.reps', locale, t) } : zero('0', 'label.reps');
    case 'exercises':
      return pos(run.exercises) ? { value: formatNumber(run.exercises, locale, 0), label: tr('label.exercises', locale, t) } : zero('0', 'label.exercises');
    case 'stepLength':
      return pos(run.stepLengthCm)
        ? { value: formatNumber(run.stepLengthCm, locale, 0), unit: tr('unit.cm', locale, t), label: tr('label.stepLength', locale, t) }
        : zero('0', 'label.stepLength', 'unit.cm');
    case 'aerobic':
      return pos(run.aerobicEffect)
        ? { value: formatNumber(run.aerobicEffect, locale, 1), label: tr('label.aerobicEffect', locale, t) }
        : zero(formatNumber(0, locale, 1), 'label.aerobicEffect');
    case 'anaerobic':
      return pos(run.anaerobicEffect)
        ? { value: formatNumber(run.anaerobicEffect, locale, 1), label: tr('label.anaerobicEffect', locale, t) }
        : zero(formatNumber(0, locale, 1), 'label.anaerobicEffect');
    case 'vo2max':
      return pos(run.vo2max)
        ? { value: formatNumber(run.vo2max, locale, 0), unit: tr('unit.mlKgMin', locale, t), label: tr('label.vo2max', locale, t) }
        : zero('0', 'label.vo2max', 'unit.mlKgMin');
    case 'recovery':
      return pos(run.recoveryHours)
        ? { value: formatNumber(run.recoveryHours, locale, 0), unit: tr('unit.hours', locale, t), label: tr('label.recoveryHours', locale, t) }
        : zero('0', 'label.recoveryHours', 'unit.hours');
    case 'workoutLoad':
      return pos(run.workoutLoad)
        ? { value: formatNumber(run.workoutLoad, locale, 0), label: tr('label.trainingLoad', locale, t) }
        : zero('0', 'label.trainingLoad');
    default:
      return null;
  }
}
