/**
 * Browser fingerprint presets with expanded variation.
 * Designed so profiles can look different even at scale (100–2000 profiles).
 */

/** @typedef {{id:string,label:string,userAgent:string,platform:string,languages:string[],timezone:string,acceptLanguage:string,secChUa:string,secChUaMobile:string,secChUaPlatform:string,secChUaFullVersionList?:string,secChUaArch?:string,secChUaBitness?:string,secChUaModel?:string,secChUaPlatformVersion?:string}} FingerprintPreset */

const TIMEZONES = [
  'America/New_York','America/Chicago','America/Denver','America/Los_Angeles',
  'America/Phoenix','America/Toronto','America/Vancouver','America/Sao_Paulo',
  'Europe/London','Europe/Berlin','Europe/Paris','Europe/Moscow','Europe/Madrid',
  'Europe/Rome','Europe/Amsterdam','Europe/Warsaw','Europe/Stockholm',
  'Asia/Tokyo','Asia/Shanghai','Asia/Singapore','Asia/Seoul','Asia/Dubai',
  'Asia/Kolkata','Australia/Sydney','Australia/Melbourne','Pacific/Auckland',
  'UTC'
];

const GEO_LANG_TZ = {
  AU: {langs:['en-AU','en'], accept:'en-AU,en;q=0.9', tz:'Australia/Sydney'},
  NZ: {langs:['en-NZ','en'], accept:'en-NZ,en;q=0.9', tz:'Pacific/Auckland'},
  US: {langs:['en-US','en'], accept:'en-US,en;q=0.9', tz:'America/New_York'},
  CA: {langs:['en-CA','en'], accept:'en-CA,en;q=0.9', tz:'America/Toronto'},
  GB: {langs:['en-GB','en'], accept:'en-GB,en;q=0.9', tz:'Europe/London'},
  IE: {langs:['en-IE','en'], accept:'en-IE,en;q=0.9', tz:'Europe/Dublin'},
  DE: {langs:['de-DE','de','en'], accept:'de-DE,de;q=0.9,en;q=0.8', tz:'Europe/Berlin'},
  AT: {langs:['de-AT','de','en'], accept:'de-AT,de;q=0.9,en;q=0.8', tz:'Europe/Vienna'},
  CH: {langs:['de-CH','de','en'], accept:'de-CH,de;q=0.9,en;q=0.8', tz:'Europe/Zurich'},
  FR: {langs:['fr-FR','fr','en'], accept:'fr-FR,fr;q=0.9,en;q=0.8', tz:'Europe/Paris'},
  ES: {langs:['es-ES','es','en'], accept:'es-ES,es;q=0.9,en;q=0.8', tz:'Europe/Madrid'},
  IT: {langs:['it-IT','it','en'], accept:'it-IT,it;q=0.9,en;q=0.8', tz:'Europe/Rome'},
  PT: {langs:['pt-PT','pt','en'], accept:'pt-PT,pt;q=0.9,en;q=0.8', tz:'Europe/Lisbon'},
  BR: {langs:['pt-BR','pt','en'], accept:'pt-BR,pt;q=0.9,en;q=0.8', tz:'America/Sao_Paulo'},
  NL: {langs:['nl-NL','nl','en'], accept:'nl-NL,nl;q=0.9,en;q=0.8', tz:'Europe/Amsterdam'},
  PL: {langs:['pl-PL','pl','en'], accept:'pl-PL,pl;q=0.9,en;q=0.8', tz:'Europe/Warsaw'},
  RU: {langs:['ru-RU','ru','en'], accept:'ru-RU,ru;q=0.9,en;q=0.8', tz:'Europe/Moscow'},
  UA: {langs:['uk-UA','uk','en'], accept:'uk-UA,uk;q=0.9,en;q=0.8', tz:'Europe/Kyiv'},
  JP: {langs:['ja-JP','ja','en'], accept:'ja-JP,ja;q=0.9,en;q=0.8', tz:'Asia/Tokyo'},
  KR: {langs:['ko-KR','ko','en'], accept:'ko-KR,ko;q=0.9,en;q=0.8', tz:'Asia/Seoul'},
  CN: {langs:['zh-CN','zh','en'], accept:'zh-CN,zh;q=0.9,en;q=0.8', tz:'Asia/Shanghai'},
  IN: {langs:['en-IN','en'], accept:'en-IN,en;q=0.9', tz:'Asia/Kolkata'},
  SG: {langs:['en-SG','en'], accept:'en-SG,en;q=0.9', tz:'Asia/Singapore'},
  AE: {langs:['en-AE','en','ar'], accept:'en-AE,en;q=0.9,ar;q=0.8', tz:'Asia/Dubai'},
  MX: {langs:['es-MX','es','en'], accept:'es-MX,es;q=0.9,en;q=0.8', tz:'America/Mexico_City'},
  AR: {langs:['es-AR','es','en'], accept:'es-AR,es;q=0.9,en;q=0.8', tz:'America/Argentina/Buenos_Aires'},
};

export function getGeoCodes() {
  return Object.keys(GEO_LANG_TZ);
}

export function getGeoDefaults(geo) {
  if (!geo || typeof geo !== 'string') return null;
  const code = geo.trim().toUpperCase();
  return GEO_LANG_TZ[code] || {langs:['en-US','en'], accept:'en-US,en;q=0.9', tz:'America/New_York'};
}


const LANGUAGE_SETS = [
  {langs:['en-US','en'], accept:'en-US,en;q=0.9'},
  {langs:['en-GB','en'], accept:'en-GB,en;q=0.9'},
  {langs:['en-US','en','es'], accept:'en-US,en;q=0.9,es;q=0.8'},
  {langs:['de-DE','de','en'], accept:'de-DE,de;q=0.9,en;q=0.8'},
  {langs:['fr-FR','fr','en'], accept:'fr-FR,fr;q=0.9,en;q=0.8'},
  {langs:['es-ES','es','en'], accept:'es-ES,es;q=0.9,en;q=0.8'},
  {langs:['pt-BR','pt','en'], accept:'pt-BR,pt;q=0.9,en;q=0.8'},
  {langs:['ru-RU','ru','en'], accept:'ru-RU,ru;q=0.9,en;q=0.8'},
  {langs:['ja-JP','ja','en'], accept:'ja-JP,ja;q=0.9,en;q=0.8'},
  {langs:['zh-CN','zh','en'], accept:'zh-CN,zh;q=0.9,en;q=0.8'},
];

function makePreset(id, label, ua, platform, langIdx, tz, secChUa, fullList, platformVersion) {
  const lang = LANGUAGE_SETS[langIdx % LANGUAGE_SETS.length];
  return {
    id,
    label,
    userAgent: ua,
    platform,
    languages: lang.langs,
    timezone: tz,
    acceptLanguage: lang.accept,
    secChUa,
    secChUaMobile: '?0',
    secChUaPlatform: platform === 'MacIntel' ? '"macOS"' : '"Windows"',
    secChUaFullVersionList: fullList,
    secChUaArch: '"x86"',
    secChUaBitness: '"64"',
    secChUaModel: '""',
    secChUaPlatformVersion: platformVersion,
  };
}

/** @type {FingerprintPreset[]} */
const PRESETS = [
  // Windows Chrome
  makePreset('win11-chrome-131','Windows 11 · Chrome 131',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Win32', 0, 'America/New_York',
    '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    '"Google Chrome";v="131.0.6778.86", "Chromium";v="131.0.6778.86", "Not_A Brand";v="10.0.2.3"',
    '"15.0.0"'),
  makePreset('win10-chrome-130','Windows 10 · Chrome 130',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    'Win32', 1, 'America/Chicago',
    '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
    '"Chromium";v="130.0.6723.117", "Google Chrome";v="130.0.6723.117", "Not?A_Brand";v="10.0.1.4"',
    '"10.0.0"'),
  makePreset('win11-chrome-129','Windows 11 · Chrome 129',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
    'Win32', 2, 'Europe/London',
    '"Google Chrome";v="129", "Not=A?Brand";v="8", "Chromium";v="129"',
    '"Google Chrome";v="129.0.6668.100", "Not=A?Brand";v="10.0.0.4", "Chromium";v="129.0.6668.100"',
    '"15.0.0"'),
  makePreset('win10-chrome-128','Windows 10 · Chrome 128',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    'Win32', 3, 'Europe/Berlin',
    '"Chromium";v="128", "Not;A=Brand";v="24", "Google Chrome";v="128"',
    '"Chromium";v="128.0.6613.138", "Not;A=Brand";v="10.0.2.3", "Google Chrome";v="128.0.6613.138"',
    '"10.0.0"'),
  makePreset('win11-chrome-127','Windows 11 · Chrome 127',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
    'Win32', 4, 'America/Los_Angeles',
    '"Not/A)Brand";v="8", "Chromium";v="127", "Google Chrome";v="127"',
    '"Not/A)Brand";v="8.0.0.0", "Chromium";v="127.0.6533.119", "Google Chrome";v="127.0.6533.119"',
    '"15.0.0"'),
  makePreset('win10-chrome-126','Windows 10 · Chrome 126',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Win32', 5, 'America/Denver',
    '"Not/A)Brand";v="8", "Chromium";v="126", "Google Chrome";v="126"',
    '"Not/A)Brand";v="8.0.0.0", "Chromium";v="126.0.6478.127", "Google Chrome";v="126.0.6478.127"',
    '"10.0.0"'),
  // macOS Chrome
  makePreset('macos-chrome-131','macOS · Chrome 131',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'MacIntel', 0, 'America/Los_Angeles',
    '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    '"Google Chrome";v="131.0.6778.86", "Chromium";v="131.0.6778.86", "Not_A Brand";v="10.0.2.3"',
    '"14.7.1"'),
  makePreset('macos-chrome-130','macOS · Chrome 130',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    'MacIntel', 1, 'America/Denver',
    '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
    '"Chromium";v="130.0.6723.117", "Google Chrome";v="130.0.6723.117", "Not?A_Brand";v="10.0.1.4"',
    '"14.6.0"'),
  makePreset('macos-chrome-129','macOS · Chrome 129',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
    'MacIntel', 6, 'Europe/Paris',
    '"Google Chrome";v="129", "Not=A?Brand";v="8", "Chromium";v="129"',
    '"Google Chrome";v="129.0.6668.100", "Not=A?Brand";v="10.0.0.4", "Chromium";v="129.0.6668.100"',
    '"14.5.0"'),
  makePreset('macos-chrome-128','macOS · Chrome 128',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    'MacIntel', 7, 'Asia/Tokyo',
    '"Chromium";v="128", "Not;A=Brand";v="24", "Google Chrome";v="128"',
    '"Chromium";v="128.0.6613.138", "Not;A=Brand";v="10.0.2.3", "Google Chrome";v="128.0.6613.138"',
    '"14.4.1"'),
  // Edge
  makePreset('win11-edge-131','Windows 11 · Edge 131',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    'Win32', 0, 'America/New_York',
    '"Microsoft Edge";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    '"Microsoft Edge";v="131.0.2903.63", "Chromium";v="131.0.6778.86", "Not_A Brand";v="10.0.2.3"',
    '"15.0.0"'),
  makePreset('win10-edge-130','Windows 10 · Edge 130',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
    'Win32', 1, 'Europe/London',
    '"Chromium";v="130", "Microsoft Edge";v="130", "Not?A_Brand";v="99"',
    '"Chromium";v="130.0.6723.117", "Microsoft Edge";v="130.0.2849.56", "Not?A_Brand";v="10.0.1.4"',
    '"10.0.0"'),
  makePreset('win11-edge-129','Windows 11 · Edge 129',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0',
    'Win32', 3, 'America/Chicago',
    '"Microsoft Edge";v="129", "Not=A?Brand";v="8", "Chromium";v="129"',
    '"Microsoft Edge";v="129.0.2792.79", "Not=A?Brand";v="10.0.0.4", "Chromium";v="129.0.6668.100"',
    '"15.0.0"'),
  // Extra language variants
  makePreset('win11-chrome-131-de','Windows 11 · Chrome 131 · DE',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Win32', 3, 'Europe/Berlin',
    '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    '"Google Chrome";v="131.0.6778.86", "Chromium";v="131.0.6778.86", "Not_A Brand";v="10.0.2.3"',
    '"15.0.0"'),
  makePreset('win10-chrome-130-fr','Windows 10 · Chrome 130 · FR',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    'Win32', 4, 'Europe/Paris',
    '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
    '"Chromium";v="130.0.6723.117", "Google Chrome";v="130.0.6723.117", "Not?A_Brand";v="10.0.1.4"',
    '"10.0.0"'),
  makePreset('macos-chrome-131-jp','macOS · Chrome 131 · JP',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'MacIntel', 8, 'Asia/Tokyo',
    '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    '"Google Chrome";v="131.0.6778.86", "Chromium";v="131.0.6778.86", "Not_A Brand";v="10.0.2.3"',
    '"14.7.1"'),
  makePreset('win11-chrome-129-ru','Windows 11 · Chrome 129 · RU',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
    'Win32', 7, 'Europe/Moscow',
    '"Google Chrome";v="129", "Not=A?Brand";v="8", "Chromium";v="129"',
    '"Google Chrome";v="129.0.6668.100", "Not=A?Brand";v="10.0.0.4", "Chromium";v="129.0.6668.100"',
    '"15.0.0"'),
  makePreset('win10-chrome-128-es','Windows 10 · Chrome 128 · ES',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    'Win32', 5, 'Europe/Madrid',
    '"Chromium";v="128", "Not;A=Brand";v="24", "Google Chrome";v="128"',
    '"Chromium";v="128.0.6613.138", "Not;A=Brand";v="10.0.2.3", "Google Chrome";v="128.0.6613.138"',
    '"10.0.0"'),
];

const DEFAULT_PRESET_ID = 'macos-chrome-131';

export function nativeChrome(platform) {
  const node = typeof process !== 'undefined' ? process : null;
  const resolved = platform || (node?.platform === 'darwin' ? 'MacIntel' : 'Win32');
  const full = node?.versions?.chrome || '152.0.0.0';
  const major = full.split('.')[0];
  const mac = resolved === 'MacIntel';
  return {
    full,
    major,
    platform: mac ? 'MacIntel' : 'Win32',
    userAgent: mac
      ? `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${full} Safari/537.36`
      : `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${full} Safari/537.36`,
    secChUa: `"Google Chrome";v="${major}", "Chromium";v="${major}", "Not_A Brand";v="24"`,
    secChUaFullVersionList: `"Google Chrome";v="${full}", "Chromium";v="${full}", "Not_A Brand";v="24.0.0.0"`,
    secChUaPlatform: mac ? '"macOS"' : '"Windows"',
    secChUaPlatformVersion: mac ? '"14.0.0"' : '"15.0.0"',
    secChUaMobile: '?0',
    secChUaArch: '"x86"',
    secChUaBitness: '"64"',
    secChUaModel: '""',
  };
}

export function getPresets() {
  return PRESETS.filter(p => p.platform === 'MacIntel').map(p => ({ ...p }));
}

export function getPreset(id) {
  return PRESETS.find(p => p.id === id);
}

export function getDefaultPreset() {
  return getPreset(DEFAULT_PRESET_ID) || PRESETS[0];
}

export function getTimezones() {
  return TIMEZONES.slice();
}

/**
 * Build a complete fingerprint from a preset id + optional overrides.
 */
export function buildFingerprint(presetId, overrides = {}) {
  const requested = getPreset(presetId);
  const base = requested && requested.platform === 'MacIntel' ? requested : getDefaultPreset();
  const native = nativeChrome('MacIntel');
  const languages = Array.isArray(overrides.languages) && overrides.languages.length
    ? overrides.languages.filter(l => typeof l === 'string' && l.length > 0 && l.length <= 20).slice(0, 5)
    : base.languages;
  const timezone = (typeof overrides.timezone === 'string' && overrides.timezone.trim() && overrides.timezone.length <= 64)
    ? overrides.timezone.trim()
    : base.timezone;
  const acceptLanguage = (typeof overrides.acceptLanguage === 'string' && overrides.acceptLanguage.trim())
    ? overrides.acceptLanguage.trim().slice(0, 120)
    : base.acceptLanguage;

  return {
    preset: base.id,
    userAgent: native.userAgent,
    platform: native.platform,
    languages,
    timezone,
    acceptLanguage,
    secChUa: native.secChUa,
    secChUaMobile: native.secChUaMobile,
    secChUaPlatform: native.secChUaPlatform,
    secChUaFullVersionList: native.secChUaFullVersionList,
    secChUaArch: native.secChUaArch,
    secChUaBitness: native.secChUaBitness,
    secChUaModel: native.secChUaModel,
    secChUaPlatformVersion: native.secChUaPlatformVersion,
  };
}

/**
 * Generate a random fingerprint (random preset + random timezone).
 * Useful for bulk profile creation.
 */
export function randomFingerprint() {
  const presets = getPresets();
  const preset = presets[Math.floor(Math.random() * presets.length)];
  const tz = TIMEZONES[Math.floor(Math.random() * TIMEZONES.length)];
  return buildFingerprint(preset.id, { timezone: tz });
}

export function validFingerprint(value) {
  if (value === undefined || value === null) return true;
  if (!value || typeof value !== 'object') return false;
  const f = /** @type {Record<string,unknown>} */ (value);
  if (typeof f.preset !== 'string' || f.preset.length > 60) return false;
  if (typeof f.userAgent !== 'string' || f.userAgent.length < 10 || f.userAgent.length > 500) return false;
  if (typeof f.platform !== 'string' || f.platform.length > 40) return false;
  if (!Array.isArray(f.languages) || f.languages.length > 8) return false;
  if (typeof f.timezone !== 'string' || f.timezone.length === 0 || f.timezone.length > 64) return false;
  return true;
}

export function navigatorSpoofScript(fp) {
  const platform = JSON.stringify(fp.platform || 'Win32');
  const userAgent = JSON.stringify(fp.userAgent || '');
  const languages = JSON.stringify(Array.isArray(fp.languages) ? fp.languages : ['en-US', 'en']);
  const language = JSON.stringify((Array.isArray(fp.languages) && fp.languages[0]) || 'en-US');
  const timezone = JSON.stringify(fp.timezone || 'America/New_York');

  return `(function(){
  try {
    const platform = ${platform};
    const userAgent = ${userAgent};
    const languages = ${languages};
    const language = ${language};
    const timezone = ${timezone};

    const define = (obj, prop, value) => {
      try {
        Object.defineProperty(obj, prop, { get: () => value, configurable: true });
      } catch (_) {}
    };

    if (userAgent) {
      define(Navigator.prototype, 'userAgent', userAgent);
      define(navigator, 'userAgent', userAgent);
    }
    define(Navigator.prototype, 'platform', platform);
    define(Navigator.prototype, 'languages', languages);
    define(Navigator.prototype, 'language', language);
    define(navigator, 'platform', platform);
    define(navigator, 'languages', languages);
    define(navigator, 'language', language);

    const origResolved = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function() {
      const opts = origResolved.call(this);
      try { opts.timeZone = timezone; } catch (_) {}
      return opts;
    };
  } catch (_) {}
})();`;
}

export function clientHintHeaders(fp) {
  const headers = {
    'Accept-Language': fp.acceptLanguage,
    'sec-ch-ua': fp.secChUa,
    'sec-ch-ua-mobile': fp.secChUaMobile,
    'sec-ch-ua-platform': fp.secChUaPlatform,
  };
  if (fp.secChUaFullVersionList) headers['sec-ch-ua-full-version-list'] = fp.secChUaFullVersionList;
  if (fp.secChUaArch) headers['sec-ch-ua-arch'] = fp.secChUaArch;
  if (fp.secChUaBitness) headers['sec-ch-ua-bitness'] = fp.secChUaBitness;
  if (fp.secChUaModel !== undefined) headers['sec-ch-ua-model'] = fp.secChUaModel;
  if (fp.secChUaPlatformVersion) headers['sec-ch-ua-platform-version'] = fp.secChUaPlatformVersion;
  return headers;
}
