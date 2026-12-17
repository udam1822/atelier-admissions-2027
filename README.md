# Atelier Admissions 2027

[공유 웹사이트](https://udam1822.github.io/atelier-admissions-2027/) · [사진이 포함된 사용자 설명서](USER-GUIDE.md)

사이트의 **사용 방법** 메뉴에서도 설명서를 볼 수 있습니다. 방문자는 로그인 없이 조회합니다. 관리자 변경은 저장소 쓰기 권한과 GitHub Actions를 사용합니다.

## 무료 운영

공개 저장소의 GitHub Pages와 표준 GitHub Actions 실행기를 사용합니다. 기본 예약은 UTC 00:17입니다. GitHub 일정은 지연되거나 중단될 수 있습니다. 관리자 안내에서 수집 실행 화면을 열고 mode를 schedule-settings 또는 school-settings로 선택해 간격과 학교별 수집을 설정할 수 있습니다. 전체 및 학교별 수집은 mode all에서 실행합니다.

번역은 실행 중 내려받은 M2M100 모델을 CPU에서 사용합니다. 유료 API 키가 필요 없습니다. 신규 검토 후보만 제한된 수량으로 번역합니다. 모델 다운로드 실패 시 원문이 남습니다. 분류는 키워드 기반이며 날짜와 번역은 검토가 필요합니다.

GitHub의 무료 사용 정책과 한도는 변경될 수 있습니다. 계정의 Billing에서 예산 및 사용 중지 옵션을 확인하세요. 이 프로젝트는 유료 실행기와 외부 유료 API를 사용하지 않습니다.

## 구성

- site/ 에 정적 화면과 공개 데이터가 있습니다.
- scripts/ 에 수집, 변경 감지, 검토, 번역과 설정 처리가 있습니다.
- .github/workflows/ 에 예약 수집, 배포, 관리자 양식 처리 워크플로가 있습니다.
- chrome-extension/ 은 개인용 Chrome 확장입니다.
- manual-files/ 에 개인정보가 없는 공개 파일만 올리세요. Git 이력에 남을 수 있습니다.

## 제한

사이트는 상시 서버가 없는 정적 Pages입니다. 관리자 양식은 GitHub 이슈로 제출하며 쓰기 권한을 확인한 후 반영합니다. 신규 자료는 검토 후보로 저장되며 승인된 정보는 자동 수집이 덮어쓰지 않습니다.

수집은 robots.txt와 접근 제한을 존중합니다. 일부 URL은 차단되거나 시간 제한으로 다음 실행에 확인됩니다. PDF의 텍스트 변경을 비교합니다. 스캔 이미지와 복잡한 동적 페이지는 수동 확인이 필요할 수 있습니다. 자동 분류와 삭제 감지는 완전하지 않습니다. 지도에는 공개 좌표, 주소 변환 결과 및 재확인이 필요한 과거 주소가 섞여 있으며 출처를 표시합니다.

## 복제 배포

저장소 Settings → Pages → Source에서 GitHub Actions를 선택하고 Actions 쓰기 권한을 확인하세요. Actions → Collect and publish → Run workflow에서 all을 실행합니다. 배포 후 Pages 주소를 공유하세요. 저장소가 비공개이면 워크플로가 중단됩니다.

## 로컬 확인

~~~sh
python3 -m http.server 8001 --directory site
python3 scripts/test_monitor.py
~~~

브라우저에서 http://localhost:8001 을 엽니다. 수집 실행에는 requirements.txt가 필요하며 데이터 파일이 변경됩니다.
