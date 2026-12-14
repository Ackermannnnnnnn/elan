/**
 * Exercices au poids du corps qu'on peut aussi faire lesté (ceinture,
 * gilet, haltère entre les pieds…). En séance, la charge n'y est demandée
 * que si « Lesté » est coché ; sinon la série se note en répétitions seules.
 */
export const BODYWEIGHT_SLUGS: ReadonlySet<string> = new Set([
  "pompes",
  "pompes-genoux",
  "pompes-pike",
  "pompes-serrees",
  "pompes-pieds-sureleves",
  "pompes-mains-surelevees",
  "dips",
  "dips-banc",
  "tractions",
  "tractions-supination",
  "rowing-inverse",
  "squat-poids-du-corps",
  "squat-bulgare",
  "fentes-arriere",
  "fentes-avant",
  "montees-sur-banc",
  "pont-fessier",
  "pont-fessier-une-jambe",
  "mollets-debout",
  "releves-genoux-suspendu",
  "releves-jambes-sol",
  "extensions-lombaires",
  "crunch",
  "crunch-velo",
  "sit-up",
  "russian-twist",
  "superman",
  "burpees",
  "mountain-climbers",
]);

/**
 * Le poids du corps est-il la charge par défaut ? Oui pour les exercices de
 * la liste, et pour un exercice personnel sans matériel.
 */
export function isBodyweightExercise(exercise: {
  slug: string | null;
  owner_id: string | null;
  equipment: readonly string[];
}): boolean {
  if (exercise.owner_id !== null) return exercise.equipment.length === 0;
  return exercise.slug !== null && BODYWEIGHT_SLUGS.has(exercise.slug);
}

/** Lesté par défaut si une charge a déjà été notée (séance ou historique). */
export function startsWeighted(weights: readonly (number | null | undefined)[]): boolean {
  return weights.some((weight) => typeof weight === "number" && weight > 0);
}
