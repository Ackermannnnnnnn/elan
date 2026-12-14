-- =============================================================================
-- Déplacer un exercice directement à une position (phase 7)
--
-- Retour d'usage : passer un exercice de la 1re à la dernière place demandait
-- autant de touches ▲ ▼ que d'exercices. Ces deux fonctions placent l'exercice
-- à la position choisie (1 = premier) en une seule requête, pour la séance en
-- cours et pour la séance type. Un exercice déplacé sort de son superset, et
-- les supersets qu'il séparerait sont rompus, comme pour ▲ ▼.
-- =============================================================================

create function public.move_session_exercise_to(p_item_id uuid, p_position integer)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_item public.session_exercises;
  v_ids uuid[];
  v_from integer;
  v_to integer;
  v_count integer;
begin
  select * into v_item
  from public.session_exercises
  where id = p_item_id and user_id = v_user
  for update;
  if not found then
    raise exception 'itemNotFound' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.workout_sessions
    where id = v_item.session_id and user_id = v_user and status in ('in_progress', 'paused')
  ) then
    raise exception 'sessionNotOpen' using errcode = 'P0001';
  end if;

  select array_agg(id order by position, created_at) into v_ids
  from public.session_exercises
  where session_id = v_item.session_id and user_id = v_user;
  v_count := coalesce(array_length(v_ids, 1), 0);
  v_from := array_position(v_ids, v_item.id);
  v_to := least(greatest(coalesce(p_position, v_from), 1), v_count);
  if v_to = v_from then
    return v_item.session_id;
  end if;

  update public.session_exercises
  set superset_with_next = false
  where id = any (array[
    v_item.id,
    v_ids[v_from - 1],
    case when v_to > v_from then v_ids[v_to] else v_ids[v_to - 1] end
  ]) and superset_with_next;

  v_ids := array_remove(v_ids, v_item.id);
  v_ids := v_ids[1:v_to - 1] || v_item.id || v_ids[v_to:];

  update public.session_exercises s
  set position = (o.ordinality - 1)::smallint
  from unnest(v_ids) with ordinality as o(id, ordinality)
  where s.id = o.id and s.position is distinct from (o.ordinality - 1)::smallint;

  return v_item.session_id;
end;
$$;

revoke all on function public.move_session_exercise_to(uuid, integer) from public, anon;
grant execute on function public.move_session_exercise_to(uuid, integer) to authenticated;

create function public.move_workout_exercise_to(p_item_id uuid, p_position integer)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_item public.workout_exercises;
  v_ids uuid[];
  v_from integer;
  v_to integer;
  v_count integer;
begin
  select * into v_item
  from public.workout_exercises
  where id = p_item_id and user_id = v_user
  for update;
  if not found then
    raise exception 'itemNotFound' using errcode = 'P0002';
  end if;

  select array_agg(id order by position, created_at) into v_ids
  from public.workout_exercises
  where workout_id = v_item.workout_id and user_id = v_user;
  v_count := coalesce(array_length(v_ids, 1), 0);
  v_from := array_position(v_ids, v_item.id);
  v_to := least(greatest(coalesce(p_position, v_from), 1), v_count);
  if v_to = v_from then
    return v_item.workout_id;
  end if;

  update public.workout_exercises
  set superset_with_next = false
  where id = any (array[
    v_item.id,
    v_ids[v_from - 1],
    case when v_to > v_from then v_ids[v_to] else v_ids[v_to - 1] end
  ]) and superset_with_next;

  v_ids := array_remove(v_ids, v_item.id);
  v_ids := v_ids[1:v_to - 1] || v_item.id || v_ids[v_to:];

  update public.workout_exercises w
  set position = (o.ordinality - 1)::smallint
  from unnest(v_ids) with ordinality as o(id, ordinality)
  where w.id = o.id and w.position is distinct from (o.ordinality - 1)::smallint;

  return v_item.workout_id;
end;
$$;

revoke all on function public.move_workout_exercise_to(uuid, integer) from public, anon;
grant execute on function public.move_workout_exercise_to(uuid, integer) to authenticated;
