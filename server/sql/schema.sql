-- 校园食集（Campus Eats） v0.9.0 · 正式建表 SQL（PostgreSQL 14+ / Supabase）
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
--      v0.7 新增社区帖子 / 评论 / 点赞 / 帖子投票（votes / vote_options / vote_records）与举报，全部配置 RLS；
--      v0.8 新增私信（conversations / conversation_participants / messages）、关注（user_follows）、
--      商家认领（shop_claims）、站内通知（notifications），帖子新增图片 / 分类 / 置顶 / 加精，举报支持私信；
--      v0.9 新增用户评分（shop_ratings）、平台测评（admin_shop_ratings）、评分审计（shop_rating_audit / admin_operation_logs）、
--      自动榜单（rankings.type / rule_config / calculation_note）、帖子置顶有效期（pin_expires_at）与店铺浏览量（view_count）。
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
  images      TEXT[]       NOT NULL DEFAULT '{}',
  category    VARCHAR(20)  NOT NULL DEFAULT 'food'
              CONSTRAINT chk_posts_category CHECK (category IN ('food', 'shop', 'help')),
  is_pinned   BOOLEAN      NOT NULL DEFAULT FALSE,
  is_featured BOOLEAN      NOT NULL DEFAULT FALSE,
  status      VARCHAR(20)  NOT NULL DEFAULT 'published'
              CHECK (status IN ('published', 'hidden', 'pending', 'rejected')),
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
CREATE INDEX IF NOT EXISTS idx_posts_category_created ON posts (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_pinned_created ON posts (is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_featured ON posts (is_featured) WHERE is_featured = TRUE;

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
  target_type VARCHAR(20)  NOT NULL
              CONSTRAINT reports_target_type_check CHECK (target_type IN ('post', 'comment', 'message', 'rating')),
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

-- ───────────────────────── v0.8.0 私信 / 关注 / 商家认领 / 通知 / 社区增强 ─────────────────────────
CREATE INDEX IF NOT EXISTS idx_posts_category_created ON posts (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_pinned_created ON posts (is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_featured ON posts (is_featured) WHERE is_featured = TRUE;
CREATE INDEX IF NOT EXISTS idx_reports_target_message ON reports (target_type, target_id)
  WHERE target_type = 'message';

-- 私信会话 / 参与者 / 消息
CREATE TABLE IF NOT EXISTS conversations (
  id         SERIAL      PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS conversation_participants (
  conversation_id INT         NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id         UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_read_at    TIMESTAMPTZ NULL,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_conversation_participants_user ON conversation_participants (user_id);

CREATE TABLE IF NOT EXISTS messages (
  id              SERIAL      PRIMARY KEY,
  conversation_id INT         NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content         TEXT        NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_read         BOOLEAN     NOT NULL DEFAULT FALSE,
  CONSTRAINT chk_messages_content_not_blank CHECK (char_length(btrim(content)) > 0),
  CONSTRAINT chk_messages_content_length CHECK (char_length(content) <= 2000)
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages (conversation_id, created_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages (conversation_id, is_read) WHERE is_read = FALSE;

CREATE OR REPLACE FUNCTION public.enforce_conversation_participants_limit()
RETURNS TRIGGER AS $$
BEGIN
  IF (
    SELECT COUNT(*) FROM public.conversation_participants
    WHERE conversation_id = NEW.conversation_id
  ) >= 2 THEN
    RAISE EXCEPTION '一个会话最多包含两个参与者';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_conversation_participants_limit ON conversation_participants;
CREATE TRIGGER trg_conversation_participants_limit
  BEFORE INSERT ON conversation_participants
  FOR EACH ROW EXECUTE FUNCTION public.enforce_conversation_participants_limit();

-- 关注关系
CREATE TABLE IF NOT EXISTS user_follows (
  id           SERIAL      PRIMARY KEY,
  follower_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  following_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_follows_follower_following UNIQUE (follower_id, following_id),
  CONSTRAINT chk_user_follows_not_self CHECK (follower_id <> following_id)
);
CREATE INDEX IF NOT EXISTS idx_user_follows_following ON user_follows (following_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_follows_follower ON user_follows (follower_id, created_at DESC);

-- 商家认领
CREATE TABLE IF NOT EXISTS shop_claims (
  id           SERIAL       PRIMARY KEY,
  shop_id      INT          NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  applicant_id UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  contact      VARCHAR(100) NOT NULL,
  reason       TEXT         NOT NULL DEFAULT '',
  status       VARCHAR(20)  NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  review_note  TEXT         NOT NULL DEFAULT '',
  reviewed_by  UUID         NULL REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at  TIMESTAMPTZ  NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_shop_claims_contact_not_blank CHECK (char_length(btrim(contact)) > 0),
  CONSTRAINT chk_shop_claims_reason_not_blank CHECK (char_length(btrim(reason)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_shop_claims_status_created ON shop_claims (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_claims_shop ON shop_claims (shop_id);
CREATE INDEX IF NOT EXISTS idx_shop_claims_applicant ON shop_claims (applicant_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_claims_one_approved
  ON shop_claims (shop_id) WHERE status = 'approved';
CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_claims_active_applicant
  ON shop_claims (shop_id, applicant_id) WHERE status IN ('pending', 'approved');

CREATE OR REPLACE FUNCTION public.has_approved_shop_claim(target_shop_id INT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shop_claims
    WHERE shop_id = target_shop_id AND status = 'approved'
  )
$$;

-- 站内通知
CREATE TABLE IF NOT EXISTS notifications (
  id           SERIAL       PRIMARY KEY,
  user_id      UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type         VARCHAR(40)  NOT NULL,
  title        VARCHAR(120) NOT NULL,
  content      TEXT         NOT NULL DEFAULT '',
  related_type VARCHAR(30)  NULL,
  related_id   INT          NULL,
  is_read      BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications (user_id, is_read) WHERE is_read = FALSE;

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON conversations;
CREATE TRIGGER trg_conversations_updated_at BEFORE UPDATE ON conversations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_shop_claims_updated_at ON shop_claims;
CREATE TRIGGER trg_shop_claims_updated_at BEFORE UPDATE ON shop_claims
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_messages_sender_auth_user') THEN
      ALTER TABLE public.messages
        ADD CONSTRAINT fk_messages_sender_auth_user
        FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_conversation_participants_user_auth_user') THEN
      ALTER TABLE public.conversation_participants
        ADD CONSTRAINT fk_conversation_participants_user_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_follows_follower_auth_user') THEN
      ALTER TABLE public.user_follows
        ADD CONSTRAINT fk_user_follows_follower_auth_user
        FOREIGN KEY (follower_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_follows_following_auth_user') THEN
      ALTER TABLE public.user_follows
        ADD CONSTRAINT fk_user_follows_following_auth_user
        FOREIGN KEY (following_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_claims_applicant_auth_user') THEN
      ALTER TABLE public.shop_claims
        ADD CONSTRAINT fk_shop_claims_applicant_auth_user
        FOREIGN KEY (applicant_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_claims_reviewed_by_auth_user') THEN
      ALTER TABLE public.shop_claims
        ADD CONSTRAINT fk_shop_claims_reviewed_by_auth_user
        FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_notifications_user_auth_user') THEN
      ALTER TABLE public.notifications
        ADD CONSTRAINT fk_notifications_user_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
  END IF;
END
$$;

-- v0.8.0 RLS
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
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 v0.8 RLS 策略配置';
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
    RAISE NOTICE '未检测到 Supabase auth schema（auth.users / auth.uid），跳过 v0.8 RLS 策略配置';
    RETURN;
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'conversations', 'conversation_participants', 'messages',
    'user_follows', 'shop_claims', 'notifications'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;

  EXECUTE 'REVOKE ALL ON TABLE public.conversations, public.conversation_participants, public.messages FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.conversations, public.conversation_participants, public.messages TO authenticated';
  EXECUTE 'GRANT INSERT ON public.messages TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.messages_id_seq TO authenticated';
  EXECUTE 'GRANT UPDATE (is_read) ON public.messages TO authenticated';
  EXECUTE 'GRANT UPDATE (last_read_at) ON public.conversation_participants TO authenticated';

  EXECUTE 'CREATE POLICY conversations_select_participant ON public.conversations
             FOR SELECT TO authenticated USING (EXISTS (
               SELECT 1 FROM public.conversation_participants cp
               WHERE cp.conversation_id = conversations.id AND cp.user_id = auth.uid()
             ))';
  EXECUTE 'CREATE POLICY conversations_admin_all ON public.conversations
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'CREATE POLICY conversation_participants_select_own ON public.conversation_participants
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY conversation_participants_update_own_last_read ON public.conversation_participants
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY conversation_participants_admin_all ON public.conversation_participants
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'CREATE POLICY messages_select_participant ON public.messages
             FOR SELECT TO authenticated USING (EXISTS (
               SELECT 1 FROM public.conversation_participants cp
               WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
             ))';
  EXECUTE 'CREATE POLICY messages_insert_participant ON public.messages
             FOR INSERT TO authenticated WITH CHECK (
               sender_id = auth.uid()
               AND EXISTS (
                 SELECT 1 FROM public.conversation_participants cp
                 WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
               )
             )';
  EXECUTE 'CREATE POLICY messages_update_read_participant ON public.messages
             FOR UPDATE TO authenticated USING (EXISTS (
               SELECT 1 FROM public.conversation_participants cp
               WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
             )) WITH CHECK (EXISTS (
               SELECT 1 FROM public.conversation_participants cp
               WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
             ))';
  EXECUTE 'CREATE POLICY messages_admin_all ON public.messages
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'GRANT SELECT ON public.user_follows TO anon, authenticated';
  EXECUTE 'GRANT INSERT, DELETE ON public.user_follows TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.user_follows_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY user_follows_select_public ON public.user_follows
             FOR SELECT TO anon, authenticated USING (true)';
  EXECUTE 'CREATE POLICY user_follows_insert_own ON public.user_follows
             FOR INSERT TO authenticated WITH CHECK (
               follower_id = auth.uid() AND follower_id <> following_id
             )';
  EXECUTE 'CREATE POLICY user_follows_delete_own ON public.user_follows
             FOR DELETE TO authenticated USING (follower_id = auth.uid())';
  EXECUTE 'CREATE POLICY user_follows_admin_all ON public.user_follows
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'REVOKE ALL ON TABLE public.shop_claims FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.shop_claims TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.shop_claims_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY shop_claims_select_own ON public.shop_claims
             FOR SELECT TO authenticated USING (applicant_id = auth.uid() OR public.is_admin())';
  EXECUTE 'CREATE POLICY shop_claims_insert_own_pending ON public.shop_claims
             FOR INSERT TO authenticated WITH CHECK (
               applicant_id = auth.uid()
               AND status = ''pending''
               AND review_note = ''''
               AND reviewed_by IS NULL
               AND reviewed_at IS NULL
               AND EXISTS (
                 SELECT 1 FROM public.shops s
                 JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               )
               AND NOT public.has_approved_shop_claim(shop_id)
             )';
  EXECUTE 'CREATE POLICY shop_claims_admin_all ON public.shop_claims
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'REVOKE ALL ON TABLE public.notifications FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.notifications TO authenticated';
  EXECUTE 'GRANT UPDATE (is_read) ON public.notifications TO authenticated';
  EXECUTE 'CREATE POLICY notifications_select_own ON public.notifications
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY notifications_update_own_read ON public.notifications
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY notifications_admin_all ON public.notifications
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'DROP POLICY IF EXISTS reports_insert_own ON public.reports';
  EXECUTE 'CREATE POLICY reports_insert_own ON public.reports
             FOR INSERT TO authenticated WITH CHECK (
               reporter_id = auth.uid()
               AND status = ''pending''
               AND (
                 target_type IN (''post'', ''comment'')
                 OR (
                   target_type = ''message''
                   AND EXISTS (
                     SELECT 1 FROM public.messages m
                     JOIN public.conversation_participants cp ON cp.conversation_id = m.conversation_id
                     WHERE m.id = target_id AND cp.user_id = auth.uid()
                   )
                 )
               )
             )';

  EXECUTE 'GRANT INSERT ON public.notifications TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.notifications_id_seq TO authenticated';
  EXECUTE 'GRANT UPDATE ON public.shop_claims TO authenticated';
  EXECUTE 'REVOKE ALL ON FUNCTION public.has_approved_shop_claim(INT) FROM PUBLIC';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.has_approved_shop_claim(INT) TO authenticated';
END
$$;

-- ================= v0.9.0 用户评分 / 平台测评 / 账号状态与用户管理 / 自动榜单 / 帖子置顶有效期 =================
-- 说明：
--   1. 仅新增表、列、索引、约束与 RLS 策略，不删除、不覆盖现有店铺、榜单、账号、帖子、评论与评价数据；
--   2. 新增 shop_ratings / admin_shop_ratings / shop_rating_audit / user_admin_status / admin_operation_logs；
--      既有 shop_reviews 为 v0.6 店铺审核记录表，保持不覆盖；v0.9 的文字评价存放在 shop_ratings.review；
--   3. rankings 增加 type / rule_config / calculation_note，支持自动榜单（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜）；
--   4. posts 增加 pin_expires_at；shops 增加 view_count；profiles 增加 can_rate / last_login_at；
--   5. 管理员角色只能由数据库配置：profiles.role 不对客户端开放，且由触发器拦截非数据库角色修改；
--   6. 可重复执行，单事务；⚠️ 执行前请务必先执行备份：
--        pg_dump -Fc "$DATABASE_URL" -f backup-before-v0.9.0.dump
--   7. 本地测试可使用 server/scripts/backup-db.sh（需配置本地数据库连接参数）。


-- ───────────────────────── 1) 基础字段增强 ─────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS can_rate BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS view_count INT NOT NULL DEFAULT 0;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS pin_expires_at TIMESTAMPTZ NULL;
ALTER TABLE public.reviews ALTER COLUMN nickname SET DEFAULT '';

ALTER TABLE public.rankings ADD COLUMN IF NOT EXISTS type VARCHAR(30) NOT NULL DEFAULT 'manual';
ALTER TABLE public.rankings ADD COLUMN IF NOT EXISTS rule_config JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.rankings ADD COLUMN IF NOT EXISTS calculation_note TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_rankings_type') THEN
    ALTER TABLE public.rankings
      ADD CONSTRAINT chk_rankings_type CHECK (type IN ('manual', 'high_score', 'popular', 'recent_good', 'editor_pick'));
  END IF;
END
$$;
CREATE INDEX IF NOT EXISTS idx_rankings_type_status ON public.rankings (type, status);

-- 举报对象类型扩展为包含评分（恶意评分举报）
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_target_type_check CHECK (target_type IN ('post', 'comment', 'message', 'rating'));
CREATE INDEX IF NOT EXISTS idx_reports_target_rating ON public.reports (target_type, target_id)
  WHERE target_type = 'rating';

-- ───────────────────────── 2) 用户评分 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.shop_ratings (
  id            SERIAL       PRIMARY KEY,
  shop_id       INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id       UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score         NUMERIC(2,1) NOT NULL,
  review        TEXT         NOT NULL DEFAULT '',
  status        VARCHAR(20)  NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'hidden', 'deleted')),
  hidden_reason TEXT         NOT NULL DEFAULT '',
  handled_by    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at    TIMESTAMPTZ  NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_shop_ratings_shop_user UNIQUE (shop_id, user_id),
  CONSTRAINT chk_shop_ratings_score CHECK (score >= 1 AND score <= 5),
  CONSTRAINT chk_shop_ratings_half_star CHECK (score * 2 = floor(score * 2)),
  CONSTRAINT chk_shop_ratings_review_length CHECK (char_length(review) <= 1000)
);
CREATE INDEX IF NOT EXISTS idx_shop_ratings_shop_status_created ON public.shop_ratings (shop_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_ratings_user ON public.shop_ratings (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_ratings_status ON public.shop_ratings (status, created_at DESC);

DROP TRIGGER IF EXISTS trg_shop_ratings_updated_at ON public.shop_ratings;
CREATE TRIGGER trg_shop_ratings_updated_at BEFORE UPDATE ON public.shop_ratings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 3) 管理员平台测评 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_shop_ratings (
  id         SERIAL       PRIMARY KEY,
  shop_id    INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  admin_id   UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score      NUMERIC(2,1) NOT NULL,
  comment    TEXT         NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_admin_shop_ratings_shop_admin UNIQUE (shop_id, admin_id),
  CONSTRAINT chk_admin_shop_ratings_score CHECK (score >= 1 AND score <= 5),
  CONSTRAINT chk_admin_shop_ratings_half_star CHECK (score * 2 = floor(score * 2)),
  CONSTRAINT chk_admin_shop_ratings_comment_length CHECK (char_length(comment) <= 1000)
);
CREATE INDEX IF NOT EXISTS idx_admin_shop_ratings_shop ON public.admin_shop_ratings (shop_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_admin_shop_ratings_updated_at ON public.admin_shop_ratings;
CREATE TRIGGER trg_admin_shop_ratings_updated_at BEFORE UPDATE ON public.admin_shop_ratings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 4) 评分审计与操作日志 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.shop_rating_audit (
  id            SERIAL       PRIMARY KEY,
  shop_id       INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  rating_id     INT          NULL,
  operator_id   UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  operator_role VARCHAR(20)  NOT NULL DEFAULT 'admin',
  action        VARCHAR(50)  NOT NULL,
  old_score     NUMERIC(2,1) NULL,
  new_score     NUMERIC(2,1) NULL,
  reason        TEXT         NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_rating_audit_shop ON public.shop_rating_audit (shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_rating_audit_rating ON public.shop_rating_audit (rating_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_rating_audit_operator ON public.shop_rating_audit (operator_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_admin_status (
  user_id        UUID         PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  status         VARCHAR(20)  NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'muted', 'banned')),
  rating_allowed BOOLEAN      NOT NULL DEFAULT TRUE,
  muted_until    TIMESTAMPTZ  NULL,
  reason         TEXT         NOT NULL DEFAULT '',
  updated_by     UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_admin_status_status ON public.user_admin_status (status);
CREATE INDEX IF NOT EXISTS idx_user_admin_status_updated_by ON public.user_admin_status (updated_by);

CREATE TABLE IF NOT EXISTS public.admin_operation_logs (
  id          SERIAL       PRIMARY KEY,
  admin_id    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  action      VARCHAR(80)  NOT NULL,
  target_type VARCHAR(30)  NOT NULL,
  target_id   VARCHAR(80)  NULL,
  reason      TEXT         NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_operation_logs_created ON public.admin_operation_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_operation_logs_target ON public.admin_operation_logs (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_admin_operation_logs_admin ON public.admin_operation_logs (admin_id, created_at DESC);

-- 账号写权限辅助函数（供后端与 PostgREST RLS 共用）
CREATE OR REPLACE FUNCTION public.is_account_write_allowed(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.user_admin_status u
    WHERE u.user_id = uid
      AND (
        u.status = 'banned'
        OR (
          u.status = 'muted'
          AND (u.muted_until IS NULL OR u.muted_until > NOW())
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_account_rating_allowed(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_account_write_allowed(uid)
    AND COALESCE(
      (SELECT u.rating_allowed FROM public.user_admin_status u WHERE u.user_id = uid),
      TRUE
    )
    AND COALESCE(
      (SELECT p.can_rate FROM public.profiles p WHERE p.id = uid),
      TRUE
    );
$$;

-- 管理员角色只能由数据库配置：拦截 anon / authenticated 修改 profiles.role
CREATE OR REPLACE FUNCTION public.enforce_profile_role_db_only()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION '管理员角色只能由数据库配置';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_profiles_role_guard ON public.profiles;
CREATE TRIGGER trg_profiles_role_guard BEFORE UPDATE OF role ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_role_db_only();

-- ───────────────────────── 5) Supabase auth.users 外键 ─────────────────────────
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_ratings_user_auth_user') THEN
      ALTER TABLE public.shop_ratings
        ADD CONSTRAINT fk_shop_ratings_user_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_ratings_handled_by_auth_user') THEN
      ALTER TABLE public.shop_ratings
        ADD CONSTRAINT fk_shop_ratings_handled_by_auth_user
        FOREIGN KEY (handled_by) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_admin_shop_ratings_admin_auth_user') THEN
      ALTER TABLE public.admin_shop_ratings
        ADD CONSTRAINT fk_admin_shop_ratings_admin_auth_user
        FOREIGN KEY (admin_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_rating_audit_operator_auth_user') THEN
      ALTER TABLE public.shop_rating_audit
        ADD CONSTRAINT fk_shop_rating_audit_operator_auth_user
        FOREIGN KEY (operator_id) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_admin_operation_logs_admin_auth_user') THEN
      ALTER TABLE public.admin_operation_logs
        ADD CONSTRAINT fk_admin_operation_logs_admin_auth_user
        FOREIGN KEY (admin_id) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_admin_status_user_auth_user') THEN
      ALTER TABLE public.user_admin_status
        ADD CONSTRAINT fk_user_admin_status_user_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_admin_status_updated_by_auth_user') THEN
      ALTER TABLE public.user_admin_status
        ADD CONSTRAINT fk_user_admin_status_updated_by_auth_user
        FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
  END IF;
END
$$;

-- ───────────────────────── 6) v0.9.0 RLS ─────────────────────────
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
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 v0.9 RLS 策略配置';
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
    RAISE NOTICE '未检测到 Supabase auth schema（auth.users / auth.uid），跳过 v0.9 RLS 策略配置';
    RETURN;
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'shop_ratings', 'admin_shop_ratings', 'shop_rating_audit', 'user_admin_status', 'admin_operation_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;

  -- 用户评分：游客只能读 active 且店铺公开的评分；登录用户可读 active / 自己的记录，仅可写自己的评分
  EXECUTE 'REVOKE ALL ON TABLE public.shop_ratings FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.shop_ratings TO anon';
  EXECUTE 'GRANT SELECT, INSERT, DELETE ON public.shop_ratings TO authenticated';
  EXECUTE 'GRANT UPDATE (score, review, status, hidden_reason, handled_by, handled_at, updated_at) ON public.shop_ratings TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.shop_ratings_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY shop_ratings_select_public ON public.shop_ratings
             FOR SELECT TO anon USING (
               status = ''active'' AND EXISTS (
                 SELECT 1 FROM public.shops s JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               )
             )';
  EXECUTE 'CREATE POLICY shop_ratings_select_auth ON public.shop_ratings
             FOR SELECT TO authenticated USING (
               (status = ''active'' AND EXISTS (
                 SELECT 1 FROM public.shops s JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               ))
               OR user_id = auth.uid()
               OR public.is_admin()
             )';
  EXECUTE 'CREATE POLICY shop_ratings_insert_own ON public.shop_ratings
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND status = ''active''
               AND hidden_reason = ''''
               AND handled_by IS NULL
               AND handled_at IS NULL
               AND public.is_account_rating_allowed(auth.uid())
               AND EXISTS (
                 SELECT 1 FROM public.shops s JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               )
             )';
  EXECUTE 'CREATE POLICY shop_ratings_update_own ON public.shop_ratings
             FOR UPDATE TO authenticated USING (
               user_id = auth.uid() AND status = ''active'' AND public.is_account_rating_allowed(auth.uid())
             )
             WITH CHECK (
               user_id = auth.uid()
               AND status = ''active''
               AND hidden_reason = ''''
               AND handled_by IS NULL
               AND handled_at IS NULL
               AND public.is_account_rating_allowed(auth.uid())
             )';
  EXECUTE 'CREATE POLICY shop_ratings_delete_own ON public.shop_ratings
             FOR DELETE TO authenticated USING (
               user_id = auth.uid() AND status = ''active'' AND public.is_account_rating_allowed(auth.uid())
             )';
  EXECUTE 'CREATE POLICY shop_ratings_admin_all ON public.shop_ratings
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 平台测评：公开可读；仅管理员可写
  EXECUTE 'REVOKE ALL ON TABLE public.admin_shop_ratings FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.admin_shop_ratings TO anon, authenticated';
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.admin_shop_ratings TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.admin_shop_ratings_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY admin_shop_ratings_select_public ON public.admin_shop_ratings
             FOR SELECT TO anon, authenticated USING (
               EXISTS (
                 SELECT 1 FROM public.shops s JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               ) OR public.is_admin()
             )';
  EXECUTE 'CREATE POLICY admin_shop_ratings_admin_all ON public.admin_shop_ratings
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 审计表与操作日志：仅管理员可读可写（后端服务使用 postgres 连接）
  EXECUTE 'REVOKE ALL ON TABLE public.shop_rating_audit, public.admin_operation_logs, public.user_admin_status FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.shop_rating_audit, public.admin_operation_logs TO authenticated';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_admin_status TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.shop_rating_audit_id_seq, public.admin_operation_logs_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY shop_rating_audit_admin_select ON public.shop_rating_audit
             FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'CREATE POLICY shop_rating_audit_admin_insert ON public.shop_rating_audit
             FOR INSERT TO authenticated WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY admin_operation_logs_admin_select ON public.admin_operation_logs
             FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'CREATE POLICY admin_operation_logs_admin_insert ON public.admin_operation_logs
             FOR INSERT TO authenticated WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY user_admin_status_select_own_or_admin ON public.user_admin_status
             FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin())';
  EXECUTE 'CREATE POLICY user_admin_status_admin_all ON public.user_admin_status
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_shop_ratings TO authenticated';

  -- 普通用户不能直接修改 profiles.can_rate / role（仅管理员或数据库可改）
  EXECUTE 'REVOKE UPDATE (can_rate) ON public.profiles FROM anon, authenticated';
  EXECUTE 'REVOKE UPDATE (role) ON public.profiles FROM anon, authenticated';

  -- 被禁言 / 封禁的账号通过 PostgREST 也不能发帖、评论、投票或发送私信
  EXECUTE 'DROP POLICY IF EXISTS posts_insert_own ON public.posts';
  EXECUTE 'CREATE POLICY posts_insert_own ON public.posts
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND public.is_account_write_allowed(auth.uid())
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
  EXECUTE 'DROP POLICY IF EXISTS posts_update_own ON public.posts';
  EXECUTE 'CREATE POLICY posts_update_own ON public.posts
             FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.is_account_write_allowed(auth.uid()))
             WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND public.is_account_write_allowed(auth.uid())
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
  EXECUTE 'DROP POLICY IF EXISTS post_comments_insert_own ON public.post_comments';
  EXECUTE 'CREATE POLICY post_comments_insert_own ON public.post_comments
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND public.is_account_write_allowed(auth.uid())
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
               AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published'')
             )';
  EXECUTE 'DROP POLICY IF EXISTS post_comments_update_own ON public.post_comments';
  EXECUTE 'CREATE POLICY post_comments_update_own ON public.post_comments
             FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.is_account_write_allowed(auth.uid()))
             WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND public.is_account_write_allowed(auth.uid())
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
  EXECUTE 'DROP POLICY IF EXISTS votes_insert_own ON public.votes';
  EXECUTE 'CREATE POLICY votes_insert_own ON public.votes
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid() AND status = ''published'' AND public.is_account_write_allowed(auth.uid())
             )';
  EXECUTE 'DROP POLICY IF EXISTS votes_update_own ON public.votes';
  EXECUTE 'CREATE POLICY votes_update_own ON public.votes
             FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.is_account_write_allowed(auth.uid()))
             WITH CHECK (
               user_id = auth.uid() AND status = ''published'' AND public.is_account_write_allowed(auth.uid())
             )';
  EXECUTE 'DROP POLICY IF EXISTS vote_records_insert_own ON public.vote_records';
  EXECUTE 'CREATE POLICY vote_records_insert_own ON public.vote_records
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND public.is_account_write_allowed(auth.uid())
               AND EXISTS (SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.status = ''published'')
               AND EXISTS (
                 SELECT 1 FROM public.vote_options o
                 WHERE o.id = option_id AND o.vote_id = vote_id
               )
             )';
  EXECUTE 'DROP POLICY IF EXISTS messages_insert_participant ON public.messages';
  EXECUTE 'CREATE POLICY messages_insert_participant ON public.messages
             FOR INSERT TO authenticated WITH CHECK (
               sender_id = auth.uid()
               AND public.is_account_write_allowed(auth.uid())
               AND EXISTS (
                 SELECT 1 FROM public.conversation_participants cp
                 WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
               )
             )';
  -- 管理员不能查看私信内容：移除管理员对 messages 的读取 / 操作策略（管理员举报处理由后端服务完成，不返回正文）
  EXECUTE 'DROP POLICY IF EXISTS messages_admin_all ON public.messages';

  -- 帖子：阻止非管理员通过 PostgREST 篡改置顶 / 加精 / 状态 / 过期时间
  EXECUTE 'CREATE OR REPLACE FUNCTION public.enforce_post_moderation_fields()
             RETURNS TRIGGER LANGUAGE plpgsql AS $fn$
             BEGIN
               IF current_user IN (''authenticated'', ''anon'') AND NOT public.is_admin() THEN
                 IF TG_OP = ''INSERT'' THEN
                   IF NEW.is_pinned = TRUE OR NEW.is_featured = TRUE OR NEW.pin_expires_at IS NOT NULL OR NEW.status <> ''published'' THEN
                     RAISE EXCEPTION ''仅管理员可以设置帖子置顶、加精或状态'';
                   END IF;
                 ELSE
                   IF NEW.is_pinned IS DISTINCT FROM OLD.is_pinned
                      OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
                      OR NEW.pin_expires_at IS DISTINCT FROM OLD.pin_expires_at
                      OR NEW.status IS DISTINCT FROM OLD.status THEN
                     RAISE EXCEPTION ''仅管理员可以设置帖子置顶、加精或状态'';
                   END IF;
                 END IF;
               END IF;
               RETURN NEW;
             END;
             $fn$';
  EXECUTE 'DROP TRIGGER IF EXISTS trg_posts_moderation_guard ON public.posts';
  EXECUTE 'CREATE TRIGGER trg_posts_moderation_guard BEFORE INSERT OR UPDATE ON public.posts
             FOR EACH ROW EXECUTE FUNCTION public.enforce_post_moderation_fields()';

  -- 举报：允许登录用户举报他人公开店铺下的 active 评分（不能举报自己的评分）
  EXECUTE 'DROP POLICY IF EXISTS reports_insert_own ON public.reports';
  EXECUTE 'CREATE POLICY reports_insert_own ON public.reports
             FOR INSERT TO authenticated WITH CHECK (
               reporter_id = auth.uid()
               AND status = ''pending''
               AND (
                 target_type IN (''post'', ''comment'')
                 OR (
                   target_type = ''message''
                   AND EXISTS (
                     SELECT 1 FROM public.messages m
                     JOIN public.conversation_participants cp ON cp.conversation_id = m.conversation_id
                     WHERE m.id = target_id AND cp.user_id = auth.uid()
                   )
                 )
                 OR (
                   target_type = ''rating''
                   AND EXISTS (
                     SELECT 1 FROM public.shop_ratings sr
                     JOIN public.shops s ON s.id = sr.shop_id
                     JOIN public.categories c ON c.id = s.category_id
                     WHERE sr.id = target_id
                       AND sr.status = ''active''
                       AND sr.user_id <> auth.uid()
                       AND s.status = ''published''
                       AND c.status = ''active''
                   )
                 )
               )
             )';
END
$$;

-- ================= v0.9.0 增量 · 功能聚合与消息提醒（通知设置 / 社区公告 / 事件去重 / RLS 收紧） =================
-- 说明：仅新增表、列、索引与 RLS 策略，不删除、不覆盖现有数据；可重复执行。
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS event_key VARCHAR(160) NULL;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS related_uuid UUID NULL;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS extra JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_event
  ON public.notifications (user_id, type, event_key)
  WHERE event_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_type_created
  ON public.notifications (user_id, type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read
  ON public.notifications (user_id, is_read) WHERE is_read = FALSE;

CREATE TABLE IF NOT EXISTS public.notification_settings (
  user_id               UUID        PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  comment_enabled       BOOLEAN     NOT NULL DEFAULT TRUE,
  like_enabled          BOOLEAN     NOT NULL DEFAULT TRUE,
  reply_enabled         BOOLEAN     NOT NULL DEFAULT TRUE,
  follow_enabled        BOOLEAN     NOT NULL DEFAULT TRUE,
  merchant_claim_enabled BOOLEAN    NOT NULL DEFAULT TRUE,
  announcement_enabled  BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notification_settings_updated ON public.notification_settings (updated_at DESC);
DROP TRIGGER IF EXISTS trg_notification_settings_updated_at ON public.notification_settings;
CREATE TRIGGER trg_notification_settings_updated_at
  BEFORE UPDATE ON public.notification_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.announcements (
  id              SERIAL       PRIMARY KEY,
  title           VARCHAR(120) NOT NULL,
  content         TEXT         NOT NULL DEFAULT '',
  created_by      UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_count INT          NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_announcements_title_not_blank CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT chk_announcements_content_not_blank CHECK (char_length(btrim(content)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_announcements_created ON public.announcements (created_at DESC, id DESC);

DO $$
DECLARE
  has_roles BOOLEAN;
  has_auth BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') INTO has_roles;
  SELECT to_regclass('auth.users') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'auth' AND p.proname = 'uid'
     ) INTO has_auth;

  IF NOT has_roles OR NOT has_auth THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色或 auth.uid()，跳过 RLS 策略配置';
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.notification_settings FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE ON public.notification_settings TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS notification_settings_select_own ON public.notification_settings';
  EXECUTE 'CREATE POLICY notification_settings_select_own ON public.notification_settings
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notification_settings_insert_own ON public.notification_settings';
  EXECUTE 'CREATE POLICY notification_settings_insert_own ON public.notification_settings
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notification_settings_update_own ON public.notification_settings';
  EXECUTE 'CREATE POLICY notification_settings_update_own ON public.notification_settings
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notification_settings_admin_select ON public.notification_settings';
  EXECUTE 'CREATE POLICY notification_settings_admin_select ON public.notification_settings
             FOR SELECT TO authenticated USING (public.is_admin())';

  EXECUTE 'ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.announcements FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.announcements TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.announcements_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS announcements_select_authenticated ON public.announcements';
  EXECUTE 'CREATE POLICY announcements_select_authenticated ON public.announcements
             FOR SELECT TO authenticated USING (true)';
  EXECUTE 'DROP POLICY IF EXISTS announcements_admin_all ON public.announcements';
  EXECUTE 'CREATE POLICY announcements_admin_all ON public.announcements
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'REVOKE ALL ON TABLE public.notifications FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.notifications TO authenticated';
  EXECUTE 'GRANT UPDATE (is_read, read_at) ON public.notifications TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS notifications_select_own ON public.notifications';
  EXECUTE 'CREATE POLICY notifications_select_own ON public.notifications
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notifications_update_own_read ON public.notifications';
  EXECUTE 'CREATE POLICY notifications_update_own_read ON public.notifications
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notifications_admin_all ON public.notifications';
  EXECUTE 'CREATE POLICY notifications_admin_all ON public.notifications
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'DROP POLICY IF EXISTS messages_admin_all ON public.messages';
  EXECUTE 'DROP POLICY IF EXISTS conversations_admin_all ON public.conversations';
  EXECUTE 'DROP POLICY IF EXISTS conversation_participants_admin_all ON public.conversation_participants';
END
$$;

-- ───────────────────────── v0.9.2 增量：站内短信补全与测试账号删除 ─────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_test_account BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_profiles_is_test_account
  ON public.profiles (is_test_account) WHERE is_test_account = TRUE;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS handle_note TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.rating_appeals (
  id            BIGSERIAL    PRIMARY KEY,
  rating_id     BIGINT       NOT NULL REFERENCES public.shop_ratings(id) ON DELETE CASCADE,
  user_id       UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason        TEXT         NOT NULL,
  status        VARCHAR(20)  NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note   TEXT         NOT NULL DEFAULT '',
  handled_by    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at    TIMESTAMPTZ  NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rating_appeals_reason_not_blank CHECK (char_length(btrim(reason)) > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rating_appeals_pending
  ON public.rating_appeals (rating_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_rating_appeals_user_created
  ON public.rating_appeals (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rating_appeals_status_created
  ON public.rating_appeals (status, created_at DESC, id DESC);
DROP TRIGGER IF EXISTS trg_rating_appeals_updated_at ON public.rating_appeals;
CREATE TRIGGER trg_rating_appeals_updated_at
  BEFORE UPDATE ON public.rating_appeals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.account_deletion_logs (
  id              BIGSERIAL    PRIMARY KEY,
  admin_id        UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_user_id  UUID         NOT NULL,
  target_nickname VARCHAR(120) NOT NULL DEFAULT '',
  target_role     VARCHAR(20)  NOT NULL DEFAULT 'user',
  mode            VARCHAR(20)  NOT NULL DEFAULT 'single'
                  CHECK (mode IN ('single', 'batch')),
  reason          TEXT         NOT NULL,
  impact          JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_account_deletion_logs_reason_not_blank CHECK (char_length(btrim(reason)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_account_deletion_logs_created
  ON public.account_deletion_logs (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_account_deletion_logs_target
  ON public.account_deletion_logs (target_user_id);
CREATE TABLE IF NOT EXISTS public.account_deletion_backups (
  id             BIGSERIAL   PRIMARY KEY,
  log_id         BIGINT      NOT NULL REFERENCES public.account_deletion_logs(id) ON DELETE CASCADE,
  target_user_id UUID        NOT NULL,
  snapshot       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_account_deletion_backups_log
  ON public.account_deletion_backups (log_id);

-- v0.9.2 新增表 RLS（仅在存在 Supabase anon/authenticated 与 auth.uid() 时启用）
DO $$
DECLARE
  has_roles BOOLEAN;
  has_auth BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') INTO has_roles;
  SELECT to_regclass('auth.users') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'auth' AND p.proname = 'uid'
     ) INTO has_auth;
  IF NOT has_roles OR NOT has_auth THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色或 auth.uid()，跳过 v0.9.2 RLS 策略配置';
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE public.rating_appeals ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.rating_appeals FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.rating_appeals TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.rating_appeals_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS rating_appeals_select_own ON public.rating_appeals';
  EXECUTE 'CREATE POLICY rating_appeals_select_own ON public.rating_appeals FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS rating_appeals_insert_own ON public.rating_appeals';
  EXECUTE 'CREATE POLICY rating_appeals_insert_own ON public.rating_appeals FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS rating_appeals_admin_select ON public.rating_appeals';
  EXECUTE 'CREATE POLICY rating_appeals_admin_select ON public.rating_appeals FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'DROP POLICY IF EXISTS rating_appeals_admin_update ON public.rating_appeals';
  EXECUTE 'CREATE POLICY rating_appeals_admin_update ON public.rating_appeals FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'ALTER TABLE public.account_deletion_logs ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.account_deletion_logs FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.account_deletion_logs TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS account_deletion_logs_admin_select ON public.account_deletion_logs';
  EXECUTE 'CREATE POLICY account_deletion_logs_admin_select ON public.account_deletion_logs FOR SELECT TO authenticated USING (public.is_admin())';

  EXECUTE 'ALTER TABLE public.account_deletion_backups ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.account_deletion_backups FROM anon, authenticated';
END
$$;



-- v0.9.3 新增社区投票与举报表（与迁移 20261230_v0_9_3_poll_reports.sql 保持一致）
-- ───────────────────────── 1) 投票主表 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.polls (
  id         SERIAL       PRIMARY KEY,
  post_id    INT          NULL REFERENCES public.posts(id) ON DELETE SET NULL,
  user_id    UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_polls_title_not_blank CHECK (char_length(btrim(title)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_polls_post ON public.polls (post_id);
CREATE INDEX IF NOT EXISTS idx_polls_status_created ON public.polls (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_polls_user ON public.polls (user_id);
DROP TRIGGER IF EXISTS trg_polls_updated_at ON public.polls;
CREATE TRIGGER trg_polls_updated_at
  BEFORE UPDATE ON public.polls
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 2) 投票选项 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.poll_options (
  id         SERIAL       PRIMARY KEY,
  poll_id    INT          NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  text       VARCHAR(200) NOT NULL,
  sort       INT          NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_poll_options_text_not_blank CHECK (char_length(btrim(text)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_poll_options_poll_sort ON public.poll_options (poll_id, sort, id);

-- ───────────────────────── 3) 投票记录 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.poll_votes (
  id         SERIAL      PRIMARY KEY,
  poll_id    INT         NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id  INT         NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_poll_vote_user_poll UNIQUE (user_id, poll_id)
);
CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON public.poll_votes (poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_votes_option ON public.poll_votes (option_id);

-- ───────────────────────── 4) 投票举报工单 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.poll_reports (
  id              BIGSERIAL    PRIMARY KEY,
  poll_id         INT          NULL REFERENCES public.polls(id) ON DELETE SET NULL,
  option_id       INT          NULL REFERENCES public.poll_options(id) ON DELETE SET NULL,
  target_type     VARCHAR(20)  NOT NULL
                  CHECK (target_type IN ('poll', 'option', 'post', 'comment')),
  target_id       INT          NOT NULL,
  reporter_id     UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason_type     VARCHAR(30)  NOT NULL
                  CHECK (reason_type IN ('spam', 'false_info', 'violation', 'malicious_inducement', 'personal_attack', 'other')),
  reason          VARCHAR(500) NOT NULL DEFAULT '',
  status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'accepted', 'resolved', 'rejected')),
  handle_note     TEXT         NOT NULL DEFAULT '',
  handled_by      UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at      TIMESTAMPTZ  NULL,
  target_snapshot JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_poll_reports_reason CHECK (reason_type <> 'other' OR char_length(btrim(reason)) > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_poll_reports_active_user_target
  ON public.poll_reports (reporter_id, target_type, target_id)
  WHERE status IN ('pending', 'accepted');
CREATE INDEX IF NOT EXISTS idx_poll_reports_status_created
  ON public.poll_reports (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_poll_reports_poll
  ON public.poll_reports (poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_reports_reporter
  ON public.poll_reports (reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_poll_reports_target
  ON public.poll_reports (target_type, target_id);
DROP TRIGGER IF EXISTS trg_poll_reports_updated_at ON public.poll_reports;
CREATE TRIGGER trg_poll_reports_updated_at
  BEFORE UPDATE ON public.poll_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 5) 迁移旧投票数据（仅复制，不删除旧表） ─────────────────────────
DO $$
BEGIN
  IF to_regclass('public.votes') IS NOT NULL THEN
    INSERT INTO public.polls (id, post_id, user_id, title, status, created_at, updated_at)
    SELECT id, post_id, user_id, title,
           CASE WHEN status IN ('published', 'hidden') THEN status ELSE 'published' END,
           created_at, updated_at
    FROM public.votes
    ON CONFLICT (id) DO NOTHING;
    PERFORM setval('public.polls_id_seq',
      GREATEST((SELECT COALESCE(MAX(id), 0) FROM public.polls), 1),
      (SELECT COUNT(*) > 0 FROM public.polls));
  END IF;

  IF to_regclass('public.vote_options') IS NOT NULL THEN
    INSERT INTO public.poll_options (id, poll_id, text, sort, created_at)
    SELECT id, vote_id, text, sort, created_at
    FROM public.vote_options
    ON CONFLICT (id) DO NOTHING;
    PERFORM setval('public.poll_options_id_seq',
      GREATEST((SELECT COALESCE(MAX(id), 0) FROM public.poll_options), 1),
      (SELECT COUNT(*) > 0 FROM public.poll_options));
  END IF;

  IF to_regclass('public.vote_records') IS NOT NULL THEN
    INSERT INTO public.poll_votes (id, poll_id, option_id, user_id, created_at)
    SELECT id, vote_id, option_id, user_id, created_at
    FROM public.vote_records
    ON CONFLICT DO NOTHING;
    PERFORM setval('public.poll_votes_id_seq',
      GREATEST((SELECT COALESCE(MAX(id), 0) FROM public.poll_votes), 1),
      (SELECT COUNT(*) > 0 FROM public.poll_votes));
  END IF;
END
$$;

-- ───────────────────────── 6) RLS（Supabase anon / authenticated） ─────────────────────────
DO $$
DECLARE
  has_roles BOOLEAN;
  has_auth BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') INTO has_roles;
  SELECT to_regclass('auth.users') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'auth' AND p.proname = 'uid'
     ) INTO has_auth;

  IF NOT has_roles OR NOT has_auth THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色或 auth.uid()，跳过投票举报 RLS 策略配置';
    RETURN;
  END IF;

  -- 投票主表：游客只读 published；登录用户可读 published / 自己的投票；管理员全部
  EXECUTE 'ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.polls FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.polls TO anon, authenticated';
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.polls TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.polls_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS polls_select_public ON public.polls';
  EXECUTE 'CREATE POLICY polls_select_public ON public.polls FOR SELECT TO anon USING (status = ''published'')';
  EXECUTE 'DROP POLICY IF EXISTS polls_select_auth ON public.polls';
  EXECUTE 'CREATE POLICY polls_select_auth ON public.polls FOR SELECT TO authenticated USING (status = ''published'' OR user_id = auth.uid() OR public.is_admin())';
  EXECUTE 'DROP POLICY IF EXISTS polls_insert_own ON public.polls';
  EXECUTE 'CREATE POLICY polls_insert_own ON public.polls FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'DROP POLICY IF EXISTS polls_update_own ON public.polls';
  EXECUTE 'CREATE POLICY polls_update_own ON public.polls FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS polls_delete_own ON public.polls';
  EXECUTE 'CREATE POLICY polls_delete_own ON public.polls FOR DELETE TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS polls_admin_all ON public.polls';
  EXECUTE 'CREATE POLICY polls_admin_all ON public.polls FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 投票选项：游客只读 published 投票的选项；管理员全部
  EXECUTE 'ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.poll_options FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.poll_options TO anon, authenticated';
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.poll_options TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.poll_options_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS poll_options_select_public ON public.poll_options';
  EXECUTE 'CREATE POLICY poll_options_select_public ON public.poll_options FOR SELECT TO anon USING (
     EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND p.status = ''published'')
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_options_select_auth ON public.poll_options';
  EXECUTE 'CREATE POLICY poll_options_select_auth ON public.poll_options FOR SELECT TO authenticated USING (
     EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND (p.status = ''published'' OR p.user_id = auth.uid()))
     OR public.is_admin()
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_options_write_own ON public.poll_options';
  EXECUTE 'CREATE POLICY poll_options_write_own ON public.poll_options FOR ALL TO authenticated USING (
     EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND p.user_id = auth.uid())
   ) WITH CHECK (
     EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND p.user_id = auth.uid())
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_options_admin_all ON public.poll_options';
  EXECUTE 'CREATE POLICY poll_options_admin_all ON public.poll_options FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 投票记录：仅本人可读自己的投票；游客不可写；管理员全部
  EXECUTE 'ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.poll_votes FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.poll_votes TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.poll_votes_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS poll_votes_select_own ON public.poll_votes';
  EXECUTE 'CREATE POLICY poll_votes_select_own ON public.poll_votes FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS poll_votes_insert_own ON public.poll_votes';
  EXECUTE 'CREATE POLICY poll_votes_insert_own ON public.poll_votes FOR INSERT TO authenticated WITH CHECK (
     user_id = auth.uid()
     AND EXISTS (
       SELECT 1 FROM public.poll_options o
       JOIN public.polls p ON p.id = o.poll_id
       WHERE o.id = option_id AND o.poll_id = poll_id AND p.status = ''published''
     )
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_votes_admin_all ON public.poll_votes';
  EXECUTE 'CREATE POLICY poll_votes_admin_all ON public.poll_votes FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 投票举报：用户只能查看 / 提交自己的举报；不能伪造状态、处理结果或管理员字段；管理员全部
  EXECUTE 'ALTER TABLE public.poll_reports ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.poll_reports FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.poll_reports TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.poll_reports_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS poll_reports_select_own ON public.poll_reports';
  EXECUTE 'CREATE POLICY poll_reports_select_own ON public.poll_reports FOR SELECT TO authenticated USING (reporter_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS poll_reports_insert_own ON public.poll_reports';
  EXECUTE 'CREATE POLICY poll_reports_insert_own ON public.poll_reports FOR INSERT TO authenticated WITH CHECK (
     reporter_id = auth.uid()
     AND status = ''pending''
     AND handle_note = ''''
     AND handled_by IS NULL
     AND handled_at IS NULL
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_reports_admin_select ON public.poll_reports';
  EXECUTE 'CREATE POLICY poll_reports_admin_select ON public.poll_reports FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'DROP POLICY IF EXISTS poll_reports_admin_update ON public.poll_reports';
  EXECUTE 'CREATE POLICY poll_reports_admin_update ON public.poll_reports FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
END
$$;

-- v0.9.4 性能优化：评分汇总预计算表 + 高频查询索引（与迁移 20261230_v0_9_4_perf_rating_stats_indexes.sql 一致）
CREATE TABLE IF NOT EXISTS public.shop_rating_stats (
  shop_id       INT          PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  rating_count  INT          NOT NULL DEFAULT 0,
  average_score NUMERIC(4, 2) NULL,
  distribution  JSONB        NOT NULL DEFAULT '{}'::jsonb,
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_type
  ON public.notifications (user_id, is_read, type) WHERE is_read = FALSE;
CREATE INDEX IF NOT EXISTS idx_notifications_user_type_created_at
  ON public.notifications (user_id, type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_unread_sender
  ON public.messages (conversation_id, sender_id, is_read) WHERE is_read = FALSE;
CREATE INDEX IF NOT EXISTS idx_shop_votes_shop_date ON public.shop_votes (shop_id, vote_date);
CREATE INDEX IF NOT EXISTS idx_reviews_shop_status ON public.reviews (shop_id, status);
CREATE INDEX IF NOT EXISTS idx_poll_reports_status_poll
  ON public.poll_reports (status, poll_id) WHERE status IN ('pending', 'accepted');
CREATE INDEX IF NOT EXISTS idx_rating_appeals_status_created
  ON public.rating_appeals (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_post_likes_post ON public.post_likes (post_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_post_created_pub
  ON public.post_comments (post_id, created_at ASC) WHERE status = 'published';

CREATE OR REPLACE FUNCTION public.refresh_shop_rating_stats(p_shop_id INT)
RETURNS VOID AS $$
DECLARE
  v_count INT;
  v_avg   NUMERIC(4, 2);
  v_dist  JSONB;
BEGIN
  IF p_shop_id IS NULL THEN
    RETURN;
  END IF;
  SELECT COUNT(*)::int, ROUND(AVG(score)::numeric, 2)
    INTO v_count, v_avg
  FROM public.shop_ratings
  WHERE shop_id = p_shop_id AND status = 'active';
  SELECT COALESCE(jsonb_object_agg(bucket::text, cnt), '{}'::jsonb)
    INTO v_dist
  FROM (
    SELECT GREATEST(1, LEAST(5, ROUND(score::numeric)::int)) AS bucket, COUNT(*)::int AS cnt
    FROM public.shop_ratings
    WHERE shop_id = p_shop_id AND status = 'active'
    GROUP BY 1
  ) t;
  INSERT INTO public.shop_rating_stats (shop_id, rating_count, average_score, distribution, updated_at)
  VALUES (p_shop_id, COALESCE(v_count, 0), v_avg, COALESCE(v_dist, '{}'::jsonb), NOW())
  ON CONFLICT (shop_id) DO UPDATE
    SET rating_count = EXCLUDED.rating_count,
        average_score = EXCLUDED.average_score,
        distribution = EXCLUDED.distribution,
        updated_at = NOW();
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.trg_shop_ratings_refresh_stats()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.refresh_shop_rating_stats(OLD.shop_id);
    RETURN OLD;
  END IF;
  PERFORM public.refresh_shop_rating_stats(NEW.shop_id);
  IF TG_OP = 'UPDATE' AND NEW.shop_id IS DISTINCT FROM OLD.shop_id THEN
    PERFORM public.refresh_shop_rating_stats(OLD.shop_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_shop_ratings_stats ON public.shop_ratings;
CREATE TRIGGER trg_shop_ratings_stats
  AFTER INSERT OR UPDATE OR DELETE ON public.shop_ratings
  FOR EACH ROW EXECUTE FUNCTION public.trg_shop_ratings_refresh_stats();

-- v0.9.5 帖子板块（与迁移 20261230_v0_9_5_post_boards.sql 一致）
CREATE TABLE IF NOT EXISTS public.post_boards (
  id               SERIAL       PRIMARY KEY,
  name             VARCHAR(40)  NOT NULL,
  description      VARCHAR(200) NOT NULL DEFAULT '',
  icon             VARCHAR(40)  NOT NULL DEFAULT 'chat',
  sort_order       INT          NOT NULL DEFAULT 0,
  status           VARCHAR(10)  NOT NULL DEFAULT 'active'
                   CHECK (status IN ('active', 'inactive')),
  require_approval BOOLEAN      NOT NULL DEFAULT FALSE,
  created_by       UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_post_boards_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 40)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_post_boards_name
  ON public.post_boards (lower(btrim(name)));
CREATE INDEX IF NOT EXISTS idx_post_boards_status_sort
  ON public.post_boards (status, sort_order ASC, id ASC);
DROP TRIGGER IF EXISTS trg_post_boards_updated_at ON public.post_boards;
CREATE TRIGGER trg_post_boards_updated_at
  BEFORE UPDATE ON public.post_boards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS board_id INT NULL;
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS board_name_snapshot VARCHAR(40) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_posts_board_created
  ON public.posts (board_id, created_at DESC);

-- v0.9.6 板块级发帖审核（与迁移 20261230_v0_9_6_post_approval.sql 一致）
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS review_note TEXT NOT NULL DEFAULT '';
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS reviewed_by UUID NULL;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_posts_reviewed_by'
  ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT fk_posts_reviewed_by FOREIGN KEY (reviewed_by)
      REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END
$$;
-- 扩展帖子状态约束：published / hidden / pending（待审核）/ rejected（已驳回）
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_status_check') THEN
    ALTER TABLE public.posts DROP CONSTRAINT posts_status_check;
  END IF;
  ALTER TABLE public.posts
    ADD CONSTRAINT posts_status_check
    CHECK (status IN ('published', 'hidden', 'pending', 'rejected'));
END
$$;
CREATE INDEX IF NOT EXISTS idx_posts_status_board_created
  ON public.posts (status, board_id, created_at DESC);
