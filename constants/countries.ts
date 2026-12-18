// Countries with popularity data in Bambino (#449), and the list people can
// request from. Keys match users.popularityCountry in convex/schema.ts.

export type PopularityCountry = 'us' | 'au' | 'gb' | 'ca' | 'ie';

export interface SupportedCountry {
  code: PopularityCountry;
  name: string;
  /** Short label for the chip next to ranks. */
  short: string;
  /** Label on the popularity sheet's country tabs. */
  tab: string;
  /** How a sentence names it: "the UK", "Canada". */
  phrase: string;
  flag: string;
  /** Where the numbers come from, shown under the name in the picker. */
  source: string;
}

export const SUPPORTED_COUNTRIES: SupportedCountry[] = [
  {
    code: 'us',
    name: 'United States',
    short: 'US',
    tab: 'US',
    phrase: 'the US',
    flag: '🇺🇸',
    source: 'Social Security records',
  },
  {
    code: 'au',
    name: 'Australia',
    short: 'Australia',
    tab: 'AU',
    phrase: 'Australia',
    flag: '🇦🇺',
    source: 'State birth registries',
  },
  {
    code: 'ca',
    name: 'Canada',
    short: 'Canada',
    tab: 'CA',
    phrase: 'Canada',
    flag: '🇨🇦',
    source: 'Provincial birth registries',
  },
  {
    code: 'ie',
    name: 'Ireland',
    short: 'Ireland',
    tab: 'IE',
    phrase: 'Ireland',
    flag: '🇮🇪',
    source: 'Central Statistics Office',
  },
  {
    code: 'gb',
    name: 'United Kingdom',
    short: 'UK',
    tab: 'UK',
    phrase: 'the UK',
    flag: '🇬🇧',
    source: 'ONS and National Records of Scotland',
  },
];

export function supportedCountry(code: PopularityCountry | undefined | null): SupportedCountry {
  return SUPPORTED_COUNTRIES.find((c) => c.code === code) ?? SUPPORTED_COUNTRIES[0]!;
}

/** Flag emoji from a two-letter code ("NZ" → 🇳🇿). */
export function flagFor(alpha2: string): string {
  return alpha2
    .toUpperCase()
    .replace(/[A-Z]/g, (ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65));
}

/**
 * Countries people can ask for. Not exhaustive: the most common places
 * Bambino is used, sorted by name in the sheet.
 */
export const REQUESTABLE_COUNTRIES: { code: string; name: string }[] = [
  { code: 'AR', name: 'Argentina' },
  { code: 'AT', name: 'Austria' },
  { code: 'BE', name: 'Belgium' },
  { code: 'BR', name: 'Brazil' },
  { code: 'CL', name: 'Chile' },
  { code: 'CN', name: 'China' },
  { code: 'CO', name: 'Colombia' },
  { code: 'HR', name: 'Croatia' },
  { code: 'CZ', name: 'Czechia' },
  { code: 'DK', name: 'Denmark' },
  { code: 'EG', name: 'Egypt' },
  { code: 'FI', name: 'Finland' },
  { code: 'FR', name: 'France' },
  { code: 'DE', name: 'Germany' },
  { code: 'GH', name: 'Ghana' },
  { code: 'GR', name: 'Greece' },
  { code: 'HK', name: 'Hong Kong' },
  { code: 'HU', name: 'Hungary' },
  { code: 'IS', name: 'Iceland' },
  { code: 'IN', name: 'India' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'IL', name: 'Israel' },
  { code: 'IT', name: 'Italy' },
  { code: 'JM', name: 'Jamaica' },
  { code: 'JP', name: 'Japan' },
  { code: 'KE', name: 'Kenya' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'MT', name: 'Malta' },
  { code: 'MX', name: 'Mexico' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'NO', name: 'Norway' },
  { code: 'PK', name: 'Pakistan' },
  { code: 'PE', name: 'Peru' },
  { code: 'PH', name: 'Philippines' },
  { code: 'PL', name: 'Poland' },
  { code: 'PT', name: 'Portugal' },
  { code: 'PR', name: 'Puerto Rico' },
  { code: 'RO', name: 'Romania' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'KR', name: 'South Korea' },
  { code: 'ES', name: 'Spain' },
  { code: 'SE', name: 'Sweden' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'TW', name: 'Taiwan' },
  { code: 'TH', name: 'Thailand' },
  { code: 'TT', name: 'Trinidad and Tobago' },
  { code: 'TR', name: 'Türkiye' },
  { code: 'UA', name: 'Ukraine' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'VN', name: 'Vietnam' },
];

const ALPHA3_TO_SUPPORTED: Record<string, PopularityCountry> = {
  USA: 'us',
  AUS: 'au',
  GBR: 'gb',
  CAN: 'ca',
  IRL: 'ie',
};
const ALPHA2_TO_SUPPORTED: Record<string, PopularityCountry> = {
  US: 'us',
  AU: 'au',
  GB: 'gb',
  UK: 'gb',
  CA: 'ca',
  IE: 'ie',
};

/**
 * Best guess at a person's country with no permission prompt: the App Store
 * storefront first, then the device's region. Anything we don't cover yet
 * falls back to the US.
 */
export function popularityCountryFrom(
  storefrontAlpha3: string | null,
  localeTag: string | null,
): PopularityCountry {
  const fromStore = storefrontAlpha3
    ? ALPHA3_TO_SUPPORTED[storefrontAlpha3.toUpperCase()]
    : undefined;
  if (storefrontAlpha3) return fromStore ?? 'us';
  const region = localeTag?.match(/[-_]([A-Za-z]{2})(?:$|[-_@])/)?.[1]?.toUpperCase();
  return (region && ALPHA2_TO_SUPPORTED[region]) || 'us';
}
