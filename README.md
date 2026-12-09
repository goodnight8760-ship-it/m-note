# 수급노트

실시간 주도테마 레이더 · 장중 수급 패턴 4가지 · 장마감 기록 달력 · 증시 일정 · 당일 뉴스 · 주요 공시를 보는 정적 웹사이트(GitHub Pages).

## 구조

```
[내 윈도우 PC]  collector/collector_openapi.py ── 키움 OpenAPI+, 평일 08:00~20:00 1분마다
        │  거래대금 상위(opt10032) · 등락률 상위(opt10027) · 테마 구성(하루 1번)
        │  (REST 버전 collector.py 도 같은 파일을 만듦)
        ▼
  live-data 브랜치 (live/날짜.json, themes.json)
                                    ┌ market-data  ← tools/market.mjs  (5분, Yahoo 지연시세)
  GitHub Actions (.github/workflows)┼ news-data    ← tools/news.mjs    (07:00·08:20·12:00·16:00·20:00, 구글 뉴스 RSS · 네이버 키 있으면 네이버)
                                    ├ dart-data    ← tools/dart.mjs    (15분, DART)
                                    └ history-data ← tools/daily.mjs   (15:45·20:10, 장마감 기록)
        ▼
  사이트(index.html)가 각 브랜치에서 읽어 화면에 그림
```

데이터 브랜치는 매번 '부모 없는 커밋 1개'로 덮어써서 1분마다 올려도 저장소가 커지지 않습니다.

## 화면

| 탭 | 내용 |
|---|---|
| 달력(첫 화면) | 날짜마다 주도테마 1·2위·특징주 수. 날짜를 누르면 지수·투자자 수급, 주도테마 카드, 특징주(상한가·15%↑&300억↑), 250일 신고가, 오후 유입, 수급패턴, 레이더 알림, 일정, `data/notes.js` 한마디, 날짜별 내 메모(이 기기에만 저장). 오늘은 장중 실시간으로 계산 |
| 1분시황 | 돈의 양(지수·거래대금, 최근 20일 평균 대비 많음/보통/적음)·방향(상승·하락 종목수, 상한가)·투자자 순매수, 주도테마 요약, 지수 흐름 그래프, 레이더 알림 |
| 지수·수급 | 코스피·코스닥 1분 지수, 외국인·기관·개인 누적 순매수 그래프, 투자자 12종 순매수 표 (키움 ka20001·ka10051) |
| 주도테마 | 실시간 레이더 + 알림 기록(1위·2위 바뀜, 30분 유입, 테마 내 n번째 상한가) + 종목 옆 특징주 기사 |
| 수급패턴 | 4가지 장중 수급 패턴과 누적 순유입 곡선, 패턴별 다음날 성적표(시가·고가·종가 평균 수익률, Yahoo 일봉으로 장 마감 기록 때 채점 → history-data/scores.json) |
| 관심 | 관심종목 목록(오늘 등락·대금·패턴), 종목 검색 추가, 백업 내보내기·가져오기. 관심종목·메모는 이 브라우저(localStorage)에만 저장 |
| 종목 상세 | 어느 화면에서든 종목 이름을 누르면 열림: 장중 등락·누적 순유입 그래프, 해당 패턴, 테마, 기사, 공시, 지난 기록, 내 메모, ☆ 관심 |
| 뉴스 | 테마별 대표 기사, 재료 라벨(신선·연속·확장), 관심도 배수·기사량 추이, 특징주 기사 |
| 일정 | `data/events.js` 일정 달력 |
| 공시 | 종류별 필터, 수주 공시는 원문에서 계약금액·매출액 대비 %·계약상대(30%↑ 굵게, 10% 미만 기본 숨김) |

### 판정 기준 (radar.js 맨 위 `C`, `P` 에서 조절)

- 테마 편입: 거래대금 상위 중 +2% 이상, 등락률 상위 중 +5% 이상 & 대금 300억 이상. ETF 제외
- 대형주: +5% 미만인데 대금이 9시 30분 1,000억 → 14시 3,000억(시각에 따라 상승) 이상
- 테마 배정: 후보 테마 중 '같이 오른 종목들의 대금 합(자기 몫 제외)'이 가장 큰 테마. +5% 미만 종목은 첫 후보에 고정
- 30분 유입 알림 배지: 테마 대금의 20%(12시 이후 7%) 이상이면서 300억 이상
- 오후 유입: 14:00 대비 늘어난 대금 500억 이상
- 수급패턴: 1분 스냅샷 대금 증가분에 가격 방향(+/−)을 붙여 누적. 외국인·기관 실제 수급이 아닌 추정치

## 설치 순서

1. **GitHub 저장소** 만들고 이 폴더 내용을 올림 → Settings → Pages → Branch `main` / root
2. `config.js` 의 `REPO`, `SITE_NAME` 수정
3. **Actions 비밀값**: Settings → Secrets and variables → Actions
   - (선택) `NAVER_ID`, `NAVER_SECRET`: 넣으면 뉴스를 네이버 검색 API로 받음. 없으면 구글 뉴스 RSS
   - `DART_KEY` (opendart.fss.or.kr → 인증키 신청)
4. Settings → Actions → General → Workflow permissions → **Read and write** 선택
5. **키움 수집기** — 둘 중 하나
   - **OpenAPI+ 버전(기본, 신청 불필요)**: 윈도우 PC에 영웅문·키움 OpenAPI+ 설치, 32비트 파이썬 3.10
     1. GitHub → Settings → Developer settings → Fine-grained tokens → 이 저장소만, Contents: Read and write
     2. `collector/keys.example.txt` → `keys.txt` 로 복사, `GITHUB_REPO`·`GITHUB_TOKEN` 채우기 (**keys.txt 는 절대 올리지 말 것**)
     3. 장중에 `run_openapi_once.bat` 한 번 → 로그인 창에서 로그인 → `out/log.txt` 확인
     4. 문제없으면 `run_openapi.bat` 켜 두기 (평일 08:00~20:00 1분마다, PC·로그인 유지 필요)
     5. 거래소구분 오류가 나면 `collector_openapi.py` 의 `EXCHANGE = "1"` 로
   - REST 버전: openapi.kiwoom.com 신청·IP 등록 후 `keys.txt` 에 앱키까지 채우고 `run.bat`
6. Actions 탭에서 각 워크플로 **Run workflow** 로 한 번씩 수동 실행

## 미리보기 (데이터 없이)

```
node tools/sample.mjs sample
python -m http.server 8000
```
브라우저에서 `http://localhost:8000/?local=sample/` — 가짜 데이터로 4가지 패턴이 하나씩 잡힘.

## 한계

- 1분 간격 스냅샷이라 체결 단위 수급은 모름. 거래대금 상위 120종목 밖으로 밀린 종목은 그 사이 기록이 빔
- 사이트는 GitHub API(방문자 IP당 시간 60회)로 최신 데이터를 찾음. 방문자가 많아지면 Cloudflare 중계(`config.js` 의 `RELAY`)를 붙여야 함
- 휴장일은 따로 거르지 않음(수집기가 돌아도 같은 값이 쌓임)

개인 공부용 기록이며 투자 권유가 아닙니다.
