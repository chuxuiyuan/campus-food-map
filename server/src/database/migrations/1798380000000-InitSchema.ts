import { MigrationInterface, QueryRunner } from 'typeorm';

/** v0.2 初始表结构：admins / categories / shops / dishes / rankings / ranking_items */
export class InitSchema1798380000000 implements MigrationInterface {
  name = 'InitSchema1798380000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS admins (
        id            SERIAL PRIMARY KEY,
        username      VARCHAR(50)  NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role          VARCHAR(20)  NOT NULL DEFAULT 'admin'
                      CHECK (role IN ('admin', 'super_admin')),
        created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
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
    `);

    await queryRunner.query(`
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
                       CHECK (status IN ('pending', 'published', 'offline')),
        created_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
        updated_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_shops_status_category ON shops (status, category_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_shops_category ON shops (category_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_shops_created_at ON shops (created_at DESC);`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS dishes (
        id          SERIAL PRIMARY KEY,
        shop_id     INT           NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        name        VARCHAR(100)  NOT NULL,
        price       NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
        description TEXT          NOT NULL DEFAULT '',
        sort        INT           NOT NULL DEFAULT 0
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_dishes_shop_id ON dishes (shop_id);`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS rankings (
        id           SERIAL PRIMARY KEY,
        title        VARCHAR(100) NOT NULL,
        type         VARCHAR(50)  NOT NULL DEFAULT '',
        cover_url    VARCHAR(500) NOT NULL DEFAULT '',
        description  TEXT         NOT NULL DEFAULT '',
        status       VARCHAR(20)  NOT NULL DEFAULT 'draft'
                     CHECK (status IN ('draft', 'published', 'offline')),
        published_at TIMESTAMPTZ,
        created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
        updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_rankings_status_published ON rankings (status, published_at DESC);`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ranking_items (
        id         SERIAL PRIMARY KEY,
        ranking_id INT  NOT NULL REFERENCES rankings(id) ON DELETE CASCADE,
        shop_id    INT  NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        sort       INT  NOT NULL DEFAULT 0,
        reason     TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ranking_shop UNIQUE (ranking_id, shop_id)
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_ranking_items_ranking_sort ON ranking_items (ranking_id, sort);`,
    );

    for (const table of ['admins', 'categories', 'shops', 'rankings']) {
      await queryRunner.query(`DROP TRIGGER IF EXISTS trg_${table}_updated_at ON ${table};`);
      await queryRunner.query(
        `CREATE TRIGGER trg_${table}_updated_at BEFORE UPDATE ON ${table}
         FOR EACH ROW EXECUTE FUNCTION set_updated_at();`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS ranking_items;`);
    await queryRunner.query(`DROP TABLE IF EXISTS rankings;`);
    await queryRunner.query(`DROP TABLE IF EXISTS dishes;`);
    await queryRunner.query(`DROP TABLE IF EXISTS shops;`);
    await queryRunner.query(`DROP TABLE IF EXISTS categories;`);
    await queryRunner.query(`DROP TABLE IF EXISTS admins;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS set_updated_at();`);
  }
}
