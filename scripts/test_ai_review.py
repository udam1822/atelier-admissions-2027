"""Offline tests. All API requests and source retrieval are mocked."""
import io,json,os,runpy,shutil,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))

class BudgetTests(unittest.TestCase):
 def test_benchmark_reservation_and_execution(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)/'site-project'
   shutil.copytree(ROOT,root,ignore=shutil.ignore_patterns('.git','__pycache__'))
   (root/'ai-ledger.json').write_text('{}')
   import monitor,fetch
   samples=json.loads((root/'ai-benchmark.json').read_text())
   def fake_doc(url):
    return {'text':' '.join(s['quote'] for s in samples if s['url']==url)}
   calls=[]
   def fake_api(req,timeout):
    self.assertEqual(req.full_url,'https://api.openai.com/v1/responses')
    body=json.loads(req.data);content=json.loads(body['input'][1]['content'])
    quote=content['french'];sample=next(s for s in samples if s['quote']==quote)
    calls.append(body['model'])
    result={'relevant':True,'category':sample['expected'],'session':None,'scope':'unknown',
     'audience':'unknown','quote':quote,'translation':'번역 검토 필요','summary':'근거 확인','conflict':False,'issues':[]}
    response={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':json.dumps(result)}]}],
      'usage':{'input_tokens':100,'output_tokens':50}}
    return io.BytesIO(json.dumps(response).encode())
   env={'OPENAI_API_KEY':'test-not-a-real-key','AI_ENABLED':'true','AI_MANUAL':'true',
        'AI_BENCHMARK':'true','GITHUB_RUN_ID':'test','GITHUB_RUN_ATTEMPT':'1'}
   with patch.dict(os.environ,env),patch.object(monitor,'ROOT',root),patch.object(monitor,'STATE',root/'site/data/state.json'),patch.object(fetch,'read_document',fake_doc),patch('urllib.request.urlopen',fake_api):
    for action in ('--plan','--plan','--execute','--execute'):
     with patch.object(sys,'argv',['ai_review.py',action]):
      try:runpy.run_path(str(root/'scripts/ai_review.py'),run_name='__main__')
      except SystemExit as e:self.assertIn(e.code,(None,0))
   self.assertEqual(len(calls),10)
   ledger=json.loads((root/'ai-ledger.json').read_text())
   self.assertAlmostEqual(next(iter(ledger.values()))['reservedUsd'],0.12)
   result=json.loads((root/'site/data/ai-benchmark-results.json').read_text())
   self.assertEqual(len(result['samples']),5)
   self.assertTrue(all(m['categoryCorrect'] and m['literalQuote'] for s in result['samples'] for m in s['models'].values()))

 def test_no_key_means_no_call(self):
  import monitor
  with patch.dict(os.environ,{},clear=True),patch('urllib.request.urlopen',side_effect=AssertionError('network forbidden')),patch.object(sys,'argv',['ai_review.py','--plan']):
   with self.assertRaises(SystemExit) as e:runpy.run_path(str(ROOT/'scripts/ai_review.py'),run_name='__main__')
   self.assertIn(e.exception.code,(None,0))
if __name__=='__main__':unittest.main()
