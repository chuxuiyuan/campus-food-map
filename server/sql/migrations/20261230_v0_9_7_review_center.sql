-- 校园食集（Campus Eats） v0.9.7 增量 · 统一审核中心
-- 说明：
--   1. 新增推荐菜建议 / 人均建议 / 店铺修改申请三张待审表，以及审核草稿、常用驳回原因；
--   2. 操作日志补充原值 / 新值字段，店铺补充正式人均来源字段（均不公开返回）；
--   3. 管理员角色增加审核员（reviewer）与运营（operator），与 admin / super_admin 并存；
--   4. 不改动任何既有店铺、帖子、评论、投票、评分与评价数据，不删除数据；
--   5. 可重复执行、单事务；⚠️ 执行前请先备份数据库。

BEGIN;

-- ───────────────────────── 1) 推荐菜建议 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.dish_suggestions (
  id             SERIAL       PRIMARY KEY,
  shop_id        INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id        UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name           VARCHAR(100) NOT NULL,
  price          NUMERIC(8, 2) NULL,
  note           VARCHAR(500) NOT NULL DEFAULT '',
  images         TEXT[]       NOT NULL DEFAULT '{}',
  status         VARCHAR(20)  NOT NULL DEFAULT 'pending',
  merged_into_id INT          NULL REFERENCES public.dish_suggestions(id) ON DELETE SET NULL,
  review_note    TEXT         NOT NULL DEFAULT '',
  reviewed_by    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at    TIMESTAMPTZ  NULL,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_dish_suggestions_status CHECK (
    status IN ('pending', 'approved', 'rejected', 'hidden', 'deleted', 'duplicate', 'merged')
  ),
  CONSTRAINT chk_dish_suggestions_name CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT chk_dish_suggestions_price CHECK (price IS NULL OR price >= 0)
);
CREATE INDEX IF NOT EXISTS idx_dish_suggestions_status_created
  ON public.dish_suggestions (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_dish_suggestions_shop
  ON public.dish_suggestions (shop_id, status);
CREATE INDEX IF NOT EXISTS idx_dish_suggestions_user
  ON public.dish_suggestions (user_id, created_at DESC);
DROP TRIGGER IF EXISTS trg_dish_suggestions_updated_at ON public.dish_suggestions;
CREATE TRIGGER trg_dish_suggestions_updated_at
  BEFORE UPDATE ON public.dish_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 2) 人均建议 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.avg_price_suggestions (
  id             SERIAL       PRIMARY KEY,
  shop_id        INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id        UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount         NUMERIC(8, 2) NOT NULL,
  note           VARCHAR(500) NOT NULL DEFAULT '',
  evidence_count INT          NOT NULL DEFAULT 0,
  images         TEXT[]       NOT NULL DEFAULT '{}',
  status         VARCHAR(20)  NOT NULL DEFAULT 'pending',
  merged_into_id INT          NULL REFERENCES public.avg_price_suggestions(id) ON DELETE SET NULL,
  review_note    TEXT         NOT NULL DEFAULT '',
  reviewed_by    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at    TIMESTAMPTZ  NULL,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_avg_price_suggestions_status CHECK (
    status IN ('pending', 'approved', 'rejected', 'hidden', 'deleted', 'duplicate', 'merged')
  ),
  CONSTRAINT chk_avg_price_suggestions_amount CHECK (amount > 0 AND amount <= 10000)
);
CREATE INDEX IF NOT EXISTS idx_avg_price_suggestions_status_created
  ON public.avg_price_suggestions (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_avg_price_suggestions_shop
  ON public.avg_price_suggestions (shop_id, status);
CREATE INDEX IF NOT EXISTS idx_avg_price_suggestions_user
  ON public.avg_price_suggestions (user_id, created_at DESC);
DROP TRIGGER IF EXISTS trg_avg_price_suggestions_updated_at ON public.avg_price_suggestions;
CREATE TRIGGER trg_avg_price_suggestions_updated_at
  BEFORE UPDATE ON public.avg_price_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 3) 店铺修改申请 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.shop_edit_requests (
  id             SERIAL       PRIMARY KEY,
  shop_id        INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id        UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  payload        JSONB        NOT NULL DEFAULT '{}'::jsonb,
  note           VARCHAR(500) NOT NULL DEFAULT '',
  status         VARCHAR(20)  NOT NULL DEFAULT 'pending',
  merged_into_id INT          NULL REFERENCES public.shop_edit_requests(id) ON DELETE SET NULL,
  review_note    TEXT         NOT NULL DEFAULT '',
  reviewed_by    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at    TIMESTAMPTZ  NULL,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_shop_edit_requests_status CHECK (
    status IN ('pending', 'approved', 'rejected', 'hidden', 'deleted', 'duplicate', 'merged')
  )
);
CREATE INDEX IF NOT EXISTS idx_shop_edit_requests_status_created
  ON public.shop_edit_requests (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_shop_edit_requests_shop
  ON public.shop_edit_requests (shop_id, status);
CREATE INDEX IF NOT EXISTS idx_shop_edit_requests_user
  ON public.shop_edit_requests (user_id, created_at DESC);
DROP TRIGGER IF EXISTS trg_shop_edit_requests_updated_at ON public.shop_edit_requests;
CREATE TRIGGER trg_shop_edit_requests_updated_at
  BEFORE UPDATE ON public.shop_edit_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 4) 审核草稿 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.review_drafts (
  id         SERIAL       PRIMARY KEY,
  admin_id   UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scope      VARCHAR(40)  NOT NULL DEFAULT 'review_center',
  payload    JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_review_drafts_admin_scope UNIQUE (admin_id, scope)
);
DROP TRIGGER IF EXISTS trg_review_drafts_updated_at ON public.review_drafts;
CREATE TRIGGER trg_review_drafts_updated_at
  BEFORE UPDATE ON public.review_drafts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 5) 常用驳回原因 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.review_reject_reasons (
  id         SERIAL       PRIMARY KEY,
  type       VARCHAR(30)  NOT NULL DEFAULT 'all',
  reason     VARCHAR(200) NOT NULL,
  sort       INT          NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_review_reject_reasons_type_reason UNIQUE (type, reason)
);
INSERT INTO public.review_reject_reasons (type, reason, sort) VALUES
  ('all', '信息不完整，请补充后再提交', 10),
  ('all', '内容与店铺实际情况不符', 20),
  ('all', '疑似广告或重复提交', 30),
  ('shop', '店铺信息或证照不清晰', 40),
  ('dish', '推荐菜名称或价格与实际不符', 50),
  ('price', '人均金额明显偏离实际消费', 60),
  ('report', '举报证据不足，暂不处理', 70),
  ('appeal', '申诉理由不成立，维持原处理', 80),
  ('poll_report', '投票内容未发现违规', 90)
ON CONFLICT (type, reason) DO NOTHING;

-- ───────────────────────── 6) 操作日志原值 / 新值 ─────────────────────────
ALTER TABLE public.admin_operation_logs ADD COLUMN IF NOT EXISTS old_value JSONB NULL;
ALTER TABLE public.admin_operation_logs ADD COLUMN IF NOT EXISTS new_value JSONB NULL;

-- ───────────────────────── 7) 店铺正式人均来源 ─────────────────────────
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS avg_price_source VARCHAR(20) NOT NULL DEFAULT 'admin';
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS avg_price_updated_by UUID NULL;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS avg_price_updated_at TIMESTAMPTZ NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_shops_avg_price_source') THEN
    ALTER TABLE public.shops
      ADD CONSTRAINT chk_shops_avg_price_source
      CHECK (avg_price_source IN ('admin', 'suggestion'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shops_avg_price_updated_by') THEN
    ALTER TABLE public.shops
      ADD CONSTRAINT fk_shops_avg_price_updated_by FOREIGN KEY (avg_price_updated_by)
      REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END
$$;

-- ───────────────────────── 8) 管理员角色分级 ─────────────────────────
DO $$
DECLARE
  con_name TEXT;
BEGIN
  SELECT conname INTO con_name
  FROM pg_constraint
  WHERE conrelid = 'public.profiles'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%super_admin%'
  LIMIT 1;
  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', con_name);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_role_check') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check
      CHECK (role IN ('user', 'reviewer', 'operator', 'admin', 'super_admin'));
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $body$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('reviewer', 'operator', 'admin', 'super_admin')
  );
$body$;

-- ───────────────────────── 9) RLS：新表仅服务端可写 ─────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'ALTER TABLE public.dish_suggestions ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE public.avg_price_suggestions ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE public.shop_edit_requests ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE public.review_drafts ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE public.review_reject_reasons ENABLE ROW LEVEL SECURITY';
    EXECUTE 'REVOKE ALL ON TABLE public.dish_suggestions FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.avg_price_suggestions FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.shop_edit_requests FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.review_drafts FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.review_reject_reasons FROM anon, authenticated';
    EXECUTE 'GRANT SELECT ON TABLE public.review_reject_reasons TO authenticated';
    EXECUTE 'DROP POLICY IF EXISTS review_reject_reasons_admin_select ON public.review_reject_reasons';
    EXECUTE 'CREATE POLICY review_reject_reasons_admin_select ON public.review_reject_reasons FOR SELECT TO authenticated USING (public.is_admin())';
  END IF;
END
$$;

COMMIT;
