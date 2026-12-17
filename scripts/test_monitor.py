import json,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import monitor
class MonitoringTest(unittest.TestCase):
 def test_changes_and_dedup(self):
  with tempfile.TemporaryDirectory() as td:
   root=Path(td);state=root/'state.json';base=root/'base.json'
   state.write_text(json.dumps({'schools':[{'id':'test','officialName':'Test'}],
    'sources':[{'id':'s','schoolId':'test','url':'https://example.org/admission.pdf','kind':'pdf','enabled':True}],
    'facts':[],'candidates':[],'checks':{},'history':[]}))
   texts=['Concours admission le 12 mai 2027','Concours admission le 13 mai 2027','Concours admission le 13 mai 2027']
   def doc(_):return {'text':texts.pop(0),'hash':'different','pages':[],'links':[]}
   with patch.object(monitor,'STATE',state),patch.object(monitor,'BASE',base),patch.object(monitor,'read',doc),patch.object(sys,'argv',['test','--no-api']):
    monitor.main();monitor.main();monitor.main()
   result=json.loads(state.read_text())
   self.assertEqual([c['change'] for c in result['candidates']],['new','changed','removed'])
   self.assertEqual(len(result['history']),3)
if __name__=='__main__':unittest.main()
