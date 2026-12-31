import type { RegionId } from './regions.ts'

/** Roadside wisdom, two lines at a time. All written for this road. */
export const SIGNS: [string, string][] = [
  ['SLOW DOWN', 'THE VIEW IS FREE OF COST'],
  ['HORN IS CHEAP', 'BRAKES ARE PRICELESS'],
  ['THIS BEND WAS HERE', 'BEFORE YOUR LICENCE'],
  ['YOUR MOTHER RANG', 'SHE SAYS 40 IS ENOUGH'],
  ['START A LITTLE EARLY', 'STOP A LITTLE OFTEN'],
  ['ONLY CLOUDS', 'MAY OVERTAKE HERE'],
  ['GOATS CROSS WITHOUT', 'CHECKING THEIR MIRRORS'],
  ['HALF CLUTCH', 'FULL ATTENTION'],
  ['IF YOU CAN READ THIS', 'YOUR SPEED IS GOOD'],
  ['NOODLES TAKE 2 MINUTES', 'HILLS TAKE THEIR TIME'],
  ['THE RIVER IS LOVELY', 'KINDLY VISIT ON FOOT'],
  ['GRAVITY IS OPEN', '24 HOURS HERE'],
  ['EVEN THE SNOW', 'COMES DOWN GENTLY'],
  ['BLIND CURVE AHEAD', 'LEND IT YOUR EYES'],
  ['FIRST GEAR', 'IS ALSO A GEAR'],
  ['THE HILLS ARE OLD', 'YOU ALSO GROW OLD'],
  ['OVERTAKE YOUR WORRIES', 'NOT THE BUS'],
  ['NO NETWORK HERE', 'USE YOUR OWN SIGNAL'],
  ['PINE TREES', 'DO NOT GIVE WAY'],
  ['BRING HOME STORIES', 'NOT STITCHES'],
  ['LEAN INTO THE BEND', 'NOT INTO THE TRUCK'],
  ['TYRES LOVE THIS ROAD', 'DO NOT SEPARATE THEM'],
  ['THE CHAI WILL WAIT', 'SO CAN YOU'],
  ['MIST AHEAD', 'MYSTERY IS NOT A SHORTCUT'],
  ['YOU ARE NOT LATE', 'THE MOUNTAIN IS EARLY'],
]

/** The road each region's milestones belong to, and real places along it, in the order they are met. */
export const PLACES: Record<RegionId, { road: string; towns: string[] }> = {
  kasol: { road: 'NH 3', towns: ['BHUNTAR', 'JARI', 'KASOL', 'MANIKARAN', 'BARSHAINI', 'TOSH'] },
  spiti: { road: 'NH 505', towns: ['LOSAR', 'RANGRIK', 'KAZA', 'KIBBER', 'DHANKAR', 'TABO'] },
  sikkim: { road: 'NH 310A', towns: ['MANGAN', 'CHUNGTHANG', 'LACHUNG', 'YUMTHANG', 'LACHEN', 'GANGTOK'] },
  darjeeling: { road: 'NH 110', towns: ['TINDHARIA', 'KURSEONG', 'SONADA', 'GHUM', 'DARJEELING', 'LEBONG'] },
  meghalaya: { road: 'NH 206', towns: ['SHILLONG', 'MAWPHLANG', 'LAITLYNGKOT', 'PYNURSLA', 'DAWKI', 'SOHRA'] },
  munnar: { road: 'NH 85', towns: ['PALLIVASAL', 'MUNNAR', 'DEVIKULAM', 'MATTUPETTY', 'TOP STATION', 'MARAYOOR'] },
}
/** What stands on the stone at this kilometre: the next place, and how far. */
export function milestone(id: RegionId, km: number): { road: string; town: string; left: number } {
  const { road, towns } = PLACES[id]
  return { road, town: towns[Math.floor(km / 3) % towns.length], left: 3 - (km % 3) }
}

const TEA: Record<RegionId, string[]> = {
  kasol: ['NEGI TEA STALL', 'MAGGI POINT', 'THAKUR JI KI CHAI'],
  spiti: ['DOLMA TEA HOUSE', 'LAST CHAI BEFORE THE PASS', 'MAGGI POINT'],
  sikkim: ['LEPCHA TEA STALL', 'MOMO & MAGGI POINT', 'PEMA CHAI CORNER'],
  darjeeling: ['HIMAL TEA STALL', 'SECOND FLUSH CORNER', 'MOMO & MAGGI POINT'],
  meghalaya: ['KONG LIN TEA STALL', 'JA & SHA', 'MAGGI POINT'],
  munnar: ['HILL VIEW CHAYA KADA', 'CARDAMOM TEA STALL', 'MAGGI POINT'],
}
const FOOD: Record<RegionId, string[]> = {
  kasol: ['SHER-E-PAHAD DHABA'], spiti: ['CHANDRATAL DHABA'], sikkim: ['TEESTA DHABA'],
  darjeeling: ['KANCHAN DHABA'], meghalaya: ['UMIAM DHABA'], munnar: ['ANAMUDI HOTEL MEALS'],
}
/** The name over the door. The same shop always has the same one. */
export function shopName(id: RegionId, kind: 'chai_stall' | 'dhaba', i: number) {
  const list = kind === 'dhaba' ? FOOD[id] : TEA[id]
  return list[Math.floor(i / 7) % list.length]
}
