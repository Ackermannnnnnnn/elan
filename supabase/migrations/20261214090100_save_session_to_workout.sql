-- =============================================================================
-- Enregistrer une séance comme séance type (phase 7)
--
-- Retour d'usage : les changements faits pendant la séance (exercice changé,
-- ajouté, retiré, ordre, nombre de séries, repos, supersets) disparaissaient
-- à la séance suivante. Cette fonction recopie la séance dans une séance type
-- — celle d'origine, ou une nouvelle créée juste avant — en une requête.
-- Les séries, charges et répétitions réalisées ne sont pas touchées.
-- =============================================================================

create function public.save_session_to_workout(p_session_id uuid, p_workout_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_count integer;
begin
  if not exists (
    select 1 from public.workout_sessions where id = p_session_id and user_id = v_user
  ) then
    raise exception 'itemNotFound' using errcode = 'P0002';
  end if;
  perform 1 from public.workouts where id = p_workout_id and user_id = v_user for update;
  if not found then
    raise exception 'itemNotFound' using errcode = 'P0002';
  end if;

  select count(*) into v_count
  from public.session_exercises
  where session_id = p_session_id and user_id = v_user;
  if v_count = 0 then
    raise exception 'emptySession' using errcode = 'P0001';
  end if;
  if v_count > 20 then
    raise exception 'tooManyExercises' using errcode = 'P0001';
  end if;

  -- Ce qui était propre à la séance type (notes, exercice d'origine) est gardé
  -- pour les exercices qui y restent. Suppression et recopie en une instruction.
  with previous as (
    delete from public.workout_exercises
    where workout_id = p_workout_id and user_id = v_user
    returning exercise_id, notes, replaced_exercise_id
  )
  insert into public.workout_exercises (
    user_id, workout_id, exercise_id, position, target_sets, rep_min, rep_max,
    rest_seconds, superset_with_next, notes, replaced_exercise_id
  )
  select
    v_user,
    p_workout_id,
    s.exercise_id,
    (row_number() over (order by s.position, s.created_at) - 1)::smallint,
    least(greatest(coalesce(sets.n, 0), 1), 12)::smallint,
    s.rep_min,
    s.rep_max,
    s.rest_seconds,
    s.superset_with_next,
    p.notes,
    coalesce(p.replaced_exercise_id, s.replaced_exercise_id)
  from public.session_exercises s
  left join lateral (
    select count(*)::integer as n
    from public.workout_sets w
    where w.session_id = s.session_id and w.exercise_id = s.exercise_id and w.user_id = v_user
  ) sets on true
  left join (select distinct on (exercise_id) * from previous) p on p.exercise_id = s.exercise_id
  where s.session_id = p_session_id and s.user_id = v_user;

  -- Le dernier exercice ne s'enchaîne avec rien.
  update public.workout_exercises
  set superset_with_next = false
  where workout_id = p_workout_id and user_id = v_user and superset_with_next
    and position = (
      select max(position) from public.workout_exercises
      where workout_id = p_workout_id and user_id = v_user
    );

  update public.workouts set updated_at = now() where id = p_workout_id and user_id = v_user;
  return p_workout_id;
end;
$$;

revoke all on function public.save_session_to_workout(uuid, uuid) from public, anon;
grant execute on function public.save_session_to_workout(uuid, uuid) to authenticated;
