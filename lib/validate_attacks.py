"""Check web/src/data/attacks.json against the conventions the site relies on.

Run from lib/:  python3 validate_attacks.py
Exits with 1 when something is wrong. scrape_attacks.py runs it after writing.
"""
import json
import os
import re
import sys

from scrape_attacks import ATTACKS_JSON_PATH, POLISH_SECTORS, PROJECT_ROOT

ATTACK_TS_PATH = os.path.join(PROJECT_ROOT, 'web', 'src', 'types', 'Attack.ts')
ATTACK_TYPES = {'ransomware', 'wyciek_danych'}
REQUIRED_FIELDS = ('company', 'date', 'type', 'source', 'sourceUrl', 'verified')
DATE_PATTERN = re.compile(r'^\d{4}-\d{2}(-\d{2})?$')


def load_data_types():
    # Single source of truth is the DataType union in Attack.ts.
    with open(ATTACK_TS_PATH, encoding='utf-8') as f:
        source = f.read()
    block = re.search(r'export type DataType =(.*?);', source, re.DOTALL)
    if not block:
        raise SystemExit(f'Could not find "export type DataType" in {ATTACK_TS_PATH}')
    return set(re.findall(r"'([a-z_]+)'", block.group(1)))


def validate(attacks, data_types):
    errors = []
    for index, entry in enumerate(attacks):
        label = f"#{index} {entry.get('company', '?')} ({entry.get('date', '?')})"
        for field in REQUIRED_FIELDS:
            if field not in entry:
                errors.append(f'{label}: brak pola "{field}"')
        if entry.get('type') not in ATTACK_TYPES:
            errors.append(f'{label}: nieznany type "{entry.get("type")}"')
        if not DATE_PATTERN.match(entry.get('date', '')):
            errors.append(f'{label}: zły format daty "{entry.get("date")}"')
        sector = entry.get('sector')
        if sector is not None and sector not in POLISH_SECTORS:
            errors.append(f'{label}: sektor "{sector}" spoza listy (SECTOR_PL w scrape_attacks.py)')

        if 'dataTypes' in entry:
            values = entry['dataTypes']
            if not isinstance(values, list):
                errors.append(f'{label}: dataTypes musi być listą')
                continue
            unknown = [value for value in values if value not in data_types]
            if unknown:
                errors.append(f'{label}: nieznane dataTypes {unknown}')
            if len(set(values)) != len(values):
                errors.append(f'{label}: powtórzone dataTypes')
        elif entry.get('type') == 'wyciek_danych':
            errors.append(f'{label}: wyciek bez dataTypes (pusta lista [] = zakres nieustalony)')

    full_dates = [entry.get('date', '') for entry in attacks]
    for index in range(1, len(full_dates)):
        previous, current = full_dates[index - 1], full_dates[index]
        if len(previous) == 10 and len(current) == 10 and current > previous:
            errors.append(f"#{index} {attacks[index]['company']}: zła kolejność ({current} po {previous}), plik ma być od najnowszych")
    return errors


def main():
    with open(ATTACKS_JSON_PATH, encoding='utf-8') as f:
        attacks = json.load(f)
    errors = validate(attacks, load_data_types())
    if errors:
        print(f'attacks.json: {len(errors)} problemów:')
        for error in errors:
            print(f'  - {error}')
        return 1
    print(f'attacks.json: OK ({len(attacks)} wpisów)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
