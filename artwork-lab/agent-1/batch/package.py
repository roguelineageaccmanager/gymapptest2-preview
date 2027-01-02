"""Build a portable private review from the verified gallery. No repository write."""
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED, ZIP_DEFLATED
import json, csv, hashlib, collections
root=Path(__file__).resolve().parent
team=root.parent
def read(name): return json.loads((root/name).read_text('utf8'))
def digest(b): return hashlib.sha256(b).hexdigest()
def sha(p): return digest(p.read_bytes())
def put(name,content): (root/name).write_text(content.strip()+'\n','utf8')
c=read('coverage.json')
s=c['stats']
q=read('quality.json')
checks=read('checks.json')
assert checks['catalog']==q['status']['catalog']==sha(root/'index.html')
assert q['status']['coverage']==sha(root/'coverage.json')
assert not c['unrendered'] and not c['duplicatePairs']
assert len(checks['tested'])==len(c['art'])==q['status']['studies']
assert s['review']==300 and s['scope']==310 and len(checks['checks'])==24 and not checks['errors']
records=c['records']
openrows=[r for r in records if not r['model'] and r['action'] not in ['ALIAS','KEEP']]
reasons=collections.Counter(o['status'] for o in openrows)
assert len(openrows)==s['pending']
provisional=sum(r['status']=='provisional' for r in records)
setup=s['studyKeys']-s['base']
basehold=207-s['base']
setuphold=93-setup
with open(root/'remaining.csv','w',encoding='utf-8-sig',newline='') as out:
    table=csv.writer(out)
    table.writerow(['Exercise ID','Attachment','Position','Reason','Assignment action'])
    for r in openrows: table.writerow([r[k] for k in ['exercise_id','attachment','position','status','action']])
reasontext='\n'.join(f'- {n} · {reason}' for reason,n in reasons.most_common())
units=collections.Counter(o['diameterMm'] for o in q['plates'])
sizeText=', '.join(f'{n} at {d} mm' for d,n in sorted(units.items(),reverse=True))
put('README.md',f"""
# Gym Tracker Preview · Agent 1 artwork

Open **index.html** in a browser. The artwork and controls work offline. Select an exercise, then a setup if available. Use the arrows for the next or previous exercise. Machine reference links need a connection.

## What is included

| Agent 1 review | Illustrated | Remaining |
|---|---:|---:|
| Base entries | {s['base']} / 207 | {basehold} |
| Exact setups | {setup} / 93 | {setuphold} |
| All entries | {s['studyKeys']} / 300 | {s['pending']} |

The illustrated entries span {s['distinctIDs']} exercise IDs and {s['models']} distinct studies. The viewer also includes {s['unboundExamples']} unassigned MG25 and MG30 rail examples. These examples demonstrate the physical handles without filling in missing saved grip positions. The nine protected entries and one historical alias are outside the 300 review entries. All ten remain unchanged. The two Pendulum IDs remain separate even when they share an example.

The package contains {s['files']} transparent WebPs. Each study has 480 px start and finish frames, a 288 px detail and a 160 px full-pose thumbnail shown at 40 CSS pixels. A shared physical illustration can appear under multiple legitimate IDs or a blank and explicit setup. The viewer groups those aliases on the same station. It displays one setup at a time.

## Review limits

These are private visual candidates. {provisional} review entries are provisional station or movement examples. No candidate changes an exercise, grip, workout, training load or installed file. A generic equipment study illustrates the mechanism without claiming an exact manufacturer model. The absence of a verified equivalent leaves the existing Preview result in place. The collision group has {s['collisionStudies']} of 13 new candidates. Width alone never determines hand orientation.

{reasontext}

## Art direction and checks

The full view uses the frozen studyCamera at +65° yaw, +32° elevation and zero roll. The contact view uses +28°, +61° and zero roll. Start, finish and comparable variants share a fit. The saved approved MNAC base retains its original camera. The gallery aligns the previously rendered MG25 single-arm art to the combined MG25 framing with whitespace around the drawing. No original WebP was resampled. Some studies turn the whole station towards its open side. Contact views isolate the relevant contact surfaces and can present a platform or handle in local coordinates.

Near plates, frames or a limb can overlap a hand or the head from this angle, particularly on rows, Smith, prone T-bar and chest presses. Compare the detail before judging the contact. Read the included study notes for model assumptions. The catalog retains exact older Preview paths and their hashes. A full app integration, shared-file consumer review and personal backup replay were outside this private drawing pass.

Loaded discs use a 20 kg visual target. The review lists {sizeText}. Machine clearances and original art are preserved. Diameter alone does not establish mass. Reference dimensions include the [Eleiko 450 mm training disc](https://eleiko.com/en-gb/equipment/plates/weightlifting/3085440-20-eleiko-iwf-weightlifting-training-plate-20-kg) and [Urban 400 mm commercial rubber disc](https://www.gymmart.co.uk/product/urban-20kg-commercial-olympic-rubber-disc-plates/). Storage pegs and selector stacks are separate.

Offline Chrome checked all {len(checks['tested'])} displayed studies at 320 px and 24 combinations of 320, 375, 390 and 430 px across light, Graphite and Glass settings, including clear surfaces and outlines. The gallery uses the Preview cutout function. File checks covered hashes, dimensions, transparency, margins and matching the assignment. Geometry checks vary by family. Numerical checks do not certify every anatomical contact or a manufacturer's exact dimensions.

## Files

- **batch/coverage.csv** lists every tuple with relative art paths and reference links. **batch/remaining.csv** gives the open work by tuple.
- **batch/coverage.json** includes the original paths and SHA-256 values, source revision, exact scope and new candidate files.
- **batch/proof/** contains isolated views and phone screenshots. **batch/checks.json** records viewer checks.
- **batch/quality.json** records frame margins, reviewed plate sizes, group framing and {q['status']['frozen']} frozen source hashes. Per-family manifests contain movement checks and render geometry.
- **camera-prompt.txt** is the shared camera instruction for the other artists.
- **SHA256SUMS** covers every payload file. Private review only.

Preview reference {c['preview']}

Frozen artwork source {c['lab']}
""")
items={}
def include(p,name=None):
    p=Path(p).resolve()
    assert p.is_relative_to(team) and p.is_file(),p
    k=name or p.relative_to(team).as_posix()
    assert not k.startswith('/') and '..' not in k.split('/')
    if k in items: assert items[k]==p
    items[k]=p
for entry in ['README.md','camera-prompt.txt','index.html']:include(root/entry,entry)
for entry in ['coverage.csv','coverage.json','remaining.csv','quality.json','checks.json','agent-1.csv','supplement/manifest.json']:include(root/entry)
for o in checks['proof']:
    assert sha(root/o['path'])==o['sha256']
    include(root/o['path'])
for f,v in c['families'].items():
    assert sha(root/v['manifest'])==v['hash']
    include(root/v['manifest'])
for f in set(c['families']).union(['rows','mg25single','mg30','mnac']):
    for name in ['notes.md','README.md','contacts.json']:
        p=team/f/name
        if p.exists() and f not in ['rows','mnac']:include(p)
for art in c['art']:
    for o in art['files'].values():
        p=(root/o['file']).resolve()
        assert sha(p)==o['sha256']
        include(p)
for k,p in items.items():
    if p.suffix in ['.md','.txt','.html','.csv','.json']:
        b=p.read_bytes().lower()
        assert not any(t in b for t in (b'c:/users/',b'c:\\users',b'file:///c:',b'c:\\\\users')),k
digests={k:sha(p) for k,p in sorted(items.items())}
sums=''.join(v+'  '+k+'\n' for k,v in digests.items())
dest=root/'Agent-1-art-review.zip'
tmp=dest.with_suffix('.partial')
with ZipFile(tmp,'w') as archive:
    for k in sorted(items):
        archive.write(items[k],k,compress_type=ZIP_STORED if k.endswith(('.webp','.png')) else ZIP_DEFLATED,compresslevel=4)
    archive.writestr('SHA256SUMS',sums)
with ZipFile(tmp) as archive:
    assert archive.testzip() is None
    assert len(archive.namelist())==len(set(k.lower() for k in archive.namelist()))==len(digests)+1
    for k,expected in digests.items():assert digest(archive.read(k))==expected,k
    assert sum(k.endswith('.webp') for k in archive.namelist())==s['files']
tmp.replace(dest)
put('Agent-1-art-review.sha256',sha(dest)+'  '+dest.name)
print('Verified',len(items),'payload files',dest.stat().st_size,'bytes',sha(dest))
print(s,provisional,'provisional',units)
