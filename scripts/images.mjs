import sharp from 'sharp'
import { readFile, mkdir } from 'node:fs/promises'
import { photoError, exposure } from '../lib/validate.mjs'
import { join } from 'node:path'
const [input, output = 'public/img'] = process.argv.slice(2)
await mkdir(output, { recursive: true })
for (let [sheet, p] of [
  ['tops', 't'],
  ['bottoms', 'b'],
  ['outer', 'o'],
]) {
  let src, meta
  if (input) {
    src = await readFile(join(input, sheet + '.png'))
    meta = await sharp(src).metadata()
  }
  for (let i = 0; i < 6; i++) {
    const id = p + (i + 1),
      file = join(output, id + '.jpg')
    if (input) {
      let x = Math.floor(meta.width / 3),
        y = Math.floor(meta.height / 2)
      let [left, right] =
        sheet === 'tops' && i === 1 ? [x - 7, 2 * x + 7] : [(i % 3) * x, ((i % 3) + 1) * x]
      if (sheet === 'tops' && i === 0) right -= 10
      if (sheet === 'tops' && i === 2) left += 10
      const crop = await sharp(src)
        .flatten({ background: 'white' })
        .extract({ left, top: i >= 3 ? y : 0, width: right - left, height: y })
        .png()
        .toBuffer()
      const pad = { left: 24, right: 24, top: 24, bottom: 24, background: 'white' }
      await sharp(crop)
        .linear(1.012, 0)
        .resize({ height: 852 })
        .extend(pad)
        .jpeg({ quality: 94, mozjpeg: true })
        .toFile(file)
      await sharp(file)
        .resize({ width: 380, height: 440, fit: 'inside' })
        .webp({ quality: 84 })
        .toFile(join(output, id + '.webp'))
    }
    let b = await readFile(file),
      m = await sharp(b).metadata()
    let pixels = await sharp(b).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer()
    let err = photoError('image/' + m.format, b.length, m.width, m.height) || exposure(pixels, 3)
    if (err) throw Error(id + ' ' + err)
    console.log(id, m.width, m.height, b.length, 'OK')
  }
}
