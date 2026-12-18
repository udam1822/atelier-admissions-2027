"""Conservative checks for provenance and translation anomalies. Original data is never discarded."""
import re,unicodedata
from collections import Counter

def compact(s):
 s=unicodedata.normalize('NFKD',str(s or '')).casefold()
 return ''.join(c for c in s if c.isalnum() and not unicodedata.combining(c))

def matches(quote,text):
 q=compact(quote);t=compact(text)
 if len(q)<10:return False
 if q in t:return True
 parts=[compact(x) for x in re.split(r'\.\.\.|…',str(quote)) if len(compact(x))>=12]
 return len(parts)>1 and all(p in t for p in parts)

MONTHS=('janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre')
def numbers(text):
 text=unicodedata.normalize('NFKD',str(text or '')).casefold()
 text=''.join(c for c in text if not unicodedata.combining(c))
 text=re.sub(r'(?<=\d)(?:er|e|ème)\b','',text)
 result={str(int(x)) for x in re.findall(r'\d+',text)}
 for i,month in enumerate(MONTHS,1):
  normalized=''.join(c for c in unicodedata.normalize('NFKD',month) if not unicodedata.combining(c))
  if re.search(r'\b'+normalized+r'\b',text):result.add(str(i))
 return result

def date_supported(record):
 fr=(record.get('fr') or record.get('quote') or '').casefold()
 dates=[record.get(k) for k in ('date','startDate','endDate') if record.get(k)]
 if not dates:return False
 normalized=unicodedata.normalize('NFKD',fr)
 normalized=''.join(c for c in normalized if not unicodedata.combining(c))
 months=[''.join(c for c in unicodedata.normalize('NFKD',m) if not unicodedata.combining(c)) for m in MONTHS]
 pattern=r'\b(\d{1,2})(?:er)?(?:\s*(?:et|au|à|,)\s*(?:le\s+)?(\d{1,2})(?:er)?)?\s+('+'|'.join(months)+r')\b'
 pairs=set()
 for match in re.finditer(pattern,normalized):
  month=months.index(match.group(3))+1
  for day in match.group(1,2):
   if day:pairs.add((int(day),month))
 years=set(re.findall(r'\b20\d{2}\b',normalized))
 for date in dates:
  if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',date):return False
  year,month,day=date.split('-')
  if date not in fr and ((int(day),int(month)) not in pairs or year not in years):return False
 return True

def inspect(record,source=None,source_result=None):
 fr=record.get('fr') or record.get('quote') or ''
 ko=record.get('ko') or ''
 flags=[]
 if record.get('method')=='official_api' and record.get('category')=='교육과정':flags.append('program_label_only')
 if ko:
  for name in ('박근혜','문재인','윤석열','이명박','김대중','노무현'):
   if name in ko and compact(name) not in compact(fr):flags.append('unrelated_name');break
  words=re.findall(r'[가-힣]{2,}',ko)
  if any(n>=3 for n in Counter(words).values()) and len(words)>=4:flags.append('repeated_translation')
  if re.search(r'[\u0400-\u04ff\u4e00-\u9fff]',ko):flags.append('mixed_script_translation')
  a=numbers(fr);b=numbers(ko)
  if a and b-a:flags.append('added_numbers')
  if a-b:flags.append('missing_numbers')
 if source and source.get('schoolId') and record.get('schoolId') and source['schoolId']!=record['schoolId']:flags.append('school_mismatch')
 if source and re.search(r'post[-_ ]?dipl[oô]me|post[-_ ]?master|doctorat|/master(?:/|[-_])',source.get('url',''),re.I):flags.append('non_first_year')
 year=record.get('session')
 explicit=re.search(r'\b(202[0-9])\s*[/–-]\s*(?:20)?(2[0-9])\b',fr)
 if explicit and str(year).isdigit() and int(year)!=int(explicit.group(1)):flags.append('year_mismatch')
 if source_result and source_result.get('state')=='not_found':flags.append('source_not_matched')
 if source_result and source_result.get('state')=='unavailable':flags.append('source_unavailable')
 blocking={'non_first_year','program_label_only','unrelated_name','repeated_translation','mixed_script_translation','school_mismatch','year_mismatch','source_not_matched','added_numbers','missing_numbers'}
 if date_supported(record):blocking.discard('missing_numbers')
 return {'flags':sorted(set(flags)),'blocked':bool(set(flags)&blocking),
         'state':'needs_review' if flags or not source_result or source_result.get('state')!='matched' else 'source_matched',
         'sourceCheck':source_result or {'state':'not_checked'}}
