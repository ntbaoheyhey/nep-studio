import { availableUnits } from './stock.mjs'

// Group the shop's shade names without changing the actual product swatches.
export const colors = {
  red: { label: ['Red', 'Đỏ'], shades: ['Poppy', 'Merlot'] },
  blue: { label: ['Blue', 'Xanh dương'], shades: ['Sky', 'Denim', 'Indigo', 'Navy'] },
  green: { label: ['Green', 'Xanh lá'], shades: ['Sage', 'Olive'] },
  beige: { label: ['Cream & beige', 'Kem & be'], shades: ['Cream', 'Bone', 'Ivory', 'Sand'] },
  brown: { label: ['Brown', 'Nâu'], shades: ['Copper', 'Espresso'] },
  black: { label: ['Black', 'Đen'], shades: ['Black'] },
}
export function matchesVariant(item, tones, size) {
  return (
    (!size || availableUnits(item, size) > 0) &&
    (!tones.length || tones.some((key) => colors[key]?.shades.includes(item.color)))
  )
}
