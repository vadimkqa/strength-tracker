import type { Data, Exercise, SetEntry } from './data';

export type Variant = { id: string; name: string; archived?: boolean };
export type Equipment = { variants: Variant[]; defaultId: string; lastId?: string };
export type EquipmentLibrary = Record<string, Equipment>;

// Untagged sets and the existing increment key always belong to this identity.
// Naming it is explicit and never requires a historical workout migration.
export const ORIGINAL = 'original';
export function originalEquipment(): Equipment {
  return { variants: [{ id: ORIGINAL, name: 'Original' }], defaultId: ORIGINAL };
}
export const exerciseIdentity = (name: string) =>
  `exercise:${JSON.stringify(name.trim().replace(/\s+/g, ' ').toLowerCase())}`;
export const recordIdentity = (e: Exercise) =>
  typeof e.exerciseKey === 'string' && e.exerciseKey.trim()
    ? e.exerciseKey
    : exerciseIdentity(e.name);
export const equipmentKey = (parent: string, id = ORIGINAL) =>
  id === ORIGINAL ? parent : 'equipment:' + JSON.stringify([parent, id]);
export const performanceKey = (e: Exercise, source: SetEntry | Exercise = e) =>
  equipmentKey(recordIdentity(e), source.variantId);
export function equipmentName(data: Data, e: Exercise, source: Exercise | SetEntry = e) {
  return data.equipment?.[recordIdentity(e)]?.variants.find(
    (v) => v.id === (source.variantId ?? ORIGINAL),
  )?.name;
}
export function initialVariant(group: Equipment) {
  return group.variants.find((v) => !v.archived && v.id === group.lastId)?.id ?? group.defaultId;
}
export function validateEquipment(data: Data) {
  const fail = () => {
    throw Error('Invalid equipment variants. Original data has been preserved.');
  };
  const library = data.equipment;
  if (library !== undefined) {
    if (!library || typeof library !== 'object' || Array.isArray(library)) fail();
    for (const [key, group] of Object.entries(library)) {
      if (!key.trim() || !Array.isArray(group?.variants)) fail();
      const ids = new Set<string>();
      for (const v of group.variants) {
        if (
          typeof v?.id !== 'string' ||
          !v.id.trim() ||
          ids.has(v.id) ||
          typeof v.name !== 'string' ||
          !v.name.trim() ||
          (v.archived !== undefined && typeof v.archived !== 'boolean')
        )
          fail();
        ids.add(v.id);
      }
      const active = (id: string) => group.variants.some((v) => !v.archived && v.id === id);
      if (
        !ids.has(ORIGINAL) ||
        !active(group.defaultId) ||
        (group.lastId !== undefined && !active(group.lastId))
      )
        fail();
    }
  }
  for (const w of [...data.history, ...(data.active ? [data.active] : [])])
    for (const e of w.exercises) {
      const known = library?.[recordIdentity(e)]?.variants;
      for (const row of [e, ...e.sets])
        if (row.variantId !== undefined && !known?.some((v) => v.id === row.variantId)) fail();
    }
}
export function mergeEquipment(current?: EquipmentLibrary, incoming?: EquipmentLibrary) {
  if (!current && !incoming) return undefined;
  const merged = { ...incoming, ...current };
  for (const [key, group] of Object.entries(current || {})) {
    const variants = [...group.variants];
    for (const v of incoming?.[key]?.variants || []) {
      if (variants.some((x) => x.id === v.id)) continue;
      let name = v.name;
      for (let n = 2; variants.some((x) => x.name.toLowerCase() === name.toLowerCase()); n++)
        name = v.name + ' (' + n + ')';
      variants.push({ ...v, name });
    }
    merged[key] = { ...group, variants };
  }
  return merged;
}
