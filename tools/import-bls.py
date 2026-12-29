"""Run python3 tools/import-bls.py foods.db after decompressing the pinned BLS SQLite release."""
import hashlib
import json
from pathlib import Path
import sqlite3
import sys

source = Path(sys.argv[1])
with source.open('rb') as stream:
    if hashlib.file_digest(stream, 'sha256').hexdigest() != '61a6097a195987dc0f9d30f50d6fbd591b54741a6be1137c63587e4f734a764e':
        raise ValueError('Expected the BLS 4.0.3 distribution documented in vendor/BLS-NOTICE.txt')
db = sqlite3.connect(source)
codes = ['ENERCC', 'PROT625', 'CHO', 'FAT', 'ENERCJ', 'FIBT', 'FASAT', 'NACL']
source_codes = [*codes, 'NA']
query = ('select component_code,value_numeric,value_text from food_nutrients '
         'where barcode=? and component_code in (' + ','.join('?' for _ in source_codes) + ')')
foods = []
for barcode, de, en in db.execute('select barcode,name_de,name_en from products order by barcode'):
    facts = {code: value if value is not None else trace
             for code,value,trace in db.execute(query, (barcode,*source_codes))}
    # BLS calculates NACL (g) from NA (mg). Some missing or trace sodium values
    # produce a numeric salt placeholder, which must not count as known salt.
    if not isinstance(facts.get('NA'), (int, float)):
        facts['NACL'] = None
    foods.append([barcode,de,en,*[facts.get(code) for code in codes]])
Path('vendor/bls-foods.json').write_text(json.dumps(foods,ensure_ascii=False,separators=(',',':'))+'\n', encoding='utf-8')
