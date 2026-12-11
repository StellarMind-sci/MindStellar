"""Parse the original MOE BIFF workbooks. Requires xlrd==2.0.2."""
import json
import re
from pathlib import Path
import xlrd

root = Path(__file__).resolve().parents[1] / 'data' / 'university-sources'
manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
records = []
for filename, category, expected in [('regular.xls', 'regular', 2952), ('adult.xls', 'adult', 244)]:
    source = next(f for f in manifest['files'] if f['name'] == filename)
    province = ''
    start = len(records)
    for sheet in xlrd.open_workbook(root / filename).sheets():
        for row in sheet.get_rows():
            values = [str(int(c.value)) if isinstance(c.value, float) and c.value.is_integer() else str(c.value).strip() for c in row]
            if len(values) < 3 or not re.fullmatch(r'\d{10}', values[2]):
                heading = re.match(r'^(.+?)[（(]\d+所[）)]$', values[0])
                if heading:
                    province = heading[1]
                continue
            if not province:
                raise ValueError('Missing province heading')
            records.append(dict(code=values[2], name=values[1], aliases=[], province=province,
                city=values[4] if category == 'regular' else '', level=values[5] if category == 'regular' else '成人高等学校',
                category=category, authority=values[3], identitySource=source['url'], identityDate='2026-06-17',
                identityVerifiedAt=manifest['retrievedAt'], manualConfirmed=False))
    if len(records) - start != expected:
        raise ValueError(f'{filename}: count mismatch, inspect changed source')
if len({r['code'] for r in records}) != len(records):
    raise ValueError('Duplicate MOE school codes')
(root / 'identities.json').write_text(json.dumps(records, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(f'Parsed {len(records)} official school identities')
