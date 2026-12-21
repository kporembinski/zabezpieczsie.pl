import datetime
import html
import json
import logging
import os
import re
import time

import requests

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATTACKS_JSON_PATH = os.path.join(PROJECT_ROOT, 'web', 'src', 'data', 'attacks.json')

RANSOMWARE_LIVE_URL = 'https://api-pro.ransomware.live/victims/'
BEZPIECZNEDANE_URL = 'https://bezpiecznedane.gov.pl/historia-wyciekow'
BEZPIECZNEDANE_USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36'
HIBP_BREACHES_URL = 'https://haveibeenpwned.com/api/v3/breaches'
HIBP_USER_AGENT = 'ZabezpieczSie.pl-CyberatakiScraper (https://www.zabezpieczsie.pl)'

# HIBP has no country field. Breaches whose Domain doesn't end in .pl but are
# still known Polish companies/incidents (confirmed manually against HIBP's
# own breach descriptions, which explicitly say "Polish" for each of these).
POLISH_BREACH_NAMES = {
    'CDProjektRed',
    'MoreleNet',
    'Paidwork',
    'CERTPolandPhish',
    'PolishCredentials',
}

# ransomware.live reports sectors in English; the site shows them in Polish.
# Keys are ransomware.live's values (plus a few seen in hand-added entries),
# values are the only sectors allowed in attacks.json (see validate_attacks.py).
SECTOR_PL = {
    'Technology': 'Technologie',
    'Manufacturing': 'Produkcja',
    'Professional Services': 'Usługi profesjonalne',
    'Retail & E-Commerce': 'Handel i e-commerce',
    'Retail': 'Handel i e-commerce',
    'Government & Defense': 'Administracja publiczna',
    'Healthcare': 'Ochrona zdrowia',
    'Transportation': 'Transport i logistyka',
    'Financial Services': 'Finanse',
    'Education': 'Edukacja',
    'Energy': 'Energetyka',
    'Energy & Utilities': 'Energetyka',
    'Agriculture and Food Production': 'Rolnictwo i żywność',
    'Hospitality': 'Hotelarstwo i gastronomia',
    'Hospitality and Tourism': 'Hotelarstwo i gastronomia',
    'Construction': 'Budownictwo',
    'Telecommunication': 'Telekomunikacja',
    'Media & Internet': 'Media',
    'Business Services': 'Usługi profesjonalne',
    'Consumer Services': 'Usługi konsumenckie',
    'Public Sector': 'Administracja publiczna',
    'Other': 'Inne',
}
POLISH_SECTORS = set(SECTOR_PL.values())
# ransomware.live placeholders that mean "no sector"
UNKNOWN_SECTORS = {'Not Found', 'Unknown', ''}


def translate_sector(sector):
    if not sector or sector in UNKNOWN_SECTORS:
        return None
    if sector in POLISH_SECTORS:
        return sector
    translated = SECTOR_PL.get(sector)
    if not translated:
        logger.warning(f'Unknown sector "{sector}" - add it to SECTOR_PL. Using "Inne".')
        return 'Inne'
    return translated


# HIBP DataClasses -> our dataTypes vocabulary (web/src/types/Attack.ts).
# 'Passwords' is resolved separately: HIBP doesn't say whether they were hashed.
HIBP_DATA_CLASSES = {
    'Names': 'imie_nazwisko',
    'Email addresses': 'email',
    'Phone numbers': 'telefon',
    'Physical addresses': 'adres',
    'Dates of birth': 'data_urodzenia',
    'Government issued IDs': 'dowod',
    'Passport numbers': 'dowod',
    'Usernames': 'login',
    'IP addresses': 'ip',
    'Credit cards': 'karta',
    'Partial credit card data': 'karta',
    'Bank account numbers': 'rachunek',
    'Purchases': 'dane_zamowien',
    'Health records': 'dane_medyczne',
}
PLAINTEXT_PASSWORD_PATTERN = re.compile(r'plain ?text|cracked', re.IGNORECASE)
# Unresolved Next.js RSC references like "$23" leak into descriptions.
RSC_REFERENCE_PATTERN = re.compile(r'^\$[0-9a-zA-Z]+$')


def hibp_data_types(breach):
    types = []
    for data_class in breach.get('DataClasses', []):
        if data_class == 'Passwords':
            plain = PLAINTEXT_PASSWORD_PATTERN.search(breach.get('Description') or '')
            data_type = 'haslo_jawne' if plain else 'haslo_hash'
        else:
            data_type = HIBP_DATA_CLASSES.get(data_class, 'inne')
        if data_type not in types:
            types.append(data_type)
    return types


# The site's JSON proxy now answers 403 "Endpoint forbidden" to direct calls,
# but the leak list is server-rendered into the page as a Next.js RSC payload.
NEXT_F_PUSH_PATTERN = re.compile(r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)')
LEAK_ITEM_START_PATTERN = re.compile(r'\{"creationTime":')

ONION_URL_PATTERN = re.compile(r'\S*\.onion\S*', re.IGNORECASE)
HTML_TAG_PATTERN = re.compile(r'<[^>]+>')


def strip_html(text):
    if not text:
        return None
    text = HTML_TAG_PATTERN.sub('', text)
    text = html.unescape(text)
    return ' '.join(text.split()) or None


def sanitize_description(text):
    if not text:
        return None
    if RSC_REFERENCE_PATTERN.match(text.strip()):
        return None
    text = ONION_URL_PATTERN.sub('[link ukryty]', text)
    text = ' '.join(text.split())
    return text or None


def truncate(text, limit=250):
    if not text or len(text) <= limit:
        return text
    truncated = text[:limit].rsplit(' ', 1)[0]
    return f'{truncated}…'


def fetch_ransomware_live(api_key):
    headers = {'X-Api-Key': api_key}
    response = requests.get(RANSOMWARE_LIVE_URL, headers=headers, params={'country': 'PL'}, timeout=30)
    response.raise_for_status()
    attacks = []
    for item in response.json()['victims']:
        date_raw = item.get('attackdate') or item.get('discovered') or ''
        group_name = item.get('group')
        entry = {
            'company': item['victim'],
            'date': date_raw[:10],
            'type': 'ransomware',
            'source': 'ransomware.live',
            'sourceUrl': item.get('permalink') or 'https://www.ransomware.live/',
            'verified': False,
        }
        description = truncate(sanitize_description(item.get('description')))
        for key, value in (('sector', translate_sector(item.get('activity'))), ('group', group_name), ('description', description)):
            if value:
                entry[key] = value
        discovered = item.get('discovered')
        if discovered:
            entry['discovered'] = discovered
        attacks.append(entry)
    return attacks


def extract_bezpiecznedane_items(page_html):
    payload = ''.join(json.loads(chunk) for chunk in NEXT_F_PUSH_PATTERN.findall(page_html))
    decoder = json.JSONDecoder()
    items_by_id = {}
    for match in LEAK_ITEM_START_PATTERN.finditer(payload):
        try:
            item, _ = decoder.raw_decode(payload, match.start())
        except ValueError:
            continue
        if 'leak_date' in item.get('publishedContent', {}):
            items_by_id[item['id']] = item
    return list(items_by_id.values())


def scrape_bezpiecznedane(attempts=10, delay=3):
    # The page only intermittently includes the leak list (their server-side
    # fetch seems flaky), so retry until it shows up.
    headers = {'User-Agent': BEZPIECZNEDANE_USER_AGENT}
    items = []
    for attempt in range(1, attempts + 1):
        response = requests.get(BEZPIECZNEDANE_URL, headers=headers, timeout=30)
        response.raise_for_status()
        items = extract_bezpiecznedane_items(response.text)
        if items:
            break
        logger.info(f'No leak entries in bezpiecznedane.gov.pl page (attempt {attempt}/{attempts}), retrying...')
        time.sleep(delay)
    if not items:
        raise RuntimeError('No leak entries found on bezpiecznedane.gov.pl - page structure may have changed.')
    attacks = []
    for item in items:
        if not item.get('isPublished'):
            continue
        content = item.get('publishedContent', {})
        company = content.get('title', {}).get('text', '').strip()
        date_raw = content.get('leak_date', {}).get('text', '').strip()
        if not company or not date_raw:
            continue
        entry = {
            'company': company,
            'date': date_raw.replace('.', '-'),
            'type': 'wyciek_danych',
            'source': 'bezpiecznedane.gov.pl',
            'sourceUrl': BEZPIECZNEDANE_URL,
            'verified': True,
        }
        description = sanitize_description(content.get('leak_description', {}).get('text'))
        if description:
            entry['description'] = description
        attacks.append(entry)
    return attacks


def fetch_hibp():
    headers = {'User-Agent': HIBP_USER_AGENT}
    response = requests.get(HIBP_BREACHES_URL, headers=headers, timeout=30)
    response.raise_for_status()
    attacks = []
    for breach in response.json():
        is_polish = breach['Domain'].endswith('.pl') or breach['Name'] in POLISH_BREACH_NAMES
        if not is_polish:
            continue
        entry = {
            'company': breach['Title'],
            'date': breach['BreachDate'],
            'type': 'wyciek_danych',
            'source': 'haveibeenpwned.com',
            'sourceUrl': f"https://haveibeenpwned.com/PwnedWebsites#{breach['Name']}",
            'verified': bool(breach['IsVerified']),
            'dataTypes': hibp_data_types(breach),
        }
        description = sanitize_description(strip_html(breach.get('Description')))
        if description:
            entry['description'] = description
        attacks.append(entry)
    return attacks


def load_existing():
    if not os.path.exists(ATTACKS_JSON_PATH):
        return []
    with open(ATTACKS_JSON_PATH, 'r', encoding='utf-8') as f:
        return json.load(f)


DUPLICATE_WINDOW_DAYS = 7
IGNORED_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'attacks_ignored.json')


def load_ignored_urls():
    if not os.path.exists(IGNORED_PATH):
        return set()
    with open(IGNORED_PATH, 'r', encoding='utf-8') as f:
        return set(json.load(f).get('ignored', []))


def entry_key(entry):
    return (entry['company'], entry['date'], entry['source'])


def normalize_company(name):
    return re.sub(r'[^0-9a-ząćęłńóśźż]', '', name.lower())


def dates_close(a, b, days=DUPLICATE_WINDOW_DAYS):
    if len(a) < 10 or len(b) < 10:
        return a[:7] == b[:7]
    try:
        delta = datetime.date.fromisoformat(a[:10]) - datetime.date.fromisoformat(b[:10])
    except ValueError:
        return False
    return abs(delta.days) <= days


def find_duplicate(entry, existing):
    # Same incident already described by hand under another source (e.g. a
    # ransomware.live listing merged into a news-based entry) - don't re-add it.
    name = normalize_company(entry['company'])
    for other in existing:
        if other['source'] != entry['source'] and normalize_company(other['company']) == name \
                and dates_close(other['date'], entry['date']):
            return other
    return None


def merge_and_dedupe(existing, new_entries, ignored_urls=()):
    # Existing entries win: hand edits (sector, description, merges) survive
    # re-scraping. Only entries with an unseen key are added.
    by_key = {entry_key(entry): entry for entry in existing}
    # A ransomware.live permalink identifies a listing even after the entry was
    # renamed, re-sourced (verified) or deliberately removed (ignore list).
    known_urls = {entry['sourceUrl'] for entry in existing} | set(ignored_urls)
    added, skipped = [], []
    for entry in new_entries:
        key = entry_key(entry)
        if key in by_key or entry['sourceUrl'] in known_urls:
            continue
        duplicate = find_duplicate(entry, existing)
        if duplicate:
            skipped.append((entry, duplicate))
            continue
        by_key[key] = entry
        added.append(entry)
    merged = list(by_key.values())
    merged.sort(key=lambda entry: entry['date'], reverse=True)
    return merged, added, skipped


def print_summary(added, skipped, merged):
    print()
    if added:
        print(f'Dodano {len(added)} nowych wpisów:')
        for entry in sorted(added, key=lambda entry: entry['date'], reverse=True):
            group = f" [{entry['group']}]" if entry.get('group') else ''
            print(f"  + {entry['date']}  {entry['company']}  ({entry['source']}{group})")
            print(f"      {entry['sourceUrl']}")
    else:
        print('Brak nowych wpisów.')
    if skipped:
        print(f'Pominięto {len(skipped)} prawdopodobnych duplikatów (ten sam incydent jest już opisany):')
        for entry, duplicate in skipped:
            print(f"  = {entry['date']}  {entry['company']}  ({entry['source']})"
                  f"  ~ {duplicate['date']}  {duplicate['company']}  ({duplicate['source']})")
    no_data_types = [e for e in merged if e['type'] == 'wyciek_danych' and 'dataTypes' not in e]
    if no_data_types:
        print(f'UWAGA: {len(no_data_types)} wycieków bez dataTypes - uzupełnij ręcznie'
              f' (pusta lista [] = zakres nieustalony):')
        for entry in no_data_types:
            print(f"  ! {entry['date']}  {entry['company']}  ({entry['source']})")


def main():
    api_key = os.environ.get('RANSOMWARE_LIVE_API_KEY')
    if not api_key:
        raise SystemExit('Set the RANSOMWARE_LIVE_API_KEY environment variable before running.')

    logger.info('Fetching ransomware.live...')
    ransomware_attacks = fetch_ransomware_live(api_key)
    logger.info(f'Found {len(ransomware_attacks)} ransomware.live entries.')

    logger.info('Scraping bezpiecznedane.gov.pl...')
    leak_attacks = scrape_bezpiecznedane()
    logger.info(f'Found {len(leak_attacks)} bezpiecznedane.gov.pl entries.')

    logger.info('Fetching haveibeenpwned.com...')
    hibp_attacks = fetch_hibp()
    logger.info(f'Found {len(hibp_attacks)} haveibeenpwned.com entries.')

    existing = load_existing()
    merged, added, skipped = merge_and_dedupe(existing, ransomware_attacks + leak_attacks + hibp_attacks, load_ignored_urls())

    with open(ATTACKS_JSON_PATH, 'w', encoding='utf-8') as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)
        f.write('\n')

    logger.info(f'Wrote {len(merged)} total entries to {ATTACKS_JSON_PATH}')
    print_summary(added, skipped, merged)

    import validate_attacks  # imported here: it imports this module
    print()
    validate_attacks.main()


if __name__ == '__main__':
    main()
