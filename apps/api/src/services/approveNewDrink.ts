import { approveNewDrinkStatements } from './approveStatements';

export { approveNewDrinkStatements };

/** Runs the approval in one D1 batch (one transaction). */
export async function approveNewDrink(db: D1Database, drinkId: string, reviewerId: string, now: string): Promise<void> {
  await db.batch(approveNewDrinkStatements(drinkId, reviewerId, now).map((s) => db.prepare(s.sql).bind(...s.params)));
}
