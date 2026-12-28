-- 校园食集（Campus Eats） v0.6.0 · 云端账号系统（Supabase Auth）迁移 SQL
-- 单事务、可重复执行（幂等）；不写入任何账号或密码。
-- 内容：
--   1. profiles：与 auth.users 关联的用户资料表（role 默认 user，管理员角色仅由数据库配置）
--   2. shops：新增 submitted_by；reviewed_by 由 admins(id) 调整为 profiles(id)
--   3. shop_reviews：店铺审核记录（approved / rejected + 驳回原因 + 审核人）
--   4. favorites：用户云端收藏（user_id + shop_id 唯一）
--   5. Supabase RLS：游客/普通用户/管理员最小权限策略（仅在存在 anon/authenticated 与 auth schema 时启用）

BEGIN;

-- ─────────────────────────────────────────────────────────────
-- 1. profiles
-- ─────────────────────────────────────────────────────────────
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

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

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

-- ─────────────────────────────────────────────────────────────
-- 2. shops 增加 / 调整字段
-- ─────────────────────────────────────────────────────────────
ALTER TABLE shops ADD COLUMN IF NOT EXISTS review_note TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ NULL;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS submitted_by UUID NULL REFERENCES profiles(id) ON DELETE SET NULL;

-- reviewed_by：旧版为 admins(id) 整数，v0.6 统一为 profiles(id) UUID
DO $$
DECLARE
  col_type text;
  con_name text;
BEGIN
  SELECT data_type INTO col_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'shops' AND column_name = 'reviewed_by';

  IF col_type IS NULL THEN
    ALTER TABLE shops
      ADD COLUMN reviewed_by UUID NULL REFERENCES profiles(id) ON DELETE SET NULL;
  ELSIF col_type <> 'uuid' THEN
    FOR con_name IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
      WHERE c.conrelid = 'shops'::regclass AND c.contype = 'f' AND a.attname = 'reviewed_by'
    LOOP
      EXECUTE format('ALTER TABLE shops DROP CONSTRAINT %I', con_name);
    END LOOP;
    ALTER TABLE shops DROP COLUMN reviewed_by;
    ALTER TABLE shops
      ADD COLUMN reviewed_by UUID NULL REFERENCES profiles(id) ON DELETE SET NULL;
  ELSE
    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
      WHERE c.conrelid = 'shops'::regclass AND c.contype = 'f' AND a.attname = 'reviewed_by'
    ) THEN
      ALTER TABLE shops
        ADD CONSTRAINT fk_shops_reviewed_by_profile
        FOREIGN KEY (reviewed_by) REFERENCES profiles(id) ON DELETE SET NULL;
    END IF;
  END IF;
END
$$;

-- submitted_by 外键兜底（列已存在但缺少外键时补齐）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = 'shops'::regclass AND c.contype = 'f' AND a.attname = 'submitted_by'
  ) THEN
    ALTER TABLE shops
      ADD CONSTRAINT fk_shops_submitted_by_profile
      FOREIGN KEY (submitted_by) REFERENCES profiles(id) ON DELETE SET NULL;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_shops_submitted_by_created ON shops (submitted_by, created_at DESC);

-- ─────────────────────────────────────────────────────────────
-- 3. shop_reviews
-- ─────────────────────────────────────────────────────────────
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

-- ─────────────────────────────────────────────────────────────
-- 4. favorites（user_id + shop_id 唯一）
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS favorites (
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  shop_id    INT         NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, shop_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_shop ON favorites (shop_id);
CREATE INDEX IF NOT EXISTS idx_favorites_user_created ON favorites (user_id, created_at DESC);

-- ─────────────────────────────────────────────────────────────
-- 5. Supabase RLS 策略（仅当 Supabase 角色与 auth schema 存在时执行）
--    后端 NestJS 使用 postgres 角色连接（rolbypassrls=true），不受 RLS 影响；
--    本策略用于约束 PostgREST（anon / authenticated）直接访问数据库的权限边界。
-- ─────────────────────────────────────────────────────────────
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

  -- 管理员判定函数（SECURITY DEFINER 避免查询 profiles 时递归触发 RLS）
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

  -- 启用 RLS 并先清空历史策略 / 权限，保证可重复执行
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'categories', 'shops', 'dishes', 'rankings', 'ranking_items',
    'reviews', 'votes', 'shop_reviews', 'favorites'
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

  -- ── 公共只读（游客与登录用户均可读取已发布内容）──
  EXECUTE 'GRANT SELECT ON public.categories, public.shops, public.dishes,
             public.rankings, public.ranking_items, public.reviews TO anon, authenticated';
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

  -- ── 普通登录用户 ──
  -- profiles：仅可查看/更新自己的资料；role 列不在 UPDATE 授权内，普通用户无法提权
  EXECUTE 'GRANT SELECT ON public.profiles TO authenticated';
  EXECUTE 'GRANT UPDATE (nickname, avatar_url) ON public.profiles TO authenticated';
  EXECUTE 'CREATE POLICY profiles_select_own ON public.profiles
             FOR SELECT TO authenticated USING (id = auth.uid())';
  EXECUTE 'CREATE POLICY profiles_update_own ON public.profiles
             FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid())';

  -- shops：可查看自己的提交；可提交新店铺（强制 pending / source=user / submitted_by=自己）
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

  -- shop_reviews：可查看自己提交店铺的审核记录
  EXECUTE 'GRANT SELECT ON public.shop_reviews TO authenticated';
  EXECUTE 'CREATE POLICY shop_reviews_select_own ON public.shop_reviews
             FOR SELECT TO authenticated USING (EXISTS (
               SELECT 1 FROM public.shops s
               WHERE s.id = shop_id AND s.submitted_by = auth.uid()
             ))';

  -- favorites：仅可管理自己的收藏
  EXECUTE 'GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated';
  EXECUTE 'CREATE POLICY favorites_select_own ON public.favorites
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY favorites_insert_own ON public.favorites
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY favorites_delete_own ON public.favorites
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- ── 管理员（profiles.role in ('admin','super_admin')）──
  -- 店铺、榜单、分类、评价、投票、审核记录：管理端全量读写；profiles 仅可读（角色仅由数据库配置）
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories, public.shops,
             public.dishes, public.rankings, public.ranking_items, public.reviews,
             public.votes, public.shop_reviews TO authenticated';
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
  EXECUTE 'CREATE POLICY votes_admin_all ON public.votes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY shop_reviews_admin_all ON public.shop_reviews
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
END
$$;

COMMIT;
