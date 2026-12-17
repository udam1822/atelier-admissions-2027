"""Isolated, bounded PDF text extraction from stdin."""
import io,json,sys
try:
 import resource
 resource.setrlimit(resource.RLIMIT_CPU,(45,45))
 if sys.platform.startswith('linux'):
  resource.setrlimit(resource.RLIMIT_AS,(768*1024*1024,768*1024*1024))
except (ImportError,ValueError,OSError):pass
from pypdf import PdfReader
raw=sys.stdin.buffer.read(8_000_001)
if len(raw)>8_000_000:raise ValueError('PDF size limit')
reader=PdfReader(io.BytesIO(raw))
pages=[];total=0
for i,p in enumerate(reader.pages):
 if i>=150:break
 text=' '.join((p.extract_text() or '').split())
 total+=len(text)
 if total>500000:break
 pages.append({'page':i+1,'text':text})
print(json.dumps(pages,ensure_ascii=False))
