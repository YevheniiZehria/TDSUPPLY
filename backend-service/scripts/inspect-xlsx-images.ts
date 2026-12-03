/**
 * Verificare offline: rulează importul în modul dry-run (fără DB, fără scriere fișiere)
 * și afișează asocierea imagine → produs pentru fiecare foaie.
 *
 * Utilizare:  npx ts-node scripts/inspect-xlsx-images.ts "../001_YP Dental Distributor Price_2026.05.xlsx" [--all]
 */
import { readFileSync } from 'fs';
import { ProductsService } from '../src/products/products.service';

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Specifică calea către fișierul .xlsx');
  const showAll = process.argv.includes('--all');

  // Dry-run nu atinge repository-ul sau storage-ul.
  const service = new ProductsService(null as never, null as never);
  const res = await service.importFromXlsx(readFileSync(file), { dryRun: true });

  const bySheet = new Map<string, typeof res.report>();
  for (const r of res.report) bySheet.set(r.sheet, [...(bySheet.get(r.sheet) ?? []), r]);

  for (const [sheet, rows] of bySheet) {
    console.log(`\n=== ${sheet} (${rows.length} produse)`);
    const shown = showAll ? rows : rows.slice(0, 12);
    for (const r of shown) {
      const pic = r.pictureCell ? `${r.pictureCell} → ${r.picture}` : `— (${r.reason})`;
      console.log(`  rând ${String(r.excelRow).padStart(3)}  ${r.code.padEnd(34)} ${pic}`);
    }
    if (!showAll && rows.length > shown.length) console.log(`  … +${rows.length - shown.length} (folosește --all)`);
  }

  console.log('\n--- Rezumat');
  console.log(`Imagini în fișier:        ${res.imagesFound}`);
  console.log(`Imagini unice asociate:   ${res.imagesSaved}`);
  console.log(`Produse cu imagine:       ${res.productsWithImage}`);
  console.log(`Produse fără imagine:     ${res.productsWithoutImage}`);
  console.log(`Imagini neasociate (${res.unusedImages.length}): ${res.unusedImages.map((u) => `${u.sheet}!${u.cell}`).join(', ')}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
