import type { DataType } from "~/types/Attack";

// Order here is the display order on the page.
export const DATA_TYPE_LABELS: Record<DataType, string> = {
  pesel: 'PESEL',
  dowod: 'Nr dowodu / dokumentu',
  haslo_jawne: 'Hasło (jawny tekst)',
  karta: 'Dane karty',
  dane_medyczne: 'Dane medyczne',
  haslo_hash: 'Hash hasła',
  rachunek: 'Nr rachunku',
  imie_nazwisko: 'Imię i nazwisko',
  email: 'E-mail',
  telefon: 'Telefon',
  adres: 'Adres',
  data_urodzenia: 'Data urodzenia',
  nip: 'NIP',
  regon: 'REGON',
  login: 'Login',
  dane_zamowien: 'Dane zamówień',
  dokumenty: 'Dokumenty / pliki',
  ip: 'Adres IP',
  inne: 'Inne',
};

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
