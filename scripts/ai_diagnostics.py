"""Check credentials and model visibility with GET only. No inference requests."""
import datetime,json,os,urllib.request,urllib.error
from pathlib import Path
root=Path(__file__).resolve().parents[1]
key=os.environ.get('OPENAI_API_KEY','')
cfg=json.loads((root/'ai-settings.json').read_text())
results={}
for model in (cfg['analysisModel'],cfg['verificationModel']):
 if not key:
  results[model]={'state':'secret_missing'}
  continue
 req=urllib.request.Request('https://api.openai.com/v1/models/'+model,
   headers={'Authorization':'Bearer '+key})
 try:
  with urllib.request.urlopen(req,timeout=30) as response:
   data=json.load(response)
   results[model]={'state':'available' if data.get('id')==model else 'unexpected_response','http':response.status}
 except urllib.error.HTTPError as e:
  code=''
  try:
   candidate=json.load(e).get('error',{}).get('code','')
   if isinstance(candidate,str) and candidate.replace('_','').isalnum() and len(candidate)<80:code=candidate
  except Exception:pass
  results[model]={'state':'http_error','http':e.code,'code':code}
 except Exception as e:results[model]={'state':'connection_error','type':type(e).__name__}
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'models':results,'inferencePerformed':False}
(root/'site/data/ai-diagnostics.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out))
