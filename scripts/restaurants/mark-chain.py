"""Sets a chain's status in data/restaurants/chains.json. Run with python -I:
python -I scripts/restaurants/mark-chain.py <slug> official <source_url> <method> "<spot 1>|<spot 2>|..." ["notes"]
python -I scripts/restaurants/mark-chain.py <slug> unavailable "<notes>"
"""
import json, sys, datetime
path = 'data/restaurants/chains.json'
chains = json.load(open(path, encoding='utf-8'))
slug, status = sys.argv[1], sys.argv[2]
c = next(x for x in chains if x['slug'] == slug)
c['status'] = status
for k in ('source_url', 'retrieved', 'method', 'spot_checked', 'notes'):
    c.pop(k, None)
if status == 'official':
    c['source_url'] = sys.argv[3]
    c['retrieved'] = datetime.date.today().isoformat()
    c['method'] = sys.argv[4]
    c['spot_checked'] = sys.argv[5].split('|')
    if len(sys.argv) > 6:
        c['notes'] = sys.argv[6]
else:
    c['notes'] = sys.argv[3]
json.dump(chains, open(path, 'w', encoding='utf-8', newline='\n'), indent=2, ensure_ascii=False)
open(path, 'a', encoding='utf-8', newline='\n').write('\n')
