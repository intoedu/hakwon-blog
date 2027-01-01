/* ESC 블로그 센터 — 공통
   화면은 편의일 뿐이고, 실제 차단은 전부 Supabase(RLS·함수)가 서버에서 합니다. */
window.ESC = (function () {
  'use strict';

  var SB_URL = 'https://qkvebwxewttqtcryfycy.supabase.co';
  var SB_KEY = 'sb_publishable_Me_R6M540Fg60nmEVqByTg_p-zD8pxa';

  var A = {
    sb: (window.supabase && window.supabase.createClient)
      ? window.supabase.createClient(SB_URL, SB_KEY) : null,
    ME: null, IS_ADMIN: false, IS_REVIEWER: false, IS_OWNER: false, VIEW_AS: 'admin', SESSION: null,
    PREVIEW_STAFF: null, SELF_NAME: '', SELF_COMMS: [], MY_COMMS: [],
    LEVELS: [], COMMS: [], PEOPLE: [], ORDERS: [], BLOGSTAFF: []
  };

  /* ── 유틸 ── */
  A.$ = function (id) { return document.getElementById(id); };
  A.esc = function (s) {
    return (s == null ? '' : ('' + s))
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  A.won = function (n) { return (Number(n) || 0).toLocaleString('ko-KR'); };
  A.fdate = function (s) {
    if (!s) return '-';
    var d = new Date(s);
    return d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2);
  };
  A.fdt = function (s) {
    if (!s) return '-';
    var d = new Date(s);
    return A.fdate(s) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  };
  /* ⚠️⚠️ 「오늘」은 **한국 날짜**여야 합니다.
     toISOString() 은 UTC 라서 **한국시간 오전 9시에** 날이 바뀝니다. 그래서
     발행일이 오늘인 글도 오전 9시 전에는 「아직 그날이 아닙니다」로 막혔습니다
     (2026-09-02 홍예원 님 신고). 서버도 같은 이유로 blog_today() 를 씁니다.
     한국은 서머타임이 없어 UTC+9 로 고정해도 됩니다. */
  A.KST = 9 * 3600000;
  A.kstNow = function () { return new Date(Date.now() + A.KST); };
  A.today = function () { return A.kstNow().toISOString().slice(0, 10); };
  A.thisMonth = function () { return A.kstNow().toISOString().slice(0, 7); };
  /* 시각(ISO) → 한국 기준 'YYYY-MM'. 정산은 「그 일을 한 날의 달」로 잡습니다 (서버 payout_close 와 같은 규칙) */
  A.kstMonth = function (ts) {
    if (!ts) return '';
    var t = Date.parse(ts); if (isNaN(t)) return '';
    return new Date(t + 9 * 3600000).toISOString().slice(0, 7);
  };
  A.dday = function (d) {
    if (!d) return null;
    return Math.round((new Date(d + 'T00:00:00') - new Date(A.today() + 'T00:00:00')) / 86400000);
  };

  /* ── 받은 사진을 「올린 때」로 묶습니다 ──
     🔴 blog_orders 에는 사진을 **언제** 받았는지 적는 칸이 없습니다. 대신 고객이
     올릴 때 파일 이름 앞에 그 시각을 밀리초로 붙입니다 (status.html wireUpload:
     `k-<열쇠>/<밀리초>-001.jpg`). 한 번에 올린 사진은 밀리초가 같아서,
     파일 이름만으로 「언제 받은 묶음인지」를 되살릴 수 있습니다.
     ⚠️ 올리는 쪽의 파일 이름 규칙을 바꾸면 이 묶음도 같이 깨집니다. */
  A.picStamp = function (path) {
    var m = String(path || '').split('?')[0].match(/\/(\d{13})-[^/]*$/);
    return m ? Number(m[1]) : 0;
  };
  /* [{ at: 밀리초(이름에 없으면 0), paths: [...] }] — 최근에 받은 묶음이 먼저 */
  A.picGroups = function (paths) {
    var box = {}, keys = [];
    (paths || []).forEach(function (p) {
      var k = A.picStamp(p);
      if (!box[k]) { box[k] = []; keys.push(k); }
      box[k].push(p);
    });
    keys.sort(function (a, b) { return b - a; });
    return keys.map(function (k) { return { at: Number(k), paths: box[k] }; });
  };
  /* 「2026.10.21 20장 · 2026.08.05 52장」 — 요약은 **날짜 단위**로 합칩니다.
     같은 날 두 번에 나눠 보내와도 한 줄로 보이게요. 몇 시에 받았는지는
     사진 보기 화면의 묶음 띠에 그대로 나옵니다. */
  A.picGroupText = function (paths) {
    var box = {}, keys = [];
    A.picGroups(paths).forEach(function (g) {
      var d = g.at ? A.fdate(g.at) : '받은 날 모름';
      if (!box[d]) { box[d] = 0; keys.push(d); }
      box[d] += g.paths.length;
    });
    return keys.map(function (d) { return d + ' ' + box[d] + '장'; }).join(' · ');
  };
  /* 가장 최근에 받은 날 — 없거나 이름에 시각이 없으면 빈 글자 */
  A.picLastDate = function (paths) {
    var g = A.picGroups(paths)[0];
    return (g && g.at) ? A.fdate(g.at) : '';
  };

  /* -- 날짜로 정한 기한은 그날 22:00 까지입니다 (2026-10-04 전 팀 공통 결정) --
     🔴 **원고 마감(권장일)에만** 씁니다. 주문 마감은 그대로 자정까지입니다 —
        약관 제2조 6호가 「의뢰 시작일 + 30일」이라 시각을 당기면 약관보다 불리해집니다.
     서버 blog_due_past() 와 같은 규칙입니다 — 한쪽만 고치지 마세요. */
  A.DUE_HOUR = 22;
  A.duePast = function (d) {
    var n = A.dday(d);
    if (n == null) return false;
    if (n !== 0) return n < 0;
    return A.kstNow().getUTCHours() >= A.DUE_HOUR;    /* kstNow 는 한국 시각을 UTC 자리에 담습니다 */
  };

  var tTimer;
  A.toast = function (m) {
    var t = A.$('toast'); t.textContent = m; t.classList.add('on');
    clearTimeout(tTimer); tTimer = setTimeout(function () { t.classList.remove('on'); }, 2800);
  };
  A.msg = function (boxId, text, kind) {
    var b = A.$(boxId); if (!b) return;
    b.innerHTML = text ? '<div class="msg ' + (kind || 'err') + '">' + A.esc(text) + '</div>' : '';
  };
  A.levelOf = function (lv) {
    return A.LEVELS.filter(function (x) { return x.lv === lv; })[0] || { lv: lv, name: lv + '단계', rate: 0 };
  };
  A.lvBadge = function (lv) {
    return '<span class="lv' + (lv >= 5 ? ' l5' : lv === 4 ? ' l4' : '') + '">' + lv + '</span>';
  };
  A.commName = function (id) {
    if (!id) return 'ESC';        /* 공동체가 비어 있으면 ESC 소속입니다 */
    var f = A.COMMS.filter(function (c) { return c.id === id; })[0];
    return f ? f.name : '-';
  };
  A.empty = function (t) { return '<div class="empty">' + A.esc(t) + '</div>'; };

  /* ── 네이버 아이디 정리 ──
     ⚠️ 네이버 아이디는 **소문자만** 씁니다. 대문자로 적어 내시면 blog.naver.com/Haeun_726 처럼
     열리지 않는 주소가 만들어집니다(실제로 신청자 여럿이 그랬습니다).
     주소를 통째로 붙여넣는 분도 많아서 앞뒤를 털어 냅니다.
     ⚠️ 서버의 blogger_norm_nid() 와 **같은 규칙**입니다 — 한쪽만 고치면 어긋납니다. */
  A.normNid = function (t) {
    return String(t || '')
      .trim()
      .replace(/^(https?:\/\/)?(m\.)?blog\.naver\.com\//i, '')
      .replace(/[/?#].*$/, '')
      .trim()
      .toLowerCase();
  };
  A.NID_OK = /^[a-z0-9_-]{3,20}$/;

  /* ── 이웃 수 표시 ──
     ⚠️ 이웃 수를 **비공개로 해 둔 블로그가 많습니다**(본인이 껐습니다). 그때 칸을 비워 두면
     「아직 안 열어봤다」와 구분이 안 됩니다.
     새 칸을 만들지 않고 이미 있는 두 값의 조합으로 나타냅니다 —
     `neighbors` 는 비었는데 `neighbors_checked_at` 이 찍혀 있으면 = **열어봤지만 비공개**. */
  A.nbText = function (p) {
    if (!p) return '-';
    if (p.neighbors != null) return A.won(p.neighbors);
    if (p.neighbors_checked_at) return '비공개';
    return p.neighbors_band || '-';
  };

  /* ── 검색 순위 ──
     한참 내려도 글이 안 보이는 경우가 많습니다. 그때 칸을 비워 두면 「아직 안 재봤다」와
     구분이 안 됩니다. 그래서 **999 를 「50위 밖」**이라는 뜻으로 씁니다.
     ⚠️ status.html 은 바깥 파일을 안 쓰므로 거기에도 같은 규칙이 따로 적혀 있습니다. */
  A.RANK_OUT = 999;
  A.rankText = function (n) {
    if (n == null || n === '') return '';
    return Number(n) >= A.RANK_OUT ? '50위 밖' : n + '위';
  };

  /* ── 광고 표시 문구 고르기 ──
     ⚠️ 예전에는 글 순번(seq)으로 골랐습니다. 그런데 글은 순번대로 돌아가며 배정되기 때문에,
     블로거 수가 문구 수의 약수가 되면(문구 20개에 블로거 10명·5명·4명…) 한 사람이
     늘 같은 문구만 받게 됩니다. 그러면 그 블로그의 글이 전부 같은 꼬리표를 달게 되고,
     블로그 자체가 광고 채널로 분류될 위험이 커집니다 — 문구를 여러 개 둔 이유가 사라집니다.
     그래서 글 id를 섞은 값으로 고릅니다. 사람 수와 무관하고, 같은 글은 언제 봐도 같은 문구입니다.

     ⚠️ 곱셈은 Math.imul 로 합니다. 그냥 `h * 16777619` 로 하면 32비트를 넘어가면서
     아래 자릿수가 뭉개져, 20으로 나눈 나머지가 몇몇 값에만 몰립니다(실측 10~160배 편차).
     마지막 섞기(avalanche) 세 줄도 같은 이유로 필요합니다. */
  A.adIndex = function (id, n) {
    var h = 2166136261, s = String(id || ''), i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 2246822507);
    h ^= h >>> 13; h = Math.imul(h, 3266489909);
    h = (h ^ (h >>> 16)) >>> 0;
    return n > 0 ? h % n : 0;
  };
  A.adLine = function (p) {
    var L = A.AD_LINES || [];
    if (!L.length) return '';
    return L[A.adIndex(p && p.id, L.length)];
  };

  /* ── 사진 여러 장을 ZIP 하나로 묶어 내려받기 ──
     한 장씩 우클릭해서 받으면 72장이면 72번입니다. 관리자(꼬리표용 전체)와
     블로거(자기 글 몫 5~8장) 양쪽에서 씁니다.
     바깥 라이브러리를 안 쓰려고 압축 없이(store) 담습니다 — 어차피 JPEG 라 더 안 줄어듭니다.
     ⚠️ 한글 파일 이름이 깨지지 않으려면 general purpose flag 에 0x0800(UTF-8) 을 켜야 합니다. */
  var CRCT = null;
  function crc32(buf) {
    if (!CRCT) {
      CRCT = new Int32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRCT[n] = c;
      }
    }
    var crc = -1;
    for (var i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ CRCT[(crc ^ buf[i]) & 0xFF];
    return (crc ^ -1) >>> 0;
  }
  function zipStore(files) {                 /* [{name, data:Uint8Array}] → Blob */
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var nameBuf = enc.encode(f.name), c = crc32(f.data), len = f.data.length;
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0, true);
      lh.setUint32(14, c, true); lh.setUint32(18, len, true); lh.setUint32(22, len, true);
      lh.setUint16(26, nameBuf.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nameBuf, f.data);

      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, 0, true); ch.setUint16(14, 0, true);
      ch.setUint32(16, c, true); ch.setUint32(20, len, true); ch.setUint32(24, len, true);
      ch.setUint16(28, nameBuf.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true);
      ch.setUint16(34, 0, true); ch.setUint16(36, 0, true); ch.setUint32(38, 0, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nameBuf);
      offset += 30 + nameBuf.length + len;
    });
    var cSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(4, 0, true); end.setUint16(6, 0, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cSize, true); end.setUint32(16, offset, true); end.setUint16(20, 0, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  }
  /* ── 누운 사진 바로 세우기 ──
     학원이 보낸 사진 중에는 방향 정보가 없어 90도 누운 것이 섞여 있습니다.
     화면에서만 돌려 보여주면 블로거가 받는 파일은 그대로 누워 있으므로,
     내려받을 때 **파일 자체를 다시 그려서** 바로 선 채로 내보냅니다. */
  A.rotateBlob = async function (blob, deg) {
    deg = ((Number(deg) || 0) % 360 + 360) % 360;
    if (!deg) return blob;
    var bmp;
    try { bmp = await createImageBitmap(blob); } catch (e) { return blob; }
    var swap = (deg === 90 || deg === 270);
    var w = swap ? bmp.height : bmp.width, h = swap ? bmp.width : bmp.height;
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d');
    cx.translate(w / 2, h / 2);
    cx.rotate(deg * Math.PI / 180);
    cx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
    if (bmp.close) bmp.close();
    return await new Promise(function (res) {
      cv.toBlob(function (b) { res(b || blob); }, 'image/jpeg', 0.92);
    });
  };

  /* items = [{url, name, rotate}] · onStep(현재, 전체) 로 진행 상황을 알려줍니다 */
  A.zipDownload = async function (items, zipName, onStep) {
    var files = [];
    for (var i = 0; i < items.length; i++) {
      if (onStep) onStep(i + 1, items.length);
      var res = await fetch(items[i].url);
      if (!res.ok) continue;
      var name = items[i].name, body = await res.blob();
      if (items[i].rotate) {
        body = await A.rotateBlob(body, items[i].rotate);
        name = name.replace(/\.(png|webp|heic)$/i, '.jpg');   /* 다시 그리면 JPEG 입니다 */
      }
      files.push({ name: name, data: new Uint8Array(await body.arrayBuffer()) });
    }
    if (!files.length) throw new Error('한 장도 받지 못했습니다');
    var url = URL.createObjectURL(zipStore(files));
    var a = document.createElement('a');
    a.href = url; a.download = zipName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return files.length;
  };

  /* ── 이 글에 달 태그 고르기 ──
     예전엔 「7~10개」라고만 적어 두고 블로거가 알아서 달았습니다. 그러면
     ①학원이 강조하는 말이 태그에 안 들어가고 ②50편이 전부 같은 태그를 달아
     한 학원 글끼리 묶여 버립니다. 그래서 세 갈래로 만들어 내려 줍니다.
       ① 고정 태그 — 학원명·지역처럼 모든 글에 들어가야 하는 것
       ② 그 글 검색어 — 제목에 쓰는 말을 붙여서 하나
       ③ 소재 태그 — 그 글이 다루는 이야기에만 붙는 것
       ④ 돌려쓰는 태그 — 글 순번으로 밀어가며 뽑아, 글마다 조합이 달라지게
     ⚠️ 순번을 한 칸씩 밀면 옆 글과 거의 같아지므로 뽑는 개수만큼 건너뜁니다
     (사진 고르기와 같은 이유입니다). */
  A.tagsFor = function (p, max) {
    max = max || 10;
    var cfg = (p && p.tags) || {}, out = [], seen = {};
    function add(t) {
      t = String(t == null ? '' : t).trim().replace(/^#+/, '').replace(/\s+/g, ' ');
      if (!t || seen[t] || out.length >= max) return;
      seen[t] = 1; out.push(t);
    }
    (cfg.fixed || []).forEach(add);
    if (p && p.keyword) add(String(p.keyword).replace(/\s+/g, ''));
    (p && p.topic_tags || []).forEach(add);

    var pool = (cfg.pool || []).filter(function (t) {
      return t && !seen[String(t).trim().replace(/^#+/, '')];
    });
    if (pool.length) {
      var want = Math.max(0, max - out.length);
      var step = Math.max(1, want);
      var start = (((p && p.seq || 1) - 1) * step) % pool.length;
      for (var i = 0; i < pool.length && out.length < max; i++) add(pool[(start + i) % pool.length]);
    }
    return out;
  };

  /* 유튜브 주소에서 영상 id 뽑기 (youtu.be · watch?v= · embed · shorts · live) */
  A.ytId = function (url) {
    var m = String(url || '')
      .match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : '';
  };
  /* 다음모션 주소에서 영상 id 뽑기 — 짧은 주소(dai.ly/…) · /video/… · 플레이어 주소를 다 받습니다.
     ⚠️ 유튜브를 먼저 보고 아니면 여기로 옵니다 — 유튜브는 ?v=, 다음모션은 ?video= 라 안 겹칩니다. */
  A.dmId = function (url) {
    var m = String(url || '')
      .match(/(?:dai\.ly\/|dailymotion\.com\/video\/|[?&]video=)([A-Za-z0-9]{5,})/);
    return m ? m[1] : '';
  };

  /* 자료 목록의 썸네일 — 유튜브·다음모션이 주는 그림을 그대로 씁니다.
     못 불러오면(주소가 둘 다 아니거나 그림이 막히면) 원래 ▶ 네모로 돌아갑니다. */
  A.vidThumb = function (url) {
    var yt = A.ytId(url);
    if (yt) return '<div class="thumb"><img src="https://i.ytimg.com/vi/' + A.esc(yt) + '/mqdefault.jpg"'
      + ' alt="" referrerpolicy="no-referrer" onerror="this.remove()"><span class="pl">▶</span></div>';
    var dm = A.dmId(url);
    if (dm) return '<div class="thumb"><img src="https://www.dailymotion.com/thumbnail/video/' + A.esc(dm) + '"'
      + ' alt="" referrerpolicy="no-referrer" onerror="this.remove()"><span class="pl">▶</span></div>';
    return '<div class="thumb">▶</div>';
  };

  /* 서버가 막으면 예외가 올라옵니다 */
  A.rpc = async function (fn, args) {
    var r = await A.sb.rpc(fn, args);
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  A.sel = async function (table, q) {
    var b = A.sb.from(table).select(q && q.select ? q.select : '*');
    if (q && q.eq) Object.keys(q.eq).forEach(function (k) { b = b.eq(k, q.eq[k]); });
    if (q && q.order) b = b.order(q.order, { ascending: q.asc !== false });
    var r = await b;
    if (r.error) { console.warn(table, r.error.message); return []; }
    return r.data || [];
  };

  /* 상태 이름 */
  A.ST = {
    pending: ['기다리는 중', 'c-off'], assigned: ['배정됨', 'c-info'],
    /* 「쓰는 중(writing)」은 바꾸는 화면이 없어 한 번도 안 쓰였습니다 — 9/17 배정됨과 같은 이름으로 합침 */
    writing: ['배정됨', 'c-info'], submitted: ['원고 냄', 'c-info'],
    rework: ['다시 쓰기', 'c-bad'], approved: ['원고 통과', 'c-info'],
    published: ['올림 · 확인 전', 'c-info'], verified: ['확인 끝', 'c-ok'],
    paid: ['정산 완료', 'c-ok'], cancelled: ['취소', 'c-off']
  };
  A.stChip = function (s) {
    var x = A.ST[s] || [s, 'c-off'];
    return '<span class="chip ' + x[1] + '">' + x[0] + '</span>';
  };

  /* ── 화면 전환 ── */
  A.gate = function (id) {
    A.$('app').classList.add('hide');
    A.$('gate').classList.remove('hide');
    ['g-loading', 'g-login', 'g-signup', 'g-pending', 'g-rejected', 'g-paused', 'g-nostaff', 'g-birth', 'g-agree']
      .forEach(function (g) { A.$(g).classList.toggle('hide', g !== id); });
  };
  /* 어느 얼굴로 들어갈지 — 'admin' 이면 전체, 'reviewer' 면 검수만.
     관리자는 위쪽 전환 버튼으로 검수자 화면을 미리 볼 수 있습니다(서버 권한은 그대로). */
  /* ── 블로거를 겸하는 «검수자»의 내 블로거 화면 (2026-11-27 · 블로그-1127-4) ──
     관리자는 [블로거] → 자기 이름으로 들어가지만, 검수자는 그 길이 없었습니다.
     검수자에게는 [검수] [내 블로거 화면] 두 단추만 줍니다. 남의 화면을 고르는 칸은 주지 않습니다. */
  A.canMe = function () { return !A.IS_ADMIN && A.IS_REVIEWER && !!A.ME; };

  A.applyView = function (mode) {
    if (mode === 'me') { A.openMyBlogger(); return; }
    A.SELF_BLOG = false;
    A.VIEW_AS = mode;
    var rev = mode === 'reviewer', blg = mode === 'blogger';
    A.$('navAdmin').classList.toggle('hide', rev || blg);
    A.$('navReviewer').classList.toggle('hide', !rev);
    A.$('navBlogger').classList.toggle('hide', !blg);
    var W = A.WORDS();
    A.$('meRole').textContent = rev ? (A.isRv() ? '리뷰 확인 담당' : '블로그 원고 검수자')
      : blg ? W.who + ' 화면 보는 중'
      : (A.isRv() ? '리뷰 센터 관리자' : '블로그 센터 관리자');

    var sw = A.$('viewSwitch');
    if (sw) sw.classList.toggle('hide', !(A.IS_ADMIN || A.canMe()));
    /* 검수자(관리자 아님)에게는 [검수] [내 블로거 화면] 만 */
    document.querySelectorAll('[data-view-btn="admin"],[data-view-btn="blogger"]').forEach(function (b) {
      b.classList.toggle('hide', !A.IS_ADMIN);
    });
    var meB = document.querySelector('[data-view-btn="me"]');
    if (meB) meB.classList.toggle('hide', !A.canMe());
    var rvB = document.querySelector('[data-view-btn="reviewer"]');
    if (rvB) rvB.textContent = A.IS_ADMIN ? '검수자' : '검수';
    var vh = A.$('vswHint');
    if (vh) vh.classList.toggle('hide', !A.IS_ADMIN);
    var mb = A.$('myBlogBar');
    if (mb) mb.classList.add('hide');
    /* ⚠️ 갈래 고르는 칸은 검수자·블로거 화면을 볼 때도 남겨 둡니다.
       안 그러면 「리뷰어 화면을 보려고 블로거로 바꾸는 순간 갈래를 못 바꾸는」 막다른 길이 됩니다. */
    var tsw = A.$('trackSw');
    if (tsw) tsw.classList.toggle('hide', !A.IS_ADMIN);
    A.paintTrackWords();
    document.querySelectorAll('[data-view-btn]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.viewBtn === mode);
    });
    /* 검수자에게는 관리자 전용 조각을 숨깁니다 (서버에서도 막혀 있습니다) */
    document.querySelectorAll('[data-adminonly]').forEach(function (el) {
      el.classList.toggle('hide', rev || blg);
    });

    /* 🔴 관리자가 아닌 검수자는 «자기» 검수 화면으로만 갑니다 — 남의 화면 미리보기를 거치지 않습니다.
       (예전 그대로 두면 [검수]를 다시 누를 때 검수자 목록 첫 사람 화면이 열릴 수 있었습니다) */
    if (rev && !A.IS_ADMIN) {
      ['previewWho', 'previewFind', 'previewBar'].forEach(function (k) {
        var el = A.$(k); if (el) el.classList.add('hide');
      });
      A.PREVIEW_STAFF = null;
      A.MY_COMMS = A.SELF_COMMS || [];
      A.$('meName').textContent = A.SELF_NAME
        || (A.SESSION && A.SESSION.user ? A.SESSION.user.email : '-');
      if (A.refreshReview) A.refreshReview();
      A.openApp(A.reviewScreen());
      A.paintMyBlogBar();
      return;
    }

    var pw = A.$('previewWho');
    if (pw) pw.classList.toggle('hide', !(rev || blg));
    /* 블로거가 서른 명이 넘어가면 드롭다운에서 찾기가 힘듭니다 — 이름으로 좁힙니다 */
    var pf = A.$('previewFind');
    if (pf) pf.classList.toggle('hide', !blg);
    A.$('previewBar').classList.toggle('hide', !(rev || blg));

    if (rev || blg) { A.fillPreviewWho(mode); return; }  /* 화면 열기는 미리보기 쪽에서 */

    /* 관리자로 돌아올 때는 남의 흔적을 반드시 지웁니다.
       (안 지우면 이름·담당 공동체가 아까 보던 사람 것으로 남습니다) */
    A.PREVIEW_STAFF = null;
    A.MY_COMMS = A.SELF_COMMS || [];
    A.$('meName').textContent = A.SELF_NAME
      || (A.SESSION && A.SESSION.user ? A.SESSION.user.email : '-');
    if (A.refreshReview) A.refreshReview();
    A.openApp('dash');
  };

  /* 검수자의 내 블로거 화면 열기 — 블로거 관문(상태 → 생년월일 → 동의)은 그대로 거칩니다.
     🔑 잠그지 않습니다. 관리자가 자기 이름을 골랐을 때(loadBloggerPreview 의 «자기 자신»)와 같은 화면입니다.
        서버는 my_posts 뷰 · RPC 가 전부 auth.uid() 기준이라 남의 것은 어차피 못 건드립니다. */
  A.openMyBlogger = async function (screen) {
    var me = A.ME;
    if (!me) return;
    if (me.status !== 'approved') {
      A.toast(me.status === 'paused' ? '지금은 블로거 활동을 쉬는 중이라 내 블로거 화면을 열 수 없습니다'
        : me.status === 'rejected' ? '블로거 신청이 반려된 계정이라 내 블로거 화면이 없습니다'
        : '블로거 승인을 기다리는 중입니다. 승인되면 열립니다');
      return;
    }
    function later() { try { sessionStorage.setItem('esc_want_me', screen || 'b-inbox'); } catch (e) {} }
    if (!me.birth_date) {           /* 저장하면 boot 가 다시 돌고, 아래 esc_want_me 를 보고 이리로 옵니다 */
      later();
      A.$('bdWho').textContent = (me.name || '') + ' · ' + (me.email || '');
      A.gate('g-birth'); return;
    }
    if (!me.terms_agreed_at) {
      later();
      A.$('agWho').textContent = (me.name || '') + ' · ' + (me.email || '');
      A.gate('g-agree'); return;
    }
    A.VIEW_AS = 'blogger'; A.SELF_BLOG = true; A.PREVIEW_STAFF = null;
    A.$('navAdmin').classList.add('hide');
    A.$('navReviewer').classList.add('hide');
    A.$('navBlogger').classList.remove('hide');
    ['previewWho', 'previewFind', 'previewBar', 'myBlogBar'].forEach(function (k) {
      var el = A.$(k); if (el) el.classList.add('hide');
    });
    document.querySelectorAll('[data-adminonly]').forEach(function (el) { el.classList.add('hide'); });
    document.querySelectorAll('[data-view-btn]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.viewBtn === 'me');
    });
    A.$('meName').textContent = me.name || '';
    A.$('meRole').textContent = '내 블로거 화면';
    /* 지금 갈래 그대로 엽니다 — 저장된 값을 읽으면 같은 브라우저를 쓴 관리자 갈래로 바뀔 수 있습니다 */
    A.setTrack(A.TRACK || 'blog', false);
    A.openApp('b-inbox');
    await A.loadBlogger();
    if (screen && screen !== 'b-inbox') A.show(screen);
  };

  /* 검수 화면 위에 «내 블로거 화면에 맡은 글 N편» 한 줄 — 알림톡 링크는 늘 센터 첫 주소라
     (승인받은 템플릿의 고정 글자) 어느 화면으로 갈지 담을 수 없습니다. 그래서 여기서 알려 줍니다. */
  A.paintMyBlogBar = async function () {
    var bar = A.$('myBlogBar');
    if (!bar || !A.canMe() || !A.ME || A.ME.status !== 'approved') { if (bar) bar.classList.add('hide'); return; }
    var r = await A.sb.from('my_posts').select('id,status');
    var n = ((r && r.data) || []).filter(function (p) {
      return ['assigned', 'writing', 'rework', 'approved'].indexOf(p.status) >= 0;
    }).length;
    if (A.VIEW_AS !== 'reviewer') return;       /* 기다리는 사이 화면을 바꿨으면 그대로 둡니다 */
    var nb = A.$('myBlogN'); if (nb) nb.textContent = n;
    bar.classList.toggle('hide', !n);
  };

  /* 누구 눈으로 볼지 고르기 — 블로거면 블로거 목록, 검수자면 블로그 스태프 목록 */
  A.PREVIEW_BLOG = null;       /* 지금 화면에 열려 있는 블로거 — 이름을 치는 동안 목록과 화면이 달라도 이 값이 맞습니다 */

  function pvBloggers() {
    return A.PEOPLE.filter(function (p) { return p.status === 'approved'; })
      .map(function (p) { return { id: p.id, name: p.name, sub: A.commName(p.community_id) }; });
  }
  function pvNorm(v) { return String(v || '').replace(/\s+/g, '').toLowerCase(); }
  /* 이름 찾기 — 이름이 똑같은 사람이 먼저, 그다음이 일부만 맞는 사람 */
  function pvMatch(q) {
    var k = pvNorm(q), all = pvBloggers();
    return {
      same: all.filter(function (p) { return pvNorm(p.name) === k; }),
      part: all.filter(function (p) { var n = pvNorm(p.name); return n !== k && n.indexOf(k) >= 0; })
    };
  }
  function pvOptions(list) {
    return list.map(function (p) {
      return '<option value="' + p.id + '">' + A.esc(p.name)
        + (p.sub ? ' · ' + A.esc(p.sub) : '') + '</option>';
    }).join('');
  }
  /* 이름을 치는 동안 — 목록만 좁히고 화면은 바꾸지 않습니다 (여는 것은 엔터나 목록에서 고를 때).
     보고 있던 사람이 이름에 안 맞으면 맨 위에 안내 한 줄을 둡니다. 안 그러면 목록 첫 사람이
     이미 골라진 것처럼 보여, 그 사람을 눌러도 아무 일이 없습니다. */
  function pvPaint() {
    var pw = A.$('previewWho'), q = A.$('previewFind').value;
    var m = pvNorm(q) ? pvMatch(q) : { same: [], part: pvBloggers() };
    var list = m.same.concat(m.part);
    var on = list.some(function (p) { return p.id === A.PREVIEW_BLOG; });
    pw.innerHTML = (on ? '' : '<option value="">'
      + (list.length ? list.length + '명 · 엔터를 누르거나 고르세요' : '그런 이름의 블로거가 없습니다') + '</option>')
      + pvOptions(list);
    pw.value = on ? A.PREVIEW_BLOG : '';
    pw.dataset.filled = '';
  }

  A.fillPreviewWho = function (mode) {
    var pw = A.$('previewWho'); if (!pw) return;
    var blg = mode === 'blogger';
    if (blg && A.$('previewFind')) A.$('previewFind').value = '';
    var list = blg ? pvBloggers()
      : A.BLOGSTAFF.map(function (s) {
        return { id: s.id, name: s.name || s.email, sub: s.blogRole };
      });

    if (!list.length) {
      pw.innerHTML = '<option value="">' + (blg ? '승인된 블로거가 없습니다' : '검수자·관리자가 없습니다') + '</option>';
      pw.dataset.filled = '';
      A.$('previewBar').classList.add('hide');
      A.openApp(blg ? 'b-inbox' : A.reviewScreen());
      return;
    }

    /* 다시 채우기 전에 기억해 둡니다 (이름을 치다 만 상태면 칸이 비어 있을 수 있습니다) */
    var cur = pw.value || (blg ? A.PREVIEW_BLOG : '');
    var key = mode + ':' + list.map(function (p) { return p.id; }).join(',');
    if (pw.dataset.filled !== key) {
      pw.innerHTML = pvOptions(list);
      pw.dataset.filled = key;
    }
    pw.onchange = function () { if (this.value) A.pickPreview(A.VIEW_AS, this.value); };
    function has(id) { return !!id && list.some(function (p) { return p.id === id; }); }

    /* 「이 사람 화면으로 가기」로 들어온 경우 그 사람을 먼저 봅니다.
       (안 그러면 첫 사람을 한 번 열고 나서 다시 여는 헛걸음이 생깁니다) */
    var want = A.PREVIEW_WANT; A.PREVIEW_WANT = null;
    if (has(want)) { A.pickPreview(mode, want); return; }

    /* 관리자가 승인된 블로거이기도 하면 [블로거]를 누를 때마다 본인 화면이 먼저입니다 (2026-12-29 · 블로그-1229-7) */
    var me = A.SESSION && A.SESSION.user ? A.SESSION.user.id : null;
    if (blg && has(me)) { A.pickPreview(mode, me); return; }

    /* 아까 고른 사람이 목록에 아직 있으면 그 사람을 그대로 봅니다.
       (예전엔 무조건 첫 사람을 열어서, 고른 이름과 화면이 어긋났습니다) */
    A.pickPreview(mode, has(cur) ? cur : list[0].id);
  };

  if (A.$('previewFind')) {
    A.$('previewFind').oninput = function () { if (A.VIEW_AS === 'blogger') pvPaint(); };
    A.$('previewFind').onkeydown = function (e) {
      /* 한글 글자를 완성하는 엔터는 넘깁니다 (사파리는 isComposing 대신 229 로 옵니다) */
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      if (A.VIEW_AS !== 'blogger' || !pvNorm(this.value)) return;
      e.preventDefault();
      var m = pvMatch(this.value);
      if (m.same.length > 1) {
        A.toast('이름이 똑같은 블로거가 ' + m.same.length + '명입니다. 아래 목록에서 골라 주세요');
        return;
      }
      var who = m.same[0] || m.part[0];
      if (!who) { A.toast('그런 이름의 블로거가 없습니다'); return; }
      A.pickPreview('blogger', who.id);
    };
  }

  A.pickPreview = function (mode, id) {
    var pw = A.$('previewWho');
    /* 화면이 열리면 이름 칸을 비우고 목록을 전체로 되돌립니다 */
    if (mode === 'blogger') {
      A.PREVIEW_BLOG = id;
      if (pw && A.$('previewFind') && A.$('previewFind').value) { A.$('previewFind').value = ''; pvPaint(); }
    }
    if (pw && pw.value !== id) pw.value = id;   /* 고른 칸과 화면을 항상 맞춥니다 */
    if (mode === 'blogger') { A.loadBloggerPreview(id); return; }

    /* 검수자·관리자 — 그 사람 직분에 맞는 사이드바를 보여줍니다 */
    var s = A.BLOGSTAFF.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    A.PREVIEW_STAFF = id;
    A.MY_COMMS = s.comms || [];                   /* 검수 화면 형광펜이 이 사람 기준이 됩니다 */
    if (A.refreshReview) A.refreshReview();
    var full = s.blogRole !== '검수자';           /* 관리자·최고관리자면 전체 화면 */
    A.$('navAdmin').classList.toggle('hide', !full);
    A.$('navReviewer').classList.toggle('hide', full);
    A.$('meName').textContent = s.name || s.email;
    A.$('meRole').textContent = s.blogRole + ' 화면 보는 중';
    A.$('previewName').textContent = (s.name || s.email) + ' (' + s.blogRole + ')';
    document.querySelectorAll('[data-adminonly]').forEach(function (el) {
      el.classList.toggle('hide', !full);
    });
    A.openApp(full ? 'dash' : A.reviewScreen());
  };

  A.openApp = function (screen) {
    A.$('gate').classList.add('hide');
    A.$('app').classList.remove('hide');
    A.show(screen);
  };
  A.show = function (name) {
    document.querySelectorAll('.screen').forEach(function (s) {
      s.classList.toggle('on', s.dataset.screen === name);
    });
    document.querySelectorAll('.nav[data-go]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.go === name);
    });
    window.scrollTo(0, 0);
    A.navOpen(false);
    /* 📱 폰 윗줄에 지금 보는 화면 이름을 띄웁니다 (숫자·개수 표시는 빼고 글자만) */
    var cur = document.querySelector('.nav.on[data-go]:not(.hide)')
      || document.querySelector('.screen.on .head h1');
    var mt = A.$('mbarTitle');
    if (mt && cur) {
      var t = cur.cloneNode(true);
      t.querySelectorAll('.n,.cnt').forEach(function (x) { x.remove(); });
      mt.textContent = t.textContent.replace(/\s+/g, ' ').trim() || '블로그 센터';
    }
    /* 📖 지침은 관리자·검수자·블로거가 모두 보므로 여기서 불러 줍니다
       (admin.js 의 onShow 는 블로거를 막습니다) */
    if (name === 'guide') A.loadGuide();
    if (A.onShow) A.onShow(name);
  };

  /* ── 📱 폰 메뉴 서랍 (820px 이하에서만 보입니다 — app.css .mbar / .sideback) ──
     메뉴를 누르면 A.show 에서 닫힙니다. 갈래 전환·화면 바꾸기는 메뉴가 바뀌는 것이라 열어 둡니다. */
  A.navOpen = function (open) {
    var on = document.body.classList.toggle('navopen', !!open);
    var b = A.$('navToggle');
    if (b) { b.setAttribute('aria-expanded', on ? 'true' : 'false');
             b.setAttribute('aria-label', on ? '메뉴 닫기' : '메뉴 열기'); }
  };
  document.addEventListener('click', function (e) {
    if (e.target.closest('#navToggle')) { A.navOpen(!document.body.classList.contains('navopen')); return; }
    if (e.target.closest('#sideBack') || e.target.closest('[data-pwme]')) A.navOpen(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('navopen')) A.navOpen(false);
  });
  /* 창을 넓히면 서랍 상태를 풉니다 (안 그러면 스크롤이 잠긴 채 남습니다) */
  window.addEventListener('resize', function () {
    if (window.innerWidth > 820 && document.body.classList.contains('navopen')) A.navOpen(false);
  });

  /* 📱 옆으로 밀어 볼 표가 더 있는지 — 있으면 .tblscroll 에 .more (app.css 에서 오른쪽 끝을 흐리게) */
  function tblMore(el) {
    el.classList.toggle('more', el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }
  var tblRaf = 0;
  function tblMoreAll() {
    if (tblRaf) return;
    tblRaf = requestAnimationFrame(function () {
      tblRaf = 0;
      document.querySelectorAll('.tblscroll').forEach(tblMore);
    });
  }
  document.addEventListener('scroll', function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains('tblscroll')) tblMore(t);
  }, true);
  window.addEventListener('resize', tblMoreAll);
  if (window.MutationObserver) {
    new MutationObserver(tblMoreAll).observe(document.documentElement, { childList: true, subtree: true });
  }

  /* ── 📖 지침 ──
     🔴 저장소(GitHub Pages)에 두면 주소만 알면 로그인 없이 열립니다.
     그래서 DB(guides 표)에 담고, 로그인한 사람의 역할만큼만 내어 줍니다.
     가리는 것은 화면이 아니라 **서버 RLS** 입니다 — 화면을 속여도 안 보입니다. */
  A.GUIDES = [];
  var GUIDE_PICK = '';
  A.loadGuide = async function () {
    var body = A.$('guideBody'); if (!body) return;
    body.innerHTML = '<div class="mono">불러오는 중…</div>';
    var r = await A.sb.from('guides').select('*').order('role');
    if (r.error) {
      body.innerHTML = '<div class="note bad">지침을 불러오지 못했습니다: ' + A.esc(r.error.message) + '</div>';
      return;
    }
    A.GUIDES = r.data || [];
    if (!A.GUIDES.length) {
      body.innerHTML = '<div class="empty">보실 수 있는 지침이 아직 없습니다.</div>';
      A.$('guideTabs').innerHTML = '';
      return;
    }
    if (!GUIDE_PICK || !A.GUIDES.some(function (g) { return g.role === GUIDE_PICK; })) {
      GUIDE_PICK = A.GUIDES[0].role;
    }
    A.paintGuide();

    /* 관리자만 「올리기」 칸이 보입니다 */
    var box = A.$('guideEditBox');
    if (box) {
      box.classList.toggle('hide', !A.IS_ADMIN);
      if (A.IS_ADMIN) {
        A.$('guideEditRole').innerHTML = A.GUIDES.map(function (g) {
          return '<option value="' + A.esc(g.role) + '">' + A.esc(g.title) + '</option>';
        }).join('');
        A.$('guideEditRole').onchange = function () {
          var g = A.GUIDES.filter(function (x) { return x.role === this.value; }.bind(this))[0];
          A.$('guideEditHtml').value = g ? (g.html || '') : '';
        };
        A.$('guideEditRole').onchange();
      }
    }
  };
  A.paintGuide = function () {
    A.$('guideTabs').innerHTML = A.GUIDES.map(function (g) {
      return '<button class="chip' + (g.role === GUIDE_PICK ? ' on' : '')
        + '" data-guidetab="' + A.esc(g.role) + '">' + A.esc(g.title) + '</button>';
    }).join('');
    var g = A.GUIDES.filter(function (x) { return x.role === GUIDE_PICK; })[0];
    var html = g ? (g.html || '') : '';
    /* 「<main class="guide">」 으로 올리셔도, 안쪽만 올리셔도 되게 꺼냅니다 */
    var m = html.match(/<main[^>]*class="[^"]*guide[^"]*"[^>]*>([\s\S]*?)<\/main>/i);
    if (m) html = m[1];
    A.$('guideBody').innerHTML = html.trim()
      ? '<div class="card guidebox">' + html + '</div>'
      : '<div class="empty">아직 올리지 않았습니다.</div>';
  };
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-guidetab]');
    if (t) { GUIDE_PICK = t.dataset.guidetab; A.paintGuide(); return; }
    if (e.target.closest('#guideSave')) {
      var role = A.$('guideEditRole').value;
      var html = A.$('guideEditHtml').value;
      var msg = A.$('guideMsg');
      msg.textContent = '저장하는 중…';
      A.sb.from('guides').update({ html: html, updated_at: new Date().toISOString() })
        .eq('role', role).select().then(function (r) {
          if (r.error || !r.data || !r.data.length) {
            msg.textContent = '저장하지 못했습니다' + (r.error ? ': ' + r.error.message : '');
            return;
          }
          msg.textContent = '저장했습니다';
          A.loadGuide();
        });
    }
  });
  A.view = function (name) {
    document.querySelectorAll('.dv').forEach(function (d) {
      d.classList.toggle('on', d.dataset.view === name);
    });
    window.scrollTo(0, 0);
  };

  /* ══ 🔑 내 비밀번호 바꾸기 ══
     실제 변경은 supabase auth.updateUser 가 합니다 — **본인 것만** 바꿀 수 있게
     Supabase 가 막아 주므로 서버에 따로 만들 것이 없습니다.
     ⚠️ 창은 `.ovl`/`.ovlcard` 를 씁니다. `.modal`/`.mbox` 라는 CSS 는 없습니다
        (있는 줄 알고 만들었다가 창이 화면 맨 아래에 붙은 적이 있습니다). */
  A.pwBoxClose = function () {
    var m = A.$('pwMe');
    if (m) { m.classList.add('hide'); m.innerHTML = ''; }
  };
  A.pwBox = function () {
    var m = A.$('pwMe');
    if (!m) {
      m = document.createElement('div');
      m.id = 'pwMe'; m.className = 'ovl hide';
      document.body.appendChild(m);
    }
    var temp = A.PW_TEMP;          /* 관리자가 만들어 준 비밀번호를 쓰는 중인가 */
    m.innerHTML = '<div class="ovlcard" style="max-width:460px;'
      + 'max-height:calc(100vh - 40px);overflow:auto">'
      + '<h3>비밀번호 바꾸기</h3>'
      + (temp
          ? '<div class="msg warn" style="margin:12px 0">'
            + '지금 쓰시는 비밀번호는 담당자가 만들어 드렸습니다.<br>'
            + '카톡에 그 비밀번호가 그대로 남아 있습니다. '
            + '<b>본인만 아는 비밀번호로 바꿔 주세요.</b></div>'
          : '<div class="lead" style="margin:10px 0 14px">'
            + '이 비밀번호는 <b>블로그 센터에서만</b> 씁니다. 메일 비밀번호가 아닙니다.</div>')
      + '<div class="fld"><label class="f">새 비밀번호 (6자 이상)</label>'
      + '<input class="inp" id="pwMe1" type="password" autocomplete="new-password"></div>'
      + '<div class="fld"><label class="f">한 번 더</label>'
      + '<input class="inp" id="pwMe2" type="password" autocomplete="new-password"></div>'
      + '<div id="pwMeMsg"></div>'
      + '<div class="row" style="margin-top:6px">'
      + '<button class="btn btn-p" data-pwmesave="1">바꾸기</button>'
      + '<button class="btn" data-pwmeclose="1">닫기</button></div></div>';
    m.classList.remove('hide');
    var i = A.$('pwMe1'); if (i) i.focus();
  };
  A.pwBoxSave = async function (btn) {
    var p1 = (A.$('pwMe1') || {}).value || '', p2 = (A.$('pwMe2') || {}).value || '';
    if (p1.length < 6) { A.msg('pwMeMsg', '비밀번호는 6자 이상으로 해 주세요.'); return; }
    if (p1 !== p2)     { A.msg('pwMeMsg', '두 칸이 서로 다릅니다.'); return; }
    btn.disabled = true;
    var r = await A.sb.auth.updateUser({ password: p1 });
    if (r.error) {
      A.msg('pwMeMsg', '바꾸지 못했습니다 — ' + r.error.message);
      btn.disabled = false; return;
    }
    /* 「임시 비밀번호를 쓰는 중」 표시를 지웁니다. 실패해도 비밀번호는 이미 바뀌었으니
       막지 않습니다 — 여기서 오류를 내면 「실패한 줄 알고」 또 바꾸게 됩니다. */
    try { await A.sb.rpc('blogger_pw_changed'); } catch (e) {}
    A.PW_TEMP = false;
    A.pwBoxClose();
    A.toast('비밀번호를 바꿨습니다. 다음부터 새 비밀번호로 들어오세요');
    var w = A.$('pwWarn'); if (w) w.innerHTML = '';
  };

  /* ── 공통 클릭 ── */
  document.addEventListener('click', async function (e) {
    var g = e.target.closest('[data-gate]');
    if (g) { A.gate(g.dataset.gate); return; }

    var out = e.target.closest('[data-out]');
    if (out) { await A.sb.auth.signOut(); location.hash = ''; location.reload(); return; }

    /* ── 🔑 스스로 비밀번호 바꾸기 ──
       ⚠️ 그동안 이게 없었습니다. 잊어버리면 관리자가 임시 비밀번호를 만들어
       **카톡으로** 보내 줬는데, 본인이 바꿀 방법이 없어 그 비밀번호를 영영 썼습니다.
       카톡 대화방에 비밀번호가 그대로 남아 있는 셈입니다.
       블로거·검수자·관리자가 같은 로그인을 쓰므로 여기 한 곳이면 다 됩니다. */
    /* 생년월일 저장 — 엔터로도 되게 아래에서 한 번 더 받습니다 */
    var bb = e.target.closest('#btnBirth');
    if (bb) { await A.bdSave(bb); return; }

    if (e.target.closest('[data-pwme]')) { A.pwBox(); return; }
    if (e.target.closest('[data-pwmeclose]')) { A.pwBoxClose(); return; }
    if (e.target.closest('[data-pwmesave]')) { await A.pwBoxSave(e.target.closest('[data-pwmesave]')); return; }

    var vb = e.target.closest('[data-view-btn]');
    if (vb) { A.applyView(vb.dataset.viewBtn); return; }
    if (e.target.closest('[data-openme]')) { A.openMyBlogger(); return; }

    /* 사이드바 메뉴뿐 아니라 화면 안의 「6 검수하기 →」 같은 바로가기 버튼도 여기서 받습니다
       (예전엔 .nav / .fstep 만 받아서 오늘 할 일·알림의 바로가기가 안 눌렸습니다) */
    var n = e.target.closest('[data-go]');
    if (n) { A.show(n.dataset.go); return; }

    var bk = e.target.closest('[data-back]');
    if (bk) { A.view(bk.dataset.back); return; }

    var tab = e.target.closest('.tabs button');
    if (tab) {
      var box = tab.parentNode;
      box.querySelectorAll('button').forEach(function (b) { b.classList.remove('on'); });
      tab.classList.add('on');
      if (tab.dataset.pane) {
        var scope = box.parentNode;
        scope.querySelectorAll(':scope > .pane').forEach(function (p) {
          p.classList.toggle('hide', p.dataset.pane !== tab.dataset.pane);
        });
      }
      if (tab.dataset.sub && A.onSubTab) A.onSubTab(tab.dataset.sub);
      if (tab.dataset.pane && A.onPane) A.onPane(tab.dataset.pane);
    }
  });

  /* ── 갈래 전환 (블로그 / 리뷰) ──
     메뉴 맨 위에서 고르면 아래 메뉴가 통째로 바뀌고, 화면 색도 같이 바뀝니다.
     지금 어느 일을 하고 있는지 헷갈리면 엉뚱한 주문에 손대게 되므로 색으로 갈라 둡니다.
     사람 관리(1번)·알림·주소 모음은 두 갈래가 같이 씁니다. */
  A.TRACK = 'blog';
  A.isRv = function () { return A.TRACK === 'review'; };
  /* 검수자가 먼저 여는 화면 — 블로그는 원고 검수, 리뷰는 올라왔는지 확인입니다 */
  A.reviewScreen = function () { return A.isRv() ? 'r-check' : 'review'; };
  /* 갈래에 따라 부르는 말이 달라집니다 — 블로그는 「블로거가 글을 쓴다」,
     리뷰는 「리뷰어가 올린다」입니다. 화면 곳곳에서 같은 말을 쓰려고 한 곳에 모았습니다. */
  A.WORDS = function () {
    return A.isRv()
      ? { who: '리뷰어', what: '리뷰', edu: '리뷰어 교육', work: '리뷰 올리기',
          workP: '우리가 써 드린 본문을 그대로 올리시면 됩니다. 리뷰어는 글을 쓰지 않습니다.',
          eduP: '리뷰 교육을 마치셔야 리뷰가 배정됩니다.',
          payP: '확인까지 끝난 리뷰만 돈이 되고 공동체를 거쳐 들어옵니다.' }
      : { who: '블로거', what: '글', edu: '교육 받기', work: '글 쓰기',
          workP: '아래 폼대로 구글 문서에 쓰고 원고를 냅니다. 원고가 통과되면 블로그에 올리고 '
               + '올린 글 주소를 이 화면 맨 위에 넣어 주시면 끝입니다.',
          eduP: '교육 영상을 보고 요약을 내시면 됩니다. 필수 영상이 모두 통과되면 글이 배정됩니다.',   /* 9/18 줌 교육 없앰 — 영상만 */
          payP: '확인까지 끝난 글만 돈이 되고 공동체를 거쳐 들어옵니다.' };
  };
  /* 조사 붙이기 — 「글이 / 리뷰가」처럼 받침에 따라 달라집니다.
     갈래에 따라 말이 바뀌는 문장이 많아서 한 곳에 두었습니다. */
  A.josa = function (w, pair) {
    var t = { '이': ['이', '가'], '을': ['을', '를'], '은': ['은', '는'], '과': ['과', '와'] }[pair]
      || ['이', '가'];
    var c = (w || '').charCodeAt((w || '').length - 1);
    var hasJong = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
    return w + (hasJong ? t[0] : t[1]);
  };
  function setText(id, v) { var el = A.$(id); if (el) el.textContent = v; }
  function setHtml(id, v) { var el = A.$(id); if (el) el.innerHTML = v; }

  /* 블로거·리뷰어 쪽 이름표를 갈래에 맞게 바꿉니다 (사이드바 메뉴 · 화면 머리말) */
  A.paintTrackWords = function () {
    var w = A.WORDS();
    setText('bnEdu', w.edu); setText('bnWork', w.work); setText('bnPay', '내 정산');
    setText('bhEdu', w.edu); setText('bhEduP', w.eduP);
    setText('bhWork', w.work); setHtml('bhWorkP', w.workP);
    setText('bhPayP', w.payP);
    /* 아래쪽 [관리자 / 검수자 / 블로거] 에서 셋째 칸 이름도 갈래를 따릅니다 */
    var vb = document.querySelector('[data-view-btn="blogger"]');
    if (vb) vb.textContent = w.who;
    /* 내 이름 아래 직분도 같이.
       ⚠️ 「…화면 보는 중」은 관리자가 남의 화면을 들여다볼 때만 쓰는 말입니다.
       진짜 블로거에게는 자기 단계가 그대로 보여야 합니다. */
    if (!A.IS_ADMIN && !A.IS_REVIEWER) {
      if (A.ME) A.$('meRole').textContent = A.ME.level + '단계 · ' + A.levelOf(A.ME.level).name;
    } else if (A.VIEW_AS === 'blogger') A.$('meRole').textContent = A.SELF_BLOG ? '내 블로거 화면' : w.who + ' 화면 보는 중';
    else if (A.VIEW_AS === 'reviewer') {
      if (!A.PREVIEW_STAFF) A.$('meRole').textContent = A.isRv() ? '리뷰 확인 담당' : '블로그 원고 검수자';
    } else if (A.IS_ADMIN) {
      A.$('meRole').textContent = A.isRv() ? '리뷰 센터 관리자' : '블로그 센터 관리자';
    }
  };

  A.setTrack = function (tk, jump) {
    A.TRACK = (tk === 'review') ? 'review' : 'blog';
    document.body.classList.toggle('tk-review', A.TRACK === 'review');
    document.querySelectorAll('[data-track]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.track === A.TRACK);
    });
    /* 그 갈래 것만 메뉴에 남깁니다 (data-tk 가 없으면 둘 다 씁니다) */
    document.querySelectorAll('[data-tk]').forEach(function (el) {
      el.classList.toggle('hide', el.dataset.tk !== A.TRACK);
    });
    try { localStorage.setItem('esc_track', A.TRACK); } catch (e) {}
    A.paintTrackWords();

    /* 블로거·리뷰어 화면을 보고 있으면 그 갈래 것으로 다시 그립니다
       (할 일 · 교육 · 정산이 전부 그 갈래 것만 남습니다) */
    if (A.VIEW_AS === 'blogger') { if (A.afterBloggerTrack) A.afterBloggerTrack(); return; }

    /* 지금 보고 있는 화면이 다른 갈래 것이면 그 갈래의 같은 자리로 옮겨 줍니다 */
    var pair = { edu: 'r-edu', kw: 'r-make', assign: 'r-assign', review: 'r-check' };
    var back = { 'r-edu': 'edu', 'r-make': 'kw', 'r-assign': 'assign', 'r-check': 'review' };
    var cur = document.querySelector('.screen.on');
    var now = cur ? cur.dataset.screen : '';
    var to = A.TRACK === 'review' ? pair[now] : back[now];
    if (jump !== false && to) A.show(to);
    else if (A.afterTrack) A.afterTrack();
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-track]');
    if (b) A.setTrack(b.dataset.track);
  });

  /* ── 설정 읽기 ──
     ⚠️ `settings` 테이블은 RLS 가 is_staff() 만 열어 줍니다. staff 행이 없는 순수 블로거는
     한 줄도 못 읽어서, 광고 표시 문구·단계 이름·글 규칙이 화면에서 통째로 빠졌습니다.
     (블로거 셋 중 둘이 staff 겸직이라 오래 눈에 안 띄었습니다.)
     그래서 블로거에게 필요한 셋만 돌려주는 blog_settings_public() 으로 받고,
     판매가·검수 수당 같은 나머지는 직원일 때만 테이블에서 따로 읽습니다. */
  A.loadSettings = async function () {
    var p = await A.sb.rpc('blog_settings_public');
    var v = p.data || {};
    A.LEVELS = v.levels || [];
    A.AD_LINES = v.ad_lines || [];
    A.FORM = v.form || {};

    var s = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
    var full = (s.data && s.data.value) || null;
    if (full) {
      A.REVIEW_RATE = full.review || { approve: 250, verify: 250 };
      /* 검색어 변경 요금 — 합계 = 관리자 몫 + 블로거 몫. 서버 post_set_keyword 도 같은 값을 읽습니다 */
      A.KW_FEE = full.kw_fee || { admin: 2000, blogger: 1000 };
      A.MONTH_CAP = Number(full.month_cap) || 30;   /* posts_auto_assign 이 쓰는 한 사람 월 상한 */
      A.SALE = full.sale || { normal: 10000, premium: 3000 };   /* 학원에게 받는 편당 금액 */
      /* 9/20 — 「등급 단가 × 판매가 배수」를 버리고 갈래별로 따로 둡니다.
         일반 10,000 = 블로거(등급 4,000~6,000) + 검수 2,000 + 공동체 1,000 + 센터
         파트너 3,000 = 블로거 1,000(등급 없음) + 검수 500 + 공동체 0 + 센터 1,500 */
      A.PREMIUM_RATE = Number(full.premium_rate) || 1000;
      A.REVIEW_RATE_P = full.review_premium || { approve: 250, verify: 250 };
      A.COMM_RATE = full.community || { normal: 1000, premium: 0 };
      /* 리뷰를 만들 때 AI 에게 주는 규칙 — 비어 있으면 admin.js 의 기본 규칙을 씁니다 */
      A.RV_RULES = full.rv_rules || '';
      A.SIGN = full.sign || 'ESC 이은총 드림';   /* 알림·문자 문구 끝에 붙는 서명 */
      /* 쉬는 날(법정공휴일) — 환불 기한 7영업일을 셀 때 뺍니다 (2026-10-04 결정).
         회사 휴무일은 두지 않기로 했습니다. 토·일은 늘 빠지므로 여기 적지 않습니다. */
      A.HOLIDAYS = full.holidays || [];
    }
  };

  /* 이 주문 한 편에 블로거가 받는 돈 — 서버 blogger_rate_for() 와 같은 규칙 (9/20).
     파트너(프리미엄) 주문은 등급과 무관하게 고정, 일반 주문은 등급 표. */
  A.payFor = function (order, level) {
    if (order && order.is_practice) return Number(order.practice_rate) || 0;
    if (order && order.is_premium) return Number(A.PREMIUM_RATE) || 1000;
    return A.levelOf(level || 1).rate || 0;
  };
  A.reviewFor = function (order) {
    return (order && order.is_premium ? A.REVIEW_RATE_P : A.REVIEW_RATE) || { approve: 0, verify: 0 };
  };
  A.commFor = function (order) {
    var c = A.COMM_RATE || {};
    if (order && order.is_practice) return 0;
    return Number(order && order.is_premium ? c.premium : c.normal) || 0;
  };

  /* ── 시작 ── */
  A.boot = async function () {
    A.gate('g-loading');
    if (!A.sb) { A.gate('g-login'); A.msg('loginMsg', '연결에 실패했습니다. 새로고침해 주세요.'); return; }

    A.LEVELS = []; A.AD_LINES = []; A.FORM = {};
    A.REVIEW_RATE = { approve: 250, verify: 250 };
    A.KW_FEE = { admin: 2000, blogger: 1000 };

    var ses = await A.sb.auth.getSession();
    A.SESSION = ses.data ? ses.data.session : null;
    var wantSignup = location.hash === '#signup';

    if (!A.SESSION) { A.gate(wantSignup ? 'g-signup' : 'g-login'); return; }

    await A.loadSettings();

    var a = await A.sb.rpc('blog_admin');
    A.IS_ADMIN = a.data === true;
    var rv = await A.sb.rpc('blog_reviewer');
    A.IS_REVIEWER = rv.data === true;      /* 관리자도 true 입니다 */
    var ow = await A.sb.rpc('is_owner');
    A.IS_OWNER = ow.data === true;         /* 주문 삭제는 최고관리자만 */

    var r = await A.sb.from('bloggers').select('*').eq('id', A.SESSION.user.id).maybeSingle();
    A.ME = r.data || null;

    // 모집 링크로 들어왔는데 아직 블로거가 아니면 신청서를 보여줍니다
    if (wantSignup && !A.ME) {
      A.gate('g-signup');
      A.prefillLoggedIn();
      if (A.IS_ADMIN) {
        A.msg('suMsg', '관리자 계정으로 로그인되어 있습니다. 지금 보시는 것이 신청자에게 보이는 화면입니다.', 'ok');
        A.$('btnBackAdmin').classList.remove('hide');
      }
      return;
    }

    /* 직원 겸 블로거도 동의를 받습니다 (9/21) — 이분들도 글을 맡고 알림톡을 받습니다.
       블로거 계정이 없는 직원(A.ME 없음)은 해당 없습니다. */
    if (A.ME && !A.ME.terms_agreed_at && (A.IS_ADMIN || A.IS_REVIEWER)) {
      /* 블로거는 아래에서 생년월일 → 동의 순서로 받습니다 (행정 9/21) */
      A.$('agWho').textContent = (A.ME.name || '') + ' · ' + (A.ME.email || '');
      A.gate('g-agree');
      return;
    }

    if (A.IS_ADMIN) {
      A.$('meName').textContent = A.SESSION.user.email;
      A.applyView('admin');
      await A.loadAdmin();
      var saved = 'blog';
      try { saved = localStorage.getItem('esc_track') || 'blog'; } catch (e) {}
      A.setTrack(saved, false);
      A.applyHash();
      return;
    }

    /* ESC 직원 중 '검수만' 권한을 가진 분 */
    if (A.IS_REVIEWER) {
      A.$('meName').textContent = A.SESSION.user.email;
      A.applyView('reviewer');
      await A.loadAdmin();
      /* 블로거를 겸하면 : 생년월일 · 동의를 막 마치고 돌아왔거나(esc_want_me) #b-work 같은 주소로 왔으면
         바로 내 블로거 화면으로 엽니다 (2026-11-27 · 블로그-1127-4) */
      if (A.canMe()) {
        var wantMe = null;
        try { wantMe = sessionStorage.getItem('esc_want_me'); sessionStorage.removeItem('esc_want_me'); } catch (e) {}
        var hb = location.hash.replace(/^#/, '');
        if (!wantMe && /^b-(inbox|edu|work|pay)$/.test(hb)) wantMe = hb;
        if (wantMe) { await A.openMyBlogger(wantMe); return; }
        A.paintMyBlogBar();
      }
      return;
    }

    /* 블로거도 아니고 블로그 권한도 없는 ESC 직원 */
    if (!A.ME) {
      var st = await A.sb.from('staff').select('name,email,role,status').eq('id', A.SESSION.user.id).maybeSingle();
      if (st.data && st.data.status === 'approved') {
        A.$('nostaffWho').textContent = (st.data.name || '') + ' · ' + (st.data.email || '');
        A.gate('g-nostaff');
        return;
      }
      A.gate('g-signup'); A.prefillLoggedIn();
      A.msg('suMsg', '이 계정은 아직 블로거로 등록되지 않았습니다. 아래를 채워 신청해 주세요.', 'ok');
      return;
    }
    if (A.ME.status === 'rejected') {
      A.$('rejReason').innerHTML = A.ME.reject_reason
        ? '<b>사유</b> · ' + A.esc(A.ME.reject_reason) + '<br><br>블로그를 더 키우신 뒤 다시 신청하실 수 있습니다.'
        : '자세한 사유는 담당자에게 문의해 주세요.';
      A.gate('g-rejected'); return;
    }
    if (A.ME.status === 'paused') { A.gate('g-paused'); return; }
    if (A.ME.status !== 'approved') {
      A.$('pendWho').textContent = A.ME.name + ' · ' + A.ME.email;
      /* 만 14세 미만으로 새로 가입해 보호자 동의를 기다리는 사람 */
      var pc = A.$('pendConsent');
      if (pc) {
        var needC = !!A.ME.consent_required && !A.ME.guardian_consent_at;
        pc.classList.toggle('hide', !needC);
        if (needC) pc.innerHTML = '<b>보호자 동의를 기다리고 있습니다.</b> '
          + '만 14세 미만이라 보호자님이 동의해 주셔야 승인할 수 있습니다. '
          + '보호자님께 안내가 가면 링크를 눌러 동의해 달라고 말씀드려 주세요.';
      }
      A.gate('g-pending'); return;
    }

    /* 🔴 생년월일을 아직 안 주신 분 — 여기서 한 번만 받습니다.
       나이를 손으로 적게 두니 세는나이·만나이가 섞여 만 14세 경계를 못 가렸습니다.
       ⚠️ 로그아웃은 이 화면에서도 됩니다. 갇히면 안 됩니다. */
    if (!A.ME.birth_date) {
      A.$('bdWho').textContent = A.ME.name + ' · ' + A.ME.email;
      A.gate('g-birth');
      return;
    }

    /* 동의 기록이 없는 분 — 한 번만 받습니다 (2026-09-21 · 생년월일 다음 순서) */
    if (!A.ME.terms_agreed_at) {
      A.$('agWho').textContent = A.ME.name + ' · ' + A.ME.email;
      A.gate('g-agree');
      return;
    }

    A.$('navBlogger').classList.remove('hide');
    A.$('navAdmin').classList.add('hide');
    /* ⚠️ 여기서 VIEW_AS 를 반드시 'blogger' 로 둬야 합니다.
       처음 값이 'admin' 이라 그냥 두면, 갈래를 바꿔도 setTrack 이 관리자 쪽으로 빠져서
       **블로거 화면이 다시 안 그려집니다**(메뉴 이름만 바뀌고 할 일은 그대로였습니다). */
    A.VIEW_AS = 'blogger';
    /* 공동체 이름을 쓰려면 목록이 있어야 합니다 — 없으면 정산 화면에 「돈은 -로 갑니다」가 떴습니다 */
    A.COMMS = await A.sel('communities_public');
    A.$('meName').textContent = A.ME.name;
    A.$('meRole').textContent = A.ME.level + '단계 · ' + A.levelOf(A.ME.level).name;
    var savedB = 'blog';
    try { savedB = localStorage.getItem('esc_track') || 'blog'; } catch (e) {}
    A.setTrack(savedB, false);
    A.openApp('b-inbox');
    await A.loadBlogger();
  };

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var id = e.target && e.target.id;
    if (id === 'bd_y' || id === 'bd_m' || id === 'bd_d') {
      e.preventDefault();
      var b = A.$('btnBirth'); if (b && !b.disabled) A.bdSave(b);
    }
  });

  /* ── 생년월일 저장 ──
     ⚠️ 안내는 **회색 한 줄**로만 합니다. 빨간 글씨나 느낌표를 쓰면
     「내가 뭘 잘못했나」 싶어 그냥 나가버립니다. */
  A.bdSave = async function (btn) {
    var m = A.$('bdMsg');
    var say = function (t) { m.textContent = t || ''; };
    var num = function (id) { return parseInt((A.$(id).value || '').trim(), 10); };
    var y = num('bd_y'), mo = num('bd_m'), d = num('bd_d');

    if (!y || !mo || !d) { say('생년월일을 모두 넣어 주세요.'); return; }
    if (y < 100) y += (y > 30 ? 1900 : 2000);        /* 「10」처럼 두 자리로 적는 분이 있습니다 */
    /* 있지도 않은 날짜(2월 30일 같은 것)를 거릅니다 */
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) {
      say('날짜를 다시 확인해 주세요'); return;
    }
    var iso = y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2);

    btn.disabled = true; say('');
    try {
      await A.rpc('blogger_set_birth', { p_birth: iso });
      A.ME.birth_date = iso;
      say('고맙습니다. 이제 그대로 쓰시면 됩니다.');
      setTimeout(function () { A.boot(); }, 900);
    } catch (e) {
      say(/확인/.test(e.message) ? e.message : '날짜를 다시 확인해 주세요');
      btn.disabled = false;
    }
  };

  /* 기존 관리자페이지에서 #order=<id> 로 바로 들어올 수 있게 */
  A.applyHash = function () {
    var h = location.hash.replace(/^#/, '');
    if (!h) return;
    var m = h.match(/^order=(.+)$/);
    if (m) {
      A.show('orders');
      setTimeout(function () {
        var el = document.querySelector('[data-ordercard="' + m[1] + '"]');
        if (el) {
          el.scrollIntoView({ block: 'center' });
          el.style.outline = '2px solid var(--amber)';
          el.style.outlineOffset = '3px';
        }
      }, 300);
      return;
    }
    if (document.querySelector('.screen[data-screen="' + h + '"]')) A.show(h);
  };
  window.addEventListener('hashchange', function () {
    if (A.IS_ADMIN) { A.applyHash(); return; }
    var hb = location.hash.replace(/^#/, '');
    if (A.canMe() && /^b-(inbox|edu|work|pay)$/.test(hb)) A.openMyBlogger(hb);
  });

  /* 🔴 loadCommsPublic 은 없앴습니다 (10/31).
     신청 화면의 공동체 칸을 «고르는 목록»에서 «적으면 아래에 뜨는» 칸으로 바꿨습니다.
     예전에는 여기서 로그인도 하기 전에 공동체 전체를 받아 왔는데, 신청하시는 분께
     다른 공동체 이름까지 보여 줄 까닭이 없었습니다.
     지금은 gate.js 가 적으신 글자로 그때그때 찾습니다 — 미리 받아 두지 않습니다.
     (아래 A.COMMS 는 다른 것입니다 — 로그인한 블로거·관리자 화면에서 이름을 쓰려고 받습니다) */

  /* ── 사진 넘겨 보기 (12/18 이은총 님) ──
     사진을 누르면 새 창 대신 검은 바탕에 크게 띄우고 카카오톡처럼 넘깁니다.
     ‹ › · 키보드 ← → · 손가락 좌우 밀기 · 아래 작은 사진 줄. 닫기는 × · Esc · 바깥 누르기 · 폰 「뒤로」.
     업체 진행현황(status.html)에도 같은 것이 따로 들어 있습니다 — 그 페이지는 core.js 를 안 읽어서요.
     모양은 app.css 「.pv」.
     list = [{ url, when(보조 글자), rot(꼬리표로 돌린 각도) }] */
  var PV = { i: 0, el: null, pushed: false, list: [], built: null };
  function pvEl(id) { return document.getElementById(id); }
  /* 낸 캡처 넘겨 보기 — 블로거 · 관리자 공용 (2027-01-01) */
  A.showShots = async function (paths) {
    if (!paths || !paths.length) return;
    var r = await A.sb.storage.from('request-photos').createSignedUrls(paths, 3600);
    if (r.error) { A.toast('실패: ' + r.error.message); return; }
    var list = (r.data || []).filter(function (x) { return x.signedUrl; })
      .map(function (x) { return { url: x.signedUrl, when: '성과 캡처', rot: 0 }; });
    if (!list.length) { A.toast('캡처를 불러오지 못했습니다'); return; }
    A.photoViewer(list, 0);
  };
  A.photoViewer = function (list, start) {
    if (!list || !list.length) return;
    PV.list = list;
    if (!PV.el) {
      PV.el = document.createElement('div');
      PV.el.className = 'pv hide';
      PV.el.innerHTML = '<div class="pv-top"><b id="pvNum"></b><small id="pvWhen"></small>'
        + '<a id="pvOrig" target="_blank" rel="noopener">원본 새 창</a>'
        + '<button class="pv-x" id="pvX" aria-label="닫기">×</button></div>'
        + '<div class="pv-stage" id="pvStage"><span class="pv-load" id="pvLoad">불러오는 중…</span>'
        + '<img id="pvImg" alt="">'
        + '<button class="pv-nav pv-prev" id="pvPrev" aria-label="앞 사진">‹</button>'
        + '<button class="pv-nav pv-next" id="pvNext" aria-label="다음 사진">›</button></div>'
        + '<div class="pv-strip" id="pvStrip"></div>';
      document.body.appendChild(PV.el);
      pvEl('pvX').onclick = function () { pvClose(); };
      pvEl('pvPrev').onclick = function () { pvGo(PV.i - 1); };
      pvEl('pvNext').onclick = function () { pvGo(PV.i + 1); };
      var img = pvEl('pvImg');
      img.onload = function () { pvEl('pvLoad').classList.add('hide'); pvFit(); };
      img.onerror = function () { pvEl('pvLoad').textContent = '사진을 불러오지 못했습니다'; };
      pvEl('pvStage').addEventListener('click', function (e) {
        if (e.target.id === 'pvStage') pvClose();
      });
      pvEl('pvStrip').addEventListener('click', function (e) {
        var t = e.target.closest('[data-pvs]'); if (t) pvGo(Number(t.dataset.pvs));
      });
      /* 손가락으로 밀기 — 두 손가락(확대)일 때는 넘기지 않습니다 */
      var sx = null, sy = 0, st = pvEl('pvStage');
      st.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1) { sx = null; return; }
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      }, { passive: true });
      st.addEventListener('touchend', function (e) {
        if (sx === null || !e.changedTouches.length) return;
        if (window.visualViewport && window.visualViewport.scale > 1.05) { sx = null; return; }
        var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        sx = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) pvGo(PV.i + (dx < 0 ? 1 : -1));
      }, { passive: true });
      document.addEventListener('keydown', function (e) {
        if (!PV.el || PV.el.classList.contains('hide')) return;
        if (e.key === 'ArrowLeft') pvGo(PV.i - 1);
        else if (e.key === 'ArrowRight') pvGo(PV.i + 1);
        else if (e.key === 'Escape') { e.stopPropagation(); pvClose(); }
      });
      /* 「뒤로」는 이 창만 닫습니다. 같은 주소에 한 칸 쌓으므로 hashchange(화면 바꾸기)는 안 일어납니다 */
      window.addEventListener('popstate', function () {
        if (PV.el && !PV.el.classList.contains('hide')) { PV.pushed = false; pvClose(true); }
      });
      window.addEventListener('resize', function () {
        if (PV.el && !PV.el.classList.contains('hide')) pvFit();
      });
    }
    var strip = pvEl('pvStrip');
    if (PV.built !== list) {
      PV.built = list;
      strip.innerHTML = list.map(function (x, k) {
        return '<img data-pvs="' + k + '" src="' + A.esc(x.url) + '" loading="lazy" alt="사진 ' + (k + 1) + '"'
          + (x.rot ? ' style="transform:rotate(' + x.rot + 'deg)"' : '') + '>';
      }).join('');
    }
    PV.el.classList.remove('hide');
    document.body.style.overflow = 'hidden';
    if (!PV.pushed) { try { history.pushState({ pv: 1 }, ''); PV.pushed = true; } catch (e) {} }
    pvGo(start || 0);
  };
  /* 꼬리표로 90°·270° 돌린 사진은 가로·세로가 바뀌므로 칸에 맞게 줄입니다 */
  function pvFit() {
    var x = PV.list[PV.i] || {}, img = pvEl('pvImg'), st = pvEl('pvStage');
    var side = x.rot && (x.rot % 180) !== 0;
    img.style.transform = x.rot ? 'rotate(' + x.rot + 'deg)' : '';
    img.style.maxWidth = side ? st.clientHeight + 'px' : '';
    img.style.maxHeight = side ? st.clientWidth + 'px' : '';
  }
  function pvGo(i) {
    if (i < 0 || i >= PV.list.length) return;
    PV.i = i;
    var x = PV.list[i], img = pvEl('pvImg'), ld = pvEl('pvLoad');
    ld.textContent = '불러오는 중…'; ld.classList.remove('hide');
    img.src = x.url;
    if (img.complete && img.naturalWidth) ld.classList.add('hide');
    pvFit();
    pvEl('pvNum').textContent = (i + 1) + ' / ' + PV.list.length;
    pvEl('pvWhen').textContent = x.when || '';
    pvEl('pvOrig').href = x.url;
    pvEl('pvPrev').disabled = i === 0;
    pvEl('pvNext').disabled = i === PV.list.length - 1;
    var strip = pvEl('pvStrip');
    strip.querySelectorAll('img.on').forEach(function (y) { y.classList.remove('on'); });
    var th = strip.querySelector('[data-pvs="' + i + '"]');
    if (th) {
      th.classList.add('on');
      strip.scrollLeft = th.offsetLeft - strip.clientWidth / 2 + th.offsetWidth / 2;
    }
    [i - 1, i + 1].forEach(function (k) { if (PV.list[k]) { var p = new Image(); p.src = PV.list[k].url; } });
  }
  function pvClose(fromBack) {
    if (!PV.el) return;
    PV.el.classList.add('hide');
    document.body.style.overflow = '';
    if (PV.pushed && !fromBack) { PV.pushed = false; history.back(); }
  }

  A.$('btnReload').onclick = function () { A.boot(); };

  return A;
})();
