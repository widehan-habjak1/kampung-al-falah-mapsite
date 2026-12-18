// Writes the only resident file that may be published:
// anonymous ~440 x 550 m area pins, dong-level area keys and total counts.
// Names, addresses, member counts and exact coordinates never leave local-data/.
import { readFile, writeFile } from "node:fs/promises";
import { normalizeResidents, publicResidents } from "../src/residents.js";

const source = JSON.parse(
  await readFile(new URL("../local-data/kaf-residents.json", import.meta.url)),
);
const rows = publicResidents(source);
const members = normalizeResidents(source)
  .filter((r) => r.visibility !== "tersembunyi")
  .reduce((sum, r) => sum + (r.members > 0 ? r.members : 0), 0);
for (const row of rows)
  if (row.address || row.members || row.kontak || !/^Warga KAF \d+$/.test(row.name))
    throw Error(`Refusing to publish identifying data for ${row.id}`);
await writeFile(
  new URL("../public/data/residents-public.json", import.meta.url),
  JSON.stringify({ summary: { families: rows.length, members }, data_warga: rows }),
);
console.log(`public residents: ${rows.length} area pins, ${members} members (total only)`);
