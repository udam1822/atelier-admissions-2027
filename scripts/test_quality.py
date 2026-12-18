import unittest
import quality

class QualityTest(unittest.TestCase):
 def test_dates_and_numbers(self):
  record={'fr':'Du 9 au 16 avril 2027','ko':'2027년 04월 09일부터 16일까지','date':'2027-04-09','endDate':'2027-04-16'}
  self.assertTrue(quality.date_supported(record))
  self.assertFalse(quality.inspect(record)['blocked'])
  record['endDate']='2027-04-17'
  self.assertFalse(quality.date_supported(record))
 def test_unrelated_and_wrong_scope(self):
  record={'schoolId':'a','fr':'Concours admission 2027','ko':'박근혜','session':2027}
  result=quality.inspect(record,{'schoolId':'b','url':'https://example.org/post-diplome/'})
  self.assertTrue(result['blocked'])
  self.assertTrue({'unrelated_name','school_mismatch','non_first_year'}.issubset(result['flags']))
 def test_source_matching(self):
  self.assertTrue(quality.matches('Admission le 12 mai 2027','Admission le 12 mai 2027 à Paris'))
  self.assertFalse(quality.matches('Admission le 12 mai 2027','Admission le 13 mai 2027'))

if __name__=='__main__':unittest.main()
