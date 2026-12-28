-- 校园食集（Campus Eats） v0.7.0 · 正式建表 SQL（PostgreSQL 14+ / Supabase）
-- 用法：Supabase Dashboard -> SQL Editor -> New query -> 粘贴本文件全部内容执行；可重复执行。
-- 说明：
--   1. 包含 profiles / categories / shops / dishes / rankings / ranking_items / reviews / shop_votes /
--      shop_reviews / favorites / posts / post_comments / post_likes / votes / vote_options / vote_records / reports
--      以及历史兼容的 admins 表（v0.6 起不再用于登录）；
--      v0.3 启用店铺审核（pending / published / rejected / offline）与榜单管理（draft / published / offline）；
--      v0.4 新增店铺评价（默认展示，管理员可隐藏 / 回复 / 删除）与每日人气投票（每设备每店每日 1 票，表名 shop_votes）；
--      v0.5 新增用户端上传店铺：shops.source 区分管理员新增（admin）与用户提交（user），
--      shops.submitter_device_id 记录提交设备（仅管理端脱敏展示），用户提交默认 pending 等待审核；
--      v0.6 接入 Supabase Auth：profiles 与 auth.users 关联保存昵称 / 头像 / 角色（默认 user），
--      shops.submitted_by / reviewed_by 关联 profiles，新增 shop_reviews 审核记录与 favorites 云端收藏；
--      v0.7 新增社区帖子 / 评论 / 点赞 / 帖子投票（votes / vote_options / vote_records）与举报，全部配置 RLS。
--   2. 不包含任何账号或密码；用户与管理员均通过 Supabase Auth 登录，管理员角色由数据库
--      profiles.role 配置（SQL: UPDATE profiles SET role = 'admin' WHERE id = '<uuid>'）。
--   3. 示例分类与店铺见 server/sql/seed-demo.sql。
--   4. 应用侧 synchronize 固定为 false；表结构由本 SQL 或 TypeORM 迁移维护。

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS admins (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'admin'
                CHECK (role IN ('admin', 'super_admin')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  id         UUID         PRIMARY KEY,
  nickname   VARCHAR(50)  NOT NULL DEFAULT '',
  avatar_url VARCHAR(500) NOT NULL DEFAULT '',
  role       VARCHAR(20)  NOT NULL DEFAULT 'user'
             CHECK (role IN ('user', 'admin', 'super_admin')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 仅在 Supabase（存在 auth.users）时补充外键关联
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'fk_profiles_auth_user'
     ) THEN
    ALTER TABLE profiles
      ADD CONSTRAINT fk_profiles_auth_user
      FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END
$$;

-- 新用户注册后自动创建 profile（角色固定为 user，忽略客户端传入的角色）
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, nickname, avatar_url, role)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'nickname'), ''),
      NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
      '新同学'
    ),
    COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', ''),
    'user'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users';
    EXECUTE 'CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
             FOR EACH ROW EXECUTE FUNCTION public.handle_new_user()';
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS categories (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(50)  NOT NULL UNIQUE,
  icon       VARCHAR(255) NOT NULL DEFAULT '',
  sort       INT          NOT NULL DEFAULT 0,
  status     VARCHAR(20)  NOT NULL DEFAULT 'active'
             CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shops (
  id             SERIAL PRIMARY KEY,
  name           VARCHAR(100)   NOT NULL,
  category_id    INT            NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  location       VARCHAR(200)   NOT NULL DEFAULT '',
  price          NUMERIC(8, 2)  NOT NULL DEFAULT 0 CHECK (price >= 0),
  rating         NUMERIC(2, 1)  NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  business_hours VARCHAR(100)   NOT NULL DEFAULT '',
  tags           TEXT[]         NOT NULL DEFAULT '{}',
  description    TEXT           NOT NULL DEFAULT '',
  image_url      VARCHAR(500)   NOT NULL DEFAULT '',
  status         VARCHAR(20)    NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'published', 'rejected', 'offline')),
  review_note    TEXT           NOT NULL DEFAULT '',
  reviewed_at    TIMESTAMPTZ    NULL,
  reviewed_by    UUID           NULL REFERENCES profiles(id) ON DELETE SET NULL,
  source         VARCHAR(20)    NOT NULL DEFAULT 'admin',
  submitter_device_id VARCHAR(64) NULL,
  submitted_by   UUID           NULL REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT chk_shops_source CHECK (source IN ('admin', 'user')),
  created_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shops_status_category ON shops (status, category_id);
CREATE INDEX IF NOT EXISTS idx_shops_category ON shops (category_id);
CREATE INDEX IF NOT EXISTS idx_shops_created_at ON shops (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shops_source_status_created ON shops (source, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shops_submitter_created ON shops (submitter_device_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shops_pending_priority ON shops (status, source, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shops_submitted_by_created ON shops (submitted_by, created_at DESC);

CREATE TABLE IF NOT EXISTS dishes (
  id          SERIAL PRIMARY KEY,
  shop_id     INT           NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name        VARCHAR(100)  NOT NULL,
  price       NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  description TEXT          NOT NULL DEFAULT '',
  sort        INT           NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_dishes_shop_id ON dishes (shop_id);

CREATE TABLE IF NOT EXISTS rankings (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(100) NOT NULL,
  cover_image VARCHAR(500) NOT NULL DEFAULT '',
  description TEXT         NOT NULL DEFAULT '',
  status      VARCHAR(20)  NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft', 'published', 'offline')),
  sort        INT          NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rankings_status_sort ON rankings (status, sort DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS ranking_items (
  id         SERIAL PRIMARY KEY,
  ranking_id INT  NOT NULL REFERENCES rankings(id) ON DELETE CASCADE,
  shop_id    INT  NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  sort       INT  NOT NULL DEFAULT 0,
  reason     TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ranking_shop UNIQUE (ranking_id, shop_id)
);
CREATE INDEX IF NOT EXISTS idx_ranking_items_ranking_sort ON ranking_items (ranking_id, sort);

CREATE TABLE IF NOT EXISTS reviews (
  id         SERIAL PRIMARY KEY,
  shop_id    INT          NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  device_id  VARCHAR(64)  NOT NULL,
  nickname   VARCHAR(20)  NOT NULL DEFAULT '匿名同学',
  rating     INT          NOT NULL CHECK (rating >= 1 AND rating <= 5),
  content    TEXT         NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  reply      TEXT         NOT NULL DEFAULT '',
  replied_at TIMESTAMPTZ  NULL,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reviews_shop_status_created ON reviews (shop_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_status_created ON reviews (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_device_shop ON reviews (device_id, shop_id);

-- 旧版店铺人气投票（v0.7 起从 votes 重命名为 shop_votes，历史数据保留）
CREATE TABLE IF NOT EXISTS shop_votes (
  id         SERIAL PRIMARY KEY,
  shop_id    INT         NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  device_id  VARCHAR(64) NOT NULL,
  vote_date  DATE        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vote_shop_device_date UNIQUE (shop_id, device_id, vote_date)
);
CREATE INDEX IF NOT EXISTS idx_shop_votes_shop_date ON shop_votes (shop_id, vote_date);
CREATE INDEX IF NOT EXISTS idx_shop_votes_date ON shop_votes (vote_date);

CREATE TABLE IF NOT EXISTS shop_reviews (
  id          SERIAL      PRIMARY KEY,
  shop_id     INT         NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  status      VARCHAR(20) NOT NULL CHECK (status IN ('approved', 'rejected')),
  reason      TEXT        NOT NULL DEFAULT '',
  reviewer_id UUID        NULL REFERENCES profiles(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_reviews_shop_created ON shop_reviews (shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_reviews_reviewer ON shop_reviews (reviewer_id);

CREATE TABLE IF NOT EXISTS favorites (
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  shop_id    INT         NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, shop_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_shop ON favorites (shop_id);
CREATE INDEX IF NOT EXISTS idx_favorites_user_created ON favorites (user_id, created_at DESC);

-- v0.7 社区：帖子 / 评论 / 点赞 / 帖子投票 / 举报
CREATE TABLE IF NOT EXISTS posts (
  id          SERIAL       PRIMARY KEY,
  user_id     UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  author_id   UUID         NOT NULL,
  author_name VARCHAR(50)  NOT NULL DEFAULT '',
  title       VARCHAR(120) NOT NULL,
  content     TEXT         NOT NULL,
  shop_id     INT          NULL REFERENCES shops(id) ON DELETE SET NULL,
  status      VARCHAR(20)  NOT NULL DEFAULT 'published'
              CHECK (status IN ('published', 'hidden')),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_posts_title_not_blank CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT chk_posts_content_not_blank CHECK (char_length(btrim(content)) > 0),
  CONSTRAINT chk_posts_author_same_user CHECK (author_id = user_id),
  CONSTRAINT fk_posts_author_profile FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_posts_status_created ON posts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_user_created ON posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author_created ON posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_shop ON posts (shop_id);

DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'fk_posts_auth_user'
    ) THEN
      ALTER TABLE public.posts
        ADD CONSTRAINT fk_posts_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'fk_posts_author_auth_user'
    ) THEN
      ALTER TABLE public.posts
        ADD CONSTRAINT fk_posts_author_auth_user
        FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS post_comments (
  id          SERIAL      PRIMARY KEY,
  post_id     INT         NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  author_id   UUID        NOT NULL,
  author_name VARCHAR(50) NOT NULL DEFAULT '',
  content     TEXT        NOT NULL,
  parent_id   INT         NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  status      VARCHAR(20) NOT NULL DEFAULT 'published'
              CHECK (status IN ('published', 'hidden')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_post_comments_content_not_blank CHECK (char_length(btrim(content)) > 0),
  CONSTRAINT chk_post_comments_author_same_user CHECK (author_id = user_id),
  CONSTRAINT fk_post_comments_author_profile FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_post_comments_post_status_created ON post_comments (post_id, status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_post_comments_user ON post_comments (user_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_author ON post_comments (author_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_parent ON post_comments (parent_id);

DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'fk_post_comments_author_auth_user'
     ) THEN
    ALTER TABLE public.post_comments
      ADD CONSTRAINT fk_post_comments_author_auth_user
      FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS post_likes (
  id         SERIAL      PRIMARY KEY,
  post_id    INT         NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_post_like_user_post UNIQUE (user_id, post_id)
);
CREATE INDEX IF NOT EXISTS idx_post_likes_post ON post_likes (post_id);

CREATE TABLE IF NOT EXISTS votes (
  id         SERIAL       PRIMARY KEY,
  post_id    INT          NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_votes_title_not_blank CHECK (char_length(btrim(title)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_votes_post ON votes (post_id);
CREATE INDEX IF NOT EXISTS idx_votes_status_created ON votes (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_votes_user ON votes (user_id);

CREATE TABLE IF NOT EXISTS vote_options (
  id         SERIAL       PRIMARY KEY,
  vote_id    INT          NOT NULL REFERENCES votes(id) ON DELETE CASCADE,
  text       VARCHAR(200) NOT NULL,
  sort       INT          NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_vote_options_text_not_blank CHECK (char_length(btrim(text)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_vote_options_vote_sort ON vote_options (vote_id, sort, id);

CREATE TABLE IF NOT EXISTS vote_records (
  id         SERIAL      PRIMARY KEY,
  vote_id    INT         NOT NULL REFERENCES votes(id) ON DELETE CASCADE,
  option_id  INT         NOT NULL REFERENCES vote_options(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vote_record_user_vote UNIQUE (user_id, vote_id)
);
CREATE INDEX IF NOT EXISTS idx_vote_records_vote ON vote_records (vote_id);
CREATE INDEX IF NOT EXISTS idx_vote_records_option ON vote_records (option_id);

CREATE TABLE IF NOT EXISTS reports (
  id          SERIAL       PRIMARY KEY,
  reporter_id UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_type VARCHAR(20)  NOT NULL CHECK (target_type IN ('post', 'comment')),
  target_id   INT          NOT NULL,
  reason      VARCHAR(500) NOT NULL,
  status      VARCHAR(20)  NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'resolved', 'rejected')),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  handled_at  TIMESTAMPTZ  NULL,
  handled_by  UUID         NULL REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT chk_reports_reason_not_blank CHECK (char_length(btrim(reason)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_reports_status_created ON reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_target ON reports (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports (reporter_id);

-- 触发器先删后建，便于在 Supabase SQL Editor 重复执行
DROP TRIGGER IF EXISTS trg_admins_updated_at ON admins;
CREATE TRIGGER trg_admins_updated_at BEFORE UPDATE ON admins
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_categories_updated_at ON categories;
CREATE TRIGGER trg_categories_updated_at BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_shops_updated_at ON shops;
CREATE TRIGGER trg_shops_updated_at BEFORE UPDATE ON shops
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_rankings_updated_at ON rankings;
CREATE TRIGGER trg_rankings_updated_at BEFORE UPDATE ON rankings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_ranking_items_updated_at ON ranking_items;
CREATE TRIGGER trg_ranking_items_updated_at BEFORE UPDATE ON ranking_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_reviews_updated_at ON reviews;
CREATE TRIGGER trg_reviews_updated_at BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_posts_updated_at ON posts;
CREATE TRIGGER trg_posts_updated_at BEFORE UPDATE ON posts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_votes_updated_at ON votes;
CREATE TRIGGER trg_votes_updated_at BEFORE UPDATE ON votes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Supabase RLS 策略（仅当 Supabase 角色与 auth schema 存在时执行；本地普通 PostgreSQL 自动跳过）
-- 后端 NestJS 使用 postgres 角色连接（rolbypassrls=true），不受 RLS 影响；
-- 本策略约束 PostgREST（anon / authenticated）直接访问数据库的权限：
-- 公开内容只允许读取正常状态（published / active），登录用户只能写自己的数据，管理员可管理全部内容。
DO $$
DECLARE
  tbl text;
  pol record;
  has_auth boolean;
BEGIN
  IF NOT (
    EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
    AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
  ) THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 RLS 策略配置';
    RETURN;
  END IF;

  SELECT (
    to_regclass('auth.users') IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'auth' AND p.proname = 'uid'
    )
  ) INTO has_auth;
  IF NOT has_auth THEN
    RAISE NOTICE '未检测到 Supabase auth schema（auth.users / auth.uid），跳过 RLS 策略配置';
    RETURN;
  END IF;

  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $body$
      SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
      );
    $body$;
  $fn$;
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated';

  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'categories', 'shops', 'dishes', 'rankings', 'ranking_items',
    'reviews', 'shop_votes', 'shop_reviews', 'favorites',
    'posts', 'post_comments', 'post_likes', 'votes', 'vote_options', 'vote_records', 'reports'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;

  EXECUTE 'REVOKE ALL ON TABLE public.admins FROM anon, authenticated';
  EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated';

  -- 公共只读（游客与登录用户均可读取正常状态内容）
  EXECUTE 'GRANT SELECT ON public.categories, public.shops, public.dishes,
             public.rankings, public.ranking_items, public.reviews,
             public.posts, public.post_comments, public.post_likes,
             public.votes, public.vote_options TO anon, authenticated';
  EXECUTE 'CREATE POLICY categories_select_active ON public.categories
             FOR SELECT TO anon, authenticated USING (status = ''active'')';
  EXECUTE 'CREATE POLICY shops_select_published ON public.shops
             FOR SELECT TO anon, authenticated USING (
               status = ''published'' AND EXISTS (
                 SELECT 1 FROM public.categories c
                 WHERE c.id = category_id AND c.status = ''active''
               )
             )';
  EXECUTE 'CREATE POLICY dishes_select_published ON public.dishes
             FOR SELECT TO anon, authenticated USING (EXISTS (
               SELECT 1 FROM public.shops s
               JOIN public.categories c ON c.id = s.category_id
               WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
             ))';
  EXECUTE 'CREATE POLICY rankings_select_published ON public.rankings
             FOR SELECT TO anon, authenticated USING (status = ''published'')';
  EXECUTE 'CREATE POLICY ranking_items_select_published ON public.ranking_items
             FOR SELECT TO anon, authenticated USING (EXISTS (
               SELECT 1 FROM public.rankings r
               JOIN public.shops s ON s.id = shop_id
               JOIN public.categories c ON c.id = s.category_id
               WHERE r.id = ranking_id AND r.status = ''published''
                 AND s.status = ''published'' AND c.status = ''active''
             ))';
  EXECUTE 'CREATE POLICY reviews_select_published ON public.reviews
             FOR SELECT TO anon, authenticated USING (status = ''published'')';
  EXECUTE 'CREATE POLICY posts_select_published ON public.posts
             FOR SELECT TO anon, authenticated USING (status = ''published'')';
  EXECUTE 'CREATE POLICY post_comments_select_published ON public.post_comments
             FOR SELECT TO anon, authenticated USING (
               status = ''published'' AND EXISTS (
                 SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published''
               )
             )';
  EXECUTE 'CREATE POLICY post_likes_select_published ON public.post_likes
             FOR SELECT TO anon, authenticated USING (EXISTS (
               SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published''
             ))';
  EXECUTE 'CREATE POLICY votes_select_published ON public.votes
             FOR SELECT TO anon, authenticated USING (status = ''published'')';
  EXECUTE 'CREATE POLICY vote_options_select_published ON public.vote_options
             FOR SELECT TO anon, authenticated USING (EXISTS (
               SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.status = ''published''
             ))';

  -- 普通登录用户
  EXECUTE 'GRANT SELECT ON public.profiles TO authenticated';
  EXECUTE 'GRANT UPDATE (nickname, avatar_url) ON public.profiles TO authenticated';
  EXECUTE 'CREATE POLICY profiles_select_own ON public.profiles
             FOR SELECT TO authenticated USING (id = auth.uid())';
  EXECUTE 'CREATE POLICY profiles_update_own ON public.profiles
             FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid())';

  EXECUTE 'GRANT INSERT ON public.shops TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.shops_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY shops_select_own ON public.shops
             FOR SELECT TO authenticated USING (submitted_by = auth.uid())';
  EXECUTE 'CREATE POLICY shops_insert_own_pending ON public.shops
             FOR INSERT TO authenticated WITH CHECK (
               submitted_by = auth.uid()
               AND status = ''pending''
               AND source = ''user''
               AND review_note = ''''
               AND reviewed_at IS NULL
               AND reviewed_by IS NULL
             )';

  EXECUTE 'GRANT SELECT ON public.shop_reviews TO authenticated';
  EXECUTE 'CREATE POLICY shop_reviews_select_own ON public.shop_reviews
             FOR SELECT TO authenticated USING (EXISTS (
               SELECT 1 FROM public.shops s
               WHERE s.id = shop_id AND s.submitted_by = auth.uid()
             ))';

  EXECUTE 'GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated';
  EXECUTE 'CREATE POLICY favorites_select_own ON public.favorites
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY favorites_insert_own ON public.favorites
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY favorites_delete_own ON public.favorites
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- 帖子：自己的帖子可读写，公开只展示 published
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.posts TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.posts_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY posts_select_own ON public.posts
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY posts_insert_own ON public.posts
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
  EXECUTE 'CREATE POLICY posts_update_own ON public.posts
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
  EXECUTE 'CREATE POLICY posts_delete_own ON public.posts
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- 评论
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.post_comments TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.post_comments_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY post_comments_select_own ON public.post_comments
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY post_comments_insert_own ON public.post_comments
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
               AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published'')
             )';
  EXECUTE 'CREATE POLICY post_comments_update_own ON public.post_comments
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
  EXECUTE 'CREATE POLICY post_comments_delete_own ON public.post_comments
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- 点赞
  EXECUTE 'GRANT INSERT, DELETE ON public.post_likes TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.post_likes_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY post_likes_insert_own ON public.post_likes
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published'')
             )';
  EXECUTE 'CREATE POLICY post_likes_delete_own ON public.post_likes
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- 投票（问题、选项、记录）
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.votes TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.votes_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY votes_select_own ON public.votes
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY votes_insert_own ON public.votes
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'CREATE POLICY votes_update_own ON public.votes
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'CREATE POLICY votes_delete_own ON public.votes
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.vote_options TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.vote_options_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY vote_options_insert_own ON public.vote_options
             FOR INSERT TO authenticated WITH CHECK (EXISTS (
               SELECT 1 FROM public.votes v
               WHERE v.id = vote_id AND v.user_id = auth.uid() AND v.status = ''published''
             ))';
  EXECUTE 'CREATE POLICY vote_options_update_own ON public.vote_options
             FOR UPDATE TO authenticated USING (EXISTS (
               SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.user_id = auth.uid()
             )) WITH CHECK (EXISTS (
               SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.user_id = auth.uid()
             ))';
  EXECUTE 'CREATE POLICY vote_options_delete_own ON public.vote_options
             FOR DELETE TO authenticated USING (EXISTS (
               SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.user_id = auth.uid()
             ))';

  EXECUTE 'GRANT SELECT, INSERT ON public.vote_records TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.vote_records_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY vote_records_select_own ON public.vote_records
             FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin())';
  EXECUTE 'CREATE POLICY vote_records_insert_own ON public.vote_records
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND EXISTS (SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.status = ''published'')
               AND EXISTS (
                 SELECT 1 FROM public.vote_options o
                 WHERE o.id = option_id AND o.vote_id = vote_id
               )
             )';

  -- 举报
  EXECUTE 'GRANT SELECT, INSERT ON public.reports TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.reports_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY reports_select_own ON public.reports
             FOR SELECT TO authenticated USING (reporter_id = auth.uid() OR public.is_admin())';
  EXECUTE 'CREATE POLICY reports_insert_own ON public.reports
             FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid() AND status = ''pending'')';

  -- 管理员（profiles.role in ('admin','super_admin')）
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories, public.shops,
             public.dishes, public.rankings, public.ranking_items, public.reviews,
             public.shop_votes, public.shop_reviews, public.posts, public.post_comments,
             public.post_likes, public.votes, public.vote_options, public.vote_records,
             public.reports TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated';
  EXECUTE 'CREATE POLICY profiles_select_admin ON public.profiles
             FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'CREATE POLICY categories_admin_all ON public.categories
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY shops_admin_all ON public.shops
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY dishes_admin_all ON public.dishes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY rankings_admin_all ON public.rankings
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY ranking_items_admin_all ON public.ranking_items
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY reviews_admin_all ON public.reviews
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY shop_votes_admin_all ON public.shop_votes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY shop_reviews_admin_all ON public.shop_reviews
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY posts_admin_all ON public.posts
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY post_comments_admin_all ON public.post_comments
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY post_likes_admin_all ON public.post_likes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY votes_admin_all ON public.votes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY vote_options_admin_all ON public.vote_options
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY vote_records_admin_all ON public.vote_records
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY reports_admin_all ON public.reports
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
END
$$;
