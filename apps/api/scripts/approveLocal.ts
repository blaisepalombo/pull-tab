/**
 * LOCAL TESTING ONLY: approve a pending drink in the local D1 (D-37), until the admin page (#15)
 * exists. It runs the same SQL the admin review will, against `pull-tab-db --local`; it never
 * touches a remote database.
 *
 *   npm run approve:local -w @app/api            lists pending drinks
 *   npm run approve:local -w @app/api -- <id>    approves one (a drink id or its barcode)
 */
import { execFileSync } from 'node:child_process';
import { approveNewDrinkStatements } from '../src/services/approveStatements';

const DATABASE = 'pull-tab-db';
if (!DATABASE.startsWith('pull-tab-')) throw new Error('Refusing to touch a database that is not Pull Tab’s.');

function d1(command: string): unknown[] {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', DATABASE, '--local', '--json', '--command', command], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  const parsed = JSON.parse(out) as { results: unknown[] }[];
  return parsed.flatMap((r) => r.results);
}

const quote = (v: string) => `'${v.replace(/'/g, "''")}'`;

/** Inlines ?1, ?2 … for wrangler's --command, which takes no parameters. Values are quoted. */
function inline(sql: string, params: string[]): string {
  return sql.replace(/\?(\d+)/g, (_, n: string) => quote(params[Number(n) - 1] ?? ''));
}

const arg = process.argv[2];
const pending = d1(
  `SELECT d.id, d.catalog_number AS number, b.name AS brand, d.flavor, v.gtin FROM drinks d
   JOIN brands b ON b.id = d.brand_id LEFT JOIN variants v ON v.drink_id = d.id WHERE d.status = 'pending' ORDER BY d.catalog_number`,
) as { id: string; number: number; brand: string; flavor: string; gtin: string | null }[];

if (!arg) {
  if (pending.length === 0) console.log('No pending drinks.');
  for (const p of pending) console.log(`${p.id}  No.${p.number}  ${p.brand} ${p.flavor}  ${p.gtin ?? ''}`);
  process.exit(0);
}

const target = pending.find((p) => p.id === arg || p.gtin === arg || p.gtin?.endsWith(arg));
if (!target) {
  console.error(`No pending drink matches ${arg}. Run without arguments to list them.`);
  process.exit(1);
}
const statements = approveNewDrinkStatements(target.id, 'dev-script', new Date().toISOString());
d1(statements.map((s) => inline(s.sql, s.params)).join(';\n'));
console.log(`Approved No.${target.number} ${target.brand} ${target.flavor}. Phones get it on their next catalog sync.`);
