/** OFF country tags → ISO 3166-1 alpha-2 (D-05 region codes). Unknown tags are dropped. */
const COUNTRIES: Record<string, string> = {
  'en:united-states': 'US',
  'en:canada': 'CA',
  'en:mexico': 'MX',
  'en:united-kingdom': 'GB',
  'en:ireland': 'IE',
  'en:france': 'FR',
  'en:germany': 'DE',
  'en:spain': 'ES',
  'en:italy': 'IT',
  'en:portugal': 'PT',
  'en:netherlands': 'NL',
  'en:belgium': 'BE',
  'en:luxembourg': 'LU',
  'en:switzerland': 'CH',
  'en:austria': 'AT',
  'en:poland': 'PL',
  'en:czech-republic': 'CZ',
  'en:slovakia': 'SK',
  'en:hungary': 'HU',
  'en:romania': 'RO',
  'en:bulgaria': 'BG',
  'en:croatia': 'HR',
  'en:slovenia': 'SI',
  'en:serbia': 'RS',
  'en:greece': 'GR',
  'en:denmark': 'DK',
  'en:sweden': 'SE',
  'en:norway': 'NO',
  'en:finland': 'FI',
  'en:lithuania': 'LT',
  'en:latvia': 'LV',
  'en:estonia': 'EE',
  'en:ukraine': 'UA',
  'en:russia': 'RU',
  'en:turkey': 'TR',
  'en:morocco': 'MA',
  'en:algeria': 'DZ',
  'en:tunisia': 'TN',
  'en:egypt': 'EG',
  'en:south-africa': 'ZA',
  'en:israel': 'IL',
  'en:saudi-arabia': 'SA',
  'en:united-arab-emirates': 'AE',
  'en:india': 'IN',
  'en:thailand': 'TH',
  'en:malaysia': 'MY',
  'en:singapore': 'SG',
  'en:indonesia': 'ID',
  'en:philippines': 'PH',
  'en:vietnam': 'VN',
  'en:japan': 'JP',
  'en:south-korea': 'KR',
  'en:china': 'CN',
  'en:hong-kong': 'HK',
  'en:taiwan': 'TW',
  'en:australia': 'AU',
  'en:new-zealand': 'NZ',
  'en:brazil': 'BR',
  'en:argentina': 'AR',
  'en:chile': 'CL',
  'en:colombia': 'CO',
  'en:peru': 'PE',
};

export const US = 'US';

/** OFF country tags the pipeline knows an ISO code for. */
export const KNOWN_COUNTRY_TAGS = Object.keys(COUNTRIES);

export function toRegionCodes(countriesTags: string[] = []): string[] {
  const codes = countriesTags.map((t) => COUNTRIES[t]).filter((c): c is string => c !== undefined);
  return [...new Set(codes)].sort();
}

/** Countries OFF lists, including ones without an ISO mapping (reported in the catalog stats). */
export function countryCount(countriesTags: string[] = []): number {
  return new Set(countriesTags.filter((t) => t !== 'en:world')).size;
}
