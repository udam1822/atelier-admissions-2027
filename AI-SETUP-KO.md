# AI 분석 설정 안내

기본값은 꺼짐입니다. API 키가 없어도 기존 수집, 무료 번역, 조회가 계속됩니다. 아래 설정을 완료해도 실제 유료 실행 전 비용을 확인하고 별도 승인을 받으세요.

## 예상 비용

공식 가격표의 표준 텍스트 단가를 기준으로 계산했습니다. 가격은 바뀔 수 있습니다.

| 모델 | 입력 / 100만 토큰 | 출력 / 100만 토큰 | 용도 |
| --- | --- | --- | --- |
| gpt-6-luna | $0.10 | $0.50 | 분류 및 번역 초안 |
| gpt-6.1-terra | $1.00 | $5.00 | 중요 정보 근거 재검토 |

각 모델에 입력 2,000, 출력 500토큰을 사용한다고 가정하면 두 모델 합계는 자료 1건당 약 $0.00495입니다. 5건은 약 $0.02475로, 1달러 1,500원 가정 시 약 37원입니다. 이 수치는 실제 사용량 측정값이 아닙니다. 벤치마크는 같은 5개 공식 발췌문을 두 모델에 각각 전송합니다. 건당 $0.024를 사전 예약하므로 5건 최대 예약액은 $0.12, 같은 환율로 약 180원입니다. 출처를 다시 확인하지 못하면 API를 호출하지 않습니다.

월 내부 예약 한도는 $2.50입니다. 같은 환율로 약 3,750원이며 5,000원 목표에 여유를 둡니다. 재시도 시에도 중복 호출을 막고 실패한 예약을 환급하지 않습니다. 환율, 세금, 가격 변동과 다른 프로젝트 사용량 때문에 실제 청구액을 보장할 수 없습니다. 공급자 결제 내역도 확인하세요.

## 승인 후 설정

1. [OpenAI API 플랫폼](https://platform.openai.com/)에 로그인합니다. ChatGPT 구독과 API 결제는 별도입니다.
2. Billing 화면에서 결제 조건과 최소 충전액을 확인합니다. 결제를 원할 때만 결제 수단을 등록하고 자동 충전은 꺼 둡니다. 결제 전 금액을 확인하세요.
3. 이 사이트 전용 프로젝트를 만들고 해당 프로젝트의 API 키를 발급합니다. 사용 한도와 알림을 설정할 수 있다면 함께 설정합니다.
4. GitHub 저장소의 Settings → Secrets and variables → Actions → New repository secret에서 이름을 OPENAI_API_KEY로 지정하고 키를 저장합니다. 키를 코드나 채팅에 붙여 넣지 마세요.
5. 실제 분석 승인을 받은 뒤 같은 화면의 Variables에서 AI_ANALYSIS_ENABLED를 true로 설정합니다.
6. Actions → Collect and publish → Run workflow에서 ai-benchmark를 선택하면 5개 발췌문 비교를 실행합니다. 결과는 site/data/ai-benchmark-results.json에 저장됩니다. 모델별 분류와 인용 일치 여부는 자동 측정하며 번역의 자연스러움은 사람이 검토해야 합니다.
7. 기존 자료 분석은 ai-review를 선택합니다. 기본적으로 신규 자료만 대상으로 합니다. ai_backlog를 켜면 기존 자료도 포함하므로 추가 비용 승인을 먼저 받으세요. 한 번에 최대 5건을 예약합니다.
8. 자동 분석을 중지하려면 AI_ANALYSIS_ENABLED를 false로 바꿉니다. 키가 없거나 한도에 도달해도 기존 수집과 조회는 유지됩니다.

AI 결과는 초안으로만 저장됩니다. 근거 검증을 통과해도 기존 승인 정보는 자동으로 덮어쓰지 않습니다. 예산은 이 저장소의 작업에 적용되는 자체 제한이며 외부 API 계정 전체의 결제를 제한하지 않습니다.

## 근거

- [공식 API 가격표](https://developers.openai.com/api/docs/pricing)
- [Luna 모델](https://developers.openai.com/api/docs/models/gpt-6-luna)
- [Terra 모델](https://developers.openai.com/api/docs/models/gpt-6.1-terra)
- [선불 결제 안내](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing)
