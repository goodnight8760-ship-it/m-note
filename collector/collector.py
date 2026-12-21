# -*- coding: utf-8 -*-
"""
키움 REST API 실시간 수집기.

평일 08:00~20:00(NXT 포함) 1분마다
  - ka10032 거래대금 상위
  - ka10027 등락률 상위
를 받아서 하루치 스냅샷 파일(live/YYYY-MM-DD.json)을 만들고,
GitHub 저장소의 live-data 브랜치에 올린다. 사이트는 이 파일을 읽어 레이더·수급패턴을 그린다.
매일 처음 실행될 때 ka90001/ka90002 로 테마 구성 종목(themes.json)도 받는다.

실행:  python collector.py          (계속 돌면서 1분마다 수집)
       python collector.py --once   (한 번만 수집하고 올림, 점검용)
       python collector.py --dry    (GitHub에 안 올리고 out/ 폴더에만 저장)

키는 같은 폴더 keys.txt 에 둔다(저장소에 올리지 말 것). keys.example.txt 참고.
키움은 openapi.kiwoom.com 에 등록한 공인 IP에서만 된다.
"""
import base64
import datetime as dt
import json
import os
import re
import sys
import time

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = "https://api.kiwoom.com"
GH = "https://api.github.com"
SLEEP = 0.3          # 키움 호출 사이 쉬는 시간(초)
START, END = "08:00", "20:00"
KEEP_FINE_MIN = 60   # 최근 60분은 1분 단위, 그 이전은 5분 단위로 줄여 저장
TOP_N = 120          # 거래대금 상위 몇 종목까지 저장
KST = dt.timezone(dt.timedelta(hours=9))


def now():
    return dt.datetime.now(KST)


def log(msg):
    line = f"[{now():%m-%d %H:%M:%S}] {msg}"
    print(line, flush=True)
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    with open(os.path.join(HERE, "out", "log.txt"), "a", encoding="utf-8") as f:
        f.write(line + "\n")


def read_keys(need=("KIWOOM_APPKEY", "KIWOOM_SECRET")):
    p = os.path.join(HERE, "keys.txt")
    if not os.path.exists(p) and not need:
        return {}
    if not os.path.exists(p):
        sys.exit("keys.txt 가 없습니다. keys.example.txt 를 복사해서 keys.txt 로 만들고 값을 채우세요.")
    keys = {}
    for line in open(p, encoding="utf-8"):
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            keys[k.strip()] = v.strip()
    for n in need:
        if not keys.get(n):
            sys.exit(f"keys.txt 에 {n} 가 비어 있습니다.")
    return keys


def num(v):
    s = re.sub(r"[^\d.\-]", "", str(v or ""))
    try:
        return float(s) if s not in ("", "-", ".") else 0.0
    except ValueError:
        return 0.0


def first_list(d):
    for v in (d or {}).values():
        if isinstance(v, list):
            return v
    return []


def pick(r, *names):
    for n in names:
        if n in r and str(r[n]).strip() != "":
            return r[n]
    return ""


class Kiwoom:
    def __init__(self, keys):
        self.appkey, self.secret = keys["KIWOOM_APPKEY"], keys["KIWOOM_SECRET"]
        self.token, self.exp = None, 0

    def get_token(self):
        if self.token and time.time() < self.exp - 300:
            return self.token
        r = requests.post(BASE + "/oauth2/token", timeout=15,
                          json={"grant_type": "client_credentials", "appkey": self.appkey, "secretkey": self.secret},
                          headers={"Content-Type": "application/json;charset=UTF-8"})
        d = r.json()
        if "token" not in d:
            msg = d.get("return_msg", d)
            hint = ""
            if "8010" in str(d):
                hint = " → openapi.kiwoom.com 에 등록한 IP와 지금 공인 IP가 다릅니다."
            if "8031" in str(d):
                hint = " → 모의투자 키를 실전 서버에 쓰고 있습니다."
            sys.exit(f"키움 토큰 발급 실패: {msg}{hint}")
        self.token = d["token"]
        self.exp = time.time() + 6 * 3600
        log("키움 토큰 발급")
        return self.token

    def post(self, path, api_id, body, cont="N", key=""):
        for i in range(5):
            h = {"Content-Type": "application/json;charset=UTF-8",
                 "authorization": "Bearer " + self.get_token(), "api-id": api_id}
            if cont == "Y":
                h["cont-yn"], h["next-key"] = "Y", key
            try:
                r = requests.post(BASE + path, headers=h, json=body, timeout=20)
            except requests.RequestException as e:
                log(f"{api_id} 네트워크 오류 {i+1}/5: {e}")
                time.sleep(3)
                continue
            if r.status_code == 429:
                time.sleep(5)
                continue
            if r.status_code == 401:
                self.token = None
                continue
            time.sleep(SLEEP)
            try:
                d = r.json()
            except ValueError:
                time.sleep(2)
                continue
            return d, r.headers.get("cont-yn", "N"), r.headers.get("next-key", "")
        return {}, "N", ""

    def pages(self, path, api_id, body, max_pages=3, debug=None):
        rows, cont, key = [], "N", ""
        for p in range(max_pages):
            d, cont, key = self.post(path, api_id, body, cont, key)
            if p == 0 and debug and not os.path.exists(debug):
                with open(debug, "w", encoding="utf-8") as f:
                    json.dump(d, f, ensure_ascii=False, indent=1)
            if str(d.get("return_code", "0")) not in ("0", ""):
                raise RuntimeError(f"{api_id} 실패: {d.get('return_msg')}")
            rows += first_list(d)
            if cont != "Y" or not key:
                break
        return rows


def norm_code(v):
    """키움 종목코드 → 6자리. 새 상장 종목은 영문이 섞인 코드(예: 0091L0)라 숫자만 남기면 안 됨.
    'A005930', '005930_AL', '0091L0_NX' 같은 꼴도 처리."""
    s = str(v or "").strip().upper().split("_")[0]
    s = re.sub(r"[^0-9A-Z]", "", s)
    if len(s) == 7 and s[0] == "A":
        s = s[1:]
    return s[:6]


def to_row(r):
    """키움 한 줄 → [코드, 이름, 등락률, 거래대금(억), 현재가]"""
    code = norm_code(pick(r, "stk_cd"))
    name = str(pick(r, "stk_nm")).strip()
    price = abs(num(pick(r, "cur_prc", "past_curr_prc")))
    amt_raw = pick(r, "trde_prica", "acc_trde_prica", "trde_amt")
    if amt_raw != "":
        amt = abs(num(amt_raw)) / 100          # 백만원 → 억
    else:
        amt = price * abs(num(pick(r, "now_trde_qty", "trde_qty"))) / 1e8
    return [code, name, round(num(pick(r, "flu_rt")), 2), round(amt, 1), price]


def snapshot(k):
    dbg = os.path.join(HERE, "out")
    top = k.pages("/api/dostk/rkinfo", "ka10032",
                  {"mrkt_tp": "000", "mang_stk_incls": "0", "stex_tp": "3"},
                  max_pages=3, debug=os.path.join(dbg, "debug_ka10032.json"))
    s = [to_row(r) for r in top]
    s = [r for r in s if len(r[0]) == 6 and r[1]]
    s.sort(key=lambda r: -r[3])
    up_body = {"mrkt_tp": "000", "sort_tp": "1", "trde_qty_cnd": "0000", "stk_cnd": "1", "crd_cnd": "0",
               "updown_incls": "1", "pric_cnd": "0", "trde_prica_cnd": "0", "stex_tp": "3"}
    try:
        up = [to_row(r) for r in k.pages("/api/dostk/rkinfo", "ka10027", up_body, max_pages=1,
                                         debug=os.path.join(dbg, "debug_ka10027.json"))]
    except RuntimeError as e:
        log(f"등락률 상위 실패(계속 진행): {e}")
        up = []
    return {"t": now().strftime("%H:%M"), "s": s[:TOP_N], "up": [r for r in up if r[3] >= 30][:40]}


ETF_RE = re.compile(r"KODEX|TIGER|KBSTAR|RISE|ACE|SOL |SOL$|HANARO|KOSEF|ARIRANG|PLUS|ETN|액티브|채권|회사채|은행채|국고채|머니마켓|레버리지|인버스|선물")
INV_KEYS = [("i", "ind_netprps"), ("f", "frgnr_netprps"), ("o", "orgn_netprps"), ("e", "etc_corp_netprps"),
            ("sc", "sc_netprps"), ("ins", "insrnc_netprps"), ("iv", "invtrt_netprps"), ("bk", "bank_netprps"),
            ("jn", "jnsinkm_netprps"), ("pn", "endw_netprps"), ("pe", "samo_fund_netprps"), ("na", "natn_netprps"),
            ("nf", "native_trmt_frgnr_netprps")]


def market(k):
    """지수(코스피·코스닥 현재가·거래대금·상승/하락 종목수) + 시장 투자자별 순매수(억원, 추정)."""
    idx, inv = {}, {}
    for key, mk, code in (("k", "0", "001"), ("q", "1", "101")):
        try:
            d, _, _ = k.post("/api/dostk/sect", "ka20001", {"mrkt_tp": mk, "inds_cd": code})
            if str(d.get("return_code", "0")) == "0" and d.get("cur_prc"):
                idx[key] = [abs(num(d["cur_prc"])), num(d.get("flu_rt")), round(abs(num(d.get("trde_prica"))) / 100),
                            int(num(d.get("rising"))), int(num(d.get("fall"))), int(num(d.get("upl"))), int(num(d.get("lst")))]
        except Exception as e:
            log(f"지수 {code} 실패: {e}")
        try:
            d, _, _ = k.post("/api/dostk/sect", "ka10051", {"mrkt_tp": mk, "amt_qty_tp": "0",
                                                           "base_dt": now().strftime("%Y%m%d"), "stex_tp": "3"})
            rows = [r for r in first_list(d) if str(r.get("inds_cd", "")).startswith(code)]
            if rows:
                inv[key] = {a: int(num(rows[0].get(b))) for a, b in INV_KEYS}
        except Exception as e:
            log(f"투자자 {code} 실패: {e}")
    return idx, inv


def specials(k):
    """신고가(250일)·상한가 종목. 10분마다."""
    out = {}
    try:
        d, _, _ = k.post("/api/dostk/stkinfo", "ka10016", {"mrkt_tp": "000", "ntl_tp": "1", "high_low_close_tp": "1", "stk_cnd": "0",
                                                          "trde_qty_tp": "00000", "crd_cnd": "0", "updown_incls": "0", "dt": "250", "stex_tp": "1"})
        out["highs"] = [[norm_code(r.get("stk_cd", "")), r.get("stk_nm", "").strip(), num(r.get("flu_rt")), abs(num(r.get("cur_prc")))]
                        for r in first_list(d) if not ETF_RE.search(r.get("stk_nm", ""))][:60]
    except Exception as e:
        log(f"신고가 실패: {e}")
    try:
        d, _, _ = k.post("/api/dostk/stkinfo", "ka10017", {"mrkt_tp": "000", "updown_tp": "1", "sort_tp": "3", "stk_cnd": "0",
                                                          "trde_qty_tp": "0000", "crd_cnd": "0", "trde_gold_tp": "0", "stex_tp": "1"})
        out["limits"] = [[norm_code(r.get("stk_cd", "")), r.get("stk_nm", "").strip(), num(r.get("flu_rt")), abs(num(r.get("cur_prc")))]
                         for r in first_list(d)][:60]
    except Exception as e:
        log(f"상한가 실패: {e}")
    return out


def fix_ko(s):
    """키움 테마 API가 cp949 한글을 latin-1로 잘못 읽어 보내는 경우 되돌림"""
    if s and all(ord(c) < 256 for c in s) and any(ord(c) > 127 for c in s):
        try:
            return s.encode("latin-1").decode("cp949")
        except UnicodeError:
            pass
    return s


def themes(k):
    """테마 이름 → 종목코드 목록. 하루 한 번."""
    path = "/api/dostk/thme"
    groups = k.pages(path, "ka90001", {"qry_tp": "0", "stk_cd": "", "date_tp": "1", "thema_nm": "",
                                       "flu_pl_amt_tp": "1", "stex_tp": "1"},
                     max_pages=10, debug=os.path.join(HERE, "out", "debug_ka90001.json"))
    out = {}
    for g in groups:
        code, name = g.get("thema_grp_cd") or g.get("thema_cd"), fix_ko((g.get("thema_nm") or "").strip())
        if not code or not name:
            continue
        d, _, _ = k.post(path, "ka90002", {"date_tp": "1", "thema_grp_cd": code, "stex_tp": "1"})
        codes = [norm_code(x.get("stk_cd", "")) for x in first_list(d)]
        out[name] = [c for c in codes if len(c) == 6]
    log(f"테마 {len(out)}개 받음")
    return out


def thin(snaps, cur_t):
    """최근 60분은 그대로, 그 이전은 5분 단위만 남김(파일 크기 줄이기)."""
    def m(t):
        h, mm = t.split(":")
        return int(h) * 60 + int(mm)
    c = m(cur_t)
    return [x for x in snaps if c - m(x["t"]) <= KEEP_FINE_MIN or m(x["t"]) % 5 == 0]


class GitHub:
    """브랜치에 '부모 없는 커밋 1개'로 덮어씀 → 1분마다 올려도 저장소가 커지지 않음."""

    def __init__(self, keys):
        self.repo = keys.get("GITHUB_REPO", "")
        self.token = keys.get("GITHUB_TOKEN", "")
        self.branch = keys.get("DATA_BRANCH", "live-data")
        self.h = {"Authorization": "Bearer " + self.token, "Accept": "application/vnd.github+json"}

    def ok(self):
        return bool(self.repo and self.token)

    def req(self, method, url, **kw):
        r = requests.request(method, GH + url, headers=self.h, timeout=30, **kw)
        if r.status_code >= 400 and r.status_code != 404:
            raise RuntimeError(f"GitHub {method} {url} → {r.status_code} {r.text[:200]}")
        return r

    def put(self, files):
        r = self.req("GET", f"/repos/{self.repo}/git/ref/heads/{self.branch}")
        base_tree = None
        if r.status_code == 200:
            c = self.req("GET", f"/repos/{self.repo}/git/commits/{r.json()['object']['sha']}").json()
            base_tree = c["tree"]["sha"]
        tree = []
        for path, text in files.items():
            b = self.req("POST", f"/repos/{self.repo}/git/blobs",
                         json={"content": base64.b64encode(text.encode()).decode(), "encoding": "base64"}).json()
            tree.append({"path": path, "mode": "100644", "type": "blob", "sha": b["sha"]})
        body = {"tree": tree}
        if base_tree:
            body["base_tree"] = base_tree
        t = self.req("POST", f"/repos/{self.repo}/git/trees", json=body).json()
        c = self.req("POST", f"/repos/{self.repo}/git/commits",
                     json={"message": "live " + now().strftime("%m-%d %H:%M"), "tree": t["sha"], "parents": []}).json()
        if r.status_code == 200:
            self.req("PATCH", f"/repos/{self.repo}/git/refs/heads/{self.branch}", json={"sha": c["sha"], "force": True})
        else:
            self.req("POST", f"/repos/{self.repo}/git/refs", json={"ref": "refs/heads/" + self.branch, "sha": c["sha"]})


def load_day(day):
    p = os.path.join(HERE, "out", f"{day}.json")
    if os.path.exists(p):
        return json.load(open(p, encoding="utf-8"))
    return {"date": day, "unit": "억", "fields": ["code", "name", "rate", "amt", "price"], "snaps": []}


def publish(snap, th, gh, dry, extra=None):
    """스냅샷 1개를 하루치 파일에 붙여 저장하고 GitHub에 올림. th = 오늘 처음 받은 테마(dict) 또는 None"""
    t = now()
    day = t.strftime("%Y-%m-%d")
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    data = load_day(day)
    files = {}
    global _themes_sent
    if th is None and not _themes_sent:   # 실행할 때마다 처음 한 번은 오늘 테마를 다시 올림(전에 올리다 실패했을 수 있음)
        tp = os.path.join(HERE, "out", f"themes_{day}.json")
        if os.path.exists(tp):
            th = json.load(open(tp, encoding="utf-8")) or None
    if th is not None:
        files["live/themes.json"] = json.dumps({"date": day, "themes": th}, ensure_ascii=False, separators=(",", ":"))
    if extra:
        data.update(extra)
    data["snaps"] = [x for x in data["snaps"] if x["t"] != snap["t"]] + [snap]
    data["snaps"] = thin(data["snaps"], snap["t"])
    data["updated"] = t.strftime("%Y-%m-%d %H:%M:%S")
    json.dump(data, open(os.path.join(HERE, "out", f"{day}.json"), "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    files[f"live/{day}.json"] = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    files["live/latest.json"] = json.dumps({"date": day, "updated": data["updated"]})
    top = snap["s"][0] if snap["s"] else None
    log(f"{snap['t']} 수집 {len(snap['s'])}종목" + (f" · 1위 {top[1]} {top[3]:,.0f}억" if top else ""))
    if not dry and gh.ok():
        gh.put(files)
        if "live/themes.json" in files:
            _themes_sent = True


_themes_sent = False


def themes_today(fetch):
    """오늘 테마를 아직 안 받았으면 fetch()로 받아 저장하고 돌려줌, 받았으면 None"""
    day = now().strftime("%Y-%m-%d")
    tp = os.path.join(HERE, "out", f"themes_{day}.json")
    if os.path.exists(tp):
        return None
    os.makedirs(os.path.dirname(tp), exist_ok=True)
    try:
        th = fetch()
    except Exception as e:  # 테마 실패는 수집을 막지 않음
        log(f"테마 받기 실패: {e}")
        th = None
    json.dump(th or {}, open(tp, "w", encoding="utf-8"), ensure_ascii=False)
    return th


def investors(k, codes):
    """ka10063 장중 투자자별 매매(코스피 001·코스닥 101 따로).
    fi = {코드: [외인매수, 외인매도, 외인순매수, 기관매수, 기관매도, 기관순매수, 외인순매수금액(억), 기관순매수금액(억)]}  (codes 에 든 종목만)
    rk = {"k"|"q": {"f"|"o": {"buy": [...10], "sell": [...10]}}}  행 = [코드, 이름, 등락률, 순매수수량, 순매수금액(억), 매수수량, 매도수량]
    수량은 주. 외국인은 거래소 집계, 기관은 증권사 잠정 집계(장중 몇 차례 갱신)라 확정치와 다를 수 있음."""
    sg = lambda v: num(re.sub(r"^-+", "-", str(v or "0")))
    fi, rk = {}, {}
    for mk, mt in (("k", "001"), ("q", "101")):
        full = {}                                                     # 이 시장 전체 {코드: [이름, 등락률, 외순수량, 외순금액, 기순수량, 기순금액]}
        for key, j, inv in (("f", 0, "6"), ("o", 3, "7")):          # 6 외국인, 7 기관계. frgn_all=1 은 '외국계 창구'만이라 0(전체)
            rows = k.pages("/api/dostk/mrkcond", "ka10063", {"mrkt_tp": mt, "amt_qty_tp": "1", "invsr": inv, "frgn_all": "0",
                                                              "smtm_netprps_tp": "0", "stex_tp": "3"}, max_pages=3)
            L = []
            for r in rows:
                c = norm_code(r.get("stk_cd", ""))
                name = str(r.get("stk_nm", "")).strip()
                if len(c) != 6:
                    continue
                b, sl, net = int(abs(sg(r.get("buy_qty")))), int(abs(sg(r.get("sell_qty")))), int(sg(r.get("netprps_qty")))
                amt = round(sg(r.get("netprps_amt")) / 100, 1)          # 백만원 → 억
                if c in codes:
                    v = fi.setdefault(c, [0] * 8)
                    v[j], v[j + 1], v[j + 2], v[6 + j // 3] = b, sl, net, amt
                if not ETF_RE.search(name):
                    L.append([c, name, round(sg(r.get("flu_rt")), 2), net, amt, b, sl])
                    w = full.setdefault(c, [name, round(sg(r.get("flu_rt")), 2), 0, 0, 0, 0])
                    w[2 + j // 3 * 2], w[3 + j // 3 * 2] = net, amt
            L.sort(key=lambda x: -x[4])
            rk.setdefault(mk, {})[key] = {"buy": [x for x in L if x[4] > 0][:10], "sell": [x for x in L[::-1] if x[4] < 0][:10]}
        # 외인·기관 동반 순매수/순매도: 시장 전체에서 둘 다 같은 방향인 종목, 두 금액 합 순 20개
        # 행 = [코드, 이름, 등락률, 외순수량, 외순금액, 기순수량, 기순금액]
        B = [[c] + v for c, v in full.items()]
        rk[mk]["both"] = {"buy": sorted([x for x in B if x[4] > 0 and x[6] > 0], key=lambda x: -(x[4] + x[6]))[:20],
                          "sell": sorted([x for x in B if x[4] < 0 and x[6] < 0], key=lambda x: x[4] + x[6])[:20]}
    return fi, rk


TG_CHANNELS = ["FastStockNews"]
TG_EVERY = 120      # 텔레그램 속보 받는 간격(초)


def tg_page(ch):
    """공개 채널 웹 미리보기 t.me/s/채널 → [{id, ch, d, t, title, url, src}] (제목 첫 줄·링크만)"""
    import html as H
    r = requests.get(f"https://t.me/s/{ch}", headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "ko"}, timeout=15)
    r.raise_for_status()
    out = []
    for blk in r.text.split('class="tgme_widget_message_wrap')[1:]:
        mid = re.search(r'data-post="[^"/]+/(\d+)"', blk)
        tm = re.search(r'<time[^>]*datetime="([^"]+)"', blk)
        tx = re.search(r'class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)</div>', blk)
        if not (mid and tm and tx):
            continue
        text = re.sub(r"<br\s*/?>", "\n", tx.group(1))
        lines = [x.strip() for x in H.unescape(re.sub(r"<[^>]+>", "", text)).split("\n") if x.strip()]
        if not lines:
            continue
        clean = lambda x: re.sub(r"^[\s✅☑✔🔥📌👉>»\-•\ufe0f]+", "", x).strip()
        title = clean(lines[0])
        if len(title) < 12 and len(lines) > 1 and not lines[1].startswith("http"):
            title += " " + clean(lines[1])
        lk = re.search(r'class="tgme_widget_message_text[\s\S]*?href="(https?://(?!t\.me)[^"]+)"', blk)
        src = H.unescape(lk.group(1)) if lk else None
        if not src and len(title) < 15:
            continue
        kst = dt.datetime.fromisoformat(tm.group(1).replace("Z", "+00:00")).astimezone(KST).strftime("%Y-%m-%d %H:%M")
        out.append({"id": int(mid.group(1)), "ch": ch, "d": kst[:10], "t": kst[11:], "title": title[:140], "url": f"https://t.me/{ch}/{mid.group(1)}", "src": src})
    return out


def tg_update(gh, dry):
    """새 글이 있으면 out/tg.json 에 합쳐 tg-data 브랜치에 올림(GitHub 예약 실행은 몇십 분~몇 시간씩 밀려서 PC에서 받음)"""
    p = os.path.join(HERE, "out", "tg.json")
    old = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {"items": []}
    keep = (now() - dt.timedelta(days=2)).strftime("%Y-%m-%d")
    by = {f'{x["ch"]}/{x["id"]}': x for x in old.get("items", []) if x.get("d", "") >= keep}
    new = 0
    for ch in TG_CHANNELS:
        for x in tg_page(ch):
            k = f'{ch}/{x["id"]}'
            if k not in by:
                by[k] = x
                new += 1
    if not new:
        return
    items = sorted(by.values(), key=lambda x: (x["d"], x["t"], x["id"]), reverse=True)[:300 * len(TG_CHANNELS)]
    data = {"updated": now().strftime("%Y-%m-%d %H:%M"), "channels": TG_CHANNELS, "items": items}
    json.dump(data, open(p, "w", encoding="utf-8"), ensure_ascii=False)
    log(f"텔레그램 새 글 {new}건")
    if not dry and gh.ok():
        old_b = gh.branch
        gh.branch = "tg-data"
        try:
            gh.put({"tg.json": json.dumps(data, ensure_ascii=False, separators=(",", ":"))})
        finally:
            gh.branch = old_b


# GitHub 예약 실행(cron)은 몇십 분~몇 시간씩 밀려서, PC가 켜져 있는 동안은 수집기가 직접 '지금 실행' 요청을 보냄.
# (워크플로 파일, 간격 초, 시작 시각, 끝 시각) — 평일만. 토큰에 Actions 쓰기 권한이 있어야 함
DISPATCH = [
    ("market.yml", 300, "07:55", "20:00"),     # 시장 지표(미장·환율·공포탐욕)
    ("autotheme.yml", 600, "09:05", "16:00"),  # 급등주 테마 자동 분류
    ("dart.yml", 900, "07:00", "20:00"),       # 공시
    ("news.yml", 1200, "07:00", "20:00"),      # 당일뉴스
    ("daily.yml", 86400, "15:40", "15:50"),    # 장마감 기록 + 성적표(장중값)
    ("daily.yml", 86400, "18:10", "18:20"),    # 성적표 확정(18시 이후 final)
    ("rotation.yml", 86400, "15:45", "15:55"),  # 일별 테마 순환(장중 잠정)
    ("rotation.yml", 86400, "18:15", "18:25"),  # 일별 테마 순환 확정
]
_disp_last = {}
_disp_off = [False]


def dispatch_due(gh):
    if _disp_off[0] or not gh.ok():
        return
    hm = now().strftime("%H:%M")
    for wf, every, a, b in DISPATCH:
        if not (a <= hm <= b) or time.time() - _disp_last.get((wf, a), 0) < every:
            continue
        _disp_last[(wf, a)] = time.time()
        r = requests.post(f"{GH}/repos/{gh.repo}/actions/workflows/{wf}/dispatches", headers=gh.h, json={"ref": "main"}, timeout=20)
        if r.status_code in (403, 404):
            _disp_off[0] = True
            log("GitHub 작업 실행 요청이 거절됐습니다(토큰에 Actions 권한 없음). 시장지표·뉴스는 GitHub 예약 실행으로만 갱신됩니다."
                " → github.com 설정 > Developer settings > Fine-grained tokens > 이 토큰 > Repository permissions 에서 Actions 를 Read and write 로 바꾸면 됩니다(토큰 값은 그대로).")
            return
        if r.status_code >= 300:
            log(f"{wf} 실행 요청 실패 {r.status_code}")


def nxt(k):
    """넥스트레이드(NXT)만: 거래대금 상위 + 시장별 투자자 순매수. 프리(08:00~08:50)·애프터(15:30~20:00)에 1분마다.
    값은 NXT 하루 누적이라 애프터마켓만 보려면 화면에서 15:30 값을 빼서 씀."""
    out = {}
    try:
        top = k.pages("/api/dostk/rkinfo", "ka10032", {"mrkt_tp": "000", "mang_stk_incls": "0", "stex_tp": "2"},
                      max_pages=1, debug=os.path.join(HERE, "out", "debug_ka10032_nxt.json"))
        rows = [to_row(r) for r in top]
        out["s"] = sorted([r for r in rows if len(r[0]) == 6 and r[1] and not ETF_RE.search(r[1])], key=lambda r: -r[3])[:40]
    except Exception as e:
        log(f"NXT 상위 실패: {e}")
    inv = {}
    for key, mk, code in (("k", "0", "001"), ("q", "1", "101")):
        try:
            d, _, _ = k.post("/api/dostk/sect", "ka10051", {"mrkt_tp": mk, "amt_qty_tp": "0", "base_dt": now().strftime("%Y%m%d"), "stex_tp": "2"})
            rows = [r for r in first_list(d) if str(r.get("inds_cd", "")).startswith(code)]
            if rows:
                inv[key] = {a: int(num(rows[0].get(b))) for a, b in INV_KEYS}
        except Exception as e:
            log(f"NXT 투자자 {code} 실패: {e}")
    if inv:
        out["inv"] = inv
    return out


def run_once(k, gh, dry):
    th = themes_today(lambda: themes(k))
    snap = snapshot(k)
    snap["idx"], snap["inv"] = market(k)
    if snap["t"] < "09:00" or snap["t"] >= "15:30":     # 넥스트레이드 프리·애프터마켓
        nx = nxt(k)
        if nx:
            snap["nx"] = nx
    extra = None
    global _last_special
    if _last_special is None or time.time() - _last_special >= 600:
        extra = specials(k)
        _last_special = time.time()
    global _last_inv
    hm = snap["t"]
    if _last_inv is None or time.time() - _last_inv >= 300 or "15:30" <= hm <= "15:45":   # 5분마다 + 마감 직후
        try:
            codes = {r[0] for r in snap["s"] + snap.get("up", [])}
            fi, rk = investors(k, codes)
            extra = dict(extra or {}, fi=fi, fiT=hm, ivr=rk)
            _last_inv = time.time()
        except Exception as e:
            log(f"외인·기관 매매 실패(계속 진행): {e}")
    publish(snap, th, gh, dry, extra)


_last_special = None
_tg_last = [0.0]
_last_inv = None


def minute_rows(k, code, day):
    """ka10080 주식분봉(1분)으로 오늘 분봉 목록 [(HHMM, 종가, 거래량)] (시간 오름차순)"""
    out, cont, key = {}, "N", ""
    for p in range(3):
        d, cont, key = k.post("/api/dostk/chart", "ka10080", {"stk_cd": code, "tic_scope": "1", "upd_stkpc_tp": "1"}, cont, key)
        if p == 0 and not os.path.exists(os.path.join(HERE, "out", "debug_ka10080.json")):
            json.dump(d, open(os.path.join(HERE, "out", "debug_ka10080.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        rows = first_list(d)
        older = False
        for r in rows:
            tm = re.sub(r"\D", "", str(pick(r, "cntr_tm", "dt", "time")))
            if len(tm) < 12:
                continue
            if tm[:8] != day:
                older = older or tm[:8] < day
                continue
            out[tm[8:12]] = (abs(num(pick(r, "cur_prc", "close_pric"))), abs(num(pick(r, "trde_qty"))))
        if older or cont != "Y" or not key:
            break
    return sorted((t, c, q) for t, (c, q) in out.items())


def minute_ohlc(k, code, day):
    """ka10080 1분봉 [(HHMM, 시가, 고가, 저가, 종가)] — 오늘 09:00~11:00만"""
    out, cont, key = {}, "N", ""
    for p in range(3):
        d, cont, key = k.post("/api/dostk/chart", "ka10080", {"stk_cd": code, "tic_scope": "1", "upd_stkpc_tp": "1"}, cont, key)
        older = False
        for r in first_list(d):
            tm = re.sub(r"\D", "", str(pick(r, "cntr_tm", "dt", "time")))
            if len(tm) < 12:
                continue
            if tm[:8] != day:
                older = older or tm[:8] < day
                continue
            hm = tm[8:12]
            if not ("0900" <= hm <= "1100"):
                if hm < "0900":
                    older = True
                continue
            c = abs(num(pick(r, "cur_prc", "close_pric")))
            o = abs(num(pick(r, "open_pric"))) or c
            h = abs(num(pick(r, "high_pric"))) or max(o, c)
            l = abs(num(pick(r, "low_pric"))) or min(o, c)
            if c:
                out[hm] = (o, h, l, c)
        if older or cont != "Y" or not key:
            break
    return [[t, *v] for t, v in sorted(out.items())]


_sim_done = [None]


def sim_minutes(k, gh, dry):
    """종배 매도 규칙 시뮬레이션용: 직전 거래일 종배 후보의 오늘 09:00~11:00 1분봉을 sim-data/min/오늘.json 에 저장(하루 한 번, 11:05 이후)"""
    t = now()
    day = t.strftime("%Y-%m-%d")
    if _sim_done[0] == day or t.weekday() >= 5 or not ("11:05" <= t.strftime("%H:%M") <= "20:00") or not gh.ok():
        return
    _sim_done[0] = day
    flag = os.path.join(HERE, "out", f"sim_{day}.done")
    if os.path.exists(flag):
        return
    r = requests.get(f"{GH}/repos/{gh.repo}/contents/history.json?ref=history-data",
                     headers={**gh.h, "Accept": "application/vnd.github.raw+json"}, timeout=30)
    if r.status_code != 200:
        log(f"종배 시뮬: 장마감 기록을 못 읽음({r.status_code})")
        return
    days = r.json().get("days", {})
    prev = max((d for d in days if d < day and days[d].get("jb")), default=None)
    if not prev:
        return
    codes = []
    for L in days[prev]["jb"].values():
        for x in L:
            if x[0] not in codes:
                codes.append(x[0])
    log(f"종배 시뮬: {prev} 후보 {len(codes)}종목의 오늘 오전 1분봉 받는 중")
    ymd = day.replace("-", "")
    rows = {}
    for c in codes[:50]:
        try:
            m = minute_ohlc(k, c, ymd)
            if m:
                rows[c] = m
        except Exception as e:
            log(f"{c} 분봉 실패: {e}")
    log(f"종배 시뮬: {len(rows)}종목 저장")
    if rows and not dry:
        old_b = gh.branch
        gh.branch = "sim-data"
        try:
            gh.put({f"min/{day}.json": json.dumps({"date": day, "prev": prev, "rows": rows}, separators=(",", ":"))})
        finally:
            gh.branch = old_b
        open(flag, "w").close()


def backfill(k, gh, dry):
    """수집을 늦게 켠 날: 지금 상위 종목의 1분봉으로 09:00부터 빠진 시간(5분 단위)을 채움.
    거래대금 = 분봉 종가 × 거래량 누적(근사). 지수·투자자 수급은 채우지 못함."""
    t = now()
    day = t.strftime("%Y-%m-%d")
    data = load_day(day)
    have = sorted(x["t"] for x in data["snaps"] if not x.get("bf"))
    first = have[0] if have else t.strftime("%H:%M")
    if first <= "09:10":
        log("오늘은 장 시작부터 기록이 있어 채울 것이 없습니다")
        return
    last = [x for x in data["snaps"] if x["t"] == have[-1]][0] if have else snapshot(k)
    stocks = {}
    for r in last["s"] + last.get("up", []):
        stocks.setdefault(r[0], r)
    log(f"빠진 시간 09:00~{first} 를 {len(stocks)}종목 1분봉으로 채웁니다(1~2분 걸림)")
    ymd = day.replace("-", "")
    times = [f"{h:02d}:{m:02d}" for h in range(9, 16) for m in range(0, 60, 5) if "09:00" <= f"{h:02d}:{m:02d}" < first]
    snaps = {tt: [] for tt in times}
    ok = 0
    for code, (c, name, rate, amt, price) in stocks.items():
        if ETF_RE.search(name) or not price:
            continue
        try:
            mins = minute_rows(k, c, ymd)
        except Exception as e:
            log(f"{name} 분봉 실패: {e}")
            continue
        if not mins:
            continue
        ok += 1
        prev = price / (1 + rate / 100) if rate > -100 else price
        # 분봉 대금 합을 지금 키움 누적 대금(amt)에 맞춰 보정 (NXT 포함 여부 등 차이 흡수)
        upto = last["t"].replace(":", "")
        tot = sum(cc * qq for tm, cc, qq in mins if tm <= upto) / 1e8
        scale = amt / tot if tot > 0 and 0.5 <= amt / tot <= 2 else 1.0
        cum, j, cp = 0.0, 0, None
        for tt in times:
            hm = tt.replace(":", "")
            while j < len(mins) and mins[j][0] <= hm:
                cp = mins[j][1]
                cum += mins[j][1] * mins[j][2] / 1e8 * scale
                j += 1
            if cp:
                snaps[tt].append([c, name, round((cp / prev - 1) * 100, 2), round(cum, 1), cp])
    if not ok:
        log("분봉을 하나도 못 받았습니다. out/debug_ka10080.json 을 Claude에게 알려 주세요")
        return
    data["snaps"] = [x for x in data["snaps"] if not x.get("bf")]
    for tt, rows in snaps.items():
        if rows:
            rows.sort(key=lambda r: -r[3])
            data["snaps"].append({"t": tt, "s": rows, "up": [], "bf": 1})
    data["snaps"].sort(key=lambda x: x["t"])
    data["updated"] = t.strftime("%Y-%m-%d %H:%M:%S")
    json.dump(data, open(os.path.join(HERE, "out", f"{day}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    log(f"채우기 완료: {ok}종목 · {sum(1 for r in snaps.values() if r)}개 시점")
    if not dry and gh.ok():
        gh.put({f"live/{day}.json": json.dumps(data, ensure_ascii=False, separators=(",", ":")),
                "live/latest.json": json.dumps({"date": day, "updated": data["updated"]})})


PROBES = [  # (설명, 경로, api-id, 요청) — 키움 REST 문서 기준 추정값. 결과를 보고 맞춤
    ("장중 투자자 외국인 frgn_all=0", "/api/dostk/mrkcond", "ka10063", {"mrkt_tp": "000", "amt_qty_tp": "1", "invsr": "6", "frgn_all": "0", "smtm_netprps_tp": "0", "stex_tp": "3"}),
    ("장중 투자자 외국인 frgn_all=1", "/api/dostk/mrkcond", "ka10063", {"mrkt_tp": "000", "amt_qty_tp": "1", "invsr": "6", "frgn_all": "1", "smtm_netprps_tp": "0", "stex_tp": "3"}),
    ("장중 투자자 기관계", "/api/dostk/mrkcond", "ka10063", {"mrkt_tp": "000", "amt_qty_tp": "1", "invsr": "7", "frgn_all": "0", "smtm_netprps_tp": "0", "stex_tp": "3"}),
    ("종목별 투자자 일별 삼성전자", "/api/dostk/stkinfo", "ka10059", {"dt": "", "stk_cd": "005930", "amt_qty_tp": "2", "trde_tp": "0", "unit_tp": "1"}),
    ("종목별 투자자 일별 SK하이닉스", "/api/dostk/stkinfo", "ka10059", {"dt": "", "stk_cd": "000660", "amt_qty_tp": "2", "trde_tp": "0", "unit_tp": "1"}),
    ("외국인 종목별 매매동향 삼성전자", "/api/dostk/frgnistt", "ka10008", {"stk_cd": "005930"}),
    ("코스피 업종현재가", "/api/dostk/sect", "ka20001", {"mrkt_tp": "0", "inds_cd": "001"}),
    ("코스닥 업종현재가", "/api/dostk/sect", "ka20001", {"mrkt_tp": "1", "inds_cd": "101"}),
    ("코스피 1분봉", "/api/dostk/chart", "ka20005", {"inds_cd": "001", "tic_scope": "1"}),
    ("업종별 투자자 순매수", "/api/dostk/sect", "ka10051", {"mrkt_tp": "0", "amt_qty_tp": "0", "base_dt": "", "stex_tp": "3"}),
    ("장중 투자자별 매매", "/api/dostk/mrkcond", "ka10063", {"mrkt_tp": "000", "amt_qty_tp": "1", "invsr": "6", "frgn_all": "1", "smtm_netprps_tp": "0", "stex_tp": "3"}),
    ("장중 투자자별 매매상위", "/api/dostk/rkinfo", "ka10065", {"trde_tp": "1", "mrkt_tp": "000", "orgn_tp": "9000"}),
    ("신고가", "/api/dostk/stkinfo", "ka10016", {"mrkt_tp": "000", "ntl_tp": "1", "high_low_close_tp": "1", "stk_cnd": "0", "trde_qty_tp": "00000", "crd_cnd": "0", "updown_incls": "0", "dt": "250", "stex_tp": "1"}),
    ("상한가", "/api/dostk/stkinfo", "ka10017", {"mrkt_tp": "000", "updown_tp": "1", "sort_tp": "3", "stk_cnd": "0", "trde_qty_tp": "0000", "crd_cnd": "0", "trde_gold_tp": "0", "stex_tp": "1"}),
    ("실시간 조회순위", "/api/dostk/stkinfo", "ka00198", {"qry_tp": "5"}),
    ("주식기본정보", "/api/dostk/stkinfo", "ka10001", {"stk_cd": "005930"}),
]


def probe(k, gh):
    """키움 REST 조회 후보들을 한 번씩 불러 응답 앞부분을 probe-data 브랜치에 올림(Claude가 읽고 맞춤)."""
    out = {"made": now().strftime("%Y-%m-%d %H:%M:%S"), "results": []}
    for name, path, api, body in PROBES:
        body = {kk: (now().strftime("%Y%m%d") if kk in ("base_dt", "dt") and not v else v) for kk, v in body.items()}
        try:
            d, cont, _ = k.post(path, api, body)
        except Exception as e:
            d, cont = {"error": str(e)}, "N"
        pick3 = lambda v: [x for x in v if isinstance(x, dict) and str(x.get("stk_cd", ""))[:6] in ("005930", "000660", "373220")][:3] or v[:3]
        short = {kk: (pick3(v) if isinstance(v, list) else v) for kk, v in d.items()}
        lens = {kk: len(v) for kk, v in d.items() if isinstance(v, list)}
        out["results"].append({"name": name, "api": api, "path": path, "body": body, "cont": cont, "list_len": lens, "resp": short})
        log(f"[점검] {api} {name}: {d.get('return_code')} {d.get('return_msg', '')} {lens}")
    text = json.dumps(out, ensure_ascii=False, indent=1)
    open(os.path.join(HERE, "out", "probe.json"), "w", encoding="utf-8").write(text)
    if gh.ok():
        old = gh.branch
        gh.branch = "probe-data"
        gh.put({"probe.json": text})
        gh.branch = old
        log("점검 결과를 GitHub probe-data 브랜치에 올렸습니다. Claude에게 '점검 올렸어'라고 알려 주세요.")


def main():
    keys = read_keys()
    k, gh = Kiwoom(keys), GitHub(keys)
    dry = "--dry" in sys.argv or not gh.ok()
    if dry:
        log("GitHub 업로드 없이 out/ 폴더에만 저장합니다" + ("" if "--dry" in sys.argv else " (GITHUB_REPO/GITHUB_TOKEN 비어 있음)"))
    if "--probe" in sys.argv:
        os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
        probe(k, gh)
        return
    if "--backfill" in sys.argv:
        os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
        backfill(k, gh, dry)
        return
    if "--once" in sys.argv:
        run_once(k, gh, dry)
        return
    log("수집 시작 (Ctrl+C 로 멈춤)")
    t0 = now()
    if t0.weekday() < 5 and "09:10" <= t0.strftime("%H:%M") <= "18:00":   # 늦게 켰으면 오전 기록부터 채움
        try:
            os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
            backfill(k, gh, dry)
        except Exception as e:
            log(f"채우기 실패(수집은 계속): {e}")
    last = None
    while True:
        t = now()
        hm = t.strftime("%H:%M")
        if t.weekday() < 5 and not dry:
            try:
                dispatch_due(gh)
            except Exception as e:
                log(f"작업 실행 요청 오류(다음에 다시): {e}")
        if t.weekday() < 5 and START <= hm <= END and time.time() - _tg_last[0] >= TG_EVERY:
            _tg_last[0] = time.time()
            try:
                tg_update(gh, dry)
            except Exception as e:
                log(f"텔레그램 받기 실패(다음에 다시): {e}")
        try:
            sim_minutes(k, gh, dry)
        except Exception as e:
            log(f"종배 시뮬 분봉 실패(내일 다시): {e}")
        if t.weekday() < 5 and START <= hm <= END and hm != last:
            last = hm
            try:
                run_once(k, gh, dry)
            except Exception as e:
                log(f"오류(다음 분에 다시): {e}")
        time.sleep(5)


if __name__ == "__main__":
    main()
