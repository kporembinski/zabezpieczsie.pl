export type AttackType = 'ransomware' | 'wyciek_danych';

// Scraped sources, plus the domain of a news article or company notice for leaks added by hand.
export type AttackSource = 'ransomware.live' | 'bezpiecznedane.gov.pl' | 'haveibeenpwned.com' | (string & {});

// Closed vocabulary of leaked-data categories. Labels live in ~/data/attack-labels.ts;
// lib/validate_attacks.py checks attacks.json against the same list.
export type DataType =
  | 'imie_nazwisko'
  | 'email'
  | 'telefon'
  | 'adres'
  | 'pesel'
  | 'dowod'
  | 'data_urodzenia'
  | 'nip'
  | 'regon'
  | 'login'
  | 'haslo_hash'
  | 'haslo_jawne'
  | 'karta'
  | 'rachunek'
  | 'dane_zamowien'
  | 'dane_medyczne'
  | 'dokumenty'
  | 'ip'
  | 'inne';

export interface Attack {
  company: string;
  date: string; // YYYY-MM-DD, or YYYY-MM when the source has no day-level precision
  type: AttackType;
  source: AttackSource;
  sourceUrl: string;
  sector?: string;
  group?: string;
  description?: string;
  dataTypes?: DataType[]; // what leaked; required for wyciek_danych, optional for ransomware
  verified: boolean;
  discovered?: string; // full ISO timestamp; ransomware.live only — when the group's leak listing was first observed
}
