import Storage from 'expo-sqlite/kv-store';

import { FIT_BRAND } from './brand';
import type { BrandMarks } from './core/resolve';
import type { JsonObject } from './subject';

export const STICKER_BRAND_NAME_KEY = 'cohealth.sticker.brandName';
export const STICKER_DISPLAY_NAME_KEY = 'cohealth.sticker.displayName';

export function getStickerBrandName(): string {
  try {
    const raw = Storage.getItemSync(STICKER_BRAND_NAME_KEY);
    return raw && raw.trim() ? raw.trim() : FIT_BRAND.name;
  } catch {
    return FIT_BRAND.name;
  }
}

export function setStickerBrandName(name: string): void {
  const clean = name.trim();
  try {
    if (!clean || clean === FIT_BRAND.name) {
      Storage.removeItemSync(STICKER_BRAND_NAME_KEY);
    } else {
      Storage.setItemSync(STICKER_BRAND_NAME_KEY, clean);
    }
  } catch {
    // Ignore storage unavailability in unit test environments.
  }
}

export function getStickerDisplayName(): string {
  try {
    return (Storage.getItemSync(STICKER_DISPLAY_NAME_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function setStickerDisplayName(name: string): void {
  const clean = name.trim();
  try {
    if (!clean) Storage.removeItemSync(STICKER_DISPLAY_NAME_KEY);
    else Storage.setItemSync(STICKER_DISPLAY_NAME_KEY, clean);
  } catch {
    // Ignore storage unavailability in unit test environments.
  }
}

/** Returns a copy of `FIT_BRAND` using the user's custom watermark brand name (falling back to `CoHealth`). */
export function brandWithName(customName: string): BrandMarks {
  const clean = customName.trim();
  return {
    ...FIT_BRAND,
    name: clean || FIT_BRAND.name,
  };
}

function asObject(v: unknown): JsonObject | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as JsonObject) : null;
}

/** Extracts the default editable card title from a sticker subject's JSON payload. */
export function defaultCustomTitle(data: JsonObject): string {
  const run = asObject(data.run);
  if (typeof run?.sport === 'string' && run.sport.trim()) return run.sport.trim();
  const strength = asObject(data.strength);
  if (typeof strength?.name === 'string' && strength.name.trim()) return strength.name.trim();
  const ready = asObject(data.ready);
  if (typeof ready?.headline === 'string' && ready.headline.trim()) return ready.headline.trim();
  const plan = asObject(data.plan);
  if (typeof plan?.name === 'string' && plan.name.trim()) return plan.name.trim();
  const milestone = asObject(data.milestone);
  if (typeof milestone?.title === 'string' && milestone.title.trim()) return milestone.title.trim();
  return '';
}

/** Returns a shallow-cloned `JsonObject` whose primary card title fields are replaced by `customTitle` when non-empty. */
export function applyCustomTitle(data: JsonObject, customTitle: string): JsonObject {
  const clean = customTitle.trim();
  if (!clean) return data;

  let changed = false;
  const next: JsonObject = { ...data };

  const patch = (key: string, field: string) => {
    const obj = asObject(data[key]);
    if (obj && typeof obj[field] === 'string') {
      next[key] = { ...obj, [field]: clean };
      changed = true;
    }
  };

  patch('run', 'sport');
  patch('strength', 'name');
  patch('ready', 'headline');
  patch('plan', 'name');
  patch('milestone', 'title');

  return changed ? next : data;
}
