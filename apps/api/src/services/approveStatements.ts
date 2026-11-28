/**
 * Approving a pending drink (D-37, #15): the same drink id and catalog number become a normal
 * catalog drink, so everyone's logs and ratings of it stay attached. Plain SQL statements, so the
 * admin Worker (#15) and the local dev script run exactly the same thing. The brand, then the
 * drink, then its barcodes are touched in that order, so the D-22 triggers give the parent the
 * lower seq and phones receive them in order on their next sync.
 *
 * D-08: the first submitter's "first logged" credit needs an approved photo, so approval sets no
 * credit by itself; photo review (#15) does.
 */
export interface ApprovalStatement {
  sql: string;
  params: string[];
}

export function approveNewDrinkStatements(drinkId: string, reviewerId: string, now: string): ApprovalStatement[] {
  const pending = `(SELECT id FROM drinks WHERE id = ?1 AND status = 'pending')`;
  return [
    { sql: `UPDATE brands SET updated_at = ?2 WHERE id = (SELECT brand_id FROM drinks WHERE id IN ${pending})`, params: [drinkId, now] },
    { sql: `UPDATE drinks SET status = 'active', updated_at = ?2 WHERE id IN ${pending}`, params: [drinkId, now] },
    { sql: `UPDATE variants SET updated_at = ?2 WHERE drink_id = ?1`, params: [drinkId, now] },
    {
      sql: `UPDATE submissions SET status = 'approved', reviewer_id = ?3, reviewed_at = ?2 WHERE drink_id = ?1 AND type = 'newDrink' AND status = 'pending'`,
      params: [drinkId, now, reviewerId],
    },
  ];
}
