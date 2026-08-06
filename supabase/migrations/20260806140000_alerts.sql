-- Section D (expansion spec) — Alert lifecycle.
--
-- An advisory (existing) is CONTENT: drafted text, approved, published.
-- An alert (new) is a NOTIFICATION EVENT with a lifecycle: created, and then
-- whatever genuinely happens to it. They're kept as separate tables on
-- purpose -- an alert can exist with no advisory at all, and an advisory
-- doesn't need an alert to be published (rule 3's existing approval flow is
-- unchanged by this migration).
--
-- The event log (alert_events) is the source of truth for lifecycle state,
-- per the spec -- there is deliberately no mutable `status` column on
-- `alerts` for the app to drift out of sync with. alerts_with_status (a
-- view, same idiom as latest_hazard_states/latest_health_risks) derives
-- "current status" as the most recent event's type, computed live.
--
-- HONESTY CONSTRAINT: nothing in this migration or the app code that uses it
-- auto-inserts a 'sent' or 'received' event. Every event type here is only
-- ever written by an explicit human action (see app/alerts/actions.ts) --
-- there is no dispatcher yet (that's Section L), so an alert with no
-- recipients and no further events is exactly as far as "created" and
-- nothing more, and the UI must show that plainly rather than imply delivery.

-- users: recipient contact field. role/region_id/org already exist and
-- already cover "organization, role, region scope" for a recipient concept
-- (org has been on this table since MS2); phone is the one genuinely new
-- field. Not read by any code yet -- Section L would be the first consumer.
alter table public.users add column phone text;

comment on column public.users.phone is 'Recipient contact field for a future delivery channel (Section L) -- not integrated with any SMS/WhatsApp provider yet. Today only ever displayed for a human to read and act on manually.';

-- alerts ----------------------------------------------------------------------
-- Deliberately a snapshot, not a live join: disease/hazard/level/window are
-- copied from the source health_risk (and its hazard_state) at creation
-- time. An alert is a historical record of "we flagged this, with this
-- information, on this date" -- it must not silently change meaning if the
-- next ingestion run supersedes the health_risk it was created from.
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  disease text not null,
  hazard text not null check (hazard in ('drought', 'flood')),
  level text not null check (level in ('low', 'watch', 'warning', 'emergency')),
  window_start date not null,
  window_end date not null,
  health_risk_id uuid references public.health_risks(id) on delete set null,
  hazard_state_id uuid references public.hazard_states(id) on delete set null,
  advisory_id uuid references public.advisories(id) on delete set null,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (window_end >= window_start)
);

create index alerts_region_id_idx on public.alerts(region_id);
create index alerts_created_at_idx on public.alerts(created_at);
create index alerts_health_risk_id_idx on public.alerts(health_risk_id);

comment on table public.alerts is 'Section D: a notification event with a lifecycle, distinct from advisories (content). No status column -- see alerts_with_status. Never auto-created by the ingestion pipeline (point 5 policy question, 2026-08): an admin/health_officer creates one explicitly from an existing health_risk.';
comment on column public.alerts.advisory_id is 'Nullable -- an alert can exist with no advisory ever attached, and can have one linked after the fact once drafted.';

-- alert_events (append-only) ---------------------------------------------------
create table public.alert_events (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts(id) on delete cascade,
  event_type text not null check (
    event_type in ('created', 'sent', 'received', 'acknowledged', 'action_taken', 'outcome_recorded')
  ),
  actor uuid references public.users(id) on delete set null,
  comment text,
  recommended_action_id uuid references public.recommended_actions(id) on delete set null,
  created_at timestamptz not null default now()
);

create index alert_events_alert_id_idx on public.alert_events(alert_id, created_at desc);

comment on table public.alert_events is 'Append-only lifecycle log -- the source of truth for an alert''s current status (see alerts_with_status). actor is nullable for forward-compat with an eventual automated dispatcher (Section L); every row today has a real actor, since nothing writes here but explicit human actions in app/alerts/actions.ts.';
comment on column public.alert_events.recommended_action_id is 'Set when event_type=action_taken and the action performed corresponds to a specific recommended_actions row, rather than a free-text-only action.';

-- alert_recipients --------------------------------------------------------------
-- channel is free text today, not an enum of integrated providers -- 'dashboard'
-- (the only channel that's actually real: the recipient sees it by signing in
-- and visiting /alerts) is the honest default. sent_at/delivery_status stay
-- null/'pending' until a human records a real dispatch (Section L will
-- eventually flip these programmatically instead).
create table public.alert_recipients (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  role text check (role in ('admin', 'health_officer', 'drm', 'viewer')),
  organization text,
  region_id uuid references public.regions(id) on delete set null,
  channel text not null default 'dashboard' check (channel in ('dashboard', 'sms', 'email', 'whatsapp', 'other')),
  sent_at timestamptz,
  delivery_status text not null default 'pending' check (delivery_status in ('pending', 'sent', 'delivered', 'failed')),
  created_at timestamptz not null default now(),
  check (user_id is not null or role is not null or organization is not null)
);

create index alert_recipients_alert_id_idx on public.alert_recipients(alert_id);

comment on table public.alert_recipients is 'Section D models the recipient concept (a specific user, or a role+region broadcast target, or a named organization) so Section L can plug in a real channel later without a schema rewrite. No SMS/email/WhatsApp provider is integrated -- sent_at/delivery_status are only ever set by a human recording what they actually did.';

-- alerts_with_status: derived current status, live-computed from the most
-- recent alert_events row -- never a column the app could let drift out of
-- sync with the log it's supposed to summarize.
create view public.alerts_with_status
  with (security_invoker = true)
  as
  select
    a.*,
    coalesce(latest.event_type, 'created') as status,
    latest.created_at as status_at
  from public.alerts a
  left join lateral (
    select e.event_type, e.created_at
    from public.alert_events e
    where e.alert_id = a.id
    order by e.created_at desc, e.id desc
    limit 1
  ) latest on true;

comment on view public.alerts_with_status is 'alerts + derived status (the most recent alert_events.event_type for that alert). security_invoker so RLS on the base alerts table still governs who sees which rows.';

grant select on public.alerts_with_status to authenticated;

-- RLS ---------------------------------------------------------------------------
-- No anon policy on any of the three tables below, and none granted to anon
-- on alerts_with_status -- alerts are an operational layer, not public
-- content (point 6). RLS default-denies with no policy at all, same pattern
-- already used for ai_logs/review_queue.

alter table public.alerts enable row level security;

create policy "alerts_admin_all"
  on public.alerts for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

create policy "alerts_health_officer_read"
  on public.alerts for select
  to authenticated
  using (
    public.current_app_role() = 'health_officer'
    and region_id = public.current_app_region_id()
  );

create policy "alerts_health_officer_create"
  on public.alerts for insert
  to authenticated
  with check (
    public.current_app_role() = 'health_officer'
    and region_id = public.current_app_region_id()
  );

alter table public.alert_events enable row level security;

create policy "alert_events_admin_all"
  on public.alert_events for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

create policy "alert_events_health_officer_read"
  on public.alert_events for select
  to authenticated
  using (
    public.current_app_role() = 'health_officer'
    and exists (
      select 1 from public.alerts a
      where a.id = alert_events.alert_id
      and a.region_id = public.current_app_region_id()
    )
  );

create policy "alert_events_health_officer_insert"
  on public.alert_events for insert
  to authenticated
  with check (
    public.current_app_role() = 'health_officer'
    and exists (
      select 1 from public.alerts a
      where a.id = alert_events.alert_id
      and a.region_id = public.current_app_region_id()
    )
  );

alter table public.alert_recipients enable row level security;

create policy "alert_recipients_admin_all"
  on public.alert_recipients for all
  to authenticated
  using (public.current_app_role() = 'admin')
  with check (public.current_app_role() = 'admin');

create policy "alert_recipients_health_officer_read"
  on public.alert_recipients for select
  to authenticated
  using (
    public.current_app_role() = 'health_officer'
    and exists (
      select 1 from public.alerts a
      where a.id = alert_recipients.alert_id
      and a.region_id = public.current_app_region_id()
    )
  );

create policy "alert_recipients_health_officer_insert"
  on public.alert_recipients for insert
  to authenticated
  with check (
    public.current_app_role() = 'health_officer'
    and exists (
      select 1 from public.alerts a
      where a.id = alert_recipients.alert_id
      and a.region_id = public.current_app_region_id()
    )
  );
