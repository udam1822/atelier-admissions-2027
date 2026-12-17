import json,os,re
from pathlib import Path
repo=os.environ.get('REPOSITORY','')
if repo and not re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+',repo):raise ValueError('Invalid repository')
site=Path(__file__).resolve().parents[1]/'site'
(site/'data/config.json').write_text(json.dumps({'repository':repo}))
(site/'.nojekyll').touch()
