// Local review tool. The only exported fields are validated variant counts.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { catalog, sizes } from '../lib/catalog.mjs'
import { compileFeed } from '../lib/stock.mjs'
export function prepareSnapshot(rows) {
  const counts = compileFeed(
    rows,
    catalog.map((p) => p.id),
    sizes,
  )
  const changes = catalog.flatMap(({ id: sku }) =>
    sizes.flatMap((size) => {
      const units = counts.get(sku + '/' + size)
      return units === 9 ? [] : [{ sku, size, units, approved: true }]
    }),
  )
  return 'export const sampleChanges = ' + JSON.stringify(changes, null, 2) + '\n'
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(prepareSnapshot(JSON.parse(readFileSync(process.argv[2], 'utf8'))))
}
