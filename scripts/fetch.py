"""Public-source fetching, extracted from the original collector."""
import datetime as dt, hashlib, io, ipaddress, re, socket, time, zipfile
import urllib.request, urllib.parse, urllib.error, urllib.robotparser
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
UA = "AtelierAdmissions/1.0 (public admissions research)"
KEYWORDS = re.compile(r"admission|candidat|concours|inscription|parcoursup|entrée|entree|recrutement|portfolio|dossier|épreuve|epreuve|entretien|tarif|frais|bourse|delf|tcf|diplôme|diplome|international|2027", re.I)
_robots = {}
_last = {}
def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.title = False
        self.title_parts = []
        self.parts = []
        self.links = []
        self.anchor = None
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "a" and a.get("href"):
            self.anchor = [a["href"], ""]
        if tag in ("script","style","nav","header","footer","noscript","svg"):
            self.skip += 1
        if tag == "title": self.title = True
        if self.skip: return
        if tag in ("p","li","h1","h2","h3","h4","div","br","tr","section"):
            self.parts.append("\n")
    def handle_endtag(self, tag):
        if tag == "a" and self.anchor:
            self.links.append(self.anchor)
            self.anchor = None
        if tag in ("script","style","nav","header","footer","noscript","svg"):
            self.skip = max(0,self.skip-1)
            return
        if tag == "title": self.title = False
        if self.skip: return
        if tag in ("p","li","h1","h2","h3","tr","section"): self.parts.append("\n")
    def handle_data(self, data):
        if self.title: self.title_parts.append(data)
        if self.anchor: self.anchor[1] += data
        if self.skip or self.title: return
        self.parts.append(data)


def clean(text):
    return "\n".join(re.sub(r"\s+"," ",x).strip() for x in text.splitlines() if x.strip())


def validate_url(url, allowed_host=None):
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ("https","http") or not p.hostname or p.username or p.password or p.port not in (None,80,443):
        raise ValueError("공개 HTTP(S) URL만 허용됩니다")
    host = p.hostname.lower()
    if allowed_host and not same_site(host, allowed_host):
        raise ValueError("등록된 기관 도메인 밖으로 이동했습니다")
    for item in socket.getaddrinfo(host, p.port or (443 if p.scheme=="https" else 80), type=socket.SOCK_STREAM):
        if not ipaddress.ip_address(item[4][0]).is_global:
            raise ValueError("사설 또는 로컬 주소는 허용되지 않습니다")
    return host


def same_site(a,b):
    a,b = a.lower().removeprefix("www."), b.lower().removeprefix("www.")
    return a == b or a.endswith("."+b) or b.endswith("."+a)


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, host): self.host = host
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        validate_url(newurl, self.host)
        return super().redirect_request(req,fp,code,msg,headers,newurl)


def request_bytes(url, host, max_bytes=8_000_000):
    url=urllib.parse.quote(url,safe=":/?&=%+@,;!$'()*~-._")
    validate_url(url, host)
    h = urllib.parse.urlsplit(url).hostname
    delay = max(0, 2 - (time.monotonic() - _last.get(h,0)))
    if delay: time.sleep(delay)
    opener = urllib.request.build_opener(SafeRedirect(host))
    req = urllib.request.Request(url, headers={"User-Agent":UA,"Accept":"text/html,application/pdf,*/*"})
    _last[h] = time.monotonic()
    with opener.open(req, timeout=20) as res:
        body = res.read(max_bytes+1)
        if len(body)>max_bytes: raise ValueError("문서 크기 제한 초과")
        return body, res.headers.get_content_type(), res.geturl(), res.headers.get_content_charset() or "utf-8"


def robots_allowed(url, host):
    p = urllib.parse.urlsplit(url)
    root = urllib.parse.urlunsplit((p.scheme,p.netloc,"/robots.txt","",""))
    if root not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            body,_,_,_ = request_bytes(root,host,500_000)
            rp.parse(body.decode("utf-8","replace").splitlines())
        except urllib.error.HTTPError as e:
            if e.code == 404: rp.parse([])
            else: rp.disallow_all = True
        except Exception:
            rp.disallow_all = True
        _robots[root] = rp
    return _robots[root].can_fetch(UA,url), _robots[root].crawl_delay(UA) or 0


def read_document(url):
    host = validate_url(url)
    allowed, delay = robots_allowed(url,host)
    if not allowed: raise PermissionError("robots.txt에서 자동 접근을 허용하지 않거나 정책을 확인할 수 없습니다")
    if delay:
        remaining = delay - (time.monotonic()-_last.get(host,0))
        if remaining > 0: time.sleep(min(remaining,120))
        if remaining > 120: raise PermissionError("사이트 요청 간격이 120초를 초과하여 수동 확인이 필요합니다")
    body, mime, final, charset = request_bytes(url,host)
    pages, links, title = [], [], ""
    binary = None
    if body.startswith(b"%PDF") or mime == "application/pdf":
        binary = body
        import subprocess, json, sys
        try:
            result=subprocess.run([sys.executable,str(Path(__file__).with_name('pdf_extract.py'))],
              input=body,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=60,check=True)
        except (subprocess.TimeoutExpired,subprocess.CalledProcessError):
            raise ValueError("PDF 분석 시간 또는 크기 제한 · 수동 확인 필요")
        pages=json.loads(result.stdout)
        text="\n".join(p["text"] for p in pages)
        title = Path(urllib.parse.urlsplit(final).path).name
    elif urllib.parse.urlsplit(final).path.lower().endswith(".docx"):
        binary=body
        mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        with zipfile.ZipFile(io.BytesIO(body)) as archive:
            info=archive.getinfo("word/document.xml")
            if info.file_size>12_000_000: raise ValueError("첨부 문서 크기 제한 초과")
            root=ET.fromstring(archive.read(info))
        ns={"w":"http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        text=clean("\n".join("".join(t.text or "" for t in p.findall(".//w:t",ns))
                              for p in root.findall(".//w:p",ns)))
        title=Path(urllib.parse.urlsplit(final).path).name
    elif mime in ("text/html","application/xhtml+xml","text/plain"):
        parser = PageParser()
        parser.feed(body.decode(charset,"replace"))
        text = clean("".join(parser.parts))
        title = clean("".join(parser.title_parts)) or final
        for href, label in parser.links:
            target = urllib.parse.urldefrag(urllib.parse.urljoin(final,href))[0]
            if urllib.parse.urlsplit(target).scheme in ("https","http"):
                links.append({"url":target,"label":clean(label)})
    else:
        raise ValueError("지원하지 않는 문서 형식 " + mime)
    if not text.strip(): raise ValueError("텍스트가 없습니다. 스캔 PDF는 OCR 수동 확인이 필요합니다")
    return {"text":text,"pages":pages,"links":links,"title":title,"final":final,
            "hash":hashlib.sha256(binary if binary is not None else text.encode()).hexdigest(),"mime":mime,"binary":binary}


def relevant(text):
    lines = [line for line in text.splitlines() if KEYWORDS.search(line)]
    return "\n".join(dict.fromkeys(lines))


def classify(line):
    pairs = [("bourse|boursier","장학금"),("logement|hébergement","주거 지원"),
      ("français|francais|delf|dal[f]|\btcf\b","프랑스어"),("portfolio|dossier artistique","포트폴리오"),
      ("épreuve écrite|epreuve ecrite|examen écrit|\bécrit","필기 시험"),
      ("épreuve pratique|épreuve plastique|expression plastique|pratique artistique","실기 시험"),
      ("entretien|oral|jury","면접"),("frais de scolarité|droits d.inscription|tarif de scolarité","등록금"),
      ("frais|tarif|euros|€","지원 비용"),("résultats|admission définitive|liste des admis","합격 발표"),
      ("ouverture des inscriptions|début des inscriptions|formulez vos vœux","지원 시작"),
      ("deadline|date limite|clôture|avant le|dernier jour","지원 마감"),
      ("candidats étrangers|étudiants étrangers|international","외국인 지원"),
      ("diplôme|baccalauréat|éligib","학력 조건"),("document|pièce|dossier","제출 서류"),
      (r"\d{1,2}.+(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)","전형 일정")]
    return next((label for pattern,label in pairs if re.search(pattern,line,re.I)), "기타")


def browser_document(url):
    """Render a public, robots-allowed page with minimal browser requests."""
    from playwright.sync_api import sync_playwright
    import os
    host=validate_url(url)
    allowed,_=robots_allowed(url,host)
    if not allowed:raise PermissionError('robots.txt 자동 접근 제한')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('PLAYWRIGHT_EXECUTABLE_PATH') or None)
        page=browser.new_page(user_agent=UA,service_workers='block')
        count=[0]
        def route_request(route):
            try:
                target=route.request.url
                if target.startswith(('data:','blob:')):return route.continue_()
                if route.request.resource_type in ('image','font','media','stylesheet','websocket'):return route.abort()
                count[0]+=1
                if count[0]>25:return route.abort()
                validate_url(target,host)
                ok,_=robots_allowed(target,host)
                if not ok:return route.abort()
                time.sleep(2)
                route.continue_()
            except Exception:route.abort()
        page.route('**/*',route_request)
        response=page.goto(url,wait_until='domcontentloaded',timeout=45000)
        if response and response.status>=400:raise PermissionError('브라우저 접근 거부 HTTP '+str(response.status))
        page.wait_for_timeout(1500)
        html=page.content();final=page.url
        browser.close()
    parser=PageParser();parser.feed(html)
    text=clean(''.join(parser.parts))
    if not text:raise ValueError('브라우저에서도 텍스트를 찾지 못했습니다')
    links=[{'url':urllib.parse.urljoin(final,h),'label':clean(l)} for h,l in parser.links]
    return {'text':text,'pages':[],'links':links,'title':clean(''.join(parser.title_parts)) or final,
      'final':final,'hash':hashlib.sha256(text.encode()).hexdigest(),'mime':'text/html','binary':None}
