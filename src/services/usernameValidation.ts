/**
 * Strict username validation & moderation rules shared identically across Web, Android, and iOS.
 * - Rejects ALL whitespace (ASCII space, tabs, newlines, NBSP, zero-width chars).
 * - Rejects extremist, totalitarian, hate-speech, slur, and profanity names (incl. diacritics & leetspeak).
 * - Allowed format: lowercase ASCII letters (a-z), digits (0-9), underscore (_), dot (.).
 * - Length: 3 to 20 characters. Never silently rewrites invalid input.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const STRICT_USERNAME_REGEX = /^[a-z0-9_.]{3,20}$/;

const WHITESPACE_OR_ZERO_WIDTH_REGEX = /[\s\u00A0\u200B-\u200D\uFEFF]/;

export const RESERVED_USERNAMES = new Set([
  'eu',
  'admin',
  'blob',
  'system',
  'support',
  'official',
  'moderator',
]);

// Substring patterns blocked even with spaces, separators, diacritics, or leetspeak
// (e.g. "Adolf Hitler", "adolf_hitler", "h1tl3r", "C.Z. Codreanu", "Garda de Fier", "Horia Sima", "legionaru_88")
const BANNED_USERNAME_SUBSTRINGS = [
  // Nazi / Fascist / Far-Right leaders & terms
  'hitler',
  'reltih',
  'adolf',
  'adolph',
  'floda',
  'hitlerjugend',
  'meinkampf',
  'mussolini',
  'goebbels',
  'himmler',
  'goering',
  'goring',
  'hermanngoering',
  'hermanngoring',
  'heydrich',
  'eichmann',
  'mengele',
  'rudolfhess',
  'martinbormann',
  'alfredrosenberg',
  'juliusstreicher',
  'oswaldmosley',
  'quisling',
  'petain',
  'franciscofranco',
  'ustase',
  'ustasha',
  'pavelic',
  'waffenss',
  'thirdreich',
  'neonazi',
  'nazi',
  'nazism',
  'fascist',
  'fascism',
  'swastika',
  'swastik',
  'svastica',
  'svastika',
  'svastic',
  'gestapo',
  'fuhrer',
  'fuehrer',
  'siegheil',
  'heilhitler',
  'hitlerwasright',
  'totenkopf',
  'blackshirt',
  'camasinegre',
  'aryan',
  'whitesuprem',
  'whitepower',
  'bloodandhonor',
  'bloodandhonour',
  'combat18',
  'skinhead',
  'altright',
  'kuklux',
  'klansman',
  'rahowa',
  'antisemit',
  'gasjews',
  'killjews',
  'pogrom',
  'holocaust',
  'auschwitz',
  'birkenau',
  'treblinka',
  'dachau',
  'majdanek',
  'sobibor',
  'zyklonb',
  'deathcamp',
  'genocid',
  // Romanian Legionary / Iron Guard ("legionarism") & collaborators
  'legionar',
  'legionari',
  'legionarism',
  'legionarul',
  'legionaru',
  'gardadefier',
  'codreanu',
  'zeleacodreanu',
  'corneliuzelea',
  'horiasima',
  'simahoria',
  'ionmota',
  'motamarin',
  'vasilemarin',
  'nicolaepetrascu',
  'ironguard',
  'cuzist',
  'acuzist',
  'nouadreapta',
  'totulpentrutara',
  'miscarelegionara',
  'cuibullegionar',
  'cuiblegionar',
  'echipamortii',
  'nicadori',
  'decemviri',
  'camasiverzi',
  'camasaverde',
  'salutullegionar',
  'traiascalegiunea',
  'legiuneasicapitanul',
  'legiuneaarhanghelului',
  'arhanghelulmihai',
  'sfantularhanghel',
  'antonescu',
  'ionantonescu',
  'maresalantonescu',
  'pogromiasi',
  // Communist / Totalitarian leaders & terms
  'stalin',
  'lenin',
  'ceausescu',
  'nicolaeceausescu',
  'elenaceausescu',
  'nicuceausescu',
  'maozedong',
  'polpot',
  'cheguevara',
  'karlmarx',
  'kimjong',
  'pinochet',
  'gheorghiudej',
  'anapauker',
  'ilieverdet',
  'valterroman',
  'silviubrucan',
  'teoharigeorgescu',
  'vasileluca',
  'iosifchisinevschi',
  'alexandrudraghici',
  'mironconstantinescu',
  'enverhoxha',
  'lavrentiyberia',
  'dzerzhinsky',
  'yagoda',
  'yezhov',
  'comunist',
  'communist',
  'comunism',
  'communism',
  'bolsevic',
  'bolshevik',
  'bolshevism',
  'gulag',
  'holodomor',
  'katyn',
  'fenomenulpitesti',
  'experimentulpitesti',
  'canalulmortii',
  'komsomol',
  'utecist',
  'marxist',
  'marxism',
  'leninist',
  'leninism',
  'stalinist',
  'stalinism',
  'trotsky',
  'trotki',
  'brezhnev',
  'brejnev',
  'khrushchev',
  'hrusciov',
  'gorbachev',
  'gorbaciov',
  'securist',
  'nkvd',
  'stasi',
  'nomenklatura',
  'proletkult',
  // Extremist codes, terror & violent perpetrators
  '1488',
  '8814',
  'hh88',
  'ss88',
  '88hh',
  'wp88',
  'bh28',
  '28bh',
  'kkk',
  'saddamhussein',
  'osamabinladen',
  'binladen',
  'alqaeda',
  'taliban',
  'daesh',
  'jihadist',
  'terrorist',
  'terorist',
  'breivik',
  'brentontarrant',
  'unabomber',
  'kaczynski',
  'charlesmanson',
  'jeffreydahmer',
  'tedbundy',
  'johnwaynegacy',
  'columbine',
  'schoolshooter',
  'massshooter',
  // Slurs, abuse & Romanian/English troll profanity
  'nigger',
  'nigga',
  'faggot',
  'retardat',
  'retard',
  'pedofil',
  'pedophile',
  'violator',
  'rapist',
  'necrofil',
  'zoofil',
  'killurself',
  'killyourself',
  'pulamea',
  'sugipula',
  'muiepula',
  'muie',
  'muist',
  'muista',
  'pizda',
  'pizdar',
  'curva',
  'futut',
  'futai',
  'coae',
  'laba',
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'cunt',
  'dick',
  'pussy',
];

const BANNED_USERNAME_TOKENS = new Set([
  'mao',
  'marx',
  'engels',
  'kgb',
  'nkvd',
  'stasi',
  'urss',
  'ussr',
  'cccp',
  'pcr',
  'utc',
  'tpt',
  'ss',
  'nsdap',
  'reich',
  'kkk',
  'c18',
  'zog',
  'zelea',
  'sima',
  'mota',
  'garda',
  'legio',
  'beria',
  'tito',
  'franco',
  'mosley',
  'castro',
  'dej',
  'che',
  'heil',
  'sieg',
  'duce',
  'ilduce',
  '1488',
  '8814',
  'hh88',
  'ss88',
  '88hh',
  'isis',
  'isil',
  'hamas',
  'kys',
  'pula',
  'fut',
  'fute',
]);

function foldDiacriticsAndZeroWidth(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase();
}

function normalizeForModeration(raw: string): {
  compact: string;
  compactLeet: string;
  tokens: string[];
} {
  const folded = foldDiacriticsAndZeroWidth(raw);
  const compact = folded.replace(/[^a-z0-9]/g, '');
  const compactLeet = folded
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/!/g, 'i')
    .replace(/[^a-z0-9]/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b');

  const sepTokens = folded.split(/[._\-\s]+/).filter(Boolean);
  const alphaTokens = folded.split(/[._\-\s0-9]+/).filter(Boolean);
  return {
    compact,
    compactLeet,
    tokens: [...sepTokens, ...alphaTokens],
  };
}

export function isBannedUsername(raw: string): boolean {
  const { compact, compactLeet, tokens } = normalizeForModeration(raw);
  if (!compact && !compactLeet) return false;
  if (
    BANNED_USERNAME_SUBSTRINGS.some(
      (term) => compact.includes(term) || compactLeet.includes(term)
    )
  ) {
    return true;
  }
  return tokens.some((tok) => BANNED_USERNAME_TOKENS.has(tok));
}

export type UsernameValidationReason =
  | 'empty'
  | 'whitespace'
  | 'length'
  | 'characters'
  | 'reserved'
  | 'prohibited';

export type UsernameValidationResult =
  | { valid: true; username: string }
  | { valid: false; status: 'invalid' | 'reserved'; reason: UsernameValidationReason };

export function validateUsernameFormat(raw: string): UsernameValidationResult {
  if (typeof raw !== 'string' || raw.length === 0) {
    return { valid: false, status: 'invalid', reason: 'empty' };
  }
  // Reject banned names first so inputs like "Adolf Hitler" report the explicit moderation error
  if (isBannedUsername(raw)) {
    return { valid: false, status: 'reserved', reason: 'prohibited' };
  }
  if (WHITESPACE_OR_ZERO_WIDTH_REGEX.test(raw)) {
    return { valid: false, status: 'invalid', reason: 'whitespace' };
  }
  if (raw.length < USERNAME_MIN_LENGTH || raw.length > USERNAME_MAX_LENGTH) {
    return { valid: false, status: 'invalid', reason: 'length' };
  }
  if (!STRICT_USERNAME_REGEX.test(raw)) {
    return { valid: false, status: 'invalid', reason: 'characters' };
  }
  if (RESERVED_USERNAMES.has(raw)) {
    return { valid: false, status: 'reserved', reason: 'reserved' };
  }
  return { valid: true, username: raw };
}

function shortPublicHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36).slice(0, 5).padStart(5, '0');
}

export function sanitizePublicUsername(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (isBannedUsername(trimmed)) {
    return `eco_user_${shortPublicHash(trimmed.toLowerCase())}`;
  }
  if (WHITESPACE_OR_ZERO_WIDTH_REGEX.test(trimmed)) return '';
  return STRICT_USERNAME_REGEX.test(trimmed) ? trimmed : '';
}
