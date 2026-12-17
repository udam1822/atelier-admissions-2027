# Atelier Admissions 2027 · 무료 GitHub Pages 운영판

공개 학교 정보는 GitHub Pages에 배포하고 GitHub Actions의 표준 Linux 실행기에서 하루 한 번 수집합니다. 별도 서버와 유료 API는 사용하지 않습니다. 학교 45곳과 기존 입시정보, 출처, 검토 후보, 변경 이력을 공개용 JSON으로 옮겼습니다. 이전 서버와 SQLite 원본은 별도 로컬 백업에 남아 있습니다.

## 최초 배포

GitHub Free의 **공개 저장소**를 사용합니다. 공개 저장소의 표준 GitHub 호스팅 실행기는 무료입니다. Pages는 가입 없이 열립니다. 공개 자료와 코드만 올라가는지 확인하세요. 원본 DB와 비밀번호, 모델 파일은 이 폴더에 포함하지 않았습니다.

1. GitHub에 로그인합니다. 이 폴더 자체를 저장소 루트로 사용합니다. 숨김 폴더 `.github`도 반드시 포함해야 합니다.
2. 압축 파일을 사용한다면 먼저 압축을 풀고 해당 폴더에서 `git init -b main`, `git add .`, `git commit -m "Initial release"`를 실행합니다. 이미 Git 저장소가 있는 작업 폴더에서는 생략합니다.

   GitHub CLI가 있다면 이 폴더에서 다음 명령을 실행합니다. CLI가 없으면 [공식 설치 안내](https://cli.github.com/)를 참고하세요. 로그인은 브라우저에서 직접 진행합니다.

   ~~~sh
   gh auth login
   gh repo create atelier-admissions-2027 --public --source . --remote origin --push
   ~~~

   저장소 이름은 원하는 이름으로 바꿀 수 있습니다. 이미 같은 이름의 저장소가 있다면 새 이름을 사용하세요. 기존 저장소를 덮어쓰지 마세요.
3. 저장소의 Settings → Pages → Build and deployment → Source를 **GitHub Actions**로 선택합니다.
4. Settings → Actions → General에서 Actions가 허용되어 있는지 확인합니다. Workflow permissions에서 쓰기 권한을 허용하세요. 브랜치 보호를 사용한다면 Actions 봇의 데이터 커밋 정책도 확인하세요. 이 워크플로는 데이터 파일에만 커밋합니다.
5. Actions → Collect and publish → Run workflow에서 all을 선택합니다. 성공 후 Settings → Pages에 표시되는 주소가 공유 링크입니다. 배포 환경 승인이 설정되어 있으면 승인해야 합니다.
6. Actions의 실행 로그에서 Collect public sources, Translate, Deploy 결과를 확인합니다. 다음 날 대시보드의 마지막 실행 시간과 성공·실패 건수를 확인하세요.

## 운영

- 기본 일정은 매일 UTC 00:17, 한국 시간 09:17입니다. `.github/workflows/publish.yml`의 cron을 바꾸면 됩니다. GitHub 실행은 지연되거나 누락될 수 있습니다. 공개 저장소에서 60일간 활동이 없으면 예약 실행이 중단될 수 있습니다.
- `settings.json`에서 disabledSchools에 학교 ID를, disabledSourceIds에 출처 ID를 넣어 수집을 끌 수 있습니다. crawlMinutes는 5~90분, translationLimit은 실행당 0~100건입니다. 제한에 걸린 세부 페이지는 다음 실행에서 오래 확인하지 않은 순서로 재시도합니다. 홈페이지와 Parcoursup은 우선 확인합니다.
- 새로운 공식 학교는 newSchools에 id, officialName, acronym, koreanName, city, homepage를 입력합니다. cityKo와 qualifier도 권장합니다. sources에는 schoolId, url, title로 같은 공식 도메인의 입학 페이지를 추가할 수 있습니다. 코드가 설정을 검증합니다.
- GitHub 인증을 통해 Actions에서 전체 수집을 수동 실행할 수 있습니다. 웹사이트 자체에는 로그인이나 쓰기 API가 없습니다. 학교별 수동 확인은 설정에서 다른 학교를 비활성화하고 실행하거나 공식 페이지를 직접 확인해 등록합니다.
- 대시보드에 표시되는 변경은 검토 후보입니다. 프랑스어 문장과 숫자, 학년도를 직접 대조하세요. 검토가 끝난 후보는 `reviews.json`에 다음 형식으로 추가하고 커밋합니다. 후보 ID는 `site/data/state.json`에서 확인합니다. 기존 정보 수정은 같은 학교의 factId를 추가합니다. 서로 다른 검토에는 고유 id를 사용하세요.

   ~~~json
   [{"id":"review-001","candidateId":"후보_ID","session":2027,"category":"지원 마감","ko":"원문을 확인한 한국어 번역","approved":true}]
   ~~~

   date를 추가한다면 YYYY-MM-DD 형식입니다. 승인 시 기존 값과 변경 이력을 보존합니다. 과거 연도는 과거 자료로 표시합니다.

## 수동 확인과 크롬 확장

1. 공개 페이지를 직접 확인합니다. 인증 우회나 비공개 페이지 수집은 하지 마세요.
2. `manual.json` 배열에 schoolId, url, text, publicConfirmed 값이 true인 항목을 추가합니다. 파일을 사용하는 경우 text 대신 file에 `manual-files` 아래 파일명을 넣습니다. PDF, HTML, PNG, JPG를 지원합니다. 스캔 이미지 OCR은 Actions에서 설치하는 프랑스어 Tesseract를 사용합니다.
3. URL은 해당 학교 공식 HTTPS 주소 또는 Parcoursup 주소만 허용합니다. 개인정보, 지원자 정보, 비밀번호, 쿠키가 없는 공개 자료만 등록하세요. 공개 저장소에 커밋한 파일은 Git 이력에 남을 수 있습니다.
4. Chrome의 chrome://extensions에서 개발자 모드를 켜고 압축해제된 확장 프로그램 로드로 `chrome-extension` 폴더를 선택합니다. 공식 페이지에서 확장을 열어 본문 또는 선택한 텍스트를 미리 확인하고 개인정보가 없음을 체크합니다. JSON을 다운로드한 뒤 내용을 `manual.json` 배열에 합쳐 GitHub에 커밋합니다. 확장은 서버에 직접 전송하지 않습니다.
5. push 시 수동 자료가 검토 후보로 반영됩니다. 번역은 다음 전체 수집 실행에서 처리됩니다. 급하면 Actions에서 all을 실행하세요.

## 번역과 비용

M2M100 MIT 모델을 Actions 실행 중 내려받아 CPU에서 번역합니다. 모델은 약 1.94GB이며 저장소에 커밋하지 않습니다. API 키가 필요 없습니다. 실행마다 다운로드하므로 시간이 걸리고 다운로드 실패 시 원문만 남습니다. 분류는 프랑스어 키워드 규칙을 사용하며 학년도는 명시된 경우에만 추출합니다. 번역 오류와 조건 누락 가능성이 있어 자동 확정하지 않습니다.

공개 저장소와 표준 ubuntu-latest 실행기만 사용하도록 구성했습니다. 비공개 저장소에서는 작업을 실행하지 않습니다. 유료 실행기, 유료 API, 캐시 및 외부 호스팅을 사용하지 않습니다. GitHub 정책과 계정 설정에 따라 비용이 달라질 수 있습니다. 계정의 Settings → Billing → Budgets and alerts에서 Actions 예산을 0으로 설정하고 가능하면 Stop usage when budget limit is reached를 선택하세요. 알림만 설정하면 과금을 막지 못합니다. 다른 유료 제품은 별도로 확인하세요.

## 제한

- Pages는 정적 사이트입니다. 기존 서버 로그인, 실시간 업로드, Visualping 웹훅, 브라우저 확장 직접 전송, 실시간 관리자 버튼은 GitHub 인증 기반의 파일 편집과 Actions 실행으로 대체했습니다. 기존 기능은 로컬 원본에 보존했습니다.
- robots.txt와 HTTP 접근 제한을 존중합니다. 403, 로그인, 스캔 PDF와 일부 자바스크립트 전용 페이지는 자동 수집이 실패할 수 있습니다. 본문이 짧은 공개 페이지는 Playwright로 렌더링을 시도하며 실행당 최대 20곳으로 제한합니다. 이 경우 접근 불가로 표시하고 관리자 안내에 수동 확인 대상을 보여 줍니다. 자동 제한 우회는 하지 않습니다.
- PDF는 텍스트와 입시 관련 문장 변화를 비교합니다. 같은 URL의 PDF도 본문이 바뀌면 감지합니다. 새 PDF 원본은 저장소에 복제하지 않으며 공식 링크로 연결합니다. 디자인만 바뀐 경우에는 알리지 않습니다. 키워드 탐색과 변경 분류는 완전하지 않으며 삭제 감지도 기존 후보와 연결되는 문장에 한정됩니다.
- 공식 API의 2026과 2027 자료를 구분합니다. 2026 자료는 2027 정보로 표시하지 않습니다. 수집 실패를 미공개로 간주하지 않습니다.
- 매일 모든 세부 URL을 확인한다는 보장은 없습니다. 실행 시간 제한과 사이트 접근 정책에 따라 다음 날로 미뤄질 수 있습니다. GitHub Pages는 게시 크기 1GB, 월 대역폭 소프트 한도 100GB 등이 적용됩니다.
- 공립 학교 전체 목록과 URL은 지속적인 검토가 필요합니다. 새 페이지는 같은 학교 도메인에서 입학 관련 링크를 제한적으로 탐색합니다.

## 로컬 확인

~~~sh
python3 -m http.server 8001 --directory site
python3 scripts/test_monitor.py
~~~

브라우저에서 http://localhost:8001 을 엽니다. 실제 수집 테스트는 Python 3.11과 requirements.txt 설치 후 `python3 scripts/monitor.py --minutes 75`로 실행할 수 있습니다. 이 명령은 로컬 공개 데이터 파일을 수정합니다.

## 공식 안내

- https://docs.github.com/en/actions/concepts/billing-and-usage
- https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- https://docs.github.com/en/billing/how-tos/set-up-budgets
- https://huggingface.co/facebook/m2m100_418M
