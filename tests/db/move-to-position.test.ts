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

const SLUGS = ["developpe-couche-halteres", "curl-marteau", "crunch", "elevations-laterales"];

/** Séance en cours : 4 exercices de 3 séries ; renvoie les identifiants. */
async function seed(tx: Transaction, status = "in_progress") {
  const program = await tx.query<{ id: string }>(
    "insert into training_programs (name, structure, goal, sessions_per_week, is_active) values ('P', 'full_body', 'strength', 3, false) returning id",
  );
  const workout = await tx.query<{ id: string }>(
    "insert into workouts (program_id, name, weekday) values ($1, 'A', 1) returning id",
    [program.rows[0]?.id],
  );
  const workoutId = workout.rows[0]?.id as string;
  for (const [position, slug] of SLUGS.entries()) {
    await tx.query(
      "insert into workout_exercises (workout_id, exercise_id, position, target_sets, rep_min, rep_max) values ($1, $2, $3, 3, 8, 12)",
      [workoutId, ex[slug], position],
    );
  }
  const session = await tx.query<{ id: string }>(
    "insert into workout_sessions (workout_id, name, scheduled_on, status) values ($1, 'A', '2026-10-15', $2) returning id",
    [workoutId, status],
  );
  const sessionId = session.rows[0]?.id as string;
  const items: string[] = [];
  for (const [position, slug] of SLUGS.entries()) {
    const item = await tx.query<{ id: string }>(
      "insert into session_exercises (session_id, exercise_id, position, rep_min, rep_max, rest_seconds) values ($1, $2, $3, 8, 12, 90) returning id",
      [sessionId, ex[slug], position],
    );
    items.push(item.rows[0]?.id as string);
    await tx.query(
      "insert into workout_sets (session_id, exercise_id, set_number) select $1, $2, n from generate_series(1, 3) n",
      [sessionId, ex[slug]],
    );
  }
  return { sessionId, workoutId, items };
}

const order = async (tx: Transaction, sessionId: string) =>
  (
    await tx.query<{ slug: string; position: number; superset_with_next: boolean }>(
      "select l.slug, s.position, s.superset_with_next from session_exercises s join exercise_library l on l.id = s.exercise_id where s.session_id = $1 order by s.position",
      [sessionId],
    )
  ).rows;

const workoutOrder = async (tx: Transaction, workoutId: string) =>
  (
    await tx.query<{ slug: string; position: number; superset_with_next: boolean }>(
      "select l.slug, w.position, w.superset_with_next from workout_exercises w join exercise_library l on l.id = w.exercise_id where w.workout_id = $1 order by w.position",
      [workoutId],
    )
  ).rows;

const workoutItems = async (tx: Transaction, workoutId: string) =>
  (
    await tx.query<{ id: string }>(
      "select id from workout_exercises where workout_id = $1 order by position",
      [workoutId],
    )
  ).rows.map((row) => row.id);

describe("move_session_exercise_to", () => {
  it("passe du premier au dernier en une fois, et inversement", async () => {
    await asUser(db, alice, async (tx) => {
      const { sessionId, items } = await seed(tx);
      await tx.query("select move_session_exercise_to($1, 4)", [items[0]]);
      let rows = await order(tx, sessionId);
      expect(rows.map((row) => row.slug)).toEqual([
        "curl-marteau",
        "crunch",
        "elevations-laterales",
        "developpe-couche-halteres",
      ]);
      expect(rows.map((row) => row.position)).toEqual([0, 1, 2, 3]);

      await tx.query("select move_session_exercise_to($1, 1)", [items[0]]);
      rows = await order(tx, sessionId);
      expect(rows.map((row) => row.slug)).toEqual(SLUGS);
    });
  });

  it("place au milieu et borne les positions hors liste", async () => {
    await asUser(db, alice, async (tx) => {
      const { sessionId, items } = await seed(tx);
      await tx.query("select move_session_exercise_to($1, 2)", [items[3]]);
      expect((await order(tx, sessionId)).map((row) => row.slug)).toEqual([
        "developpe-couche-halteres",
        "elevations-laterales",
        "curl-marteau",
        "crunch",
      ]);
      await tx.query("select move_session_exercise_to($1, 99)", [items[0]]);
      await tx.query("select move_session_exercise_to($1, -3)", [items[2]]);
      expect((await order(tx, sessionId)).map((row) => row.slug)).toEqual([
        "crunch",
        "elevations-laterales",
        "curl-marteau",
        "developpe-couche-halteres",
      ]);
    });
  });

  it("rompt le superset quitté, garde ceux qui ne sont pas touchés", async () => {
    await asUser(db, alice, async (tx) => {
      const { sessionId, items } = await seed(tx);
      // 1+2 et 3+4 enchaînés ; le 1 part en dernier.
      await tx.query("update session_exercises set superset_with_next = true where id = any($1)", [
        [items[0], items[2]],
      ]);
      await tx.query("select move_session_exercise_to($1, 4)", [items[0]]);
      expect((await order(tx, sessionId)).map((row) => [row.slug, row.superset_with_next])).toEqual(
        [
          ["curl-marteau", false],
          ["crunch", true],
          ["elevations-laterales", false],
          ["developpe-couche-halteres", false],
        ],
      );
    });
  });

  it("refuse l'exercice d'un autre ou d'une séance terminée", async () => {
    const { items } = await asUser(db, alice, (tx) => seed(tx, "completed"), { commit: true });
    await expect(
      asUser(db, alice, (tx) => tx.query("select move_session_exercise_to($1, 1)", [items[1]])),
    ).rejects.toThrow(/sessionNotOpen/);
    await expect(
      asUser(db, bob, (tx) => tx.query("select move_session_exercise_to($1, 1)", [items[1]])),
    ).rejects.toThrow(/itemNotFound/);
  });
});

describe("move_workout_exercise_to", () => {
  it("déplace dans la séance type en une fois", async () => {
    await asUser(db, alice, async (tx) => {
      const { workoutId } = await seed(tx);
      const ids = await workoutItems(tx, workoutId);
      await tx.query("select move_workout_exercise_to($1, 4)", [ids[0]]);
      const rows = await workoutOrder(tx, workoutId);
      expect(rows.map((row) => row.slug)).toEqual([
        "curl-marteau",
        "crunch",
        "elevations-laterales",
        "developpe-couche-halteres",
      ]);
      expect(rows.map((row) => row.position)).toEqual([0, 1, 2, 3]);
    });
  });

  it("refuse la séance type d'un autre", async () => {
    const { workoutId } = await asUser(db, alice, (tx) => seed(tx), { commit: true });
    const ids = await asUser(db, alice, (tx) => workoutItems(tx, workoutId));
    await expect(
      asUser(db, bob, (tx) => tx.query("select move_workout_exercise_to($1, 1)", [ids[1]])),
    ).rejects.toThrow(/itemNotFound/);
  });
});
