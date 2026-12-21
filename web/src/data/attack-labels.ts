import type { DataType } from "~/types/Attack";

// Order here is the display order on the page: most dangerous first
// (identity theft, emptying an account, account takeover), least at the end.
export const DATA_TYPE_LABELS: Record<DataType, string> = {
  pesel: 'PESEL',
  dowod: 'Nr dowodu / dokumentu',
  karta: 'Dane karty',
  haslo_jawne: 'Hasło (jawny tekst)',
  dane_medyczne: 'Dane medyczne',
  rachunek: 'Nr rachunku',
  haslo_hash: 'Hash hasła',
  dokumenty: 'Dokumenty / pliki',
  data_urodzenia: 'Data urodzenia',
  adres: 'Adres',
  imie_nazwisko: 'Imię i nazwisko',
  telefon: 'Telefon',
  email: 'E-mail',
  nip: 'NIP',
  regon: 'REGON',
  login: 'Login',
  dane_zamowien: 'Dane zamówień',
  ip: 'Adres IP',
  inne: 'Inne',
}

// Categories that let someone take a loan, empty an account or log in as you.
export const SENSITIVE_DATA_TYPES: ReadonlySet<DataType> = new Set<DataType>([
  'pesel',
  'dowod',
  'haslo_jawne',
  'karta',
  'dane_medyczne',
]);

const DISPLAY_ORDER = Object.keys(DATA_TYPE_LABELS) as DataType[];

export const sortDataTypes = (types: DataType[]): DataType[] =>
  [...types].sort((a, b) => DISPLAY_ORDER.indexOf(a) - DISPLAY_ORDER.indexOf(b));
