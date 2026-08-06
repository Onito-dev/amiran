import { drizzle } from 'drizzle-orm/node-postgres';
import pkg from 'pg';
import * as schema from './schema.js';

const { Pool } = pkg;

// تابع ایجاد اتصال به دیتابیس با استفاده از متغیرهای محیطی Neon
export const createPool = () => {
  // اولویت با POSTGRES_URL_NON_POOLING (مخصوص Neon)
  const connectionString = process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
  
  if (connectionString) {
    console.log('Using PostgreSQL connection string from environment');
    return new Pool({
      connectionString,
      ssl: {
        rejectUnauthorized: false
      },
      connectionTimeoutMillis: 15000,
    });
  }

  // Fallback: استفاده از متغیرهای جداگانه
  console.log('Using individual PostgreSQL connection parameters');
  return new Pool({
    host: process.env.PGHOST || process.env.SQL_HOST || 'localhost',
    user: process.env.PGUSER || process.env.SQL_USER || 'postgres',
    password: process.env.PGPASSWORD || process.env.SQL_PASSWORD || 'postgres',
    database: process.env.PGDATABASE || process.env.SQL_DB_NAME || 'amiran',
    port: parseInt(process.env.PGPORT || process.env.SQL_PORT || '5432'),
    ssl: {
      rejectUnauthorized: false
    },
    connectionTimeoutMillis: 15000,
  });
};

const pool = createPool();

pool.on('error', (err) => {
  console.error('Unexpected error on idle SQL pool client:', err);
});

export const db = drizzle(pool, { schema });
export { schema };