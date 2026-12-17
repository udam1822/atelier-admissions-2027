import json,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import monitor
class MonitoringTest(unittest.TestCase):
 def test_explicit_dates(self):
  self.assertEqual(monitor.dated_event('Du 9 au 16 avril 2027'),{'date':'2027-04-09','endDate':'2027-04-16'})
  self.assertEqual(monitor.dated_event('avant le 1er avril 2027'),{'date':'2027-04-01','dateQualifier':'before'})
  self.assertEqual(monitor.dated_event('le 31 février 2027'),{})
  self.assertEqual(monitor.dated_event('le 16 avril'),{})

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
