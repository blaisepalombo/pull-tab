/**
 * Known brand spellings in Open Food Facts → one canonical brand. Keys are
 * `compactKey` output after corporate and "energy" suffixes are stripped.
 * Add entries when the catalog report lists a split brand.
 */
export interface CanonicalBrand {
  key: string;
  name: string;
}

const CANONICAL: Record<string, string> = {
  monster: 'Monster',
  redbull: 'Red Bull',
  rockstar: 'Rockstar',
  bang: 'Bang',
  celsius: 'Celsius',
  reign: 'Reign',
  c4: 'C4',
  ghost: 'Ghost',
  alaninu: 'Alani Nu',
  nos: 'NOS',
  fullthrottle: 'Full Throttle',
  prime: 'Prime',
  zoa: 'ZOA',
  bloom: 'Bloom',
  burn: 'Burn',
  relentless: 'Relentless',
  amp: 'Amp',
  xyience: 'Xyience',
  venom: 'Venom',
  '5hour': '5-hour Energy',
  kickstart: 'Kickstart',
  gfuel: 'G Fuel',
  raze: 'Raze',
  bucked: 'Bucked Up',
  accelerator: 'Accelerator',
  predator: 'Predator',
  sting: 'Sting',
  hell: 'Hell',
  xite: 'XITE',
  lucozade: 'Lucozade',
  emerge: 'Emerge',
  boost: 'Boost',
  greatvalue: 'Great Value',
  kirklandsignature: 'Kirkland Signature',
  monarch: 'Monarch',
  uptime: 'Uptime',
  guru: 'Guru',
  liquidice: 'Liquid Ice',
  doubleshot: 'Starbucks Doubleshot',
  cocacolaenergy: 'Coca-Cola Energy',
  mtndew: 'Mtn Dew',
  ripit: 'Rip It',
};

/** Alternate keys → canonical key. */
const ALIASES: Record<string, string> = {
  monsterbeverage: 'monster',
  monsterbeveragecorporation: 'monster',
  monsterbeveragecompany: 'monster',
  monsterenergycompany: 'monster',
  monsterultra: 'monster',
  juicemonster: 'monster',
  redbullgmbh: 'redbull',
  redbullnorthamerica: 'redbull',
  rockstarinc: 'rockstar',
  rockstarpunched: 'rockstar',
  bangenergy: 'bang',
  vpx: 'bang',
  vpxbang: 'bang',
  celsiusholdings: 'celsius',
  celcius: 'celsius',
  celsiusessential: 'celsius',
  reigntotalbodyfuel: 'reign',
  reignbody: 'reign',
  reignstorm: 'reign',
  cellucor: 'c4',
  cellucorc4: 'c4',
  c4smartenergy: 'c4',
  ghostlifestyle: 'ghost',
  alani: 'alaninu',
  alaninutrition: 'alaninu',
  nosenergy: 'nos',
  primehydration: 'prime',
  zoaenergy: 'zoa',
  bloomnutrition: 'bloom',
  ampenergy: 'amp',
  mountaindewampenergy: 'amp',
  '5hourenergy': '5hour',
  mtndewkickstart: 'kickstart',
  mountaindewkickstart: 'kickstart',
  gfuelenergy: 'gfuel',
  buckedup: 'bucked',
  razeenergy: 'raze',
  hellenergy: 'hell',
  kirkland: 'kirklandsignature',
  starbucks: 'doubleshot',
  starbucksdoubleshot: 'doubleshot',
  javamonster: 'monster',
  cocacola: 'cocacolaenergy',
  mountaindew: 'mtndew',
};

export function lookupBrand(key: string): CanonicalBrand | null {
  const canonicalKey = ALIASES[key] ?? key;
  const name = CANONICAL[canonicalKey];
  return name === undefined ? null : { key: canonicalKey, name };
}
