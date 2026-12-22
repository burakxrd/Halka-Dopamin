create table if not exists public.users (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  email         text not null unique,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

create table if not exists public.password_resets (
  token_hash text primary key,
  user_id    uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz
);

create index if not exists password_resets_user_id_idx on public.password_resets(user_id);

-- Apple ile giris: Apple kimligi saklanir; yalnizca Apple ile acilan hesaplarin sifresi olmaz.
alter table public.users add column if not exists apple_sub text unique;
alter table public.users alter column password_hash drop not null;

-- Canim cekiyor: her dalganin sonucu ve kullanicinin kendine notu
create table if not exists public.cravings (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users(id) on delete cascade,
  type          text not null,
  outcome       text not null,
  alternative   text,
  notify_circle boolean not null default false,
  created_at    timestamptz not null default now()
);
create index if not exists cravings_user_created_idx on public.cravings(user_id, created_at desc);

create table if not exists public.craving_notes (
  user_id    uuid primary key references public.users(id) on delete cascade,
  note       text not null,
  updated_at timestamptz not null default now()
);

alter table public.cravings enable row level security;
alter table public.craving_notes enable row level security;

-- Odak seanslari
create table if not exists public.focus_sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.users(id) on delete cascade,
  task            text,
  planned_minutes int not null,
  actual_minutes  int not null,
  task_done       boolean, -- "Bitti" / "Yarin devam"; cevaplanmadiysa null
  started_at      timestamptz not null,
  created_at      timestamptz not null default now()
);
create index if not exists focus_sessions_user_started_idx on public.focus_sessions(user_id, started_at desc);

alter table public.focus_sessions enable row level security;

-- Aliskanliklar: kategoriler, aliskanliklar, gunluk kayitlar
create table if not exists public.habit_categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  name       text not null,
  sort       int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.habits (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users(id) on delete cascade,
  category_id   uuid references public.habit_categories(id) on delete set null,
  name          text not null,
  icon          text not null,
  color         text not null,
  kind          text not null,      -- build / quit
  measure       text not null,      -- check / count / duration / max / average
  target        numeric,
  unit          text,
  frequency     text not null,      -- daily / days / weekly / monthly / interval
  freq_days     smallint[],         -- 0 = pazartesi
  freq_count    int,
  anchor        text,               -- "Sundan sonra yap"
  mini          text,
  reminder_time text,               -- 'HH:MM'
  archived_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists habits_user_idx on public.habits(user_id);
create index if not exists habits_category_idx on public.habits(category_id); -- kategori silinince aliskanliklari bulmak icin

create table if not exists public.habit_logs (
  habit_id   uuid not null references public.habits(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  day        date not null,
  value      numeric not null default 0,
  status     text,                  -- done / mini / null (sayac henuz dolmadi)
  updated_at timestamptz not null default now(),
  primary key (habit_id, day)
);
create index if not exists habit_logs_user_day_idx on public.habit_logs(user_id, day);

-- Gun notlari: gunu kapat (ruh hali, niyet), seri kirilinca neden, "dun aslinda yaptim"
create table if not exists public.day_notes (
  user_id     uuid not null references public.users(id) on delete cascade,
  day         date not null,
  mood        text,
  intention   text,
  miss_reason text,
  repaired    boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (user_id, day)
);

-- Kullanici tercihleri (Bugun'u duzenle, moduller, bildirimler ...)
create table if not exists public.user_prefs (
  user_id    uuid primary key references public.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.habit_categories enable row level security;
alter table public.habits enable row level security;
-- Sayili aliskanliklarda her dokunusta eklenen miktar (bos: olcume gore varsayilan)
alter table public.habits add column if not exists step numeric;
-- Sayili aliskanlikta hedef dolunca sayim surer mi (varsayilan: surer, eski davranis)
alter table public.habits add column if not exists allow_over boolean not null default true;
-- Profil fotografi: istemcide kucultulmus resim (data:image/...;base64)
alter table public.users add column if not exists avatar text;
alter table public.habit_logs enable row level security;
alter table public.day_notes enable row level security;
alter table public.user_prefs enable row level security;

-- Kucuk cember: sessiz destek. Uyeler birbirinin yalnizca gun durumunu gorur.
create table if not exists public.circles (
  id         uuid primary key default gen_random_uuid(),
  goal       text, -- grubun kendi belirledigi ortak hedef; bos ise henuz belirlenmedi
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.circle_members (
  circle_id       uuid not null references public.circles(id) on delete cascade,
  user_id         uuid not null references public.users(id) on delete cascade,
  paused          boolean not null default false,  -- "Bu hafta ara veriyorum"
  notify_struggle boolean not null default true,   -- "Zorlanirsam haber ver"
  joined_at       timestamptz not null default now(),
  primary key (circle_id, user_id)
);

-- Bir kisi birden fazla arkadas grubunda olabilir (en fazla CIRCLE_MAX_PER_USER; sayim kilit altinda yapilir).
-- Eski "kisi basina tek grup" kurali kalkar; veri silinmez.
alter table public.circle_members drop constraint if exists circle_members_user_id_key;
create index if not exists circle_members_user_idx on public.circle_members(user_id);

create table if not exists public.circle_invites (
  code       text primary key,
  circle_id  uuid not null references public.circles(id) on delete cascade,
  created_by uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz
);

create table if not exists public.circle_supports (
  circle_id  uuid not null references public.circles(id) on delete cascade,
  from_user  uuid not null references public.users(id) on delete cascade,
  to_user    uuid not null references public.users(id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (circle_id, from_user, to_user, day)
);

create table if not exists public.circle_goal_marks (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id   uuid not null references public.users(id) on delete cascade,
  day       date not null,
  primary key (circle_id, user_id, day)
);

alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_invites enable row level security;
alter table public.circle_supports enable row level security;
alter table public.circle_goal_marks enable row level security;

-- Supabase public semasini REST API ile disari acar. RLS acik ve policy yokken
-- anon/authenticated roller bu tablolara erisemez; sunucumuz postgres rolüyle baglandigi icin etkilenmez.
alter table public.users enable row level security;
alter table public.password_resets enable row level security;

-- Arkadaslar: yapilanlari paylasma, durtme, birlikte oynanan oyunlar
alter table public.circle_members add column if not exists share_habits boolean not null default true;
-- Bu grupta gorunecek aliskanliklar; bos (null): hepsi. Silinen aliskanligin kimligi kalsa da hicbir seyle eslesmez.
alter table public.circle_members add column if not exists shared_habits uuid[];

-- "Yarin yapmak istedigin": ertesi gun Bugun ekraninda isaretlenir (not, yazildigi gune aittir)
alter table public.day_notes add column if not exists intention_done boolean not null default false;
-- Atlanan gun ("Bugünü atla", tatil modu): seriyi bozmaz, yuzdeye girmez. Tatilin gelecek gunleri de onceden yazilir
alter table public.day_notes add column if not exists off boolean not null default false;

-- Ortak hedefi grup kendisi belirler; hazir hedef yok. Eski hazir hedef bir kez temizlenir:
-- varsayilan deger hala 22:00 hedefiyse calisir, sonra varsayilan kalktigi icin bir daha calismaz.
alter table public.circles alter column goal drop not null;
do $$
begin
  if (select column_default from information_schema.columns
       where table_schema = 'public' and table_name = 'circles' and column_name = 'goal') like '%22:00%' then
    alter table public.circles alter column goal drop default;
    update public.circles set goal = null
     where goal in ('Saat 22:00’den sonra telefonu yatak odasına almamak', 'Telefon 22:00’de yatak odasının dışında');
  end if;
end $$;

create table if not exists public.circle_pokes (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles(id) on delete cascade,
  from_user  uuid not null references public.users(id) on delete cascade,
  to_user    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at    timestamptz
);
create index if not exists circle_pokes_to_idx on public.circle_pokes(to_user, created_at desc);
-- Geri durtme mi: geri durtmeye yeniden "Geri durt" onerilmez, karsilikli durtme sonsuza gitmez
alter table public.circle_pokes add column if not exists is_reply boolean not null default false;
-- Alan kisi bildirimi sildi. Satir durur: "30 dakikada bir dürtme" siniri bu kayittan okunur
alter table public.circle_pokes add column if not exists hidden_at timestamptz;

create table if not exists public.games (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles(id) on delete cascade,
  type       text not null,           -- chess / pairs / word
  player1    uuid not null references public.users(id) on delete cascade,
  player2    uuid not null references public.users(id) on delete cascade,
  turn       uuid,
  status     text not null default 'active', -- active / finished
  winner     uuid,                    -- beraberlikte null
  reason     text,
  state      jsonb not null,
  version    int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists games_player1_idx on public.games(player1);
create index if not exists games_player2_idx on public.games(player2);

alter table public.circle_pokes enable row level security;
alter table public.games enable row level security;

-- Haftalik odak testi (PVT-B, pazar gunleri): kullanici basina gunde bir sonuc
create table if not exists public.focus_tests (
  user_id      uuid not null references public.users(id) on delete cascade,
  day          date not null,
  score        int not null,     -- 0-100: 1 - (kopma + erken basma) / (uyaran + erken basma)
  median_rt    int not null,     -- ms
  speed        numeric not null, -- ortalama 1/RT (saniyede)
  lapses       int not null,     -- >= 355 ms
  false_starts int not null,
  stimuli      int not null,
  created_at   timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.focus_tests enable row level security;

-- Hesap acilisindaki 1 dakikalik baslangic odak testi: kullanici basina bir kez
create table if not exists public.focus_baselines (
  user_id      uuid primary key references public.users(id) on delete cascade,
  score        int not null,
  median_rt    int not null,
  speed        numeric not null,
  lapses       int not null,
  false_starts int not null,
  stimuli      int not null,
  created_at   timestamptz not null default now()
);
alter table public.focus_baselines enable row level security;

-- Bildirim aboneligi (Web Push): cihaz/tarayici basina bir kayit. Hesap degisirse ayni cihaz yeni kullaniciya gecer.
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references public.users(id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;

-- Grubun ortak calisma alani: ortak aktiviteler, her uyenin kendi gorevi, raporlar ve begeniler
create table if not exists public.circle_activities (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles(id) on delete cascade,
  title      text not null,
  kind       text not null check (kind in ('daily', 'target', 'free')), -- her gun / toplam hedefli / serbest
  target     numeric check (target > 0),  -- yalnizca hedefli aktivitede
  unit       text,                        -- kitap, km, sayfa...
  ends_on    date,
  status     text not null default 'active' check (status in ('active', 'done')),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists circle_activities_circle_idx on public.circle_activities(circle_id, status);

create table if not exists public.circle_activity_tasks (
  activity_id uuid not null references public.circle_activities(id) on delete cascade,
  user_id     uuid not null references public.users(id) on delete cascade,
  task        text not null,
  amount      numeric check (amount > 0), -- hedefli aktivitede kisinin kendi payi
  done        boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (activity_id, user_id)
);

create table if not exists public.circle_activity_reports (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.circle_activities(id) on delete cascade,
  user_id     uuid not null references public.users(id) on delete cascade,
  day         date not null,
  amount      numeric check (amount > 0),
  note        text,
  created_at  timestamptz not null default now()
);
-- Paylasimin istege bagli fotografi (istemcide kucultulmus data:image/... adresi)
alter table public.circle_activity_reports add column if not exists photo text;
create index if not exists circle_activity_reports_activity_idx on public.circle_activity_reports(activity_id, created_at desc);

-- Artik kullanilmiyor: paylasimlarda begeni kaldirildi, eski kayitlar duruyor
create table if not exists public.circle_report_likes (
  report_id uuid not null references public.circle_activity_reports(id) on delete cascade,
  user_id   uuid not null references public.users(id) on delete cascade,
  primary key (report_id, user_id)
);

alter table public.circle_activities enable row level security;
alter table public.circle_activity_tasks enable row level security;
alter table public.circle_activity_reports enable row level security;
alter table public.circle_report_likes enable row level security;

-- Eski tek "ortak hedef", ortak alana her gun yapilan bir aktivite olarak tasinir; isaretler rapor olur.
-- Bir kez calisir (goal_migrated). Eski hedef ve isaretler silinmez.
alter table public.circles add column if not exists goal_migrated boolean not null default false;
with moved as (
  insert into public.circle_activities (circle_id, title, kind, created_by, created_at)
  select id, goal, 'daily', created_by, created_at from public.circles where goal is not null and not goal_migrated
  returning id, circle_id
), marks as (
  insert into public.circle_activity_reports (activity_id, user_id, day, amount)
  select moved.id, m.user_id, m.day, 1 from moved join public.circle_goal_marks m on m.circle_id = moved.circle_id
)
update public.circles set goal_migrated = true where goal is not null and not goal_migrated;

-- Oyun skor tablosu grubun biten oyunlarini okur
create index if not exists games_circle_idx on public.games(circle_id, status);

-- Ortak alan yalnizca ortak projelere dondu: proje birkac cumlelik tanimla acilir.
-- Eski hedefli / her gun aktiviteleri silinmez, proje olarak devam eder (kind = 'free').
alter table public.circle_activities add column if not exists description text;
update public.circle_activities set kind = 'free' where kind <> 'free';

-- Tek basina oyun (Gizli Kelime): rakip ve grup yoktur. Yalnizca NOT NULL kisiti gevsetilir; veri degismez.
alter table public.games alter column player2 drop not null;
alter table public.games alter column circle_id drop not null;
create index if not exists games_solo_idx on public.games(player1, type, status) where player2 is null;
-- Ayni turden tek aktif oyun: iki kisilikte cift basina, tek basinada oyuncu basina
create unique index if not exists games_active_pair_uidx on public.games(type, least(player1, player2), greatest(player1, player2))
  where status = 'active' and player2 is not null;
create unique index if not exists games_active_solo_uidx on public.games(type, player1)
  where status = 'active' and player2 is null;

-- Oturum surumu: sifre degisince ya da sifirlaninca artar, eski oturum anahtarlari gecersiz olur
alter table public.users add column if not exists token_version integer not null default 0;

-- E-postayla gelen onay kodu (yalnizca Apple ile acilan hesaplarda silme ve ilk sifre).
-- Kullanici ve amac basina tek kod; kodun kendisi degil ozeti saklanir.
create table if not exists public.email_codes (
  user_id    uuid not null references public.users(id) on delete cascade,
  purpose    text not null check (purpose in ('delete', 'set-password')),
  code_hash  text not null,
  expires_at timestamptz not null,
  attempts   smallint not null default 0,
  sends      smallint not null default 1,          -- son 24 saatte gonderilen kod sayisi
  window_start timestamptz not null default now(), -- 24 saatlik pencerenin baslangici
  created_at timestamptz not null default now(),
  primary key (user_id, purpose)
);
alter table public.email_codes enable row level security;

-- Ayni isimde iki aktif aliskanlik olmaz (Habit.nameKey ile ayni kural: bosluklar tek, Turkce kucuk harf).
-- Ayni anda gelen iki istek JS kontrolunu birlikte gecebilir; son soz veritabaninda.
-- Index'ten once: varsa tekrar eden aktif kayitlarin en eskisi kalir, digerleri arsive alinir (silinmez, kayitlari durur).
-- Tekrar calistiginda tekrar eden kayit kalmadigi icin hicbir seyi degistirmez.
update public.habits h set archived_at = now()
where h.archived_at is null and exists (
  select 1 from public.habits o
  where o.user_id = h.user_id and o.archived_at is null
    and lower(translate(regexp_replace(regexp_replace(o.name, '\s+', ' ', 'g'), '^ | $', '', 'g'), 'Iİ', 'ıi'))
      = lower(translate(regexp_replace(regexp_replace(h.name, '\s+', ' ', 'g'), '^ | $', '', 'g'), 'Iİ', 'ıi'))
    and (o.created_at, o.id) < (h.created_at, h.id)
);
create unique index if not exists habits_user_active_name_uidx on public.habits
  (user_id, lower(translate(regexp_replace(regexp_replace(name, '\s+', ' ', 'g'), '^ | $', '', 'g'), 'Iİ', 'ıi')))
  where archived_at is null;

-- Ayni odak seansi iki kez sayilmasin (iki sekme ya da tekrar deneme ayni baslangic zamaniyla gelir)
create unique index if not exists focus_sessions_user_started_uidx on public.focus_sessions(user_id, started_at);

-- Ortak projenin yapilacaklar listesi: akla gelen fikirler. Yapilan madde buradan cikar, paylasim (rapor) olur.
-- Ekleyen hesabini kapatirsa madde grupta kalir.
create table if not exists public.circle_activity_todos (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.circle_activities(id) on delete cascade,
  user_id     uuid references public.users(id) on delete set null,
  text        text not null check (char_length(text) between 2 and 120), -- TODO_MAX (asagida 300'e cikarildi)
  created_at  timestamptz not null default now()
);
create index if not exists circle_activity_todos_activity_idx on public.circle_activity_todos(activity_id, created_at);
create index if not exists circle_activity_todos_user_idx on public.circle_activity_todos(user_id);
-- Yapilacak madde ve odev metni sinirini 120'den 300'e cikar (TODO_MAX). Kisit gevser; mevcut satirlarin hepsi 2-120
-- arasinda oldugu icin yeni kisit gecer. Tablodaki satir ici kisit Postgres'in verdigi adla kaldirilip adli olarak kurulur.
alter table public.circle_activity_todos drop constraint if exists circle_activity_todos_text_check;
alter table public.circle_activity_todos add constraint circle_activity_todos_text_check check (char_length(text) between 2 and 300);
alter table public.circle_activity_todos enable row level security;

-- Paylasimin son duzenlenme ani (hic duzenlenmediyse bos)
alter table public.circle_activity_reports add column if not exists edited_at timestamptz;

-- Hatirlaticilar: not ve hatirlatilacagi an. next_notify_at: telefona gidecek siradaki bildirim (kalmadiysa bos)
create table if not exists public.reminders (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users(id) on delete cascade,
  text           text not null check (char_length(text) between 1 and 140), -- REMINDER_TEXT_MAX
  remind_at      timestamptz not null,
  next_notify_at timestamptz,
  created_at     timestamptz not null default now(),
  unique (user_id, remind_at, text) -- ayni hatirlatici iki kez eklenmesin
);
create index if not exists reminders_notify_idx on public.reminders(next_notify_at) where next_notify_at is not null;
alter table public.reminders enable row level security;
-- Her gun ayni saatte tekrar: remind_at ilk gun olarak kalir, seen_at en son kapatilan hatirlatmanin ani
alter table public.reminders add column if not exists daily boolean not null default false;
alter table public.reminders add column if not exists seen_at timestamptz;

-- Duzenli odemeler: her ay ayni gun odenen kalemler. next_notify_at: telefona gidecek siradaki bildirim (bos: hatirlatma kapali).
-- Sabitler domain/Payment.js ile ayni; kullanici basina en fazla PAYMENT_LIMIT kalem (kilit altinda sayilir).
create table if not exists public.payments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users(id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 40),
  amount         numeric(12,2) not null check (amount >= 0 and amount <= 10000000),
  day            smallint not null check (day between 1 and 31),
  kind           text not null check (kind in ('rent','bill','installment','dues','subscription','other')),
  service        text check (service in ('spotify','netflix','youtube','disney','prime','apple','icloud','google','chatgpt')),
  category       text check (category in ('entertainment','music','storage','ai','other')),
  leads          smallint[] not null default '{3,1,0}' check (leads <@ array[0,1,2,3,7]::smallint[]),
  next_notify_at timestamptz,
  created_at     timestamptz not null default now()
);
create unique index if not exists payments_user_name_idx on public.payments(user_id, lower(name)); -- ayni ad iki kez eklenmesin
create index if not exists payments_notify_idx on public.payments(next_notify_at) where next_notify_at is not null;
alter table public.payments enable row level security;
alter table public.payments add column if not exists paid_on date; -- "odendi" denen son odeme gunu
alter table public.payments add column if not exists ends_on date; -- son taksitin gunu (bos: suresiz)
-- Servis listesi genisleyince kisit yeniden kurulur (eski satirlar yeni listenin icinde kalir)
alter table public.payments drop constraint if exists payments_service_check;
alter table public.payments add constraint payments_service_check check (service in ('spotify','netflix','youtube','disney','prime','apple','icloud','google','chatgpt','claude','gemini','copilot','perplexity','youtubemusic','deezer','amazonmusic','audible','hbo','exxen','tabii','gain','appletv','twitch','discord','xbox','playstation','duolingo','strava','linkedin','x','snapchat','microsoft365','dropbox','adobe','canva','notion'));

-- Ortak projede uyelerin rolu. Eski circle_activity_tasks (kisisel gorevler) artik okunmaz, yeni kayit yazilmaz.
create table if not exists public.circle_activity_roles (
  activity_id uuid not null references public.circle_activities(id) on delete cascade,
  user_id     uuid not null references public.users(id) on delete cascade,
  role        text not null check (char_length(role) between 1 and 80), -- ROLE_MAX
  updated_at  timestamptz not null default now(),
  primary key (activity_id, user_id)
);
create index if not exists circle_activity_roles_user_idx on public.circle_activity_roles(user_id);
alter table public.circle_activity_roles enable row level security;

-- Yapilacagi ustlenen kisi (bos: bosta) ve listeden yapilan isin paylasimi (ilerleme bundan hesaplanir)
alter table public.circle_activity_todos add column if not exists assignee_id uuid references public.users(id) on delete set null;
create index if not exists circle_activity_todos_assignee_idx on public.circle_activity_todos(assignee_id);
alter table public.circle_activity_reports add column if not exists from_todo boolean not null default false;

-- Siniflar: ayni circles tablosu, kind = 'class'. Uyelik arkadas grubundan ayri tabloda (class_members):
-- arkadas grubu "kisi basina tek grup" kalir, sinifa durtme/destek/oyun/aliskanlik hic girmez.
alter table public.circles add column if not exists kind text not null default 'friends' check (kind in ('friends', 'class'));
alter table public.circles add column if not exists name text check (char_length(name) between 2 and 60); -- CLASS_NAME_MIN/MAX
alter table public.circles add column if not exists join_code text; -- yalnizca siniflarda; ogretmen yeniler
create unique index if not exists circles_join_code_key on public.circles(join_code) where join_code is not null;

create table if not exists public.class_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id   uuid not null references public.users(id) on delete cascade,
  role      text not null check (role in ('teacher', 'student')), -- CLASS_ROLES
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index if not exists class_members_user_idx on public.class_members(user_id, role);
alter table public.class_members enable row level security;

-- Gruplar: sinif disinda is ekibi, kurs ve topluluk da kurulur. Tur ekrandaki kelimeleri belirler (GROUP_TYPES).
alter table public.circles add column if not exists group_type text not null default 'class'
  check (group_type in ('class', 'team', 'course', 'community'));
-- Uyeler birbirinin teslimlerini ve uye listesini gorsun mu (yoneticiler secer; varsayilan ture gore)
alter table public.circles add column if not exists share_reports boolean not null default false;
-- Grubu kuran (created_by) sahibidir: kurdugu grup sayisi bununla sayilir (FREE_MAX_GROUPS / OWNER_MAX_GROUPS)
create index if not exists circles_owner_idx on public.circles(created_by) where kind = 'class';
-- Bir grubun birden fazla yoneticisi olabilir: eski "sinifin tek ogretmeni" kurali kalkar (veri silinmez)
drop index if exists public.class_members_one_teacher;

-- Odevin teslim gunu ve teslimin hangi odeve ait oldugu (odev silinirse teslim kalir, bagi kopar)
alter table public.circle_activity_todos add column if not exists due_on date;
alter table public.circle_activity_reports add column if not exists todo_id uuid references public.circle_activity_todos(id) on delete set null;
-- Bir ogrenci bir odevi bir kez teslim eder
create unique index if not exists circle_activity_reports_todo_user_key on public.circle_activity_reports(todo_id, user_id) where todo_id is not null;

-- Ek paketler (or. Sinif Paketi). Hesaba lisans koduyla acilir; kodun kendisi degil sha256 ozeti saklanir.
create table if not exists public.license_codes (
  id          uuid primary key default gen_random_uuid(),
  code_hash   text not null unique,
  package     text not null check (package in ('classroom')),            -- PACKAGE_KEYS
  seats       int not null check (seats between 1 and 1000),             -- LICENSE_MAX_SEATS: kac hesap acar
  used        int not null default 0 check (used >= 0 and used <= seats),
  days        int check (days between 1 and 3650),                       -- paketin suresi; bos = suresiz
  label       text check (char_length(label) <= 80),                     -- kime verildi (kurum adi)
  valid_until timestamptz,                                               -- kodun son kullanma ani; bos = suresiz
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.license_codes enable row level security;

-- Kim hangi kodu kullandi: ayni kisi ayni kodu ikinci kez kullanamaz
create table if not exists public.license_redemptions (
  code_id     uuid not null references public.license_codes(id) on delete cascade,
  user_id     uuid not null references public.users(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (code_id, user_id)
);
create index if not exists license_redemptions_user_idx on public.license_redemptions(user_id);
alter table public.license_redemptions enable row level security;

-- Hesabin acik paketleri: paket basina tek satir. expires_at bos = suresiz
create table if not exists public.user_packages (
  user_id    uuid not null references public.users(id) on delete cascade,
  package    text not null check (package in ('classroom')),             -- PACKAGE_KEYS
  expires_at timestamptz,
  code_id    uuid references public.license_codes(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, package)
);
create index if not exists user_packages_code_idx on public.user_packages(code_id);
alter table public.user_packages enable row level security;

-- Yapilacaklardan bitirilen isin metni: paylasimda alinti olarak gorunur (eski ve serbest paylasimlarda bos)
alter table public.circle_activity_reports add column if not exists todo_text text;
-- Biten isin metni yapilacaktan kopyalanir: siniri onunkiyle ayni olmali (TODO_MAX), yoksa uzun is bitirilemez.
-- Kisit gevser (120 -> 300); mevcut satirlarin hepsi en fazla 120 oldugu icin yeni kisit gecer.
alter table public.circle_activity_reports drop constraint if exists circle_activity_reports_todo_text_check;
alter table public.circle_activity_reports add constraint circle_activity_reports_todo_text_check check (char_length(todo_text) <= 300);
-- Yapilanlardan alinti: baska bir paylasimin metni todo_text'e kopyalanir, burada o paylasimin sahibi durur
alter table public.circle_activity_reports add column if not exists quoted_user_id uuid references public.users(id) on delete set null;
create index if not exists circle_activity_reports_quoted_user_idx on public.circle_activity_reports(quoted_user_id) where quoted_user_id is not null;

-- Yapilacagin istege bagli basligi (TOPIC_MAX); is bitince paylasima kopyalanir. Yeni sutunlar bos, kisit gecer.
alter table public.circle_activity_todos add column if not exists topic text check (char_length(topic) <= 30);
alter table public.circle_activity_reports add column if not exists topic text check (char_length(topic) <= 30);

-- Iki adimli giris (2FA). Sifreyle giriste e-posta kodu (amac 'login') her zaman sorulur;
-- dogrulama uygulamasi (TOTP) isteyene ek yoldur. Anahtarlar sunucu anahtariyla sifreli saklanir (secretBox).
alter table public.users add column if not exists totp_secret text;     -- etkin anahtar (sifreli)
alter table public.users add column if not exists totp_pending text;    -- bagla dendi, kodla onaylanmadi (sifreli)
alter table public.users add column if not exists totp_last_step bigint; -- son kullanilan 30 sn'lik adim: kod tekrar kullanilamaz
alter table public.users add column if not exists totp_failures smallint not null default 0; -- TOTP_MAX_FAILURES'ta uygulama yolu kapanir
-- E-posta degisikligi: dogrulanmayi bekleyen yeni adres, yeni adrese giden kodla ayni satirda durur.
-- Yalnizca email-new satirinda dolu; mevcut satirlarda bos oldugu icin kisit gecer.
alter table public.email_codes add column if not exists new_email text;
alter table public.email_codes drop constraint if exists email_codes_new_email_check;
alter table public.email_codes add constraint email_codes_new_email_check
  check ((purpose = 'email-new') = (new_email is not null));
-- E-posta kodu amaclari (EMAIL_CODE_PURPOSES ile ayni). Tek yerde kurulur: bu dosya her acilista bastan calisir,
-- once dar bir liste kurulsaydi tabloda bekleyen yeni amacli bir kod (or. 'reset') acilisi durdururdu.
alter table public.email_codes drop constraint if exists email_codes_purpose_check;
alter table public.email_codes add constraint email_codes_purpose_check
  check (purpose in ('delete', 'set-password', 'login', 'totp-off', 'email-change', 'email-new', 'reset'));

-- Teslim ve paylasimlara eklenen dosyalar. Dosyanin kendisi Supabase Storage'da, herkese kapali alanda durur;
-- burada yalnizca kaydi var. Sinirlar (paylasim basina 3, kisi 100 MB, grup 500 MB) kilit altinda sayilir.
create table if not exists public.circle_report_files (
  id         uuid primary key,
  report_id  uuid not null references public.circle_activity_reports(id) on delete cascade,
  circle_id  uuid not null references public.circles(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  path       text not null unique,
  name       text not null check (char_length(name) between 1 and 120),
  mime       text not null check (mime in (
    'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint')),
  size       integer not null check (size > 0 and size <= 10485760),
  created_at timestamptz not null default now()
);
create index if not exists circle_report_files_report_idx on public.circle_report_files(report_id);
create index if not exists circle_report_files_circle_idx on public.circle_report_files(circle_id);
create index if not exists circle_report_files_user_idx on public.circle_report_files(user_id);
alter table public.circle_report_files enable row level security;

-- Depolamadan silinecek dosyalar. Kayit nasil silinirse silinsin (paylasim, proje, grup, hesap: hepsi
-- cascade ile buraya iner) tetikleyici yolunu kuyruga yazar; sunucu kuyrugu birkac dakikada bir bosaltir.
create table if not exists public.storage_trash (
  id         bigint generated always as identity primary key,
  path       text not null,
  created_at timestamptz not null default now()
);
alter table public.storage_trash enable row level security;

create or replace function public.queue_report_file_removal() returns trigger
  language plpgsql set search_path = public as $$
begin
  insert into public.storage_trash (path) values (old.path);
  return old;
end $$;
drop trigger if exists circle_report_files_trash on public.circle_report_files;
create trigger circle_report_files_trash after delete on public.circle_report_files
  for each row execute function public.queue_report_file_removal();

-- Gorev hatirlatmalari: yonetici teslim etmeyenlere hatirlatir; ayni gorev icin gunde bir kez (birincil anahtar).
create table if not exists public.todo_reminders (
  todo_id    uuid not null references public.circle_activity_todos(id) on delete cascade,
  day        date not null,
  sent_by    uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (todo_id, day)
);
create index if not exists todo_reminders_sent_by_idx on public.todo_reminders(sent_by);
alter table public.todo_reminders enable row level security;

-- Tamamlanan aliskanlik arkadaslara gunde bir kez bildirilir: bildirildigi an (bos: bildirilmedi)
alter table public.habit_logs add column if not exists notified_at timestamptz;

-- Aliskanliklarin kullanicinin verdigi sirasi (bos: hic tasinmadi, eklenme sirasiyla en sonda)
alter table public.habits add column if not exists sort int;

-- Proje son gunu bildirimleri: her asama (DEADLINE_LEADS: kac gun kala) proje ve tarih basina bir kez.
-- Son gun degisirse yeni tarihin asamalari ayri kayittir.
create table if not exists public.activity_deadline_notices (
  activity_id uuid not null references public.circle_activities(id) on delete cascade,
  ends_on     date not null,
  lead        int not null check (lead in (0, 1, 3)),
  created_at  timestamptz not null default now(),
  primary key (activity_id, ends_on, lead)
);
alter table public.activity_deadline_notices enable row level security;
create index if not exists circle_activities_ends_on_idx on public.circle_activities(ends_on) where status = 'active' and ends_on is not null;

-- Gruptan (arkadas grubu ya da sinif) ayrilanin katilma ve ayrilma ani: uyelik satiri silinince kaybolmasin.
-- Kisi ve grup basina tek satir: yeniden katilip ayrilan icin son ayrilma tutulur.
create table if not exists public.circle_departures (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id   uuid not null references public.users(id) on delete cascade,
  joined_at timestamptz not null,
  left_at   timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index if not exists circle_departures_user_idx on public.circle_departures(user_id);
alter table public.circle_departures enable row level security;

-- Engelleme: iki kisi birbirine durtme, destek, oyun ve bildirim gonderemez; engelleyen digerinin paylasimlarini gormez.
-- Kisi basina en fazla BLOCK_MAX kayit (sayim kilit altinda).
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks(blocked_id);
alter table public.user_blocks enable row level security;

-- Sikayetler. snapshot: paylasimin o anki metni (sonradan silinse de incelenebilsin).
-- post_id bilerek yabanci anahtar degil: paylasim silinince sikayet kaydi durur.
create table if not exists public.content_complaints (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.users(id) on delete set null,
  reported_id uuid not null references public.users(id) on delete cascade,
  kind        text not null check (kind in ('post', 'user')),
  post_id     uuid,
  circle_id   uuid references public.circles(id) on delete set null,
  reason      text not null check (reason in ('abuse', 'sexual', 'violence', 'spam', 'other')),
  details     text check (char_length(details) <= 500),
  snapshot    text,
  status      text not null default 'open' check (status in ('open', 'resolved')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  check ((kind = 'post') = (post_id is not null))
);
create index if not exists content_complaints_reporter_idx on public.content_complaints(reporter_id, created_at);
create index if not exists content_complaints_reported_idx on public.content_complaints(reported_id);
create index if not exists content_complaints_circle_idx on public.content_complaints(circle_id);
-- Ayni kisi ayni paylasima ya da kisiye ayni anda tek acik sikayet yazar
create unique index if not exists content_complaints_open_idx on public.content_complaints
  (reporter_id, reported_id, coalesce(post_id, '00000000-0000-0000-0000-000000000000'::uuid)) where status = 'open';
alter table public.content_complaints enable row level security;
