-- ================================================================
-- IRON LOG — Supabase Schema
-- Run in: Supabase SQL Editor or via `supabase db push`
-- ================================================================

-- ── EXTENSIONS ──────────────────────────────────────────────────
create extension if not exists "uuid-ossp";
create extension if not exists "pg_cron";       -- for scheduled jobs

-- ── TYPES ───────────────────────────────────────────────────────
create type subscription_tier as enum ('free', 'iron_pro', 'trainer_pro');
create type subscription_status as enum ('active', 'paused', 'cancelled', 'expired');
create type plan_type as enum ('strength', 'hypertrophy', 'fat_loss', 'athletic', 'general');
create type muscle_group as enum ('chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'cardio');

-- ── PROFILES ────────────────────────────────────────────────────
create table profiles (
  id                      uuid references auth.users(id) on delete cascade primary key,
  email                   text,
  full_name               text,
  avatar_url              text,
  goal                    text,
  fitness_level           text,               -- beginner | intermediate | advanced
  days_per_week           int default 3,
  subscription_tier       subscription_tier default 'free',
  ai_messages_this_month  int default 0,
  streak_days             int default 0,
  last_workout_date       date,
  is_trainer              boolean default false,
  razorpay_customer_id    text,               -- Razorpay contact id
  created_at              timestamptz default now(),
  updated_at              timestamptz default now()
);

-- Auto-create profile on signup
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ── SUBSCRIPTIONS ───────────────────────────────────────────────
create table subscriptions (
  id                    uuid default uuid_generate_v4() primary key,
  user_id               uuid references profiles(id) on delete cascade not null,
  razorpay_sub_id       text unique,          -- sub_xxx from Razorpay
  razorpay_plan_id      text,
  plan_key              text,                 -- iron_monthly | iron_yearly | trainer_monthly | trainer_yearly
  status                subscription_status default 'active',
  tier                  subscription_tier not null,
  current_period_start  timestamptz,
  current_period_end    timestamptz,
  cancel_at_period_end  boolean default false,
  created_at            timestamptz default now(),
  updated_at            timestamptz default now()
);

-- ── MARKETPLACE PURCHASES (one-time) ────────────────────────────
create table purchases (
  id                  uuid default uuid_generate_v4() primary key,
  user_id             uuid references profiles(id) on delete cascade not null,
  marketplace_plan_id uuid,                   -- FK added below after marketplace_plans table
  razorpay_order_id   text unique,
  razorpay_payment_id text,
  amount_paise        int not null,
  status              text default 'pending', -- pending | captured | failed
  created_at          timestamptz default now()
);

-- ── EXERCISE LIBRARY ────────────────────────────────────────────
create table exercises (
  id          uuid default uuid_generate_v4() primary key,
  name        text not null,
  muscle      muscle_group not null,
  equipment   text[],                         -- barbell | dumbbell | machine | bodyweight
  instructions text,
  video_url   text,
  is_custom   boolean default false,
  created_by  uuid references profiles(id),
  created_at  timestamptz default now()
);

-- ── TRAINING PLANS ──────────────────────────────────────────────
create table training_plans (
  id          uuid default uuid_generate_v4() primary key,
  user_id     uuid references profiles(id) on delete cascade not null,
  name        text not null,
  description text,
  goal        plan_type,
  weeks       int default 8,
  days_per_week int,
  is_active   boolean default false,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- ── WORKOUT DAYS (within a plan) ────────────────────────────────
create table workout_days (
  id          uuid default uuid_generate_v4() primary key,
  plan_id     uuid references training_plans(id) on delete cascade not null,
  day_name    text not null,                  -- Push A, Pull A, Legs A...
  day_order   int not null,
  day_label   text                            -- MON, TUE...
);

-- ── WORKOUT EXERCISES (within a day) ────────────────────────────
create table workout_exercises (
  id           uuid default uuid_generate_v4() primary key,
  workout_day_id uuid references workout_days(id) on delete cascade not null,
  exercise_id  uuid references exercises(id) not null,
  sets         int default 3,
  reps         int default 10,
  rest_seconds int default 60,
  weight_kg    numeric(6,2) default 0,
  order_index  int not null
);

-- ── WORKOUT SESSIONS (completed workouts log) ────────────────────
create table workout_sessions (
  id              uuid default uuid_generate_v4() primary key,
  user_id         uuid references profiles(id) on delete cascade not null,
  plan_id         uuid references training_plans(id),
  workout_day_id  uuid references workout_days(id),
  started_at      timestamptz default now(),
  completed_at    timestamptz,
  duration_minutes int,
  total_volume_kg  numeric(10,2),
  notes           text
);

-- ── SET LOGS (individual sets within a session) ──────────────────
create table set_logs (
  id                  uuid default uuid_generate_v4() primary key,
  session_id          uuid references workout_sessions(id) on delete cascade not null,
  exercise_id         uuid references exercises(id) not null,
  set_number          int not null,
  reps_completed      int,
  weight_kg           numeric(6,2),
  is_pr               boolean default false,
  logged_at           timestamptz default now()
);

-- ── PERSONAL RECORDS ────────────────────────────────────────────
create table personal_records (
  id            uuid default uuid_generate_v4() primary key,
  user_id       uuid references profiles(id) on delete cascade not null,
  exercise_id   uuid references exercises(id) not null,
  weight_kg     numeric(6,2) not null,
  reps          int,
  achieved_at   timestamptz default now(),
  unique (user_id, exercise_id)
);

-- ── MARKETPLACE PLANS ────────────────────────────────────────────
create table marketplace_plans (
  id              uuid default uuid_generate_v4() primary key,
  trainer_id      uuid references profiles(id) on delete cascade not null,
  name            text not null,
  description     text,
  goal            plan_type,
  level           text,                       -- beginner | intermediate | advanced | all
  weeks           int,
  days_per_week   int,
  price_paise     int not null default 0,     -- 0 = free
  cover_image_url text,
  is_published    boolean default false,
  downloads       int default 0,
  avg_rating      numeric(3,2) default 0,
  review_count    int default 0,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

-- Add FK now that marketplace_plans exists
alter table purchases
  add constraint purchases_marketplace_plan_id_fkey
  foreign key (marketplace_plan_id)
  references marketplace_plans(id);

-- ── MARKETPLACE REVIEWS ──────────────────────────────────────────
create table marketplace_reviews (
  id          uuid default uuid_generate_v4() primary key,
  plan_id     uuid references marketplace_plans(id) on delete cascade,
  user_id     uuid references profiles(id) on delete cascade,
  rating      int check (rating between 1 and 5),
  review_text text,
  created_at  timestamptz default now(),
  unique (plan_id, user_id)
);

-- ── AI COACH CONVERSATIONS ───────────────────────────────────────
create table ai_conversations (
  id          uuid default uuid_generate_v4() primary key,
  user_id     uuid references profiles(id) on delete cascade not null,
  messages    jsonb default '[]',             -- [{role, content}]
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- ── TRAINER → CLIENT RELATIONSHIPS ──────────────────────────────
create table trainer_clients (
  id          uuid default uuid_generate_v4() primary key,
  trainer_id  uuid references profiles(id) on delete cascade not null,
  client_id   uuid references profiles(id) on delete cascade not null,
  assigned_plan_id uuid references training_plans(id),
  status      text default 'active',          -- active | paused | ended
  joined_at   timestamptz default now(),
  unique (trainer_id, client_id)
);

-- ── PUSH NOTIFICATION TOKENS ─────────────────────────────────────
create table push_tokens (
  id          uuid default uuid_generate_v4() primary key,
  user_id     uuid references profiles(id) on delete cascade not null,
  token       text not null,
  platform    text not null,                  -- ios | android | web
  created_at  timestamptz default now(),
  unique (user_id, token)
);

-- ── NOTIFICATIONS LOG ────────────────────────────────────────────
create table notifications (
  id          uuid default uuid_generate_v4() primary key,
  user_id     uuid references profiles(id) on delete cascade not null,
  title       text not null,
  body        text not null,
  type        text,                           -- workout_reminder | streak | payment | system
  read        boolean default false,
  data        jsonb,
  created_at  timestamptz default now()
);

-- ================================================================
-- SEED: Exercise Library
-- ================================================================
insert into exercises (name, muscle, equipment) values
  ('Bench Press',           'chest',     array['barbell']),
  ('Incline DB Press',      'chest',     array['dumbbell']),
  ('Dips',                  'chest',     array['bodyweight']),
  ('Cable Fly',             'chest',     array['machine']),
  ('Back Squat',            'legs',      array['barbell']),
  ('Leg Press',             'legs',      array['machine']),
  ('Romanian Deadlift',     'legs',      array['barbell', 'dumbbell']),
  ('Bulgarian Split Squat', 'legs',      array['dumbbell']),
  ('Hip Thrust',            'legs',      array['barbell']),
  ('Deadlift',              'back',      array['barbell']),
  ('Pull-Up',               'back',      array['bodyweight']),
  ('Barbell Row',           'back',      array['barbell']),
  ('Lat Pulldown',          'back',      array['machine']),
  ('Dumbbell Row',          'back',      array['dumbbell']),
  ('Overhead Press',        'shoulders', array['barbell']),
  ('Lateral Raise',         'shoulders', array['dumbbell']),
  ('Face Pull',             'shoulders', array['machine']),
  ('Tricep Pushdown',       'arms',      array['machine']),
  ('Skull Crusher',         'arms',      array['barbell']),
  ('Bicep Curl',            'arms',      array['barbell', 'dumbbell']),
  ('Hammer Curl',           'arms',      array['dumbbell']),
  ('Plank',                 'core',      array['bodyweight']),
  ('Ab Wheel',              'core',      array['bodyweight']),
  ('Cable Crunch',          'core',      array['machine']);

-- ================================================================
-- ROW LEVEL SECURITY
-- ================================================================
alter table profiles             enable row level security;
alter table subscriptions        enable row level security;
alter table purchases            enable row level security;
alter table training_plans       enable row level security;
alter table workout_days         enable row level security;
alter table workout_exercises    enable row level security;
alter table workout_sessions     enable row level security;
alter table set_logs             enable row level security;
alter table personal_records     enable row level security;
alter table marketplace_plans    enable row level security;
alter table marketplace_reviews  enable row level security;
alter table ai_conversations     enable row level security;
alter table trainer_clients      enable row level security;
alter table push_tokens          enable row level security;
alter table notifications        enable row level security;
alter table exercises            enable row level security;

-- Profiles: users see/edit only their own
create policy "profiles: own read"   on profiles for select using (auth.uid() = id);
create policy "profiles: own update" on profiles for update using (auth.uid() = id);

-- Training plans: users own their plans
create policy "plans: own all"       on training_plans for all using (auth.uid() = user_id);
create policy "workout_days: via plan" on workout_days for all
  using (exists (select 1 from training_plans where id = workout_days.plan_id and user_id = auth.uid()));
create policy "workout_exercises: via day" on workout_exercises for all
  using (exists (
    select 1 from workout_days wd
    join training_plans tp on tp.id = wd.plan_id
    where wd.id = workout_exercises.workout_day_id and tp.user_id = auth.uid()
  ));

-- Sessions + logs
create policy "sessions: own all"    on workout_sessions  for all using (auth.uid() = user_id);
create policy "set_logs: via session" on set_logs for all
  using (exists (select 1 from workout_sessions where id = set_logs.session_id and user_id = auth.uid()));

-- PRs
create policy "prs: own all"         on personal_records  for all using (auth.uid() = user_id);

-- Subscriptions + purchases
create policy "subs: own read"       on subscriptions     for select using (auth.uid() = user_id);
create policy "purchases: own read"  on purchases         for select using (auth.uid() = user_id);

-- Marketplace: published plans are public, trainers manage their own
create policy "market: public read"  on marketplace_plans for select using (is_published = true);
create policy "market: trainer own"  on marketplace_plans for all   using (auth.uid() = trainer_id);

-- Reviews: public read, own write
create policy "reviews: public read" on marketplace_reviews for select using (true);
create policy "reviews: own write"   on marketplace_reviews for insert with check (auth.uid() = user_id);

-- AI conversations: private
create policy "ai: own all"          on ai_conversations  for all using (auth.uid() = user_id);

-- Trainer-client
create policy "tc: trainer or client" on trainer_clients  for select
  using (auth.uid() = trainer_id or auth.uid() = client_id);
create policy "tc: trainer manage"   on trainer_clients   for all using (auth.uid() = trainer_id);

-- Push tokens + notifications
create policy "push: own all"        on push_tokens       for all using (auth.uid() = user_id);
create policy "notifs: own read"     on notifications     for select using (auth.uid() = user_id);

-- Exercises: public read
create policy "exercises: public"    on exercises         for select using (true);
create policy "exercises: own custom" on exercises        for all
  using (is_custom = false or created_by = auth.uid());

-- ================================================================
-- FUNCTIONS & TRIGGERS
-- ================================================================

-- Update streak on workout completion
create or replace function update_streak_on_session()
returns trigger language plpgsql security definer as $$
declare
  last_date date;
begin
  if new.completed_at is null then return new; end if;
  select last_workout_date into last_date from profiles where id = new.user_id;
  if last_date = current_date - 1 then
    update profiles set streak_days = streak_days + 1, last_workout_date = current_date where id = new.user_id;
  elsif last_date = current_date then
    -- same day, no change
  else
    update profiles set streak_days = 1, last_workout_date = current_date where id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger on_session_completed
  after update on workout_sessions
  for each row when (old.completed_at is null and new.completed_at is not null)
  execute function update_streak_on_session();

-- Check and update PR on new set_log
create or replace function check_personal_record()
returns trigger language plpgsql security definer as $$
declare
  v_user_id uuid;
  existing_pr numeric;
begin
  select user_id into v_user_id from workout_sessions where id = new.session_id;
  select weight_kg into existing_pr from personal_records
    where user_id = v_user_id and exercise_id = new.exercise_id;
  if existing_pr is null or new.weight_kg > existing_pr then
    insert into personal_records (user_id, exercise_id, weight_kg, reps, achieved_at)
    values (v_user_id, new.exercise_id, new.weight_kg, new.reps_completed, now())
    on conflict (user_id, exercise_id) do update
      set weight_kg = new.weight_kg, reps = new.reps_completed, achieved_at = now();
    update set_logs set is_pr = true where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_set_logged
  after insert on set_logs
  for each row execute function check_personal_record();

-- Update marketplace avg_rating on review
create or replace function update_plan_rating()
returns trigger language plpgsql as $$
begin
  update marketplace_plans set
    avg_rating   = (select avg(rating) from marketplace_reviews where plan_id = new.plan_id),
    review_count = (select count(*) from marketplace_reviews where plan_id = new.plan_id)
  where id = new.plan_id;
  return new;
end;
$$;

create trigger on_review_insert
  after insert or update on marketplace_reviews
  for each row execute function update_plan_rating();

-- Monthly AI message count reset (called by cron endpoint)
create or replace function reset_ai_message_counts()
returns void language plpgsql security definer as $$
begin
  update profiles set ai_messages_this_month = 0;
end;
$$;
