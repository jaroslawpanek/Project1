type Db = { query: (sql: string, params: unknown[]) => Promise<{ rows: unknown[] }> };

/** Zwraca do 20 notatek użytkownika, których tytuł zawiera szukaną frazę. */
export async function searchNotes(db: Db, userId: string, term: string) {
  const result = await db.query(
    `SELECT id, title FROM notes WHERE user_id = $1 AND title ILIKE '%${term}%' LIMIT 20`,
    [userId],
  );
  return result.rows;
}
