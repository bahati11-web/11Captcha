import pg from 'pg';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

export const q = async (text, params) => (await pool.query(text, params)).rows;
