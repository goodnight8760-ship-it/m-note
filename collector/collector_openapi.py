# -*- coding: utf-8 -*-
"""
키움 OpenAPI+ 수집기 (윈도우 · 32비트 파이썬 · 영웅문 계정 로그인). REST 키 신청이 필요 없음.

collector.py(REST 버전)와 같은 파일을 만들어 같은 live-data 브랜치에 올린다.
  - opt10032 거래대금상위 (100종목 × 최대 2쪽)
  - opt10027 전일대비등락률상위
  - 테마: GetThemeGroupList / GetThemeGroupCode (조회 제한 없음, 하루 1번)

실행:  run_openapi.bat            (계속 돌면서 평일 08:00~20:00 1분마다)
       run_openapi_once.bat       (한 번만, 점검용)
       py -3.10-32 collector_openapi.py --dry   (GitHub에 안 올리고 out/ 에만)
keys.txt 에는 GITHUB_REPO, GITHUB_TOKEN 만 있으면 됨(키움 칸은 비워 둬도 됨).
"""
import sys
import time

from PyQt5.QAxContainer import QAxWidget
from PyQt5.QtCore import QEventLoop, QTimer
from PyQt5.QtWidgets import QApplication

import collector as C

TR_GAP = 0.25           # 초당 5회 제한 아래
EXCHANGE = "3"          # 거래소구분: 1=KRX, 2=NXT, 3=통합. 오류 나면 "1" 로
MAX_PAGES = 2           # 거래대금 상위 몇 쪽(1쪽=100종목)


class OCX:
    def __init__(self):
        self.x = QAxWidget("KHOPENAPI.KHOpenAPICtrl.1")
        if self.x.isNull() or not hasattr(self.x, "OnEventConnect"):
            sys.exit("키움 Open API+ 모듈을 찾지 못했습니다.\n"
                     " - 키움증권 홈페이지에서 Open API 사용 등록 후 'Open API+ 모듈'을 설치하세요.\n"
                     " - 설치했는데도 이러면 설치 파일을 '관리자 권한으로 실행'해서 다시 설치하세요.\n"
                     " - 32비트 파이썬(py -3.10-32)으로 실행해야 합니다.")
        self.x.OnEventConnect.connect(lambda err: self._done(err))
        self.x.OnReceiveTrData.connect(self._on_tr)
        self.x.OnReceiveMsg.connect(self._on_msg)
        self.loop, self.res, self.last, self.msg = None, None, 0.0, ""

    def _on_msg(self, scr, rq, tr, msg):
        self.msg = msg
        C.log(f"키움 메시지 [{tr}] {msg}")

    def call(self, sig, *a):
        return self.x.dynamicCall(sig, *a)

    def _wait(self, ms=10000):
        self.loop = QEventLoop()
        t = QTimer()
        t.setSingleShot(True)
        t.timeout.connect(self.loop.quit)
        t.start(ms)
        self.loop.exec_()
        ok = t.isActive()
        t.stop()
        self.loop = None
        return ok

    def _done(self, v):
        self.res = v
        if self.loop:
            self.loop.quit()

    def login(self):
        self.res = None
        self.call("CommConnect()")
        if not self._wait(180000) or self.res != 0:
            sys.exit(f"키움 로그인 실패 (코드 {self.res})")
        C.log("키움 OpenAPI+ 로그인")

    def tr(self, trcode, rq, inputs, fields, pages=1, screen="7000"):
        rows, nxt = [], 0
        for p in range(pages):
            w = TR_GAP - (time.time() - self.last)
            if w > 0:
                time.sleep(w)
            for k, v in inputs.items():
                self.call("SetInputValue(QString, QString)", k, v)
            rq = trcode.lower() + "_req"
            self.pending, self.res = (rq, fields), None
            ret = self.call("CommRqData(QString, QString, int, QString)", rq, trcode, nxt, screen)
            self.last = time.time()
            if ret != 0:
                raise RuntimeError(f"{trcode} 조회 실패 (코드 {ret}) {self.msg}")
            if not self._wait(20000) or self.res is None:
                raise RuntimeError(f"{trcode} 응답 없음 {self.msg}")
            got, more = self.res or ([], "")
            rows += got
            if more != "2":
                break
            nxt = 2
        return rows

    def _on_tr(self, screen, rq, trcode, record, prev_next, *rest):
        # 한글 요청이름은 키움 쪽에서 글자가 깨져 돌아올 수 있어서, 영문 요청이름 + TR코드로 맞춤
        want = getattr(self, "pending", (None,))[0]
        if not want or (rq != want and str(trcode).lower() != want.split("_")[0]):
            C.log(f"(무시한 응답 tr={trcode} rq={rq})")
            return
        fields = self.pending[1]
        n = self.call("GetRepeatCnt(QString, QString)", trcode, rq)
        get = lambda i, f: self.call("GetCommData(QString, QString, int, QString)", trcode, rq, i, f).strip()
        rows = [{f: get(i, f) for f in fields} for i in range(n)] if n else [{f: get(0, f) for f in fields}]
        self._done((rows, prev_next))

    def themes(self):
        raw = self.call("GetThemeGroupList(int)", 0)          # "코드|테마명;코드|테마명;..."
        out = {}
        for item in raw.split(";"):
            if "|" not in item:
                continue
            code, name = item.split("|", 1)
            codes = self.call("GetThemeGroupCode(QString)", code)  # "A005930;A000660;..."
            out[name.strip()] = [c.strip().lstrip("A")[:6] for c in codes.split(";") if c.strip()]
        C.log(f"테마 {len(out)}개 받음")
        return out


def row(r, amt_field="거래대금"):
    code = r.get("종목코드", "").strip().lstrip("A")[:6]
    price = abs(C.num(r.get("현재가")))
    if amt_field and r.get(amt_field, "") != "":
        amt = abs(C.num(r[amt_field])) / 100                # 백만원 → 억
    else:
        amt = price * abs(C.num(r.get("현재거래량") or r.get("거래량"))) / 1e8
    return [code, r.get("종목명", "").strip(), round(C.num(r.get("등락률")), 2), round(amt, 1), price]


EX_TRY = [EXCHANGE, "1", None]   # 통합 → KRX → 거래소구분 없이 순서로 시도, 되는 값을 기억
EX_OK = {}


def tr_ex(k, trcode, rq, inputs, fields, **kw):
    """거래소구분 값이 안 맞으면 응답이 없을 수 있어서, 되는 값을 찾아 쓴다."""
    tries = [EX_OK[trcode]] if trcode in EX_OK else EX_TRY
    err = None
    for ex in tries:
        inp = dict(inputs)
        if ex is not None:
            inp["거래소구분"] = ex
        try:
            rows = k.tr(trcode, rq, inp, fields, **kw)
        except RuntimeError as e:
            C.log(f"{trcode} 거래소구분={ex} 실패: {e}")
            err = e
            continue
        if trcode not in EX_OK:
            C.log(f"{trcode} 거래소구분={ex} 로 조회됨 ({len(rows)}줄)")
        EX_OK[trcode] = ex
        return rows
    EX_OK.pop(trcode, None)
    raise err


def snapshot(k):
    top = tr_ex(k, "opt10032", "거래대금상위", {"시장구분": "000", "관리종목포함": "0"},
                ["종목코드", "종목명", "현재가", "등락률", "거래대금", "거래량"], pages=MAX_PAGES)
    s = sorted([r for r in map(row, top) if len(r[0]) == 6 and r[1]], key=lambda r: -r[3])
    try:
        up = tr_ex(k, "opt10027", "등락률상위",
                   {"시장구분": "000", "정렬구분": "1", "거래량조건": "0000", "종목조건": "1", "신용조건": "0",
                    "상하한포함": "1", "가격조건": "0", "거래대금조건": "0"},
                   ["종목코드", "종목명", "현재가", "등락률", "현재거래량"], screen="7001")
        up = [row(r, None) for r in up]
    except RuntimeError as e:
        C.log(f"등락률 상위 실패(계속 진행): {e}")
        up = []
    return {"t": C.now().strftime("%H:%M"), "s": s[:C.TOP_N], "up": [r for r in up if r[3] >= 30][:40]}


def main():
    keys = C.read_keys(need=())
    gh = C.GitHub(keys)
    dry = "--dry" in sys.argv or not gh.ok()
    app = QApplication(sys.argv)
    k = OCX()
    k.login()
    if dry:
        C.log("GitHub 업로드 없이 out/ 폴더에만 저장합니다")

    def once():
        th = C.themes_today(k.themes)
        C.publish(snapshot(k), th, gh, dry)

    if "--probe" in sys.argv:   # 점검: 가장 단순한 조회(삼성전자 기본정보)가 되는지
        for trc, rq, inp, f in [("opt10001", "기본정보", {"종목코드": "005930"}, ["종목명", "현재가", "거래대금"]),
                                ("opt10032", "거래대금상위", {"시장구분": "000", "관리종목포함": "0", "거래소구분": "1"}, ["종목명", "거래대금"])]:
            try:
                rows = k.tr(trc, rq, inp, f)
                C.log(f"[점검] {trc} 성공 {len(rows)}줄: {rows[:2]}")
            except Exception as e:
                C.log(f"[점검] {trc} 실패: {e}")
        return
    if "--once" in sys.argv:
        once()
        return
    C.log("수집 시작 (창을 닫거나 Ctrl+C 로 멈춤)")
    state = {"last": None}

    def tick():
        t = C.now()
        hm = t.strftime("%H:%M")
        if t.weekday() < 5 and C.START <= hm <= C.END and hm != state["last"]:
            state["last"] = hm
            try:
                once()
            except Exception as e:
                C.log(f"오류(다음 분에 다시): {e}")

    timer = QTimer()
    timer.timeout.connect(tick)
    timer.start(5000)
    tick()
    app.exec_()


if __name__ == "__main__":
    main()
