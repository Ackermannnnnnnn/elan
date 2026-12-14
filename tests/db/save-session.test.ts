import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestDatabase, createUser } from "./harness";

let db: PGlite;
let alice: string;
let bob: string;
const ex: Record<string, string> = {};

beforeAll(async () => {
  db = await createTestDatabase();
  alice = await createUser(db, "alice@example.test");
  bob = await createUser(db, "bob@example.test");
  const { rows } = await db.query<{ slug: string; id: string }>(
    "select slug, id from exercise_library where owner_id is null",
  );
  for (const row of rows) ex[row.slug] = row.id;
});

/** Séance type A (développé couché, curl, crunch) et une séance en cours tirée d'elle. */
async function seed(tx: Transaction) {
  const program = await tx.query<{ id: string }>(
    "insert into training_programs (name, structure, goal, sessions_per_week, is_active) values ('P', 'full_body', 'strength', 3, false) returning id",
  );
  const workout = await tx.query<{ id: string }>(
    "insert into workouts (program_id, name, weekday) values ($1, 'A', 1) returning id",
    [program.rows[0]?.id],
  );
  const workoutId = workout.rows[0]?.id as string;
  for (const [position, slug] of [
    "developpe-couche-halteres",
    "curl-marteau",
    "crunch",
  ].entries()) {
    await tx.query(
      "insert into workout_exercises (workout_id, exercise_id, position, target_sets, rep_min, rep_max, rest_seconds, notes) values ($1, $2, $3, 3, 8, 12, 90, $4)",
      [workoutId, ex[slug], position, slug === "curl-marteau" ? "banc 3" : null],
    );
  }
  const session = await tx.query<{ id: string }>(
    "insert into workout_sessions (workout_id, name, scheduled_on, status) values ($1, 'A', '2026-12-14', 'in_progress') returning id",
    [workoutId],
  );
  const sessionId = session.rows[0]?.id as string;
  // Pendant la séance : développé couché remplacé par l'écarté à la poulie, placé
  // en dernier ; crunch retiré ; élévations latérales ajoutées (4 séries, 60 s).
  const plan = [
    { slug: "elevations-laterales", sets: 4, rest: 60, superset: true },
    { slug: "curl-marteau", sets: 3, rest: 90, superset: false },
    { slug: "ecarte-poulie", sets: 2, rest: 120, superset: true },
  ];
  for (const [position, item] of plan.entries()) {
    await tx.query(
      "insert into session_exercises (session_id, exercise_id, position, rep_min, rep_max, rest_seconds, superset_with_next) values ($1, $2, $3, 10, 15, $4, $5)",
      [sessionId, ex[item.slug], position, item.rest, item.superset],
    );
    await tx.query(
      "insert into workout_sets (session_id, exercise_id, set_number) select $1, $2, n from generate_series(1, $3::int) n",
      [sessionId, ex[item.slug], item.sets],
    );
  }
  return { workoutId, sessionId };
}

const template = async (tx: Transaction, workoutId: string) =>
  (
    await tx.query<{
      slug: string;
      position: number;
      target_sets: number;
      rest_seconds: number;
      superset_with_next: boolean;
      notes: string | null;
    }>(
      "select l.slug, w.position, w.target_sets, w.rest_seconds, w.superset_with_next, w.notes from workout_exercises w join exercise_library l on l.id = w.exercise_id where w.workout_id = $1 order by w.position",
      [workoutId],
    )
  ).rows;

describe("save_session_to_workout", () => {
  it("recopie exercices, ordre, séries, repos et supersets dans la séance type", async () => {
    await asUser(db, alice, async (tx) => {
      const { workoutId, sessionId } = await seed(tx);
      await tx.query("select save_session_to_workout($1, $2)", [sessionId, workoutId]);
      expect(await template(tx, workoutId)).toEqual([
        {
          slug: "elevations-laterales",
          position: 0,
          target_sets: 4,
          rest_seconds: 60,
          superset_with_next: true,
          notes: null,
        },
        {
          slug: "curl-marteau",
          position: 1,
          target_sets: 3,
          rest_seconds: 90,
          superset_with_next: false,
          notes: "banc 3",
        },
        {
          // Dernier exercice : plus enchaîné avec rien.
          slug: "ecarte-poulie",
          position: 2,
          target_sets: 2,
          rest_seconds: 120,
          superset_with_next: false,
          notes: null,
        },
      ]);
      // Les séries réalisées ne bougent pas.
      const sets = await tx.query(
        "select count(*)::int as n from workout_sets where session_id = $1",
        [sessionId],
      );
      expect(sets.rows[0]).toEqual({ n: 9 });
    });
  });

  it("remplit une nouvelle séance type, et peut être relancé sans erreur", async () => {
    await asUser(db, alice, async (tx) => {
      const { sessionId } = await seed(tx);
      const program = await tx.query<{ id: string }>(
        "insert into training_programs (name, structure, goal, sessions_per_week, is_active) values ('Q', 'custom', 'strength', 1, false) returning id",
      );
      const created = await tx.query<{ id: string }>(
        "insert into workouts (program_id, name) values ($1, 'Nouvelle') returning id",
        [program.rows[0]?.id],
      );
      const newId = created.rows[0]?.id as string;
      await tx.query("select save_session_to_workout($1, $2)", [sessionId, newId]);
      await tx.query("select save_session_to_workout($1, $2)", [sessionId, newId]);
      expect((await template(tx, newId)).map((row) => row.slug)).toEqual([
        "elevations-laterales",
        "curl-marteau",
        "ecarte-poulie",
      ]);
    });
  });

  it("refuse la séance ou la séance type d'un autre", async () => {
    const { workoutId, sessionId } = await asUser(db, alice, (tx) => seed(tx), { commit: true });
    await expect(
      asUser(db, bob, (tx) =>
        tx.query("select save_session_to_workout($1, $2)", [sessionId, workoutId]),
      ),
    ).rejects.toThrow(/itemNotFound/);
  });
});
