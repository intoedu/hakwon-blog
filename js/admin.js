/* 관리자 화면 1~8 */
(function (A) {
  'use strict';
  var $ = A.$, esc = A.esc, won = A.won;

  var LECTURE = [], PSTATS = [];   /* 강의용 주문 · 올린 글 성과 (2027-01-01) */
  var STATS = [], PROG = [], POSTS = [], SESSIONS = [], MATS = [], ATT = [], TPROG = [];
  var KWCHG = [];     /* 검색어 변경 기록 (blog_keyword_changes) — 새것부터 */
  var REFUNDS = [], LATE = [], LATE_BY = {};   /* 환불 기록 · 주문 마감 넘긴 글 (9/15) */
  var ERASED = {};    /* 개인정보를 지운 분 — blogger_id → 기록 (9/30) */
  var BLOCKS = [];    /* 업체마다 「이 업체 글을 안 받을 사람」 (blog_company_blocks · 2026-11-24 · 블로그-1124-1) — 뺀 줄도 들어 있음 */
  var ALLTOPICS = [], NOTES = [], RVSPECS = [];   /* 소재 전체 · 학원이 보낸 전달사항 전체 (주문 카드에서 씁니다) */
  var CPAY = [], BPAY = [];
  var SUBTAB = 'pending', RV_ORDER = null, RV_COMM = null, RJ_POST = null, KWDRAFT = [];
  var REQ_DONE = {};    /* 의뢰 id → ESC 관리자에서 '완료'로 표시됐는지 */
  var REWORKS = {};     /* 글 id → 돌려보낸 이력 (사유가 지워져도 여기 남습니다) */
  var PLOGS = [], PLOG_BY = {};   /* 검수 기록 — blog_post_logs 중 원고 냄 · 통과 · 반려 (2026-12-06 · 블로그-1206-1) */
  var RPAY = [];        /* 이번 달 검수 수당 명세 */
  var PITEMS = [], PSRC = {};   /* 정산 명세(blog_pay_items) — 이 달 것 / 어느 달이든 이미 잡힌 것 */
  /* 영업실장 커미션 (계약서 제7조) — 🔴 다른 몫과 달의 기준이 다릅니다.
     블로거 · 검수는 «일한 날», 실장은 «고객이 입금한 날»로 잡힙니다. 그래서 표를 따로 둡니다. */
  var PPAY = [], PPITEMS = [], PARTNERS = [], REFUNDS = [];
  var PAY_PREVIEW = false;      /* 9/18 — 마감 전 달은 payout_preview 로 지금까지 한 일을 계산해 보여 줍니다 */
  function revRate() { return A.REVIEW_RATE || { approve: 250, verify: 250 }; }
  function sale() { return A.SALE || { normal: 6000, premium: 3000 }; }
  function revRateP() { return A.REVIEW_RATE_P || { approve: 250, verify: 250 }; }
  function premRate() { return Number(A.PREMIUM_RATE) || 1000; }
  function commRate() { return A.COMM_RATE || { normal: 1000, premium: 0 }; }

  /* 학원이 낸 돈이 어떻게 나뉘는지 (2026-09-20 새 분배)
     예전에는 「등급 단가 × 판매가 배수」 하나로 원고료와 검수 수당을 같이 정했는데,
     그 방식으로는 「블로거 4,000 · 검수 2,000 · 공동체 1,000」 같은 금액을 맞출 수 없어 갈래별 표로 바꿨습니다. */
  function splitRows(k) {
    var price = k === 'premium' ? sale().premium : sale().normal;
    var rv = k === 'premium' ? revRateP() : revRate();
    var rev = (Number(rv.approve) || 0) + (Number(rv.verify) || 0);
    var cm = k === 'premium' ? (Number(commRate().premium) || 0) : (Number(commRate().normal) || 0);
    var pays = k === 'premium' ? [{ name: '등급 없이 고정', rate: premRate() }]
      : A.LEVELS.map(function (l) { return { name: l.name, lv: l.lv, rate: l.rate }; });
    return pays.map(function (p) {
      return '<tr><td>' + (k === 'premium' ? '<span class="mem pre">파트너</span>'
          : '<span class="mem nor">일반</span> ' + A.lvBadge(p.lv))
        + ' <span class="mono">' + esc(p.name) + '</span></td>'
        + '<td class="num">' + won(price) + '</td>'
        + '<td class="num"><b>' + won(p.rate) + '</b></td>'
        + '<td class="num">' + won(rev) + '</td>'
        + '<td class="num">' + won(cm) + '</td>'
        + '<td class="num"><b>' + won(price - p.rate - rev - cm) + '</b></td></tr>';
    }).join('');
  }
  function splitBox() {
    return '<details class="outbox" style="margin-top:18px"><summary><i class="ic i-coins"></i> 업체가 낸 돈이 나뉘는 방식'
      + '<span class="mono">일반 ' + won(sale().normal) + '원 · 파트너 ' + won(sale().premium) + '원</span></summary>'
      + '<div class="obody">'
      + '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>주문 갈래 · 단계</th><th>업체가 냄</th><th>블로거</th>'
      + '<th>검수자</th><th>공동체</th><th>블로그센터</th></tr></thead><tbody>'
      + splitRows('normal') + splitRows('premium') + '</tbody></table></div>'
      + '<div class="note" style="margin-top:12px">판매가는 부가세가 포함된 금액입니다. '
      + '일반 10,000원이면 부가세 909원은 블로그센터 몫에서 나갑니다.<br>'
      + '원고료는 글을 맡길 때, 검수 수당은 검수할 때 그 글에 적힙니다. '
      + '한 번 적힌 금액은 여기 값을 바꿔도 달라지지 않습니다.<br>'
      + '공동체 운영비는 글이 올라가 확인까지 끝나면 그 블로거의 공동체에 붙습니다. '
      + '공동체가 없는 분의 몫은 블로그센터에 남습니다.</div>'
      + '</div></details>';
  }

  /* ═══ 데이터 ═══ */
  A.afterTrack = function () {
    if (!A.ORDERS || !A.ORDERS.length) return;
    if (A.isRv() && PG_VIEW === 'stat') PG_VIEW = 'list';   /* 성과 보기는 블로그만 */
    renderOrders(); renderLecture(); fillSelects(); renderProgress(); renderPay && renderPay();
  };

  var PRAC = {};   /* 블로거별 연습글 상태 (서버 bloggers_practice_state 가 내려 줍니다) */

  A.loadAdmin = async function () {
    A.COMMS = await A.sel('communities', { order: 'name' });
    A.PEOPLE = await A.sel('bloggers', { order: 'created_at', asc: false });
    STATS = await A.sel('blogger_stats');
    A.ORDERS = await A.sel('blog_orders', { order: 'created_at', asc: false });
    PROG = await A.sel('order_progress');
    POSTS = await A.sel('blog_posts', { order: 'seq' });
    /* 🔴 강의용 주문은 여기서 한 번에 뺍니다 — 아래 모든 목록 · 숫자 · 달력에 섞이지 않습니다 (2027-01-01) */
    LECTURE = A.ORDERS.filter(function (o) { return o.is_lecture; });
    if (LECTURE.length) {
      var lecId = {}; LECTURE.forEach(function (o) { lecId[o.id] = 1; });
      A.ORDERS = A.ORDERS.filter(function (o) { return !lecId[o.id]; });
      PROG = PROG.filter(function (p) { return !lecId[p.id]; });
      POSTS = POSTS.filter(function (p) { return !lecId[p.order_id]; });
    }
    try { PSTATS = await A.rpc('stats_admin_list', {}) || []; } catch (e) { PSTATS = []; console.warn('성과', e.message); }
    KWCHG = await A.sel('blog_keyword_changes', { order: 'changed_at', asc: false });
    REFUNDS = await A.sel('blog_refunds', { order: 'created_at', asc: false });
    LATE = await A.sel('blog_late_posts');
    LATE_BY = {}; LATE.forEach(function (l) { LATE_BY[l.post_id] = l; });
    ALLTOPICS = await A.sel('blog_topics', { order: 'sort' });   /* 주문 카드 「나가는 정보」용 */
    NOTES = await A.sel('order_notes', { order: 'created_at' });
    RVSPECS = await A.sel('review_specs', { order: 'sort' });
    BLOCKS = await A.sel('blog_company_blocks', { order: 'added_at', asc: false });
    /* 개인정보를 지운 분 — 누가·언제·왜 (최고관리자만 보입니다. RLS 가 막으면 빈 배열입니다) */
    ERASED = {};
    (await A.sel('blogger_erasures', { order: 'erased_at', asc: false }))
      .forEach(function (x) { if (!ERASED[x.blogger_id]) ERASED[x.blogger_id] = x; });

    await loadBlogStaff();
    await A.loadTraining();     /* 배정 화면이 「왜 못 받는지」를 적으려면 이게 있어야 합니다 */

    /* 연습글 상태 — 배정을 막는 기준과 같은 것을 씁니다 (2026-10-27) */
    try { PARTNERS = await A.rpc('partners_list', {}) || []; } catch (e) { PARTNERS = []; }
    PRAC = {};
    try {
      (await A.rpc('bloggers_practice_state', {}) || []).forEach(function (x) {
        PRAC[x.blogger_id] = x;
      });
    } catch (e) {}

    /* 돌려보낸 이력 — 다시 제출되면 글에서는 사유가 지워지므로 기록에서 가져옵니다 */
    REWORKS = {};
    try {
      var rh = await A.rpc('post_rework_history', { p_posts: null });
      (rh || []).forEach(function (h) {
        (REWORKS[h.post_id] = REWORKS[h.post_id] || []).push(h);
      });
    } catch (e) { console.warn('반려 이력', e.message); }

    /* 검수 기록 — 단계가 바뀔 때마다 남는 줄 중 원고 냄 · 통과 · 반려만 (2026-12-06 · 블로그-1206-1)
       진행 현황의 날짜 칸(처음 · 마지막 낸 날, 통과한 날) · 「검수 기록 보기」 · 반려 사유 순위가 씁니다.
       🔴 RLS 는 직원(is_staff) 읽기 — 검수자 화면에서도 보입니다. 1,000줄씩 끊어 받습니다. */
    PLOGS = []; PLOG_BY = {};
    try {
      for (var lpg = 0; lpg < 50; lpg++) {
        var lr = await A.sb.from('blog_post_logs')
          .select('id,post_id,at,actor,from_status,to_status,note,reasons')
          .in('to_status', ['submitted', 'approved', 'rework'])
          .order('id', { ascending: true }).range(lpg * 1000, lpg * 1000 + 999);
        if (lr.error) throw lr.error;
        PLOGS = PLOGS.concat(lr.data || []);
        if (!lr.data || lr.data.length < 1000) break;
      }
      PLOGS.sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); });
      PLOGS.forEach(function (l) { (PLOG_BY[l.post_id] = PLOG_BY[l.post_id] || []).push(l); });
    } catch (e) { console.warn('검수 기록', e.message); }

    /* ESC 관리자에서 의뢰를 '완료'로 바꾸면 여기서도 끝난 것으로 봅니다 */
    REQ_DONE = {};
    var rids = A.ORDERS.map(function (o) { return o.request_id; }).filter(Boolean);
    if (rids.length) {
      var rr = await A.sb.from('requests').select('id,status').in('id', rids);
      (rr.data || []).forEach(function (x) { REQ_DONE[x.id] = (x.status === '완료'); });
    }

    /* ⚠️ 하나가 터져도 나머지 화면은 그려지게 합니다.
       예전엔 한 줄로 이어 붙여 놔서, 주소 모음 하나가 터지자 그 뒤의
       리뷰 만들기·나눠주기·확인이 통째로 안 그려졌습니다(업체 칸이 텅 빈 원인). */
    [fillSelects, renderDash, renderStaffAll, renderBlogStaff,
     renderOrders, renderLecture, renderAssign, renderReview, renderProgress, renderLinks, renderRules,
     tgFill, tgLoad,
     function () { rvFill('rmOrder'); }, rmPaint, renderRvAssign, renderRvCheck
    ].forEach(function (fn) {
      try { fn(); } catch (e) { console.error('화면 그리기 실패:', fn.name || '(익명)', e); }
    });
    loadNoti(false);          /* 사이드바 배지용 — 훑기는 화면에 들어갈 때만 */
  };

  function stat(id) { return STATS.filter(function (s) { return s.id === id; })[0] || {}; }
  function prog(id) { return PROG.filter(function (p) { return p.id === id; })[0] || {}; }
  /* ── 같은 학원이 여러 번 주문하면 「혼공기적학원 2」처럼 순번을 붙입니다 (2026-10-21) ──
     주문이 한 건뿐이면 이름만 그대로 나옵니다. 순번은 주문한 날 순입니다.
     🔴 센터 «안에서만» 씁니다 — 고객에게 보내는 문구([의뢰 시작] 안내 · 알림톡)와
        고객 진행현황 화면에는 붙이지 않습니다. 고객은 자기 주문만 보므로 번호가 더 헷갈립니다.
     🔴 키워드에 들어가는 학원 이름과 AI 에게 주는 정보에도 붙이면 안 됩니다. */
  function orderLabel(o) {
    if (!o) return '-';
    var same = A.ORDERS.filter(function (x) { return x.academy_name === o.academy_name; });
    if (same.length < 2) return o.academy_name;
    same.sort(function (a, b) {
      return String(a.ordered_at || '').localeCompare(String(b.ordered_at || ''))
          || String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });
    var n = 0;
    for (var i = 0; i < same.length; i++) { if (same[i].id === o.id) { n = i + 1; break; } }
    return o.academy_name + ' ' + n;
  }
  function orderName(id) {
    var o = A.ORDERS.filter(function (x) { return x.id === id; })[0];
    return o ? orderLabel(o) : '-';
  }
  function cnt(st) { return A.PEOPLE.filter(function (x) { return x.status === st; }).length; }

  /* 학원에 보내는 진행현황 주소 — 같은 학원 이름이면 주소도 같습니다 */
  function statusUrl(o) {
    return location.origin + location.pathname.replace(/[^/]*$/, '') + 'status.html?k=' + (o.share_key || '');
  }

  function fillSelects() {
    var opts = A.ORDERS.map(function (o) {
      return '<option value="' + o.id + '">' + esc(orderLabel(o)) + ' (' + o.total_qty + '편)</option>';
    }).join('');
    /* 4번 주문 고르는 칸에는 「이미 만들었음」을 붙여 둡니다 —
       같은 학원 키워드를 또 만들어 글이 두 배로 늘어나는 사고를 막습니다 */
    var el0 = $('kwOrder');
    if (el0) {
      var k0 = el0.value;
      el0.innerHTML = A.ORDERS.map(function (o) {
        var s = kwMade(o.id);
        return '<option value="' + o.id + '">' + esc(orderLabel(o)) + ' (' + o.total_qty + '편)'
          + (s.made ? ' · 이미 ' + s.made + '편 만듦' : ' · 아직 안 만듦') + '</option>';
      }).join('') || '<option value="">주문이 없습니다</option>';
      if (k0) el0.value = k0;
    }

    /* 5번은 "맡길 글이 남은 주문"을 먼저 보여줍니다 */
    var left = function (id) {
      return POSTS.filter(function (p) { return p.order_id === id && p.status === 'pending'; }).length;
    };
    var sorted = A.ORDERS.slice().sort(function (a, b) { return left(b.id) - left(a.id); });
    var el1 = $('asOrder');
    if (el1) {
      var k1 = el1.value;
      el1.innerHTML = sorted.map(function (o) {
        var n = left(o.id);
        return '<option value="' + o.id + '">' + esc(orderLabel(o))
          + (n ? ' · 맡길 글 ' + n + '편' : ' · 다 맡김') + '</option>';
      }).join('') || '<option value="">주문이 없습니다</option>';
      if (k1 && A.ORDERS.some(function (o) { return o.id === k1; })) el1.value = k1;
    }
    var keepPgOrder = $('pgOrder').value;     /* 다시 채워도 고른 업체를 그대로 둡니다 (12/5 · 공동체 칸과 함께 거르므로) */
    $('pgOrder').innerHTML = '<option value="">전체 주문</option>'
      + A.ORDERS.filter(function (o) {
          return (o.track || 'blog') === (A.TRACK || 'blog');
        }).map(function (o) {
          return '<option value="' + o.id + '">' + esc(orderLabel(o))
            + ' (' + o.total_qty + '편)</option>';
        }).join('');
    if (keepPgOrder && A.ORDERS.some(function (o) { return o.id === keepPgOrder && (o.track || 'blog') === (A.TRACK || 'blog'); }))
      $('pgOrder').value = keepPgOrder;
    /* ⚠️ 다시 채우면 고른 공동체가 풀립니다 — 쉬게 하기 · 단계 바꾸기 뒤에도 그대로 두려고 기억해 둡니다 (9/17) */
    var keepComm = $('fComm').value;
    $('fComm').innerHTML = '<option value="">전체 공동체</option>' + A.COMMS.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.name) + '</option>';
    }).join('');
    if (keepComm && A.COMMS.some(function (c) { return c.id === keepComm; })) $('fComm').value = keepComm;
  }

  /* ═══ 오늘 할 일 ═══ */
  function renderDash() {
    $('flowMap').innerHTML =
      '<h4>전체 흐름 · 왼쪽 메뉴 순서와 같습니다</h4>'
      + '<div class="fsub">누르면 그 화면으로 갑니다. 처음이시면 1번부터 차례로 보세요.</div>'
      + '<div class="flowrow">'
      + fgroup('사람을 모읍니다', [[1, '블로거 관리', 'staff'], [2, '블로거 교육', 'edu']])
      + '<div class="fdiv"></div>'
      + fgroup('주문이 들어오면', [[3, '주문 · 입금', 'orders'], [4, '키워드 만들기', 'kw'], [5, '글 나눠주기', 'assign']])
      + '<div class="fdiv"></div>'
      + fgroup('일이 돌아가면', [[6, '검수하기', 'review'], [7, '진행 현황', 'posts'], [8, '정산하기', 'pay']])
      + '</div>';

    /* ⚠️ 예전엔 갈래를 안 걸러서 **리뷰 글이 블로그 검수 배지에 잡혔습니다** —
       검수할 글이 하나도 없는데 「검수하기 ②」가 떠 있던 원인입니다.
       리뷰는 「6 올라왔는지 확인」이 따로 세고 있습니다(cRvCheck). */
    var BP = POSTS.filter(isBlogPost);
    /* 🔴 검수자에게는 «본인이 할 수 있는 것»만 셉니다 (2026-11-13).
       남의 공동체 글까지 세면 「3건 남았다」고 떠 있는데 화면에는 아무것도 없습니다. */
    var toReview = BP.filter(function (p) { return p.status === 'submitted' && reviewAllowed(p); }).length;
    var toVerify = BP.filter(function (p) { return p.status === 'published' && reviewAllowed(p); }).length;
    var unass = BP.filter(function (p) { return p.status === 'pending'; }).length;
    var late = BP.filter(function (p) {
      return A.duePast(p.due_date) &&
        ['pending', 'assigned', 'writing', 'rework'].indexOf(p.status) >= 0;
    }).length;
    var wait = cnt('pending');

    $('dashStats').innerHTML =
      st(toReview + toVerify, '검수해야 할 글', toReview + toVerify > 0)
      + st(unass, '담당자 미정') + st(late, '마감 지난 글', late > 0)
      + st(wait, '승인 기다리는 사람', wait > 0);

    var badge = function (id, n, hot) {
      var b = $(id); if (!b) return;
      b.textContent = n; b.classList.toggle('hide', !n);
      if (hot) b.classList.add('hot');
    };
    badge('cWait', wait, true); badge('cUnassigned', unass); badge('cReview', toReview + toVerify, true);
    badge('cReview2', toReview + toVerify, true);   /* 검수자 사이드바 */

    var todo = [];
    if (toReview + toVerify) todo.push(job('검수해야 할 글 ' + (toReview + toVerify) + '편',
      '원고 ' + toReview + '편 · 올라간 글 확인 ' + toVerify + '편', 'review', '6 검수하기 →', true));
    if (unass) todo.push(job('담당자 미정 ' + unass + '편',
      '한 번에 맡길 수 있습니다', 'assign', '5 글 나눠주기 →'));
    if (wait) todo.push(job('승인 기다리는 사람 ' + wait + '명',
      '블로그를 열어보고 판단하세요. 1명당 1분이면 됩니다.', 'staff', '1 블로거 관리 →'));
    /* 주문 마감 7일 안 · 안 올라간 글 있음 — 돈이 걸린 일이라 맨 위에 둡니다 */
    A.ORDERS.forEach(function (o) {
      var s = soonInfo(o); if (!s) return;
      todo.unshift(job('주문 마감 ' + (s.d === 0 ? '오늘' : s.d + '일 남음') + ' · ' + o.academy_name + ' ' + s.left + '편 남음',
        soonText(s), 'orders', '3 주문 · 입금 →', true));
    });
    /* 🔴 입금은 받았는데 [의뢰 시작]을 안 누른 주문 — 아무도 모르게 멈춰 있습니다 (행정 창 2026-10-27).
       약관 제6조①은 기간을 «의뢰 시작일»부터 셉니다. 안 누르면 기한 위반은 아니지만
       고객은 돈을 내고 기다리고, 화면에는 「아직 시작 안 됨」만 보입니다. 3영업일이 넘으면 짚어 줍니다. */
    A.ORDERS.forEach(function (o) {
      if (!o.paid_at || o.started_at || o.status === 'done' || o.status === 'closed') return;
      var bd = bizDaysSince(o.paid_at);
      if (bd < 3) return;
      todo.unshift(job('입금 ' + bd + '영업일이 지났는데 ' + o.academy_name + ' ' + (o.total_qty || 0) + '편의 [의뢰 시작]을 아직 안 눌렀습니다',
        o.paid_at + '에 입금된 주문인데 고객 화면에는 아직 시작하지 않은 것으로 보입니다. 자료를 확인하고 [의뢰 시작]을 눌러 주세요.',
        'orders', '3 주문 · 입금 →', true));
    });
    var cand = candidates();
    if (cand.length) todo.push(job('승급 후보 ' + cand.length + '명',
      '기준을 넘었습니다. 확인하고 올려주세요', 'staff', '단계 관리 →'));
    $('dashTodo').innerHTML = todo.length ? todo.join('')
      : '<div class="empty">지금 급한 일은 없습니다.</div>';

    /* 끝난 주문(다 끝냄·종료, 또는 ESC 관리자에서 의뢰를 '완료'로 바꾼 것)은 맨 아래로 */
    function closed(o) {
      return o.status === 'done' || o.status === 'ended'
        || REQ_DONE[o.request_id] === true;
    }
    var ords = A.ORDERS.slice().sort(function (a, b) {
      var ca = closed(a) ? 1 : 0, cb = closed(b) ? 1 : 0;
      if (ca !== cb) return ca - cb;
      return (b.ordered_at || '').localeCompare(a.ordered_at || '');
    });

    $('dashOrders').innerHTML = ords.length ? '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>업체</th><th>주문</th><th>올라간 글</th><th>검수 대기</th><th>입금</th><th>마감일</th>'
      + (A.IS_OWNER ? '<th></th>' : '') + '</tr></thead><tbody>'
      + ords.map(function (o) {
        var p = prog(o.id), done = Number(p.done || 0), pct = o.total_qty ? Math.round(done / o.total_qty * 100) : 0;
        var d = A.dday(o.deadline);
        var fin = closed(o);
        return '<tr' + (fin ? ' style="color:var(--muted)"' : '') + '>'
          + '<td><b>' + esc(orderLabel(o)) + '</b>'
          + (fin ? ' <span class="chip c-off">끝난 주문</span>' : '')
          + '<div class="mono">' + esc(o.region || '') + '</div></td>'
          + '<td class="num">' + o.total_qty + '편</td>'
          + '<td><div class="row"><div class="bar' + (pct < 50 ? ' mid' : '') + '" style="width:80px"><i style="width:'
          + pct + '%"></i></div><span class="num">' + done + '</span></div></td>'
          + '<td class="num">' + ((p.to_review || 0) + (p.to_verify || 0)) + '</td>'
          + '<td>' + (o.paid_at ? '<span class="chip c-ok">입금됨</span>' : '<span class="chip c-wait">입금 대기</span>') + '</td>'
          + '<td class="mono">' + (o.deadline || '-') + (d != null && d >= 0 ? ' (' + d + '일)' : d != null ? ' <b style="color:var(--bad)">지남</b>' : '') + '</td>'
          + (A.IS_OWNER ? '<td><button class="btn btn-s" data-delorder="' + o.id + '"><i class="ic i-trash-2"></i></button></td>' : '')
          + '</tr>';
      }).join('') + '</tbody></table></div>' : A.empty('아직 주문이 없습니다. 3번에서 만드시면 됩니다.');
  }
  function fgroup(title, steps) {
    return '<div class="fgroup"><span>' + title + '</span><div class="fsteps">'
      + steps.map(function (s, i) {
        return (i ? '<span class="farrow">→</span>' : '')
          + '<button class="fstep" data-go="' + s[2] + '"><b>' + s[0] + '</b>' + s[1] + '</button>';
      }).join('') + '</div></div>';
  }
  /* pick = 누르면 아래 목록을 거를 상태 칩들(「submitted,published」) — 진행 현황 숫자 칸만 씁니다 · on = 지금 그것으로 걸러져 있음 */
  function st(n, label, alert, pick, on) {
    return '<div class="stat' + (alert ? ' alert' : '') + (pick ? ' pick' : '') + (on ? ' on' : '') + '"'
      + (pick ? ' data-pick="' + pick + '" role="button" tabindex="0" aria-pressed="' + (on ? 'true' : 'false') + '"'
        + ' title="' + (on ? '한 번 더 누르면 거르기를 풉니다' : '누르면 아래 목록이 이 상태 글만 보입니다') + '"' : '')
      + '><b'
      + (alert ? ' style="color:var(--bad)"' : '') + '>' + won(n) + '</b><span>' + label + '</span></div>';
  }
  function job(title, meta, go, btn, due) {
    return '<div class="job' + (due ? ' due' : '') + '"><div><h4>' + esc(title) + '</h4>'
      + '<div class="meta">' + esc(meta) + '</div></div>'
      + '<div class="right"><button class="btn btn-p btn-s" data-go="' + go + '">' + esc(btn) + '</button></div></div>';
  }

  /* ═══ 1 블로거 관리 ═══ */
  function renderStaffAll() { renderApply(); renderList(); renderLevels(); renderComms(); }

  A.onSubTab = function (s) { SUBTAB = s; renderApply(); };

  function renderApply() {
    $('tcWait').textContent = cnt('pending');
    /* 검수자·관리자로 올라간 사람은 빼고 셉니다 (병행 표시한 사람은 포함) */
    $('tcList').textContent = A.PEOPLE.filter(function (p) {
      return p.status === 'approved'      /* 쉬는 블로거는 빼고 셉니다 — 목록 「전체」와 같은 수 (12/20) */
        && (!blogRoleOf(p.id) || p.also_blogging);
    }).length;
    $('acWait').textContent = cnt('pending');
    $('acHold').textContent = cnt('hold');
    $('acNo').textContent = cnt('rejected');

    var rows = A.PEOPLE.filter(function (p) { return p.status === SUBTAB; });
    if (!rows.length) {
      $('applyList').innerHTML = A.empty(SUBTAB === 'pending' ? '기다리는 신청이 없습니다.'
        : SUBTAB === 'hold' ? '보류함이 비어 있습니다.' : '거절한 신청이 없습니다.');
      return;
    }
    /* 한꺼번에 많이 들어올 때 한 명씩 누르면 끝이 없어서, 체크해서 한 번에 처리합니다 */
    $('applyList').innerHTML = bulkBar(rows.length)
      + '<div class="people">' + rows.map(applyCard).join('') + '</div>';
    refreshBulk();
  }

  function bulkBar(total) {
    var reject = SUBTAB === 'rejected';
    return '<div class="bulkbar" id="bulkBar">'
      + '<label class="row" style="gap:8px;cursor:pointer;margin:0">'
      + '<input type="checkbox" id="bulkAll"> <b>전체 선택</b>'
      + '<span class="mono">(' + total + '명)</span></label>'
      + '<span class="mono" id="bulkCnt" style="margin-left:auto">아직 안 고르셨습니다</span>'
      + (reject
        ? '<button class="btn btn-s" data-bulk="pending" disabled>다시 대기로</button>'
        : '<button class="btn btn-a btn-s" data-bulk="approved" disabled>선택한 사람 승인</button>'
        + '<button class="btn btn-s" data-bulk="hold" disabled>보류</button>'
        + '<button class="btn btn-s" data-bulk="rejected" disabled>거절</button>')
      + '</div>';
  }
  /* ⚠️ 이름을 pickedApply 로 둡니다 — 아래 5번 화면에 picked(cls) 가 따로 있어서
        같은 이름을 쓰면 나중 것이 이겨 조용히 안 먹습니다 */
  function pickedApply() {
    return [].map.call(document.querySelectorAll('.pk-apply:checked'), function (c) { return c.value; });
  }
  function refreshBulk() {
    var n = pickedApply().length, box = $('bulkBar');
    if (!box) return;
    var all = document.querySelectorAll('.pk-apply').length;
    $('bulkCnt').innerHTML = n ? '<b>' + n + '명</b> 골랐습니다' : '아직 안 고르셨습니다';
    box.querySelectorAll('[data-bulk]').forEach(function (b) { b.disabled = !n; });
    var a = $('bulkAll');
    if (a) { a.checked = n > 0 && n === all; a.indeterminate = n > 0 && n < all; }
  }
  A.refreshBulkApply = refreshBulk;

  /* ── 보호자 동의 (2026-09-13~ 새로 가입한 만 14세 미만) ──
     consent_required 인 사람은 **동의 전에 승인할 수 없습니다** (서버도 막습니다).
     알림톡 20번이 켜지기 전까지는 여기서 문구를 복사해 보호자께 직접 보냅니다.
     🔴 본문은 알림톡 20번과 글자까지 같습니다 — 고치지 마세요. 주소는 버튼 자리라 본문 밖에 붙입니다. */
  var CONSENT_URL = 'https://center.intomarketing.co.kr/consent.html?k=';
  var CONSENT_TXT = {};
  function consentMsg(p) {
    /* 🔴 알림톡 20번 본문과 글자까지 같습니다 (행정 문서 2026-09-13 15:52 판 · 265자).
       주소는 본문이 아니라 [동의 여부 선택하기] 버튼에 들어갑니다 — 본문에 넣지 마세요.
       나이 = 만 나이 숫자만 (「만」·「세」는 문구에 고정) · 공동체 없으면 「-」 */
    var nm = p.name || '', cm = A.commName(p.community_id);
    if (!p.community_id || !cm || cm === '-') cm = '-';
    return nm + '님의 보호자님께 안내드립니다.\n\n'
      + nm + '님이 ESC 학원지원 블로거로 신청하면서\n'
      + '보호자 연락처로 등록한 번호로 보내드립니다.\n\n'
      + '· 신청자: ' + nm + '\n'
      + '· 나이: 만 ' + ageReal(p) + '세\n'
      + '· 소속: ' + cm + '\n\n'
      + '개인정보보호법 제22조의2에 따라 만 14세 미만의\n'
      + '개인정보를 처리하려면 보호자 동의가 필요합니다.\n\n'
      + '아래 버튼에서 받는 정보와 이용 목적을 확인하신 뒤\n'
      + '동의 여부를 선택해 주세요.\n\n'
      + '· 문의: 인투마케팅 010-7318-1790\n\n'
      + 'ESC 학원지원 이은총 드림';
  }
  /* 약관 · 개인정보 · 알림 동의 (2026-09-21) — 가입할 때 받고, 옛 분들은 로그인할 때 한 번 받습니다 */
  function agreeCell(p) {
    if (!p.terms_agreed_at) return '<span class="chip c-wait">아직 안 받음 · 다음 로그인 때 받습니다</span>';
    return '<span class="chip c-ok">약관 · 개인정보 · 알림 동의</span> '
      + '<span class="mono">' + A.fdate(p.terms_agreed_at)
      + (p.agreed_terms_version ? ' · 약관 ' + esc(p.agreed_terms_version) + ' 판' : '') + '</span>';
  }
  /* 받은 방법 — 동의를 어떻게 받았는지 남깁니다. 구글 폼으로 받아 둔 5건도 여기로 적어 넣습니다. */
  var CONSENT_WAYS = ['구글 폼', '리더 확인', '보호자 카톡 · 문자', '전화 통화', '센터 동의 화면', '그 밖'];
  /* ── 보호자 동의 상자 ──
     승인 대기 카드와 블로거 상세에서 같은 것을 씁니다.
     🔴 consent_required 는 가입할 때 한 번만 계산되던 값이라, 생년월일을 나중에 받은
        옛 블로거 9명은 계속 꺼져 있었습니다(2026-09-30 서버에서 고침). 화면에서는
        **생년월일로도** 판단해서, 값이 어긋나도 상자가 사라지지 않게 합니다.
     🔴 가입 화면에 보호자 칸이 생긴 것은 2026-09-13 입니다. 그 전에 들어온 분들은
        보호자 번호가 비어 있어 동의 화면이 열리지 않습니다 → [보호자 정보 넣기]로 채웁니다.
     🔴 관리자가 넣은 번호로는 **알림톡 20번을 자동 발송하지 않습니다** — 20번 본문이
        「신청하면서 보호자 연락처로 등록한 번호로 보내드립니다」이기 때문입니다. 문구 복사로 손 발송합니다. */
  function consentBlock(p) {
    if (!p.consent_required && !needGuardian(p)) return '';
    var ok = !!p.guardian_consent_at, no = !ok && !!p.guardian_refused_at;
    var has = !!(p.guardian_phone || '');
    /* 손 발송(카톡·문자)에는 버튼이 없어서, 알림톡 버튼 자리 대신 주소를 본문 뒤에 붙입니다 */
    CONSENT_TXT[p.id] = consentMsg(p) + '\n\n▶ 동의 여부 선택하기\n' + CONSENT_URL + (p.consent_key || '');
    return '<div class="note' + (ok ? ' ok' : ' warn') + '" style="margin:10px 0" data-gbox="' + p.id + '">'
      + '<b>보호자 동의 ' + (ok ? '받음' : no ? '거부됨' : '기다리는 중') + '</b>'
      + (ok || no ? ' <span class="mono">' + A.fdate(p.guardian_consent_at || p.guardian_refused_at) + '</span>' : '')
      + (ok && p.consent_method ? ' <span class="chip c-ok">' + esc(p.consent_method) + '</span>' : '')
      + '<div class="mono" style="margin-top:4px">'
      + (has
        ? '보호자 ' + esc(p.guardian_name || '-')
          + (p.guardian_relation ? '(' + esc(p.guardian_relation) + ')' : '')
          + ' · ' + esc(fmtPhone(p.guardian_phone))
        : '보호자 정보가 아직 없습니다. 먼저 넣어 주셔야 동의 화면이 열립니다.')
      + '</div>'
      + (has && p.guardian_src === 'admin'
        ? '<div class="mono" style="margin-top:4px">관리자가 넣은 번호라 '
          + '알림톡이 자동으로 가지 않습니다. 아래 문구를 복사해 보내 주세요.</div>' : '')
      + '<div class="row" style="margin-top:8px">'
      + '<button class="btn btn-s" data-gset="' + p.id + '">'
      + (has ? '<i class="ic i-pencil"></i> 보호자 정보 고치기' : '보호자 정보 넣기') + '</button>'
      + (has
        ? '<button class="btn btn-s" data-copyconsent="' + p.id + '"><i class="ic i-clipboard-copy"></i> 보호자께 보낼 문구 복사</button>'
          + '<a class="btn btn-s" href="' + esc(CONSENT_URL + (p.consent_key || ''))
          + '" target="_blank" rel="noopener">동의 화면 열기 ↗</a>'
        : '')
      + '</div>'
      + (ok
        ? '<div class="row" style="margin-top:8px">'
          + '<button class="btn btn-s" data-guardian="' + p.id + '" data-on="0">동의 표시 지우기</button></div>'
          + (p.guardian_note ? '<div class="mono" style="margin-top:6px">' + esc(p.guardian_note) + '</div>' : '')
        : '<div class="row" style="margin-top:8px;align-items:flex-end">'
          + '<div class="fld" style="margin:0;min-width:150px"><label class="f">받은 방법</label>'
          + '<select class="inp gway">'
          + CONSENT_WAYS.map(function (w) { return '<option>' + w + '</option>'; }).join('')
          + '</select></div>'
          /* 🔑 동의를 **언제 받았는지**는 법적으로 중요한 기록입니다 (개인정보보호법 제22조의2).
             구글 폼으로 먼저 받아 둔 것을 나중에 옮겨 적을 때, 오늘 날짜로 찍히면 안 됩니다. */
          + '<div class="fld" style="margin:0;min-width:145px"><label class="f">받은 날</label>'
          + '<input class="inp gat" type="date" max="' + A.today() + '" value="' + A.today() + '"></div>'
          + '<div class="fld" style="margin:0;flex:1;min-width:180px"><label class="f">메모</label>'
          + '<input class="inp gnote" placeholder="예: 어머니 카톡으로 확인 2026-09-21"></div>'
          + '<button class="btn btn-s" data-guardian="' + p.id + '" data-on="1">동의 받았음으로 표시</button>'
          + '</div>'
          + '<div class="mono" style="margin-top:6px">개인정보보호법 제22조의2에 따라 만 14세 미만은 법정대리인 동의가 있어야 '
          + '개인정보를 처리할 수 있습니다. 동의가 끝나야 승인할 수 있습니다.</div>')
      + '</div>';
  }

  /* 보호자 성함 · 휴대전화 · 관계를 넣는 창. 🔴 블로거 쪽 입력 경로는 늘리지 않습니다 —
     9/13 에 정한 「보호자 정보는 가입 화면에서만」은 그 뜻이었고, 이것은 관리자 전용입니다. */
  function showGuardian(p) {
    var m = $('gModal');
    if (!m) {
      /* ⚠️ .modal/.mbox 라는 CSS 는 없습니다 — 실제로 있는 것은 .ovl/.ovlcard 입니다 */
      m = document.createElement('div'); m.id = 'gModal'; m.className = 'ovl hide';
      document.body.appendChild(m);
    }
    /* 관계는 가입 화면과 같습니다 — 부 · 모 · 기타(직접 적기, 예: 후견인) */
    var rel = p.guardian_relation || '';
    var etc = rel && rel !== '부' && rel !== '모';
    m.innerHTML = '<div class="ovlcard" style="max-width:460px">'
      + '<h3>' + esc(p.name) + ' 님의 보호자 정보</h3>'
      + '<div class="mono" style="margin-top:6px">만 ' + (ageReal(p) == null ? '?' : ageReal(p))
      + '세 · ' + esc(A.commName(p.community_id)) + '</div>'
      + '<div class="note warn" style="margin:12px 0">여기서 넣은 번호로는 '
      + '<b>알림톡이 자동으로 가지 않습니다.</b> 넣으신 뒤 [문구 복사]로 보호자께 직접 보내 주세요.</div>'
      + '<div class="fld"><label class="f">보호자 성함</label>'
      + '<input class="inp" id="gName" autocomplete="off" placeholder="홍길동" value="'
      + esc(p.guardian_name || '') + '"></div>'
      + '<div class="fld"><label class="f">보호자 휴대전화</label>'
      + '<input class="inp" id="gPhone" type="tel" inputmode="numeric" placeholder="010-0000-0000" value="'
      + esc(fmtPhone(p.guardian_phone)) + '"></div>'
      + '<div class="fld"><label class="f">아동과의 관계</label>'
      + '<select class="inp" id="gRel"><option value="">고르세요</option>'
      + '<option' + (rel === '부' ? ' selected' : '') + '>부</option>'
      + '<option' + (rel === '모' ? ' selected' : '') + '>모</option>'
      + '<option value="기타"' + (etc ? ' selected' : '') + '>기타</option></select></div>'
      + '<div class="fld' + (etc ? '' : ' hide') + '" id="gRelEtcBox"><label class="f">관계 직접 적기</label>'
      + '<input class="inp" id="gRelEtc" autocomplete="off" maxlength="20" placeholder="예) 후견인" value="'
      + (etc ? esc(rel) : '') + '"></div>'
      + '<div class="row" style="margin-top:16px">'
      + '<button class="btn btn-p" data-gsave="' + p.id + '">저장</button>'
      + '<button class="btn" data-gclose="1">닫기</button></div></div>';
    m.classList.remove('hide');
    $('gRel').onchange = function () {
      $('gRelEtcBox').classList.toggle('hide', this.value !== '기타');
      if (this.value === '기타') $('gRelEtc').focus();
    };
  }

  function applyCard(p) {
    var chip = p.status === 'pending' ? '<span class="chip c-wait">기다리는 중</span>'
      : p.status === 'hold' ? '<span class="chip c-off">보류</span>'
        : '<span class="chip c-bad">거절함</span>';
    var btns = p.status === 'rejected'
      ? '<button class="btn btn-s" data-act="pending" data-id="' + p.id + '">다시 대기로</button>'
      : (p.consent_required && !p.guardian_consent_at
          ? '<button class="btn btn-s" disabled title="보호자 동의가 끝나야 승인할 수 있습니다">승인 (보호자 동의 대기)</button>'
          : '<button class="btn btn-a btn-s" data-act="approved" data-id="' + p.id + '">승인 (1단계로 시작)</button>')
      + (p.status === 'hold' ? '' : '<button class="btn btn-s" data-act="hold" data-id="' + p.id + '">보류</button>')
      + '<button class="btn btn-s" data-act="rejected" data-id="' + p.id + '">거절</button>'
      + '<button class="btn btn-s" data-act="low" data-id="' + p.id + '">저품질로 표시</button>';

    return '<div class="person">'
      + '<div class="row" style="justify-content:space-between">'
      + '<label class="row" style="gap:10px;margin:0;cursor:pointer;align-items:flex-start">'
      + '<input type="checkbox" class="pk-apply" value="' + p.id + '" style="margin-top:5px">'
      + '<span><h4>' + esc(p.name)
      + (p.birth_date ? ' <span class="mono">' + ageGrade(p) + '세</span>'
         : p.age ? ' <span class="mono">' + p.age + '세?</span>' : '')
      + minorChip(p) + '</h4>'
      + '<span class="meta">' + esc(A.commName(p.community_id)) + ' · ' + A.fdate(p.created_at) + ' 신청</span>'
      + '</span></label>'
      + chip + '</div>'
      + '<dl class="kv">'
      + '<dt>블로그</dt><dd>' + nidCell(p) + '</dd>'
      + '<dt>이웃 수</dt><dd>' + neighborCell(p) + '</dd>'
      + '<dt>연락처</dt><dd class="mono">' + esc(p.phone || '-')
      /* ⚠️ 우리는 문자·카톡을 자동으로 못 보냅니다(사업자 발신프로필이 있어야 합니다).
         그래서 **보낼 문구를 만들어 드리고 복사만** 하시게 합니다. 알림 화면과 같은 방식입니다. */
      + '<div class="row" style="margin-top:6px">'
      + '<button class="btn btn-s" data-askmsg="url:' + p.id + '"><i class="ic i-clipboard-copy"></i> 주소 물어보기</button>'
      + '<button class="btn btn-s" data-askmsg="nb:' + p.id + '"><i class="ic i-clipboard-copy"></i> 이웃 수 물어보기</button>'
      + '</div></dd>'
      + '<dt>이메일</dt><dd class="mono">' + esc(p.email) + '</dd>'
      + (p.reject_reason ? '<dt>거절 사유</dt><dd>' + esc(p.reject_reason) + '</dd>' : '')
      + '<dt>동의</dt><dd>' + agreeCell(p) + '</dd>'
      + '</dl>'
      + consentBlock(p)
      + '<div class="row">' + btns + '</div></div>';
  }
  /* 새 비밀번호를 보여 주는 창 — 저장하지 않으므로 닫으면 다시 못 봅니다.
     그래서 「보내는 문구 복사」를 같이 둡니다. */
  function showPw(who, pw) {
    var m = $('pwModal');
    if (!m) {
      m = document.createElement('div');
      /* ⚠️ .modal/.mbox 라는 CSS 는 없습니다 — 그렇게 만들면 창이 뜨지 않고
         화면 맨 아래에 그냥 붙습니다. 실제로 있는 것은 .ovl/.ovlcard 입니다. */
      m.id = 'pwModal'; m.className = 'ovl hide';
      document.body.appendChild(m);
    }
    m.innerHTML = '<div class="ovlcard" style="max-width:520px;'
      + 'max-height:calc(100vh - 40px);overflow:auto">'
      + '<h3>' + esc(who.name) + ' 님의 새 비밀번호</h3>'
      + '<div class="note warn" style="margin:12px 0">'
      + '저장해 두지 않으니 <b>이 창을 닫으면 다시 볼 수 없습니다.</b> '
      + '지금 복사해서 본인에게 전해 주세요.</div>'
      + '<div style="font-family:var(--mono);font-size:22px;font-weight:800;letter-spacing:1px;'
      + 'text-align:center;padding:16px;background:var(--surface-2);border-radius:10px;'
      + 'border:1px solid var(--line);user-select:all">' + esc(pw) + '</div>'
      + '<div class="mono" style="margin-top:10px">아이디(이메일) · ' + esc(who.email || '-') + '</div>'
      + '<div class="note" style="margin-top:10px">본인이 들어가서 '
      + '왼쪽 아래 [<i class="ic i-key-round"></i> 비밀번호 바꾸기]로 바꾸기 전까지는 이 비밀번호가 카톡 대화방에 남아 있습니다. '
      /* ⚠️ 「바꾸라는 안내」 띠는 블로거 화면에만 있습니다. 블로거를 겸하지 않는
         직원에게는 안 뜨므로, 안 뜬다고 적어야 관리자가 직접 말해 줍니다. */
      + (A.PEOPLE.some(function (x) { return x.id === who.id; })
          ? '들어오시면 바꾸라는 안내가 뜹니다.'
          : '직원 계정이라 안내 띠가 뜨지 않습니다. 바꾸시라고 꼭 말씀해 주세요.')
      + '</div>'
      + '<div class="row" style="margin-top:16px">'
      + '<button class="btn btn-p" data-pwcopy="' + esc(pw) + '"><i class="ic i-clipboard-copy"></i> 보낼 문구 복사</button>'
      + '<button class="btn" data-pwclose="1">닫았습니다</button></div></div>';
    m.classList.remove('hide');
    m.dataset.who = who.id;
  }

  /* ── 블로그 주소 칸 ──
     ⚠️ 네이버 아이디는 소문자만 씁니다. 대문자로 적어 내신 분들 주소가 안 열렸는데
     (blog.naver.com/Haeun_726 → 없는 아이디), 그동안 고칠 데가 없어서
     「거절 → 재신청」밖에 방법이 없었습니다. 잘못 쓴 것뿐인데 너무 큰 벌입니다.
     여기서 그 자리에서 고칩니다. 정리는 서버 blogger_norm_nid() 가 한 번 더 합니다. */
  var NID_EDIT = {};
  var BD_EDIT = {};                       /* 생년월일을 고치는 중인 사람 */
  function nidCell(p) {
    if (NID_EDIT[p.id]) {
      return '<span data-nidbox="' + p.id + '">'
        + '<input class="inp" style="width:230px;display:inline-block" data-nidin="' + p.id + '" '
        + 'value="' + esc(p.naver_id || '') + '" placeholder="myblogid" autocapitalize="off" '
        + 'autocorrect="off" spellcheck="false"> '
        + '<button class="btn btn-p btn-s" data-nidsave="' + p.id + '">저장</button> '
        + '<button class="btn btn-s" data-nidcancel="' + p.id + '">취소</button>'
        + '<div class="mono" style="margin-top:4px">blog.naver.com/ 뒤의 아이디를 적습니다. '
        + '주소를 통째로 붙여넣으셔도 됩니다. 대문자는 소문자로 바꿔 저장됩니다.</div></span>';
    }
    return '<span data-nidbox="' + p.id + '">'
      + '<a class="mono" href="' + esc(p.blog_url) + '" target="_blank" rel="noopener">'
      + esc((p.blog_url || '').replace(/^https?:\/\//, '')) + ' ↗</a>'
      + (p.blog_alias ? ' <span class="mono">' + esc(p.blog_alias) + '</span>' : '')
      + ' <button class="btn btn-s" data-nidedit="' + p.id + '" '
      + 'title="신청 때 잘못 적었으면 승인 전에도 여기서 고칩니다"><i class="ic i-pencil"></i> 아이디 고치기</button></span>';
  }

  /* ── 블로거 목록의 이웃 수 칸 ──
     ⚠️ 예전엔 승인 대기 카드에서만 고칠 수 있어서, 승인하고 나면 고칠 데가 없었습니다.
     시간이 지나 이웃이 늘거나 승인할 때 안 적어 두었으면 손댈 방법이 없었습니다.
     숫자를 누르면 그 자리에서 고쳐집니다. */
  function nbCell(p) {
    var has = p.neighbors != null, hid = !has && p.neighbors_checked_at;
    return '<button class="nbbtn' + (has ? '' : ' none') + '" data-nbopen="' + p.id + '" '
      + 'title="눌러서 고치기">' + esc(A.nbText(p)) + '</button>'
      + (p.neighbors_checked_at
        ? '<div class="mono" style="font-size:10.5px">'
          + (hid ? '열어봄 · ' : '') + A.fdate(p.neighbors_checked_at) + '</div>'
        : has ? '' : '<div class="mono" style="font-size:10.5px">본인 신고</div>');
  }
  /* 숫자를 누르면 그 칸이 입력칸으로 바뀝니다 */
  function nbEdit(td, p) {
    td.innerHTML = '<div class="row" style="gap:4px;justify-content:flex-end">'
      + '<input class="inp" style="width:78px;padding:4px 6px;font-size:12px;text-align:right" '
      + 'data-nb="' + p.id + '" type="number" placeholder="숫자" '
      + 'value="' + (p.neighbors == null ? '' : p.neighbors) + '">'
      + '<button class="btn btn-a btn-s" data-savenb="' + p.id + '" style="padding:4px 8px">저장</button>'
      + '<button class="btn btn-s" data-nbhide="' + p.id + '" style="padding:4px 8px" '
      + 'title="블로그에 이웃 수가 안 보일 때">비공개</button>'
      + '</div>'
      + '<div class="mono" style="font-size:10.5px">본인 신고 ' + esc(p.neighbors_band || '-') + '</div>';
    var i = td.querySelector('input'); if (i) { i.focus(); i.select(); }
  }

  function neighborCell(p) {
    var hid = p.neighbors == null && p.neighbors_checked_at;
    return '<span class="mono">본인 신고 ' + esc(p.neighbors_band || '-') + '</span> '
      + '<input class="inp" style="width:110px;display:inline-block;padding:4px 8px;font-size:13px" '
      + 'data-nb="' + p.id + '" type="number" placeholder="실제 숫자" value="' + (p.neighbors == null ? '' : p.neighbors) + '">'
      + ' <button class="btn btn-s" data-savenb="' + p.id + '">확인 저장</button>'
      /* 이웃 수를 감춰 둔 블로그가 많습니다 — 못 봤다는 것을 기록해 둬야
         「아직 안 열어봤다」와 구분됩니다 */
      + ' <button class="btn btn-s" data-nbhide="' + p.id + '" '
      + 'title="블로그에 이웃 수가 안 보일 때">비공개</button>'
      + (p.neighbors_checked_at
        ? '<div class="mono">' + (hid ? '<b>비공개</b> — ' : '') + A.fdate(p.neighbors_checked_at) + ' 확인</div>'
        : '');
  }

  /* ── 블로거 목록 거르개 (2026-10-21) ──
     눌러서 걸러 보고 몇 명인지 셉니다. **여러 개 고를 수 있고**, 같은 칩을
     다시 누르면 꺼집니다.
     🔑 여러 개 고르면 «하나라도 해당하는 사람»을 모읍니다(합집합).
        「쉬는 블로거 + 교육 미이수」 = 둘 중 하나라도 해당하는 사람 수입니다.
        한 사람이 두 조건에 다 걸려도 한 번만 셉니다.
     숫자는 위 거르개(공동체·단계·이름)를 적용한 뒤 세므로,
     「논산 + 교육 미이수」처럼 좁혀 볼 수 있습니다.
     🔴 쉬는 블로거는 「쉬는 블로거」 칩에서만 보입니다 (2026-12-20 이은총 님).
        전체 · 교육 미이수 · 교육 이수 · 연습 필요의 숫자와 목록에서 모두 빠집니다. */
  var LIST_FILTERS = [];
  function resting(p) { return p.status === 'paused'; }
  var LIST_CHIPS = [
    { k: 'paused',   ko: '쉬는 블로거', tip: '쉬게 한 분입니다. 글을 받지 않습니다',
      f: resting },
    { k: 'edu_no',   ko: '교육 미이수', tip: '필수 교육 영상·요약이 아직 끝나지 않았습니다. 글을 배정할 수 없습니다',
      f: function (p) { return !resting(p) && !stat(p.id).ready; } },
    { k: 'edu_ok',   ko: '교육 이수',   tip: '교육이 끝나 글을 받을 수 있습니다',
      f: function (p) { return !resting(p) && !!stat(p.id).ready; } },
    { k: 'practice', ko: '연습 필요',   tip: '교육은 끝났는데 연습글을 다 올리지 않았습니다. 교육 이수에도 들어갑니다.',
      f: function (p) { return !resting(p) && !!stat(p.id).ready && needsPractice(p.id); } }
  ];
  /* 고른 칩 중 하나라도 해당하면 포함 (합집합) */
  function listPick(p) {
    if (!LIST_FILTERS.length) return !resting(p);
    return LIST_CHIPS.some(function (c) {
      return LIST_FILTERS.indexOf(c.k) >= 0 && c.f(p);
    });
  }
  function renderListFilter(base) {
    var box = $('listFilter'); if (!box) return;
    var picked = base.filter(listPick).length;
    box.innerHTML = '<button data-listf=""' + (LIST_FILTERS.length ? '' : ' class="on"')
      + ' title="거르기를 모두 끕니다. 쉬는 블로거는 빠져 있습니다">전체 '
      + base.filter(function (p) { return !resting(p); }).length + '</button>'
      + LIST_CHIPS.map(function (c) {
        var n = base.filter(c.f).length;
        return '<button data-listf="' + c.k + '"'
          + (LIST_FILTERS.indexOf(c.k) >= 0 ? ' class="on"' : '')
          + ' title="' + esc(c.tip) + '">' + c.ko + ' ' + n + '</button>';
      }).join('')
      + (LIST_FILTERS.length
        ? '<span class="mono" style="margin-left:8px;align-self:center">'
          + '고른 ' + LIST_FILTERS.length + (LIST_FILTERS.length > 1 ? '가지 중 하나라도' : '가지에')
          + ' 해당하는 사람 <b>' + picked + '명</b>'
          + '</span>'
        : '');
  }

  function renderList() {
    var q = ($('fName').value || '').trim(), cid = $('fComm').value;
    var lvf = $('fLevel') ? $('fLevel').value : '';
    var rows = A.PEOPLE.filter(function (p) {
      if (p.status !== 'approved' && p.status !== 'paused') return false;
      if (cid && p.community_id !== cid) return false;
      if (lvf && String(p.level) !== lvf) return false;
      if (q && p.name.indexOf(q) < 0) return false;
      /* 검수자·관리자로 올라간 사람은 「검수자 / 관리자」 탭으로 갑니다.
         병행에 체크한 사람만 여기 남습니다 */
      if (blogRoleOf(p.id) && !p.also_blogging) return false;
      return true;
    });

    /* 칩 숫자는 거르개를 걸기 «전» 수입니다 — 눌러도 다른 칩 숫자가 흔들리지 않게 */
    renderListFilter(rows);
    var restN = rows.filter(resting).length;
    rows = rows.filter(listPick);
    if (!rows.length) {
      $('listBox').innerHTML = A.empty(LIST_FILTERS.length
        ? '고르신 조건에 해당하는 블로거가 없습니다.' : '해당하는 블로거가 없습니다.')
        /* 이름으로 찾은 분이 쉬는 중이면 「없는 사람」으로 오해하지 않게 */
        + (restN && LIST_FILTERS.indexOf('paused') < 0
          ? '<div class="mono" style="text-align:center;margin-top:8px">쉬는 블로거 중에는 '
            + restN + '명 있습니다. 위 「쉬는 블로거」를 눌러 보세요.</div>' : '');
      return;
    }

    $('listBox').innerHTML = '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>이름</th><th>공동체</th><th>단계</th><th>편당</th><th>이웃</th>'
      + '<th>통과율</th><th>평균 노출</th><th>이번 달</th><th>누적</th><th>교육</th><th></th></tr></thead><tbody>'
      + rows.map(function (p) {
        var s = stat(p.id), lv = A.levelOf(p.level);
        var pass = s.judged ? Math.round(s.pass_first / s.judged * 100) + '%' : '-';
        var opts = A.LEVELS.map(function (l) {
          return '<option value="' + l.lv + '"' + (l.lv === p.level ? ' selected' : '') + '>' + l.lv + '단계</option>';
        }).join('');
        return '<tr data-brow="' + p.id + '"><td>'
          + '<button class="nmbtn" data-bopen="' + p.id + '" title="눌러서 신청 내용 보기">'
          + esc(p.name) + '</button>'
          + (p.wants_more ? ' <span class="chip c-ok"><i class="ic i-star-fill"></i> 많이 원함</span>' : '')
          + '<div class="mono nw">' + esc(p.phone || '') + '</div></td>'
          + '<td>' + esc(A.commName(p.community_id)) + '</td>'
          + '<td>' + A.lvBadge(p.level) + '</td><td class="num">' + won(lv.rate) + '</td>'
          + '<td class="num">' + nbCell(p) + '</td>'
          + '<td class="num">' + pass + '</td>'
          + '<td class="num">' + rankAvgCell(s) + '</td>'
          + '<td class="num">' + (s.done_month || 0) + '</td><td class="num">' + (s.done_total || 0) + '</td>'
          + '<td>' + (s.ready ? '<span class="chip c-ok">'
              /* 교육 면제로 풀린 사람은 「완료」가 아니라 그렇게 적습니다 — 안 들은 것을 들은 것처럼
                 보이면 나중에 누가 뭘 들었는지 알 수 없습니다 (2026-11-12) */
              + (p.edu_exempt ? '교육 면제' : '완료') + '</span>'
              + (needsPractice(p.id)
                  ? ' <span class="chip c-info" title="교육은 끝났고 연습글이 남았습니다. 2026-11-04 부터는 진짜 주문을 맡을 수 없습니다">연습 필요 '
                    + practiceDone(p.id) + '/' + practiceNeed() + '</span>'
                  : practiceExempt(p.id)
                  ? ' <span class="chip c-wait" title="관리자가 풀어 준 사람입니다">연습 면제</span>' : '')
            : '<span class="chip c-wait">미완</span>') + practiceTakenChip(p.id) + '</td>'
          + '<td><div class="row">'
          + '<select class="inp" style="width:auto;padding:4px 8px;font-size:12px" data-lv="' + p.id + '">' + opts + '</select>'
          + '<button class="btn btn-s" data-openpm="' + p.id + '">검수자·관리자로 ↑</button>'
          + '<button class="btn btn-s" data-wants="' + p.id + '" data-on="' + (p.wants_more ? 1 : 0)
          + '" title="글을 많이 받고 싶다는 표시. 켜면 배정에서 먼저 갑니다">'
          + (p.wants_more ? '<i class="ic i-star-fill"></i> 많이' : '<i class="ic i-star"></i> 많이') + '</button>'
          /* 연습글을 안 마친 사람에게도 진짜 주문을 주어야 할 때 풉니다 (이은총 님 2026-10-27)
             이미 진짜 글을 맡은 적 있는 사람은 저절로 면제라 단추가 필요 없습니다 */
          + ((needsPractice(p.id) || practiceExempt(p.id))
            ? '<button class="btn btn-s" data-pexempt="' + p.id + '" data-on="' + (practiceExempt(p.id) ? 1 : 0)
              + '" title="켜면 연습글을 안 마쳐도 진짜 주문을 맡을 수 있습니다">'
              + (practiceExempt(p.id) ? '연습 면제 끄기' : '연습 면제') + '</button>'
            : '')
          /* 교육 면제 — 이미 일을 아는 사람(대표·실무자 등)이 블로거로 쓸 때 필수 영상·1차 줌을
             다시 듣지 않아도 되게 풉니다 (이은총 님 2026-11-12).
             🔴 교육을 실제로 마친 사람에게는 단추를 안 보입니다 — 쓸 데가 없고 헷갈리기만 합니다. */
          + ((!s.ready || p.edu_exempt)
            ? '<button class="btn btn-s" data-eexempt="' + p.id + '" data-on="' + (p.edu_exempt ? 1 : 0)
              + '" title="켜면 필수 교육 영상·1차 줌을 안 들어도 글을 받습니다">'
              + (p.edu_exempt ? '교육 면제 끄기' : '교육 면제') + '</button>'
            : '')
          + '<button class="btn btn-s" data-act="' + (p.status === 'approved' ? 'paused' : 'approved')
          + '" data-id="' + p.id + '">' + (p.status === 'approved' ? '쉬게 하기' : '다시 활동') + '</button>'
          + '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ── 블로거 신청 내용 펼쳐 보기 ──
     ⚠️ 승인하고 나면 신청서에 적은 것(나이·네이버 아이디·별명·이웃 구간·이메일)을
     볼 데가 없었습니다. 블로그 주소조차 목록에 없어서 확인하러 갈 수가 없었습니다.
     승인 대기 카드에서 보이던 것을 승인 뒤에도 그대로 볼 수 있게 합니다. */
  function bDetailRow(p) {
    var role = blogRoleOf(p.id);
    function kvrow(k, v) {
      return '<dt>' + k + '</dt><dd>' + (v || '<span class="mono">-</span>') + '</dd>';
    }
    return '<tr class="bdetail" data-bdet="' + p.id + '"><td colspan="11">'
      + '<div class="bdbox">'
      + '<div class="sec" style="margin-top:0">신청서에 적은 것</div>'
      + '<dl class="kv">'
      + kvrow('공동체', esc(A.commName(p.community_id)))
      + kvrow('이름', esc(p.name))
      + kvrow('나이', ageCell(p))
      /* 승인 대기 카드와 똑같은 상자입니다 — 보호자 정보 넣기 · 문구 복사 · 동의 화면 · 동의 기록이
         승인 뒤에도 다 있어야 합니다(옛 블로거 9명이 여기밖에 안 보입니다) */
      + (needGuardian(p) || p.consent_required ? kvrow('보호자 동의', consentBlock(p)) : '')
      + kvrow('네이버 아이디', p.naver_id ? '<span class="mono">' + esc(p.naver_id) + '</span>' : '')
      + kvrow('블로그 별명', esc(p.blog_alias || ''))
      + kvrow('블로그 주소', nidCell(p))
      + kvrow('로그인', '<span class="mono">' + esc(p.email || '-') + '</span> '
        + '<button class="btn btn-s" data-pwreset="' + p.id + '" '
        + 'title="비밀번호를 잊으셨을 때 새로 만들어 드립니다"><i class="ic i-key-round"></i> 비밀번호 초기화</button>'
        + '<div class="mono" style="margin-top:4px">메일 비밀번호와 따로 쓰는 '
        + '블로그 센터 전용 비밀번호입니다</div>')
      + kvrow('이웃 수', '<span class="mono">본인 신고 ' + esc(p.neighbors_band || '-') + '</span>'
        + (p.neighbors != null ? ' · 확인 <b>' + won(p.neighbors) + '명</b>'
          + (p.neighbors_checked_at ? ' <span class="mono">(' + A.fdate(p.neighbors_checked_at) + ')</span>' : '')
          : ' <span class="mono">· 아직 확인 안 함</span>'))
      + kvrow('전화번호', '<span class="mono">' + esc(p.phone || '-') + '</span>')
      + kvrow('이메일 (로그인 아이디)', '<span class="mono">' + esc(p.email || '-') + '</span>')
      + '</dl>'
      + '<div class="sec">우리가 기록한 것</div>'
      + '<dl class="kv">'
      + kvrow('신청 · 승인', A.fdate(p.created_at)
        + (p.approved_at ? ' 신청 → ' + A.fdate(p.approved_at) + ' 승인' : ' 신청'))
      + kvrow('단계 · 단가', p.level + '단계 · 편당 ' + won(A.levelOf(p.level).rate) + '원'
        + (p.rate_override ? ' <b>(개인 단가 ' + won(p.rate_override) + '원)</b>' : ''))
      + kvrow('블로그 품질', p.quality === 'low'
        ? '<span class="chip c-bad">저품질로 표시함</span> ' + esc(p.quality_note || '')
        : '<span class="chip c-ok">이상 없음</span>')
      + (role ? kvrow('ESC 직분', '<b>' + esc(ROLE_KO[role] || role) + '</b>'
        + (p.also_blogging ? ' · 블로거 병행' : ' · 글은 안 받음')) : '')
      + (p.reject_reason ? kvrow('거절 사유', esc(p.reject_reason)) : '')
      + (p.note ? kvrow('메모', esc(p.note)) : '')
      + '</dl>'
      + '<div class="row" style="margin-top:14px">'
      + (p.blog_url
        ? '<a class="btn btn-a btn-s" href="' + esc(p.blog_url) + '" target="_blank" rel="noopener">'
          + '<i class="ic i-notebook-pen"></i> 블로그 열어보기 ↗</a>' : '')
      + '<button class="btn btn-s" data-seeblog="' + p.id + '"><i class="ic i-user"></i> 이 사람 화면으로 가기</button>'
      + '<span class="mono">이 사람이 보는 화면 그대로 열립니다 (보기 전용)</span>'
      + '</div>'
      + eraseBox(p)
      + '</div></td></tr>';
  }

  /* ── 개인정보 지우기 (개인정보보호법 제21조 · 개인정보처리방침 제8조) ──
     쉼(paused)은 화면만 막고 정보는 그대로 남습니다. 앞으로 쓰지 않기로 한 분은 지워야 합니다.
     🔴 로그인 계정은 **지우지 않고 영구 차단**합니다 — 계정을 지우면 bloggers 행이 딸려 가고,
        그러면 blog_payouts(원고료 지급 내역)까지 같이 사라집니다. 방침 제4조는 그 내역을
        국세기본법에 따라 5년 보관하도록 정하고 있습니다. 그래서 사람을 알아볼 수 있는 값만 지웁니다. */
  function eraseBox(p) {
    var done = ERASED[p.id];
    if (done) {
      return '<div class="note" style="margin-top:14px">'
        + '<b>개인정보를 지웠습니다</b> <span class="mono">' + A.fdate(done.erased_at) + '</span>'
        + (done.auth_blocked ? ' <span class="chip c-ok">로그인 막음</span>'
           : ' <span class="chip c-bad">로그인이 안 막혔으니 다시 눌러 주세요</span>')
        + '<div class="mono" style="margin-top:4px">· 사유: ' + esc(done.reason) + '</div>'
        + '<div class="mono">· 지운 알림 ' + (done.notes_deleted || 0) + '건 · '
        + '이름을 가린 기록 ' + ((done.logs_hidden || 0) + (done.notes_hidden || 0)) + '건</div>'
        + '<div class="mono" style="margin-top:4px">원고료 지급 내역은 남아 있습니다 '
        + '(방침 제4조 · 국세기본법 5년).</div></div>';
    }
    if (!A.IS_OWNER) return '';
    return '<div class="note warn" style="margin-top:14px">'
      + '[개인정보 지우기]를 누르면 앞으로 쓰지 않기로 한 분의 이름, 생년월일, 연락처, '
      + '블로그 주소, 보호자 정보가 <b>되돌릴 수 없게</b> 지워지고 로그인이 영구히 막힙니다.'
      + '<div class="mono" style="margin-top:4px">글과 원고료 지급 내역은 남습니다. '
      + '먼저 <b>쉬게 하기</b>와 <b>맡은 글 회수</b>를 끝내 주세요.</div>'
      + '<div class="row" style="margin-top:8px">'
      + '<button class="btn btn-s" data-erase="' + p.id + '"><i class="ic i-trash-2"></i> 개인정보 지우기</button></div></div>';
  }

  /* ── 검수자 / 관리자 ── */
  function blogRoleOf(id) {
    var s = A.BLOGSTAFF.filter(function (x) { return x.id === id; })[0];
    return s ? s.role : null;             /* 'admin' | 'review' | 'owner' | null */
  }
  var ROLE_KO = { owner: '최고관리자', admin: '관리자', review: '검수자' };
  var STAFF_FILTER = [];                  /* 비어 있으면 전부 */

  /* 한 사람의 '상태' — 거르기와 표시에 같이 씁니다 */
  function staffKind(s) {
    if (s.role === 'owner') return 'owner';
    var p = A.PEOPLE.filter(function (x) { return x.id === s.id; })[0];
    var also = p && p.also_blogging;
    return (also ? 'both_' : '') + s.role;   /* admin / review / both_admin / both_review */
  }
  var KIND_KO2 = {
    owner: '최고관리자', admin: '관리자', review: '검수자',
    both_admin: '블로거 병행 관리자', both_review: '블로거 병행 검수자'
  };

  async function loadBlogStaff() {
    var rows = await A.sel('staff');
    A.ALLSTAFF = rows;                    /* 검수 기록에서 이름을 찾을 때 씁니다 */
    A.BLOGSTAFF = rows.filter(function (s) {
      return s.status === 'approved' &&
        (s.role === 'owner' || (s.perms && (s.perms.blog_admin || s.perms.blog_review)));
    }).map(function (s) {
      var role = s.role === 'owner' ? 'owner' : (s.perms && s.perms.blog_admin) ? 'admin' : 'review';
      return { id: s.id, name: s.name, email: s.email, phone: s.phone,
               role: role, blogRole: ROLE_KO[role], escRole: s.role, perms: s.perms || {},
               home: s.community_id || null,        /* 소속 — null 이면 ESC 본부 */
               comms: (s.perms && s.perms.blog_comms) || [] };
    });
    var b = $('tcStaff'); if (b) b.textContent = A.BLOGSTAFF.length;

    /* 로그인한 본인 — 미리보기에서 돌아올 때 여기로 되돌립니다 */
    var myId = A.SESSION && A.SESSION.user ? A.SESSION.user.id : null;
    var self = A.BLOGSTAFF.filter(function (s) { return s.id === myId; })[0];
    A.SELF_NAME = (self && self.name) || (A.SESSION && A.SESSION.user ? A.SESSION.user.email : '');
    A.SELF_COMMS = self ? self.comms : [];

    /* 지금 보고 있는 사람이 맡은 공동체 (검수 화면 형광펜에 씁니다) */
    var seen = A.BLOGSTAFF.filter(function (s) { return s.id === A.PREVIEW_STAFF; })[0];
    A.MY_COMMS = A.PREVIEW_STAFF ? (seen ? seen.comms : []) : A.SELF_COMMS;
  }

  /* ── 의뢰 시작 (9/15) ──
     입금 확인 → 담당자가 카톡으로 자료 요청·확인 → [의뢰 시작] → 그날부터 30일이 주문 마감.
     시작 전에는 블로거에게 맡길 수 없습니다(서버 posts_assign 이 막음). 운영 매뉴얼 준비판 C 문구와 같은 순간입니다. */
  function kstDay(ts) { var t = Date.parse(ts); return isNaN(t) ? '' : new Date(t + 9 * 3600000).toISOString().slice(0, 10); }
  function mdKo(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? (+m[2]) + '월 ' + (+m[3]) + '일' : ''; }
  function plusDays(d, n) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function startRow(o) {
    /* ── 연습 주문 (이은총 님 2026-11-13) ──
       입금도 마감도 업체 알림도 없습니다. 「연습 주문」을 켜는 순간 서버가 시작까지
       같이 해 주므로, 여기서는 그렇게 되었다고 알려 주기만 합니다. */
    if (o.is_practice) {
      return '<div class="note" style="margin-top:14px"><i class="ic i-flask-conical"></i> 연습 주문이라 '
        + '입금 확인, 의뢰 시작, 주문 마감이 없습니다. '
        + '바로 블로거에게 맡기실 수 있습니다.'
        + '<div class="mono" style="margin-top:7px">'
        + '· 편수를 맞출 필요가 없어 글을 얼마든지 더 만드실 수 있습니다<br>'
        + '· 마감이 없으니 마감 지남 표시도 뜨지 않습니다<br>'
        + '· 업체에는 아무 알림도 가지 않습니다<br>'
        + '· 블로거 원고료는 주문 카드에서 정한 <b>편당 '
        + (o.practice_rate == null ? '(아직 안 정함)' : won(o.practice_rate) + '원') + '</b>'
        + '</div></div>';
    }
    if (!o.started_at) {
      return '<div class="note warn" style="margin-top:14px">의뢰 시작 전입니다. '
        + '담당자가 카톡으로 자료를 받고 확인한 뒤 누르세요. 주문 마감은 누른 날부터 30일입니다. '
        + '시작 전에는 블로거에게 맡길 수 없습니다.'
        + '<div class="row" style="margin-top:10px">'
        + '<button class="btn btn-p btn-s" data-start="' + o.id + '">▶ 의뢰 시작</button>'
        + '<span class="mono">오늘 누르면 마감 ' + mdKo(plusDays(A.today(), 30)) + '</span></div></div>';
    }
    var sd = kstDay(o.started_at);
    return '<div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap">'
      + '<span class="chip c-info">시작 ' + mdKo(sd) + '</span>'
      + '<span class="mono">주문 마감 <b>' + mdKo(o.deadline) + '</b>'
      + (o.started_by ? ' · 누른 분 ' + esc(staffName(o.started_by) || '') : '') + '</span>'
      + '<button class="btn btn-s" data-startcopy="' + o.id + '"><i class="ic i-clipboard-copy"></i> 시작 안내 문구 복사</button>'
      + (sd === A.today() ? '<button class="btn btn-s" data-startundo="' + o.id + '">되돌리기</button>' : '')
      + '</div>';
  }
  /* 담당자가 카톡으로 보내는 시작 안내 — 운영 매뉴얼 준비판 C (고정 문구) */
  function startMsg(o) {
    var sd = kstDay(o.started_at), me = staffName(o.started_by) || '○○○';
    return o.academy_name + ' 담당자님, 보내주신 자료 확인을 마쳤습니다.\n'
      + (sd === A.today() ? '오늘(' + mdKo(sd) + ')' : mdKo(sd)) + '부터 작업을 시작합니다.\n\n'
      + '· 주문: ' + o.total_qty + '편\n'
      + '· 마감: ' + mdKo(o.deadline) + '까지 모두 올라갑니다\n\n'
      + '글마다 어느 단계인지는 진행 현황 페이지에서 보실 수 있습니다.\n'
      + 'https://center.intomarketing.co.kr/status.html?k=' + o.share_key + '\n\n'
      /* 🔴 고객에게 보내는 글이라 인투마케팅입니다 (2026-10-08 채널 승인).
         블로거에게 복사해 보내는 문구의 서명(A.SIGN)은 그대로 「ESC 학원지원 이은총 드림」입니다 —
         그 값이 승인된 알림톡 17종의 서명이라, 바꾸면 전부 재심사입니다. */
      + '인투마케팅 블로그 담당 ' + me + ' 드림';
  }
  async function copyText(txt, okMsg) {
    try { await navigator.clipboard.writeText(txt); A.toast(okMsg); }
    catch (e) { window.prompt('아래 문구를 복사해 주세요', txt); }
  }
  /* 창을 띄우지 않고 복사만 해 봅니다 — 됐으면 true (2026-11-08)
     단추를 누른 그 자리에서만 부르세요. 서버를 다녀온 뒤에 부르면 늘 false 입니다. */
  async function copyQuiet(txt) {
    try { await navigator.clipboard.writeText(txt); return true; } catch (e) { return false; }
  }

  function staffName(id) {
    if (!id) return null;
    var s = (A.ALLSTAFF || []).filter(function (x) { return x.id === id; })[0];
    return s ? (s.name || s.email) : '(지워진 계정)';
  }

  function renderStaffFilter() {
    var counts = {};
    A.BLOGSTAFF.forEach(function (s) { var k = staffKind(s); counts[k] = (counts[k] || 0) + 1; });
    $('staffFilter').innerHTML = Object.keys(KIND_KO2).filter(function (k) { return counts[k]; })
      .map(function (k) {
        return '<button data-staffk="' + k + '"' + (STAFF_FILTER.indexOf(k) >= 0 ? ' class="on"' : '') + '>'
          + KIND_KO2[k] + ' ' + counts[k] + '</button>';
      }).join('')
      + (STAFF_FILTER.length ? '<button data-staffk="">거르기 지우기</button>' : '');
  }

  function renderBlogStaff() {
    renderStaffFilter();
    var rows = A.BLOGSTAFF.filter(function (s) {
      return !STAFF_FILTER.length || STAFF_FILTER.indexOf(staffKind(s)) >= 0;
    });
    if (!rows.length) {
      $('blogStaffBox').innerHTML = A.empty(A.BLOGSTAFF.length
        ? '고르신 조건에 맞는 사람이 없습니다.'
        : '아직 검수자·관리자가 없습니다. 블로거 목록에서 올려 주세요.');
      return;
    }
    $('blogStaffBox').innerHTML = '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th style="min-width:175px">이름</th><th>소속</th><th>직분</th><th>연락처</th><th>블로거 병행</th>'
      + '<th style="min-width:190px">담당 공동체</th><th>이번 달 쓴 글</th><th></th></tr></thead><tbody>'
      + rows.map(function (s) {
        var p = A.PEOPLE.filter(function (x) { return x.id === s.id; })[0];
        var st = p ? stat(p.id) : {};
        var locked = s.role === 'owner' || !p;   /* 최고관리자·블로거가 아닌 ESC 직원은 여기서 못 바꿈 */
        /* 🔑 비밀번호 초기화 —
           ⚠️ 예전에는 이 단추가 **블로거 상세**에만 있어서, 블로거를 겸하지 않는
           직원(박요엘·이예은·하영광)과 최고관리자는 비밀번호를 잊으면 들어올 길이
           아예 없었습니다. 그래서 직원 표에도 답니다.
           최고관리자 계정은 최고관리자에게만 보여 줍니다 — 서버도 같은 규칙입니다. */
        var canPw = s.role !== 'owner' || A.IS_OWNER;
        return '<tr><td><b>' + esc(s.name || s.email) + '</b>'
          /* 긴 메일 주소가 이름 칸을 넓혀 표가 화면 밖으로 밀리지 않게 — 넘치면 줄을 바꿉니다 (12/16) */
          + '<div class="mono" style="max-width:175px;word-break:break-all">' + esc(s.email || '') + '</div></td>'
          /* 소속은 ESC 관리자 페이지에서 정합니다 (직원 정보라 거기가 원본) */
          + '<td>' + (s.home
            ? '<span class="chip">' + esc(A.commName(s.home)) + '</span>'
            : '<span class="mono">ESC</span>') + '</td>'
          + '<td><span class="chip ' + (s.role === 'owner' ? 'c-ok' : s.role === 'admin' ? 'c-info' : 'c-wait')
          + '">' + s.blogRole + '</span></td>'
          + '<td class="mono" style="white-space:nowrap">' + esc(s.phone || '-') + '</td>'
          + '<td style="white-space:nowrap">' + (!p ? '<span class="mono">블로거 아님</span>'
            : '<label class="row" style="gap:6px;cursor:pointer;flex-wrap:nowrap" title="체크하면 블로거 목록에도 남고 글도 받습니다"><input type="checkbox" data-also="' + s.id + '"'
              + (p.also_blogging ? ' checked' : '') + '> <span>병행</span></label>') + '</td>'
          + '<td>' + (s.role === 'admin' || s.role === 'owner'
            ? '<span class="mono">관리자는 전부 봅니다</span>'
            : '<div class="chips" data-commsfor="' + s.id + '">'
              + A.COMMS.map(function (c) {
                return '<button data-setcomm="' + c.id + '"'
                  + (s.comms.indexOf(c.id) >= 0 ? ' class="on"' : '') + '>' + esc(c.name) + '</button>';
              }).join('') + '</div>') + '</td>'
          + '<td class="num">' + (st.done_month || 0) + '</td>'
          /* 단추 셋은 오른쪽 칸에 같은 너비로 곧게 (2026-12-16 이은총 님) — 칸이 좁으면 글자가 한 자씩 세로로 쌓였습니다.
             가로 한 줄로 두면 표가 화면보다 220px쯤 넓어져 옆으로 밀어야 해서, 세로로 곧게 세웁니다.
             app.css 의 「표 안 단추 한 줄」 규칙은 좁은 화면용이라, 넓은 화면에서도 글자가 꺾이지 않게 여기서 직접 막습니다. */
          + '<td style="white-space:nowrap;width:1%"><div style="display:flex;flex-direction:column;gap:6px;align-items:stretch;white-space:nowrap">'
          + '<button class="btn btn-s" data-seeas="' + s.id + '" title="이 사람 화면 보기">화면 보기</button>'
          + (canPw ? '<button class="btn btn-s" data-pwreset="' + s.id + '" '
              + 'title="비밀번호를 잊으셨을 때 새로 만들어 드립니다"><i class="ic i-key-round"></i> 비밀번호 초기화</button>' : '')
          + (locked ? '' : '<button class="btn btn-s" data-openpm="' + s.id + '">직분 바꾸기</button>')
          + '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ── 검수자·관리자로 올릴 때 뜨는 확인 창 ── */
  var PM = { id: null, role: null };
  function openPromote(id) {
    var p = A.PEOPLE.filter(function (x) { return x.id === id; })[0] || {};
    PM = { id: id, role: blogRoleOf(id) === 'admin' ? 'admin' : blogRoleOf(id) === 'review' ? 'review' : 'review' };
    $('pmTitle').textContent = (p.name || '') + ' 님';
    $('pmAlso').checked = !!p.also_blogging;
    $('promoteBox').classList.remove('hide');
    pmPaint();
  }
  function pmPaint() {
    document.querySelectorAll('[data-pmrole]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.pmrole === PM.role);
    });
    $('pmLead').innerHTML = PM.role === 'none'
      ? '검수·관리 권한이 사라지고 다시 글을 받습니다.'
      : PM.role === 'admin'
        ? '주문·배정·정산까지 모두 하실 수 있습니다.'
        : '원고를 보고 통과·수정요청을 하실 수 있습니다. 담당 공동체는 올린 뒤에 정하시면 됩니다.';
    $('pmAlsoRow').classList.toggle('hide', PM.role === 'none');
  }
  $('pmCancel').onclick = function () { $('promoteBox').classList.add('hide'); };
  $('promoteBox').onclick = function (e) { if (e.target === this) this.classList.add('hide'); };
  $('pmOk').onclick = async function () {
    this.disabled = true;
    try {
      await A.rpc('blogger_promote', {
        p_id: PM.id, p_role: PM.role,
        p_also: PM.role === 'none' ? false : $('pmAlso').checked
      });
      $('promoteBox').classList.add('hide');
      A.toast(PM.role === 'none' ? '블로거로 되돌렸습니다' : '올렸습니다');
      await A.loadAdmin();
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };

  /* 승급 후보 — 이웃 수보다 우리가 직접 잰 값(통과율·노출 순위)을 먼저 봅니다 */
  /* 실력은 우리가 직접 잰 값(누적·통과율·검색 노출)으로 보고,
     이웃 수는 "최소 이만큼은 되어야 한다"는 문턱으로만 씁니다. */
  var RULES = [
    { lv: 2, done: 5, pass: 70, rank: null, nb: 100 },
    { lv: 3, done: 20, pass: 80, rank: 20, nb: 300 },
    { lv: 4, done: 60, pass: 90, rank: 10, nb: 800 },
    { lv: 5, done: 150, pass: 95, rank: 7, nb: 1500 }
  ];
  function nbOf(p) {
    if (p.neighbors != null) return p.neighbors;          /* 관리자가 확인한 숫자가 우선 */
    var m = { '0-100': 50, '100-500': 300, '500-1000': 750, '1000+': 1200 };
    return m[p.neighbors_band] != null ? m[p.neighbors_band] : null;  /* 없으면 본인 신고 구간의 중간값 */
  }
  /* 평균 노출 — 순위를 찾은 글(1~50위)만의 평균. 「50위 밖」은 평균에 넣지 않고 따로 셉니다 (9/17)
     예전엔 999가 그대로 평균에 들어가 한 번만 50위 밖이 나와도 평균이 수백 위가 됐습니다 */
  function rankAvgCell(s) {
    return (s.avg_rank == null ? '-' : s.avg_rank + '위')
      + (s.out_count ? '<div class="mono" title="50위 밖은 평균에 넣지 않습니다">50위 밖 ' + s.out_count + '편</div>' : '');
  }
  /* 연습 필요 — 교육은 끝났는데 올린 글이 연습 편수에 미치는 사람 (9/17 · 2026-10-27 두 편으로)
     🔴 편수는 관리자 ⚙️ 화면에서 고칩니다 (settings.blog.form.practice_posts) */
  function practiceNeed() {
    return Math.max(1, Number((A.FORM || {}).practice_posts) || 2);
  }
  /* 🔴 판정은 서버(bloggers_practice_state)가 합니다. 화면에서 따로 세면 배정을 막는 기준과 어긋납니다.
     면제 ⑴ 관리자가 풀어 준 사람 ⑵ 연습이 아닌 글을 한 편이라도 맡은 적 있는 사람 ⑶ 연습글을 다 올린 사람 */
  function practiceDone(pid) {
    return ((PRAC[pid] || {}).done) || 0;
  }
  function needsPractice(pid) {
    var st = PRAC[pid];
    return st ? !st.ok : false;
  }
  function practiceExempt(pid) {
    return !!((PRAC[pid] || {}).exempt);
  }
  /* 맡은 연습글(취소 뺀 전부) / 기준 — 서버 blogger_practice_taken · blog_practice_need 그대로 (2026-12-04 · 블로그-1204-1)
     기준을 채우면 [나눠 맡기기]는 한 번 묻고, [자동으로 나눠 주기]는 건너뜁니다 */
  function practiceTakenChip(pid) {
    var st = PRAC[pid]; if (!st || !st.taken) return '';
    var need = st.need || practiceNeed();
    return ' <span class="chip ' + (st.taken > need ? 'c-bad' : st.taken === need ? 'c-ok' : 'c-wait') + '"'
      + ' title="맡은 연습글 ' + st.taken + '편(취소 뺀 전부 · 올린 것 ' + (st.done || 0) + '편) / 기준 ' + need + '편. '
      + '기준을 채우면 나눠 맡기기는 한 번 묻고, 자동으로 나눠 주기는 건너뜁니다">연습 ' + st.taken + '/' + need + '</span>';
  }
  /* 주문을 소개한 영업실장 이름 — 커미션이 왜 잡혔는지 주문에서 바로 보이게 (계약서 제7조) */
  function partnerName(pid) {
    return (PARTNERS.filter(function (x) { return x.id === pid; })[0] || {}).name || '';
  }

  function candidates() {
    var out = [];
    A.PEOPLE.forEach(function (p) {
      if (p.status !== 'approved' || p.level >= 5) return;
      var s = stat(p.id);
      var r = RULES.filter(function (x) { return x.lv === p.level + 1; })[0];
      if (!r || !s.judged) return;
      var pass = Math.round(s.pass_first / s.judged * 100);
      if ((s.done_total || 0) < r.done) return;
      if (pass < r.pass) return;
      if (r.rank && (s.avg_rank == null || s.avg_rank > r.rank)) return;
      var nb = nbOf(p);
      if (nb == null || nb < r.nb) return;                /* 이웃 수 문턱 */
      out.push({ p: p, s: s, pass: pass, next: r.lv, nb: nb });
    });
    return out;
  }

  /* 쉬는 날(법정공휴일) — 환불 기한 7영업일을 셀 때 뺍니다 (2026-10-04 결정) */
  function renderHolidays() {
    var t = $('holidays'); if (!t || !A.IS_ADMIN) return;
    t.value = (A.HOLIDAYS || []).join('\n');
    var m = $('holiMsg');
    if (m) m.textContent = (A.HOLIDAYS || []).length
      ? (A.HOLIDAYS || []).length + '일 적혀 있습니다'
      : '아직 없어서 지금은 토·일만 빠집니다';
  }
  if ($('holiSave')) $('holiSave').onclick = async function () {
    var lines = ($('holidays').value || '').split('\n')
      .map(function (x) { return x.trim(); }).filter(Boolean);
    var bad = lines.filter(function (x) { return !/^\d{4}-\d{2}-\d{2}$/.test(x); });
    if (bad.length) { A.toast('날짜 모양이 아닌 줄이 있습니다 : ' + bad[0]); return; }
    lines = lines.filter(function (x, i) { return lines.indexOf(x) === i; }).sort();
    this.disabled = true;
    var s = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
    var v = Object.assign({}, (s.data && s.data.value) || {}, { holidays: lines });
    var r = await A.sb.from('settings').update({ value: v }).eq('key', 'blog').select();
    this.disabled = false;
    if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
    A.HOLIDAYS = lines; renderHolidays(); renderOrders();
    A.toast('쉬는 날 ' + lines.length + '일을 저장했습니다');
  };

  function renderLevels() {
    renderHolidays();
    $('levelBox').innerHTML = '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>단계</th><th>이름</th><th>일반 회원 글</th><th>파트너 회원 글</th>'
      + '<th>올라가는 기준 (후보 추천용)</th><th>인원</th></tr></thead><tbody>'
      + A.LEVELS.map(function (l) {
        var n = A.PEOPLE.filter(function (p) { return p.level === l.lv && p.status === 'approved'; }).length;
        var r = RULES.filter(function (x) { return x.lv === l.lv; })[0];
        return '<tr><td>' + A.lvBadge(l.lv) + '</td>'
          + '<td><input class="inp" style="width:110px;padding:5px 8px" data-lf="name" data-llv="' + l.lv + '" value="' + esc(l.name) + '"></td>'
          + '<td><input class="inp" style="width:95px;padding:5px 8px" type="number" data-lf="rate" data-llv="' + l.lv + '" value="' + l.rate + '"></td>'
          + '<td class="num"><b>' + won(premRate()) + '</b>원'
          + '<div class="mono">등급과 무관</div></td>'
          + '<td class="mono">' + (r ? '누적 ' + r.done + '편 · 통과율 ' + r.pass + '%'
            + (r.rank ? ' · 평균 노출 ' + r.rank + '위 안(50위 밖 글은 평균에서 뺌)' : '')
            + ' · 이웃 ' + won(r.nb) + '명 이상' : '모두 여기서 시작') + '</td>'
          + '<td class="num">' + n + '명</td></tr>';
      }).join('') + '</tbody></table></div>'
      + '<div class="note" style="margin-top:12px">'
      + '적는 값은 편당 ' + won(sale().normal) + '원인 일반 회원 글 기준입니다. '
      + '편당 ' + won(sale().premium) + '원인 파트너 회원 글은 등급과 상관없이 '
      + won(premRate()) + '원입니다. 이 금액은 아래 파트너 주문 · 공동체 운영비 칸에서 고칩니다.</div>'
      + splitBox()
      + '<div class="row" style="margin-top:12px"><button class="btn btn-p" id="btnSaveLevels">단계 설정 저장</button>'
      + '<span class="mono">기준은 승급 후보를 골라내는 데만 씁니다. 자동으로 올리지는 않습니다.</span></div>'

      /* 검수자 수당 */
      + '<div class="sec" style="margin-top:26px">검수자 수당 '
      + '<small>검수도 일이라 돈이 나갑니다. 글 한 편에 두 번 나뉘어 붙습니다</small></div>'
      + '<div class="card"><div class="grid g2" style="gap:14px">'
      + '<div><label class="f">원고를 통과시키면</label>'
      + '<input class="inp" type="number" id="rvApprove" style="max-width:130px" value="'
      + (revRate().approve != null ? revRate().approve : 250) + '">'
      + '<div class="mono" style="margin-top:5px">돌려보낸 것은 안 칩니다. 최종 통과시킨 사람이 받습니다</div></div>'
      + '<div><label class="f">올라간 글을 확인하면</label>'
      + '<input class="inp" type="number" id="rvVerify" style="max-width:130px" value="'
      + (revRate().verify  != null ? revRate().verify  : 250) + '">'
      + '<div class="mono" style="margin-top:5px">검색 순위까지 적고 [확인 완료]를 누른 사람이 받습니다</div></div>'
      + '</div>'
      + '<div class="row" style="margin-top:14px">'
      + '<button class="btn btn-p" id="btnSaveReview">검수 수당 저장</button>'
      + '<span class="mono">일반 주문 글 한 편당 합계는 <b>'
      + won((Number(revRate().approve) || 0) + (Number(revRate().verify) || 0)) + '원</b>입니다.'
      + ' 바꿔도 이미 검수한 글의 금액은 그대로입니다.</span></div></div>'

      /* 파트너(프리미엄) 주문과 공동체 운영비 — 9/20 새 분배 */
      + '<div class="sec" style="margin-top:26px">파트너 주문 · 공동체 운영비 '
      + '<small>파트너 회원(편당 ' + won(sale().premium) + '원) 주문은 등급 없이 같은 금액입니다</small></div>'
      + '<div class="card"><div class="grid g3" style="gap:14px">'
      + '<div><label class="f">파트너 주문 원고료</label>'
      + '<input class="inp" type="number" id="prRate" style="max-width:130px" value="' + premRate() + '">'
      + '<div class="mono" style="margin-top:5px">등급과 무관하게 이 금액</div></div>'
      + '<div><label class="f">파트너 · 원고 통과</label>'
      + '<input class="inp" type="number" id="prApprove" style="max-width:130px" value="' + (revRateP().approve || 0) + '"></div>'
      + '<div><label class="f">파트너 · 노출 확인</label>'
      + '<input class="inp" type="number" id="prVerify" style="max-width:130px" value="' + (revRateP().verify || 0) + '"></div>'
      + '<div><label class="f">공동체 운영비 — 일반 주문</label>'
      + '<input class="inp" type="number" id="cmNormal" style="max-width:130px" value="' + (commRate().normal || 0) + '">'
      + '<div class="mono" style="margin-top:5px">글이 올라가 확인까지 끝나면 그 블로거의 공동체에 붙습니다</div></div>'
      + '<div><label class="f">공동체 운영비 — 파트너 주문</label>'
      + '<input class="inp" type="number" id="cmPrem" style="max-width:130px" value="' + (commRate().premium || 0) + '"></div>'
      + '</div>'
      + '<div class="row" style="margin-top:14px">'
      + '<button class="btn btn-p" id="btnSaveTier">파트너 · 공동체 금액 저장</button>'
      + '<span class="mono">연습 주문은 여기 값과 상관없이 주문 카드에서 정한 원고료만 나갑니다</span></div></div>'

      /* 검색어 변경 요금 — 🔴 금액은 여기 한 곳에서만 정합니다 (settings.blog.kw_fee) */
      + '<div class="sec" style="margin-top:26px">검색어 변경 요금 '
      + '<small>학원 요청으로 배정 뒤에 검색어를 바꾸면 한 편마다 받습니다 (약관 제6조의2)</small></div>'
      + '<div class="card"><div class="grid g2" style="gap:14px">'
      + '<div><label class="f">바꾸기를 누른 관리자 몫</label>'
      + '<input class="inp" type="number" id="kwFeeAdmin" style="max-width:130px" value="' + kwFee().admin + '">'
      + '<div class="mono" style="margin-top:5px">AI로 바꾸게 해도 누른 분 몫입니다</div></div>'
      + '<div><label class="f">그 글을 맡고 있던 블로거 몫</label>'
      + '<input class="inp" type="number" id="kwFeeBlogger" style="max-width:130px" value="' + kwFee().blogger + '">'
      + '<div class="mono" style="margin-top:5px">다시 쓴 글이 올라가 확인이 끝나면 원고료와 함께 나갑니다</div></div>'
      + '</div>'
      + '<div class="row" style="margin-top:14px">'
      + '<button class="btn btn-p" id="btnSaveKw">검색어 변경 요금 저장</button>'
      + '<span class="mono">업체에서 받는 금액은 두 칸 합계 <b id="kwFeeSum">' + won(kwFeeTotal()) + '원</b>입니다.'
      + ' 바꿔도 이미 바꾼 글의 금액은 그대로입니다.</span></div></div>';

    $('btnSaveLevels').onclick = saveLevels;
    $('btnSaveReview').onclick = saveReviewRate;
    $('btnSaveTier').onclick = saveTierRates;
    $('btnSaveKw').onclick = saveKwFee;
    ['kwFeeAdmin', 'kwFeeBlogger'].forEach(function (id) {
      $(id).oninput = function () {
        $('kwFeeSum').textContent = won((Number($('kwFeeAdmin').value) || 0) + (Number($('kwFeeBlogger').value) || 0)) + '원';
      };
    });

    var cand = candidates();
    $('tcCand').textContent = cand.length;
    $('candBox').innerHTML = cand.length ? '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>이름</th><th>공동체</th><th>지금</th><th>후보</th><th>누적</th><th>통과율</th>'
      + '<th>평균 노출</th><th>이웃</th><th>지급액 변화</th><th></th></tr></thead><tbody>'
      + cand.map(function (c) {
        return '<tr><td><b>' + esc(c.p.name) + '</b></td><td>' + esc(A.commName(c.p.community_id)) + '</td>'
          + '<td>' + A.lvBadge(c.p.level) + '</td><td>' + A.lvBadge(c.next) + '</td>'
          + '<td class="num">' + c.s.done_total + '편</td><td class="num">' + c.pass + '%</td>'
          + '<td class="num">' + rankAvgCell(c.s) + '</td>'
          + '<td class="num">' + (c.p.neighbors == null ? '-' : won(c.p.neighbors)) + '</td>'
          + '<td class="mono">' + won(A.levelOf(c.p.level).rate) + ' → ' + won(A.levelOf(c.next).rate) + '</td>'
          + '<td><button class="btn btn-a btn-s" data-up="' + c.p.id + '" data-tolv="' + c.next + '">'
          + c.next + '단계로 올리기</button></td></tr>';
      }).join('') + '</tbody></table></div>'
      : A.empty('아직 기준을 넘은 사람이 없습니다. 글이 쌓이면 여기에 뜹니다.');
  }

  async function saveLevels() {
    var levels = A.LEVELS.map(function (l) {
      var nm = document.querySelector('[data-lf="name"][data-llv="' + l.lv + '"]');
      var rt = document.querySelector('[data-lf="rate"][data-llv="' + l.lv + '"]');
      return { lv: l.lv, name: nm ? nm.value.trim() : l.name, rate: rt ? Number(rt.value) : l.rate };
    });
    var cur = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
    var v = (cur.data && cur.data.value) || {};
    v.levels = levels;
    var r = await A.sb.from('settings').update({ value: v }).eq('key', 'blog').select();
    if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
    A.LEVELS = levels; A.toast('저장했습니다'); renderLevels(); renderList();
  }

  async function saveReviewRate() {
    var a = Number($('rvApprove').value), v2 = Number($('rvVerify').value);
    if (!(a >= 0) || !(v2 >= 0)) { A.toast('숫자를 넣어 주세요'); return; }
    this.disabled = true;
    var cur = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
    var v = (cur.data && cur.data.value) || {};
    v.review = { approve: a, verify: v2 };
    var r = await A.sb.from('settings').update({ value: v }).eq('key', 'blog').select();
    this.disabled = false;
    if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
    A.REVIEW_RATE = v.review;
    A.toast('검수 수당을 저장했습니다 (편당 ' + won(a + v2) + '원)');
    renderLevels();
  }

  /* 파트너 원고료 · 파트너 검수 수당 · 공동체 운영비 (9/20 새 분배) */
  async function saveTierRates() {
    var pr = Number($('prRate').value), pa = Number($('prApprove').value), pv = Number($('prVerify').value);
    var cn = Number($('cmNormal').value), cp = Number($('cmPrem').value);
    if ([pr, pa, pv, cn, cp].some(function (x) { return !(x >= 0); })) { A.toast('숫자를 넣어 주세요'); return; }
    this.disabled = true;
    var cur = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
    var v = (cur.data && cur.data.value) || {};
    v.premium_rate = pr;
    v.review_premium = { approve: pa, verify: pv };
    v.community = { normal: cn, premium: cp };
    var r = await A.sb.from('settings').update({ value: v }).eq('key', 'blog').select();
    this.disabled = false;
    if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
    A.PREMIUM_RATE = pr; A.REVIEW_RATE_P = v.review_premium; A.COMM_RATE = v.community;
    A.toast('저장했습니다'); renderLevels();
  }

  async function saveKwFee() {
    var a = Number($('kwFeeAdmin').value), b = Number($('kwFeeBlogger').value);
    if (!(a >= 0) || !(b >= 0)) { A.toast('숫자를 넣어 주세요'); return; }
    this.disabled = true;
    var cur = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
    var v = (cur.data && cur.data.value) || {};
    v.kw_fee = { admin: a, blogger: b };
    var r = await A.sb.from('settings').update({ value: v }).eq('key', 'blog').select();
    this.disabled = false;
    if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
    A.KW_FEE = v.kw_fee;
    A.toast('검색어 변경 요금을 저장했습니다 (한 편 ' + won(a + b) + '원)');
    renderLevels();
  }

  function renderComms() {
    /* 🔴 칸 너비는 아래 <colgroup> 이 정합니다 (app.css 의 .commtbl 이 table-layout:fixed).
         예전에는 칸마다 min-width:100px 이라 13칸이 가로로 넘쳐 옆으로 넘겨야 했습니다.
         🔴 칸을 더하거나 빼면 <col> 도 같은 수로 맞춰 주세요. */
    $('commBox').innerHTML = A.COMMS.length ? '<div class="tblbox tblscroll"><table class="commtbl">'
      + '<colgroup>'
      + '<col style="width:100px">'  /* 이름 */
      + '<col style="width:76px">'   /* 리더 */
      + '<col style="width:120px">'  /* 연락처 — 숫자가 다 보여야 합니다 */
      + '<col style="width:76px">'   /* 공동체 은행 */
      + '<col style="width:143px">'  /* 공동체 계좌번호 — 다 보여야 합니다 */
      + '<col style="width:70px">'   /* 공동체 예금주 */
      + '<col style="width:76px">'   /* 개인 은행 */
      + '<col style="width:143px">'  /* 개인 계좌번호 — 다 보여야 합니다 */
      + '<col style="width:64px">'   /* 개인 예금주 */
      + '<col style="width:42px">'   /* 인원 */
      + '<col style="width:88px">'   /* 저장 · 멤버 보기 */
      + '<col style="width:120px">'  /* 담당자 · 연락처 */
      + '</colgroup>'
      /* 🔴 대표(리더)와 담당자는 다를 수 있습니다 — 대표는 바빠서 못 하는 곳이 있고,
         블로거를 실제로 챙기며 센터와 이야기하는 사람은 따로인 경우가 많습니다.
         그래서 [저장] 뒤에서 한 번 끊고, 담당자는 오른쪽에 따로 둡니다. */
      + '<thead><tr><th>이름</th><th>리더</th><th>연락처</th>'
      + '<th style="border-left:2px solid var(--line)">공동체 은행</th><th>계좌번호</th><th>예금주</th>'
      /* 공동체 계좌가 없거나 쓸 수 없는 곳이 있어 개인 계좌도 같이 받습니다 (2026-10-15) */
      + '<th style="border-left:2px solid var(--line)">개인 은행</th><th>계좌번호</th><th>예금주</th>'
      + '<th style="border-left:2px solid var(--line)">인원</th><th></th>'
      + '<th style="border-left:2px solid var(--line)">담당자 · 연락처</th></tr></thead><tbody>'
      + A.COMMS.map(function (c) {
        /* 쉬는 블로거는 인원 · 멤버 보기에서도 뺍니다 — 블로거 목록의 「쉬는 블로거」에서만 (2026-12-20 이은총 님) */
        var n = A.PEOPLE.filter(function (p) {
          return p.community_id === c.id && p.status === 'approved';
        }).length;
        /* 입력칸 하나 — 담당자 칸은 이것을 둘 포개어 씁니다.
           🔴 크기는 app.css 의 .commtbl .inp 가 정합니다. 여기에 다시 적지 마세요. */
        function inpc(f, ph) {
          return '<input class="inp" data-cf="' + f + '" data-cid="' + c.id + '" value="'
            + esc(c[f] || '') + '" placeholder="' + ph + '">';
        }
        function cell(f, ph, tdStyle) {
          return '<td' + (tdStyle ? ' style="' + tdStyle + '"' : '') + '>' + inpc(f, ph) + '</td>';
        }
        var mem = A.PEOPLE.filter(function (p) {
          return p.community_id === c.id && ['approved', 'pending', 'hold'].indexOf(p.status) >= 0;
        });
        return '<tr>' + cell('name', '이름') + cell('leader_name', '리더') + cell('leader_phone', '연락처')
          + cell('bank_name', '국민', 'border-left:2px solid var(--line)')
          + cell('bank_no', '000-00-0000') + cell('bank_holder', '예금주')
          + cell('pbank_name', '국민', 'border-left:2px solid var(--line)')
          + cell('pbank_no', '000-00-0000') + cell('pbank_holder', '예금주')
          + '<td class="num" style="border-left:2px solid var(--line)">' + n + '명</td>'
          + '<td><div class="btncol"><button class="btn btn-s" data-savec="' + c.id + '">저장</button>'
          + (mem.length ? '<button class="btn btn-s" data-mem="' + c.id + '">멤버 보기</button>' : '') + '</div></td>'
          /* 담당자 — [저장] 뒤에서 끊고 따로 둡니다. 저장은 위 [저장] 단추가 같이 합니다
             (data-cid 가 붙은 칸을 전부 모아 보냅니다).
             🔴 이름과 연락처를 «한 칸에 위아래로» 넣습니다 (11/1). 비어 있는 곳이 많은 칸이라
                가로로 둘을 벌려 두면 계좌번호 쪽 폭이 모자랐습니다. 저장은 달라지지 않습니다. */
          + '<td style="border-left:2px solid var(--line)">'
          + inpc('manager_name', '대표와 같으면 비움')
          + inpc('manager_phone', '010-0000-0000') + '</td>'
          + '</tr>'
          + (mem.length ? '<tr class="hide" data-memrow="' + c.id + '"><td colspan="12"><div class="memlist">'
            + mem.map(function (p) {
              var s2 = stat(p.id);
              return '<span class="m">' + A.lvBadge(p.level) + ' <b>' + esc(p.name) + '</b>'
                + (p.status === 'approved'
                  ? ' <span class="mono">이번 달 ' + (s2.done_month || 0) + '편 · 누적 ' + (s2.done_total || 0) + '편</span>'
                  : ' ' + { pending: '<span class="chip c-wait">대기</span>', hold: '<span class="chip c-off">보류</span>' }[p.status])
                + '</span>';
            }).join('') + '</div></td></tr>' : '');
      }).join('') + '</tbody></table></div>' : A.empty('공동체가 없습니다.');
  }

  /* ═══ 2 블로거 교육 ═══ */
  var ALLSESS = [], ALLMATS = [], ALLPROG = [], READY = {};

  /* ⭐ 교육 기록은 「5 글 나눠주기」에서도 씁니다 — 누가 왜 못 받는지 적어 주려고.
     그래서 읽는 부분만 따로 떼어 loadAdmin 에서도 부릅니다.
     (예전엔 교육 화면에 들어가야만 읽어서, 배정 화면은 이유를 알 수가 없었습니다.) */
  A.loadTraining = async function () {
    ALLSESS = await A.sel('training_sessions', { order: 'held_at', asc: false });
    ALLMATS = await A.sel('training_materials', { order: 'sort' });
    ATT = await A.sel('training_attendance');
    ALLPROG = await A.sel('training_progress');
    SESSIONS = ALLSESS; MATS = ALLMATS; TPROG = ALLPROG;   /* 예전 코드가 쓰는 이름 */
    /* 직원 교육은 요약이 아니라 「봤습니다」 한 줄로 기록됩니다 */
    try { SFSEEN = await A.sel('staff_training_seen'); }
    catch (e) { SFSEEN = []; console.warn('직원 교육 기록', e.message); }
  };
  var SFSEEN = [];

  async function loadEdu() {
    await A.loadTraining();

    /* 갈래마다 「지금 일을 받을 수 있나」가 다릅니다 (교육이 다르니까).
       한 명씩 물으면 왕복이 사람 수 × 2 번이라 한 번에 받아 옵니다. */
    READY = { blog: {}, review: {} };
    try {
      var rm = await A.rpc('bloggers_ready_map');
      (rm || []).forEach(function (r) { READY[r.track][r.blogger_id] = r.ok; });
    } catch (e) { console.warn('준비 여부', e.message); }
    renderEdu();
  }
  /* 갈래(블로그/리뷰)마다 같은 모양으로 두 번 그립니다.
     교육 내용은 다르지만 화면이 같아야 관리자가 헷갈리지 않습니다. */
  function renderEdu() {
    paintEdu('blog',   { sess: 'eduSessions',   mats: 'eduMaterials',   sum: 'eduSummaries',
                         prog: 'eduProgress',   att: 'eduAtt' });
    paintEdu('review', { sess: 'rvEduSessions', mats: 'rvEduMaterials', sum: 'rvEduSummaries',
                         prog: 'rvEduProgress', att: 'rvEduAtt' });
    paintStaffEdu();
  }

  /* ═══ 직원(검수자·관리자) 교육 ═══
     블로거 교육과 같은 표(training_materials)를 쓰되 track='staff' 입니다.
     ⚠️ 요약·검수가 없습니다 — 직원 요약을 읽어 줄 사람이 없어서
        「봤습니다」 한 줄만 남깁니다. 안 본 사람이 누구인지는 다 보입니다. */
  function myStaffId() {
    return A.SESSION && A.SESSION.user ? A.SESSION.user.id : null;
  }
  /* ── 영상 순서 바꾸기 (2026-09-30) ──
     블로거는 이 순서대로 봅니다. 「1강 → 2강」처럼 이어지는 강의라 순서가 중요합니다.
     sort 를 0,1,2… 로 다시 매겨 저장합니다(같은 값이 섞여 있어도 한 번에 정리됩니다). */
  function matMoveBtns(m, list) {
    var i = matIndex(m.id, list);
    return '<div class="row" style="gap:3px;flex-direction:column">'
      + '<button class="btn btn-s" data-matmove="' + m.id + '" data-dir="-1" style="padding:2px 8px"'
      + (i <= 0 ? ' disabled' : '') + ' title="위로">↑</button>'
      + '<button class="btn btn-s" data-matmove="' + m.id + '" data-dir="1" style="padding:2px 8px"'
      + (i < 0 || i >= list.length - 1 ? ' disabled' : '') + ' title="아래로">↓</button></div>';
  }
  function matIndex(id, list) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return i;
    return -1;
  }
  async function matMove(id, dir) {
    var m0 = ALLMATS.filter(function (x) { return x.id === id; })[0];
    if (!m0) return;
    var tk = m0.track || 'blog';
    var list = ALLMATS.filter(function (x) { return (x.track || 'blog') === tk; })
      .slice().sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
    var i = matIndex(id, list), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    for (var k = 0; k < list.length; k++) {
      if (list[k].sort === k) continue;
      var r = await A.sb.from('training_materials').update({ sort: k }).eq('id', list[k].id).select('id');
      if (r.error || !r.data || !r.data.length) { A.toast('순서 저장 실패' + (r.error ? ': ' + r.error.message : ' (권한 확인)')); return; }
    }
    await loadEdu();
    A.toast('순서를 바꿨습니다');
  }

  function paintStaffEdu() {
    var box = $('sfEduMats'); if (!box) return;
    var MS = ALLMATS.filter(function (x) { return x.track === 'staff'; });
    var me = myStaffId();

    if ($('sfEduAdd')) $('sfEduAdd').classList.toggle('hide', !A.IS_ADMIN);

    box.innerHTML = MS.length ? MS.map(function (m) {
      var seen = SFSEEN.filter(function (x) {
        return x.material_id === m.id && x.staff_id === me;
      })[0];
      return '<div class="card" style="margin-bottom:10px">'
        + '<div class="row" style="gap:12px;align-items:flex-start;justify-content:space-between">'
        + '<div style="flex:1;min-width:200px">'
        + '<b style="font-size:14.5px">' + esc(m.title) + '</b>'
        + (m.minutes ? ' <span class="mono">' + m.minutes + '분</span>' : '')
        + '<div style="margin-top:8px" class="row">'
        + '<a class="btn btn-s" href="' + esc(m.url) + '" target="_blank" rel="noopener">영상 열기 ↗</a>'
        + (A.IS_ADMIN ? matMoveBtns(m, MS) : '')
        + (A.IS_ADMIN ? '<button class="btn btn-s" data-delsfmat="' + m.id + '">지우기</button>' : '')
        + '</div></div>'
        + '<div style="min-width:150px;text-align:right">'
        + (seen
          ? '<span class="chip c-ok">봤습니다</span><br>'
            + '<button class="btn btn-s" style="margin-top:6px" data-unseen="' + m.id + '">취소</button>'
          : '<button class="btn btn-a" data-seen="' + m.id + '">봤습니다</button>')
        + '</div></div></div>';
    }).join('') : '<div class="note">아직 올린 자료가 없습니다.</div>';

    /* 누가 어디까지 — 최고관리자가 「아직 안 본 사람」을 부를 수 있어야 합니다 */
    var who = $('sfEduWho'); if (!who) return;
    var people = (A.BLOGSTAFF || []);
    who.innerHTML = (!MS.length || !people.length)
      ? '<div class="note">자료나 직원이 없습니다.</div>'
      : '<div class="tblbox tblscroll"><table><thead><tr><th>직원</th><th>맡은 일</th>'
        + MS.map(function (m) { return '<th>' + esc(m.title.slice(0, 14)) + '</th>'; }).join('')
        + '<th>본 것</th></tr></thead><tbody>'
        + people.map(function (st) {
          var n = 0;
          var tds = MS.map(function (m) {
            var ok = SFSEEN.some(function (x) {
              return x.material_id === m.id && x.staff_id === st.id;
            });
            if (ok) n++;
            return '<td>' + (ok ? '<i class="ic i-check"></i>' : '<span class="mono">–</span>') + '</td>';
          }).join('');
          return '<tr><td><b>' + esc(st.name) + '</b></td>'
            + '<td class="mono">' + esc(st.blogRole) + '</td>' + tds
            + '<td>' + (n === MS.length
                ? '<span class="chip c-ok">다 봤습니다</span>'
                : '<b>' + n + '</b> / ' + MS.length) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
  }
  function paintEdu(TK, ID) {
    if (!$(ID.sess)) return;
    var SESSIONS = ALLSESS.filter(function (x) { return (x.track || 'blog') === TK; });
    var MATS = ALLMATS.filter(function (x) { return (x.track || 'blog') === TK; });
    $(ID.sess).innerHTML = SESSIONS.length ? '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>교육</th><th>날짜</th><th>실시간</th><th>녹화본</th><th>줌 링크</th><th>녹화본 주소</th><th></th></tr></thead><tbody>'
      + SESSIONS.map(function (s) {
        var live = ATT.filter(function (a) { return a.session_id === s.id && a.mode === 'live'; }).length;
        var vid = ATT.filter(function (a) { return a.session_id === s.id && a.mode === 'video'; }).length;
        /* 녹화본으로 봤다고 낸 사람 중 아직 확인 안 한 건 — 이게 관리자가 할 일입니다 */
        var wait = ATT.filter(function (a) {
          return a.session_id === s.id && a.mode === 'video' && !a.confirmed_at;
        }).length;
        return '<tr' + (s.hidden ? ' style="opacity:.6"' : '') + '><td><b>' + (s.kind === 't1' ? '1차 교육' : '2차 교육') + '</b>'
          + (s.hidden ? '<div class="mono">블로거에게 안 보임 · 참석 기록은 남아 있음</div>' : '') + '</td>'
          + '<td class="mono">' + A.fdt(s.held_at) + '</td>'
          + '<td class="num">' + live + '명</td>'
          + '<td class="num">' + vid + '명'
          + (wait ? ' <span class="chip c-wait">확인 ' + wait + '</span>' : '') + '</td>'
          + '<td class="mono">' + esc((s.zoom_url || '').slice(0, 24)) + '</td>'
          + '<td><div class="row" style="gap:4px">'
          + '<input class="inp" style="width:150px;padding:4px 7px;font-size:12px" '
          + 'data-rp="' + s.id + '" placeholder="유튜브 일부공개 주소" '
          + 'value="' + esc(s.replay_url || '') + '">'
          + '<button class="btn btn-s" data-saverp="' + s.id + '" style="padding:4px 8px">저장</button>'
          + '</div></td>'
          + '<td><div class="row" style="gap:4px"><button class="btn btn-s' + (wait ? ' btn-a' : '') + '" data-att="' + s.id + '">'
          + (wait ? '확인할 것 ' + wait + '건' : '참석 체크') + '</button>'
          + '<button class="btn btn-s" data-sesshide="' + s.id + '" data-on="' + (s.hidden ? 0 : 1) + '">'
          + (s.hidden ? '블로거에게 보이기' : '블로거에게 숨기기') + '</button></div></td></tr>';
      }).join('') + '</tbody></table></div>' : A.empty('줌 일정이 없습니다. 아래에서 추가하세요.');

    $(ID.mats).innerHTML = MATS.length ? '<div class="matlist">' + MATS.map(function (m) {
      var done = TPROG.filter(function (g) { return g.material_id === m.id && g.status === 'approved'; }).length;
      var wait = TPROG.filter(function (g) { return g.material_id === m.id && g.status === 'submitted'; }).length;
      return '<div class="mat">' + A.vidThumb(m.url) + '<div style="flex:1;min-width:140px">'
        + '<h4>' + esc(m.title) + (m.required ? ' <span class="chip c-bad">필수</span>' : '')
        + (m.skip_if_t1 ? ' <span class="chip c-info">1차 줌 들은 사람은 면제</span>' : '') + '</h4>'
        + '<div class="meta">' + (m.minutes ? m.minutes + '분 · 최소 ' + Math.round(m.minutes * 0.7) + '분 시청 · ' : '')
        + '요약 ' + (m.min_chars || 150) + '자 · ' + done + '명 이수'
        + (wait ? ' · <b style="color:var(--wait)">' + wait + '명 확인 대기</b>' : '')
        + (m.check_question ? '<br>확인 질문 · ' + esc(m.check_question) : '') + '</div></div>'
        + matMoveBtns(m, MATS)
        + '<a class="btn btn-s" href="' + esc(m.url) + '" target="_blank" rel="noopener">열기 ↗</a>'
        + '<button class="btn btn-s" data-delmat="' + m.id + '">삭제</button></div>';
    }).join('') + '</div>' : A.empty('영상 자료가 없습니다.');

    renderSummaries(TK, ID.sum, MATS, SESSIONS);

    var t1 = SESSIONS.filter(function (x) { return x.kind === 't1'; }).map(function (x) { return x.id; });
    var t2 = SESSIONS.filter(function (x) { return x.kind === 't2'; }).map(function (x) { return x.id; });
    var req = MATS.filter(function (m) { return m.required; });
    var needT1 = (A.FORM || {}).require_t1 !== false;

    /* 「챙길 것이 있는 사람」을 위로 올립니다 —
       30명을 다 내려가며 찾지 않아도 되게. ①확인 대기 ②아직 못 받음 ③가능 */
    var appr = A.PEOPLE.filter(function (p) {
      return p.status === 'approved' && inComm(p.id);
    }).map(function (p) {
      var a1 = ATT.filter(function (a) { return a.blogger_id === p.id && t1.indexOf(a.session_id) >= 0; })[0];
      var a2 = ATT.filter(function (a) { return a.blogger_id === p.id && t2.indexOf(a.session_id) >= 0; })[0];
      var came1 = !!(a1 && (a1.mode === 'live' || a1.confirmed_at));
      var reqP = req.filter(function (m) { return !(m.skip_if_t1 && came1); });
      var mineN = TPROG.filter(function (g) {
        return g.blogger_id === p.id && g.status === 'approved'
          && reqP.some(function (m) { return m.id === g.material_id; });
      }).length;
      var wt = TPROG.filter(function (g) { return g.blogger_id === p.id && g.status === 'submitted'; }).length;
      /* 줌 녹화본을 냈는데 아직 확인 안 한 것 — 이게 관리자가 할 일입니다 */
      var zw = ATT.filter(function (a) {
        return a.blogger_id === p.id && a.mode === 'video' && a.note && !a.confirmed_at
          && (t1.indexOf(a.session_id) >= 0 || t2.indexOf(a.session_id) >= 0);
      }).length;
      var okNow = READY[TK] && READY[TK][p.id];
      return { p: p, a1: a1, a2: a2, mine: mineN, reqN: reqP.length, wt: wt, zw: zw, ok: okNow,
               rank: (wt + zw) ? 0 : okNow ? 2 : 1 };
    }).sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if ((b.wt + b.zw) !== (a.wt + a.zw)) return (b.wt + b.zw) - (a.wt + a.zw);
      return (a.p.name || '').localeCompare(b.p.name || '');
    });

    var todoN = appr.filter(function (x) { return x.rank === 0; }).length;
    $(ID.prog).innerHTML = '<div class="row" style="margin-bottom:10px">'
      + commPick('eduComm2' + (TK === 'review' ? 'R' : ''))
      + '<span class="mono">' + appr.length + '명'
      + (todoN ? ' · <b style="color:var(--wait)">확인할 것이 있는 사람 ' + todoN + '명 (맨 위)</b>' : '')
      + '</span></div>'
      + (appr.length ? '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>이름</th><th>공동체</th>' + (needT1 ? '<th>1차 교육</th>' : '')
      + '<th>영상</th><th>2차 교육</th><th>글 받을 수 있나</th></tr></thead><tbody>'
      + appr.map(function (x) {
        var p = x.p;
        return '<tr' + (x.rank === 0 ? ' class="sent"' : '') + '>'
          + '<td><b>' + esc(p.name) + '</b></td><td>' + esc(A.commName(p.community_id)) + '</td>'
          + (needT1 ? '<td>' + (x.a1 ? (x.a1.mode === 'live' ? '<span class="chip c-ok">참석</span>'
            : x.a1.confirmed_at ? '<span class="chip c-ok">녹화본</span>'
              : '<span class="chip c-wait">녹화본 확인 대기</span>')
            : '<span class="chip c-bad">아직</span>') + '</td>' : '')
          + '<td>' + (x.reqN === 0 ? '<span class="chip c-off">없음</span>'
            : x.mine >= x.reqN ? '<span class="chip c-ok">' + x.mine + '/' + x.reqN + '</span>'
              : '<span class="chip c-bad">' + x.mine + '/' + x.reqN + '</span>')
          + (x.wt ? ' <span class="chip c-wait">요약 ' + x.wt + '건 대기</span>' : '') + '</td>'
          + '<td>' + (x.a2 ? '<span class="chip c-ok">참석</span>' : '<span class="chip c-off">—</span>') + '</td>'
          /* 🔴 교육 면제로 풀린 사람은 「가능」만 적으면 교육을 들은 것처럼 보입니다.
             왜 가능한지 적어 둡니다 (2026-11-12) */
          + '<td>' + (p.edu_exempt ? '<span class="chip c-wait" title="관리자가 교육을 면제한 사람입니다">가능 · 교육 면제</span>'
            : x.ok ? '<span class="chip c-ok">가능</span>' : '<span class="chip c-bad">아직</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : A.empty('해당하는 사람이 없습니다.'));
  }

  /* 낸 요약 확인 — 영상을 정말 봤는지는 요약을 읽어보면 압니다.
     본 시간·붙여넣기 여부를 같이 보여 주니 의심스러운 것만 골라 보시면 됩니다. */
  /* ── 낸 내용 확인하기 ──
     ⭐ 유튜브 영상 요약과 **줌 녹화본 요약**을 한자리에 모읍니다.
     예전엔 줌 녹화본 요약이 「참석 체크」 화면 안에 숨어 있어서, 관리자가 줌 일정을
     하나씩 눌러 들어가야만 보였습니다(그러면서 아래 표까지 사라졌습니다).
     둘 다 「읽고 통과시켜야 이수」로 성격이 같으니 같은 곳에서 처리합니다. */
  var EDU_COMM = '';        /* 공동체 거르기 — 교육 화면 전체가 같이 씁니다 */

  function commPick(id) {
    return '<select class="inp" style="width:auto;padding:5px 9px;font-size:13px" id="' + id + '">'
      + '<option value="">공동체 전체</option>'
      + A.COMMS.map(function (c) {
        return '<option value="' + c.id + '"' + (EDU_COMM === c.id ? ' selected' : '') + '>'
          + esc(c.name) + '</option>';
      }).join('')
      + '<option value="esc"' + (EDU_COMM === 'esc' ? ' selected' : '') + '>ESC (직원)</option></select>';
  }
  function inComm(bid) {
    if (!EDU_COMM) return true;
    var p = A.PEOPLE.filter(function (x) { return x.id === bid; })[0];
    if (!p) return false;
    return EDU_COMM === 'esc' ? !p.community_id : p.community_id === EDU_COMM;
  }
  function commOfBlogger(bid) {
    var p = A.PEOPLE.filter(function (x) { return x.id === bid; })[0];
    return p ? A.commName(p.community_id) : '-';
  }

  function renderSummaries(TK, boxId, MATS, SESSIONS) {
    var box = $(boxId); if (!box) return;
    var mine = {}; MATS.forEach(function (m) { mine[m.id] = 1; });
    var sids = {}; (SESSIONS || []).forEach(function (x) { sids[x.id] = x; });

    /* ① 영상 요약 */
    var vWait = ALLPROG.filter(function (g) {
      return mine[g.material_id] && g.status === 'submitted' && inComm(g.blogger_id);
    }).sort(function (a, b) { return (a.submitted_at || '') < (b.submitted_at || '') ? -1 : 1; });
    var vDone = ALLPROG.filter(function (g) {
      return mine[g.material_id] && g.status !== 'submitted' && g.summary && inComm(g.blogger_id);
    }).sort(function (a, b) { return (a.reviewed_at || '') > (b.reviewed_at || '') ? -1 : 1; });

    /* ② 줌 녹화본 요약 — 못 온 사람이 녹화본을 보고 낸 것 */
    var zWait = ATT.filter(function (a) {
      return sids[a.session_id] && a.mode === 'video' && a.note && !a.confirmed_at && inComm(a.blogger_id);
    });
    var zDone = ATT.filter(function (a) {
      return sids[a.session_id] && a.mode === 'video' && a.note && a.confirmed_at && inComm(a.blogger_id);
    });

    /* ── 맨 위: 무엇을 보고 판단하는지 (질문과 내용을 한 번만 펼쳐 둡니다) ── */
    var head = '<div class="row" style="margin-bottom:12px">'
      + commPick('eduComm' + (TK === 'review' ? 'R' : ''))
      + '<span class="mono">확인할 것 <b>' + (vWait.length + zWait.length) + '건</b>'
      + (vWait.length ? ' · 영상 ' + vWait.length : '')
      + (zWait.length ? ' · 줌 녹화본 ' + zWait.length : '') + '</span></div>'
      + '<details style="margin-bottom:14px">'
      + '<summary style="cursor:pointer;font-size:13px;font-weight:700;color:var(--ink-2)">'
      + '<i class="ic i-book-open"></i> 확인 질문과 영상 내용 펼쳐 보기 <span class="mono">(답이 맞는지 여기서 대조하세요)</span></summary>'
      + '<div class="note" style="margin-top:10px">'
      + (MATS.length ? MATS.map(function (m) {
          return '<div style="margin-bottom:10px"><b>' + esc(m.title) + '</b>'
            + (m.required ? ' <span class="chip c-bad">필수</span>' : '')
            + ' <a class="mono" href="' + esc(m.url) + '" target="_blank" rel="noopener">영상 열기 ↗</a>'
            + '<div class="mono" style="margin-top:3px">'
            + (m.check_question
              ? '확인 질문 · <b>' + esc(m.check_question) + '</b>'
              : '확인 질문 없음 · [영상 자료]에서 넣으실 수 있습니다')
            + ' · 요약 ' + (m.min_chars || 150) + '자 이상</div></div>';
        }).join('') : '<span class="mono">영상 자료가 없습니다.</span>')
      + ((SESSIONS || []).length
        ? '<div class="sec" style="margin-top:6px">줌 녹화본</div>'
          + SESSIONS.map(function (x) {
            return '<div class="mono">' + (x.kind === 't1' ? '1차 교육' : '2차 교육') + ' · '
              + A.fdt(x.held_at) + ' · '
              + (x.replay_url
                ? '<a href="' + esc(x.replay_url) + '" target="_blank" rel="noopener">녹화본 열기 ↗</a>'
                : '녹화본 주소가 아직 없습니다') + '</div>';
          }).join('')
        : '')
      + '</div></details>';

    if (!vWait.length && !zWait.length && !vDone.length && !zDone.length) {
      box.innerHTML = head + A.empty(EDU_COMM
        ? '이 공동체에서 올라온 것이 없습니다.'
        : '아직 올라온 것이 없습니다. 영상 요약이나 줌 녹화본 요약을 내면 여기에 뜹니다.');
      return;
    }

    var waitHtml = vWait.map(sumCard).join('') + zWait.map(function (a) {
      return zoomCard(a, sids[a.session_id]);
    }).join('');

    /* 이미 본 것 — 둘을 한 표에 섞어서 최근 순으로 */
    var done = vDone.map(function (g) {
      return { at: g.reviewed_at, who: g.blogger_id, kind: '<i class="ic i-video"></i> 영상',
               what: matTitle(g.material_id), ok: g.status === 'approved', by: g.reviewed_by };
    }).concat(zDone.map(function (a) {
      var x = sids[a.session_id] || {};
      return { at: a.confirmed_at, who: a.blogger_id, kind: '<i class="ic i-monitor-play"></i> 줌 녹화본',
               what: (x.kind === 't1' ? '1차 교육' : '2차 교육'), ok: true, by: a.confirmed_by };
    })).sort(function (a, b) { return (a.at || '') > (b.at || '') ? -1 : 1; }).slice(0, 20);

    box.innerHTML = head
      + (waitHtml || '<div class="note ok">확인을 기다리는 것이 없습니다.</div>')
      + (done.length ? '<div class="sec">이미 본 것</div>'
        + '<div class="tblbox tblscroll"><table><thead><tr><th>이름</th><th>공동체</th><th>종류</th>'
        + '<th>무엇</th><th>결과</th><th>누가 · 언제</th></tr></thead><tbody>'
        + done.map(function (d) {
          return '<tr><td><b>' + esc(nameOf(d.who)) + '</b></td>'
            + '<td class="mono">' + esc(commOfBlogger(d.who)) + '</td>'
            + '<td class="mono">' + d.kind + '</td>'
            + '<td>' + esc(d.what) + '</td>'
            + '<td>' + (d.ok ? '<span class="chip c-ok">이수</span>'
              : '<span class="chip c-bad">다시쓰기</span>') + '</td>'
            + '<td class="mono">' + esc(staffName(d.by) || '-') + ' · ' + A.fdate(d.at) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '');
  }

  /* 줌 녹화본 요약 카드 — 영상 요약 카드와 같은 모양으로 (하는 일이 같으니까) */
  function zoomCard(a, sess) {
    var key = a.session_id + '|' + a.blogger_id;
    sess = sess || {};
    return '<div class="card" style="margin-bottom:12px">'
      + '<div class="row" style="justify-content:space-between;margin-bottom:10px"><div>'
      + '<b style="font-size:15px">' + esc(nameOf(a.blogger_id)) + '</b> '
      + '<span class="mono">' + esc(commOfBlogger(a.blogger_id)) + ' · '
      + (sess.kind === 't1' ? '1차 교육' : '2차 교육') + ' · ' + A.fdt(sess.held_at) + '</span></div>'
      + '<div class="row" style="gap:6px">'
      + '<span class="chip c-info"><i class="ic i-monitor-play"></i> 줌 녹화본</span>'
      + '<span class="chip c-off">' + (a.note || '').length + '자</span></div></div>'
      + (sess.replay_url
        ? '<div class="mono" style="margin-bottom:8px">'
          + '무엇을 봤어야 하는지는 여기서 확인하세요. '
          + '<a href="' + esc(sess.replay_url) + '" target="_blank" rel="noopener">녹화본 열기 ↗</a></div>' : '')
      + '<pre class="sumtext">' + esc(a.note || '') + '</pre>'
      + '<div class="row" style="margin-top:12px">'
      + '<button class="btn btn-a" data-attok="' + key + '">이수 처리</button>'
      + '<button class="btn" data-attno="' + key + '">다시 보라기</button></div></div>';
  }
  function nameOf(id) {
    var p = A.PEOPLE.filter(function (x) { return x.id === id; })[0];
    return p ? p.name : '(지워진 블로거)';
  }
  function matTitle(id) {
    var m = MATS.filter(function (x) { return x.id === id; })[0];
    return m ? m.title : '(지워진 자료)';
  }
  function sumCard(g) {
    var m = MATS.filter(function (x) { return x.id === g.material_id; })[0] || {};
    var need = m.minutes ? Math.round(m.minutes * 60 * 0.7) : 0;
    var short = need && g.watched_sec < need;
    var key = g.material_id + '|' + g.blogger_id;
    return '<div class="card" style="margin-bottom:12px">'
      + '<div class="row" style="justify-content:space-between;margin-bottom:10px"><div>'
      + '<b style="font-size:15px">' + esc(nameOf(g.blogger_id)) + '</b> '
      + '<span class="mono">' + esc(commOfBlogger(g.blogger_id)) + ' · '
      + esc(m.title || '') + ' · ' + A.fdt(g.submitted_at) + '</span></div>'
      + '<div class="row" style="gap:6px">'
      + '<span class="chip c-info"><i class="ic i-video"></i> 영상</span>'
      + '<span class="chip ' + (short ? 'c-bad' : 'c-ok') + '">본 시간 '
      + Math.floor((g.watched_sec || 0) / 60) + '분'
      + (need ? ' / 최소 ' + Math.round(need / 60) + '분' : '') + '</span>'
      + (g.pasted ? '<span class="chip c-bad">붙여넣기</span>' : '<span class="chip c-ok">직접 씀</span>')
      + '<span class="chip c-off">' + (g.summary || '').length + '자</span></div></div>'
      + (m.check_question
        ? '<div class="note" style="margin-bottom:10px"><b>확인 질문</b> · ' + esc(m.check_question)
        + '<br><b>답</b> · ' + esc(g.answer || '(빈칸)') + '</div>' : '')
      + '<pre class="sumtext">' + esc(g.summary || '') + '</pre>'
      + '<div class="row" style="margin-top:12px">'
      + '<input class="inp" style="flex:1;min-width:180px" data-sumnote="' + key + '" '
      + 'placeholder="통과든 다시쓰기든 함께 보낼 한마디">'
      + '<button class="btn btn-a" data-sumok="' + key + '">이수 처리</button>'
      + '<button class="btn" data-sumno="' + key + '">다시 써 달라기</button></div></div>';
  }

  /* ═══ 3 주문 · 입금 ═══ */
  function renderOrders() {
    /* 지금 보고 있는 갈래 주문만 보여줍니다 — 블로그 주문과 리뷰 주문이 섞이면 헷갈립니다 */
    var TK = A.TRACK || 'blog';
    var list = A.ORDERS.filter(function (o) { return (o.track || 'blog') === TK; });
    var RV = (TK === 'review');
    var oh = $('ordHead');
    if (oh) oh.innerHTML = RV
      ? '<h1>주문 · 입금</h1><p>업체가 어떤 리뷰를 몇 편 원하는지, 돈이 들어왔는지를 봅니다.</p>'
      : '<h1>주문 · 입금</h1><p>업체가 몇 편을 언제까지 원하는지, 돈이 들어왔는지를 봅니다.</p>';

    var oi = $('ordIntro');
    if (oi) oi.innerHTML = RV
      ? '<div class="note ok" style="margin-bottom:18px">'
        + '<b>리뷰 주문은 아래에서 직접 만드시면 됩니다.</b> '
        + '업체 이름과 편수, 마감일만 넣어 만든 다음 주문 카드에서 '
        + '네이버 지도 주소와 리뷰 구성을 채워 주세요. 리뷰 구성에는 어떤 리뷰를 몇 편 쓰고 무엇을 짚을지 적습니다. '
        + '사진은 업체에서 받아 넣어 주시면 됩니다.</div>'
      : '<div class="note ok" style="margin-bottom:18px">'
        + '주문은 보통 홈페이지에서 저절로 들어옵니다. '
        + '업체가 신청하면 관리자페이지 의뢰 상세에 [<i class="ic i-pen"></i> 블로그 주문 만들기] 버튼이 생깁니다. '
        + '그 버튼을 누르면 지역·과목·대상·목적 글감과 정보팩, 사진까지 여기로 그대로 넘어옵니다. '
        + '<b>손으로 만드실 일은 거의 없습니다.</b></div>';

    /* 편당 받는 돈 기본값 = 설정의 일반 회원 판매가 (9/20 10,000원) */
    var np = $('no_price');
    if (np && !np.dataset.touched) np.value = sale().normal;
    if (np && !np.onchange) np.onchange = function () { this.dataset.touched = '1'; };

    var om = $('ordManual');
    if (om) om.innerHTML = RV
      ? '<b>리뷰 주문은 여기서 만듭니다.</b> 업체 이름과 편수, 마감일을 넣고 만드시면 '
        + '아래 목록에 뜹니다. 그다음 그 카드에서 지도 주소와 리뷰 구성, 사진을 채워 주세요.'
      : '업체가 전화나 카톡으로 바로 주문했을 때, '
        + '이미 거래하던 업체가 신청서 없이 다시 주문할 때, 우리가 먼저 제안해서 성사됐을 때만 쓰세요.<br>'
        + '<b>손으로 만들면 지역·과목·대상·목적 글감과 사진이 비어 있습니다.</b> '
        + '아래 주문 카드에서 직접 채워 넣으셔야 합니다.';
    $('orderList').innerHTML = list.length ? list.map(function (o) {
      var p = prog(o.id);
      return '<div class="card" style="margin-bottom:12px" data-ordercard="' + o.id + '">'
        + '<div class="row" style="justify-content:space-between"><div>'
        + '<h3 style="font-size:16.5px">' + esc(orderLabel(o)) + ' ' + memBadge(o)
        + (o.is_practice ? ' <span class="chip c-info">연습 주문</span>' : '')
        + (!RV && o.request_id ? ' <span class="chip c-ok">홈페이지 의뢰에서 넘어옴</span>' : '')
        + (o.partner_id ? ' <span class="chip" title="이 주문의 커미션이 이 실장 몫으로 잡힙니다">소개 '
          + esc(partnerName(o.partner_id) || '영업실장') + '</span>' : '')
        + (RV && o.visit_type === 'material' ? ' <span class="chip">자료형</span>'
           : RV ? ' <span class="chip c-ok">방문형</span>' : '') + '</h3>'
        + '<div class="mono" style="margin-top:3px">' + esc(o.region || '지역 미입력')
        + ' · 편당 ' + won(o.sale_price) + '원 받고 <b>' + won(basePay(o)) + '원</b> 지급'
        + '</div></div>'
        + (!o.amount_total ? '<span class="chip c-info">무상 진행</span>'
          : o.is_practice ? '<span class="chip c-info" title="연습 주문은 돈을 받지 않습니다">입금 안 봄 · 연습</span>'
          : o.paid_at ? '<span class="chip c-ok">입금 확인됨</span>' : '<span class="chip c-wait">입금 기다리는 중</span>')
        + '</div>'
        + '<div class="grid g5" style="margin-top:15px;gap:10px">'
        + kv('주문 편수', o.total_qty + '편') + kv('편당', won(o.sale_price) + '원')
        + kv('총액', won(o.amount_total) + '원')
        + kv('입금일', o.paid_at || '아직')
        + kv('마감일', o.paid_at && !o.started_at ? '의뢰 시작 뒤 정해짐' : (o.deadline || '-'))
        + '</div>'
        + (o.paid_at ? startRow(o) : '')
        /* 🔴 연습 주문은 입금도 편수도 없습니다 — 막대 대신 만든 글 수만 보여 줍니다 (2026-11-13) */
        + (o.is_practice ? '<div class="row" style="margin-top:14px">'
          + '<span class="mono">만든 글 <b>' + (p.made || 0) + '편</b> · 올라간 글 <b>' + (p.done || 0) + '편</b>'
          + ' · 편수 상한 없음 · 마감 없음</span></div>'
          : o.paid_at ? '<div class="row" style="margin-top:14px">'
          + '<div class="bar" style="flex:1"><i style="width:' + (o.total_qty ? Math.round((p.done || 0) / o.total_qty * 100) : 0) + '%"></i></div>'
          + '<span class="mono">' + o.total_qty + '편 중 ' + (p.done || 0) + '편 올라감 · 만든 글 ' + (p.made || 0) + '편</span></div>'
          : '<div class="row" style="margin-top:14px">'
          + '<input class="inp" style="max-width:150px" data-payamt="' + o.id + '" type="number" placeholder="들어온 금액" value="' + o.amount_total + '">'
          + '<button class="btn btn-a btn-s" data-paid="' + o.id + '">입금 확인</button>'
          + '<span class="mono">확인 전에는 글을 만들 수 없습니다</span></div>')
        /* ⚠️ 리뷰에는 검색어를 안 씁니다. 글감(지역·과목·학년·목적)도 정보팩도 필요 없습니다.
           리뷰가 필요로 하는 것은 아래 rvOrderBox 에 다 들어 있습니다. */
        + (RV ? '' :
          '<div class="sec" style="margin-top:16px">글감 <small>4번 키워드 만들기에 그대로 쓰입니다</small></div>'
          + '<div class="grid g2" style="gap:12px">'
          + fld(o, 'target_regions', '지역 (쉼표로 구분)') + fld(o, 'target_subjects', '과목')
          + fld(o, 'target_grades', '학년 · 대상') + fld(o, 'target_purposes', '목적')
          + '</div>'
          + '<div style="margin-top:12px"><label class="f">모든 글에 똑같이 들어가는 정보팩</label>'
          /* 🔴 정보팩은 블로거가 [정보팩 복사]로 «공개 글에 그대로» 붙입니다 (2026-12-11 · 블로그-1211-2).
             블로거에게만 할 말은 아래 「블로거 주의사항」(blogger_note)에 — 그 칸은 복사 단추가 없습니다. */
          + '<div class="note warn" style="margin:0 0 6px;padding:6px 10px"><b>여기는 공개 글에 그대로 붙습니다.</b> '
          + '업체명 · 주소 · 전화 · 수업시간 · 홈페이지만 적어 주세요. 블로거에게 할 말은 아래 <b>블로거 주의사항</b> 칸에.</div>'
          + '<textarea class="inp" data-of="info_pack" data-oid="' + o.id + '">' + esc(o.info_pack || '') + '</textarea></div>'
          + '<div style="margin-top:12px"><label class="f">블로거 주의사항 <span class="mono">블로거 글쓰기 화면에만 보입니다 · 글에 붙지 않습니다 · 업체 화면에도 안 보입니다</span></label>'
          + '<textarea class="inp" data-of="blogger_note" data-oid="' + o.id + '" rows="3" '
          + 'placeholder="예) 직접 다녀온 것처럼 쓰지 마세요&#10;예) ○○ 이야기는 쓰지 마세요&#10;예) 아이들 얼굴은 꼭 모자이크">'
          + esc(o.blogger_note || '') + '</textarea></div>')
        + (RV ? '' : '<div class="row" style="margin-top:10px">'
        + ((o.photo_paths || []).length
          ? '<span class="chip c-ok">사진 ' + o.photo_paths.length + '장 들어옴</span>'
            + (A.picLastDate(o.photo_paths)
              ? '<span class="chip c-info">마지막 ' + A.picLastDate(o.photo_paths) + ' 받음</span>' : '')
            + '<button class="btn btn-s" data-seepics="' + o.id + '"><i class="ic i-image"></i> 사진 보기</button>'
            + '<span class="mono">글마다 다른 조합으로 5~8장씩 나눠 줍니다</span>'
          : o.photo_note
            ? '<span class="chip c-wait">사진을 링크로 받음</span><a class="mono" href="' + esc(o.photo_note)
              + '" target="_blank" rel="noopener">' + esc(o.photo_note.slice(0, 40)) + ' ↗</a>'
            : '<span class="chip c-bad">사진 없음</span><span class="mono">업체에 요청하세요</span>') + '</div>')
        + (RV ? rvOrderBox(o) : outBox(o))
        + '<div class="sec" style="margin-top:16px">업체에 보낼 진행현황 주소 '
        + '<small>로그인 없이 열리고 이 업체 것만 보입니다. '
        + (RV ? '리뷰어' : '블로거') + ' 이름과 단가는 안 보입니다.</small></div>'
        + '<div class="row">'
        + '<input class="inp" style="flex:1;min-width:240px;font-family:var(--mono);font-size:12px" readonly '
        + 'value="' + esc(statusUrl(o)) + '" onclick="this.select()">'
        + '<button class="btn btn-p btn-s" data-copystatus="' + esc(statusUrl(o)) + '"><i class="ic i-clipboard-copy"></i> 주소 복사</button>'
        + '<a class="btn btn-s" href="' + esc(statusUrl(o)) + '" target="_blank" rel="noopener">열어보기 ↗</a>'
        + '</div>'
        + soonBox(o)
        + practiceBox(o)
        + refundBox(o)
        + '<div class="row" style="margin-top:12px">'
        + (RV ? '' : '<button class="btn btn-p btn-s" data-saveo="' + o.id + '">글감 저장</button>')
        + '<button class="btn btn-s" data-gokw="' + o.id + '">'
        + (RV ? '4 리뷰 만들기 →' : '4 키워드 만들기 →') + '</button>'
        + '<button class="btn btn-s" data-copyorder="' + o.id + '" title="이어서 하는 업체에 씁니다. 편수와 단가, 업체 정보, 사진을 그대로 복사해 새 주문을 만듭니다.">같은 조건으로 새 주문</button>'
        + '<span style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">'
        + '<select class="inp" style="width:auto;padding:4px 8px;font-size:12px" data-ostatus="' + o.id + '">'
        + ['active', 'paused', 'done', 'ended'].map(function (s) {
          var ko = { active: '진행 중', paused: '잠시 멈춤', done: '다 끝냄', ended: '종료' }[s];
          return '<option value="' + s + '"' + (o.status === s ? ' selected' : '') + '>' + ko + '</option>';
        }).join('') + '</select>'
        + '<button class="btn btn-s" data-delorder="' + o.id + '" '
        + 'title="최고관리자만 지울 수 있습니다"><i class="ic i-trash-2"></i> 주문 삭제</button>'
        + '</span></div>'
        + '</div>';
    }).join('') : A.empty(TK === 'review'
      ? '아직 리뷰 주문이 없습니다. 아래에서 만드시면 됩니다.'
      : '아직 블로그 주문이 없습니다. 위에서 만드시면 됩니다.');
  }
  /* ── 환불 (9/15) ──
     · 마감 넘김 : 주문 마감 다음 날 아침 센터가 자동으로 만듭니다(blog_mark_late). 관리자는 돌려준 날만 찍습니다.
     · 중도 해지 : 담당자 미정 · 작성 중인 글만(약관 제7조①). 원고를 낸 글부터는 서버가 막습니다.
     · 금액 = 편수 × 고객이 실제로 낸 단가. 계좌번호는 저장하지 않습니다(입금하신 계좌로 돌려드림). */
  /* ── 주문 마감 7일 전 (4단계 · 9/17) ──
     마감을 넘기면 학원에 환불 + 그 글 원고료 없음(우리가 늦어도 예외 없음) — 넘기기 전에 잡으려는 경고입니다.
     서버도 매일 아침 관리자 알림(deadline_soon)을 주문 · 마감일마다 한 번 만듭니다. */
  function soonInfo(o) {
    if (!o.started_at || !o.deadline || o.status === 'done' || o.status === 'ended') return null;
    var d = A.dday(o.deadline);
    if (d == null || d < 0 || d > 7) return null;
    var ps = POSTS.filter(function (p) { return p.order_id === o.id && p.status !== 'cancelled'; });
    var c = function (arr) { return ps.filter(function (p) { return arr.indexOf(p.status) >= 0; }).length; };
    var cut = REFUNDS.filter(function (r) { return r.order_id === o.id && r.reason === '중도 해지'; })
      .reduce(function (a, r) { return a + r.qty; }, 0);
    var r = { d: d, unmade: Math.max(0, (o.total_qty || 0) - ps.length - cut),
      unassigned: c(['pending']), writing: c(['assigned', 'writing', 'rework']),
      review: c(['submitted']), toPost: c(['approved']) };
    r.left = r.unmade + r.unassigned + r.writing + r.review + r.toPost;
    return r.left ? r : null;
  }
  function soonText(s) {
    return [s.unmade ? '안 만든 글 ' + s.unmade : '', s.unassigned ? '안 맡긴 글 ' + s.unassigned : '',
      s.writing ? '쓰는 중 ' + s.writing : '', s.review ? '검수 안 한 원고 ' + s.review : '',
      s.toPost ? '통과했는데 안 올린 글 ' + s.toPost : ''].filter(Boolean).join(' · ');
  }
  function soonBox(o) {
    /* 🔴 연습 주문은 끝나지 않는 주문입니다 — 마감을 보지 않습니다 (2026-10-27) */
    if (o.is_practice) return '';
    var s = soonInfo(o); if (!s) return '';
    return '<div class="msg err" style="margin:14px 0 0"><b>주문 마감 ' + (s.d === 0 ? '오늘' : s.d + '일 남음')
      + ' (' + mdKo(o.deadline) + '). 아직 안 올라간 글이 ' + s.left + '편 있습니다.</b><br>' + soonText(s) + '<br>'
      + (o.late_exempt ? '이 주문은 예외라 마감을 넘겨도 환불 · 원고료 제외는 없습니다.'
        : '마감을 넘기면 <b>그 편수만큼 환불</b>하고 그 글 원고료는 없습니다. 안 맡긴 글은 맡겨 주세요. 검수 대기 글을 먼저 보시고 통과했는데 안 올린 분께는 연락해 주세요.')
      + '</div>';
  }

  /* ── 연습 주문 (9/17) ──
     새 블로거 연습글용 주문. 블로거 원고료는 단계 단가 대신 여기 넣은 금액(편당, 0원도 됨)이 나갑니다.
     바꾸면 이미 맡긴 글 중 정산에 안 잡힌 글도 새 금액으로 바뀝니다(서버 order_set_practice).
     원고료를 안 넣은 연습 주문은 서버가 배정을 막습니다. */
  function practiceBox(o) {
    return '<div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap;align-items:center">'
      + '<label class="row" style="gap:6px;cursor:pointer"><input type="checkbox" data-practiceon="' + o.id + '"'
      + (o.is_practice ? ' checked' : '') + '> <b>연습 주문</b></label>'
      + '<span class="mono">블로거 원고료 편당</span>'
      + '<input class="inp" type="number" min="0" step="100" style="width:110px;padding:5px 8px" data-practicerate="' + o.id + '"'
      + ' value="' + (o.practice_rate == null ? '' : o.practice_rate) + '" placeholder="원">'
      + '<button class="btn btn-s" data-practicesave="' + o.id + '">저장</button>'
      + '<span class="mono">' + (o.is_practice
        ? (o.practice_rate == null ? '<b style="color:var(--bad)">원고료를 넣어야 블로거에게 맡길 수 있습니다</b>'
          : '글 나눠주기에서 연습 필요 블로거에게 맡기세요')
        : '체크하면 단계 단가 대신 이 금액이 나갑니다') + '</span></div>';
  }

  /* 환불 기한 = 확정한 날부터 7영업일 (약관 제7조⑦ · 9/16 행정 확정).
     영업일 = 월~금에서 법정공휴일을 뺀 날 (2026-10-04 결정 · 회사 휴무일은 두지 않습니다).
     쉬는 날은 설정의 「쉬는 날」 칸에 적습니다 — 비어 있으면 토·일만 빠집니다. */
  var REFUND_DAYS = 7;
  function holidaySet() {
    var o = {};
    (A.HOLIDAYS || []).forEach(function (d) { o[String(d).trim()] = 1; });
    return o;
  }
  function bizDaysSince(ymd) {
    if (!ymd) return 0;
    var hol = holidaySet();
    var d = new Date(ymd + 'T00:00:00Z'), end = new Date(A.today() + 'T00:00:00Z'), n = 0;
    while (d < end) {
      d.setUTCDate(d.getUTCDate() + 1);
      var w = d.getUTCDay();
      if (w !== 0 && w !== 6 && !hol[d.toISOString().slice(0, 10)]) n++;
    }
    return n;
  }
  function refundLate(r) { return !r.refunded_on && bizDaysSince(r.decided_on) > REFUND_DAYS; }

  function refundBox(o) {
    if (!o.paid_at) return '';
    var mine = REFUNDS.filter(function (r) { return r.order_id === o.id; });
    var late = LATE.filter(function (l) { return l.order_id === o.id; }).length;
    var owed = mine.filter(function (r) { return !r.refunded_on; });
    var owedLate = owed.filter(refundLate).length;
    /* 주문 편수보다 만든 글이 모자라면 — 마감 넘김 환불과 별개로 그 글도 만들어 올려 드립니다 (9/16 H) */
    var made = POSTS.filter(function (p) { return p.order_id === o.id && p.status !== 'cancelled'; }).length;
    var short = Math.max(0, (o.total_qty || 0) - made
      - REFUNDS.filter(function (r) { return r.order_id === o.id && r.reason === '중도 해지'; })
        .reduce(function (a, r) { return a + r.qty; }, 0));
    return '<div class="sec" style="margin-top:16px">환불 <small>'
      + (mine.length ? mine.length + '건 · 돌려줄 것 ' + owed.length + '건' : '아직 없음')
      + (o.late_exempt ? ' · 이 주문은 약관 시행 전이라 마감을 넘긴 글도 원고료를 빼지 않습니다' : '')
      + (late ? ' · 주문 마감 넘긴 글 ' + late + '편' : '') + '</small></div>'
      + (owedLate ? '<div class="msg err" style="margin:0 0 10px"><b>돌려줄 날이 지난 환불이 ' + owedLate + '건 있습니다.</b> '
        + '확정한 날부터 <b>7영업일</b> 안에 입금하신 계좌로 돌려드리기로 되어 있습니다(약관 제7조⑦).</div>' : '')
      + (short && o.started_at && !o.is_practice ? '<div class="note warn" style="margin:0 0 10px"><b>주문 편수보다 만든 글이 '
        + short + '편 적습니다.</b> [4 키워드 만들기]에서 만들어 주세요. 마감을 넘겨 환불한 글도 '
        + '만들어서 올려 드립니다. 9/16에 그렇게 정했습니다.</div>' : '')
      + (mine.length ? '<div class="tblbox tblscroll"><table><thead><tr><th>사유</th><th>편수</th><th>금액</th>'
        + '<th>확정</th><th>돌려준 날</th><th>메모</th></tr></thead><tbody>'
        + mine.map(function (r) {
          return '<tr><td><span class="chip ' + (r.reason === '마감 넘김' ? 'c-bad' : 'c-wait') + '">' + esc(r.reason) + '</span></td>'
            + '<td class="num">' + r.qty + '편</td>'
            + '<td class="num"><b>' + won(r.amount) + '원</b><div class="mono">편당 ' + won(r.unit_price) + '</div></td>'
            + '<td class="mono">' + esc(r.decided_on) + '</td>'
            + '<td>' + (r.refunded_on ? '<span class="chip c-ok">' + esc(r.refunded_on) + '</span>'
              : '<button class="btn btn-p btn-s" data-refundsent="' + r.id + '">돌려줌 표시</button>'
                + (refundLate(r) ? ' <span class="chip c-bad" title="확정한 날부터 7영업일이 지났습니다 (약관 제7조⑦)">돌려줄 날 지남</span>' : '')) + '</td>'
            + '<td class="mono">' + esc(r.memo || '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '')
      + '<div class="row" style="margin-top:8px">'
      + '<button class="btn btn-s" data-refundcancel="' + o.id + '">중도 해지 환불</button>'
      + '<button class="btn btn-s" data-refundother="' + o.id + '">우리 잘못 · 그 밖 환불</button>'
      + '<span class="mono">마감을 넘긴 글은 주문 마감 다음 날 아침에 환불 건이 저절로 생깁니다</span></div>';
  }

  function kv(k, v) {
    return '<div><label class="f">' + k + '</label><div style="font-size:16px;font-weight:700">' + esc(v) + '</div></div>';
  }

  /* 이 학원이 일반이냐 프리미엄이냐 — 블로거가 받는 돈이 여기서 갈립니다 */
  function memBadge(o) {
    return o && o.is_premium
      ? '<span class="mem pre">파트너 회원</span>'
      : '<span class="mem nor">일반 회원</span>';
  }
  /* 1단계 블로거가 이 주문 글 한 편을 쓰면 받는 돈 (일반 주문만 등급이 오르면 커집니다) */
  function basePay(o) { return A.payFor(o, 1); }

  /* ── 리뷰 주문 ──
     블로그와 크게 다른 점: 리뷰는 **우리가 본문까지 다 써 줍니다.**
     그래서 여기서 받아야 하는 것은 검색어가 아니라
     ①어떤 갈래 리뷰를 몇 편 ②그 갈래에서 짚을 세부 항목 ③네이버 지도 주소 입니다. */
  function rvOrderBox(o) {
    var specs = RVSPECS.filter(function (x) { return x.order_id === o.id; });
    var made = POSTS.filter(function (p) { return p.order_id === o.id; }).length;
    var want = specs.reduce(function (a, x) { return a + (x.qty || 0); }, 0);

    return '<details class="outbox" open>'
      + '<summary><i class="ic i-star"></i> 리뷰 구성 <span class="mono">어떤 리뷰를 몇 편 · 무엇을 짚을지</span></summary>'
      + '<div class="obody">'

      + '<div class="osec" style="margin-top:0">1 · 네이버 지도 주소</div>'
      + '<div class="row">'
      + '<input class="inp" style="flex:1;min-width:220px;font-size:12.5px" data-mapu="' + o.id + '" '
      + 'placeholder="https://naver.me/… 또는 map.naver.com 주소" value="' + esc(o.map_url || '') + '">'
      + '<button class="btn btn-p btn-s" data-savemap="' + o.id + '">저장</button>'
      + (o.map_url ? '<a class="btn btn-s" href="' + esc(o.map_url) + '" target="_blank" rel="noopener">열어보기 ↗</a>' : '')
      + '</div>'
      + '<div class="mono" style="margin-top:6px">'
      + '[6 올라왔는지 확인]에서 이 주소로 바로 들어가니 <b>꼭 넣어 주세요.</b></div>'

      + '<div class="osec">2 · 리뷰어가 직접 가나요</div>'
      + '<div class="row">'
      + '<select class="inp" style="width:auto" data-visit="' + o.id + '">'
      + '<option value="visit"' + (o.visit_type !== 'material' ? ' selected' : '') + '>방문형 (직접 가서 결제하고 씁니다)</option>'
      /* 🔴 자료형은 지금 고를 수 없습니다 — 아래 VISIT_MATERIAL_OK 참고.
         이미 자료형으로 저장된 주문이 있으면 그 주문에서만 보입니다(값이 조용히 바뀌면 안 됩니다) */
      + (VISIT_MATERIAL_OK || o.visit_type === 'material'
        ? '<option value="material"' + (o.visit_type === 'material' ? ' selected' : '')
          + '>자료형 (업체가 사진과 내용을 주고 방문은 안 합니다'
          + (VISIT_MATERIAL_OK ? '' : '. 지금은 쓰지 않습니다') + ')</option>'
        : '')
      + '</select>'
      + '<button class="btn btn-s" data-savevisit="' + o.id + '">저장</button></div>'
      + '<div class="mono" style="margin-top:6px">'
      + (o.visit_type === 'material'
        ? '업체가 준 사진과 내용으로 씁니다.'
        : '방문·결제 후 영수증으로 인증합니다. 방문비·식대 정산이 따로 필요하면 메모에 적어 두세요.')
      + (VISIT_MATERIAL_OK ? ''
        : '<br><b>자료형은 지금 쓰지 않습니다.</b> 네이버 방문자 리뷰는 '
          + '직접 가서 결제하신 분만 쓸 수 있습니다.')
      + '</div>'

      + '<div class="osec">3 · 어떤 리뷰를 몇 편 <small>합계 ' + want + '편'
      + (o.total_qty && want !== o.total_qty ? ' · 주문은 ' + o.total_qty + '편' : '') + '</small></div>'
      + '<div data-rvspec="' + o.id + '">' + rvSpecRows(o.id, specs) + '</div>'
      + '<div class="row" style="margin-top:10px">'
      + '<button class="btn btn-s" data-rvadd="' + o.id + '">+ 갈래 한 줄 추가</button>'
      + '<button class="btn btn-a btn-s" data-rvsave="' + o.id + '">리뷰 구성 저장</button>'
      + (want && want !== o.total_qty
        ? '<span class="mono" style="color:var(--bad)">합계(' + want + ')와 주문 편수('
          + o.total_qty + ')가 다릅니다</span>' : '')
      + '</div>'
      + '<div class="note" style="margin-top:12px">'
      + '<b>예)</b> 시설 5편 — 테이블, 화장실, 주방 / 직원 친절 10편 / 음식 30편 — 짜장면, 짬뽕, 탕수육, 짬짜면<br>'
      + '세부 항목은 <b>쉼표로</b> 나눠 적어 주세요. 리뷰 문장을 만들 때 하나씩 돌아가며 들어갑니다.</div>'

      + '<div class="osec">4 · 사진</div>'
      + ((o.photo_paths || []).length
        ? '<div class="row"><span class="chip c-ok">' + o.photo_paths.length + '장</span>'
          + '<button class="btn btn-s" data-seepics="' + o.id + '"><i class="ic i-image"></i> 사진 보기 · 꼬리표 · 내려받기</button>'
          + (photoDonors(o).length
            ? '<button class="btn btn-s" data-pullpics="' + o.id + '"><i class="ic i-download"></i> 이전 주문 사진 가져오기</button>' : '')
          + '</div>'
          + '<div class="mono" style="margin-top:7px">받은 날: ' + A.picGroupText(o.photo_paths) + '</div>'
        : '<div class="note warn">사진이 없습니다. 리뷰는 사진이 생명이라 업체에 꼭 받으셔야 합니다.'
          + (photoDonors(o).length
            ? '<div class="row" style="margin-top:9px">'
              + '<button class="btn btn-s" data-pullpics="' + o.id + '"><i class="ic i-download"></i> 이전 주문 사진 가져오기</button>'
              + '</div>' : '') + '</div>')

      + '<div class="osec">5 · 만들어진 리뷰</div>'
      + (made
        ? '<div class="mono">리뷰 <b>' + made + '편</b>이 만들어져 있습니다. '
          + '<b>4 리뷰 만들기</b>에서 내용을 넣고 <b>5 리뷰 나눠주기</b>에서 배정하세요.</div>'
        : '<div class="mono">아직 리뷰를 안 만들었습니다. 위 구성을 저장한 뒤 '
          + '<b>4 리뷰 만들기</b>로 가세요.</div>')
      + '</div></details>';
  }
  /* 화면에 있는 줄을 그대로 읽어 옵니다 (저장 전 상태를 잃지 않으려고) */
  function rvCollect(oid) {
    var out = [], i = 0;
    while (true) {
      var c = document.querySelector('[data-rvc="' + oid + '_' + i + '"]');
      if (!c) break;
      var q = document.querySelector('[data-rvq="' + oid + '_' + i + '"]');
      var pt = document.querySelector('[data-rvp="' + oid + '_' + i + '"]');
      out.push({
        category: c.value.trim(),
        qty: Number(q ? q.value : 0) || 0,
        points: (pt ? pt.value : '').split(',').map(function (x) { return x.trim(); }).filter(Boolean)
      });
      i++;
    }
    return out;
  }
  function rvSpecRows(oid, specs) {
    if (!specs.length) specs = [{ category: '', qty: 0, points: [] }];
    return specs.map(function (x, i) {
      return '<div class="rvrow">'
        + '<input class="inp" data-rvc="' + oid + '_' + i + '" style="width:130px" '
        + 'placeholder="갈래 (예: 음식)" value="' + esc(x.category || '') + '">'
        + '<input class="inp" data-rvq="' + oid + '_' + i + '" type="number" min="0" style="width:80px" '
        + 'placeholder="편수" value="' + (x.qty || '') + '">'
        + '<input class="inp" data-rvp="' + oid + '_' + i + '" style="flex:1;min-width:180px" '
        + 'placeholder="세부 항목을 쉼표로 구분 (예: 짜장면, 짬뽕, 탕수육)" '
        + 'value="' + esc((x.points || []).join(', ')) + '">'
        + '<button class="xdel" data-rvdel="' + oid + '_' + i + '" title="지우기">×</button></div>';
    }).join('');
  }

  /* ── 「블로거에게 나가는 정보」 한눈에 보기 ──
     블로거 화면에 실제로 뜨는 것이 넷(소재·정보팩·사진·광고문구)으로 늘어나서,
     만드는 곳은 여기저기여도 확인은 이 주문 카드 한 곳에서 되도록 모았습니다.
     학원이 보낸 원문까지 같이 둔 이유 — 잘라 넣은 소재가 원문을 제대로 담았는지
     여기서 바로 비교할 수 있어야 해서입니다. */
  function outBox(o) {
    var mine = POSTS.filter(function (p) { return p.order_id === o.id; });
    var tps = ALLTOPICS.filter(function (t) { return t.order_id === o.id; });
    var notes = NOTES.filter(function (n) { return n.order_id === o.id; });
    var ads = A.AD_LINES || [];
    var used = {};
    mine.forEach(function (p) { if (p.topic_id) used[p.topic_id] = (used[p.topic_id] || 0) + 1; });
    var got = mine.filter(function (p) { return p.topic_id; }).length;

    var sum = [
      tps.length ? '소재 ' + tps.length + '개' : '소재 없음',
      notes.length ? '학원이 보낸 글 ' + notes.length + '건' : null,
      (o.photo_paths || []).length ? '사진 ' + o.photo_paths.length + '장' : null,
      o.info_pack ? '정보팩 있음' : '정보팩 비어 있음'
    ].filter(Boolean).join(' · ');

    /* 소재 한 조각씩 — 몇 편에 붙었는지까지 보여줍니다 */
    var tlist = tps.length
      ? tps.map(function (t, i) {
        var c = used[t.id] || 0;
        return '<details class="obit' + (c ? '' : ' none') + '">'
          + '<summary><span class="n">' + (i + 1) + '</span><b>' + esc(t.title) + '</b>'
          + (c ? '<span class="chip c-ok">' + c + '편</span>'
               : '<span class="chip c-wait">아직 안 붙음</span>') + '</summary>'
          + '<pre>' + esc(t.body) + '</pre></details>';
      }).join('')
      : '<div class="note warn">아직 소재를 안 잘랐습니다. 학원이 보낸 글을 통째로 주면 '
        + '같은 업체 글끼리 비슷해져 <b>유사문서로 몽땅 검색에서 빠집니다.</b> '
        + '[4 키워드 만들기] 화면 아래 학원이 보낸 글감 나누기 칸에서 잘라 주세요.</div>';

    var tinfo = !tps.length ? ''
      : mine.length
        ? '<div class="mono" style="margin-top:8px">이 주문 글 ' + mine.length + '편 중 '
          + got + '편에 소재가 붙어 있습니다'
          + (got < mine.length ? '. 4번 화면에서 [글에 나눠 배정하기]를 눌러 주세요' : '')
          + '</div>'
        : '<div class="mono" style="margin-top:8px">아직 글이 없습니다. '
          + '키워드로 글을 먼저 만든 다음 <b>[글에 나눠 배정하기]</b>를 누르시면 붙습니다</div>';

    return '<details class="outbox">'
      + '<summary><i class="ic i-package"></i> 블로거에게 나가는 정보'
      + '<span class="mono">' + esc(sum) + '</span></summary>'
      + '<div class="obody">'
      + '<div class="note">블로거는 글쓰기 화면에서 <b>자기 글 몫 하나만</b> 봅니다. '
      + '소재는 글마다 하나씩 돌아가고 광고 문구도 글마다 다른 것이 뜹니다. '
      + '정보팩과 사진은 모든 글에 같이 들어갑니다.</div>'

      + '<div class="osec">1 · 학원이 보낸 원문 <small>이걸 잘라서 아래 소재를 만듭니다</small></div>'
      + (notes.length
        ? notes.map(function (n) {
          return '<details class="obit"><summary><b>' + (n.created_at || '').slice(0, 10)
            + ' 에 보낸 글</b><span class="mono">' + (n.body || '').length + '자</span></summary>'
            + '<pre>' + esc(n.body) + '</pre></details>';
        }).join('')
        : '<div class="mono">학원이 진행현황 페이지에서 보낸 글이 아직 없습니다.</div>')

      + '<div class="osec">2 · 소재 <small>글마다 하나씩 돌아갑니다</small></div>'
      + tlist + tinfo
      + '<div class="row" style="margin-top:10px">'
      + '<button class="btn btn-s" data-gokw="' + o.id + '">소재 고치러 가기 (4번) →</button></div>'

      + '<div class="osec">3 · 정보팩 <small>모든 글에 똑같이 들어갑니다 · 위에서 고칩니다</small></div>'
      + (o.info_pack
        ? '<pre class="tpnote" style="margin-top:0">' + esc(o.info_pack) + '</pre>'
        : '<div class="note warn">정보팩이 비어 있습니다. 주소·전화번호가 글에 안 들어갑니다.</div>')
      + (o.blogger_note
        ? '<div class="mono" style="margin-top:8px"><b>블로거 주의사항</b> (블로거 화면에만 · 글에 안 붙음)</div>'
          + '<pre class="tpnote" style="margin-top:4px">' + esc(o.blogger_note) + '</pre>' : '')

      + '<div class="osec">4 · 사진 <small>글마다 다른 조합으로 5~8장씩</small></div>'
      + ((o.photo_paths || []).length
        ? (function () {
          var tg = o.photo_tags || {}, n = Object.keys(tg).length;
          var sign = Object.keys(tg).filter(function (k) { return tg[k].t === '간판·외부'; }).length;
          return '<div class="row"><span class="chip c-ok">' + o.photo_paths.length + '장</span>'
            + '<span class="chip c-info">받은 때 ' + A.picGroupText(o.photo_paths) + '</span>'
            + (n ? '<span class="chip c-info">꼬리표 ' + n + '장</span>'
                 : '<span class="chip c-bad">꼬리표 없음</span>')
            + '<button class="btn btn-s" data-seepics="' + o.id + '"><i class="ic i-image"></i> 사진 보기 · 꼬리표 · 내려받기</button>'
            + (photoDonors(o).length
              ? '<button class="btn btn-s" data-pullpics="' + o.id + '"><i class="ic i-download"></i> 이전 주문 사진 가져오기</button>' : '')
            + '</div>'
            + (n
              ? '<div class="mono" style="margin-top:7px">'
                + (sign ? '간판·외부 ' + sign + '장이 글마다 맨 앞에 한 장씩 들어갑니다. '
                        : '<i class="ic i-triangle-alert"></i> 간판·외부로 표시한 사진이 없습니다. ')
                + '나머지는 그 글 소재의 과목에 맞춰 골라 나갑니다.</div>'
              : '<div class="note warn" style="margin-top:9px">'
                + '<b>꼬리표가 없으면 사진을 내용과 상관없이 순서대로 나눠 줍니다.</b> '
                + '영어 이야기를 쓰는 글에 수학 사진이 가고 간판 사진이 한 장도 없는 글이 생깁니다. '
                + '[<i class="ic i-image"></i> 사진 보기]를 누르고 [<i class="ic i-tag"></i> 꼬리표 달기]에서 달아 주세요.</div>');
        })()
        : '<div class="mono">받은 사진이 없습니다.</div>'
          + (photoDonors(o).length
            ? '<div class="note warn" style="margin-top:9px">'
              + '사진이 없으면 블로거에게 줄 것이 없습니다. 원칙대로라면 고객에게 새 사진을 받아야 '
              + '하지만 급하시면 이전 주문 사진을 끌어올 수 있습니다.'
              + '<div class="row" style="margin-top:9px">'
              + '<button class="btn btn-s" data-pullpics="' + o.id + '"><i class="ic i-download"></i> 이전 주문 사진 가져오기</button>'
              + '</div></div>' : ''))

      + '<div class="osec">5 · 광고 표시 문구 <small>법으로 정해진 표시 · 글마다 다른 문장이 뜹니다</small></div>'
      + (ads.length
        ? '<div class="adlist">' + ads.map(function (l) {
            return '<div>' + esc(l) + '</div>';
          }).join('') + '</div>'
          + '<div class="mono" style="margin-top:7px">' + ads.length + '개를 글 단위로 섞어 나눠 줍니다. '
          + '한 블로그의 글이 전부 같은 문구를 달면 그 블로그가 광고 채널로 분류될 수 있어 흩뜨립니다. '
          + '고치시려면 <b>4 키워드 만들기</b> 맨 아래 <b><i class="ic i-settings"></i> 글에 같이 나가는 규칙</b>에서요.</div>'
        : '<div class="note warn">광고 표시 문구가 하나도 없습니다. 대가성 광고 표기는 '
          + '표시광고법상 의무입니다.</div>')

      /* 학원이 뒤늦게 보낸 것을 이미 쓰고 있는 사람에게 알리는 곳 */
      + '<div class="osec">6 · 바뀐 내용 알리기 <small>이미 글을 맡고 있는 분들에게</small></div>'
      + '<div class="note">위의 정보팩과 소재, 사진을 고치면 블로거 화면에도 바로 바뀌어 보입니다. '
      + '따로 다시 보낼 필요가 없습니다. 그래도 바뀐 줄 모르고 <b>예전 내용으로 쓰고 있을 수 있으니</b> '
      + '아래에서 한 번 알려 주세요. 아직 안 올린 글을 맡은 분들에게만 갑니다.</div>'
      + '<textarea class="inp" data-chgwhat="' + o.id + '" style="min-height:70px"'
      + ' placeholder="예) 업체에서 수학 담당 원장님 성함과 3.14 학원 MOU 내용을 새로 보내주셨습니다. '
      + '소재 6번을 확인해 주세요."></textarea>'
      + '<div class="row" style="margin-top:9px">'
      + '<button class="btn btn-a btn-s" data-chgnoti="' + o.id + '">바뀐 내용 알리기</button>'
      + '<span class="mono">센터 알림과 알림톡이 함께 나가니 따로 카톡을 보내지 않으셔도 됩니다</span></div>'
      + '</div></details>';
  }

  /* 학원이 보낸 사진을 크게 봅니다.
     한 장에 1~5MB라 한꺼번에 받으면 멈춥니다 — 12장씩 끊어서 보여줍니다 */
  var PICS = [], PSHOWN = 0, PICORDER = null, PICTAGS = {}, PICTAG_ON = false;

  /* 사진 꼬리표 — 무엇을 찍었나 / 어느 과목인가.
     이걸 달아 두면 블로거에게 글 내용에 맞는 사진이 갑니다 (blogger.js myPhotos) */
  var PT_KIND = ['간판·외부', '강의실', '수업 장면', '교재·자료', '판서·화이트보드',
                 '상담실·로비', '학생 결과물', '기타'];
  var PT_SUBJ = ['공통', '영어', '수학', '국어', '학습코칭'];

  /* ── 🔴 리뷰 「자료형」은 쓰지 않습니다 (2026-10-01 이은총 님 결정) ──
     네이버 플레이스 「방문자 리뷰」는 글 형식 자체가 "내가 가서 써 봤다"라,
     가지 않고 쓰면 빠져나갈 문장이 없습니다. 공정위 추천·보증 심사지침상
     경험하지 않은 것을 경험한 것처럼 쓰면 거짓 추천·보증입니다.
     블로그 원고처럼 「찾는 분들을 위해 정리해봤습니다」로 바꿔 쓸 수가 없습니다.
     🔴 칸(blog_orders.visit_type)도 자료형 코드도 **지우지 않았습니다.**
        화면에서만 잠급니다 — 다시 열려면 아래 한 줄을 true 로 바꾸면 됩니다. */
  var VISIT_MATERIAL_OK = false;

  /* ⭐ 리뷰는 크게 둘로만 나눕니다 — 나누는 규칙이 블로그와 다르기 때문입니다.
     **영수증은 한 사람당 한 장**(같은 가게에서는 늘 같은 것),
     **실제 사진은 리뷰마다 안 겹치게** 돌아갑니다 (blogger.js rvPhotos).
     리뷰에는 과목이 없으므로 과목 칸은 숨깁니다. */
  var PT_KIND_RV = ['영수증', '실제 사진'];
  var PICRV = false;

  /* ── 이전 주문 사진 가져오기 ──
     같은 학원이 주문을 또 하면 새 주문은 사진이 0장입니다. 원칙은 고객에게
     **새로 받는 것**이고(쓴 사진을 다시 돌리면 네이버가 중복으로 잡습니다),
     급할 때만 이 길을 씁니다. 서버는 같은 학원끼리만 허용합니다 (order_pull_photos). */
  function photoDonors(o) {
    return A.ORDERS.filter(function (x) {
      return x.id !== o.id && x.academy_name === o.academy_name
        && (x.photo_paths || []).length;
    }).sort(function (a, b) {
      return String(b.ordered_at || '').localeCompare(String(a.ordered_at || ''));
    });
  }
  /* 그 주문 사진이 이미 몇 편 글에 나갔는지 — 중복 위험을 가늠하시게 */
  function donorUsed(oid) {
    return POSTS.filter(function (x) {
      return x.order_id === oid && ['published', 'verified', 'paid'].indexOf(x.status) >= 0;
    }).length;
  }
  function showPullPhotos(o) {
    var ds = photoDonors(o);
    if (!ds.length) { A.toast('가져올 사진이 있는 이전 주문이 없습니다'); return; }
    var m = $('pullModal');
    if (!m) {
      m = document.createElement('div'); m.id = 'pullModal'; m.className = 'ovl hide';
      document.body.appendChild(m);
    }
    m.innerHTML = '<div class="ovlcard" style="max-width:520px">'
      + '<h3>' + esc(orderLabel(o)) + '에 이전 주문 사진 가져오기</h3>'
      + '<div class="note warn" style="margin:12px 0">'
      + '<b>원칙대로라면 고객에게 새 사진을 받아야 합니다.</b> 이미 글에 쓴 사진을 다시 쓰면 '
      + '네이버가 <b>중복으로 잡아 글이 밀립니다.</b> 새 사진을 받기 어려울 때만 쓰세요.</div>'
      + ds.map(function (d) {
        var used = donorUsed(d.id);
        return '<div class="person" style="margin-top:10px">'
          + '<h4>' + esc(orderLabel(d)) + '</h4>'
          + '<div class="mono" style="margin-top:4px">'
          + A.fdate(d.ordered_at) + ' 의뢰 · ' + d.total_qty + '편 · 사진 '
          + d.photo_paths.length + '장'
          + (Object.keys(d.photo_tags || {}).length
            ? ' · 꼬리표 ' + Object.keys(d.photo_tags).length + '장 (함께 옵니다)'
            : ' · 꼬리표 없음') + '</div>'
          + '<div class="mono" style="margin-top:4px">받은 때 — '
          + A.picGroupText(d.photo_paths) + '</div>'
          + (used
            ? '<div class="note warn" style="margin-top:8px">이 사진은 이미 <b>' + used
              + '편</b> 글에 나갔습니다. 중복 위험이 큽니다.</div>'
            : '<div class="mono" style="margin-top:6px">아직 글에 나간 적이 없습니다.</div>')
          + '<div class="row" style="margin-top:9px">'
          + '<button class="btn btn-s" data-pulldo="' + o.id + ':' + d.id + '">'
          + '이 주문에서 ' + d.photo_paths.length + '장 가져오기</button></div></div>';
      }).join('')
      + '<div class="row" style="margin-top:16px"><button class="btn" data-pullclose="1">닫기</button></div>'
      + '</div>';
    m.classList.remove('hide');
  }

  async function showPics(o) {
    /* 받은 때가 같은 사진끼리 붙여 둡니다 — 아래 묶음 띠를 한 번씩만 그리려고요 */
    var paths = [];
    A.picGroups(o.photo_paths || []).forEach(function (g) {
      g.paths.forEach(function (p) { paths.push(p); });
    });
    if (!paths.length) { A.toast('받은 사진이 없습니다'); return; }
    var r = await A.sb.storage.from('request-photos').createSignedUrls(paths, 3600);
    if (r.error) throw new Error(r.error.message);
    PICS = (r.data || []).map(function (x, i) {
      return { url: x.signedUrl, path: paths[i] };
    }).filter(function (x) { return x.url; });
    PICORDER = o;
    PICRV = (o.track || 'blog') === 'review';
    PICTAGS = Object.assign({}, o.photo_tags || {});
    PSHOWN = 0;
    $('picTitle').textContent = orderLabel(o) + '에 '
      + '업체가 보낸 사진 ' + PICS.length + '장';
    $('picBody').innerHTML = '';
    morePics();
    paintTagBar();
    $('picModal').classList.add('on');
  }
  function morePics() {
    var next = PICS.slice(PSHOWN, PSHOWN + 12);
    $('picBody').insertAdjacentHTML('beforeend', next.map(function (x, i) {
      var n = PSHOWN + i + 1;
      return picBand(x, PICS[n - 2])
        + '<div class="piccell" data-pcell="' + esc(x.path) + '">'
        + '<a href="' + esc(x.url) + '" target="_blank" rel="noopener" class="picitem" data-pv="' + (n - 1) + '">'
        + '<img src="' + esc(x.url) + '" alt="사진 ' + n + '" style="' + rotStyle(x.path) + '">'
        + '<span>' + n + '</span></a>'
        + tagRow(x.path) + '</div>';
    }).join(''));
    PSHOWN += next.length;
    var m = $('picMore');
    m.innerHTML = PSHOWN < PICS.length
      ? '<button class="btn" id="picMoreBtn">더 보기 (남은 ' + (PICS.length - PSHOWN) + '장)</button>'
      : '<span class="mono">' + PICS.length + '장을 모두 보셨습니다</span>';
    if ($('picMoreBtn')) $('picMoreBtn').onclick = morePics;
    applyTagMode();
  }
  /* 받은 때가 바뀌는 자리마다 「언제 받았는지」 띠를 한 줄 넣습니다.
     받은 때는 사진 파일 이름에서 읽습니다 (core.js A.picStamp 설명 참고) */
  function picBand(x, prev) {
    var at = A.picStamp(x.path);
    if (prev && A.picStamp(prev.path) === at) return '';
    var cnt = PICS.filter(function (y) { return A.picStamp(y.path) === at; }).length;
    return '<div class="picband">' + (at ? A.fdt(at) + ' 받음' : '받은 날 모름')
      + '<small>' + cnt + '장</small></div>';
  }
  /* 화면에서 미리 돌려 보여줍니다. 실제 파일은 내려받을 때 돌아갑니다 (core.js rotateBlob) */
  function rotStyle(path) {
    var r = (PICTAGS[path] || {}).r || 0;
    return r ? 'transform:rotate(' + r + 'deg)' : '';
  }
  function tagRow(path) {
    var t = PICTAGS[path] || {};
    var kinds = PICRV ? PT_KIND_RV : PT_KIND;
    return '<div class="pictag">'
      + '<select data-ptk="' + esc(path) + '"><option value="">종류…</option>'
      + kinds.map(function (k) {
        return '<option value="' + esc(k) + '"' + (t.t === k ? ' selected' : '') + '>' + esc(k) + '</option>';
      }).join('') + '</select>'
      + (PICRV ? '' : '<select data-pts="' + esc(path) + '"><option value="">과목…</option>'
      + PT_SUBJ.map(function (s) {
        return '<option value="' + esc(s) + '"' + (t.s === s ? ' selected' : '') + '>' + esc(s) + '</option>';
      }).join('') + '</select>') + '</div>'
      + '<div class="pictag">'
      + '<button class="btn btn-s" data-ptrot="' + esc(path) + '" title="90도씩 돌립니다"><i class="ic i-rotate-cw"></i> '
      + (t.r ? t.r + '°' : '돌리기') + '</button>'
      + '<label class="pcx' + (t.x ? ' on' : '') + '">'
      + '<input type="checkbox" data-ptx="' + esc(path) + '"' + (t.x ? ' checked' : '') + '>'
      + '쓰지 않음</label></div>';
  }
  function applyTagMode() {
    document.querySelectorAll('.pictag').forEach(function (el) {
      el.classList.toggle('hide', !PICTAG_ON);
    });
  }
  function paintTagBar() {
    var bar = $('picTagBar'); if (!bar) return;
    bar.classList.toggle('hide', !PICTAG_ON);
    if (!PICTAG_ON) return;
    var done = PICS.filter(function (x) { return (PICTAGS[x.path] || {}).t; }).length;
    var out = PICS.filter(function (x) { return (PICTAGS[x.path] || {}).x; }).length;
    var rot = PICS.filter(function (x) { return (PICTAGS[x.path] || {}).r; }).length;
    var tail = (out ? ' ' + out + '장은 빼 둬서 안 나갑니다.' : '')
      + (rot ? ' ' + rot + '장은 돌려 뒀으니 받을 때 바로 선 파일로 나갑니다.' : '');

    if (PICRV) {
      /* 리뷰 — 영수증이 리뷰어 수보다 모자라면 같은 영수증이 여러 사람에게 갑니다.
         그러면 지도에서 나란히 보였을 때 바로 티가 나므로 미리 알려 드립니다. */
      var rec = PICS.filter(function (x) { return (PICTAGS[x.path] || {}).t === '영수증'; }).length;
      var real = PICS.filter(function (x) {
        var t = PICTAGS[x.path] || {}; return t.t === '실제 사진' && !t.x;
      }).length;
      var people = {};
      POSTS.forEach(function (q) {
        if (q.order_id === PICORDER.id && q.blogger_id) people[q.blogger_id] = 1;
      });
      var nP = Object.keys(people).length;
      var shortRec = rec && nP && rec < nP;
      bar.innerHTML = '<div class="note' + (rec && !shortRec ? '' : ' warn') + '">'
        + '<b>' + done + ' / ' + PICS.length + '장</b>에 꼬리표를 다셨습니다. '
        + '영수증 ' + rec + '장, 실제 사진 ' + real + '장입니다.'
        + (rec ? ' 영수증은 <b>한 사람당 한 장</b>씩 갑니다.'
               : ' 영수증이 아직 없습니다. 영수증 리뷰를 쓰시려면 필요합니다.')
        + (shortRec ? '<br><b style="color:var(--bad)">지금 이 업체를 맡은 리뷰어가 ' + nP + '명인데 '
            + '영수증은 ' + rec + '장뿐입니다.</b> 같은 영수증이 여러 분께 가니 '
            + (nP - rec) + '장을 더 받으시는 편이 좋습니다.' : '')
        + (real ? '<br>실제 사진은 <b>리뷰마다 안 겹치게</b> 3장씩 돌아갑니다.'
                + (real < 3 ? ' <b style="color:var(--bad)">3장이 안 되어 리뷰끼리 사진이 겹칩니다.</b>' : '')
          : '')
        + tail
        + '<div class="row" style="margin-top:10px">'
        + '<button class="btn btn-p btn-s" id="picTagSave">꼬리표 저장</button>'
        + '<span class="mono">영수증인지 아닌지만 골라 주시면 됩니다</span></div></div>';
    } else {
      var sign = PICS.filter(function (x) { return (PICTAGS[x.path] || {}).t === '간판·외부'; }).length;
      bar.innerHTML = '<div class="note' + (sign ? '' : ' warn') + '">'
        + '<b>' + done + ' / ' + PICS.length + '장</b>에 꼬리표를 다셨습니다. '
        + (sign ? '간판·외부 사진 ' + sign + '장은 글마다 맨 앞에 한 장씩 들어갑니다.'
                : '<b>간판·외부 사진이 아직 없습니다.</b> 글의 첫 사진은 간판이 좋습니다.')
        + tail
        + '<div class="row" style="margin-top:10px">'
        + '<button class="btn btn-p btn-s" id="picTagSave">꼬리표 저장</button>'
        + '<span class="mono">종류만 달아도 됩니다. 과목을 비우면 「공통」으로 봅니다</span></div></div>';
    }
    $('picTagSave').onclick = async function () {
      this.disabled = true;
      try {
        var n = await A.rpc('order_set_photo_tags', { p_order: PICORDER.id, p_tags: PICTAGS });
        PICORDER.photo_tags = Object.assign({}, PICTAGS);
        A.toast('사진 ' + n + '장에 꼬리표를 저장했습니다');
        renderOrders();
        if (RV_ORDER && RV_ORDER === PICORDER.id) openAcad(RV_ORDER);   /* 검수 화면도 새로 그립니다 */
      } catch (e) { A.toast('실패: ' + e.message); }
      this.disabled = false;
    };
  }

  /* 사진 전부를 ZIP 하나로 (꼬리표 달 때 눈으로 보려면 받아 놓는 편이 빠릅니다).
     묶는 일 자체는 core.js A.zipDownload 가 합니다 — 블로거 화면에서도 같은 것을 씁니다. */
  async function downloadAllPics() {
    if (!PICS.length) { A.toast('받을 사진이 없습니다'); return; }
    var btn = $('picZip'); btn.disabled = true;
    var nm = (PICORDER && PICORDER.academy_name) || '사진';
    var items = PICS.map(function (x, i) {
      var tag = PICTAGS[x.path] || {};
      /* 꼬리표를 달아 두셨으면 파일 이름에 넣어 드립니다 — 폴더에서 바로 구분됩니다 */
      var pre = ('00' + (i + 1)).slice(-3)
        + (tag.x ? '_쓰지않음' : '')
        + (tag.t ? '_' + tag.t : '') + (tag.s && tag.s !== '공통' ? '_' + tag.s : '');
      return { url: x.url, rotate: tag.r || 0,
               name: nm + '/' + pre + '_' + x.path.split('/').pop() };
    });
    try {
      var n = await A.zipDownload(items, nm + ' 사진 ' + items.length + '장.zip', function (i, t) {
        btn.textContent = '받는 중… ' + i + '/' + t;
      });
      A.toast(n + '장을 ZIP 으로 받았습니다');
    } catch (e) { A.toast('실패: ' + e.message); }
    btn.innerHTML = '<i class="ic i-download"></i> 전부 받기 (ZIP)'; btn.disabled = false;
  }
  if ($('picZip')) $('picZip').onclick = downloadAllPics;
  if ($('picTagMode')) $('picTagMode').onclick = function () {
    PICTAG_ON = !PICTAG_ON;
    this.classList.toggle('btn-a', PICTAG_ON);
    applyTagMode(); paintTagBar();
  };
  /* 교육 화면의 공동체 고르개 — 세 곳(낸 내용·누가 어디까지·참석 체크)이 같은 값을 씁니다 */
  document.addEventListener('change', function (e) {
    if (e.target && /^eduComm/.test(e.target.id || '')) {
      EDU_COMM = e.target.value || '';
      renderEdu();
      if (ATT_OPEN) attBox(ATT_OPEN);
      return;
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset && (t.dataset.ptk || t.dataset.pts || t.dataset.ptx)) {
      var path = t.dataset.ptk || t.dataset.pts || t.dataset.ptx;
      var cur = PICTAGS[path] || {};
      if (t.dataset.ptk) cur.t = t.value || undefined;
      else if (t.dataset.pts) cur.s = t.value || undefined;
      else {
        cur.x = t.checked ? true : undefined;
        var lb = t.closest('label'); if (lb) lb.classList.toggle('on', t.checked);
      }
      if (!cur.t && !cur.s && !cur.r && !cur.x) delete PICTAGS[path]; else PICTAGS[path] = cur;
      paintTagBar();
    }
  });
  /* ↻ 누를 때마다 90도씩. 저장을 눌러야 실제로 반영됩니다 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ptrot]'); if (!b) return;
    e.preventDefault();
    var path = b.dataset.ptrot, cur = PICTAGS[path] || {};
    cur.r = (((cur.r || 0) + 90) % 360) || undefined;
    if (!cur.t && !cur.s && !cur.r && !cur.x) delete PICTAGS[path]; else PICTAGS[path] = cur;
    b.innerHTML = '<i class="ic i-rotate-cw"></i> ' + (cur.r ? cur.r + '°' : '돌리기');
    var cell = document.querySelector('[data-pcell="' + path.replace(/"/g, '\\"') + '"] img');
    if (cell) cell.style.transform = cur.r ? 'rotate(' + cur.r + 'deg)' : '';
    paintTagBar();
  });
  function fld(o, f, label) {
    return '<div><label class="f">' + label + '</label><input class="inp" data-of="' + f
      + '" data-oid="' + o.id + '" value="' + esc((o[f] || []).join(', ')) + '"></div>';
  }

  /* ═══ 4 키워드 ═══ */
  function splitv(id) {
    return ($(id).value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  /* 이 주문에 키워드를 이미 만들었는지 — 만든 편수·맡긴 편수·올린 편수 */
  function kwMade(oid) {
    var mine = POSTS.filter(function (p) { return p.order_id === oid; });
    return {
      made: mine.length,
      idle: mine.filter(function (p) { return p.status === 'pending' && !p.blogger_id; }).length,
      given: mine.filter(function (p) { return p.blogger_id; }).length,
      up: mine.filter(function (p) {
        return ['published', 'verified', 'paid'].indexOf(p.status) >= 0;
      }).length
    };
  }

  /* 「이미 만들었습니다」를 주문을 고르는 순간 크게 알려줍니다.
     여기서 안 보여주면 또 만들고, 5번에서 「맡길 글 있음」으로 뜨니까
     그대로 또 나눠주게 됩니다. */
  function kwMadeBox() {
    var box = $('kwMade'); if (!box) return;
    var o = A.ORDERS.filter(function (x) { return x.id === $('kwOrder').value; })[0];
    if (!o) { box.innerHTML = ''; return; }
    var s = kwMade(o.id);
    /* 🔴 연습 주문은 끝나지 않는 주문입니다 (2026-10-27).
       편수를 넘기는 것이 정상이므로 「더 만드시겠습니까」로 겁주지 않고,
       지금 상황만 알려 줍니다. 다만 「안 맡긴 글」은 집어 줍니다 —
       그걸 두고 또 만들면 나눠줄 글만 쌓입니다. */
    if (o.is_practice) {
      box.innerHTML = '<div class="msg ok" style="margin:0 0 12px">'
        + '연습 주문입니다. 편수를 맞추지 않아도 되고 마감도 보지 않습니다. '
        + '필요할 때마다 더 만드세요.'
        + (s.made ? '<br>지금까지 ' + s.made + '편 만들었고 맡긴 글은 ' + s.given
            + '편, 올라간 글은 ' + s.up + '편입니다.' : '')
        + (s.idle ? '<br><b>아직 안 맡긴 글이 ' + s.idle + '편 있습니다.</b> '
            + '먼저 나눠주시는 것이 좋습니다. '
            + '<button class="link" data-goassign="' + o.id + '">5번으로 가기 →</button>' : '')
        + '</div>';
      return;
    }
    if (!s.made) {
      box.innerHTML = '<div class="msg ok" style="margin:0 0 12px">'
        + '<b>이 업체는 아직 키워드를 안 만들었습니다.</b> 이번이 처음이니 그대로 만드시면 됩니다.</div>';
      return;
    }
    var done = s.up >= s.made && s.made > 0;
    box.innerHTML = '<div class="msg ' + (done ? 'err' : 'warn') + '" style="margin:0 0 12px">'
      + '<b><i class="ic i-triangle-alert"></i> 이 업체는 이미 키워드를 ' + s.made + '편 만들었습니다.</b> '
      + '(주문 ' + o.total_qty + '편 · 맡긴 글 ' + s.given + '편 · 올라간 글 ' + s.up + '편'
      + (s.idle ? ' · <b>아직 안 맡긴 글 ' + s.idle + '편</b>' : '') + ')<br>'
      + (done
        ? '<b>이 주문은 이미 다 썼습니다.</b> 여기서 또 만들면 업체가 시킨 것보다 많이 쓰게 됩니다. '
        + '정말 더 만드시겠습니까?'
        : s.idle
          ? '<b>먼저 「5 글 나눠주기」에서 남은 ' + s.idle + '편을 맡기세요.</b> '
          + '여기서 또 만들면 같은 업체 글이 두 배로 늘어납니다.'
          : '더 만들면 주문 편수를 넘길 수 있습니다. 정말 더 만드시겠습니까?')
      + ' <button class="link" data-goassign="' + o.id + '">5번으로 가기 →</button></div>';
  }

  /* ⚠️⚠️ 소재에 없는 학년으로 제목을 만들면 「고등 수능영어」인데 내용은 중1 이야기가 됩니다.
     혼공기적학원이 실제로 그랬습니다 — 소재가 거의 다 중등인데 제목은 고등·수능을 팔았습니다.
     **글을 만들기 전에** 여기서 잡아 줍니다. */
  function stageWarn(picked) {
    var oid = $('kwOrder').value;
    var tps = ALLTOPICS.filter(function (t) { return t.order_id === oid; });
    if (!tps.length || !picked.length) return '';

    var have = {};                                  /* 소재가 가진 학년 */
    tps.forEach(function (t) { have[t.stage || '공통'] = (have[t.stage || '공통'] || 0) + 1; });
    var anyStage = !!(have['초'] || have['중'] || have['고']);
    if (!anyStage) return '<div class="note" style="margin-top:10px">'
      + '<b>소재에 학년이 안 적혀 있습니다.</b> [4 키워드 만들기] 화면 아래 학원이 보낸 글감 나누기 칸에서 소재마다 '
      + '초·중·고를 골라 주시면 제목의 학년까지 맞춰 드립니다.</div>';

    /* ⚠️⚠️ 두 번 틀렸던 곳입니다.
       ① 학년만 보면 「고등 소재가 수학뿐인데 고등 영어 제목」이 통과합니다.
       ② 「공통」 과목 소재를 지원으로 세면 그것 **하나가 전부를 통과**시킵니다
          (혼공기적은 공통 소재가 [위치·원스톱] 하나뿐인데 50편을 다 덮어 버렸습니다).
       그래서 **과목이 정확히 같은 소재**만 지원으로 셉니다. */
    function hasTopic(subj, want) {
      return tps.some(function (t) {
        if (subj && t.subject !== subj) return false;
        return !t.stage || t.stage === '공통' || want.indexOf(t.stage) >= 0;
      });
    }
    var bad = {}, nBad = 0;
    picked.forEach(function (p) {
      var w = String(p.kw).split(' ');
      var g = stagesOfGrade(w[1]) || [], sb = stagesOfSubject(w[2]) || [];
      var want = sb.length ? sb : g;
      if (!want.length) return;
      var subj = subjWord(p.subject) || null;
      if (hasTopic(subj, want)) return;
      var k = (subj || '전부') + ' ' + want.join('·') + '등';
      (bad[k] = bad[k] || []).push(p.kw); nBad++;
    });
    var ks = Object.keys(bad);
    if (!ks.length) return '';
    /* 어떤 소재를 갖고 있는지 과목×학년으로 보여 줍니다 */
    var grid = {};
    function stgKo(x) { return !x || x === '공통' ? '학년 무관' : x + '등'; }
    tps.forEach(function (t) {
      var k = (t.subject || '과목 없음') + ' ' + stgKo(t.stage);
      grid[k] = (grid[k] || 0) + 1;
    });
    return '<div class="msg err" style="margin-top:10px">'
      + '<b><i class="ic i-triangle-alert"></i> 지금 있는 소재로는 쓸 수 없는 제목이 ' + nBad + '편 있습니다.</b><br>'
      + '<b>가진 소재</b> — ' + Object.keys(grid).sort().map(function (k) {
          return esc(k) + ' ' + grid[k] + '개';
        }).join(' · ') + '<br>'
      + '<b>맞는 소재가 없는 제목</b><br>'
      + ks.map(function (k) {
          return '· ' + esc(k) + ' 소재가 없는데 그런 제목이 ' + bad[k].length
            + '편입니다. 예) ' + esc(bad[k][0]);
        }).join('<br>')
      + '<br><br>이대로 만들면 <b>제목은 고등인데 내용은 중학생 이야기</b>인 글이 나옵니다. '
      + '업체에 그 소재를 더 받으시거나 <b>지역·학년·과목 칸에서 그것을 빼고</b> 다시 만드세요.<br>'
      + '<span class="mono">공통 소재로 때울 수는 있지만 공통 소재는 몇 개 안 됩니다. '
      + '같은 소재를 여러 번 쓰게 되니 유사문서가 될 위험이 있습니다.</span></div>';
  }

  /* 입금 전이면 글을 만들 수 없습니다 — 다 만들고 나서 알면 늦으니 미리 알려줍니다 */
  function kwPaidCheck() {
    var o = A.ORDERS.filter(function (x) { return x.id === $('kwOrder').value; })[0];
    var box = $('kwPaid'); if (!box) return true;
    if (!o) { box.innerHTML = ''; return true; }
    /* 🔴 연습 주문은 입금을 보지 않습니다 (2026-11-13) */
    if (o.is_practice) {
      box.innerHTML = '<div class="msg ok" style="margin:0 0 12px"><i class="ic i-flask-conical"></i> <b>연습 주문입니다</b> · '
        + '입금 확인 없이 글을 만드실 수 있습니다</div>';
      return true;
    }
    if (o.paid_at) {
      box.innerHTML = '<div class="msg ok" style="margin:0 0 12px">입금 확인됨 ('
        + esc(o.paid_at) + ') · 글을 만드실 수 있습니다</div>';
      return true;
    }
    box.innerHTML = '<div class="msg err" style="margin:0 0 12px">'
      + '<b>아직 입금 확인이 안 된 주문입니다.</b> 키워드는 만들 수 있지만 '
      + '<b>글은 만들 수 없습니다.</b><br>'
      + '「3 주문 · 입금」에서 <b>' + esc(o.academy_name) + '</b> 카드의 [입금 확인]을 먼저 눌러 주세요.'
      + ' <button class="link" data-gopay="' + o.id + '">3번으로 가기 →</button></div>';
    return false;
  }

  $('kwOrder').onchange = function () {
    var o = A.ORDERS.filter(function (x) { return x.id === this.value; }.bind(this))[0];
    if (!o) return;
    $('k1').value = (o.target_regions || []).join(', ');
    $('k2').value = (o.target_subjects || []).join(', ');
    $('k3').value = (o.target_grades || []).join(', ');
    $('k4').value = (o.target_purposes || []).join(', ');
    $('kwN').value = o.total_qty;
    kwPaidCheck();
    kwMadeBox();
  };
  /* ── 말이 안 되는 조합 걸러내기 ──
     네 축을 그냥 곱하면 "영어내신 수학학원", "송림고 예비중" 같은 게 나옵니다.
     학부모가 그렇게 검색하지 않으니 글을 써도 헛일입니다. */
  /* ══ 학교급을 「지금」과 「노리는 곳」 둘로 봅니다 (2026-09-01 다시 짬) ══
     ⚠️⚠️ 예전에는 「예비고=4 · 중등=3」처럼 한 줄로만 보고 **한 칸 차이는 봐줬습니다**.
     그래서 「예비고 중등수학내신」·「예비고 중등국어논술」이 그대로 통과했습니다.
     예비고(중3)는 **고등을 준비하는** 학년인데 **중등** 과목을 파는 제목입니다 —
     학부모는 그렇게 검색하지 않습니다. 제목이 이상하면 글을 안 읽습니다.

     이제 낱말마다 두 가지를 봅니다.
       · now — 지금 다니는 곳     (예비고 = 아직 중학교)
       · aim — 이 말이 노리는 곳  (예비고 = 고등)
     단계는 1 초등 · 2 중등 · 3 고등(수능) 셋뿐입니다. 「예비중」과 「중등」은
     노리는 곳이 같고(2), 「예비고」와 「고등」도 같습니다(3). */
  var STAGE_WORDS = [
    /* [말, 지금, 노리는 곳] — ⚠️ 긴 말부터. '예비중'이 '중등'보다 먼저 잡혀야 합니다 */
    ['예비고', 2, 3], ['예비중', 1, 2],
    ['초등', 1, 1], ['중등', 2, 2], ['고등', 3, 3],
    ['수능', 3, 3], ['재수', 3, 3], ['정시', 3, 3], ['모의고사', 3, 3],
    ['초1', 1, 1], ['초2', 1, 1], ['초3', 1, 1], ['초4', 1, 1], ['초5', 1, 1], ['초6', 1, 1],
    ['중1', 2, 2], ['중2', 2, 2], ['중3', 2, 2],
    ['고1', 3, 3], ['고2', 3, 3], ['고3', 3, 3]
  ];
  function stageOf(text) {
    var t = String(text || '');
    for (var i = 0; i < STAGE_WORDS.length; i++) {
      if (t.indexOf(STAGE_WORDS[i][0]) >= 0)
        return { now: STAGE_WORDS[i][1], aim: STAGE_WORDS[i][2],
                 prep: STAGE_WORDS[i][1] !== STAGE_WORDS[i][2] };
    }
    return { now: 0, aim: 0, prep: false };
  }
  /* 지역 자리에 학교 이름이 오면(안말초·매송중·태원고) 그 학교급 */
  function schoolStage(region) {
    var t = String(region || '').trim();
    if (t.length < 2) return 0;
    if (/초등학교$/.test(t) || t.slice(-1) === '초') return 1;
    if (/중학교$/.test(t)   || t.slice(-1) === '중') return 2;
    if (/고등학교$/.test(t) || t.slice(-1) === '고') return 3;
    return 0;
  }
  var STAGE_KO = { 1: '초등', 2: '중등', 3: '고등' };

  /* 긴 말(a)의 앞이나 끝에 짧은 말(b)이 붙어 있나 — 「중등수학내신」의 끝 「내신」 ○ · 「디카페인」 가운데 「카페」 ✕ */
  function edgeHas(a, b) {
    return a.length >= b.length && (a.slice(0, b.length) === b || a.slice(-b.length) === b);
  }
  function badCombo(region, grade, subject, purpose) {
    var whole = [region, grade, subject, purpose];

    /* ① 같은 말이 두 번 (중등수학내신 + 내신 / 전과목학습코칭 + 학습코칭) */
    for (var i = 0; i < whole.length; i++) {
      for (var j = i + 1; j < whole.length; j++) {
        var x = whole[i], y = whole[j];
        if (!x || !y) continue;
        if (x === y) return '같은 말이 두 번';
        /* 11/20 — 겹침은 한 말이 다른 말의 «앞이나 끝»에 붙어 있을 때만 봅니다.
           예전에는 가운데에 들어 있어도 잡아서 「디카페인 + 카페」(디·카페·인)를 겹침으로 헛짚었습니다
           (블로그-1120-6 · 우리동네커피). 가운데에 든 「수학내신대비 + 내신」 같은 것은 아래 ①-2 가 잡습니다. */
        if (x.length >= 2 && y.length >= 2 && (edgeHas(x, y) || edgeHas(y, x)))
          return '같은 말이 겹침';
      }
    }

    /* ①-2 서로를 품지는 않지만 같은 낱말이 두 번 나오는 것
           (「수능영어」 + 「수능 대비」 → 제목에 수능이 두 번) */
    var DUP = ['수능', '내신', '정시', '재수', '레벨테스트'];
    for (var k = 0; k < DUP.length; k++) {
      var hit = whole.filter(function (t) { return String(t || '').indexOf(DUP[k]) >= 0; });
      if (hit.length >= 2) return '「' + DUP[k] + '」이 두 번';
    }

    var g = stageOf(grade), sb = stageOf(subject), pu = stageOf(purpose);
    var rs = schoolStage(region);

    /* ② 학년이 노리는 곳 ≠ 과목이 노리는 곳
          「예비고 중등수학내신」이 여기서 걸립니다 — 예전에는 통과했습니다 */
    if (g.aim && sb.aim && g.aim !== sb.aim)
      return '학년은 ' + STAGE_KO[g.aim] + '인데 과목은 ' + STAGE_KO[sb.aim];

    /* ③ 학교 이름 vs 학년 — 다니는 학교이거나, 「예비」면 갈 학교까지만
          (안말초 예비중 ○ · 매송중 예비중 ○(갈 학교) · 송림고 예비중 ✕) */
    if (rs && g.now) {
      var ok3 = (rs === g.now) || (g.prep && rs === g.now + 1);
      if (!ok3) return '학교(' + STAGE_KO[rs] + ')와 학년이 안 맞음';
    }

    /* ④ 학교 이름 vs 과목 — 「이매초 수능영어」·「돌마고 중등수학내신」이 걸립니다.
          다니는 학교 것이거나 한 단계 위(곧 배울 것)까지만 봐줍니다. */
    if (rs && sb.aim && (sb.aim < rs || sb.aim > rs + 1))
      return '학교(' + STAGE_KO[rs] + ')와 과목(' + STAGE_KO[sb.aim] + ')이 안 맞음';

    /* ⑤ 목적이 노리는 곳도 학년·과목과 같아야 합니다 (초등 대상인데 '수능 대비') */
    if (pu.aim && ((g.aim && pu.aim !== g.aim) || (sb.aim && pu.aim !== sb.aim)))
      return '목적과 학년이 안 맞음';

    /* ⑥ 과목과 '○○학원' 목적이 서로 다른 과목 (영어내신 + 수학학원) */
    var FIELDS = ['영어', '수학', '국어', '논술', '과학', '사회', '한국사', '코딩',
      '중국어', '일본어', '미술', '음악', '체육'];
    function fieldsIn(t) {
      return FIELDS.filter(function (f) { return String(t || '').indexOf(f) >= 0; });
    }
    var pF = fieldsIn(purpose), sF = fieldsIn(subject);
    if (pF.length && sF.length && !pF.some(function (f) { return sF.indexOf(f) >= 0; }))
      return '과목과 다른 과목 학원';

    /* ⑦ 지역 자리에 학교가 왔는데 목적이 다른 과목 학원인 경우는 그냥 둡니다
          (「영일초 영어학원」은 학부모가 실제로 이렇게 검색합니다) */

    /* ⑧ 수능과 내신을 같이 쓰지 않습니다.
          정시(수능)와 수시(내신)는 **반대 트랙**입니다. 한 제목에 같이 있으면
          무엇을 파는 글인지 알 수 없어 아무도 안 누릅니다.
          예) 「분당 고등 수능영어 내신」 */
    var hasSuneung = whole.some(function (t) {
      return /수능|정시|모의고사/.test(String(t || ''));
    });
    var hasNaesin = whole.some(function (t) { return /내신|수행평가/.test(String(t || '')); });
    if (hasSuneung && hasNaesin) return '수능(정시)과 내신(수시)을 같이 씀';

    /* ⑨ 초등에는 내신이 없습니다 (「초등 … 내신」·「○○초 초등 … 내신」) */
    if ((g.aim === 1 || (!g.aim && rs === 1 && !sb.aim)) && hasNaesin)
      return '초등에는 내신이 없음';

    /* ⑩ 학교 이름을 지역 자리에 쓸 때 학년이 비면 누구에게 파는 글인지 모릅니다 —
          막지는 않습니다. 조합이 확 줄어들기 때문입니다. */
    return null;
  }
  /* 검색어 한 줄(「지역 학년 과목 목적」)을 그대로 넣어 검사합니다 */
  function badKeyword(kw) {
    var w = String(kw || '').trim().replace(/\s+/g, ' ').split(' ');
    if (w.length < 2) return null;
    return badCombo(w[0] || '', w[1] || '', w[2] || '', w.slice(3).join(' ') || '');
  }
  A.badKeyword = badKeyword;

  A.badCombo = badCombo;   /* 화면에서 골라낸 것만 저장할 때도 씁니다 */

  /* ── 검색어 표 그리기 ──────────────────────────────────────────────
     조합으로 만들 때([키워드 만들기])와 손으로 넣을 때([이대로 쓰기])가 같은 표를 씁니다.
     rows = [{ kw, brief, subject }] · 돌려주는 값은 주당 편수입니다.
     🔴 KWDRAFT 를 여기서 갈아 끼웁니다 — [이대로 글 만들기]가 이것을 저장합니다. */
  function kwDraw(rows, weeks) {
    var per = Math.ceil(rows.length / Math.max(1, weeks));
    KWDRAFT = rows.map(function (p, i) {
      return { keyword: p.kw, brief: p.brief || '', subject: p.subject || '',
               week: Math.floor(i / per) + 1 };
    });
    $('kwOut').className = 'tblbox tblscroll';
    $('kwOut').innerHTML = '<table><thead><tr>'
      + '<th style="width:34px"><input type="checkbox" id="kwAll" checked></th>'
      + '<th>#</th><th>주차</th>'
      + '<th>이 글이 노릴 검색어 (제목에 그대로 들어갑니다)</th><th>과목</th><th>다룰 내용</th></tr></thead><tbody>'
      + KWDRAFT.map(function (p, i) {
        return '<tr><td><input type="checkbox" class="kw-pick" value="' + i + '" checked></td>'
          + '<td class="mono">' + (i + 1) + '</td><td class="mono">' + p.week + '주차</td>'
          + '<td><b>' + esc(p.keyword) + '</b></td>'
          + '<td class="mono">' + esc(p.subject || '-') + '</td>'
          + '<td class="mono">' + esc(p.brief || '-') + '</td></tr>';
      }).join('') + '</tbody></table>';
    $('kwAll').onclick = function () {
      var on = this.checked;
      document.querySelectorAll('.kw-pick').forEach(function (c) { c.checked = on; });
    };
    $('kwSave').disabled = false;
    return per;
  }

  /* ── 검색어를 손으로 넣기 (2026-11-07) ──────────────────────────────
     네 칸을 곱해 만드는 방식은 학원을 보고 만든 것이라, 과목도 학년도 없는 주문
     (영화 · 공연 · 행사 같은 것)에는 맞지 않습니다. 그럴 때 줄마다 하나씩 붙여넣습니다.
     🔴 넣은 뒤 하는 일은 조합으로 만들었을 때와 똑같습니다 — 표에서 체크를 풀어 빼고,
        [이대로 글 만들기]를 누르면 저장됩니다. */
  if ($('kwManualGo')) $('kwManualGo').onclick = function () {
    var raw = ($('kwManual').value || '').split('\n');
    var seen = {}, rows = [], dup = 0;
    raw.forEach(function (ln) {
      /* 「검색어 | 다룰 내용」 으로 적으면 뒤쪽이 「다룰 내용」 칸에 들어갑니다 */
      var bar = ln.indexOf('|');
      var kw = (bar >= 0 ? ln.slice(0, bar) : ln).trim();
      var br = bar >= 0 ? ln.slice(bar + 1).trim() : '';
      if (!kw) return;
      if (seen[kw]) { dup++; return; }       /* 같은 검색어가 두 번 들어오면 글이 겹칩니다 */
      seen[kw] = 1;
      rows.push({ kw: kw, brief: br, subject: '' });
    });
    if (!rows.length) { A.toast('검색어를 한 줄에 하나씩 넣어 주세요'); return; }
    var weeks = Math.max(1, Number($('kwW').value) || 4);
    var per = kwDraw(rows, weeks);
    $('kwBal').innerHTML = '';               /* 과목별 개수는 조합으로 만들 때만 뜻이 있습니다 */
    $('kwInfo').innerHTML = '손으로 넣은 검색어 <b>' + rows.length + '개</b>를 '
      + weeks + '주로 나눴습니다 (주당 약 ' + per + '편)'
      + (dup ? ' · <b style="color:var(--bad)">똑같은 줄 ' + dup + '개는 뺐습니다</b>' : '');
    A.toast(rows.length + '개를 넣었습니다' + (dup ? ' (겹친 것 ' + dup + '개 제외)' : ''));
  };

  $('kwGo').onclick = function () {
    var a = splitv('k1'), b = splitv('k2'), c = splitv('k3'), d = splitv('k4');
    if (!a.length || !b.length) { A.toast('지역과 과목은 채워 주세요'); return; }
    var filterOn = $('kwFilter').checked;
    var all = [], dropped = 0;
    a.forEach(function (x) {
      b.forEach(function (y) {
        c.forEach(function (z) {
          d.forEach(function (w) {
            if (filterOn && badCombo(x, z, y, w)) { dropped++; return; }
            /* ⭐ 과목(y)을 같이 실어 보냅니다 — 이게 있어야 소재와 사진이
               제목과 같은 과목으로 갑니다 (서버 posts_generate 가 씁니다) */
            all.push({ kw: x + ' ' + z + ' ' + y + ' ' + w, brief: z + ' · ' + w, subject: y });
          });
        });
      });
    });
    if (!all.length) {
      $('kwInfo').textContent = '쓸 만한 조합이 하나도 없습니다. 걸러내기를 끄고 다시 해보세요.';
      A.toast('쓸 만한 조합이 없습니다'); return;
    }
    var want = Math.max(1, Number($('kwN').value) || 100);
    var weeks = Math.max(1, Number($('kwW').value) || 4);

    /* ⚠️⚠️ 과목을 고르게 뽑습니다 (2026-09-01)
       예전에는 만들어 둔 조합을 처음부터 끝까지 일정한 간격으로만 집었습니다.
       그런데 걸러내기가 **과목마다 다른 개수**를 지웁니다 —
       「중등국어논술」은 목적이 내신·학습코칭 둘뿐이고(영어학원·수학학원은 과목이 달라
       빠집니다) 학년도 예비중·예비고 둘뿐이라, 살아남는 조합이 「전과목학습코칭」의
       1/3밖에 안 됩니다. 간격으로 집으면 그 치우침이 그대로 남습니다.
       실제로 국어 검색어가 거의 안 뽑혔고, 국어 소재를 맡을 제목이 없어
       제목과 내용이 어긋난 글이 나왔습니다. */
    var picked = [], shortOf = [];
    var evenBox = $('kwEven'), even = !evenBox || evenBox.checked;
    if (even) {
      /* ⚠️ 「영어내신」과 「수능영어」는 서버에서 둘 다 **영어** 한 과목이 됩니다
         (posts_generate → blog_subject_of). 소재와 사진도 그 과목으로 붙습니다.
         그래서 균형은 반드시 **정리된 과목**으로 맞춰야 합니다 — 적어 넣은 낱말
         그대로 맞추면 영어 낱말이 둘이라 영어만 두 배가 됩니다. */
      var bySub = {}, subs = [];
      all.forEach(function (p) {
        var k = subjWord(p.subject) || p.subject || '(과목 없음)';
        if (!bySub[k]) { bySub[k] = []; subs.push(k); }
        bySub[k].push(p);
      });
      /* 몇 편씩 가져갈지 한 편씩 돌아가며 정합니다.
         조합이 모자란 과목이 있으면 그만큼 다른 과목이 더 가져갑니다. */
      var quota = {}, left = want, live = subs.slice();
      subs.forEach(function (k) { quota[k] = 0; });
      while (left > 0 && live.length) {
        var before = left;
        for (var qi = 0; qi < live.length && left > 0; qi++) {
          if (quota[live[qi]] >= bySub[live[qi]].length) continue;
          quota[live[qi]]++; left--;
        }
        live = live.filter(function (k) { return quota[k] < bySub[k].length; });
        if (left === before) break;                 /* 더 뽑을 것이 없습니다 */
      }
      var fair = Math.ceil(want / subs.length);
      var take = {};
      subs.forEach(function (k) {
        var pool = bySub[k], n = quota[k], out = [];
        if (!n) out = [];
        else if (n >= pool.length) out = pool.slice();
        else {                                      /* 과목 안에서는 지역·학년·목적이 골고루 */
          var st = pool.length / n;
          for (var i2 = 0; i2 < n; i2++) out.push(pool[Math.floor(i2 * st)]);
        }
        take[k] = out;
        if (pool.length < fair) shortOf.push(k + ' ' + pool.length + '개');
      });
      /* 과목을 번갈아 담습니다 — 글은 이 순서대로 배정되므로 주차마다 과목이 섞입니다 */
      var idx = 0, more = true;
      while (more) {
        more = false;
        for (var si = 0; si < subs.length; si++) {
          if (idx < take[subs[si]].length) { picked.push(take[subs[si]][idx]); more = true; }
        }
        idx++;
      }
    } else if (want >= all.length) picked = all.slice();
    else { var step = all.length / want; for (var i = 0; i < want; i++) picked.push(all[Math.floor(i * step)]); }

    /* 과목별로 몇 편이 됐는지 눈에 보이게 — 안 보여주면 또 모르고 넘어갑니다 */
    (function () {
      var box = $('kwBal'); if (!box) return;
      var cnt = {}, order = [], raw = {};
      picked.forEach(function (p) {
        var k = subjWord(p.subject) || p.subject || '(과목 없음)';
        if (!(k in cnt)) { cnt[k] = 0; raw[k] = {}; order.push(k); }
        cnt[k]++; raw[k][p.subject] = (raw[k][p.subject] || 0) + 1;
      });
      order.sort(function (x, y) { return cnt[y] - cnt[x]; });
      var most = cnt[order[0]] || 0, least = cnt[order[order.length - 1]] || 0;
      var skew = most >= 3 && most >= least * 3;
      box.innerHTML = '<div class="note' + (skew ? ' warn' : '') + '" style="margin-top:10px">'
        + '과목별 편수: '
        + order.map(function (k) {
            var rk = Object.keys(raw[k]);
            return esc(k) + ' <b>' + cnt[k] + '편</b>'
              + (rk.length > 1 || rk[0] !== k
                  ? ' <span class="mono">(' + rk.map(function (r) {
                      return esc(r) + ' ' + raw[k][r];
                    }).join(' + ') + ')</span>' : '');
          }).join(' · ')
        + (shortOf.length
            ? '<br><span class="mono">쓸 만한 조합이 모자란 과목: ' + esc(shortOf.join(' · '))
              + '. 그 과목의 지역·학년·목적을 더 넣으시면 조합이 늘어납니다.</span>' : '')
        + (skew
            ? '<br><b style="color:var(--bad)">한 과목이 다른 과목의 3배가 넘습니다.</b> '
              + '적은 과목의 소재를 맡을 제목이 모자라서 제목과 내용이 어긋난 글이 나올 수 있습니다.'
            : '')
        + '<br><span class="mono">이 개수가 [4 키워드 만들기] 화면 아래 학원이 보낸 글감 나누기 칸의 과목별 소재 개수와 비슷해야 '
        + '제목·내용·사진이 같은 과목으로 갑니다.</span></div>'
        + stageWarn(picked);
    })();

    var per = kwDraw(picked, weeks);
    $('kwInfo').innerHTML = '쓸 만한 조합 ' + all.length + '개 중 <b>' + picked.length
      + '개</b>를 뽑아 ' + weeks + '주로 나눴습니다 (주당 약 ' + per + '편)'
      + (dropped ? ' · <b style="color:var(--bad)">말이 안 되는 조합 ' + dropped + '개는 뺐습니다</b>' : '');
    A.toast(picked.length + '개를 만들었습니다'
      + (dropped ? ' (이상한 것 ' + dropped + '개 제외)' : ''));
  };
  $('kwSave').onclick = async function () {
    var oid = $('kwOrder').value;
    if (!oid || !KWDRAFT.length) { A.toast('주문과 키워드를 확인해 주세요'); return; }
    /* 체크를 푼 것은 빼고 만듭니다 */
    var keep = [];
    document.querySelectorAll('.kw-pick').forEach(function (c) {
      if (c.checked) keep.push(KWDRAFT[Number(c.value)]);
    });
    if (!keep.length) { A.toast('만들 검색어를 하나 이상 체크해 주세요'); return; }
    KWDRAFT = keep;
    if (!kwPaidCheck()) {
      A.toast('입금 확인을 먼저 해 주세요. 위 안내를 봐 주세요.');
      $('kwPaid').scrollIntoView({ block: 'center' });
      return;
    }

    /* 이미 만들어 둔 글이 있으면 — 지우고 새로 할지, 뒤에 더할지 물어봅니다 */
    var exist = POSTS.filter(function (p) {
      return p.order_id === oid && p.status === 'pending' && !p.blogger_id;
    });
    var already = POSTS.filter(function (p) { return p.order_id === oid; }).length;
    var replace = false;
    if (already) {
      var ord = A.ORDERS.filter(function (x) { return x.id === oid; })[0] || {};
      var nm = ord.academy_name || '';
      var st = kwMade(oid);
      if (st.up >= st.made && st.made > 0
        && !confirm('「' + nm + '」은 이미 ' + st.made + '편을 다 써서 올렸습니다.\n\n'
          + '여기서 또 만들면 업체가 주문한 ' + (ord.total_qty || '?') + '편보다 많이 쓰게 됩니다.\n'
          + '정말 더 만드시겠습니까?')) { A.toast('취소했습니다'); return; }
      var ans = window.prompt(
        '「' + nm + '」에는 이미 글이 ' + already + '편 있습니다'
        + (exist.length ? ' (그중 아직 안 맡긴 글 ' + exist.length + '편)' : '') + '.\n\n'
        + '  1 = 뒤에 ' + KWDRAFT.length + '편을 더 만들기\n'
        + (exist.length
          ? '  2 = 아직 안 맡긴 ' + exist.length + '편을 지우고 새로 만들기\n'
          : '')
        + '\n번호를 넣어 주세요 (취소하려면 그냥 닫기)', '1');
      if (ans === null) return;
      ans = String(ans).trim();
      if (ans === '2' && exist.length) replace = true;
      else if (ans !== '1') { A.toast('취소했습니다'); return; }
    }

    this.disabled = true;
    try {
      if (replace) {
        var del = await A.rpc('posts_clear_pending', { p_order: oid });
        A.toast('안 맡긴 글 ' + del + '편을 지웠습니다');
      }
      var n = await A.rpc('posts_generate', { p_order: oid, p_items: KWDRAFT });
      A.toast(n + '편을 만들었습니다');
      await A.loadAdmin(); A.show('assign');
    } catch (e) {
      A.toast('실패: ' + e.message);
      A.msg && kwPaidCheck();
    }
    this.disabled = false;
  };

  /* ── 학원이 보낸 글감을 「소재」로 잘라 글마다 나눠줍니다 ──
     통째로 뿌리면 같은 학원 글끼리 비슷해져 유사문서로 걸립니다. */
  var TOPICS = [];
  function tpFill() {
    var el = $('tpOrder'); if (!el) return;
    var k = el.value;
    el.innerHTML = A.ORDERS.map(function (o) {
      return '<option value="' + o.id + '">' + esc(orderLabel(o)) + '</option>';
    }).join('') || '<option value="">주문이 없습니다</option>';
    if (k) el.value = k;
  }
  async function tpLoad() {
    var oid = $('tpOrder').value; if (!oid) return;
    TOPICS = await A.sel('blog_topics', { eq: { order_id: oid }, order: 'sort' });
    if (!TOPICS.length) TOPICS = [{ title: '', body: '' }];
    tpRender();
    var mine = POSTS.filter(function (p) { return p.order_id === oid; });
    var got = mine.filter(function (p) { return p.topic_id; }).length;
    $('tpInfo').innerHTML = mine.length
      ? '이 주문 글 ' + mine.length + '편 중 <b>' + got + '편</b>에 소재가 붙어 있습니다'
      : '아직 글이 없습니다. 위에서 글을 먼저 만드세요';
  }
  function tpRender() {
    $('tpList').innerHTML = TOPICS.map(function (t, i) {
      return '<div class="tprow"><div class="row" style="margin-bottom:6px">'
        + '<span class="tpn">' + (i + 1) + '</span>'
        + '<input class="inp" data-tpt="' + i + '" placeholder="소재 제목 (예: [영어] 수행평가 감점 케어)" '
        + 'value="' + esc(t.title || '') + '" style="flex:1">'
        /* 과목을 정해 두면 그 과목 사진이 이 소재를 맡은 글에 갑니다 */
        + '<select class="inp" data-tpsub="' + i + '" style="width:auto" title="이 소재의 과목을 고르면 사진을 거기에 맞춰 줍니다">'
        + ['', '공통', '영어', '수학', '국어', '학습코칭'].map(function (s) {
          return '<option value="' + s + '"' + ((t.subject || '') === s ? ' selected' : '') + '>'
            + (s || '과목…') + '</option>';
        }).join('') + '</select>'
        /* ⭐ 학년 — 이게 있어야 「고등 수능영어」 제목에 중1 이야기가 안 붙습니다 */
        + '<select class="inp" data-tpstg="' + i + '" style="width:auto" '
        + 'title="이 소재가 어느 학년 대상인지 고르면 제목의 학년을 거기에 맞춥니다">'
        + [['', '학년…'], ['공통', '학년 무관'], ['초', '초등 대상'],
           ['중', '중등 대상'], ['고', '고등 대상']].map(function (s) {
          return '<option value="' + s[0] + '"' + ((t.stage || '') === s[0] ? ' selected' : '') + '>'
            + s[1] + '</option>';
        }).join('') + '</select>'
        + '<button class="xdel" data-tpdel="' + i + '" title="지우기">×</button></div>'
        + '<textarea class="inp" data-tpb="' + i + '" rows="4" '
        + 'placeholder="블로거가 읽을 내용을 붙여넣으세요">' + esc(t.body || '') + '</textarea>'
        + '<input class="inp" data-tptag="' + i + '" style="margin-top:6px;font-size:12.5px" '
        + 'placeholder="이 소재에만 붙일 태그 (쉼표로 구분 · 안 쓰셔도 됩니다)" '
        + 'value="' + esc((t.tags || []).join(', ')) + '"></div>';
    }).join('');
  }
  function tpCollect() {
    var out = [];
    TOPICS.forEach(function (t, i) {
      var ti = document.querySelector('[data-tpt="' + i + '"]');
      var bo = document.querySelector('[data-tpb="' + i + '"]');
      var su = document.querySelector('[data-tpsub="' + i + '"]');
      var st = document.querySelector('[data-tpstg="' + i + '"]');
      var tg = document.querySelector('[data-tptag="' + i + '"]');
      out.push({ title: ti ? ti.value.trim() : '', body: bo ? bo.value.trim() : '',
                 subject: su ? su.value : (t.subject || ''),
                 /* ⚠️ 안 보내면 서버가 지웁니다 (topics_set 은 지우고 다시 넣습니다) */
                 stage: st ? st.value : (t.stage || ''),
                 tags: tg ? splitTags(tg.value) : (t.tags || []) });
    });
    return out;
  }
  if ($('tpOrder')) {
    $('tpOrder').onchange = tpLoad;
    $('tpAdd').onclick = function () { TOPICS = tpCollect(); TOPICS.push({ title: '', body: '' }); tpRender(); };
    $('tpSave').onclick = async function () {
      var items = tpCollect().filter(function (t) { return t.title && t.body; });
      if (!items.length) { A.toast('제목과 내용을 채운 소재가 하나도 없습니다'); return; }
      this.disabled = true;
      try {
        var n = await A.rpc('topics_set', { p_order: $('tpOrder').value, p_items: items });
        A.toast('소재 ' + n + '개를 저장했습니다'); await tpLoad();
      } catch (e) { A.toast('실패: ' + e.message); }
      this.disabled = false;
    };
    $('tpSpread').onclick = async function () {
      var oid = $('tpOrder').value;
      /* 🔴 소재는 «이미 만들어진 글»에만 붙습니다 (2026-11-07).
         글이 없을 때 눌러도 예전에는 「0편에 소재를 배정했습니다」만 떠서,
         누른 줄 알고 넘어가게 됐습니다. 실제로 20편이 내용 없이 블로거에게
         나갔고, 받은 분들이 「쓸 내용이 없다」고 연락해 오셨습니다.
         글이 없으면 아예 막고, 무엇을 먼저 해야 하는지 알려 드립니다. */
      var mine = POSTS.filter(function (p) { return p.order_id === oid; });
      if (!mine.length) {
        alert('아직 이 주문에 글이 없습니다.\n\n'
          + '소재는 이미 만든 글에만 붙습니다.\n'
          + '위에서 검색어를 넣고 [이대로 글 만들기]를 먼저 눌러 주세요.\n'
          + '글을 만든 뒤에 이 단추를 누르시면 됩니다.');
        return;
      }
      var all = confirm('아직 소재가 없는 글에만 배정할까요?\n\n[확인] 안 붙은 글만\n[취소] 전부 다시 배정');
      this.disabled = true;
      try {
        var n = await A.rpc('topics_spread', { p_order: oid, p_all: !all });
        /* 🔴 0편이면 조용히 넘어가지 않습니다 — 블로거는 내용 없는 글을 받게 됩니다 */
        if (!n) {
          var left = mine.filter(function (p) { return !p.topic_id; }).length;
          alert('소재가 붙은 글이 0편입니다.\n\n'
            + (left
                ? '소재가 없는 글이 아직 ' + left + '편 있는데 하나도 붙지 않았습니다.\n'
                  + '소재의 과목 · 학년이 글의 검색어와 맞는지 봐주세요.'
                : '이 주문의 글에는 이미 소재가 다 붙어 있습니다.\n'
                  + '다시 붙이시려면 [취소](전부 다시 배정)를 고르세요.'));
        } else {
          A.toast(n + '편에 소재를 배정했습니다');
        }
        await A.loadAdmin(); await tpLoad();
      } catch (e) { A.toast('실패: ' + e.message); }
      this.disabled = false;
    };
    /* 학원이 진행현황에서 보낸 전달사항을 그대로 가져옵니다 */
    $('tpLoadNote').onclick = async function () {
      var notes = await A.sel('order_notes', { eq: { order_id: $('tpOrder').value }, order: 'created_at' });
      $('tpNote').innerHTML = notes.length
        ? '<div class="note" style="margin-bottom:12px"><b>학원이 보낸 전달사항이 ' + notes.length + '건 있습니다.</b>'
        + ' 아래에서 필요한 부분을 골라 소재로 잘라 넣으세요.'
        + notes.map(function (n) {
          return '<pre class="tpnote">' + esc(n.body) + '</pre>';
        }).join('') + '</div>'
        : '<div class="note" style="margin-bottom:12px">이 학원이 보낸 전달사항이 없습니다.</div>';
    };
  }
  document.addEventListener('click', function (e) {
    var d = e.target.closest('[data-tpdel]');
    if (d) { TOPICS = tpCollect(); TOPICS.splice(Number(d.dataset.tpdel), 1);
      if (!TOPICS.length) TOPICS = [{ title: '', body: '' }]; tpRender(); }
  });

  /* ── 글에 같이 나가는 규칙 — 광고 표시 문구 · 하루 편수 ──
     둘 다 settings key='blog' 한 줄에 들어갑니다 (ad_lines · form.daily_limit). */
  function renderRules() {
    if (!$('adLines') || !A.IS_ADMIN) return;
    $('adLines').value = (A.AD_LINES || []).join('\n');
    var f = A.FORM || {};
    $('dailyLimit').value = String(f.daily_limit || 1);
    $('sameAcad').checked = f.same_academy_daily !== 0;
    $('acadMonth').value = String(f.same_academy_month || 3);
    $('practicePosts').value = String(f.practice_posts || 2);
    /* ⚠️ 값이 없으면 「요구함」이 기본입니다 (서버 blog_require_t1() 과 같은 규칙) */
    if ($('reqT1')) $('reqT1').checked = f.require_t1 !== false;
    var cap = Number(A.MONTH_CAP) || 30;
    $('monthCap').value = String(cap);
    $('capNow').textContent = String(cap);
    /* 안내문의 「같은 업체 글 한 달 N편」도 설정값으로 — 월 상한보다 이것이 먼저 걸립니다 */
    if ($('acadMonthNow')) $('acadMonthNow').textContent = String(f.same_academy_month || 3);
    if ($('acadMonthNow2')) $('acadMonthNow2').textContent = String(f.same_academy_month || 3);
  }
  if ($('ruleSave')) $('ruleSave').onclick = async function () {
    var lines = $('adLines').value.split('\n')
      .map(function (s) { return s.trim(); }).filter(Boolean);
    if (!lines.length) { A.toast('광고 표시 문구는 최소 하나는 있어야 합니다'); return; }
    this.disabled = true;
    var cur = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
    var v = (cur.data && cur.data.value) || {};
    v.ad_lines = lines;
    v.form = Object.assign({}, v.form, {
      daily_limit: Number($('dailyLimit').value) || 1,
      same_academy_daily: $('sameAcad').checked ? 1 : 0,
      /* 같은 학원 글을 한 사람에게 한 달에 몇 편까지 — posts_auto_assign 이 읽습니다 */
      same_academy_month: Math.max(1, Number($('acadMonth').value) || 3),
      /* 교육 뒤 연습으로 올릴 글 편수 — needsPractice() 가 읽습니다 */
      practice_posts: Math.max(1, Number($('practicePosts').value) || 2),
      /* 1차 줌을 배정 조건으로 볼지 — 서버 blog_require_t1() 이 같은 값을 읽습니다 */
      require_t1: $('reqT1') ? !!$('reqT1').checked : true
    });
    /* 월 상한은 posts_auto_assign 이 settings.month_cap 을 직접 읽습니다 (form 안이 아닙니다) */
    v.month_cap = Math.max(1, Number($('monthCap').value) || 30);
    var r = await A.sb.from('settings').update({ value: v }).eq('key', 'blog').select();
    this.disabled = false;
    if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
    A.AD_LINES = lines; A.FORM = v.form; A.MONTH_CAP = v.month_cap;
    A.toast('저장했습니다. 문구 ' + lines.length + '개, 하루 ' + v.form.daily_limit
      + '편, 월 ' + v.month_cap + '편, 1차 줌 '
      + (v.form.require_t1 ? '필요' : '안 봄'));
    renderRules(); renderOrders(); renderAssign();
  };

  /* ── 태그 정하기 ──
     예전엔 작성 폼에 「태그 7~10개」라고만 적혀 있어서 블로거가 알아서 달았습니다.
     그러면 학원이 강조하는 말이 태그에서 빠지고, 50편이 같은 태그를 달 위험도 있습니다.
     여기서 정해 두면 글마다 조합을 달리해 내려갑니다 (규칙은 core.js A.tagsFor). */
  function tgFill() {
    var el = $('tgOrder'); if (!el) return;
    var k = el.value;
    el.innerHTML = A.ORDERS.map(function (o) {
      return '<option value="' + o.id + '">' + esc(orderLabel(o)) + '</option>';
    }).join('') || '<option value="">주문이 없습니다</option>';
    if (k) el.value = k;
  }
  function tgOrderNow() {
    var id = $('tgOrder') && $('tgOrder').value;
    return A.ORDERS.filter(function (o) { return o.id === id; })[0] || null;
  }
  function splitTags(v) {
    return String(v || '').split(/[,\n]/)
      .map(function (t) { return t.trim().replace(/^#+/, ''); })
      .filter(Boolean);
  }
  function tgLoad() {
    var o = tgOrderNow(); if (!o) return;
    var t = o.tags || {};
    $('tgFixed').value = (t.fixed || []).join(', ');
    $('tgPool').value = (t.pool || []).join(', ');
    tgPreview();
  }
  /* 이대로 저장하면 글 1·2·3번에 무엇이 붙는지 바로 보여줍니다 */
  function tgPreview() {
    var o = tgOrderNow(); if (!o || !$('tgPrev')) return;
    var cfg = { fixed: splitTags($('tgFixed').value), pool: splitTags($('tgPool').value) };
    var mine = POSTS.filter(function (p) { return p.order_id === o.id; }).slice(0, 3);
    if (!mine.length) {
      mine = [1, 2, 3].map(function (n) { return { seq: n, keyword: '(검색어 예시 ' + n + ')' }; });
    }
    $('tgInfo').textContent = '고정 ' + cfg.fixed.length + '개 · 돌려쓰기 ' + cfg.pool.length + '개';
    $('tgPrev').innerHTML = '<div class="sec">이렇게 나갑니다</div>'
      + mine.map(function (p) {
        var tg = A.tagsFor({
          tags: cfg, keyword: p.keyword, seq: p.seq,
          topic_tags: topicTagsOf(p)
        });
        return '<div class="obit" style="padding:10px 12px"><b style="font-size:12.5px">'
          + esc(p.keyword || '') + '</b><div class="tagline">'
          + tg.map(function (x) { return '<span>#' + esc(x) + '</span>'; }).join('') + '</div></div>';
      }).join('')
      + '<div class="mono" style="margin-top:6px">앞쪽 고정 태그는 모든 글에 같이 가고 '
      + '뒤쪽은 글마다 다르게 뽑힙니다.</div>';
  }
  function topicTagsOf(p) {
    var t = ALLTOPICS.filter(function (x) { return x.id === p.topic_id; })[0];
    return (t && t.tags) || [];
  }
  /* 주문에 이미 들어 있는 글감(지역·과목·학년·목적)에서 태그 후보를 만들어 줍니다.
     ⚠️ 조합을 그냥 곱하면 「안말초 수능영어」처럼 말이 안 되는 것이 쏟아집니다.
     키워드 만들 때 쓰는 badCombo() 를 그대로 재사용해 걸러 냅니다. */
  function tgSuggest() {
    var o = tgOrderNow(); if (!o) { A.toast('주문을 먼저 고르세요'); return; }
    var reg = o.target_regions || [], sub = o.target_subjects || [];
    var gra = o.target_grades || [], pur = o.target_purposes || [];

    /* 학교 이름은 그 자체로 좋은 태그이고, 동네 이름은 조합에 씁니다 */
    var school = reg.filter(function (r) { return /(초|중|고)$/.test(r); });
    var area = reg.filter(function (r) { return school.indexOf(r) < 0; });

    var fixed = [o.academy_name].concat(area.slice(0, 2).map(function (r) { return r + '학원'; }));
    var pool = [];
    area.forEach(function (r) {
      sub.forEach(function (x) { if (!badCombo(r, '', x, '')) pool.push(r + x); });
      gra.forEach(function (g) { if (!badCombo(r, g, '', '')) pool.push(r + g + '학원'); });
      pool.push(r + '학원추천');
    });
    sub.forEach(function (x) {
      gra.forEach(function (g) { if (!badCombo('', g, x, '')) pool.push(g + x); });
      pur.forEach(function (u) { if (!badCombo('', '', x, u)) pool.push(x + u); });
    });
    school.forEach(function (sc) { pool.push(sc + '학원'); pool.push(sc + '내신'); });

    var seen = {}, out = [];
    fixed.forEach(function (t) { seen[String(t).replace(/\s+/g, '')] = 1; });
    pool.concat(sub, school).forEach(function (t) {
      t = String(t || '').replace(/\s+/g, '');
      if (t && !seen[t]) { seen[t] = 1; out.push(t); }
    });
    $('tgFixed').value = fixed.filter(Boolean).join(', ');
    $('tgPool').value = out.join(', ');
    tgPreview();
    A.toast('글감에서 ' + out.length + '개를 뽑았습니다. 이상한 건 지우세요');
  }
  if ($('tgOrder')) {
    $('tgOrder').onchange = tgLoad;
    $('tgFixed').oninput = tgPreview;
    $('tgPool').oninput = tgPreview;
    $('tgSuggest').onclick = tgSuggest;
    $('tgSave').onclick = async function () {
      var o = tgOrderNow(); if (!o) return;
      var body = { fixed: splitTags($('tgFixed').value), pool: splitTags($('tgPool').value) };
      if (!body.fixed.length && !body.pool.length) { A.toast('태그를 하나라도 넣어 주세요'); return; }
      this.disabled = true;
      try {
        var n = await A.rpc('order_set_tags', { p_order: o.id, p_tags: body });
        o.tags = body;
        A.toast('태그 ' + n + '개를 저장했습니다');
        renderOrders();
      } catch (e) { A.toast('실패: ' + e.message); }
      this.disabled = false;
    };
  }

  /* ═══════════ 리뷰 4 · 5 · 6 ═══════════ */

  function rvOrders() {
    return A.ORDERS.filter(function (o) { return (o.track || 'blog') === 'review'; });
  }
  function rvFill(id) {
    var el = $(id); if (!el) return;
    var k = el.value;
    el.innerHTML = rvOrders().map(function (o) {
      return '<option value="' + o.id + '">' + esc(orderLabel(o)) + ' (' + o.total_qty + '편)</option>';
    }).join('') || '<option value="">리뷰 주문이 없습니다</option>';
    if (k) el.value = k;
  }
  function rvOrderNow(id) { return rvOrderOf(id); }
  function rvOrderOf(id) {
    var v = $(id) && $(id).value;
    return A.ORDERS.filter(function (o) { return o.id === v; })[0] || null;
  }

  /* Edge Function 이 돌려준 진짜 오류 글을 꺼냅니다.
     supabase-js 는 non-2xx 면 본문을 안 읽고 일반적인 문장만 던지는데,
     우리 함수는 무엇이 잘못됐는지 우리 말로 담아 보냅니다(키 거절·잔액 없음 등). */
  async function fnError(err) {
    try {
      var b = err && err.context && typeof err.context.json === 'function'
        ? await err.context.json() : null;
      if (b && b.error) return b.error;
    } catch (e) { /* 본문이 JSON 이 아니면 그냥 넘어갑니다 */ }
    return (err && err.message) || '불러오지 못했습니다';
  }

  /* ── 4 리뷰 만들기 ── */
  var RMDRAFT = [];
  function rmPaint() {
    var o = rvOrderOf('rmOrder'); if (!$('rmInfo')) return;
    rvPaintPrompt();
    if (!o) { $('rmInfo').innerHTML = A.empty('리뷰 주문이 없습니다.'); return; }
    var specs = RVSPECS.filter(function (x) { return x.order_id === o.id; });
    var made = POSTS.filter(function (x) { return x.order_id === o.id; }).length;
    var want = specs.reduce(function (a, x) { return a + (x.qty || 0); }, 0);
    $('rmInfo').innerHTML = '<div class="note">'
      + esc(orderLabel(o)) + ': 주문 ' + o.total_qty + '편, '
      + '구성 합계 ' + want + '편, <b>지금까지 만든 리뷰 ' + made + '편</b>'
      + (specs.length
        ? '<div class="tagline" style="margin-top:8px">' + specs.map(function (x) {
            return '<span>' + esc(x.category) + ' ' + x.qty + '편</span>';
          }).join('') + '</div>'
        : '<br><b style="color:var(--bad)">3 주문·입금에서 리뷰 구성을 먼저 정해 주세요.</b>')
      + '</div>';
  }
  /* ⭐ 기본 규칙 — Edge Function 의 DEFAULT_RULES 와 **같은 글**이어야 합니다.
     화면에서 고쳐 저장하면 settings.blog.rv_rules 에 들어가고, 그때부터 그걸 보냅니다. */
  var RV_RULES_DEFAULT = [
    '당신은 네이버 플레이스 리뷰를 대신 써 주는 사람입니다.',
    '규칙:',
    '- 리뷰 하나는 2~4문장. 실제 손님이 쓴 것처럼 짧고 구어체로.',
    '- 모든 리뷰의 표현이 서로 겹치면 안 됩니다. 시작하는 말, 문장 구조, 마무리를 전부 다르게.',
    "- '정말', '너무', '진짜' 같은 말을 반복해서 쓰지 마세요.",
    '- 별점·이모지·해시태그·과장된 광고 문구는 넣지 마세요.',
    '- 주어진 정보 안에서만 쓰고, 없는 사실을 지어내지 마세요.',
    '- 형식을 정확히 지키세요. 설명이나 인사말을 앞뒤에 붙이지 마세요.'
  ].join('\n');

  /* ⚠️ 화면에 적힌 글이 곧 보내는 글이어야 합니다.
     예전엔 저장한 값만 봐서, 규칙을 고쳐 놓고 [저장] 없이 만들면 **고친 게 조용히 무시**됐습니다.
     이제 칸에 적힌 것을 먼저 씁니다. [규칙 저장]은 다음에 열어도 남아 있게 하는 용도입니다. */
  function rvRules() {
    var el = $('rvRules'), t = el && (el.value || '').trim();
    if (t) return t;
    return (A.RV_RULES || '').trim() || RV_RULES_DEFAULT;
  }

  var RMLAST = null;   /* 마지막으로 주고받은 것 — [무엇을 주고받았는지 보기] 용 */

  /* 클로드에게 그대로 넘길 수 있게 한 덩어리로 만듭니다 */
  function rmBrief() {
    var o = rvOrderOf('rmOrder'); if (!o) return '';
    var specs = RVSPECS.filter(function (x) { return x.order_id === o.id; });
    var L = [];
    L.push('네이버 리뷰를 만들어 주세요. 아래 형식 그대로 돌려주시면 됩니다.');
    L.push('');
    L.push('■ 업체');
    L.push('- 이름: ' + o.academy_name);
    if (o.region) L.push('- 지역: ' + o.region);
    if (o.map_url) L.push('- 네이버 지도: ' + o.map_url);
    L.push('- 방문 여부: ' + (o.visit_type === 'material' ? '리뷰어가 방문하지 않음' : '리뷰어가 직접 방문·결제'));
    L.push('');
    L.push('■ 만들 리뷰');
    specs.forEach(function (x) {
      L.push('- ' + x.category + ' ' + x.qty + '편'
        + ((x.points || []).length ? ' — ' + x.points.join(', ') : '')
        + (x.note ? ' (' + x.note + ')' : ''));
    });
    L.push('');
    if (o.info_pack) { L.push('■ 업체가 준 정보'); L.push(o.info_pack); L.push(''); }
    L.push('■ 지켜 주세요');
    L.push('- 리뷰 하나에 2~4문장. 네이버 리뷰답게 짧고 구어체로.');
    L.push('- ' + specs.reduce(function (a, x) { return a + (x.qty || 0); }, 0)
      + '편이 서로 표현이 겹치지 않게. 같은 문장·같은 시작말을 쓰지 마세요.');
    L.push('- 세부 항목이 있으면 편마다 하나씩 돌아가며 다루세요.');
    L.push('- 별점·이모지·해시태그는 넣지 마세요.');
    L.push('- 지어내지 마세요. 위에 준 것 안에서만 쓰세요.');
    L.push('');
    L.push('■ 이 형식으로 돌려주세요 (--- 로 나눔)');
    L.push('[갈래] 세부항목');
    L.push('리뷰 본문');
    L.push('---');
    L.push('[갈래] 세부항목');
    L.push('리뷰 본문');
    return L.join('\n');
  }
  /* 붙여넣은 것을 --- 로 잘라 읽습니다. 첫 줄이 [갈래] 세부항목 이면 떼어냅니다 */
  function rmParse(txt) {
    return String(txt || '').split(/^\s*-{3,}\s*$/m).map(function (blk) {
      var lines = blk.replace(/\r/g, '').split('\n');
      while (lines.length && !lines[0].trim()) lines.shift();
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      if (!lines.length) return null;
      var cat = '', pt = '';
      var m = lines[0].match(/^\s*\[([^\]]+)\]\s*(.*)$/);
      if (m) { cat = m[1].trim(); pt = (m[2] || '').trim(); lines.shift(); }
      var body = lines.join('\n').trim();
      if (!body) return null;
      return { category: cat, point: pt, body: body };
    }).filter(Boolean);
  }
  /* ⚙️ 지시문 상자 — ①규칙(고칠 수 있음) ②이번에 보낼 주문 내용(읽기 전용) */
  function rvPaintPrompt() {
    if (!$('rvRules')) return;
    if (document.activeElement !== $('rvRules')) $('rvRules').value = rvRules();
    $('rvBriefPrev').textContent = rmBrief() || '(주문을 고르시면 여기에 보입니다)';
  }
  if ($('rvRulesSave')) $('rvRulesSave').onclick = async function () {
    var t = $('rvRules').value.trim();
    if (!t) { A.toast('규칙이 비었습니다. [기본값으로]를 누르시면 처음 것으로 돌아갑니다'); return; }
    this.disabled = true;
    var cur = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
    var v = (cur.data && cur.data.value) || {};
    v.rv_rules = t;
    var r = await A.sb.from('settings').update({ value: v }).eq('key', 'blog').select();
    this.disabled = false;
    if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
    A.RV_RULES = t;
    A.toast('규칙을 저장했습니다. 다음부터 이 규칙으로 만듭니다');
  };
  if ($('rvRulesReset')) $('rvRulesReset').onclick = function () {
    $('rvRules').value = RV_RULES_DEFAULT;
    A.toast('기본 규칙을 넣었습니다. 쓰시려면 [규칙 저장]을 눌러 주세요');
  };

  /* 🔍 무엇을 주고받았는지 — 추측이 아니라 **함수가 실제로 보낸 글**을 그대로 보여줍니다
     (Edge Function 이 sent 로 되돌려 줍니다). 비용도 여기서 같이 계산합니다. */
  function rvPaintSeen() {
    var box = $('rmSeenBox'); if (!box) return;
    if (!RMLAST) { box.innerHTML = ''; return; }
    var u = RMLAST.usage || {};
    /* Claude Opus 5 = 100만 토큰당 입력 $5 · 출력 $25 */
    var usd = ((u.in || 0) / 1e6) * 5 + ((u.out || 0) / 1e6) * 25;
    box.innerHTML = '<details class="rvseen" style="margin-top:12px">'
      + '<summary style="cursor:pointer;font-size:13px;font-weight:700;color:var(--ink-2)">'
      + '<i class="ic i-search"></i> 방금 무엇을 주고받았는지 보기 <span class="mono">(토큰 '
      + won(u.in || 0) + ' + ' + won(u.out || 0) + ' · 약 ' + usd.toFixed(3) + ' 달러)</span></summary>'
      + '<div class="note" style="margin-top:10px">이건 기록일 뿐입니다. '
      + '아래 내용은 <b>저장되지 않아서</b> 화면을 새로 고치면 사라집니다.</div>'
      + '<div class="sec">① 보낸 규칙</div>'
      + '<pre class="tpnote">' + esc(RMLAST.system || '') + '</pre>'
      + '<div class="sec">② 보낸 주문 내용</div>'
      + '<pre class="tpnote">' + esc(RMLAST.user || '') + '</pre>'
      + '<div class="sec">③ 받은 글</div>'
      + '<pre class="tpnote">' + esc(RMLAST.text || '') + '</pre>'
      + '<div class="note" style="margin-top:12px">'
      + '이번에 쓴 비용은 약 ' + usd.toFixed(3) + ' 달러입니다. '
      + '1달러 1,400원으로 치면 대략 ' + won(Math.round(usd * 1400)) + '원입니다.<br>'
      + '<b>모델</b> ' + esc(RMLAST.model || '-') + ' · <b>생각 깊이</b> ' + esc(RMLAST.effort || '-')
      + '</div></details>';
  }

  if ($('rmOrder')) {
    $('rmOrder').onchange = rmPaint;
    /* ── 프로그램 안에서 바로 만들기 ──
       ⚠️ API 키를 브라우저에 두면 누구나 열어볼 수 있습니다. 그래서 Supabase Edge Function
       (make-reviews)이 서버에서 대신 부르고, 여기서는 결과 글만 받아 옵니다.
       받은 것은 바로 저장하지 않고 화면에 채워 넣습니다 — 눈으로 보고 저장하시라고. */
    $('rmAuto').onclick = async function () {
      var o = rvOrderNow('rmOrder') || rvOrderOf('rmOrder');
      if (!o) { A.toast('주문을 고르세요'); return; }
      var specs = RVSPECS.filter(function (x) { return x.order_id === o.id; });
      var want = specs.reduce(function (a, x) { return a + (x.qty || 0); }, 0);
      if (!want) { A.toast('3 주문·입금에서 리뷰 구성을 먼저 정해 주세요'); return; }

      this.disabled = true; this.textContent = '만드는 중… (1~2분)';
      var btn = this;
      $('rmMsg').innerHTML = '';
      RMLAST = null; rvPaintSeen();
      try {
        var r = await A.sb.functions.invoke('make-reviews', {
          body: { brief: rmBrief(), count: want, rules: rvRules() }
        });
        /* ⚠️ supabase-js 는 2xx 가 아니면 r.error.message 에 「Edge Function returned a
           non-2xx status code」라는 **쓸모없는 말**만 담습니다. 진짜 이유(키가 거절됐다,
           잔액이 없다…)는 r.error.context 안의 응답 본문에 있습니다. 그걸 꺼내 보여줍니다. */
        if (r.error) throw new Error(await fnError(r.error));
        if (r.data && r.data.error) throw new Error(r.data.error);
        $('rmPaste').value = (r.data && r.data.text) || '';
        /* 함수가 되돌려준 「실제로 보낸 글」을 그대로 붙잡아 둡니다 */
        var sent = (r.data && r.data.sent) || {};
        RMLAST = {
          system: sent.system, user: sent.user, model: sent.model, effort: sent.effort,
          text: r.data.text, usage: r.data.usage
        };
        rvPaintSeen();
        $('rmParse').click();
        A.toast('만들었습니다. 확인하고 [이대로 리뷰 만들기]를 누르세요');
      } catch (e) {
        /* 토스트는 금방 사라지고 길면 잘립니다 — 무엇을 해야 하는지 화면에 남겨 둡니다 */
        $('rmMsg').innerHTML = '<div class="note warn" style="margin-top:12px">'
          + '<b>만들지 못했습니다.</b><br>' + esc(e.message) + '</div>';
        A.toast('실패: ' + e.message.slice(0, 60));
      }
      btn.disabled = false; btn.innerHTML = '<i class="ic i-sparkles"></i> 여기서 바로 만들기';
    };
    $('rmCopy').onclick = function () {
      var t = rmBrief();
      if (!t) { A.toast('주문을 고르세요'); return; }
      navigator.clipboard.writeText(t).then(function () {
        A.toast('복사했습니다. 클로드에게 붙여넣으세요');
      });
    };
    $('rmParse').onclick = function () {
      RMDRAFT = rmParse($('rmPaste').value);
      var by = {};
      RMDRAFT.forEach(function (x) { by[x.category || '(갈래 없음)'] = (by[x.category || '(갈래 없음)'] || 0) + 1; });
      $('rmCount').innerHTML = RMDRAFT.length
        ? '<b>' + RMDRAFT.length + '편</b>을 읽었습니다'
        : '읽어낸 것이 없습니다. --- 로 나눠져 있는지 보세요';
      /* 같은 문장이 섞여 있으면 여기서 잡습니다 */
      var seen = {}, dup = 0;
      RMDRAFT.forEach(function (x) {
        var k = x.body.replace(/\s+/g, '');
        if (seen[k]) dup++; else seen[k] = 1;
      });
      $('rmPrev').innerHTML = RMDRAFT.length
        ? (dup ? '<div class="note warn"><b>똑같은 본문이 ' + dup + '건 있습니다.</b> '
            + '같은 글이 여러 개 올라가면 바로 걸립니다. 다시 받으세요.</div>' : '')
          + '<div class="tagline" style="margin-bottom:10px">'
          + Object.keys(by).map(function (k) { return '<span>' + esc(k) + ' ' + by[k] + '편</span>'; }).join('')
          + '</div>'
          + RMDRAFT.slice(0, 5).map(function (x, i) {
            return '<div class="obit" style="padding:10px 12px">'
              + '<b style="font-size:12.5px">' + (i + 1) + '. [' + esc(x.category || '-') + '] '
              + esc(x.point || '') + '</b>'
              + '<div class="mono" style="margin-top:5px;white-space:pre-wrap">' + esc(x.body) + '</div></div>';
          }).join('')
          + (RMDRAFT.length > 5 ? '<div class="mono">앞의 5편만 보여드립니다.</div>' : '')
        : '';
      $('rmSave').disabled = !RMDRAFT.length;
    };
    $('rmSave').onclick = async function () {
      var o = rvOrderOf('rmOrder'); if (!o || !RMDRAFT.length) return;
      this.disabled = true;
      try {
        var n = await A.rpc('reviews_generate', {
          p_order: o.id, p_items: RMDRAFT, p_replace: $('rmReplace').checked
        });
        A.toast(n + '편을 만들었습니다');
        $('rmPaste').value = ''; $('rmPrev').innerHTML = ''; $('rmCount').textContent = '';
        RMDRAFT = [];
        await A.loadAdmin(); A.show('r-assign');
      } catch (e) { A.toast('실패: ' + e.message); this.disabled = false; }
    };
  }

  /* ── 5 리뷰 나눠주기 ── */
  function renderRvAssign() {
    if (!$('raPosts')) return;
    rvFill('raOrder');
    var o = rvOrderOf('raOrder');
    if (!o) { $('raPosts').innerHTML = A.empty('리뷰 주문이 없습니다.'); $('raPeople').innerHTML = ''; return; }

    if ($('raFrom') && !$('raFrom').value) $('raFrom').value = A.today();
    if ($('raTo') && !$('raTo').value) $('raTo').value = o.deadline || '';

    var mine = POSTS.filter(function (p) { return p.order_id === o.id; });
    var idle = mine.filter(function (p) { return p.status === 'pending'; });
    var timed = mine.filter(function (p) { return p.write_at; });

    $('raInfo').innerHTML = '아직 안 맡긴 리뷰 <b>' + idle.length + '편</b> · 시각이 정해진 것 '
      + timed.length + '편';

    /* 날짜별 편수 미리보기 */
    var by = {};
    timed.forEach(function (p) { var d = String(p.write_at).slice(0, 10); by[d] = (by[d] || 0) + 1; });
    var days = Object.keys(by).sort();
    $('raPrev').innerHTML = days.length
      ? '<div class="sec">날짜별 편수</div><div class="tagline">'
        + days.map(function (d) {
          return '<span' + (by[d] > 5 ? ' style="background:var(--bad-bg);color:var(--bad)"' : '')
            + '>' + d.slice(5) + ' · ' + by[d] + '편</span>';
        }).join('') + '</div>'
      : '';

    /* 같은 사람이 같은 날 이 가게 리뷰를 여러 개 맡았는지 */
    var clash = {};
    mine.filter(function (p) { return p.blogger_id && p.write_at; }).forEach(function (p) {
      var k = p.blogger_id + '|' + String(p.write_at).slice(0, 10);
      clash[k] = (clash[k] || 0) + 1;
    });
    var bad = Object.keys(clash).filter(function (k) { return clash[k] > 1; });
    $('raClash').innerHTML = bad.length
      ? '<div class="note warn" style="margin-bottom:12px"><b>같은 사람이 같은 날 이 가게 리뷰를 '
        + '두 개 이상 맡은 것이 ' + bad.length + '건 있습니다.</b> 한 사람이 하루에 같은 가게 리뷰를 '
        + '여러 개 올리면 바로 티가 납니다.<br>'
        + bad.map(function (k) {
          var pr = k.split('|'), who = A.PEOPLE.filter(function (x) { return x.id === pr[0]; })[0];
          return '· <b>' + esc(who ? who.name : '?') + '</b> 님이 ' + pr[1] + '에 ' + clash[k] + '편';
        }).join('<br>') + '</div>'
      : '';

    $('raPosts').innerHTML = idle.length
      ? '<div class="picklist">' + idle.map(function (p) {
        return '<label class="pickrow"><input type="checkbox" class="pk-rv" value="' + p.id + '">'
          + '<span style="flex:1;min-width:0"><b>' + esc(p.category || '-') + '</b> '
          + '<span class="sub">' + esc(p.keyword || '') + '</span>'
          + '<div class="mono" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'
          + esc((p.body || '').slice(0, 40)) + '</div></span>'
          + '<span class="dday calm">' + (p.write_at ? A.fdt(p.write_at) : '시각 미정') + '</span></label>';
      }).join('') + '</div>'
      : A.empty(mine.length ? '맡길 리뷰가 남아 있지 않습니다.' : '아직 리뷰를 안 만들었습니다. 4번으로 가세요.');

    var rvo = rvOrderOf('raOrder');
    var appr0 = A.PEOPLE.filter(function (p) {
      return p.status === 'approved' && READY.review && READY.review[p.id];
    });
    var appr = appr0.filter(function (p) { return !(rvo && blockOf(rvo.id, p.id)); });
    var rvOut = appr0.filter(function (p) { return rvo && blockOf(rvo.id, p.id); });
    $('raPeople').innerHTML = (rvOut.length ? '<div class="note" style="margin:0 0 10px"><i class="ic i-ban"></i> 이 업체 제외 '
        + rvOut.length + '명 : ' + esc(rvOut.map(function (p) { return p.name; }).join(' · '))
        + ' <span class="mono">(글 나눠주기 화면의 「이 업체 글을 안 받을 사람」에서 고칩니다)</span></div>' : '')
      + (appr.length
      ? '<div class="picklist">' + appr.map(function (p) {
        var n = POSTS.filter(function (x) { return x.blogger_id === p.id && x.status !== 'cancelled'; }).length;
        return '<label class="pickrow"><input type="checkbox" class="pk-rvp" value="' + p.id + '">'
          + '<span style="flex:1"><b>' + esc(p.name) + '</b> '
          + '<span class="sub">' + esc(A.commName(p.community_id)) + '</span></span>'
          + '<span class="mono">누적 ' + n + '</span></label>';
      }).join('') + '</div>'
      : A.empty('리뷰 교육을 마친 사람이 없습니다. 2 리뷰어 교육을 먼저 끝내 주세요.'));
  }
  if ($('raOrder')) {
    $('raOrder').onchange = renderRvAssign;
    $('raGo').onclick = async function () {
      var o = rvOrderOf('raOrder'); if (!o) return;
      if (!$('raTo').value) { A.toast('언제까지 올릴지 정해 주세요'); return; }
      this.disabled = true;
      try {
        var r = await A.rpc('reviews_schedule', {
          p_order: o.id, p_from: $('raFrom').value || null, p_to: $('raTo').value,
          p_h0: Number($('raH0').value) || 11, p_h1: Number($('raH1').value) || 21,
          p_all: $('raAll').checked
        });
        A.toast((r.scheduled || 0) + '편에 시각을 깔았습니다 (하루 약 ' + (r.per_day || 0) + '편)');
        await A.loadAdmin(); renderRvAssign();
      } catch (e) { A.toast('실패: ' + e.message); }
      this.disabled = false;
    };
    $('raAuto').onclick = async function () {
      var ids = pickedRv('pk-rv');
      if (!ids.length) { A.toast('맡길 리뷰를 고르세요'); return; }
      var pool = pickedRv('pk-rvp');
      this.disabled = true;
      try {
        var r = await A.rpc('posts_auto_assign', { p_posts: ids, p_pool: pool.length ? pool : null });
        A.toast((r.assigned || 0) + '편을 나눠줬습니다');
        autoLeftToast(ids.length, r.assigned);
        await A.loadAdmin(); renderRvAssign();
      } catch (e) { A.toast('실패: ' + e.message); }
      this.disabled = false;
    };
    $('raAssign').onclick = async function () {
      var ids = pickedRv('pk-rv'), who = pickedRv('pk-rvp');
      if (!ids.length || !who.length) { A.toast('리뷰와 사람을 고르세요'); return; }
      this.disabled = true;
      try {
        var n = await assignPosts(ids, who);
        if (n !== null) { A.toast(n + '편을 맡겼습니다'); await A.loadAdmin(); renderRvAssign(); }
      } catch (e) { A.toast('실패: ' + e.message); }
      this.disabled = false;
    };
  }
  function pickedRv(cls) {
    return Array.prototype.map.call(document.querySelectorAll('.' + cls + ':checked'),
      function (c) { return c.value; });
  }

  /* ── 6 올라왔는지 확인 ── */
  function renderRvCheck() {
    var box = $('rcList'); if (!box) return;
    var up = POSTS.filter(function (p) {
      var o = A.ORDERS.filter(function (x) { return x.id === p.order_id; })[0];
      /* 🔴 검수자는 맡은 공동체 글만 (2026-11-13) — 서버 post_verify 도 같게 막습니다 */
      return o && (o.track || 'blog') === 'review' && p.status === 'published' && reviewAllowed(p);
    });
    var c = $('cRvCheck');
    if (c) { c.textContent = up.length; c.classList.toggle('hide', !up.length); }

    box.innerHTML = up.length ? up.map(function (p) {
      var o = A.ORDERS.filter(function (x) { return x.id === p.order_id; })[0] || {};
      var who = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0];
      return '<div class="card" style="margin-bottom:12px">'
        + '<div class="row" style="justify-content:space-between"><div>'
        + '<h3 style="font-size:15.5px">' + esc(orderLabel(o)) + ' <span class="chip">'
        + esc(p.category || '-') + '</span></h3>'
        + '<div class="mono" style="margin-top:3px">' + esc(who ? who.name : '?')
        + ' · ' + A.fdt(p.published_at) + ' 올림'
        + (p.memo ? ' · 닉네임 ' + esc(p.memo) : '') + '</div></div>'
        + (o.map_url
          ? '<a class="btn btn-a btn-s" href="' + esc(o.map_url) + '" target="_blank" rel="noopener">'
            + '<i class="ic i-map-pin"></i> 네이버 지도에서 보기 ↗</a>'
          : '<span class="chip c-bad">지도 주소 없음</span>') + '</div>'
        + '<div class="grid g2" style="gap:14px;margin-top:12px">'
        + '<div><label class="f">우리가 준 본문</label>'
        + '<pre class="tpnote" style="margin-top:0">' + esc(p.body || '') + '</pre></div>'
        + '<div><label class="f">리뷰어가 올린 화면</label>'
        + (p.proof_path
          ? '<button class="btn btn-s" data-rvproof="' + esc(p.proof_path) + '"><i class="ic i-image"></i> 캡처 보기</button>'
          : '<div class="note warn" style="margin:0">캡처가 없습니다.</div>') + '</div>'
        + '</div>'
        + '<div class="row" style="margin-top:14px">'
        + '<button class="btn btn-a btn-s" data-rvok="' + p.id + '">올라온 것 확인</button>'
        + '<button class="btn btn-s" data-rvno="' + p.id + '">다시 올려 달라기</button>'
        + '</div></div>';
    }).join('') : A.empty('지금 확인할 리뷰가 없습니다. 리뷰어가 올리면 여기에 뜹니다.');
  }
  A.renderRvCheck = renderRvCheck;

  /* ═══ 5 글 나눠주기 ═══ */
  /* ⭐ 이 사람이 지금 글을 못 받는 **정확한 이유**.
     ⚠️ 예전엔 「검수자·관리자」 한마디로 뭉뚱그렸습니다. 그래서 관리자가 「블로거 병행」을
     켜 놓고도 화면이 그대로 「검수자·관리자」라고 해서, 체크가 안 먹은 줄 알았습니다.
     서버의 blogger_ready(id, track) 와 **같은 순서로** 조건을 따집니다. */
  /* ── 이 업체 제외 (2026-11-24 · 블로그-1124-1) ──
     «업체» = 주문의 share_key 입니다. 같은 업체 이름으로 새 주문이 들어와도 share_key 가 같아 그대로 적용됩니다.
     🔴 서버가 막습니다 — blog_posts 트리거(t_post_company_block) · posts_auto_assign 은 후보에서 뺌.
        여기 화면은 «미리 보여 주기»일 뿐입니다. */
  function orderKey(oid) {
    var o = A.ORDERS.filter(function (x) { return x.id === oid; })[0];
    return o ? (o.share_key || null) : null;
  }
  function liveBlocks(oid) {
    var k = orderKey(oid);
    return k ? BLOCKS.filter(function (b) { return b.share_key === k && !b.removed_at; }) : [];
  }
  function blockOf(oid, bid) {
    return liveBlocks(oid).filter(function (b) { return b.blogger_id === bid; })[0] || null;
  }
  function personName(bid) {
    var p = A.PEOPLE.filter(function (x) { return x.id === bid; })[0];
    return p ? p.name : '?';
  }
  function blockLiveCnt(oid, bid) {
    var k = orderKey(oid);
    return POSTS.filter(function (q) {
      return q.blogger_id === bid && ['assigned', 'writing', 'submitted', 'rework', 'approved'].indexOf(q.status) >= 0
        && orderKey(q.order_id) === k;
    }).length;
  }
  function renderBlockBox(oid) {
    var box = $('asBlock'); if (!box) return;
    var o = A.ORDERS.filter(function (x) { return x.id === oid; })[0];
    if (!o || !o.share_key) { box.innerHTML = ''; return; }
    var live = liveBlocks(oid);
    var gone = BLOCKS.filter(function (b) { return b.share_key === o.share_key && b.removed_at; });
    var cand = A.PEOPLE.filter(function (p) { return p.status === 'approved' && !blockOf(oid, p.id); })
      .sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); });
    var was = box.querySelector('details');
    var open = was ? was.open : false;
    box.innerHTML = '<details class="note" style="margin:0 0 12px"' + (open ? ' open' : '') + '>'
      + '<summary style="cursor:pointer"><b><i class="ic i-ban"></i> 이 업체 글을 안 받을 사람 '
      + live.length + '명</b>'
      + (live.length ? ' <span class="mono">' + esc(live.map(function (b) { return personName(b.blogger_id); }).join(' · ')) + '</span>' : '')
      + '</summary>'
      + '<div class="mono" style="margin:8px 0 10px">「' + esc(o.academy_name) + '」의 다음 주문에도 그대로 적용됩니다. '
      + '여기 넣은 사람은 아래 목록에서 고를 수 없고, 서버도 배정을 막습니다. 이미 맡은 글은 그대로 둡니다.</div>'
      + (live.length ? live.map(function (b) {
          var n = blockLiveCnt(oid, b.blogger_id);
          return '<div class="row" style="gap:8px;padding:6px 0;border-top:1px solid var(--line);flex-wrap:wrap">'
            + '<b>' + esc(personName(b.blogger_id)) + '</b>'
            + (b.source === 'recall' ? ' <span class="chip c-info">회수하며 넣음</span>' : '')
            + (n ? ' <span class="chip c-bad" title="이미 맡은 글은 그대로입니다. 회수할지는 진행 현황에서 정해 주세요">배정된 글 ' + n + '편 있음</span>' : '')
            + '<span class="mono" style="flex:1;min-width:180px">' + esc(b.memo || '메모 없음') + ' · '
            + A.fdate(b.added_at) + (b.added_by ? ' · ' + esc(staffName(b.added_by)) : '') + '</span>'
            + '<button class="btn btn-s" data-unblock="' + b.id + '">다시 주기</button></div>';
        }).join('') : '<div class="mono">아직 아무도 없습니다.</div>')
      + '<div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">'
      + '<select class="inp" id="blkWho" style="width:auto;min-width:160px"><option value="">사람 고르기</option>'
      + cand.map(function (p) {
          return '<option value="' + p.id + '">' + esc(p.name) + ' · ' + esc(A.commName(p.community_id)) + '</option>';
        }).join('') + '</select>'
      + '<input class="inp" id="blkMemo" placeholder="왜 빼는지 (예: 정치 내용이라 안 쓰기로 함)" style="flex:1;min-width:200px">'
      + '<button class="btn btn-s btn-p" id="blkAdd" data-blkorder="' + oid + '">넣기</button></div>'
      + (gone.length ? '<div class="mono" style="margin-top:12px"><b>뺀 기록</b><br>' + gone.map(function (b) {
          return '· ' + esc(personName(b.blogger_id)) + ' — ' + A.fdate(b.added_at) + ' 넣음'
            + (b.memo ? ' (' + esc(b.memo) + ')' : '') + ' → ' + A.fdate(b.removed_at) + ' 뺌'
            + (b.removed_by ? ' · ' + esc(staffName(b.removed_by)) : '')
            + (b.removed_memo ? ' (' + esc(b.removed_memo) + ')' : '');
        }).join('<br>') + '</div>' : '')
      + '</details>';
  }

  function trackOfOrder(oid) {
    var o = A.ORDERS.filter(function (x) { return x.id === oid; })[0];
    return (o && o.track) || 'blog';
  }

  function whyNotReady(p, TK) {
    TK = TK || 'blog';
    if (p.status !== 'approved') return '승인 안 됨';
    if (p.quality === 'low') return '저품질로 표시해 두셨습니다';
    if (blogRoleOf(p.id) && !p.also_blogging) {
      return '검수자·관리자인데 블로거 병행에 체크가 안 돼 있습니다';
    }
    /* 교육 기록을 아직 못 읽었으면 넘겨짚지 않습니다 */
    if (!ALLMATS.length && !ALLSESS.length) return '교육 미완';

    var need = ALLMATS.filter(function (m) { return m.required && (m.track || 'blog') === TK; });
    function gOf(m, st) {
      return ALLPROG.some(function (g) {
        return g.material_id === m.id && g.blogger_id === p.id && g.status === st;
      });
    }
    var done = need.filter(function (m) { return gOf(m, 'approved'); }).length;
    var wait = need.filter(function (m) { return gOf(m, 'submitted'); }).length;

    var t1 = ALLSESS.filter(function (x) {
      return x.kind === 't1' && (x.track || 'blog') === TK;
    }).map(function (x) { return x.id; });
    var came = ATT.some(function (a) {
      return a.blogger_id === p.id && t1.indexOf(a.session_id) >= 0
        && (a.mode === 'live' || (a.mode === 'video' && a.confirmed_at));
    });

    /* 1차 줌을 들은 사람은 「줌 면제」 영상을 안 봐도 됩니다 (서버 blogger_ready 와 같은 규칙) */
    need = need.filter(function (m) { return !(m.skip_if_t1 && came); });
    done = need.filter(function (m) { return gOf(m, 'approved'); }).length;
    wait = need.filter(function (m) { return gOf(m, 'submitted'); }).length;

    /* ⚠️ 1차 줌을 조건에서 빼 두셨으면 여기서도 따지면 안 됩니다 —
       서버는 통과시키는데 화면만 「미참석」이라고 하면 또 헷갈립니다. */
    var needT1 = (A.FORM || {}).require_t1 !== false;
    var miss = [];
    if (needT1 && !t1.length) miss.push('1차 줌 일정이 없습니다');
    else if (needT1 && !came) miss.push('1차 줌 미참석');
    if (done < need.length) {
      miss.push('필수 영상 ' + done + '/' + need.length
        + (wait ? ', ' + wait + '건은 요약을 내서 확인을 기다립니다' : ''));
    }
    return miss.join(' · ') || '알 수 없음';
  }

  /* 이번 달 '배정받은' 편수 — 끝낸 편수가 아니라 «받은 편수»입니다.
     🔴 서버 posts_auto_assign 의 mc 와 «같은 셈법»이어야 합니다 —
        assigned_at 이 그 달(한국 시간)이고 status 가 'cancelled' 가 아닌 글.
        한쪽만 고치면 화면 숫자와 상한 검사가 어긋납니다. */
  function monthGot(bid) {
    var m = A.thisMonth();
    return POSTS.filter(function (x) {
      return x.blogger_id === bid && A.kstMonth(x.assigned_at) === m && x.status !== 'cancelled';
    }).length;
  }

  /* 한 사람이 이번 달 «같은 업체» 글을 몇 편 받았는지 — 업체별로 묶어 가장 많은 것을 봅니다.
     🔴 서버 posts_auto_assign 의 same_academy_month 와 «같은 기준»(주문의 share_key)으로 셉니다.
        혼공기적학원처럼 주문이 둘이어도 share_key 가 하나면 한 업체로 셉니다. */
  function monthAcadMap() {
    var m = A.thisMonth(), okey = {}, by = {};
    (A.ORDERS || []).forEach(function (q) {
      okey[q.id] = { k: q.share_key || q.id, n: q.academy_name || '' };
    });
    (POSTS || []).forEach(function (x) {
      if (!x.blogger_id || x.status === 'cancelled') return;
      if (A.kstMonth(x.assigned_at) !== m) return;
      var oo = okey[x.order_id] || { k: x.order_id || '?', n: '' };
      var b = by[x.blogger_id] || (by[x.blogger_id] = {});
      var c = b[oo.k] || (b[oo.k] = { n: oo.n, c: 0 });
      c.c++;
    });
    return by;
  }

  /* 📊 이번 달 받은 편수 — 몰림을 한눈에 봅니다 (행정 창 2026-10-31 · 이은총 님 확정).
     까닭 — 월 상한이 2026-11-04 에 30 → 150 편으로 늘어납니다. 배정 순서는 그대로 두기로
     했으므로(「많이 원함」을 켠 분이 먼저 뽑힙니다), 몰리는지 사람이 보면서 조절해야 합니다.
     🔑 「받은(배정된) 편수」입니다 — 공동체 [멤버 보기] 의 「끝낸 편수」와는 «다른 숫자»입니다.
        두 숫자를 섞지 않습니다(행정 창 지시).
     🔑 접어 두고 제목에 가장 많은 편수를 적습니다 — 펼치지 않아도 몰림이 보입니다. */
  function renderMonthLoad() {
    var box = $('asLoad'); if (!box) return;
    var cap = Number(A.MONTH_CAP) || 30;
    /* 🔴 몰림을 실제로 만드는 것은 월 상한이 아니라 «같은 업체 한 달 N편»입니다.
       월 상한이 150 이라 「남은 편수」는 늘 넉넉해 보이고 경고가 걸리지 않습니다.
       그래서 경고 기준을 같은 업체 편수로 옮겼습니다 (이은총 님 2026-11-17). */
    var acap = Number((A.FORM || {}).same_academy_month) || 3;
    var amap = monthAcadMap();
    function acadTop(bid) {
      var b = amap[bid] || {}, top = 0, nm = '', kinds = 0;
      Object.keys(b).forEach(function (k) {
        kinds++;
        if (b[k].c > top) { top = b[k].c; nm = b[k].n; }
      });
      return { top: top, name: nm, kinds: kinds };
    }
    var rows = (A.PEOPLE || []).filter(function (p) { return p.status === 'approved'; })
      .map(function (p) { return { p: p, m: monthGot(p.id), a: acadTop(p.id) }; })
      /* 같은 업체가 많이 몰린 사람부터 위로 — 그 다음이 받은 편수입니다 */
      .sort(function (a, b) {
        if (a.a.top !== b.a.top) return b.a.top - a.a.top;
        if (a.m !== b.m) return b.m - a.m;
        if (!!a.p.wants_more !== !!b.p.wants_more) return a.p.wants_more ? -1 : 1;
        return (a.p.name || '').localeCompare(b.p.name || '');
      });
    if (!rows.length) { box.innerHTML = ''; return; }

    var top = rows.reduce(function (t, r) { return r.m > t ? r.m : t; }, 0);
    var acadMax = rows[0].a.top;
    var zero = rows.filter(function (r) { return r.m === 0; }).length;
    var got = rows.length - zero, sum = rows.reduce(function (t, r) { return t + r.m; }, 0);
    var wm = rows.filter(function (r) { return r.p.wants_more; });
    var wmSum = wm.reduce(function (t, r) { return t + r.m; }, 0);
    var wmPct = sum ? Math.round(wmSum * 100 / sum) : 0;
    /* 「많이 원함」을 켠 사람 «비율»보다 받은 «비율»이 훨씬 높을 때만 경고합니다
       (옛 기준은 월 상한의 80% 였는데, 상한이 150 이라 걸리지 않았습니다) */
    var wmWarn = wm.length > 0 && wmPct >= 60 && (wm.length * 100 / rows.length) < wmPct;

    box.innerHTML = '<details class="outbox" style="margin-top:14px"><summary><i class="ic i-chart-column"></i> 이번 달 받은 편수'
      + ': 가장 많은 분 ' + top + '편'
      + ', 같은 업체 최다 ' + acadMax + '편' + (acadMax >= acap ? ' (상한 ' + acap + '편에 닿음)' : '/' + acap + '편')
      + (zero ? ', 아직 0편인 분 ' + zero + '명' : '')
      + '</summary>'
      + '<div class="note">여기 숫자는 <b>배정받은 편수</b>입니다. '
      + '공동체 표의 [멤버 보기]에 나오는 이번 달 N편은 끝낸 편수라서 이 숫자와 다릅니다.<br>'
      + '이 달에 모두 ' + sum + '편이 나갔고 ' + got + '명이 받았습니다. '
      + '한 사람 월 상한은 ' + cap + '편이지만, <b>실제로 먼저 걸리는 것은 같은 업체 글 한 달 '
      + acap + '편</b>입니다. 한 사람이 받을 수 있는 양은 사실 <b>맡을 업체 수 &times; ' + acap + '편</b>입니다.</div>'
      + (wm.length ? '<div class="note' + (wmWarn ? ' warn' : '') + '">'
        + '<i class="ic i-star-fill"></i> 많이 원함을 켠 분 ' + wm.length + '명이 이 달 받은 글 가운데 ' + wmSum + '편'
        + '(' + wmPct + '%)을 받았습니다. '
        + '자동으로 나눠주면 이분들이 먼저 뽑힙니다. 한쪽으로 몰리면 '
        + '[고른 사람에게만 나눠주기]로 다른 분께 돌려 주세요.</div>' : '')
      + '<div class="tblbox tblscroll"><table><thead><tr><th>#</th><th>이름</th><th>공동체</th>'
      + '<th>이번 달 받은 편수</th><th>같은 업체 최다</th></tr></thead><tbody>'
      + rows.map(function (r, i) {
        var a = r.a;
        var col = a.top >= acap ? 'var(--bad)' : (acap > 1 && a.top >= acap - 1) ? 'var(--amber)' : '';
        var cell = a.top
          ? '<b' + (col ? ' style="color:' + col + '"' : '') + '>' + a.top + '편</b>'
            + (a.name ? ' <span style="color:var(--muted)">' + esc(a.name) + '</span>' : '')
            + (a.top >= acap ? ' <span class="chip c-bad">상한</span>' : '')
            + (a.kinds > 1 ? ' <span style="color:var(--muted)">· 업체 ' + a.kinds + '곳</span>' : '')
          : '<span style="color:var(--muted)">—</span>';
        return '<tr><td class="mono">' + (i + 1) + '</td>'
          + '<td><b>' + esc(r.p.name || '') + '</b>'
          + (r.p.wants_more ? ' <span class="chip c-ok"><i class="ic i-star-fill"></i> 많이 원함</span>' : '') + '</td>'
          + '<td class="mono">' + esc(A.commName(r.p.community_id)) + '</td>'
          + '<td><b' + (r.m >= cap ? ' style="color:var(--bad)"' : '') + '>' + r.m + '편</b></td>'
          + '<td>' + cell + '</td></tr>';
      }).join('')
      + '</tbody></table></div></details>';
  }


  function renderAssign() {
    var oid = $('asOrder').value || (A.ORDERS[0] && A.ORDERS[0].id);
    var wk = $('asWeek').value;
    var mine = POSTS.filter(function (p) {
      return p.order_id === oid && p.status === 'pending' && (!wk || String(p.week) === wk);
    });
    var weeks = {};
    POSTS.filter(function (p) { return p.order_id === oid && p.week; }).forEach(function (p) { weeks[p.week] = 1; });
    $('asWeek').innerHTML = '<option value="">전체 주차</option>'
      + Object.keys(weeks).sort(function (a, b) { return a - b; }).map(function (w) {
        return '<option value="' + w + '"' + (wk === w ? ' selected' : '') + '>' + w + '주차</option>';
      }).join('');

    /* 주문 편수보다 많이 만들어졌으면 여기서 잡아야 합니다.
       「맡길 글 있음」만 보고 그냥 나눠주면 학원이 시킨 것보다 많이 쓰게 됩니다. */
    (function () {
      var box = $('asOver'); if (!box) return;
      var o = A.ORDERS.filter(function (x) { return x.id === oid; })[0];
      var made = POSTS.filter(function (p) { return p.order_id === oid; }).length;
      var over = o ? made - o.total_qty : 0;

      /* 지금 나눠주는 글이 얼마짜리인지 — 회원 구분에 따라 지급액이 달라지니 여기서 한 번 더 */
      schPaint();
      renderBlockBox(oid);
      var mb = $('asMember');
      if (mb) mb.innerHTML = !o ? '' : '<div class="note" style="margin:0 0 12px">'
        + memBadge(o) + ' ' + esc(o.academy_name) + ' 주문은 편당 '
        + won(o.sale_price) + '원을 받습니다. '
        + '1단계 블로거가 한 편 쓰면 ' + won(basePay(o)) + '원'
        + (o.is_premium ? '입니다. 파트너 주문은 등급과 상관없이 같은 금액입니다.'
           : ', 단계가 오르면 ' + won(A.payFor(o, 5)) + '원까지 갑니다.')
        + '</div>';

      /* ⭐ 지금 이 주문을 맡을 수 있는 사람이 몇 명인지 — 안 그러면 왜 배정이 안 되는지
         한참 헤매게 됩니다. 못 받는 사람은 이유별로 묶어서 보여 줍니다. */
      (function () {
        var wbox = $('asWho'); if (!wbox) return;
        var TK = trackOfOrder(oid);
        var app = A.PEOPLE.filter(function (x) { return x.status === 'approved'; });
        var ok = app.filter(function (x) { return stat(x.id).ready && !blockOf(oid, x.id); });
        var no = app.filter(function (x) { return !stat(x.id).ready || blockOf(oid, x.id); });
        var by = {};
        no.forEach(function (x) {
          var r = stat(x.id).ready ? '이 업체 제외' : whyNotReady(x, TK);
          (by[r] = by[r] || []).push(x.name);
        });
        var left = POSTS.filter(function (q) {
          return q.order_id === oid && q.status === 'pending';
        }).length;
        var o2 = A.ORDERS.filter(function (x) { return x.id === oid; })[0];
        var dd = o2 && o2.deadline ? A.dday(o2.deadline) : null;

        wbox.innerHTML = '<div class="note' + (ok.length ? '' : ' warn') + '" style="margin:0 0 12px">'
          + '<b>지금 맡을 수 있는 사람 ' + ok.length + '명</b>'
          + (no.length ? ' · 못 받는 사람 ' + no.length + '명' : '')
          + (left ? ' · 안 맡긴 글 <b>' + left + '편</b>' : '')
          + (dd != null ? ' · 마감 ' + (dd < 0 ? '<b style="color:var(--bad)">' + (-dd) + '일 지남</b>'
              : dd === 0 ? '<b style="color:var(--bad)">오늘</b>'
              : '<b' + (dd <= 7 ? ' style="color:var(--bad)"' : '') + '>D-' + dd + '</b>') : '')
          + (ok.length ? '' : '<br><b style="color:var(--bad)">한 사람도 못 받는 상태입니다.</b> '
              + '아래 이유를 풀어 주셔야 글이 나갑니다.')
          + (no.length ? '<div style="margin-top:9px">' + Object.keys(by).map(function (r) {
              return '· ' + esc(r) + ': ' + esc(by[r].join(', '))
                + ' <span class="mono">(' + by[r].length + '명)</span>';
            }).join('<br>')
            + '<div class="mono" style="margin-top:8px">'
            + '필수 영상은 본인이 센터에서 영상을 보고 요약을 낸 뒤 '
            + '[2 블로거 교육]의 [낸 내용 확인하기]에서 통과시켜 주시면 풀립니다. '
            + '<button class="link" data-go="edu">2번으로 가기 →</button></div></div>' : '')
          + '</div>';
      })();

      /* ⚠️ 같은 학원 글이 한 사람에게 하루 두 편 이상 간 경우.
         배정은 후순위로 밀 뿐 막지는 않습니다 — 막으면 글이 안 나가고 마감을 못 맞춥니다.
         사람이 모자라서 생기는 일이므로 여기서 눈에 보이게만 해 둡니다. */
      var clash = {};
      POSTS.filter(function (p) {
        return p.order_id === oid && p.blogger_id && p.publish_on
          && ['cancelled'].indexOf(p.status) < 0;
      }).forEach(function (p) {
        var k = p.blogger_id + '|' + p.publish_on;
        clash[k] = (clash[k] || 0) + 1;
      });
      var bad = Object.keys(clash).filter(function (k) { return clash[k] > 1; });
      var cbox = $('asClash');
      if (cbox) cbox.innerHTML = bad.length
        ? '<div class="note warn" style="margin:0 0 12px"><b>같은 업체 글이 하루에 두 편 이상 간 사람이 '
          + bad.length + '건 있습니다.</b> 맡을 사람이 모자라서 생긴 일입니다. '
          + '한 블로그에 같은 업체 글이 몰리면 서로 검색어를 잡아먹습니다.<br>'
          + bad.map(function (k) {
            var pr = k.split('|'), who = A.PEOPLE.filter(function (x) { return x.id === pr[0]; })[0];
            return '· <b>' + esc(who ? who.name : '?') + '</b> 님이 ' + pr[1] + '에 ' + clash[k] + '편';
          }).join('<br>')
          + '<br><br><b>블로거를 더 모으시거나</b> 발행 기간을 늘려 다시 까시면 풀립니다.</div>'
        : '';

      box.innerHTML = (o && over > 0)
        ? '<div class="msg err" style="margin:0 0 12px">'
        + '<b><i class="ic i-triangle-alert"></i> 주문은 ' + o.total_qty + '편인데 글이 ' + made + '편 만들어져 있습니다 (' + over + '편 초과).</b><br>'
        + '키워드를 두 번 만드신 것 같습니다. 이대로 나눠주면 업체가 시킨 것보다 많이 쓰게 됩니다. '
        + '아래에서 남는 ' + over + '편은 빼고 맡기시거나 [4 키워드 만들기]에서 '
        + '안 맡긴 글을 지우고 새로 만들어 주세요.</div>'
        : '';
    })();

    /* ── 발행 일정 짜기 ──
     ⚠️ 예전 「주차」는 이 화면의 필터일 뿐이었고 아무 힘이 없었습니다.
     마감일은 주차와 무관하게 「배정한 날 + 7일」로 일괄 계산돼서, 50편을 한꺼번에
     배정하면 전부 같은 날 마감이 되고 글이 며칠 안에 다 올라갔습니다.
     이제 글마다 발행 예정일을 깔고, 그날이 되어야 링크를 넣을 수 있습니다(서버에서 막습니다). */
  function schPaint() {
    var oid = $('asOrder') && $('asOrder').value;
    var o = A.ORDERS.filter(function (x) { return x.id === oid; })[0];
    if (!o || !$('schFrom')) return;
    var sFrom = o.started_at ? kstDay(o.started_at) : o.paid_at;
    if (!$('schFrom').value) $('schFrom').value = sFrom && sFrom > A.today() ? sFrom : A.today();
    if (!$('schTo').value) $('schTo').value = o.deadline || '';

    var mine = POSTS.filter(function (p) {
      return p.order_id === oid && ['published','verified','paid','cancelled'].indexOf(p.status) < 0;
    });
    var got = mine.filter(function (p) { return p.publish_on; });
    $('schInfo').innerHTML = mine.length
      ? '아직 안 올라간 글 <b>' + mine.length + '편</b> 중 <b>' + got.length + '편</b>에 날짜가 있습니다'
      : '이 주문에 아직 글이 없습니다';

    /* 어느 날 몇 편이 올라가는지 — 하루에 몰려 있으면 여기서 보입니다 */
    var by = {};
    got.forEach(function (p) { by[p.publish_on] = (by[p.publish_on] || 0) + 1; });
    var days = Object.keys(by).sort();
    $('schPrev').innerHTML = days.length
      ? '<div class="sec">날짜별 편수</div><div class="tagline">'
        + days.map(function (d) {
          return '<span' + (by[d] > 3 ? ' style="background:var(--bad-bg);color:var(--bad)"' : '')
            + '>' + d.slice(5) + ' · ' + by[d] + '편</span>';
        }).join('') + '</div>'
        + '<div class="mono" style="margin-top:6px">하루 4편 이상인 날은 빨갛게 표시했습니다. '
        + '그날 맡을 사람이 그만큼 있어야 합니다.</div>'
      : '';
  }
  if ($('schGo')) $('schGo').onclick = async function () {
    var oid = $('asOrder').value;
    if (!oid) { A.toast('주문을 고르세요'); return; }
    if (!$('schTo').value) { A.toast('언제까지 올릴지 정해 주세요'); return; }
    this.disabled = true;
    try {
      var r = await A.rpc('posts_schedule', {
        p_order: oid, p_from: $('schFrom').value || null,
        p_to: $('schTo').value, p_all: $('schAll').checked
      });
      A.toast((r.scheduled || 0) + '편에 날짜를 깔았습니다 (하루 약 ' + (r.per_day || 0) + '편)');
      /* 맡긴 글이 앞 날짜를 받았다는 것을 알려 줍니다 — 안 알려 주면 왜 순서가 바뀌었는지 모릅니다 */
      if (r.assigned_first) {
        A.toast('이미 맡긴 ' + r.assigned_first + '편이 앞 날짜를 받았습니다'
          + (r.not_assigned ? ' · 아직 안 맡긴 ' + r.not_assigned + '편은 뒤로' : ''));
      }
      await A.loadAdmin(); A.show('assign'); schPaint();
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };

  /* 비어 있을 때 왜 비었는지 알려줍니다 — 그냥 '없습니다'만 뜨면 답답합니다 */
    function whyEmpty() {
      var o = A.ORDERS.filter(function (x) { return x.id === oid; })[0];
      if (!o) return '<div class="empty">먼저 위에서 주문을 골라 주세요.</div>';
      var made = POSTS.filter(function (p) { return p.order_id === oid; }).length;
      if (!made) {
        return '<div class="empty" style="text-align:left;line-height:1.8">'
          + '<b>아직 글이 하나도 안 만들어졌습니다.</b><br>'
          + (o.paid_at || o.is_practice
            ? '[4 키워드 만들기]에서 [키워드 만들기]를 누르고 이어서 <b>[이대로 글 만들기]</b>까지 눌러 주세요. '
              + '두 번째 버튼을 눌러야 글이 생깁니다.<br>'
              + '<button class="link" data-gokw2="' + o.id + '">4번으로 가기 →</button>'
            : '<b style="color:var(--bad)">이 주문은 아직 입금 확인이 안 됐습니다.</b> '
              + '입금 확인 전에는 글이 만들어지지 않습니다.<br>'
              + '[3 주문 · 입금]에서 [입금 확인]을 먼저 누르신 다음 4번에서 글을 만드시면 됩니다.<br>'
              + '<button class="link" data-gopay="' + o.id + '">3번으로 가기 →</button>')
          + '</div>';
      }
      if (wk) return '<div class="empty">이 주차에는 맡길 글이 없습니다. 위에서 「전체 주차」로 바꿔 보세요.</div>';
      return '<div class="empty">이 업체 글은 모두 맡겼습니다. <i class="ic i-thumbs-up"></i></div>';
    }

    $('postList').innerHTML = mine.length ? mine.map(function (p, i) {
      return '<label class="pickrow" draggable="true" data-post="' + p.id + '">'
        + '<span class="grip" title="끌어서 오른쪽 블로거에게 놓으세요">⠿</span>'
        + '<input type="checkbox" class="pk-post" value="' + p.id + '">'
        + '<span><b>' + esc(p.keyword || '(제목 없음)') + '</b></span>'
        + '<span class="sub">#' + p.seq
        + (p.publish_on ? ' · <b style="color:var(--amber)">' + p.publish_on.slice(5) + ' 발행</b>'
                        : p.week ? ' · ' + p.week + '주차' : '') + '</span>'
        + '<button class="xdel" data-delpost="' + p.id + '" title="이 글을 지웁니다"><i class="ic i-x"></i></button></label>';
    }).join('')
      + (mine.length > 1 ? '<div class="row" style="padding:8px 12px">'
        + '<button class="btn btn-s" id="delChecked">체크한 글 지우기</button>'
        + '<span class="mono">잘못 만들어진 검색어를 뺄 때 쓰세요</span></div>' : '')
      : whyEmpty();

    /* 이번 달 '배정받은' 편수 — 아래 📊 표와 «같은 셈법»을 씁니다 (monthGot) */
    var gotThisMonth = monthGot;
    /* 자동 배정과 같은 순서로 보여줍니다 — 위에 있는 사람이 먼저 받습니다 */
    var ppl = A.PEOPLE.filter(function (p) { return p.status === 'approved'; })
      .map(function (p) { return { p: p, s: stat(p.id), m: gotThisMonth(p.id) }; })
      .sort(function (a, b) {
        var ar = a.s.ready && !blockOf(oid, a.p.id), br = b.s.ready && !blockOf(oid, b.p.id);
        if (ar !== br) return ar ? -1 : 1;
        if (!!a.p.wants_more !== !!b.p.wants_more) return a.p.wants_more ? -1 : 1;
        if (a.m !== b.m) return a.m - b.m;
        return (a.p.name || '').localeCompare(b.p.name || '');
      });

    $('peopleList').innerHTML = ppl.length ? ppl.map(function (x) {
      var p = x.p, s = x.s;
      var here = POSTS.filter(function (y) { return y.order_id === oid && y.blogger_id === p.id; }).length;
      var bk = blockOf(oid, p.id);
      if (bk) {
        return '<label class="pickrow" data-pname="' + esc(p.name) + '" style="opacity:.55;cursor:not-allowed" title="' + esc(bk.memo || '') + '"><input type="checkbox" disabled>'
          + '<span><b>' + esc(p.name) + '</b> <span class="chip c-bad"><i class="ic i-ban"></i> 이 업체 제외</span>'
          + ' <span class="mono">' + esc(A.commName(p.community_id)) + '</span></span>'
          + '<span class="sub">' + esc(bk.memo || '위 「이 업체 글을 안 받을 사람」에 있습니다') + '</span></label>';
      }
      if (!s.ready) {
        return '<label class="pickrow" data-pname="' + esc(p.name) + '" style="opacity:.55;cursor:not-allowed"><input type="checkbox" disabled>'
          + '<span><b>' + esc(p.name) + '</b> <span class="mono">' + esc(A.commName(p.community_id)) + '</span></span>'
          + '<span class="sub" style="color:var(--bad)">' + esc(whyNotReady(p, trackOfOrder(oid))) + '</span></label>';
      }
      return '<label class="pickrow drop" data-pname="' + esc(p.name) + '" data-drop="' + p.id + '">'
        + '<input type="checkbox" class="pk-ppl" value="' + p.id + '"' + (needsPractice(p.id) ? ' data-practice="1"' : '') + '>'
        + '<span><b>' + esc(p.name) + '</b>'
        + (p.wants_more ? ' <span class="chip c-ok"><i class="ic i-star-fill"></i> 많이 원함</span>' : '')
        + (needsPractice(p.id) ? ' <span class="chip c-info" title="교육은 끝났고 연습글이 남았습니다">연습 필요 '
          + practiceDone(p.id) + '/' + practiceNeed() + '</span>' : '')
        + ' <span class="mono">' + esc(A.commName(p.community_id))
        + ' · ' + p.level + '단계</span></span>'
        + '<span class="sub">이번 달 <b>' + x.m + '편</b> · 이 업체 ' + here + '편</span></label>';
    }).join('') : '<div class="empty">승인된 블로거가 없습니다.</div>';

    renderMonthLoad();
    $('allPosts').checked = false;
    /* 목록을 새로 그리면(배정을 마침 · 다른 업체를 고름) 체크가 다 비므로 이름 칸도 같이 비웁니다 */
    $('pplFind').value = ''; pplFilter();
    refreshPick();
  }
  /* 이름으로 찾기 (2026-12-29 · 블로그-1229-7) — 줄을 «가리기만» 합니다. 다시 그리면 앞서 체크한 사람이 풀립니다.
     가려진 사람도 체크돼 있으면 배정되므로, 고른 사람 이름은 머리줄에 늘 보여 줍니다(refreshPick) */
  function pplFilter() {
    function k(v) { return String(v || '').replace(/\s+/g, '').toLowerCase(); }
    var q = k($('pplFind').value), rows = document.querySelectorAll('#peopleList .pickrow'), n = 0;
    [].forEach.call(rows, function (r) {
      var on = !q || k(r.dataset.pname).indexOf(q) >= 0;
      r.classList.toggle('hide', !on); if (on) n++;
    });
    $('pplNone').classList.toggle('hide', !q || !!n);
    /* 맨 위 전체 체크는 «지금 보이는 사람» 기준입니다 */
    var see = pplSeen();
    $('allPeople').checked = !!see.length && see.every(function (c) { return c.checked; });
  }
  function pplSeen() {
    return [].slice.call(document.querySelectorAll('#peopleList .pickrow:not(.hide) .pk-ppl'));
  }
  function picked(cls) {
    return [].map.call(document.querySelectorAll('.' + cls + ':checked'), function (c) { return c.value; });
  }
  function refreshPick() {
    var a = picked('pk-post').length, b = picked('pk-ppl').length;
    $('cPosts').textContent = a; $('cPeople').textContent = b;
    /* 고른 사람 이름 — 이름이 똑같은 사람이 있으면 공동체까지 적습니다 */
    var ids = picked('pk-ppl');
    $('pplNames').textContent = !b ? '' : ' · ' + ids.map(function (id) {
      var p = A.PEOPLE.filter(function (x) { return x.id === id; })[0] || {};
      var twin = A.PEOPLE.some(function (x) { return x.id !== id && x.status === 'approved' && x.name === p.name; });
      return (p.name || '') + (twin ? '(' + A.commName(p.community_id) + ')' : '');
    }).join(', ');
    $('doAssign').disabled = !(a && b);
    $('doAuto').disabled = !a;            /* 자동은 사람을 안 골라도 됩니다 */
    $('assignHint').textContent = !a ? '왼쪽에서 글을 고르세요'
      : !b ? '[고르게 자동으로]를 누르시면 ' + a + '편을 알아서 나눠줍니다'
        : a === b ? a + '편을 ' + b + '명에게 한 편씩 줍니다'
          : a > b ? a + '편을 ' + b + '명에게 골고루 나눕니다 (한 명당 최대 ' + Math.ceil(a / b) + '편)'
            : a + '편을 ' + b + '명 중 앞에서 ' + a + '명에게 한 편씩 줍니다';
  }
  /* 끌어서 맡기기 — 체크한 글이 있으면 그것들을, 없으면 끌고 온 글 하나를 맡깁니다 */
  var DRAG = [];
  document.addEventListener('dragstart', function (e) {
    var row = e.target.closest('[data-post]'); if (!row) return;
    var checked = picked('pk-post');
    DRAG = checked.indexOf(row.dataset.post) >= 0 ? checked : [row.dataset.post];
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', DRAG.join(',')); } catch (x) { }
    document.querySelectorAll('.drop').forEach(function (d) { d.classList.add('canhit'); });
  });
  document.addEventListener('dragend', function () {
    document.querySelectorAll('.drop').forEach(function (d) { d.classList.remove('canhit', 'over'); });
  });
  document.addEventListener('dragover', function (e) {
    var d = e.target.closest('.drop'); if (!d || !DRAG.length) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move'; d.classList.add('over');
  });
  document.addEventListener('dragleave', function (e) {
    var d = e.target.closest('.drop'); if (d) d.classList.remove('over');
  });
  document.addEventListener('drop', async function (e) {
    var d = e.target.closest('.drop'); if (!d || !DRAG.length) return;
    e.preventDefault(); d.classList.remove('over');
    var posts = DRAG.slice(); DRAG = [];
    try {
      var n = await assignPosts(posts, [d.dataset.drop]);
      if (n !== null) { A.toast(n + '편을 맡겼습니다'); await A.loadAdmin(); }
    } catch (err) { A.toast('실패: ' + err.message); }
  });

  /* ── 발행 날짜를 안 깔고 나눠주려 할 때 한 번 묻습니다 (2026-11-12) ──
     날짜가 없으면 블로거가 «아무 때나» 올립니다. 그러면 같은 업체 글이 며칠 안에
     몰려 올라가 네이버가 광고 묶음으로 보기 쉽습니다.
     🔴 막지는 않습니다 — 급히 맡겨야 할 때가 있습니다. */
  function noDateStop(postIds) {
    var no = (postIds || []).filter(function (id) {
      var p = POSTS.filter(function (x) { return x.id === id; })[0];
      return p && !p.publish_on;
    });
    if (!no.length) return false;
    return !confirm('발행 날짜가 없는 글이 ' + no.length + '편 있습니다.\n\n'
      + '날짜를 안 깔면 블로거가 아무 때나 올립니다.\n'
      + '같은 업체 글이 며칠 안에 몰려 올라가면 네이버가 광고로 보기 쉽습니다.\n\n'
      + '위 「발행 일정 짜기」를 펼쳐 날짜를 먼저 깔아 주세요.\n'
      + '먼저 나눠주고 날짜를 나중에 깔아도 됩니다. 그때는 맡긴 글이 앞 날짜를 받습니다.\n\n'
      + '그래도 지금 나눠주시겠습니까?');
  }

  /* ── 사진 꼬리표를 안 달고 맡기는 것을 막습니다 (2026-11-09) ──
     꼬리표가 없으면 블로거 화면이 사진을 «글 내용과 상관없이» 나눠 줍니다.
     혼공기적에서 한 글에 8장이 전부 같은 「성적 향상 포스터」로 간 까닭입니다.
     사진이 5장 이하인 주문은 어차피 전부 나가므로 묻지 않습니다.
     🔴 막기만 하고 끝내지 않습니다 — 어디서 달면 되는지까지 적어 줍니다. */
  function photoTagStop(postIds) {
    var oids = {}, bad = [];
    (postIds || []).forEach(function (id) {
      var p = POSTS.filter(function (x) { return x.id === id; })[0];
      if (p && p.order_id) oids[p.order_id] = 1;
    });
    Object.keys(oids).forEach(function (oid) {
      var o = (A.ORDERS || []).filter(function (x) { return x.id === oid; })[0];
      if (!o) return;
      var n = (o.photo_paths || []).length;
      if (n <= 5) return;
      var t = o.photo_tags || {};
      var on = Object.keys(t).filter(function (k) { return t[k] && (t[k].t || t[k].s); }).length;
      if (!on) bad.push((o.academy_name || '이름 없음') + ' 사진 ' + n + '장에 꼬리표 0개');
    });
    if (!bad.length) return false;
    return !confirm('사진에 꼬리표가 하나도 없습니다.\n\n· '
      + bad.join('\n· ')
      + '\n\n이대로 맡기면 사진이 글 내용과 상관없이 나갑니다.\n'
      + '한 글에 비슷한 사진만 몰리고, 여러 글이 같은 사진을 쓰게 됩니다.\n\n'
      + '먼저 「6 검수하기」에서 그 업체를 열고\n'
      + '[사진 보기 · 꼬리표 · 내려받기] 에서 꼬리표를 달아 주세요.\n\n'
      + '그래도 지금 맡기시겠습니까?');
  }

  $('asOrder').onchange = function () { $('asWeek').value = ''; renderAssign(); };
  $('asWeek').onchange = renderAssign;
  $('pplFind').oninput = pplFilter;
  $('doAssign').onclick = async function () {
    if (noDateStop(picked('pk-post'))) return;
    if (photoTagStop(picked('pk-post'))) return;
    this.disabled = true;
    try {
      var n = await assignPosts(picked('pk-post'), picked('pk-ppl'));
      if (n !== null) { A.toast(n + '편을 나눠줬습니다. 마감은 배정일 + 7일입니다'); await A.loadAdmin(); }
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };

  /* 고르게 자동 배정 — 사람을 안 고르면 배정 가능한 사람 전체가 대상 */
  $('doAuto').onclick = async function () {
    var posts = picked('pk-post'), pool = picked('pk-ppl');
    if (!posts.length) { A.toast('나눠줄 글을 고르세요'); return; }
    if (noDateStop(posts)) return;
    if (photoTagStop(posts)) return;
    if (!confirm(posts.length + '편을 고르게 나눠줄까요?\n\n'
      + (pool.length ? '고르신 ' + pool.length + '명 안에서만 나눕니다.'
        : '「많이 쓰고 싶어요」를 켠 사람부터, 이번 달 적게 받은 순으로 나눕니다.'))) return;
    this.disabled = true;
    try {
      var r = await A.rpc('posts_auto_assign', {
        p_posts: posts, p_pool: pool.length ? pool : null
      });
      var who = (r.people || []).map(function (p) {
        return (p.wants ? '★' : '') + p.name + ' ' + p.month + '편';
      }).join(' · ');
      A.toast(r.assigned + '편을 나눠줬습니다');
      autoLeftToast(posts.length, r.assigned);
      if (who) A.toast('이번 달 ' + who);
      await A.loadAdmin();
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };

  /* ═══ 6 검수 ═══ */
  var RV_BY = 'acad';        /* 'acad' 학원별 · 'comm' 공동체별 */

  function commOf(p) {
    var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0];
    return b ? b.community_id : null;
  }
  function isMineComm(cid) { return cid && (A.MY_COMMS || []).indexOf(cid) >= 0; }

  /* ── 검수자는 «맡은 공동체» 글만 봅니다 (이은총 님 2026-11-13) ──
     예전에는 담당 공동체가 「내 담당」 형광펜을 칠하기만 하고 막지는 않았습니다.
     그래서 검수자가 남의 공동체 글도 그대로 통과시킬 수 있었습니다.
     🔴 서버(post_review · post_verify)도 같은 기준으로 막습니다 — 화면만 가리면
        주소를 바꿔 들어오는 길이 남습니다. 둘이 어긋나지 않게 기준을 같게 둡니다. */
  function viewingAsReviewer() {
    /* 미리보기로 검수자 화면을 보는 중이면 그 사람 기준입니다 */
    if (A.PREVIEW_STAFF) {
      var s = (A.BLOGSTAFF || []).filter(function (x) { return x.id === A.PREVIEW_STAFF; })[0];
      return !!s && s.role === 'review';
    }
    return !A.IS_ADMIN;
  }
  function reviewAllowed(p) {
    if (!viewingAsReviewer()) return true;          /* 관리자·최고관리자는 전부 */
    if (!(A.MY_COMMS || []).length) return true;    /* 담당을 아직 안 정했으면 전부 */
    return isMineComm(commOf(p));
  }

  /* ⚠️ 「6 검수하기」는 **블로그 갈래 전용** 화면입니다. 리뷰는 「6 올라왔는지 확인」(r-check)에서
     따로 봅니다. 그런데 여기서 갈래를 안 걸러서 **리뷰가 블로그 검수 화면에도 같이 떴습니다** —
     같은 건이 두 화면에 나와 두 번 손대게 됩니다. */
  function isBlogPost(p) {
    var o = A.ORDERS.filter(function (x) { return x.id === p.order_id; })[0];
    return !o || (o.track || 'blog') === 'blog';
  }

  /* ══ ✏️ 검색어 고치기 ══
     ⚠️ 왜 필요한가 — 소재가 과목을 안 보고 붙던 시절(8/28 이전)에 만들어진 글은
     「제목은 국어인데 내용은 수학」인 채로 원고까지 나왔습니다. 다시 쓰게 하면
     블로거만 억울합니다: 우리가 준 대로 썼고, 글 내용도 학원이 준 진짜 정보입니다.
     제목(검색어)을 내용에 맞춰 바꿔 주면 그 글이 그대로 살아납니다. */
  function topicOf(p) {
    return ALLTOPICS.filter(function (x) { return x.id === p.topic_id; })[0] || null;
  }
  /* 제목의 과목과 내용(소재)의 과목이 어긋났나.
     「공통」 소재는 어느 제목에나 붙어도 되므로 어긋남이 아닙니다. */
  function subjBad(p) {
    var t = topicOf(p);
    if (!t || !t.subject || t.subject === '공통') return null;
    if (!p.subject || p.subject === t.subject) return null;
    return { post: p.subject, topic: t.subject, title: t.title };
  }

  /* ══ 학년(학교급)도 맞아야 합니다 (2026-09-01 추가) ══
     ⚠️⚠️ 8/28 에 **과목만** 맞추고 학년은 아무도 안 봤습니다. 그래서
     「서현역 **고등 수능영어** 영어학원」인데 내용이
     「초등 땐 잘하던 아이가 **중1 첫 시험**에서 무너지는 이유」인 글이 나왔습니다.
     제목·내용·사진 셋이 다 맞아야 합니다.

     ⭐ 「예비X」는 **두 급을 걸칩니다** — 지금은 X-1 이고 X 를 찾아 읽습니다.
        예비중(초6) = 초·중 · 예비고(중3) = 중·고
     ⚠️⚠️ 아래 셋은 서버 `blog_stages_of_grade` · `blog_stages_of_subject` ·
     `blog_stage_mismatch` 와 **같은 규칙**이어야 합니다. 한쪽만 고치면 어긋납니다. */
  function stagesOfGrade(w) {
    w = String(w || '');
    if (!w) return null;
    if (w.indexOf('예비중') >= 0) return ['초', '중'];
    if (w.indexOf('예비고') >= 0) return ['중', '고'];
    if (/고등|고1|고2|고3|수능|정시|재수/.test(w)) return ['고'];
    if (/중등|중1|중2|중3/.test(w))               return ['중'];
    if (/초등|초1|초2|초3|초4|초5|초6/.test(w))   return ['초'];
    return null;
  }
  /* 과목말이 못 박는 급. 「중등○○」은 중등생과 **예비중**이 함께 찾습니다 */
  function stagesOfSubject(w) {
    w = String(w || '');
    if (!w) return null;
    if (/수능|정시|고등/.test(w))    return ['고'];
    if (/중등|중1|중2|중3/.test(w)) return ['초', '중'];
    if (/초등/.test(w))             return ['초'];
    return null;
  }
  function stageBad(kw, stage) {
    if (!stage || stage === '공통') return null;
    var w = String(kw || '').trim().replace(/\s+/g, ' ').split(' ');
    if (w.length < 3) return null;
    var g = stagesOfGrade(w[1]), sb = stagesOfSubject(w[2]);
    /* 조사(는/은)가 낱말마다 달라지므로 「…」 뒤에 바로 붙이지 않습니다 */
    if (sb && sb.indexOf(stage) < 0)
      return '제목(' + w[2] + ')은 ' + sb.join('·') + '등 이야기인데 글 내용은 '
        + stage + '등입니다';
    if (g && g.indexOf(stage) < 0)
      return '제목(' + w[1] + ')은 ' + g.join('·') + '등이 읽는 글인데 글 내용은 '
        + stage + '등입니다';
    return null;
  }
  A.stageBad = stageBad;
  /* 이 글의 제목이 소재와 안 맞으면 왜 안 맞는지 */
  function gradeBad(p) {
    var t = topicOf(p);
    if (!t) return null;
    var why = stageBad(p.keyword, t.stage);
    return why ? { why: why, title: t.title, stage: t.stage } : null;
  }
  function kwLive(p) { return ['published', 'verified', 'paid'].indexOf(p.status) >= 0; }

  /* ⚠️⚠️ 아래 두 함수는 서버 blog_subject_of / blog_subject_from_keyword 와
     **같은 규칙**이어야 합니다. 한쪽만 고치면 화면이 말하는 과목과 실제가 어긋납니다. */
  function subjWord(w) {
    w = String(w || '');
    if (!w) return null;
    if (w.indexOf('코칭') >= 0) return '학습코칭';
    if (w.indexOf('영어') >= 0) return '영어';
    if (w.indexOf('수학') >= 0) return '수학';
    if (w.indexOf('국어') >= 0 || w.indexOf('논술') >= 0 || w.indexOf('문해') >= 0) return '국어';
    return null;
  }
  /* 검색어는 「지역 학년 과목 목적」 순서 → 과목 자리(세 번째)를 먼저 봅니다.
     ⚠️ 검색어 전체에서 낱말을 찾으면 「영어내신 학습코칭」이 학습코칭으로 잡힙니다. */
  function subjOfKw(kw) {
    var w = String(kw || '').trim().replace(/\s+/g, ' ').split(' ');
    var ord = [2, 1, 3, 0];        /* 서버의 3·2·4·1번째 칸을 0부터 센 것 */
    for (var i = 0; i < ord.length; i++) {
      var s = subjWord(w[ord[i]]);
      if (s) return s;
    }
    return null;
  }
  A.subjOfKw = subjOfKw;

  /* 마지막 검색어 변경의 사유 — 「학원 요청 · 유료」 / 「내부 교정」 / 9/13 전 기록은 아무것도 안 붙임 */
  function kwWhyTag(pid) {
    var c = KWCHG.filter(function (x) { return x.post_id === pid; })[0];
    if (!c || !c.reason) return '';
    return ' · ' + esc(c.reason) + (c.charged ? ' <b>(유료)</b>' : '');
  }

  /* 제목 칸에 붙는 것 — 과목 칩 · 고치기 단추 · 바뀐 기록 · 어긋남 경고 */
  function kwCell(p) {
    var bad = subjBad(p);
    return (p.subject ? ' <span class="chip c-off">' + esc(p.subject) + '</span>' : '')
      + (kwLive(p) ? '' : ' <button class="btn btn-s" data-kwedit="' + p.id
          + '" title="이 글의 검색어(제목에 넣을 말)를 고칩니다"><i class="ic i-pencil"></i></button>')
      + (p.keyword_was
          ? '<div class="mono" style="color:var(--wait)">제목 바꿈 · 예전 「'
            + esc(p.keyword_was) + '」' + kwWhyTag(p.id) + '</div>' : '')
      + (bad
          ? '<div class="mono" style="color:var(--bad)"><i class="ic i-triangle-alert"></i> 제목은 <b>' + esc(bad.post)
            + '</b>인데 이 글이 다루는 내용은 <b>' + esc(bad.topic) + '</b>입니다</div>' : '')
      + (function () { var gb = gradeBad(p);
          return gb ? '<div class="mono" style="color:var(--bad)"><i class="ic i-triangle-alert"></i> ' + esc(gb.why) + '</div>' : '';
        })();
  }

  /* 아직 안 올라간 글 중 제목과 내용이 어긋난 것을 검수 첫 화면에 모아 보여줍니다.
     학원별로 들어가 보기 전에는 눈에 안 띄어서 그대로 검수를 통과하기 쉽습니다. */
  function mismatchBox() {
    var box = $('rvMismatch'); if (!box) return;
    var live = POSTS.filter(function (p) {
      return isBlogPost(p) && !kwLive(p) && p.status !== 'cancelled';
    });
    var bad = live.filter(subjBad);
    /* ⚠️ 과목은 맞는데 **학년**이 안 맞는 글 — 「고등 수능영어」인데 내용은 중1 이야기 */
    var grd = live.filter(function (p) { return !subjBad(p) && gradeBad(p); })
                  .map(function (p) { return { p: p, g: gradeBad(p) }; });
    /* ⚠️ 말 조합이 이상한 제목 — 「예비고 중등수학내신」처럼 학년과 과목이 반대인 것.
       제목이 이상하면 아무도 안 누르므로 글을 아무리 잘 써도 헛일입니다. */
    var odd = live.map(function (p) { return { p: p, why: A.badKeyword(p.keyword) }; })
                  .filter(function (x) { return x.why; });
    if (!bad.length && !grd.length && !odd.length) { box.innerHTML = ''; return; }

    function tbl(rows, midHead, mid) {
      return '<div class="tblbox tblscroll" style="margin-top:10px"><table>'
        + '<thead><tr><th>업체</th><th>누가</th><th>지금 제목</th><th>' + midHead + '</th>'
        + '<th>어디까지</th><th></th></tr></thead><tbody>'
        + rows.map(function (r) {
          var p = r.p || r;
          var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0] || {};
          return '<tr><td>' + esc(orderName(p.order_id)) + '</td>'
            + '<td>' + (b.name ? '<b>' + esc(b.name) + '</b>' : '<span class="mono">미배정</span>') + '</td>'
            + '<td>' + esc(p.keyword || '') + '</td>'
            + '<td>' + mid(r) + '</td>'
            + '<td class="mono">' + (A.ST[p.status] ? A.ST[p.status][0] : esc(p.status)) + '</td>'
            + '<td><button class="btn btn-p btn-s" data-kwedit="' + p.id + '"><i class="ic i-pencil"></i> 제목 고치기</button></td>'
            + '</tr>';
        }).join('') + '</tbody></table></div>';
    }

    box.innerHTML =
      (bad.length ? '<div class="msg err" style="margin:0 0 14px">'
        + '<b><i class="ic i-triangle-alert"></i> 제목과 내용이 어긋난 글이 ' + bad.length + '편 있습니다.</b><br>'
        + '제목은 한 과목을 파는데 글 내용은 다른 과목입니다. '
        + '<b>다시 쓰게 하지 마세요.</b> 블로거는 우리가 준 대로 썼습니다. '
        + '아래 <b><i class="ic i-pencil"></i></b> 를 눌러 <b>제목을 내용에 맞게</b> 바꿔 주시면 그 글이 그대로 살아납니다.'
        + tbl(bad, '실제 내용', function (p) {
            var d = subjBad(p);
            return '<span class="chip c-off">' + esc(d.post) + '</span> → '
              + '<span class="chip c-wait">' + esc(d.topic) + '</span> '
              + '<span class="mono">' + esc(d.title || '') + '</span>';
          })
        + '</div>' : '')
      + (grd.length ? '<div class="msg err" style="margin:0 0 14px">'
        + '<b><i class="ic i-triangle-alert"></i> 제목의 학년이 글 내용과 안 맞는 글이 ' + grd.length + '편 있습니다.</b><br>'
        + '과목은 맞는데 누구에게 하는 이야기인지가 다릅니다. 예) 제목은 '
        + '「고등 수능영어」인데 내용은 「중1 첫 시험에서 무너지는 이유」. '
        + '고등학생 학부모가 눌러 들어와서 중학생 이야기를 보면 바로 나갑니다.'
        + tbl(grd, '무엇이 안 맞나', function (r) {
            return '<span style="color:var(--bad)"><b>' + esc(r.g.why) + '</b></span>'
              + '<div class="mono">' + esc(r.g.title || '') + '</div>';
          })
        + '</div>' : '')
      + (odd.length ? '<div class="msg warn" style="margin:0 0 14px">'
        + '<b><i class="ic i-triangle-alert"></i> 제목의 말 조합이 이상한 글이 ' + odd.length + '편 있습니다.</b><br>'
        + '예) 예비고 중등수학내신. 예비고는 고등을 준비하는 중3 학년인데 '
        + '중등 과목을 팝니다. 학부모는 그렇게 검색하지 않습니다. '
        + '<b>제목이 이상하면 글을 아무리 잘 써도 아무도 안 읽습니다.</b>'
        + tbl(odd, '무엇이 이상한가', function (r) {
            return '<span style="color:var(--bad)"><b>' + esc(r.why) + '</b></span>';
          })
        + '</div>' : '');
  }

  /* ── 고치는 창 ──
     ⚠️ 소재(글 내용)는 여기서 안 바꿉니다. 이미 원고를 낸 글의 소재를 바꾸면
     블로거가 쓴 내용과 지시가 어긋납니다. 서버도 pending·assigned 일 때만 소재를
     다시 붙입니다. 이 창이 하는 일은 「제목을 내용에 맞추는 것」 하나입니다. */
  var KW_POST = null;
  function kwFee() { var f = A.KW_FEE || {}; return { admin: Number(f.admin) || 0, blogger: Number(f.blogger) || 0 }; }
  function kwFeeTotal() { return kwFee().admin + kwFee().blogger; }
  function kwReasonPick(r) {
    var m = $('kwModal'); if (!m) return;
    m.dataset.reason = r;
    m.querySelectorAll('[data-kwreason]').forEach(function (b) { b.classList.toggle('on', b.dataset.kwreason === r); });
    var h = $('kwReasonHint'); if (!h) return;
    h.innerHTML = r === '내부 교정'
      ? '우리가 고치는 것이라 <b>무료</b>입니다.'
      : '<span style="color:var(--bad)">학원 요청이라 유료 변경입니다. 한 편에 ' + won(kwFeeTotal()) + '원입니다.</span> '
          + (m.dataset.status === 'pending'
            ? '<b>아직 배정 전인 글도 셉니다(9/16 결정).</b> 블로거 몫은 나중에 이 글을 맡아 올린 블로거에게 갑니다. ' : '')
          + '바꾸기를 누른 분 ' + won(kwFee().admin) + '원 · 이 글을 맡은 블로거 ' + won(kwFee().blogger) + '원으로 정산에 잡힙니다. '
          + '블로거에게 가는 알림에는 요금 이야기가 나가지 않습니다.'
          /* 약관 개정안 제6조의2② — 금액을 먼저 알리고 확인받은 뒤 변경 */
          + '<label style="display:flex;gap:8px;align-items:flex-start;margin-top:10px;color:var(--ink)">'
          + '<input type="checkbox" id="kwOk" style="margin-top:4px"> '
          + '<span><b>고객에게 금액을 먼저 알리고 확인받았습니다.</b> 체크해야 바꿀 수 있습니다.</span></label>';
  }
  function openKwEdit(pid) {
    var p = POSTS.filter(function (x) { return x.id === pid; })[0];
    if (!p) { A.toast('글을 찾을 수 없습니다'); return; }
    if (kwLive(p)) { A.toast('이미 올라간 글은 제목을 바꿀 수 없습니다'); return; }
    KW_POST = pid;
    var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0] || {};
    var t = topicOf(p), bad = subjBad(p);
    var wrote = ['submitted', 'rework', 'approved'].indexOf(p.status) >= 0;

    var m = $('kwModal');
    if (!m) {
      m = document.createElement('div'); m.id = 'kwModal'; m.className = 'ovl hide';
      document.body.appendChild(m);
    }
    m.innerHTML = '<div class="ovlcard" style="max-width:640px;'
      + 'max-height:calc(100vh - 40px);overflow:auto">'
      + '<h3>검색어 고치기</h3>'
      + '<div class="mono" style="margin:4px 0 12px">'
      + esc(orderName(p.order_id)) + ' · ' + (b.name ? esc(b.name) + ' 님' : '아직 안 맡김')
      + ' · ' + esc((A.ST[p.status] || [p.status])[0]) + '</div>'

      + (bad ? '<div class="msg err" style="margin-bottom:12px">'
          + '<b>제목은 ' + esc(bad.post) + '인데 이 글이 다루는 내용은 '
          + esc(bad.topic) + '입니다.</b><br>'
          + '제목을 <b>' + esc(bad.topic) + '</b> 쪽으로 바꾸시면 글이 그대로 살아납니다.'
          + '</div>' : '')

      + '<dl class="kv">'
      + '<dt>지금 제목</dt><dd><b>' + esc(p.keyword || '-') + '</b>'
        + (p.subject ? ' <span class="chip c-off">' + esc(p.subject) + '</span>' : '') + '</dd>'
      + '<dt>이 글이 다룰 내용</dt><dd>'
        + (t ? esc(t.title || '')
             + (t.subject ? ' <span class="chip c-wait">' + esc(t.subject) + '</span>' : '')
             + (t.stage && t.stage !== '공통'
                 ? ' <span class="chip c-wait">' + esc(t.stage) + '등 대상</span>' : '')
           : '<span class="mono">소재가 안 붙어 있습니다</span>') + '</dd>'
      + (p.keyword_was ? '<dt>예전 제목</dt><dd class="mono">' + esc(p.keyword_was) + '</dd>' : '')
      + '</dl>'

      + '<div class="fld" style="margin-top:14px"><label class="f">'
        + '새 검색어는 지역, 학년, 과목, 목적 순서로 띄어 씁니다</label>'
      + '<input class="inp" id="kwNew" value="' + esc(p.keyword || '') + '" '
        + 'placeholder="이매동 예비중 중등국어논술 학습코칭" autocomplete="off">'
      + '<div class="mono" id="kwNewSub" style="margin-top:6px"></div></div>'

      /* 사유 — 학원 요청이고 배정 뒤면 유료(한 편당 3,000원)로 기록됩니다. 블로거 알림에는 안 나갑니다 */
      + '<div class="fld"><label class="f">누가 바꾸자고 했는지 꼭 골라 주세요</label>'
      + '<div class="chips" id="kwReason">'
      + '<button type="button" data-kwreason="학원 요청">학원 요청</button>'
      + '<button type="button" data-kwreason="내부 교정">내부 교정 (제목이 원고와 안 맞는 등)</button>'
      + '</div><div class="mono" id="kwReasonHint" style="margin-top:6px;line-height:1.6"></div></div>'

      + '<div class="fld"><label class="f">'
        + '메모는 우리 기록에만 남습니다. 안 적으셔도 됩니다</label>'
        /* 9/17 알림톡 9번 재검수본 : 블로거 알림에는 자유 메모 대신 사유(학원 요청 / 내부 교정) 문장만 갑니다 */
      + '<input class="inp" id="kwWhy" autocomplete="off" '
        + 'value="' + (bad ? '쓰신 내용이 ' + esc(bad.topic) + '이라 제목을 내용에 맞췄습니다.' : '') + '"></div>'

      + '<div class="note' + (wrote ? '' : ' warn') + '" style="margin-top:12px">'
      + (wrote
          ? '이미 원고를 내신 글입니다. <b>글 내용과 소재는 그대로 둡니다.</b> '
            + '블로거는 <b>제목 한 줄만</b> 고치면 됩니다.'
          : '아직 원고가 안 온 글입니다. 과목이 바뀌면 <b>이 글이 다룰 내용(소재)도 '
            + '새 과목에 맞춰 다시 붙습니다.</b>')
      + (b.name ? ' 바꾸면 ' + esc(b.name) + ' 님에게 알림이 만들어집니다.'
                : ' 아직 맡은 사람이 없어 알릴 곳은 없습니다.')
      + '</div>'

      + '<div class="row" style="margin-top:16px">'
      + '<button class="btn btn-p" data-kwsave="1">바꾸고 알리기</button>'
      + '<button class="btn" data-kwclose="1">닫기</button></div>'
      + '<div id="kwDone"></div></div>';
    m.classList.remove('hide');
    m.dataset.reason = '';
    m.dataset.status = p.status;
    if (bad) kwReasonPick('내부 교정');     /* 제목·내용이 어긋나서 여는 경우는 우리 교정입니다 */

    var inp = $('kwNew');
    function paint() {
      var v = inp.value, sj = subjOfKw(v);
      var same = t && t.subject && t.subject !== '공통' && sj && sj !== t.subject;
      /* ⚠️ 과목만 맞으면 되는 게 아닙니다 — 「예비고 중등국어논술」처럼 말 조합 자체가
         이상하면 아무도 안 누릅니다. 제가 9/1 오전에 고쳐 준 것 중에도 있었습니다. */
      var why = A.badKeyword(v);
      var stg = t && t.stage ? stageBad(v, t.stage) : null;   /* 학년까지 봅니다 */
      $('kwNewSub').innerHTML = !v.trim() ? ''
        : (sj ? '제목 과목은 ' + esc(sj)
              + (t && t.subject ? ', 글 내용은 ' + esc(t.subject)
                  + (t.stage && t.stage !== '공통' ? ' ' + esc(t.stage) + '등' : '') : '') + '입니다.'
            : '제목 과목을 알 수 없습니다.'
              + (t && t.subject ? ' 글 내용은 ' + esc(t.subject)
                  + (t.stage && t.stage !== '공통' ? ' ' + esc(t.stage) + '등' : '') + '입니다.' : ''))
          + (same ? ' <span style="color:var(--bad)">과목이 안 맞습니다</span>'
             : sj ? ' <span style="color:var(--ok)">과목은 맞습니다</span>' : '')
          + (stg ? '<div style="color:var(--bad);margin-top:4px"><i class="ic i-triangle-alert"></i> ' + esc(stg) + '</div>' : '')
          + (why ? '<div style="color:var(--bad);margin-top:4px">'
                 + '<i class="ic i-triangle-alert"></i> 말 조합이 이상합니다. ' + esc(why) + '</div>'
                 : v.trim().split(/\s+/).length >= 3
                   ? '<div style="color:var(--ok);margin-top:4px">말 조합은 괜찮습니다</div>' : '');
    }
    inp.oninput = paint; paint();
    inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  }

  /* 바꾼 뒤 블로거에게 보낼 문구 — 알림톡은 저절로 나갑니다.
     이 문구는 «연락이 안 닿을 때»만 쓰는 예비용입니다 (2026-11-08) */
  function kwMsg(r) {
    return (r.blogger || '') + '님, 안녕하세요. ESC 학원지원센터입니다.\n'
      + (r.academy || '') + ' 글의 검색어(제목에 넣을 말)를 바꿨습니다.\n\n'
      + '· 예전 : ' + (r.was || '-') + '\n'
      + '· 새로 : ' + (r.keyword || '') + '\n\n'
      + (r.reason === '학원 요청' ? '의뢰처에서 검색어 변경을 요청했습니다.\n\n'
        : r.reason === '내부 교정' ? '제목이 원고 내용과 맞지 않아 바로잡았습니다.\n\n' : '')
      + (['submitted', 'rework', 'approved'].indexOf(r.status) >= 0
          ? '글 내용은 그대로 두셔도 됩니다.\n'
            + '원고 제목에서 예전 검색어만 새 검색어로 바꿔 주세요.\n'
            + '다시 쓰실 필요는 없습니다.'
          : '아직 안 쓰신 글입니다. 새 검색어로 써 주세요.'
            + (r.topic_moved ? '\n이 글에서 다룰 이야기도 같이 바뀌었으니 센터에서 다시 확인해 주세요.' : ''))
      + '\n\n' + (A.SIGN || 'ESC 이은총 드림');
  }

  function renderReview() {
    /* 🔴 여기서 한 번 거르면 아래 화면(업체별·공동체별·올라간 글)이 모두 따라옵니다 */
    var draft = POSTS.filter(function (p) { return p.status === 'submitted' && isBlogPost(p) && reviewAllowed(p); });
    var live = POSTS.filter(function (p) { return p.status === 'published' && isBlogPost(p) && reviewAllowed(p); });
    $('rcDraft').textContent = draft.length; $('rcLive').textContent = live.length;

    document.querySelectorAll('[data-rvby]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.rvby === RV_BY);
    });
    /* 검수자에게는 «지금 무엇만 보이는지»를 적어 줍니다 — 안 적으면 글이 없어진 줄 압니다 */
    var myCommNames = (A.MY_COMMS || []).map(function (id) { return A.commName(id); })
      .filter(function (x) { return x && x !== '-'; }).join(' · ');
    $('rvByHint').textContent = viewingAsReviewer()
      ? ((A.MY_COMMS || []).length
          ? '맡으신 공동체(' + myCommNames + ') 글만 보입니다'
          : '🔴 담당 공동체가 아직 정해지지 않아 모든 글이 보입니다 — 담당자에게 정해 달라고 해 주세요')
      : ((A.MY_COMMS || []).length
          ? '보라색으로 칠해진 줄이 내가 맡은 공동체입니다'
          : (RV_BY === 'comm' ? '글을 쓴 사람의 공동체로 묶었습니다' : ''));

    mismatchBox();

    if (RV_BY === 'comm') { renderReviewByComm(draft); return; }

    var bOrders = A.ORDERS.filter(function (o) { return (o.track || 'blog') === 'blog'; });
    $('rvAcadList').innerHTML = bOrders.length ? '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>업체</th><th>주문한 글</th><th>원고 상황</th><th>올라간 글</th><th>마감일</th><th>남은 기간</th></tr></thead><tbody>'
      + bOrders.map(function (o) {
        var todo = draft.filter(function (p) { return p.order_id === o.id; }).length;
        var doneR = POSTS.filter(function (p) {
          return p.order_id === o.id && ['approved', 'published', 'verified', 'paid'].indexOf(p.status) >= 0;
        }).length;
        var d = A.dday(o.deadline);
        /* ⚠️ 예전엔 봐야 할 원고가 있을 때만 눌러 들어갈 수 있었습니다 →
           검수가 다 끝난 학원은 확인하러 들어갈 방법이 아예 없었습니다. 항상 열립니다. */
        return '<tr class="clickme" data-openacad="' + o.id + '">'
          + '<td><b>' + esc(o.academy_name) + '</b><div class="mono">' + esc(o.region || '') + '</div></td>'
          + '<td class="num">' + o.total_qty + '편</td>'
          + '<td><div class="mixcell">'
          + (todo ? '<span class="pill todo">봐야 할 원고 ' + todo + '</span>' : '<span class="pill off">볼 원고 없음</span>')
          + '<span class="pill done">끝낸 원고 ' + doneR + '</span></div></td>'
          + '<td class="num">' + POSTS.filter(function (p) {
            return p.order_id === o.id && ['published', 'verified', 'paid'].indexOf(p.status) >= 0;
          }).length + '편</td>'
          + '<td class="mono">' + (o.deadline || '-') + '</td>'
          + '<td class="mono">' + (d == null ? '-' : d >= 0 ? d + '일' : '지남') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : A.empty('주문이 없습니다.');

    renderLive();
  }

  /* 공동체별로 보기 — 글을 쓴 사람이 속한 공동체로 묶습니다 */
  function renderReviewByComm(draft) {
    var mine = A.COMMS.filter(function (c) { return isMineComm(c.id); });
    var rest = A.COMMS.filter(function (c) { return !isMineComm(c.id); });
    var list = mine.concat(rest);                 /* 내가 맡은 곳을 위로 */

    var none = POSTS.filter(function (p) {
      return p.status === 'submitted' && !commOf(p);
    }).length;

    $('rvAcadList').innerHTML = '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>공동체</th><th>사람</th><th>원고 상황</th><th>올라간 글</th>'
      + '<th>이번 달 끝낸 글</th></tr></thead><tbody>'
      + list.map(function (c) {
        var todo = draft.filter(function (p) { return commOf(p) === c.id; }).length;
        var doneR = POSTS.filter(function (p) {
          return commOf(p) === c.id && ['approved', 'published', 'verified', 'paid'].indexOf(p.status) >= 0;
        }).length;
        var up = POSTS.filter(function (p) {
          return commOf(p) === c.id && ['published', 'verified', 'paid'].indexOf(p.status) >= 0;
        }).length;
        var ppl = A.PEOPLE.filter(function (b) {
          return b.community_id === c.id && b.status === 'approved';
        }).length;
        return '<tr class="' + (isMineComm(c.id) ? 'mycomm ' : '') + (todo ? 'clickme' : '') + '"'
          + (todo ? ' data-opencomm="' + c.id + '"' : '') + '>'
          + '<td><b>' + esc(c.name) + '</b>'
          + (isMineComm(c.id) ? '<span class="minetag">내 담당</span>' : '') + '</td>'
          + '<td class="num">' + ppl + '명</td>'
          + '<td><div class="mixcell">'
          + (todo ? '<span class="pill todo">봐야 할 원고 ' + todo + '</span>'
            : '<span class="pill off">볼 원고 없음</span>')
          + '<span class="pill done">끝낸 원고 ' + doneR + '</span></div></td>'
          + '<td class="num">' + up + '편</td>'
          + '<td class="num">' + POSTS.filter(function (p) {
            return commOf(p) === c.id && ['verified', 'paid'].indexOf(p.status) >= 0
              && A.kstMonth(p.published_at) === A.thisMonth();
          }).length + '편</td></tr>';
      }).join('')
      + (none ? '<tr><td><b>담당자 미정</b></td><td class="num">-</td>'
        + '<td><span class="pill todo">봐야 할 원고 ' + none + '</span></td>'
        + '<td class="num">-</td><td class="num">-</td></tr>' : '')
      + '</tbody></table></div>';
  }

  /* 처리 후 보고 있던 곳으로 돌아갑니다 */
  function rvBack() { if (RV_COMM) openComm(RV_COMM); else if (RV_ORDER) openAcad(RV_ORDER); }
  A.refreshReview = function () { if (POSTS.length) renderReview(); };

  /* 시연용으로 넣어둔 가짜 주소는 눌러도 열리지 않습니다 — 발표 중 404가 뜨지 않게
     링크 대신 「시연용」 배지를 보여줍니다. 진짜 주소는 그대로 링크가 됩니다. */
  function isDemoUrl(u) { return /demo_blog\d/.test(String(u || '')); }
  function postLink(u, label) {
    if (!u) return '';
    if (isDemoUrl(u))
      return '<span class="chip c-wait" title="시연용으로 넣어둔 주소입니다. 실제로는 블로거가 넣은 진짜 주소가 들어갑니다">'
        + '시연용 주소</span>';
    return '<a class="mono" href="' + esc(u) + '" target="_blank" rel="noopener">' + label + '</a>';
  }
  A.postLink = postLink; A.isDemoUrl = isDemoUrl;

  /* 원고 표 — 학원별·공동체별 둘 다 같은 모양을 씁니다 */
  function rvHead(byComm) {
    return '<thead><tr><th>' + (byComm ? '업체' : '공동체') + '</th><th>누가</th>'
      + '<th>블로그 제목</th><th style="min-width:150px">어디까지</th>'
      + '<th>원고 낸 날</th><th style="min-width:180px">검수 기록</th>'
      + '<th>처리</th></tr></thead>';
  }

  /* 글 하나가 어디까지 왔는지 세 칸으로 —
     ①원고 통과 ②블로그에 올리고 주소 넣음 ③우리가 열어보고 확인 끝 */
  function stepChips(p) {
    var st = p.status;
    var passed = ['approved', 'published', 'verified', 'paid'].indexOf(st) >= 0;
    var up = ['published', 'verified', 'paid'].indexOf(st) >= 0;
    var done = ['verified', 'paid'].indexOf(st) >= 0;
    function c(on, label) {
      return '<span class="chip ' + (on ? 'c-ok' : 'c-off') + '">' + (on ? '✓ ' : '') + label + '</span>';
    }
    return '<div class="tagline" style="gap:4px">'
      + c(passed, '원고 통과') + c(up, '주소 넣음') + c(done, '확인 끝') + '</div>'
      + (st === 'rework' ? '<div class="mono" style="color:var(--bad)">고쳐 달라고 보냄</div>'
        : st === 'submitted' ? '<div class="mono" style="color:var(--wait)">지금 볼 차례</div>' : '')
      + (p.published_url
        ? '<a class="mono" href="' + esc(p.published_url) + '" target="_blank" rel="noopener">올린 글 ↗</a>'
          + (p.keyword_rank ? ' <span class="mono">' + esc(A.rankText(p.keyword_rank)) + '</span>' : '')
        : '');
  }

  /* 누가 언제 검수했는지 — 통과도 돌려보낸 것도, 왜 돌려보냈는지도 남깁니다.
     블로거가 다시 내면 사유가 지워지므로 기록(REWORKS)에서 가져옵니다. */
  function reviewLog(p) {
    var out = [];
    if (p.reviewed_at) {
      var who = staffName(p.reviewed_by) || '기록 없음';
      var done = ['approved', 'published', 'verified', 'paid'].indexOf(p.status) >= 0;
      out.push((p.status === 'rework'
        ? '<b style="color:var(--bad)">돌려보냄</b>'
        : done ? '<b style="color:var(--ok)">원고 통과</b>'
          : p.rework_count > 0 ? '<b style="color:var(--bad)">지난번에 돌려보냄</b>' : '검수함')
        + ' · ' + esc(who) + ' · ' + A.fdate(p.reviewed_at));
    } else if (p.rework_count > 0) {
      out.push('<b style="color:var(--bad)">' + p.rework_count + '번 돌려보냄</b>');
    } else {
      out.push('<span class="chip c-off">아직 안 봄</span>');
    }

    /* 돌려보낸 이력 — 몇 번째에 왜 돌려보냈는지 */
    var hist = (REWORKS[p.id] || []);
    if (hist.length) {
      out.push(hist.map(function (h, i) {
        var r = (h.reasons || []).join(', ');
        return '<span style="color:var(--bad)"><i class="ic i-undo-2"></i> ' + (i + 1) + '차 반려</span> '
          + '<span class="mono">' + A.fdate(h.at)
          + (staffName(h.actor) ? ' · ' + esc(staffName(h.actor)) : '') + '</span>'
          + (r ? '<br><span class="mono">사유 · ' + esc(r) + '</span>' : '')
          + (h.note ? '<br><span class="mono">“' + esc(h.note) + '”</span>' : '');
      }).join('<br>'));
    } else if (p.status === 'rework' && (p.reject_reasons || []).length) {
      out.push('<span class="mono">사유 · ' + esc(p.reject_reasons.join(', ')) + '</span>'
        + (p.review_note ? '<br><span class="mono">“' + esc(p.review_note) + '”</span>' : ''));
    }

    if (p.verified_at)
      out.push('<span style="color:var(--ok)">올린 글 확인</span> <span class="mono">'
        + esc(staffName(p.verified_by) || '') + ' · ' + A.fdate(p.verified_at)
        + (p.keyword_rank ? ' · ' + A.rankText(p.keyword_rank) : '') + '</span>');
    return out.join('<br>');
  }

  /* ── 「보는 중」 표시 ──
     원고를 열어만 보고 아직 승인도 돌려보내기도 안 한 글에 형광펜을 칠합니다.
     한 학원에 20편씩 있으면 어디까지 봤는지 금세 잊습니다.
     ⚠️ 서버에 안 남깁니다 — 이건 **검수하는 사람의 메모**이지 글의 상태가 아닙니다
     (다른 검수자에게는 안 보입니다). 승인·돌려보내기를 하면 저절로 지워집니다. */
  var SEEN_KEY = 'esc.rvSeen';
  function seenLoad() {
    try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function seenSave(o) { try { localStorage.setItem(SEEN_KEY, JSON.stringify(o)); } catch (e) {} }
  var RV_SEEN = seenLoad();
  function seenMark(id, on) {
    if (on) RV_SEEN[id] = 1; else delete RV_SEEN[id];
    seenSave(RV_SEEN);
  }

  function rvRow(p, dim, byComm) {
    var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0] || {};
    var seen = !dim && p.status === 'submitted' && RV_SEEN[p.id];
    var cls = dim ? ' style="color:var(--muted)"'
      : ' class="' + (p.rework_count > 0 ? 'sent ' : '') + (seen ? 'seen' : '') + '"';
    return '<tr' + cls + '>'
      + '<td>' + (byComm ? '<b>' + esc(orderName(p.order_id)) + '</b>'
        : (b.name ? esc(A.commName(b.community_id))
          + (isMineComm(b.community_id) ? '<span class="minetag">내 담당</span>' : '')
          : '<span class="mono">—</span>')) + '</td>'
      + '<td>' + (b.name ? '<b>' + esc(b.name) + '</b> ' + A.lvBadge(b.level || 1)
        : '<span class="mono">담당자 미정</span>') + '</td>'
      + '<td><b>' + esc(p.keyword || '') + '</b>' + kwCell(p)
      + (dim ? '<div style="margin-top:3px">' + A.stChip(p.status) + '</div>' : '') + '</td>'
      + '<td>' + stepChips(p) + '</td>'
      + '<td class="mono">' + (p.submitted_at ? A.fdate(p.submitted_at) : '아직') + '</td>'
      + '<td style="font-size:12.5px;line-height:1.6">' + reviewLog(p) + '</td>'
      + '<td><div class="row">'
      + (p.content_url ? '<a class="btn btn-s" href="' + esc(p.content_url)
          + '" target="_blank" rel="noopener" data-seen="' + p.id + '">원고 열기 ↗</a>' : '')
      + (dim ? '' : '<button class="btn btn-a btn-s" data-approve="' + p.id + '">승인</button>'
        + '<button class="btn btn-s" data-openrj="' + p.id + '">돌려보내기</button>')
      + (seen ? ' <button class="btn btn-s" data-unseen="' + p.id
          + '" title="아직 안 본 것으로 되돌립니다"><i class="ic i-rotate-ccw"></i> 표시 지우기</button>' : '')
      + '</div></td></tr>';
  }

  /* 공동체 하나를 열어 그 안의 원고를 봅니다 */
  function openComm(cid) {
    RV_ORDER = null; RV_COMM = cid;
    var c = A.COMMS.filter(function (x) { return x.id === cid; })[0] || {};
    var all = POSTS.filter(function (p) { return commOf(p) === cid && p.status !== 'cancelled'; });
    var todo = all.filter(function (p) { return p.status === 'submitted'; });
    var rest = all.filter(function (p) { return p.status !== 'submitted'; });

    $('rvCrumb').textContent = '← 공동체 목록';
    $('rvAcadName').innerHTML = esc(c.name)
      + (isMineComm(cid) ? '<span class="minetag">내 담당</span>' : '');
    $('rvAcadMeta').innerHTML = A.PEOPLE.filter(function (b) {
      return b.community_id === cid && b.status === 'approved';
    }).length + '명 · 봐야 할 원고 ' + todo.length + '편 · 만든 글 ' + all.length + '편';

    $('rvPosts').innerHTML =
      (todo.length ? '<div class="tblbox tblscroll"><table>' + rvHead(true) + '<tbody>'
        + todo.map(function (p) { return rvRow(p, false, true); }).join('') + '</tbody></table></div>'
        : A.empty('지금 볼 원고가 없습니다.'))
      + (rest.length ? '<div class="sec">아직 원고가 안 온 글 · 이미 끝난 글 <small>'
        + rest.length + '편</small></div>'
        + '<div class="tblbox tblscroll"><table>' + rvHead(true) + '<tbody>'
        + rest.map(function (p) { return rvRow(p, true, true); }).join('') + '</tbody></table></div>' : '');
    A.view('acad-posts');
  }

  function openAcad(oid) {
    RV_ORDER = oid; RV_COMM = null;
    var o = A.ORDERS.filter(function (x) { return x.id === oid; })[0] || {};
    var all = POSTS.filter(function (p) { return p.order_id === oid && p.status !== 'cancelled'; });
    var todo = all.filter(function (p) { return p.status === 'submitted'; });
    var rest = all.filter(function (p) { return p.status !== 'submitted'; });
    var d = A.dday(o.deadline);

    $('rvCrumb').textContent = '← 업체 목록';
    $('rvAcadName').textContent = o.academy_name || '';
    $('rvAcadMeta').innerHTML = o.total_qty + '편 주문 · <b style="color:var(--amber)">마감 '
      + (o.deadline || '-') + (d == null ? '' : d >= 0 ? ' (' + d + '일 남음)' : ' (지났습니다)')
      + '</b> · 봐야 할 원고 ' + todo.length + '편 · 만든 글 ' + all.length + '편';

    /* 사진 꼬리표는 검수자도 답니다 — 원고를 읽는 사람이 사진도 같이 보는 게 자연스럽고,
       관리자 한 명이 다 하면 병목이 됩니다 (서버도 blog_reviewer 로 열어 뒀습니다) */
    var pbox = $('rvAcadPics');
    if (pbox) {
      var tg = o.photo_tags || {}, tn = Object.keys(tg).length;
      var np = (o.photo_paths || []).length;
      pbox.innerHTML = !np ? ''
        : '<div class="note' + (tn ? '' : ' warn') + '" style="margin-bottom:14px">'
        + '업체가 보낸 사진 ' + np + '장'
        + (tn ? ' 가운데 ' + tn + '장에 꼬리표가 달려 있습니다. '
              : '에 꼬리표가 없어 사진이 글 내용과 상관없이 나가고 있습니다. ')
        + '꼬리표를 달면 영어 글에는 영어 사진이, 맨 앞에는 간판 사진이 갑니다.'
        + '<div class="row" style="margin-top:10px">'
        + '<button class="btn btn-s" data-seepics="' + o.id + '"><i class="ic i-image"></i> 사진 보기 · 꼬리표 · 내려받기</button>'
        + '</div></div>';
    }

    $('rvPosts').innerHTML =
      (todo.length ? '<div class="tblbox tblscroll"><table>' + rvHead(false) + '<tbody>'
        + todo.map(function (p) { return rvRow(p, false, false); }).join('') + '</tbody></table></div>'
        : A.empty('지금 볼 원고가 없습니다.'))
      + (rest.length ? '<div class="sec">나머지 글 '
        + rest.length + '편 <small>아직 원고가 안 온 글과 이미 끝난 글입니다. '
        + '진행은 표의 어디까지 칸에서 보실 수 있습니다</small></div>'
        + '<div class="tblbox tblscroll"><table>' + rvHead(false) + '<tbody>'
        + rest.map(function (p) { return rvRow(p, true, false); }).join('') + '</tbody></table></div>' : '');
    A.view('acad-posts');
  }

  /* 올라간 글 확인 — 학원별로 묶고, 블로거 실명·공동체는 빼둡니다 */
  function renderLive() {
    var live = POSTS.filter(function (p) { return p.status === 'published' && isBlogPost(p); });
    /* ⭐ 이미 확인이 끝난 글도 아래에 남겨 둡니다 — 「그 글 어떻게 됐더라」를
       확인하러 다른 화면까지 가지 않아도 되게. 회색으로 구분합니다. */
    var done = POSTS.filter(function (p) {
      return ['verified', 'paid'].indexOf(p.status) >= 0 && isBlogPost(p);
    }).sort(function (a, b) { return (a.verified_at || '') > (b.verified_at || '') ? -1 : 1; });

    var doneHtml = done.length
      ? '<div class="sec">이미 확인한 글 ' + done.length + '편 <small>회색 줄은 다 끝난 글입니다</small></div>'
        + '<div class="tblbox tblscroll"><table><thead><tr><th>업체</th><th>누가</th>'
        + '<th>노리는 검색어</th><th>순위</th><th>올린 날</th><th></th></tr></thead><tbody>'
        + done.map(function (p) {
          var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0] || {};
          return '<tr style="opacity:.6">'
            + '<td class="mono">' + esc(orderName(p.order_id)) + '</td>'
            + '<td>' + esc(b.name || '-') + '</td>'
            + '<td>' + esc(p.keyword || '') + '</td>'
            + '<td class="num">' + esc(A.rankText(p.keyword_rank) || '-') + '</td>'
            + '<td class="mono">' + (p.published_at ? A.fdate(p.published_at) : '-') + '</td>'
            /* 되돌리기 버튼은 두지 않습니다 — post_verify 는 published 상태만 받으므로
               이미 확인이 끝난 글에는 눌러도 실패합니다. 안 되는 버튼은 없느니만 못합니다. */
            + '<td>' + postLink(p.published_url, '글 보기 ↗') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '';

    if (!live.length) {
      $('rvLive').innerHTML = A.empty('지금 확인할 글이 없습니다.') + doneHtml;
      return;
    }
    var byOrder = {};
    live.forEach(function (p) { (byOrder[p.order_id] = byOrder[p.order_id] || []).push(p); });

    $('rvLive').innerHTML = Object.keys(byOrder).map(function (oid) {
      var o = A.ORDERS.filter(function (x) { return x.id === oid; })[0] || {};
      var d = A.dday(o.deadline);
      return '<div class="sec">' + esc(o.academy_name) + ' <small>'
        + byOrder[oid].length + '편 확인 대기 · 마감 ' + (o.deadline || '-')
        + (d == null ? '' : d >= 0 ? ' (' + d + '일 남음)' : ' (지났습니다)') + '</small></div>'
        + byOrder[oid].map(function (p) {
          return '<div class="card" style="margin-bottom:10px"><div class="row" style="gap:14px;align-items:flex-start">'
            + '<div style="flex:1;min-width:200px"><h4 style="font-size:14.5px">' + esc(p.keyword || '') + '</h4>'
            + '<div class="mono" style="margin:5px 0 10px">' + esc((p.published_url || '').slice(0, 52)) + '</div>'
            + '<div class="row">'
            + (isDemoUrl(p.published_url)
              ? '<span class="chip c-wait">시연용 주소입니다. 실제로는 블로거가 넣은 주소가 열립니다</span>'
              : '<a class="btn btn-s" href="' + esc(p.published_url) + '" target="_blank" rel="noopener">글 열어보기 ↗</a>')
            + '<a class="btn btn-s" href="https://search.naver.com/search.naver?query=' + encodeURIComponent(p.keyword || '')
            + '" target="_blank" rel="noopener">이 검색어로 검색해보기 ↗</a></div></div>'
            + '<div style="min-width:200px"><label class="f">몇 번째에 나왔나요</label>'
            + '<div class="row" style="gap:6px">'
            + '<input class="inp" type="number" min="1" max="50" style="width:88px" '
            + 'data-rank="' + p.id + '" placeholder="예: 4">'
            + '<button class="btn btn-s" data-rank50="' + p.id + '" '
            + 'title="한참 내려도 안 보이면 누르세요">50+</button></div>'
            + '<div class="mono" style="margin-top:5px">위 [검색해보기] 로 나온 순서입니다.<br>'
            + '<b>한참 내려도 안 보이면 [50+]</b> 를 누르세요.<br>안 적으셔도 됩니다</div></div>'
            + '<button class="btn btn-a" data-verify="' + p.id + '">확인 완료</button>'
            + '<button class="btn btn-s" data-unvopen="' + p.id + '">문제 있음</button>'
            + unvBox(p)
            + '</div></div>';
        }).join('');
    }).join('') + doneHtml;
  }

  /* ══ 올라간 글 돌려보내기 — 무엇이 문제인지 고릅니다 (이은총 님 2026-11-18) ══
     원고 검수 돌려보내기와 같은 모양입니다. 고른 사유는 blog_posts.reject_reasons 에 들어가고,
     🔴 notify_post_change 가 그것을 «알림톡 6번(원고수정요청)의 #{사유}» 자리에 그대로 넣습니다.
        승인된 본문은 건드리지 않습니다 — 값만 채웁니다. 문장을 고칠 때는 길이를 짧게 두십시오.
     🔑 그 전에는 「올라간 글에 문제가 있습니다」 한 줄만 메모로 갔고 사유 자리는 「-」였습니다. */
  var UNV_REASONS = [
    /* 2026-12-21 블로그-1221-1 — 광고 표시는 글 첫 줄. 옛 문구 「광고 표시 문구가 없습니다」는 RJ_KNOWN 에 남김 */
    '광고 표시 문구가 글 첫 줄에 없습니다',
    '사진 속 사람 얼굴을 가리지 않았습니다',
    '받은 사진이 아닌 사진이 있습니다',
    '제목에 정해준 검색어가 없습니다',
    '전화번호 · 주소가 틀렸습니다',
    '정해준 태그가 들어가지 않았습니다',
    '글이 열리지 않습니다 (주소가 틀리거나 전체 공개가 아닙니다)',
    /* 2026-12-11 블로그-1211-1 — 실제로 가장 많이 걸리는 «올린 글 모양» 두 가지 */
    '네이버 지도(장소)가 빠졌습니다',
    '글꼴 · 글자 색 · 형광펜이 정해진 모양과 다릅니다'
  ];
  /* 이미 올린 글은 이번 바뀜(광고 표시 첫 줄)으로 건드리지 않습니다 (블로그-1221-1) */
  var UNV_HINT = {};
  UNV_HINT['광고 표시 문구가 글 첫 줄에 없습니다'] = '12/21 전에 올린 글은 맨 아래에 있어도 됩니다. 이 이유로 돌려보내지 마세요';
  function unvBox(p) {
    return '<div class="hide" data-unvbox="' + p.id + '"'
      + ' style="flex-basis:100%;border-top:1px solid var(--line);margin-top:12px;padding-top:12px">'
      /* ⭐ 두 갈래 (2026-12-11 · 블로그-1211-1) — 기본은 「글만 고치기」.
         원고는 이미 통과했으니, 올린 글 모양 문제면 같은 원고를 다시 검수하지 않습니다. */
      + '<div class="checks" style="margin-bottom:10px"><p><b>어떻게 돌려보낼까요?</b></p>'
      + '<label><input type="radio" name="unvmode-' + p.id + '" data-unvmode="' + p.id + '" value="fix" checked> '
      + '<b>글만 고치기</b> <span class="mono">— 원고는 그대로. 블로거가 네이버 글을 «수정»해 주소를 다시 넣으면 바로 이 목록으로 옵니다 '
      + '(지도 · 글꼴 · 사진 · 광고 표시처럼 올린 글 모양 문제)</span></label>'
      + '<label><input type="radio" name="unvmode-' + p.id + '" data-unvmode="' + p.id + '" value="rework"> '
      + '<b>원고부터 다시</b> <span class="mono">— 내용이 틀렸을 때만. 원고를 다시 내고 검수부터 다시 합니다</span></label></div>'
      + '<div class="checks"><p>무엇이 문제인지 모두 고르세요. <b>고르신 그대로 블로거에게 갑니다.</b></p>'
      + UNV_REASONS.map(function (r) {
          return '<label><input type="checkbox" data-unvr="' + p.id + '" value="' + esc(r) + '"> ' + esc(r)
            + (UNV_HINT[r] ? ' <span class="mono">(' + esc(UNV_HINT[r]) + ')</span>' : '') + '</label>';
        }).join('')
      + '<label><input type="checkbox" data-unvetc="' + p.id + '"> 기타 '
      + '<span class="mono">(위에 없는 것은 직접 적어 주세요)</span></label></div>'
      + '<textarea class="inp hide" data-unvetctext="' + p.id + '" rows="2" '
      + 'placeholder="예) 글 맨 아래 지도가 다른 곳입니다&#10;예) 간판 사진이 맨 앞에 없습니다"'
      + ' style="margin-top:10px"></textarea>'
      + '<label class="f" style="margin-top:10px">더 할 말 (안 쓰셔도 됩니다)</label>'
      + '<textarea class="inp" data-unvnote="' + p.id + '" rows="2" '
      + 'placeholder="예: 세 번째 사진에 얼굴이 그대로 보입니다"></textarea>'
      + '<div class="row" style="margin-top:12px">'
      + '<button class="btn btn-p" data-unvsend="' + p.id + '">돌려보내기</button>'
      + '<button class="btn" data-unvcancel="' + p.id + '">취소</button></div></div>';
  }

  /* 「기타」를 고르면 직접 쓰는 칸이 열립니다 */
  if ($('rjEtcOn')) $('rjEtcOn').onchange = function () {
    var box = $('rjEtcBox');
    if (box) box.classList.toggle('hide', !this.checked);
    if (this.checked && $('rjEtc')) $('rjEtc').focus();
  };
  $('btnReject').onclick = async function () {
    var reasons = [].map.call(document.querySelectorAll('.rj:checked'), function (c) { return c.value; });
    /* ⭐ 기타 — 목록에 없는 것은 직접 씁니다. 여러 줄이면 줄마다 한 사유로 봅니다 */
    var etcOn = $('rjEtcOn') && $('rjEtcOn').checked;
    var etc = etcOn ? ($('rjEtc').value || '').split(/[\n,]/)
        .map(function (x) { return x.trim(); }).filter(Boolean) : [];
    if (etcOn && !etc.length) {
      A.toast('「기타」를 고르셨으면 무엇을 고쳐야 하는지 적어 주세요');
      $('rjEtc').focus(); return;
    }
    reasons = reasons.concat(etc);
    if (!reasons.length) { A.toast('고쳐야 할 것을 하나 이상 골라 주세요'); return; }
    this.disabled = true;
    try {
      await A.rpc('post_review', {
        p_post: RJ_POST, p_ok: false, p_reasons: reasons, p_note: $('rjNote').value.trim() || null
      });
      seenMark(RJ_POST, false);                 /* 처리했으니 형광펜을 지웁니다 */
      A.toast('돌려보냈습니다');
      document.querySelectorAll('.rj').forEach(function (c) { c.checked = false; });
      if ($('rjEtcOn')) { $('rjEtcOn').checked = false; $('rjEtc').value = ''; }
      if ($('rjEtcBox')) $('rjEtcBox').classList.add('hide');
      $('rjNote').value = '';
      await A.loadAdmin(); rvBack();
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };

  /* ═══ 7 진행 현황 ═══ */
  function pgPicked() {
    return [].map.call(document.querySelectorAll('#pgStatus input:checked'), function (c) { return c.value; });
  }
  var PG_ROWS = [];
  /* 상태 이름이 갈래마다 다릅니다 — 리뷰엔 원고·검수 단계가 없습니다 */
  /* 9/17 — 「쓰는 중」은 배정됨과 같아서 합쳤습니다 (writing 상태는 배정됨으로 묶어 보여 줍니다) */
  var PG_BLOG = [['pending','담당자 미정'],['assigned','배정됨'],
    ['submitted','원고 냄'],['rework','다시 쓰기'],['approved','원고 통과'],
    ['published','올림 · 확인 전'],['verified','확인 끝'],['paid','정산 완료']];
  var PG_RV = [['pending','담당자 미정'],['assigned','맡김 · 올리기 전'],
    ['published','올림 · 확인 전'],['verified','확인 끝'],['paid','정산 완료']];

  /* ── 맡긴 글 회수 ──
     다른 관리자가 한 사람에게 같은 학원 글을 여러 편 줘 버리는 일이 있었습니다.
     그동안은 되돌릴 방법이 「취소」뿐이었는데 그건 글 자체를 없애서 주문 편수가 모자라집니다.
     회수는 **글은 그대로 두고 맡은 사람만 떼는 것**입니다. */
  var TAKEBACK_OK = ['assigned', 'writing', 'rework', 'submitted', 'approved'];
  /* 약관 제10조③ (9/25 시행) — 「원고가 제출된 게시물」은 최고관리자만 회수합니다.
     🔴 검수까지 통과한 글(approved)도 원고가 제출된 글입니다. 9/30 까지는 센터가 이걸 막고 있어서
        약관보다 엄격했습니다 — 최고관리자도 못 했습니다.
     원고료는 **주문이 언제 성립했는지**로 갈립니다 (부칙② · 서버도 같은 규칙입니다) :
       9/25 전에 성립한 주문 → 당시 견적·합의에 따름 → 원고료 없음
       9/25 뒤에 성립한 주문 → 제13조⑨ → 회수해도 원고료 지급 */
  var TAKEBACK_WROTE = ['rework', 'submitted', 'approved'];
  /* 주문 성립 시점 = 입금 확인일. 없으면 의뢰 시작일 · 주문일 순으로 봅니다 */
  function newTerms(orderId) {
    var o = A.ORDERS.filter(function (x) { return x.id === orderId; })[0] || {};
    var d = o.paid_at || (o.started_at || '').slice(0, 10) || o.ordered_at || '';
    return d >= '2026-09-25';
  }
  /* 한 번 올라갔다가 돌려보내져 «원고만 다시 통과»된 글입니다 (이은총 님 2026-11-18).
     주소가 남아 있어 「글 보기」가 뜨는데, 그 주소는 돌려보내기 «전» 글이라
     보는 사람이 「이미 올라갔네」로 오해합니다. 주소는 지우지 않습니다 —
     무엇을 돌려보냈는지 봐야 할 때가 있고, 블로거가 다시 올리면 그 위에 덮어씁니다. */
  function backSent(p) {
    return p.status === 'approved' && !!p.published_url;
  }
  /* 「글만 고치기」로 돌려보낸 글 (2026-12-11 · 블로그-1211-1) — 원고는 통과 그대로, 네이버 글만 고치는 중 */
  function fixing(p) { return p.status === 'approved' && !!p.fix_asked_at; }

  /* 회수 사유 + 「이 업체 글 다시 주지 않기」를 한 창에서 받습니다 (2026-11-24 · 블로그-1124-1).
     🔴 체크는 기본으로 «꺼짐»입니다. 블로거가 «이런 글은 안 쓰겠다»며 돌려줄 때 켭니다.
     돌려주는 값 : { why, block } · 그만두면 null */
  /* ── 연습글은 한 사람에게 기준 편수(blog_practice_need)까지 (2026-12-04 · 블로그-1204-1) ──
     서버 posts_assign 이 넘기게 되는 사람이 있으면 'PRACTICE_CAP|' 로 시작하는 오류를 냅니다.
     그때 한 번 묻고, [그래도 맡기기]를 눌렀을 때만 p_force 로 다시 부릅니다.
     🔴 기준 숫자는 화면에 박지 않습니다 — 서버가 적어 준 문구를 그대로 보여 줍니다.
     돌려주는 값 : 맡긴 편수 · 그만두면 null */
  async function assignPosts(posts, who) {
    try {
      return await A.rpc('posts_assign', { p_posts: posts, p_bloggers: who });
    } catch (e) {
      var m = String(e.message || '');
      if (m.indexOf('PRACTICE_CAP|') !== 0) throw e;
      if (!(await practiceCapAsk(m.slice('PRACTICE_CAP|'.length)))) { A.toast('맡기지 않았습니다'); return null; }
      return await A.rpc('posts_assign', { p_posts: posts, p_bloggers: who, p_force: true });
    }
  }
  function practiceCapAsk(msg) {
    return new Promise(function (done) {
      var w = document.createElement('div');
      w.className = 'picwrap on';
      w.innerHTML = '<div class="picbox" style="max-width:520px;margin:10vh auto 0">'
        + '<div class="pichead"><b>연습글 기준을 넘습니다</b></div>'
        + '<div style="padding:16px 18px">'
        + '<div style="white-space:pre-line;line-height:1.7">' + esc(msg) + '</div>'
        + '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px">'
        + '<button class="btn" id="pcNo">그만두기</button>'
        + '<button class="btn btn-p" id="pcYes">그래도 맡기기</button></div>'
        + '</div></div>';
      document.body.appendChild(w);
      function close(v) { document.removeEventListener('keydown', key); w.remove(); done(v); }
      function key(e) { if (e.key === 'Escape') close(false); }
      document.addEventListener('keydown', key);
      w.querySelector('#pcNo').onclick = function () { close(false); };
      w.querySelector('#pcYes').onclick = function () { close(true); };
      w.onclick = function (e) { if (e.target === w) close(false); };
      w.querySelector('#pcNo').focus();
    });
  }
  /* 자동으로 나눠 줄 때 받을 사람이 없어 남은 글 — 업체 제외 · 연습글 기준 등 (서버가 건너뜀) */
  function autoLeftToast(asked, got) {
    var left = asked - (got || 0);
    if (left > 0) A.toast(left + '편은 받을 수 있는 사람이 없어 남겨 뒀습니다(이 업체 제외 · 연습글 기준을 채운 사람은 건너뜁니다)');
  }

  function recallAsk(name, acad, already) {
    return new Promise(function (done) {
      var w = document.createElement('div');
      w.className = 'picwrap on';
      w.innerHTML = '<div class="picbox" style="max-width:520px;margin:10vh auto 0">'
        + '<div class="pichead"><b>글 회수 — ' + esc(name) + ' 님</b></div>'
        + '<div style="padding:16px 18px">'
        + '<label class="f">왜 회수하는지 한 줄 적어 주세요 <span class="mono">(그대로 ' + esc(name) + ' 님께 갑니다)</span></label>'
        + '<input class="inp" id="rcWhy" value="같은 업체 글이 한 분께 몰려서 조정합니다.">'
        + (already
            ? '<div class="mono" style="margin-top:12px"><i class="ic i-ban"></i> 이미 「' + esc(acad) + '」 글을 안 받을 사람으로 들어 있습니다.</div>'
            : '<label class="row" style="gap:8px;margin-top:14px;cursor:pointer;align-items:flex-start">'
              + '<input type="checkbox" id="rcBlock" style="margin-top:3px">'
              + '<span><b>이 블로거에게 「' + esc(acad) + '」 글 다시 주지 않기</b><br>'
              + '<span class="mono">체크하면 회수와 함께 「이 업체 글을 안 받을 사람」에 들어가고, 위 사유가 메모로 남습니다. '
              + '이 업체의 다음 주문에도 적용됩니다. [5 글 나눠주기]에서 다시 뺄 수 있습니다.</span></span></label>')
        + '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px">'
        + '<button class="btn" id="rcNo">그만두기</button>'
        + '<button class="btn btn-p" id="rcYes"><i class="ic i-undo-2"></i> 회수하기</button></div>'
        + '</div></div>';
      document.body.appendChild(w);
      var inp = w.querySelector('#rcWhy');
      function close(v) { document.removeEventListener('keydown', key); w.remove(); done(v); }
      function yes() {
        var why = inp.value.trim();
        if (!why) { A.toast('회수 사유를 적어 주세요. 적은 내용이 블로거에게 그대로 갑니다'); inp.focus(); return; }
        var cb = w.querySelector('#rcBlock');
        close({ why: why, block: !!(cb && cb.checked) });
      }
      function key(e) {
        if (e.key === 'Escape') close(null);
        else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); yes(); }
      }
      document.addEventListener('keydown', key);
      w.querySelector('#rcNo').onclick = function () { close(null); };
      w.querySelector('#rcYes').onclick = yes;
      w.onclick = function (e) { if (e.target === w) close(null); };
      inp.focus(); inp.select();
    });
  }

  function takeBackBtn(p) {
    if (!p.blogger_id || TAKEBACK_OK.indexOf(p.status) < 0) return '';
    if (TAKEBACK_WROTE.indexOf(p.status) >= 0 && !A.IS_OWNER) return '';
    return '<button class="btn btn-s" data-takeback="' + p.id
      + '" title="맡은 사람에게서 이 글을 되찾습니다. 글은 그대로 남습니다"><i class="ic i-undo-2"></i> 회수</button>';
  }

  /* ══ 달력 — 며칠에 어떤 글이 올라갔나 ══
     주문한 달부터 마감까지를 달마다 펼칩니다. 관리자는 공동체·이름까지 봅니다.
     ⚠️ 학원 화면(status.html)에도 같은 달력이 **따로** 적혀 있습니다 —
     거기는 바깥 파일을 안 쓰기로 했기 때문입니다. 한쪽만 고치면 어긋납니다. */
  function ymd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
      + '-' + String(d.getDate()).padStart(2, '0');
  }
  function parseYmd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  /* 달력이 덮을 기간 — 주문한 달 1일부터 마감(없으면 마지막 날짜)까지 */
  function calRange(rows, orders) {
    var days = [];
    orders.forEach(function (o) {
      [o.ordered_at, o.paid_at, o.deadline, o.created_at].forEach(function (x) {
        var d = parseYmd(x); if (d) days.push(d);
      });
    });
    rows.forEach(function (p) {
      [p.publish_on, p.published_at].forEach(function (x) {
        var d = parseYmd(x); if (d) days.push(d);
      });
    });
    if (!days.length) return null;
    days.push(new Date());        /* 마감이 지났어도 이번 달까지는 보여 줍니다 */
    var lo = new Date(Math.min.apply(null, days)), hi = new Date(Math.max.apply(null, days));
    return { from: new Date(lo.getFullYear(), lo.getMonth(), 1),
             to:   new Date(hi.getFullYear(), hi.getMonth() + 1, 0) };
  }
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  /* 달력 칸은 좁습니다 — 진행 현황 표보다 짧은 말을 씁니다 */
  var CAL_ST = {
    pending: '아직 안 맡김', assigned: '배정됨', writing: '배정됨',
    submitted: '검수 대기', rework: '다시 쓰기', approved: '올릴 차례',
    published: '올림 · 확인 전', verified: '확인 끝', paid: '정산 끝'
  };

  /* 글 한 편이 지나가는 길 — 진행 현황 맨 위에 한 번만 설명합니다 */
  var STEPS = [
    ['pending', '아직 안 맡김', '만들어는 뒀는데 맡을 사람이 없습니다'],
    ['assigned', '배정됨', '블로거가 맡아서 원고를 쓰고 있습니다'],
    ['submitted', '검수 대기', '원고가 왔습니다. 우리가 볼 차례입니다'],
    ['rework', '다시 쓰기', '고쳐 달라고 돌려보냈습니다'],
    ['approved', '올릴 차례', '원고는 통과. 올릴 날이 되면 블로거가 올립니다'],
    ['published', '올림 · 확인 전', '블로그에 올라왔습니다. 검색 순위를 재야 합니다'],
    ['verified', '확인 끝', '순위까지 확인. 이제 정산에 잡힙니다']
  ];
  function stepGuide() {
    return '<div class="note" style="margin-bottom:12px">'
      + '<b>글 한 편은 이 순서로 갑니다</b>'
      + '<div class="stepline">'
      + STEPS.map(function (s, i) {
          return (i ? '<span class="stepar">→</span>' : '')
            + '<span class="stepbox s' + s[0] + '"><b>' + esc(s[1]) + '</b>'
            + '<small>' + esc(s[2]) + '</small></span>';
        }).join('')
      + '</div></div>';
  }

  function renderPgCal(rows) {
    var box = $('pgCal'); if (!box) return;
    var oid = $('pgOrder').value;
    var orders = A.ORDERS.filter(function (o) { return !oid || o.id === oid; });
    var rg = calRange(rows, orders);
    if (!rg) { box.innerHTML = A.empty('날짜가 잡힌 글이 없습니다.'); return; }

    /* 하루에 여러 편이 들어갑니다 — 날짜별로 모읍니다 */
    var byDay = {};
    rows.forEach(function (p) {
      var up = ['published', 'verified', 'paid'].indexOf(p.status) >= 0;
      var d = up ? (p.published_at || '').slice(0, 10) || p.publish_on : p.publish_on;
      if (!d) return;
      (byDay[d] = byDay[d] || []).push({ p: p, up: up });
    });

    var today = A.today(), out = [], upTot = 0, planTot = 0;   /* 한국 날짜 */
    for (var m = new Date(rg.from); m <= rg.to; m.setMonth(m.getMonth() + 1)) {
      var y = m.getFullYear(), mo = m.getMonth();
      var first = new Date(y, mo, 1), last = new Date(y, mo + 1, 0);
      var cells = '', mUp = 0, mPlan = 0;
      for (var i = 0; i < first.getDay(); i++) cells += '<div class="pcal-d out"></div>';
      for (var day = 1; day <= last.getDate(); day++) {
        var key = ymd(new Date(y, mo, day));
        var list = byDay[key] || [];
        cells += '<div class="pcal-d' + (key === today ? ' today' : '')
          + (new Date(y, mo, day).getDay() === 0 ? ' sun' : '') + '">'
          + '<div class="pcal-n">' + day + '</div>'
          + list.map(function (x) {
              var b = A.PEOPLE.filter(function (z) { return z.id === x.p.blogger_id; })[0];
              if (x.up) mUp++; else mPlan++;
              var lateOne = !x.up && key < today;
              /* ⭐ 아직 안 올라간 글은 **지금 어디까지 왔는지**를 같이 보여 줍니다.
                 여러 단계를 다 띄우면 칸이 길어지므로 **지금 단계 하나만** 씁니다. */
              var st = CAL_ST[x.p.status] || (A.ST[x.p.status] || [x.p.status])[0];
              return '<div class="pcal-x' + (x.up ? '' : lateOne ? ' late' : ' plan') + '" title="'
                + esc((x.p.keyword || '') + ' · ' + (b ? b.name : '담당자 미정')
                      + ' · ' + st) + '">'
                + '<b>' + esc(b ? b.name : '미정') + '</b>'
                + (b ? ' <span style="opacity:.75">' + esc(A.commName(b.community_id)) + '</span>' : '')
                + '<br>' + esc(x.p.keyword || '')
                + (x.p.keyword_rank ? ' · ' + esc(A.rankText(x.p.keyword_rank)) : '')
                + '<div class="pcal-st s' + esc(x.p.status) + '">' + esc(st) + '</div>'
                + '</div>';
            }).join('') + '</div>';
      }
      var tail = (first.getDay() + last.getDate()) % 7;
      if (tail) for (var t2 = tail; t2 < 7; t2++) cells += '<div class="pcal-d out"></div>';
      upTot += mUp; planTot += mPlan;
      out.push('<div class="pcal-m"><h4>' + y + '년 ' + (mo + 1) + '월'
        + '<small>올라간 글 ' + mUp + '편 · 올릴 예정 ' + mPlan + '편</small></h4>'
        + '<div class="pcal-g">'
        + DOW.map(function (d, i2) {
            return '<div class="pcal-hd' + (i2 === 0 ? ' sun' : '') + '">' + d + '</div>';
          }).join('') + cells + '</div></div>');
    }

    box.innerHTML = stepGuide()
      + '<div class="pcal-leg">'
      + '<span><i style="background:var(--ok-bg);border:1px solid var(--ok)"></i>올라간 글</span>'
      + '<span><i style="background:var(--ground);border:1px solid var(--line)"></i>올릴 예정</span>'
      + '<span><i style="background:var(--bad-bg);border:1px solid var(--bad)"></i>올릴 날이 지났는데 아직 안 올라감</span>'
      + '<span class="mono">칸 안은 <b>이름 · 공동체 / 검색어 / 지금 단계</b> 입니다</span>'
      + '</div>' + '<div class="pcal">' + out.join('') + '</div>';
    PG_CALSUM = '올라간 글 ' + upTot + '편 · 올릴 예정 ' + planTot + '편';
  }
  var PG_CALSUM = '';

  function renderProgress() {
    var RV = (A.TRACK || 'blog') === 'review';

    var ph = $('pgHead');
    if (ph) ph.innerHTML = RV
      ? '<h1>진행 현황</h1><p>리뷰 한 편이 한 줄입니다. 어디까지 갔는지 보고 늦는 것을 찾습니다.</p>'
      : '<h1>진행 현황</h1><p>글 한 편이 한 줄입니다. 어디까지 갔는지 보고 늦는 글을 찾습니다.</p>';

    /* 상태 칩을 갈래에 맞게 다시 그립니다 (고른 것은 그대로 둡니다) */
    var box = $('pgStatus');
    if (box) {
      var want = (RV ? PG_RV : PG_BLOG).map(function (x) { return x[0]; }).join(',');
      if (box.dataset.built !== want) {
        var keep = pgPicked();
        box.innerHTML = '<span class="mono">상태 (여러 개 고를 수 있습니다)</span>'
          + (RV ? PG_RV : PG_BLOG).map(function (x) {
            return '<label class="ck"><input type="checkbox" value="' + x[0] + '"'
              + (keep.indexOf(x[0]) >= 0 ? ' checked' : '') + '> ' + x[1] + '</label>';
          }).join('')
          + '<button class="btn btn-s" id="pgClear">전체 보기</button>';
        box.dataset.built = want;
      }
    }
    if ($('pgQ')) $('pgQ').placeholder = RV
      ? '갈래나 이름으로 찾기' : '검색어나 이름으로 찾기';

    pgCommFill();
    var oid = $('pgOrder').value, sel = pgPicked(), q = ($('pgQ').value || '').trim();
    var cm = $('pgComm').value;
    /* 상태를 뺀 거르기(갈래 · 주문 · 찾기) — 위 숫자 칸도 이것으로 셉니다.
       11/20 — 숫자 칸을 누르면 목록이 걸러지므로, 숫자와 걸러진 줄 수가 같아야 합니다.
       (예전 숫자는 갈래 · 찾기를 안 보고 세어 리뷰 글까지 섞일 수 있었습니다) */
    var base = POSTS.filter(function (p) {
      /* 지금 보는 갈래 것만 */
      var o = A.ORDERS.filter(function (x) { return x.id === p.order_id; })[0];
      if (!o || ((o.track || 'blog') === 'review') !== RV) return false;
      if (oid && p.order_id !== oid) return false;
      if (!pgCommOk(p, cm)) return false;
      if (q) {
        var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0];
        var hay = (p.keyword || '') + ' ' + (p.category || '');
        if (hay.indexOf(q) < 0 && (!b || b.name.indexOf(q) < 0)) return false;
      }
      return true;
    });
    var rows = base.filter(function (p) {
      return !sel.length || sel.indexOf(p.status === 'writing' ? 'assigned' : p.status) >= 0;
    });
    rows = pgSortRows(rows);
    PG_ROWS = rows;
    var c = function (s) { return base.filter(function (p) { return p.status === s; }).length; };
    /* 숫자 칸 하나 = 아래 상태 칩 몇 개. 「배정됨」 칩이 writing 까지 함께 거르므로 assigned 하나면 됩니다 */
    /* 이 갈래에 칩이 없는 상태는 뺍니다(리뷰엔 「원고 냄」·「다시 쓰기」가 없음). 남는 것이 없으면 누를 수 없는 칸으로 둡니다 */
    var avail = (RV ? PG_RV : PG_BLOG).map(function (x) { return x[0]; });
    var now = sel.slice().sort().join(',');
    var sp = function (n, label, pick, alert) {
      var ok = pick.split(',').filter(function (s) { return avail.indexOf(s) >= 0; }).sort().join(',');
      return st(n, label, alert, ok, !!ok && ok === now);
    };
    $('pgStats').innerHTML = sp(c('pending'), '담당자 미정', 'pending')
      + sp(c('writing') + c('assigned'), '배정됨', 'assigned')
      + sp(c('rework'), '돌려보낸 글', 'rework', c('rework') > 0)
      + sp(c('submitted') + c('published'), '검수 대기', 'submitted,published')
      + sp(c('verified') + c('paid'), '확인 끝', 'verified,paid');

    $('pgList').innerHTML = rows.length ? '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>#</th><th>노리는 검색어</th><th>업체</th><th>공동체</th><th>누가</th>'
      + '<th>어디까지</th><th style="min-width:150px">날짜</th><th></th></tr></thead><tbody>'
      + rows.slice(0, 300).map(function (p) {
        var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0];
        var late = A.duePast(p.due_date)
          && ['pending', 'assigned', 'writing', 'rework'].indexOf(p.status) >= 0;
        return '<tr' + (p.status === 'rework' ? ' class="sent"' : '') + '>'
          + '<td class="mono">' + (p.seq || '') + '</td>'
          + '<td>' + esc(p.keyword || '') + '</td>'
          + '<td class="mono">' + esc(orderName(p.order_id)) + '</td>'
          + '<td class="mono">' + (b ? esc(A.commName(b.community_id)) : '-') + '</td>'
          + '<td>' + (b ? esc(b.name) : '<span style="color:var(--muted)">아직 없음</span>') + '</td>'
          + '<td>' + A.stChip(p.status)
          + (LATE_BY[p.id] ? ' <span class="chip c-bad" title="주문 마감(' + esc(LATE_BY[p.id].deadline) + ')이 지나 이 글 원고료는 없습니다">마감 넘김</span>' : '')
          + (pgReworks(p).length ? ' <button class="chip c-bad" style="cursor:pointer;border:0" data-rwopen="' + p.id + '"'
              + ' title="눌러서 반려 이력 보기">반려 ' + pgReworks(p).length + '번 ▾</button>' : '')
          + '</td>'
          + '<td>' + pgDateCell(p, late) + '</td>'
          + '<td><div class="row" style="gap:6px">'
          + postLink(p.published_url, backSent(p) ? '돌려보낸 글 ↗' : '글 보기 ↗')
          + (fixing(p) ? ' <span class="chip c-wait" title="「글만 고치기」로 돌려보낸 글입니다. 원고는 통과 그대로이고, 블로거가 네이버 글을 고쳐 주소를 다시 넣으면 「올라왔는지 확인」으로 옵니다">↩ 글만 고치는 중</span>'
            : backSent(p) ? ' <span class="chip c-wait" title="한 번 올라갔다가 돌려보낸 글입니다. 블로거가 고쳐서 다시 올려야 합니다 — 위 주소는 돌려보내기 «전» 글입니다">↩ 다시 올려야 함</span>' : '')
          + takeBackBtn(p) + '</div></td></tr>'
          + (pgReworks(p).length ? '<tr class="hide" data-rwrow="' + p.id + '"><td colspan="8" style="background:var(--ground)">'
              + pgReworkHtml(p) + '</td></tr>' : '');
      }).join('') + '</tbody></table></div>'
      + (rows.length > 300 ? '<div class="mono" style="margin-top:8px">앞의 300개만 보여드립니다. 필터를 좁혀 주세요.</div>' : '')
      : A.empty('해당하는 글이 없습니다.');

    renderPgCal(rows);
    renderPgLog(base);
    lateBox(base);
    kwChargeBox(oid);
    pgViewPaint();
  }

  /* ── 올릴 날이 지난 글 ──
     ⚠️ 예전에는 지난 날짜가 그대로 남았습니다. 그러면 밀린 것을 한꺼번에 통과시켰을 때
     여러 편이 같은 날 올라가 「하루 1편」이 깨지고, 같은 학원 글이 한 블로그에 몰립니다.
     → 9/15 날짜 재배치를 없앴습니다(단추 · 통과 때 자동 밀기 둘 다). 올릴 날은 배정 때 정한 날 그대로이고,
     돈이 걸린 날짜는 주문 마감일 하나입니다. 같은 날 몰림은 post_publish 가 막습니다. */
  /* 12/5 — 업체만 보던 것을 위 숫자 칸과 같은 목록(갈래 · 업체 · 공동체 · 찾기)으로 셉니다 */
  function lateBox(base) {
    var box = $('pgLate'); if (!box) return;
    var today = A.today();
    var late = base.filter(function (p) {
      return p.blogger_id && p.publish_on && p.publish_on < today
        && ['assigned', 'writing', 'rework', 'submitted', 'approved'].indexOf(p.status) >= 0;
    });
    if (!late.length) { box.innerHTML = ''; return; }
    var appr = late.filter(function (p) { return p.status === 'approved'; }).length;
    box.innerHTML = '<div class="msg warn" style="margin:0 0 12px">'
      + '<b>올릴 날이 지난 글이 ' + late.length + '편 있습니다.</b>'
      + (appr ? ' 그중 <b>' + appr + '편은 이미 통과</b>해서 블로거가 지금 올리면 됩니다.' : '')
      + '<br><b>날짜는 옮기지 않습니다.</b> 주문 마감일 안에만 올라가면 됩니다. 마감일을 넘기면 업체에 환불하고 그 글 원고료는 없습니다. '
      + '늦어지는 분께는 직접 연락해 주세요. 알림은 올릴 날 다음 날과 주문 마감 3일 전에 한 번씩만 갑니다. '
      + '같은 업체 글이 한 블로그에 같은 날 몰리는 것은 링크를 넣을 때 막습니다.</div>';
  }

  /* ── 검색어 변경 기록 — 학원별로 유료가 몇 건인지 ──
     규칙(9/13) : 학원 요청 + 배정 뒤 = 한 편 3,000원 / 배정 전 = 무료 / 내부 교정 = 항상 무료.
     청구 방법은 아직 안 정했습니다 — 지금은 기록만 보여 줍니다. 학원 화면에는 안 나갑니다. */
  function kwChargeBox(oid) {
    var box = $('pgKw'); if (!box) return;
    var list = KWCHG.filter(function (c) { return !oid || c.order_id === oid; });
    if (!list.length) { box.innerHTML = ''; return; }
    var by = {};
    list.forEach(function (c) {
      var g = by[c.order_id] = by[c.order_id] || { paid: 0, fee: 0, free: 0, ours: 0, old: 0 };
      if (!c.reason) g.old++;
      else if (c.reason === '내부 교정') g.ours++;
      else if (c.charged) { g.paid++; g.fee += c.fee || 0; }
      else g.free++;
    });
    var ids = Object.keys(by);
    box.innerHTML = '<details class="note" style="margin:0 0 12px">'
      + '<summary style="cursor:pointer"><b>검색어 변경 기록</b> · '
      + ids.map(function (id) {
          var g = by[id];
          return esc(orderName(id)) + ' 유료 <b>' + g.paid + '건</b>' + (g.fee ? '(' + A.won(g.fee) + '원)' : '');
        }).join(' · ')
      + '</summary>'
      + '<div class="mono" style="margin:8px 0">학원 요청 + 배정 뒤 = 한 편 3,000원 · 배정 전 = 무료 · 내부 교정 = 무료. '
      + '청구 방법은 아직 정하지 않아 기록만 남깁니다. 9/13 전 변경은 사유가 없습니다.</div>'
      + '<div class="tblbox tblscroll"><table><thead><tr><th>학원</th><th>학원 요청 · 유료</th>'
      + '<th>학원 요청 · 무료</th><th>내부 교정</th><th>사유 없음(9/13 전)</th></tr></thead><tbody>'
      + ids.map(function (id) {
          var g = by[id];
          return '<tr><td>' + esc(orderName(id)) + '</td><td><b>' + g.paid + '건</b>'
            + (g.fee ? ' <span class="mono">' + A.won(g.fee) + '원</span>' : '') + '</td>'
            + '<td>' + g.free + '건</td><td>' + g.ours + '건</td><td class="mono">' + g.old + '건</td></tr>';
        }).join('') + '</tbody></table></div>'
      + '<div class="tblbox tblscroll" style="margin-top:10px"><table><thead><tr><th>언제</th><th>업체</th>'
      + '<th>예전 → 새로</th><th>바꿀 때</th><th>사유</th></tr></thead><tbody>'
      + list.slice(0, 200).map(function (c) {
          return '<tr><td class="mono">' + A.fdate(c.changed_at) + '</td>'
            + '<td class="mono">' + esc(orderName(c.order_id)) + '</td>'
            + '<td>' + esc(c.keyword_from || '-') + ' → <b>' + esc(c.keyword_to || '-') + '</b></td>'
            + '<td class="mono">' + esc((A.ST[c.status_at] || [c.status_at])[0]) + '</td>'
            + '<td>' + (c.reason ? esc(c.reason) : '<span class="mono">-</span>')
            + (c.charged ? ' <span class="chip c-wait">유료</span>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div></details>';
  }

  /* 목록 / 달력 고르기 */
  var PG_VIEW = 'list';
  /* ══ 올린 글 성과 모아 보기 (2027-01-01) ══
     블로거가 낸 조회수 · 공감 · 댓글 · 캡처. 어떤 글이 들어오는지는 서버 stats_admin_list 가 정합니다.
     위의 업체 · 공동체 · 찾기 칸은 걸리고 상태 칩은 안 걸립니다. */
  function renderPgStat() {
    var box = $('pgStat'); if (!box) return;
    var oid = $('pgOrder').value, cm = $('pgComm').value, q = ($('pgQ').value || '').trim();
    var who = function (id) { return A.PEOPLE.filter(function (x) { return x.id === id; })[0] || {}; };
    var rows = PSTATS.filter(function (r) {
      if (oid && r.order_id !== oid) return false;
      if (!pgCommOk(r, cm)) return false;
      return !q || (r.keyword || '').indexOf(q) >= 0 || (who(r.blogger_id).name || '').indexOf(q) >= 0;
    });
    if (!rows.length) {
      box.innerHTML = A.empty(PSTATS.length ? '고른 조건에 맞는 글이 없습니다.'
        : '아직 성과를 받는 주문이 없습니다. 2027년 1월 1일 뒤에 마감하는 주문부터, 마감 11일 뒤에 열립니다.');
      return;
    }
    var by = {}, keys = [];
    rows.forEach(function (r) { if (!by[r.order_id]) { by[r.order_id] = []; keys.push(r.order_id); } by[r.order_id].push(r); });
    box.innerHTML = keys.map(function (k) {
      var g = by[k], got = g.filter(function (r) { return r.submitted_at; });
      var sum = function (f) { return won(got.reduce(function (a, r) { return a + r[f]; }, 0)); };
      var o = A.ORDERS.filter(function (x) { return x.id === k; })[0];
      var ppl = {}, left = {};
      g.forEach(function (r) { ppl[r.blogger_id] = 1; if (!r.submitted_at) left[r.blogger_id] = 1; });
      var names = Object.keys(left).map(function (id) { return who(id).name || '-'; }).sort();
      return '<div class="card" style="margin-bottom:14px"><b style="font-size:15px">' + esc(o ? orderLabel(o) : g[0].academy_name) + '</b>'
        + ' <span class="mono">주문 마감 ' + esc(g[0].deadline) + '</span>'
        + '<div style="margin:8px 0">낸 글 <b>' + got.length + '</b> / ' + g.length + '편 · 조회수 <b>' + sum('views')
        + '</b> · 공감 <b>' + sum('likes') + '</b> · 댓글 <b>' + sum('comments') + '</b></div>'
        + (names.length ? '<div class="mono" style="margin-bottom:10px">아직 덜 낸 사람 ' + names.length + '명 / ' + Object.keys(ppl).length + '명 : '
          + esc(names.join(', ')) + '</div>' : '<div class="mono" style="margin-bottom:10px">모두 냈습니다</div>')
        + '<div class="tblbox tblscroll"><table><thead><tr><th>번호</th><th>블로거</th><th>검색어</th><th>조회수</th><th>공감</th><th>댓글</th><th>캡처</th><th>낸 때</th></tr></thead><tbody>'
        + g.map(function (r) {
          var s = !!r.submitted_at, n = function (f) { return '<td class="num">' + (s ? won(r[f]) : '—') + '</td>'; };
          return '<tr><td class="num">' + esc(String(r.seq || '')) + '</td><td>' + esc(who(r.blogger_id).name || '-') + '</td><td>'
            + (r.published_url ? '<a href="' + esc(r.published_url) + '" target="_blank" rel="noopener">' + esc(r.keyword || '') + ' ↗</a>' : esc(r.keyword || '')) + '</td>'
            + n('views') + n('likes') + n('comments')
            + '<td>' + (s ? '<button class="btn btn-s" data-pgshots="' + r.post_id + '">' + r.shots.length + '장</button>' : '—') + '</td>'
            + '<td class="mono">' + (s ? A.fdt(r.submitted_at) + (r.updated_at ? '<br>' + A.fdt(r.updated_at) + ' 고침' : '')
              : r.due_on < A.today() ? '기한 지남' : esc(r.due_on) + '까지') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }).join('');
  }

  /* ══ 강의용 주문 (2027-01-01) ══ 교육에서 보여 주는 가짜 주문. 목록 · 통계 · 정산 어디에도 안 섞이고 여기에만 나옵니다 */
  function renderLecture() {
    var box = $('lecBox'); if (!box) return;
    if (!LECTURE.length || !A.IS_OWNER || (A.TRACK || 'blog') === 'review') { box.innerHTML = ''; return; }
    var o = LECTURE[0], day = new Date(Date.parse(o.deadline + 'T00:00:00Z') + 12 * 86400000).toISOString().slice(0, 10);
    box.innerHTML = '<div class="card" style="margin-top:22px;border-style:dashed"><b>강의용 주문</b> <span class="chip c-info">교육에서 보여 주는 가짜 주문</span>'
      + '<p class="mono" style="margin:8px 0">' + esc(o.academy_name) + ' · ' + o.total_qty + '편 · 글을 맡은 계정의 블로거 화면 「할 일」과 「글 쓰기」 4단계(성과 내기)에만 보입니다. '
      + '알림톡 · 정산 · 통계 · 고객 화면에는 나가지 않습니다.</p>'
      + '<div class="row"><label class="mono" for="lecDay">강의 날</label><input class="inp" type="date" id="lecDay" style="width:auto" value="' + esc(day) + '">'
      + '<button class="btn btn-s" id="lecReset">이 날짜로 맞추고 낸 숫자 비우기</button>'
      + '<button class="btn btn-s" id="lecDel" style="color:var(--bad)"><i class="ic i-trash-2"></i> 강의용 주문 지우기</button></div></div>';
    var run = async function (btn, fn, args, msg) {
      btn.disabled = true;
      try {
        var paths = await A.rpc(fn, args) || [], bad = false;
        if (paths.length) { var rm = await A.sb.storage.from('request-photos').remove(paths); bad = !!rm.error; }
        A.toast(bad ? msg + '. 캡처 파일은 못 지웠습니다' : msg); await A.loadAdmin();
      } catch (e) { A.toast('실패: ' + e.message); btn.disabled = false; }
    };
    $('lecReset').onclick = function () {
      var d = $('lecDay').value; if (!d) { A.toast('강의 날짜를 골라 주세요'); return; }
      if (confirm('강의 날을 ' + d + ' 로 맞추고, 강의용 주문에 낸 숫자와 캡처를 비울까요?')) run(this, 'lecture_order_reset', { p_day: d }, '강의 날짜에 맞췄습니다');
    };
    $('lecDel').onclick = function () {
      if (confirm('강의용 주문과 글, 낸 숫자와 캡처를 모두 지울까요?\n되돌릴 수 없습니다.')) run(this, 'lecture_order_delete', {}, '강의용 주문을 지웠습니다');
    };
  }

  function pgViewPaint() {
    document.querySelectorAll('[data-pgview]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.pgview === PG_VIEW);
    });
    var l = $('pgList'), c = $('pgCal'), g = $('pgLog');
    if (l) l.classList.toggle('hide', PG_VIEW !== 'list');
    if (c) c.classList.toggle('hide', PG_VIEW !== 'cal');
    if (g) g.classList.toggle('hide', PG_VIEW !== 'log');
    if ($('pgStat')) { $('pgStat').classList.toggle('hide', PG_VIEW !== 'stat'); if (PG_VIEW === 'stat') renderPgStat(); }
    if ($('pgSort')) $('pgSort').classList.toggle('hide', PG_VIEW !== 'list');
    var hint = $('pgViewHint');
    if (hint) hint.textContent = PG_VIEW === 'cal' ? PG_CALSUM
      : PG_VIEW === 'log' ? '업체 · 공동체 · 검색은 걸리고, 위 상태 칩은 이 보기에 안 걸립니다'
      : PG_VIEW === 'stat' ? '주문 마감 11일 뒤부터 블로거가 냅니다 · 위 상태 칩은 이 보기에 안 걸립니다' : '';
  }
  $('pgOrder').onchange = renderProgress;
  $('pgStatus').addEventListener('change', renderProgress);
  $('pgStatus').addEventListener('click', function (e) {
    if (e.target && e.target.id === 'pgClear') {
      document.querySelectorAll('#pgStatus input').forEach(function (c) { c.checked = false; });
      renderProgress();
    }
  });
  /* ⚠️ 「전체 보기」(#pgClear) 는 갈래에 따라 #pgStatus 안에 그때그때 그려집니다.
     그래서 여기서 $('pgClear') 로 직접 붙이면 안 됩니다 — 페이지가 열리는 시점엔
     아직 없는 요소라 null 이고, 거기서 터지면 이 파일의 아래쪽이 통째로 안 돌아갑니다.
     (실제로 그래서 「4 리뷰 만들기 →」 버튼과 주소 모음이 죽어 있었습니다.)
     누르는 것은 바로 위 #pgStatus 위임 처리기가 이미 받고 있습니다. */
  $('pgQ').oninput = renderProgress;
  $('pgComm').onchange = renderProgress;
  $('pgSort').onchange = renderProgress;

  /* ══ 검수 순서 · 날짜 · 반려 기록 (2026-12-06 · 블로그-1206-1 · 이은총 님 요청) ══
     기록 = PLOGS(blog_post_logs 중 원고 냄 · 통과 · 반려) + 글의 submitted_at · reviewed_at · published_at · verified_at.
     검수 일 세 가지 : 통과 = 원고 냄 → 원고 통과 / 반려 = 원고 냄 → 다시 쓰기 / 돌려보냄 = 올라간 글 → 다시 쓰기.
     🔴 개인 정보(전화번호 · 이메일)는 넣지 않습니다 — 이름 · 업체 · 글 번호 · 검색어 · 단계 · 날짜 · 사유만. */
  function pgKind(l) {
    if (l.to_status === 'approved' && l.from_status === 'submitted') return 'pass';
    if (l.to_status === 'rework' && l.from_status === 'published') return 'back';
    if (l.to_status === 'approved' && l.from_status === 'published') return 'fix';   /* 글만 고치기 (12/11) */
    if (l.to_status === 'rework') return 'rework';
    return '';
  }
  function pgLogsOf(p) { return PLOG_BY[p.id] || []; }
  /* 반려 이력 — 기록(PLOGS)이 있으면 그것을, 없으면 예전처럼 post_rework_history(REWORKS)를 씁니다 */
  function pgReworks(p) {
    var a = pgLogsOf(p).filter(function (l) { return l.to_status === 'rework' || pgKind(l) === 'fix'; });
    return a.length ? a : (REWORKS[p.id] || []);
  }
  function pgDates(p) {
    var L = pgLogsOf(p);
    var subs = L.filter(function (l) { return l.to_status === 'submitted'; });
    var pass = L.filter(function (l) { return pgKind(l) === 'pass'; });
    var revs = L.filter(function (l) { return pgKind(l); });
    var passed = ['approved', 'published', 'verified', 'paid'].indexOf(p.status) >= 0;
    return {
      firstSub: subs.length ? subs[0].at : (p.submitted_at || null),
      lastSub: p.submitted_at || (subs.length ? subs[subs.length - 1].at : null),
      pass: pass.length ? pass[pass.length - 1].at : (passed ? p.reviewed_at || null : null),
      lastRev: revs.length ? revs[revs.length - 1].at : (p.reviewed_at || null)
    };
  }
  function pgKstDay(ts) {
    var t = Date.parse(ts || ''); return isNaN(t) ? '' : new Date(t + A.KST).toISOString().slice(0, 10);
  }
  function pgShort(ts) { var d = pgKstDay(ts); return d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : ''; }
  /* 날짜 칸 — 있는 것만 줄을 나눠 쌓습니다 */
  function pgDateCell(p, late) {
    var d = pgDates(p), out = [];
    var line = function (label, v, style) {
      out.push('<div class="mono nw"' + (style ? ' style="' + style + '"' : '') + '>' + label + ' ' + v + '</div>');
    };
    if (p.due_date) line('원고 마감', pgShort(p.due_date), late ? 'color:var(--bad)' : '');
    if (d.firstSub) line('원고 냄', pgShort(d.firstSub)
      + (d.lastSub && pgKstDay(d.lastSub) !== pgKstDay(d.firstSub) ? ' 처음 · ' + pgShort(d.lastSub) + ' 마지막' : ''));
    if (d.pass) line('통과', pgShort(d.pass));
    if (p.publish_on) line('올릴 날', pgShort(p.publish_on));
    if (p.published_at) line('올림', pgShort(p.published_at));
    if (p.verified_at) line('확인 끝', pgShort(p.verified_at), 'color:var(--ok)');
    return out.join('') || '<span class="mono">-</span>';
  }
  function pgReworkHtml(p) {
    var list = pgReworks(p);
    return '<div class="mono" style="margin-bottom:4px"><b>반려 이력</b> · ' + esc(orderName(p.order_id))
      + (p.seq ? ' #' + p.seq : '') + ' 「' + esc(p.keyword || '') + '」</div>'
      + list.map(function (h, i) {
          var r = (h.reasons || []).join(', ');
          return '<div style="margin:3px 0"><b style="color:var(--bad)">'
            + (h.from_status === 'published' ? (h.to_status === 'approved' ? '돌려보냄(올라간 글 · 글만 고치기)' : '돌려보냄(올라간 글 · 원고부터 다시)') : (i + 1) + '차 반려') + '</b> '
            + '<span class="mono">' + A.fdt(h.at) + (staffName(h.actor) ? ' · ' + esc(staffName(h.actor)) : '') + '</span>'
            + (r ? '<br><span class="mono">사유 · ' + esc(r) + '</span>' : '')
            + (h.note ? '<br><span class="mono">남길 말 · “' + esc(h.note) + '”</span>' : '')
            + (!r && !h.note ? '<br><span class="mono">사유 · 메모 없음</span>' : '') + '</div>';
        }).join('');
  }
  /* 정렬 — 최근 먼저, 날짜가 없는 글은 뒤로 */
  function pgSortRows(rows) {
    var how = ($('pgSort') || {}).value || 'seq';
    if (how === 'seq') return rows;
    var key = function (p) {
      if (how === 'review') return pgDates(p).lastRev || '';
      if (how === 'submit') return pgDates(p).lastSub || '';
      return p.published_at || '';
    };
    return rows.map(function (p, i) { return { p: p, k: key(p), i: i }; })
      .sort(function (a, b) {
        if (!a.k !== !b.k) return a.k ? -1 : 1;
        return String(b.k).localeCompare(String(a.k)) || a.i - b.i;
      }).map(function (x) { return x.p; });
  }

  /* ── 검수 기록 보기 — 검수 일을 일어난 순서대로(최근이 위) ── */
  var PG_LK = 'all', PG_LP = 'month';
  var RJ_KNOWN = ['다른 글과 내용이 겹칩니다', '분량이 모자랍니다 (1,200자 미만)', '사진이 모자랍니다 (2장 미만)',
    '제목에 정해준 검색어가 없습니다', '전화번호·주소가 틀렸습니다', '광고 표시 문구가 글 첫 줄에 없습니다',
    '직접 다녀온 것처럼 썼습니다', '주신 자료에 없는 내용을 지어냈습니다',
    /* 옛 문구 — 12/21 전 기록이 「기타」로 빠지지 않게 남겨 둡니다 (블로그-1221-1) */
    '광고 표기가 빠졌습니다', '광고 표시 문구가 없습니다'];   /* index.html 돌려보내기 칩(.rj)과 같은 글자 */
  function renderPgLog(base) {
    var box = $('pgLog'); if (!box) return;
    var ids = {}; base.forEach(function (p) { ids[p.id] = p; });
    var today = A.today(), from = '';
    if (PG_LP === 'month') from = today.slice(0, 8) + '01';
    else if (PG_LP === 'week') {
      var dw = new Date(today + 'T00:00:00Z').getUTCDay();             /* 월요일부터 */
      from = new Date(Date.parse(today + 'T00:00:00Z') - ((dw + 6) % 7) * 86400000).toISOString().slice(0, 10);
    }
    /* 반려 몇 차인지 — 글마다 다시 쓰기로 간 순서 */
    var nth = {};
    Object.keys(PLOG_BY).forEach(function (pid) {
      var n = 0; PLOG_BY[pid].forEach(function (l) { if (l.to_status === 'rework') nth[l.id] = ++n; });
    });
    var ev = PLOGS.filter(function (l) {
      return ids[l.post_id] && pgKind(l) && (!from || pgKstDay(l.at) >= from);
    });
    var rw = ev.filter(function (l) { return pgKind(l) !== 'pass'; });
    var nPass = ev.length - rw.length, nBack = rw.filter(function (l) { return pgKind(l) === 'back' || pgKind(l) === 'fix'; }).length;
    var nFix = rw.filter(function (l) { return pgKind(l) === 'fix'; }).length;

    /* 반려 사유 순위 — 고른 칩 글자는 그대로, 직접 적은 것은 「기타」 */
    var cnt = {}, etc = 0, none = 0;
    rw.forEach(function (l) {
      var rs = l.reasons || [];
      if (!rs.length) { none++; return; }
      var hadEtc = false;
      rs.forEach(function (r) {
        if (RJ_KNOWN.indexOf(r) >= 0 || UNV_REASONS.indexOf(r) >= 0) cnt[r] = (cnt[r] || 0) + 1; else hadEtc = true;
      });
      if (hadEtc) etc++;
    });
    var rank = Object.keys(cnt).map(function (k) { return [k, cnt[k]]; });
    if (etc) rank.push(['기타(직접 적은 사유)', etc]);
    rank.sort(function (a, b) { return b[1] - a[1]; });

    var shown = ev.filter(function (l) {
      return PG_LK === 'all' || (PG_LK === 'pass' ? pgKind(l) === 'pass' : pgKind(l) !== 'pass');
    }).slice().reverse();
    var btn = function (attr, v, cur, label) {
      return '<button ' + attr + '="' + v + '"' + (v === cur ? ' class="on"' : '') + '>' + label + '</button>';
    };
    box.innerHTML = '<div class="row" style="margin-bottom:10px;gap:10px">'
      + '<div class="chips">' + btn('data-pglk', 'all', PG_LK, '전체') + btn('data-pglk', 'pass', PG_LK, '통과만')
      + btn('data-pglk', 'rework', PG_LK, '반려만') + '</div>'
      + '<div class="chips">' + btn('data-pglp', 'week', PG_LP, '이번 주') + btn('data-pglp', 'month', PG_LP, '이번 달')
      + btn('data-pglp', 'all', PG_LP, '전체 기간') + '</div></div>'
      + '<div class="note" style="margin-bottom:12px"><b>' + (PG_LP === 'week' ? '이번 주' : PG_LP === 'month' ? '이번 달' : '전체 기간')
      + (pgCommLabel() ? ' · ' + esc(pgCommLabel()) : '') + '</b> · 통과 ' + nPass + '건 · 반려 ' + (rw.length - nBack) + '건'
      + (nBack ? ' · 올라간 글 돌려보냄 ' + nBack + '건' + (nFix ? ' (글만 고치기 ' + nFix + ')' : '') : '')
      + (rank.length ? '<div style="margin-top:6px"><b>반려 사유 순위</b> · ' + rank.map(function (x) {
          return esc(x[0]) + ' <b>' + x[1] + '</b>';
        }).join(' · ') + (none ? ' <span class="mono">(사유 없이 메모만 ' + none + '건)</span>' : '') + '</div>'
        : rw.length ? '<div class="mono" style="margin-top:6px">반려 ' + rw.length + '건 모두 사유 없이 메모만 있습니다</div>' : '')
      + '</div>'
      + (shown.length ? '<div class="tblbox tblscroll"><table><thead><tr><th>언제</th><th>결과</th><th>검수자</th>'
        + '<th>글</th><th>블로거</th><th style="min-width:160px">사유</th><th>남길 말</th><th>지금</th></tr></thead><tbody>'
        + shown.slice(0, 300).map(function (l) {
            var p = ids[l.post_id], k = pgKind(l);
            var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0];
            return '<tr><td class="mono nw">' + A.fdt(l.at) + '</td>'
              + '<td>' + (k === 'pass' ? '<span class="chip c-ok">통과</span>'
                : k === 'back' ? '<span class="chip c-bad">돌려보냄 · 원고부터</span>'
                : k === 'fix' ? '<span class="chip c-wait">돌려보냄 · 글만 고치기</span>'
                : '<span class="chip c-bad">반려 ' + (nth[l.id] || '') + '차</span>') + '</td>'
              + '<td>' + esc(staffName(l.actor) || '-') + '</td>'
              + '<td>' + esc(orderName(p.order_id)) + (p.seq ? ' #' + p.seq : '') + ' 「' + esc(p.keyword || p.category || '') + '」</td>'
              + '<td>' + (b ? esc(b.name) + ' <span class="mono">(' + esc(A.commName(b.community_id)) + ')</span>' : '-') + '</td>'
              + '<td class="mono">' + esc((l.reasons || []).join(', ') || '-') + '</td>'
              + '<td class="mono">' + (l.note ? '“' + esc(l.note) + '”' : '-') + '</td>'
              + '<td>' + A.stChip(p.status) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        + (shown.length > 300 ? '<div class="mono" style="margin-top:8px">최근 300건만 보여드립니다. 기간이나 공동체를 좁혀 주세요.</div>' : '')
        : A.empty(ev.length ? '이 기간에 고른 결과의 기록이 없습니다.' : '이 기간에 검수한 기록이 없습니다.'));
  }
  A._pgLogTest = { kind: pgKind, dates: pgDates, sort: pgSortRows };   /* 시험용 */

  /* ── 공동체로 거르기 (2026-12-05 · 블로그-1205-1 · 이은총 님 요청) ──
     담당 블로거의 공동체(community_id)로 거릅니다. 담당자 미정 글은 공동체를 고르면 빠집니다.
     「ESC」 = 공동체가 비어 있는 사람(직원 등 — A.commName 과 같은 기준).
     담당 공동체가 있는 검수자(관리자 아님)는 처음 열 때 자기 공동체가 골라져 있습니다(바꿔도 됩니다). */
  var PG_COMM_INIT = false;
  function pgCommFill() {
    var el = $('pgComm'); if (!el) return;
    var keep = el.value, mine = A.MY_COMMS || [];
    el.innerHTML = '<option value="">전체 공동체</option>'
      + (mine.length > 1 ? '<option value="mine">내 담당 공동체 (' + mine.length + '곳)</option>' : '')
      + (A.COMMS || []).map(function (c) {
          return '<option value="' + c.id + '">' + esc(c.name) + '</option>';
        }).join('')
      + '<option value="esc">ESC (직원 · 공동체 없음)</option>';
    if (!PG_COMM_INIT) {
      PG_COMM_INIT = true;
      if (!A.IS_ADMIN && mine.length) keep = mine.length > 1 ? 'mine' : mine[0];
    }
    if (keep && Array.prototype.some.call(el.options, function (o) { return o.value === keep; })) el.value = keep;
  }
  function pgCommOk(p, cm) {
    if (!cm) return true;
    var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0];
    if (!b) return false;
    if (cm === 'esc') return !b.community_id;
    if (cm === 'mine') return (A.MY_COMMS || []).indexOf(b.community_id) >= 0;
    return b.community_id === cm;
  }
  function pgCommLabel() {
    var cm = ($('pgComm') || {}).value || '';
    if (!cm) return '';
    if (cm === 'esc') return 'ESC';
    if (cm === 'mine') return (A.MY_COMMS || []).map(function (id) { return A.commName(id); }).join(' · ');
    return A.commName(cm);
  }

  /* ── 카톡으로 보낼 글 (2026-12-05 · 블로그-1205-1) ──
     지금 거른 목록(PG_ROWS)을 블로거별로 묶어 글로 만듭니다. 안 끝난 글 먼저, 확인 끝난 글은 뺍니다.
     🔴 전화번호 · 이메일 같은 개인 정보는 넣지 않습니다 — 이름 · 업체 · 글 번호 · 검색어 · 단계 · 날짜 · 올린 글 주소만. */
  function pgMd(d) { d = String(d || '').slice(0, 10); return d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : ''; }
  function pgKakaoText() {
    var RV = (A.TRACK || 'blog') === 'review', today = A.today(), oid = $('pgOrder').value;
    var rows = PG_ROWS.filter(function (p) { return p.status !== 'cancelled'; });
    var fin = rows.filter(function (p) { return p.status === 'verified' || p.status === 'paid'; });
    var open = rows.filter(function (p) { return fin.indexOf(p) < 0; });
    /* 마감 지남 = 원고 마감이 지났는데 아직 원고를 안 낸 글(목록의 빨간 마감일과 같은 기준)
       올릴 날 지남 = 올릴 날이 지났는데 아직 안 올라간 글(위 「올릴 날이 지난 글」 상자와 같은 기준) */
    var lateDue = function (p) {
      return A.duePast(p.due_date) && ['pending', 'assigned', 'writing', 'rework'].indexOf(p.status) >= 0;
    };
    var latePub = function (p) {
      return !lateDue(p) && p.blogger_id && p.publish_on && p.publish_on < today
        && ['assigned', 'writing', 'rework', 'submitted', 'approved'].indexOf(p.status) >= 0;
    };
    var nDue = open.filter(lateDue).length, nPub = open.filter(latePub).length;
    var cl = pgCommLabel();
    var out = ['[' + [cl || '전체 공동체', oid ? orderName(oid) : '', (RV ? '리뷰' : '블로그') + ' 진행 현황',
      (+today.slice(5, 7)) + '월 ' + (+today.slice(8, 10)) + '일 기준'].filter(Boolean).join(' · ') + ']'];
    out.push(open.length
      ? '아직 안 끝난 ' + (RV ? '리뷰' : '글') + ' ' + open.length + '편'
        + ((nDue || nPub) ? ' (그중 ' + [nDue ? '마감 지난 글 ' + nDue + '편' : '', nPub ? '올릴 날 지난 글 ' + nPub + '편' : '']
            .filter(Boolean).join(' · ') + ')' : '')
      : '아직 안 끝난 ' + (RV ? '리뷰' : '글') + '이 없습니다.');

    var line = function (p) {
      var st = (A.ST[p.status] || [p.status])[0], tail = '';
      var due = p.due_date ? '원고 마감 ' + pgMd(p.due_date) : '', pub = p.publish_on ? '올릴 날 ' + pgMd(p.publish_on) : '';
      if (p.status === 'approved') tail = p.publish_on ? ' → ' + pgMd(p.publish_on) + ' 올릴 날' : ' → 지금 올리면 됩니다';
      else if (p.status === 'submitted') tail = ' → 검수 기다림' + (pub ? ' · ' + pub : '');
      else if (p.status === 'published') tail = ' → ' + (p.published_at ? pgMd(p.published_at) + ' 올림' : '올림');
      else { var t = [due, pub].filter(Boolean).join(' · '); tail = t ? ' → ' + t : ''; }
      return ' · ' + orderName(p.order_id) + (p.seq ? ' #' + p.seq : '') + ' 「' + (p.keyword || p.category || '') + '」 '
        + st + tail + (lateDue(p) ? ' ⚠ 마감 지남' : latePub(p) ? ' ⚠ 올릴 날 지남' : '')
        + (p.published_url && p.status === 'published' ? '\n    ' + p.published_url : '');
    };
    var groups = {};
    open.forEach(function (p) { (groups[p.blogger_id || ''] = groups[p.blogger_id || ''] || []).push(p); });
    var nameOf = function (id) { return (A.PEOPLE.filter(function (x) { return x.id === id; })[0] || {}).name || '(이름 없음)'; };
    Object.keys(groups).sort(function (a, b) {
      if (!a) return 1; if (!b) return -1;              /* 담당자 미정은 맨 뒤 */
      return nameOf(a).localeCompare(nameOf(b), 'ko');
    }).forEach(function (id) {
      var list = groups[id].slice().sort(function (a, b) {
        return String(a.publish_on || a.due_date || '9999').localeCompare(String(b.publish_on || b.due_date || '9999'))
          || (a.seq || 0) - (b.seq || 0);
      });
      out.push('');
      /* 공동체를 안 골랐으면 이름 옆에 공동체를 붙입니다 — 누구 소속인지 알아야 그 공동체에 넘깁니다 */
      var pb = id && A.PEOPLE.filter(function (x) { return x.id === id; })[0];
      out.push('▶ ' + (id ? nameOf(id) + ' 님' + (!$('pgComm').value && pb ? ' · ' + A.commName(pb.community_id) : '') : '담당자 미정')
        + ' (' + list.length + '편)');
      list.forEach(function (p) { out.push(line(p)); });
    });
    if (fin.length) { out.push(''); out.push('(확인 끝난 ' + (RV ? '리뷰' : '글') + ' ' + fin.length + '편은 뺐습니다)'); }
    return out.join('\n');
  }
  $('btnKakao').onclick = function () {
    if (!PG_ROWS.length) { A.toast('보낼 글이 없습니다'); return; }
    copyText(pgKakaoText(), '카톡으로 보낼 글을 복사했습니다. 카톡 창에 붙여 넣으세요');
  };
  A._pgKakaoText = pgKakaoText;     /* 시험용 — 화면에서 글을 미리 보려고 */
  /* 11/20 — 위 숫자 칸을 누르면 아래 상태 칩을 그 상태로 맞춰 목록을 거릅니다. 같은 칸을 한 번 더 누르면 풉니다.
     (블로그-1120-6 · 숫자만 보이고 «누구에게 어느 글이 갔는지»를 찾느라 헤맴)
     칩을 직접 고르는 것과 같은 길을 씁니다 — 거르는 기준이 하나뿐이어야 숫자와 목록이 어긋나지 않습니다. */
  function pgStatPick(t) {
    var want = t.dataset.pick.split(',');
    var off = t.classList.contains('on');
    document.querySelectorAll('#pgStatus input').forEach(function (c) {
      c.checked = !off && want.indexOf(c.value) >= 0;
    });
    renderProgress();
    var list = $('pgList');
    if (!off && list && list.getBoundingClientRect().top > window.innerHeight * 0.8)
      list.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('pgStats').addEventListener('click', function (e) {
    var t = e.target.closest('[data-pick]'); if (t) pgStatPick(t);
  });
  $('pgStats').addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target.closest('[data-pick]'); if (t) { e.preventDefault(); pgStatPick(t); }
  });

  /* 표를 파일로 — 구글 시트·넘버스·엑셀에서 바로 열립니다 */
  function saveCsv(name, head, body) {
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var csv = [head].concat(body).map(function (r) { return r.map(q).join(','); }).join('\r\n');
    var url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }));
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* 지금 보이는 목록을 파일로 */
  $('btnExport').onclick = function () {
    if (!PG_ROWS.length) { A.toast('내보낼 글이 없습니다'); return; }
    var head = ['업체', '번호', '노리는 검색어', '주차', '공동체', '담당', '상태',
      '원고 마감', '처음 낸 날', '마지막 낸 날', '통과한 날', '올릴 날', '올린 날', '확인 끝',
      '반려 횟수', '마지막 반려 사유', '올린 글 주소', '검색 노출'];
    var day = function (ts) { return pgKstDay(ts); };
    var body = PG_ROWS.map(function (p) {
      var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0];
      var d = pgDates(p), rws = pgReworks(p), last = rws[rws.length - 1];
      return [orderName(p.order_id), p.seq || '', p.keyword || '', p.week ? p.week + '주차' : '',
        b ? A.commName(b.community_id) : '', b ? b.name : '',
        (A.ST[p.status] || [p.status])[0], p.due_date || '',
        day(d.firstSub), day(d.lastSub), day(d.pass), p.publish_on || '', day(p.published_at), day(p.verified_at),
        rws.length || '', last ? ((last.reasons || []).join(', ') || (last.note ? '(메모) ' + last.note : '')) : '',
        p.published_url || '', p.keyword_rank ? A.rankText(p.keyword_rank) : ''];
    });
    var oid = $('pgOrder').value;
    var cl = pgCommLabel();     /* 고른 공동체 이름도 넣습니다 (12/5) */
    saveCsv('ESC 블로그 진행현황 ' + (oid ? orderName(oid) + ' ' : '') + (cl ? cl + ' ' : '') + A.today() + '.csv', head, body);
    A.toast(PG_ROWS.length + '편을 파일로 저장했습니다');
  };

  /* ── 연도 · 달 고르기 ──
     type="month" 입력칸은 사파리 등에서 글자 칸으로 나와 손으로 쳐야 했습니다 (9/18).
     숨은 칸(YYYY-MM)은 그대로 두고 옆에 연도 · 달 목록을 붙입니다. 이번 달 뒤는 고를 수 없습니다. */
  function monthPick(id) {
    var h = $(id); if (!h) return;
    var now = A.thisMonth(), ny = +now.slice(0, 4), nm = +now.slice(5, 7);
    if (!h.value) h.value = now;
    var ys = h._ys, ms = h._ms;
    if (!ys) {
      ys = document.createElement('select'); ms = document.createElement('select');
      ys.className = ms.className = 'inp'; ys.style.width = ms.style.width = 'auto';
      h.parentNode.insertBefore(ys, h); h.parentNode.insertBefore(ms, h);
      h._ys = ys; h._ms = ms;
      var pick = function () {
        var y = +ys.value, mo = +ms.value;
        if (y === ny && mo > nm) mo = nm;
        h.value = y + '-' + (mo < 10 ? '0' : '') + mo;
        monthPick(id);
        h.dispatchEvent(new Event('change'));
      };
      ys.onchange = ms.onchange = pick;
    }
    var y = +h.value.slice(0, 4), mo = +h.value.slice(5, 7), yo = '', mo2 = '';
    for (var i = Math.min(2026, ny); i <= ny; i++) yo += '<option value="' + i + '"' + (i === y ? ' selected' : '') + '>' + i + '년</option>';
    for (var k = 1; k <= (y === ny ? nm : 12); k++) mo2 += '<option value="' + k + '"' + (k === mo ? ' selected' : '') + '>' + k + '월</option>';
    ys.innerHTML = yo; ms.innerHTML = mo2;
  }

  /* ═══ 8 정산 ═══ */
  async function loadPay() {
    monthPick('payMonth');
    var m = $('payMonth').value + '-01';
    CPAY = await A.sel('community_payouts', { eq: { month: m } });
    BPAY = await A.sel('blog_payouts', { eq: { month: m } });
    RPAY = await A.sel('review_payouts', { eq: { month: m } });
    PITEMS = await A.sel('blog_pay_items', { eq: { pay_month: m } });
    PSRC = {};
    (await A.sel('blog_pay_items', { select: 'src' })).forEach(function (x) { PSRC[x.src] = 1; });
    PPAY = await A.sel('partner_payouts', { eq: { month: m } });
    PPITEMS = await A.sel('partner_pay_items', { eq: { pay_month: m } });
    REFUNDS = await A.sel('blog_refunds');
    /* 아직 마감 안 한 달 → 마감을 돌려 본 결과(되돌림)를 그대로 보여 줍니다. 저장되는 것은 없습니다 */
    PAY_PREVIEW = !CPAY.length && !BPAY.length && !RPAY.length && !PPAY.length;
    if (PAY_PREVIEW) {
      try {
        var pv = await A.rpc('payout_preview', { p_month: m }) || {};
        CPAY = pv.cp || []; BPAY = pv.bp || []; RPAY = pv.rp || []; PITEMS = pv.items || [];
        PPAY = pv.pp || []; PPITEMS = pv.pitems || [];
        PITEMS.forEach(function (x) { PSRC[x.src] = 1; });
      } catch (e) { A.toast('미리보기 실패: ' + e.message); }
    }
    renderPay();
  }
  /* 커미션 지급일 = 그 달의 «다음 달 10일» (계약서 제7조) */
  function nextTenth(ym) {
    var y = +String(ym).slice(0, 4), mo = +String(ym).slice(5, 7) + 1;
    if (mo > 12) { mo = 1; y++; }
    return y + '-' + (mo < 10 ? '0' : '') + mo + '-10';
  }
  function renderPay() {
    /* 정산은 갈래를 안 나눕니다 — 사람이 같으니 한 사람에게 한 번만 보냅니다.
       그래서 여기서만은 블로그와 리뷰가 한 표에 같이 잡힙니다. */
    var ptn = $('payTrackNote');
    if (ptn) ptn.innerHTML = '<b>블로그와 리뷰가 함께 잡힙니다.</b> '
      + '한 사람이 두 가지를 다 했어도 공동체로 한 번만 보내야 하기 때문입니다.';
    var mmP = $('payMonth').value, nowM = A.thisMonth();
    var pst = $('payState');
    if (pst) {
      /* 이 달보다 앞 달에 한 일이 섞였는지 — 앞 달을 먼저 마감하면 그 달 몫으로 따로 잡힙니다 */
      var older = PITEMS.filter(function (i) { return !i.void && i.earned_at && A.kstMonth(i.earned_at) < mmP; });
      var olderM = {};
      older.forEach(function (i) { olderM[A.kstMonth(i.earned_at)] = 1; });
      pst.innerHTML = PAY_PREVIEW
        ? '<div class="note warn"><b>마감 전이라 지금까지 한 일로 계산한 금액입니다.</b> '
          + '일이 생길 때마다 금액이 늘어납니다. 저장된 것은 없습니다. '
          + '[이 달 마감하기]를 누르면 이 금액으로 확정됩니다. 그 뒤에 한 일은 다음 달로 넘어갑니다.'
          + (mmP >= nowM ? '<br><i class="ic i-triangle-alert"></i> <b>' + mmP.replace('-', '년 ') + '월이 아직 안 끝났습니다.</b> 달이 끝난 뒤 마감하세요.' : '')
          + (older.length ? '<br><i class="ic i-triangle-alert"></i> 이 중 ' + older.length + '건은 ' + Object.keys(olderM).sort().map(function (k) { return k.replace('-', '년 ') + '월'; }).join(' · ')
            + '에 한 일입니다. 그 달을 먼저 마감하면 그 달 몫으로 따로 잡혀서 세무 신고 달도 맞습니다.' : '')
          + '</div>'
        : '<div class="note"><b>' + mmP.replace('-', '년 ') + '월은 마감된 달입니다.</b> 아래 금액으로 확정되어 있습니다. '
          + '돈을 보낸 공동체가 없으면 [이 달 마감하기]로 다시 계산할 수 있습니다.</div>';
    }

    /* 정산 달 = 그 일을 한 날의 달 (블로거 링크 넣은 날 · 검수자 통과/확인한 날 · 검색어 바꾼 날).
       확인이 늦게 끝나 지난 달에 못 잡힌 것은 다음 마감 때 이 달 명세로 붙습니다. */
    var mm = $('payMonth').value;
    var waiting = POSTS.filter(function (p) {
      return p.status === 'verified' && p.published_at && A.kstMonth(p.published_at) <= mm && !PSRC['post:' + p.id];
    });
    CPAY = CPAY.filter(function (c) { return c.amount + (Number(c.review_amount) || 0) + (c.kw_amount || 0) + (c.ops_amount || 0) > 0; });
    var blogTotal = BPAY.reduce(function (a, b) { return a + b.amount; }, 0);
    var revTotal = RPAY.reduce(function (a, r) { return a + r.amount; }, 0);
    var kwTotal = BPAY.reduce(function (a, b) { return a + (b.kw_amount || 0); }, 0)
      + RPAY.reduce(function (a, r) { return a + (r.kw_amount || 0); }, 0);
    var opsTotal = CPAY.reduce(function (a, c) { return a + (c.ops_amount || 0); }, 0);
    var total = blogTotal + revTotal + kwTotal + opsTotal;
    var mine = {};
    PITEMS.forEach(function (i) { if (i.kind === 'post' && !i.void) mine[i.post_id] = 1; });
    var sale = POSTS.filter(function (p) { return mine[p.id]; })
      .reduce(function (a, p) { return a + (p.sale_rate || 0); }, 0);

    $('payStats').innerHTML = st(blogTotal, '블로거 원고료 (원)') + st(revTotal, '검수 수당 (원)')
      + st(opsTotal, '공동체 운영비 (원)')
      + st(kwTotal, '검색어 변경 보상 (원)')
      + st(Math.max(0, sale - total), '블로그센터 몫 (원)');
    var ws = $('payWait'); if (ws) ws.innerHTML = waiting.length
      ? '<span class="mono">아직 마감에 안 잡힌 글 <b>' + waiting.length + '편</b></span>' : '';
    var lateNoPay = POSTS.filter(function (p) {
      return LATE_BY[p.id] && ['verified', 'paid'].indexOf(p.status) >= 0 && A.kstMonth(p.published_at) === mm;
    }).length;
    var recallPay = PITEMS.filter(function (i) { return i.kind === 'recall' && !i.void; });
    if (ptn && recallPay.length) ptn.innerHTML += '<br><b>원고를 낸 뒤 회수한 글 ' + recallPay.length + '편 · '
      + won(recallPay.reduce(function (a, i) { return a + i.amount; }, 0)) + '원</b>은 약관 제13조⑨ 에 따라 '
      + '그 블로거 원고료에 들어가 있습니다.';
    if (ptn && lateNoPay) ptn.innerHTML += '<br><b>주문 마감을 넘겨 올라온 글 ' + lateNoPay
      + '편</b>은 원고료를 잡지 않았습니다(약관 제13조⑤). 검수 수당은 그대로입니다.';

    /* 어느 계좌로 얼마를 보낼지 한 칸에 —
       공동체 계좌 ← 운영비 / 개인 계좌 ← 원고료 + 검수 수당 + 검색어 보상.
       🔴 개인 계좌가 비어 있으면 나누지 않고 공동체 계좌 한 곳으로 보냅니다
          (교회 없이 개인 영업실장만 있는 곳은 계좌를 하나만 적습니다). */
    function payAcctCell(cm, blogAmt, rv, kw, ops) {
      var comm = [cm.bank_name, cm.bank_no].filter(Boolean).join(' ');
      var pers = [cm.pbank_name, cm.pbank_no].filter(Boolean).join(' ');
      var toPerson = (Number(blogAmt) || 0) + (Number(rv) || 0) + (Number(kw) || 0);
      var toComm = Number(ops) || 0;
      if (!comm && !pers) return '<td class="mono" style="border-left:2px solid var(--line)">계좌 미입력</td>';
      if (!pers) {
        return '<td class="mono" style="border-left:2px solid var(--line)">'
          + '<b>' + won(toComm + toPerson) + '원</b> → 공동체 ' + esc(comm) + '<br>'
          + '<span style="color:var(--muted)">개인 계좌가 없어 한 곳으로 보냅니다</span></td>';
      }
      return '<td class="mono" style="border-left:2px solid var(--line)">'
        + '<b>' + won(toComm) + '원</b> → 공동체 ' + (comm ? esc(comm) : '<span style="color:var(--bad)">계좌 없음</span>')
        + ' <span style="color:var(--muted)">(운영비)</span><br>'
        + '<b>' + won(toPerson) + '원</b> → 개인 ' + esc(pers)
        + ' <span style="color:var(--muted)">(원고료 · 검수 · 검색어)</span></td>';
    }

    $('payList').innerHTML = CPAY.length ? '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>공동체</th><th>인원</th><th>편수</th><th>블로거 지급</th><th>검수 수당</th>'
      + '<th>공동체 운영비</th><th>검색어 보상</th><th>실제 이체액</th>'
      /* 🔴 계좌를 둘로 나눠 보냅니다 (2026-10-15 이은총 님) —
         공동체 운영비는 «공동체 계좌», 나머지 셋(원고료·검수 수당·검색어 보상)은 «개인 계좌».
         교회 없이 개인 영업실장만 있는 곳은 계좌 하나만 적고, 그 한 곳으로 다 보냅니다.
         🔴 실제로 나눠 보내는 것은 이용약관 제13조② 개정이 시행된 뒤부터입니다. */
      + '<th style="border-left:2px solid var(--line)">어느 계좌로 얼마</th>'
      + '<th>상태</th><th></th></tr></thead><tbody>'
      + CPAY.map(function (c) {
        var cm = A.COMMS.filter(function (x) { return x.id === c.community_id; })[0] || {};
        var rv = Number(c.review_amount) || 0, kw = c.kw_amount || 0, ops = c.ops_amount || 0;
        return '<tr class="clickme" data-opencp="' + c.id + '">'
          + '<td><b>' + esc(cm.name || '-') + '</b> <span class="mono">▸ 펼치기</span></td>'
          + '<td class="num">' + c.people_count + '명</td><td class="num">' + c.post_count + '</td>'
          + '<td class="num">' + won(c.amount) + '</td>'
          + '<td class="num">' + (rv ? won(rv) : '<span class="mono">-</span>') + '</td>'
          + '<td class="num">' + (ops ? won(ops) : '<span class="mono">-</span>') + '</td>'
          + '<td class="num">' + (kw ? won(kw) : '<span class="mono">-</span>') + '</td>'
          + '<td class="num"><b>' + won(c.amount + rv + kw + ops) + '</b></td>'
          + payAcctCell(cm, c.amount, rv, kw, ops)
          + '<td>' + (c.status === 'sent' ? '<span class="chip c-ok">보냈음 ' + A.fdate(c.sent_at) + '</span>'
            : PAY_PREVIEW ? '<span class="chip">마감 전</span>' : '<span class="chip c-wait">아직 안 보냄</span>') + '</td>'
          + '<td>' + (c.status === 'sent' ? '' : PAY_PREVIEW ? '<span class="mono">마감 뒤</span>'
            : '<button class="btn btn-s" data-send="' + c.id + '">보냄</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div>'
      : A.empty(PAY_PREVIEW ? '이 달에 한 일이 아직 없습니다.' : '이 달에 보낼 돈이 없습니다.');

    $('payPeople').innerHTML = peopleTable();

    /* 공동체에 안 속한 검수자 — 개별로 보내야 합니다 */
    var loose = RPAY.filter(function (r) { return !r.community_payout && r.amount + (r.kw_amount || 0) > 0; });
    $('payLoose').innerHTML = loose.length
      ? '<div class="sec">공동체에 안 속한 검수자 <small>' + loose.length
        + '명 · 개별로 이체하셔야 합니다</small></div>'
        + '<div class="tblbox tblscroll"><table><thead><tr>'
        + '<th>이름</th><th>원고 통과</th><th>노출 확인</th><th>검색어 변경</th><th>보낼 돈</th></tr></thead><tbody>'
        + loose.map(function (r) {
          return '<tr><td><b>' + esc(staffName(r.staff_id) || '-') + '</b></td>'
            + '<td class="num">' + r.approve_count + '편</td>'
            + '<td class="num">' + r.verify_count + '편</td>'
            + '<td class="num">' + (r.kw_count ? r.kw_count + '건 · ' + won(r.kw_amount) + '원' : '-') + '</td>'
            + '<td class="num"><b>' + won(r.amount + (r.kw_amount || 0)) + '</b></td></tr>';
        }).join('') + '</tbody></table></div>'
      : '';
    /* 공동체에 안 속한 블로거(ESC 직원 등) — 공동체 이체에 안 들어가서 개별로 보내야 합니다.
       ⚠️ 예전엔 이 목록이 없어 이분들 원고료가 정산 화면 어디에도 안 보였습니다 */
    var looseB = BPAY.filter(function (b) { return !b.community_payout && b.amount + (b.kw_amount || 0) > 0; });
    if (looseB.length) $('payLoose').innerHTML += '<div class="sec" style="margin-top:14px">공동체에 안 속한 블로거 <small>'
      + looseB.length + '명 · 개별로 이체하셔야 합니다</small></div>'
      + '<div class="tblbox tblscroll"><table><thead><tr>'
      + '<th>이름</th><th>편수</th><th>원고료</th><th>검색어 보상</th><th>보낼 돈</th></tr></thead><tbody>'
      + looseB.map(function (b) {
        var pp = A.PEOPLE.filter(function (x) { return x.id === b.blogger_id; })[0] || {};
        return '<tr><td><b>' + esc(pp.name || '-') + '</b></td>'
          + '<td class="num">' + b.post_count + '편</td>'
          + '<td class="num">' + won(b.amount) + '</td>'
          + '<td class="num">' + (b.kw_count ? b.kw_count + '편 · ' + won(b.kw_amount) : '-') + '</td>'
          + '<td class="num"><b>' + won(b.amount + (b.kw_amount || 0)) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>';
    /* ── 영업실장 커미션 (계약서 제7조 · 2026-10-27 결정) ──
       🔴 다른 몫과 «달의 기준»이 다릅니다 — 블로거 · 검수는 일한 날, 실장은 «고객이 입금한 날».
          그래서 위 표에 섞지 않고 따로 보여 드립니다. 섞으면 어느 쪽 숫자도 맞지 않습니다.
       🔴 위 「블로그센터 몫」에서 이 돈이 빠져 나갑니다. 다만 두 숫자의 달 기준이 달라
          그 칸에서 바로 깎지 않습니다 (깎으면 틀린 숫자가 됩니다). */
    var ppOn = PPAY.filter(function (p) { return (Number(p.amount) || 0) !== 0; });
    /* 「그 밖」 환불은 우리 잘못인지 고객 취소인지 자료로 가릴 수 없어 자동으로 차감하지 않습니다.
       🔴 서버 payout_close 가 그 달 마감 «자체»를 막습니다 (행정 창 2026-10-28) —
          사람이 「중도 해지」나 「우리 잘못」으로 고쳐야 넘어갑니다.
          「마감 넘김」은 센터가 자동으로 만드는 환불이라 막지 않고 차감도 하지 않습니다. */
    var etcRf = REFUNDS.filter(function (r) {
      if (r.reason !== '그 밖') return false;
      var o = A.ORDERS.filter(function (x) { return x.id === r.order_id; })[0];
      return !!(o && o.partner_id);
    });
    $('payPartner').innerHTML = (ppOn.length || etcRf.length)
      ? '<div class="sec" style="margin-top:14px">영업실장 커미션 <small>'
        + ppOn.length + '명 · 고객이 <b>입금한 달</b>로 잡힙니다 · 다음 달 10일 지급</small></div>'
        + '<div class="note">이 돈은 <b>인투마케팅 몫에서 나갑니다</b>. 블로거 원고료와 검수 수당, 공동체 운영비는 줄지 않습니다. '
        + '공동체 대표가 실장을 겸하면 운영비와 커미션을 둘 다 받습니다. '
        + '고객이 취소해 환불한 편수만 빠집니다. 우리가 마감을 못 지켜 생긴 환불은 계약서 제7조에 따라 그대로 지급합니다. '
        + '커미션은 고객이 실제로 결제한 금액에 매깁니다. 정가와 견주어 깎지 않습니다.</div>'
        + (etcRf.length ? '<div class="note warn"><i class="ic i-circle-alert"></i> 사유가 [그 밖]인 환불 ' + etcRf.length + '건이 실장 주문에 있어 <b>이 달은 마감되지 않습니다.</b> '
          + '우리 잘못인지 고객 취소인지 가릴 수 없는 환불입니다. 이대로 차감했는데 우리 잘못이었다면 실장 돈을 덜 주게 되어 계약서 제7조를 어기게 됩니다. '
          + '고객이 취소했으면 [중도 해지]로, 우리 쪽 사정이면 [우리 잘못]으로 사유를 고쳐 주십시오. 고치면 마감됩니다.</div>' : '')
        + (ppOn.length ? '<div class="tblbox tblscroll"><table><thead><tr>'
        + '<th>영업실장</th><th>주문</th><th>커미션</th><th>지급 예정</th><th>상태</th><th></th></tr></thead><tbody>'
        + ppOn.map(function (pp) {
          var who = (PARTNERS.filter(function (x) { return x.id === pp.partner_id; })[0] || {}).name || '(이름 모름)';
          var det = PPITEMS.filter(function (i) { return i.partner_id === pp.partner_id && !i.void; });
          var lines = det.map(function (i) {
            var o = A.ORDERS.filter(function (x) { return x.id === i.order_id; })[0] || {};
            return (i.kind === 'refund' ? '<i class="ic i-undo-2"></i> 환불 ' : '') + esc(o.academy_name || '-')
              + ' ' + Math.abs(i.qty || 0) + '편 · 기준 ' + won(Math.abs(i.base || 0)) + '원 → '
              + '<b>' + (i.amount < 0 ? '−' : '') + won(Math.abs(i.amount)) + '원</b>'
              + ' <span style="color:var(--muted)">(' + esc(i.earned_at || '') + ' 입금)</span>';
          }).join('<br>');
          return '<tr><td><b>' + esc(who) + '</b></td>'
            + '<td class="mono" style="font-size:13px">' + (lines || '-') + '</td>'
            + '<td class="num"><b>' + won(pp.amount) + '</b></td>'
            + '<td class="mono">' + esc(nextTenth($('payMonth').value)) + '</td>'
            + '<td>' + (pp.status === 'sent'
              ? '<span class="chip c-ok">보냈습니다 ' + esc((pp.sent_at || '').slice(0, 10)) + '</span>'
              : PAY_PREVIEW ? '<span class="chip c-off">마감 전</span>' : '<span class="chip">보낼 차례</span>') + '</td>'
            + '<td>' + (pp.status === 'sent' || PAY_PREVIEW ? ''
              : '<button class="btn btn-s" data-psend="' + pp.id + '">보냈다고 표시</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '')
      : '';
    $('payDetail').innerHTML = '';
  }
  /* ── 사람별로 얼마 ──
     공동체별 표는 「은행에서 얼마를 이체하나」이고, 이 표는 「그 돈이 누구 몫인가」입니다.
     블로거 원고료와 검수 수당을 한 사람 기준으로 합칩니다 (9/20). */
  function payPeopleRows() {
    var map = {};
    function row(id) {
      if (!map[id]) map[id] = { id: id, post: 0, amt: 0, kwc: 0, kw: 0, ap: 0, vf: 0, rev: 0, cp: null };
      return map[id];
    }
    BPAY.forEach(function (b) {
      if (!(b.amount + (b.kw_amount || 0))) return;
      var r = row(b.blogger_id);
      r.post += b.post_count; r.amt += b.amount; r.kwc += b.kw_count || 0; r.kw += b.kw_amount || 0;
      r.cp = r.cp || b.community_payout;
    });
    RPAY.forEach(function (v) {
      if (!(v.amount + (v.kw_amount || 0))) return;
      var r = row(v.staff_id);
      r.ap += v.approve_count; r.vf += v.verify_count; r.rev += v.amount;
      r.kwc += v.kw_count || 0; r.kw += v.kw_amount || 0;
      r.cp = r.cp || v.community_payout;
    });
    return Object.keys(map).map(function (k) {
      var r = map[k];
      var pp = A.PEOPLE.filter(function (x) { return x.id === k; })[0] || {};
      var cp = CPAY.filter(function (c) { return c.id === r.cp; })[0];
      var cm = cp ? (A.COMMS.filter(function (x) { return x.id === cp.community_id; })[0] || {}) : null;
      r.p = pp;
      r.name = pp.name || staffName(k) || '-';
      r.who = [r.post ? '블로거' : '', r.rev ? '검수자' : ''].filter(Boolean).join(' · ');
      r.comm = cm ? cm.name : null;
      r.cpRow = cp || null;
      r.total = r.amt + r.rev + r.kw;
      return r;
    }).filter(function (r) { return r.total > 0; })
      .sort(function (a, b) { return b.total - a.total; });
  }
  function peopleTable() {
    var rows = payPeopleRows();
    if (!rows.length) return '';
    return '<div class="sec" style="margin-top:18px">사람별로 얼마 <small>사람마다 받을 몫입니다. 실제 이체는 위 공동체별로 나갑니다</small></div>'
      + '<div class="tblbox tblscroll"><table><thead><tr><th>이름</th><th>구분</th><th>편수</th><th>원고료</th>'
      + '<th>원고 통과</th><th>노출 확인</th><th>검수 수당</th><th>검색어 보상</th><th>받을 돈</th><th>받는 곳</th></tr></thead><tbody>'
      + rows.map(function (r) {
        return '<tr><td><b>' + esc(r.name) + '</b></td>'
          + '<td><span class="mono">' + esc(r.who) + '</span></td>'
          + '<td class="num">' + (r.post || '-') + '</td>'
          + '<td class="num">' + (r.amt ? won(r.amt) : '-') + '</td>'
          + '<td class="num">' + (r.ap || '-') + '</td>'
          + '<td class="num">' + (r.vf || '-') + '</td>'
          + '<td class="num">' + (r.rev ? won(r.rev) : '-') + '</td>'
          + '<td class="num">' + (r.kw ? won(r.kw) : '-') + '</td>'
          + '<td class="num"><b>' + won(r.total) + '</b></td>'
          + '<td>' + (r.comm ? esc(r.comm) + '<span class="mono"> 로 보냄</span>'
            : '<span class="chip c-wait">개별로 이체</span>') + '</td></tr>';
      }).join('')
      + '<tr><td colspan="8" style="text-align:right"><b>사람에게 나가는 돈 합계</b></td>'
      + '<td class="num"><b>' + won(rows.reduce(function (a, r) { return a + r.total; }, 0)) + '</b></td><td></td></tr>'
      + '</tbody></table></div>'
      + '<p class="mono" style="margin-top:6px">공동체 운영비는 공동체가 쓰는 돈이라 사람별 표에 넣지 않았습니다. '
      + '위 공동체별 표의 공동체 운영비 칸에서 볼 수 있습니다.</p>';
  }

  function openCP(id) {
    var c = CPAY.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var cm = A.COMMS.filter(function (x) { return x.id === c.community_id; })[0] || {};
    var mine = BPAY.filter(function (b) {
      var p = A.PEOPLE.filter(function (x) { return x.id === b.blogger_id; })[0];
      return p && p.community_id === c.community_id && b.amount + (b.kw_amount || 0) > 0;
    });
    $('payDetail').innerHTML = '<div class="crumb"><b style="color:var(--ink)">' + esc(cm.name) + '</b>'
      + '<span class="mono">이 명세를 공동체 리더에게 함께 보내시면 됩니다</span></div>'
      + '<div class="tblbox tblscroll"><table><thead><tr><th>이름</th><th>단계</th><th>편수</th><th>편당</th><th>원고료</th><th>검색어 보상</th><th>금액</th></tr></thead><tbody>'
      + mine.map(function (b) {
        var p = A.PEOPLE.filter(function (x) { return x.id === b.blogger_id; })[0] || {};
        return '<tr><td><b>' + esc(p.name || '-') + '</b></td><td>' + A.lvBadge(p.level || 1) + '</td>'
          + '<td class="num">' + b.post_count + '</td>'
          + '<td class="num">' + won(b.post_count ? Math.round(b.amount / b.post_count) : 0) + '</td>'
          + '<td class="num">' + won(b.amount) + '</td>'
          + '<td class="num">' + (b.kw_count ? b.kw_count + '편 · ' + won(b.kw_amount) : '-') + '</td>'
          + '<td class="num"><b>' + won(b.amount + (b.kw_amount || 0)) + '</b></td></tr>';
      }).join('')
      + '<tr><td colspan="6" style="text-align:right"><b>블로거 지급 합계</b></td>'
      + '<td class="num"><b>' + won(mine.reduce(function (a, b) { return a + b.amount + (b.kw_amount || 0); }, 0)) + '</b></td></tr>'
      + '</tbody></table></div>'

      /* 이 공동체에 속한 검수자들의 수당 */
      + (function () {
        var rv = RPAY.filter(function (r) { return r.community_payout === c.id && r.amount + (r.kw_amount || 0) > 0; });
        if (!rv.length) return '';
        return '<div class="sec">검수 수당 <small>이 공동체에서 검수를 맡으신 분들</small></div>'
          + '<div class="tblbox tblscroll"><table><thead><tr>'
          + '<th>이름</th><th>원고 통과</th><th>노출 확인</th><th>수당</th><th>검색어 변경</th></tr></thead><tbody>'
          + rv.map(function (r) {
            return '<tr><td><b>' + esc(staffName(r.staff_id) || '-') + '</b></td>'
              + '<td class="num">' + r.approve_count + '편</td>'
              + '<td class="num">' + r.verify_count + '편</td>'
              + '<td class="num"><b>' + won(r.amount) + '</b></td>'
              + '<td class="num">' + (r.kw_count ? r.kw_count + '건 · ' + won(r.kw_amount) : '-') + '</td></tr>';
          }).join('')
          + '<tr><td colspan="3" style="text-align:right"><b>검수 수당 합계</b></td>'
          + '<td class="num"><b>' + won(rv.reduce(function (a, r) { return a + r.amount; }, 0)) + '</b></td><td></td></tr>'
          + '</tbody></table></div>';
      })()
      + '<div class="note" style="margin-top:12px">이 공동체로 보낼 <b>실제 이체액</b>은 '
      + '블로거 원고료 ' + won(c.amount) + '원 + 검수 수당 ' + won(c.review_amount || 0) + '원 + 공동체 운영비 '
      + won(c.ops_amount || 0) + '원 + 검색어 변경 보상 ' + won(c.kw_amount || 0) + '원 = <b>'
      + won(c.amount + (c.review_amount || 0) + (c.kw_amount || 0) + (c.ops_amount || 0)) + '원</b> 입니다.<br>'
      + '<b>공동체 운영비</b>는 공동체가 쓰시는 몫입니다. 개인에게 나눠 주는 돈은 아닙니다. '
      + '올라가 확인까지 끝난 글 한 편마다 붙습니다.</div>'
      + (function () {
      })();
  }
  /* ── 정산 내보내기 ──
     주민등록번호·개인 계좌는 블로그 센터에 저장하지 않습니다.
     여기서 뽑은 파일에 시트에서 직접 채워 넣어 세무사에게 넘기는 방식입니다. */
  /* 전화번호는 하이픈을 넣어 내보냅니다 — 숫자만 있으면 넘버스·엑셀이 「수」로 보고 앞의 0을 지웁니다 (9/20) */
  function fmtPhone(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return v || '';
  }
  /* 🔴 「원천징수 대상」은 칸만 만들어 두고 값은 비웁니다 (2026-10-15 행정).
     교회 계좌로 가는 공동체 운영비를 원천징수 없이 지급해도 되는지는 세무사 답을 기다리는 중입니다.
     칸 이름에 판단(「원천징수 없음」 등)을 박으면 답이 반대로 나왔을 때 세무사를 잘못 이끕니다.
     답이 오면 이 칸을 자동으로 채우거나, 세무사가 줄마다 손으로 채웁니다. */
  var PAY_TAIL = ['원천징수 대상 (세무사 확인)', '주민등록번호 (직접 입력)',
                  '원천징수 (직접 입력)', '실지급액 (직접 입력)', '비고'];

  /* ① 개인별 지급대장 — 이 달. 블로거 원고료 + 검수 수당을 한 장에. 세무사에게 넘기는 표 */
  $('btnPayPeople').onclick = function () {
    /* 블로거 원고료와 검수 수당을 한 장에 — 예전엔 블로거만 나와서 검수자 몫이 빠졌습니다 (9/20) */
    var rows = payPeopleRows();
    if (!rows.length) { A.toast('이 달에 보낼 돈이 없습니다'); return; }
    var m = $('payMonth').value + (PAY_PREVIEW ? ' (마감 전 미리보기)' : '');
    var head = ['정산월', '구분', '이름', '전화번호', '이메일(로그인 아이디)', '공동체',
      '단계', '단계 이름', '편수', '편당 평균', '원고료',
      '원고 통과(편)', '노출 확인(편)', '검수 수당', '검색어 변경 보상', '지급액 합계',
      /* 🔴 계좌가 두 벌입니다 (2026-10-15) — 값은 10/15 에 넣었는데 머리글이 빠져 있었습니다 */
      '받는 방법', '지급 상태', '보낸 날',
      '공동체 계좌', '공동체 예금주', '개인 계좌', '개인 예금주'].concat(PAY_TAIL);
    /* 🔴 돈의 성격이 다르면 줄을 나눕니다 (2026-10-15 행정) —
       사람 몫(원고료·검수 수당·검색어 보상)과 공동체 몫(운영비)은 세무 처리가
       달라질 수 있어, 세무사가 줄마다 판단할 수 있어야 합니다.
       운영비는 사람이 아니라 공동체에 가는 돈이라 지급대장에 아예 없었습니다. */
    var opsRows = CPAY.filter(function (c) { return (c.ops_amount || 0) > 0; }).map(function (c) {
      var cm = A.COMMS.filter(function (x) { return x.id === c.community_id; })[0] || {};
      return [m, '공동체 (운영비)', cm.name || '-', fmtPhone(cm.leader_phone), '', cm.name || '',
        '', '', c.post_count || 0, '', 0,
        '', '', 0, 0, c.ops_amount || 0,
        '공동체로',
        c.status === 'sent' ? '보냄' : '아직 안 보냄',
        c.sent_at ? A.fdate(c.sent_at) : '',
        [cm.bank_name, cm.bank_no].filter(Boolean).join(' '), cm.bank_holder || '',
        '', '',
        '', '', '', '', ''];
    });

    var body = rows.map(function (r) {
      var cm = r.comm ? (A.COMMS.filter(function (x) { return x.name === r.comm; })[0] || {}) : {};
      var cp = r.cpRow || {};
      return [m, r.who, r.name, fmtPhone(r.p.phone), r.p.email || '', r.comm || '',
        r.p.level || '', r.p.level ? A.levelOf(r.p.level).name : '',
        r.post || 0, r.post ? Math.round(r.amt / r.post) : 0, r.amt,
        r.ap || 0, r.vf || 0, r.rev, r.kw, r.total,
        r.comm ? '공동체로' : '개별 이체',
        r.comm ? (cp.status === 'sent' ? '보냄' : '아직 안 보냄') : '개별 확인',
        cp.sent_at ? A.fdate(cp.sent_at) : '',
        [cm.bank_name, cm.bank_no].filter(Boolean).join(' '), cm.bank_holder || '',
        [cm.pbank_name, cm.pbank_no].filter(Boolean).join(' '), cm.pbank_holder || '',
        '', '', '', '', ''];
    });
    saveCsv('ESC 블로그 지급대장 ' + m + '.csv', head, body.concat(opsRows));
    A.toast(rows.length + '명 + 공동체 운영비 ' + opsRows.length
      + '줄을 저장했습니다 (블로거 · 검수자 · 공동체)');
  };

  /* ② 공동체 이체 목록 — 이 달. 은행에서 보고 이체하는 표 */
  $('btnPayComm').onclick = function () {
    if (!CPAY.length) { A.toast('이 달에 보낼 돈이 없습니다'); return; }
    var m = $('payMonth').value + (PAY_PREVIEW ? ' (마감 전 미리보기)' : '');
    var head = ['정산월', '공동체', '인원', '편수', '원고료', '검수 수당', '공동체 운영비', '검색어 변경 보상', '보낼 금액',
      /* 🔴 칸 이름에 「원천징수 없음」 같은 판단을 박지 않습니다 (2026-10-15 행정) */
      '공동체 계좌 금액', '개인 계좌 금액',
      '공동체 계좌 은행', '공동체 계좌번호', '공동체 예금주',
      '개인 계좌 은행', '개인 계좌번호', '개인 예금주', '리더 이름', '리더 연락처',
      '담당자', '담당자 연락처', '상태', '보낸 날', '메모'];
    var body = CPAY.map(function (c) {
      var cm = A.COMMS.filter(function (x) { return x.id === c.community_id; })[0] || {};
      return [m, cm.name || '', c.people_count, c.post_count, c.amount, c.review_amount || 0,
        c.ops_amount || 0, c.kw_amount || 0,
        c.amount + (c.review_amount || 0) + (c.kw_amount || 0) + (c.ops_amount || 0),
        /* 개인 계좌가 없으면 나누지 않고 공동체 계좌 한 곳으로 보냅니다 */
        cm.pbank_no ? (c.ops_amount || 0)
          : c.amount + (c.review_amount || 0) + (c.kw_amount || 0) + (c.ops_amount || 0),
        cm.pbank_no ? c.amount + (c.review_amount || 0) + (c.kw_amount || 0) : 0,
        cm.bank_name || '', cm.bank_no || '', cm.bank_holder || '',
        cm.pbank_name || '', cm.pbank_no || '', cm.pbank_holder || '',
        cm.leader_name || '', fmtPhone(cm.leader_phone),
        cm.manager_name || '', fmtPhone(cm.manager_phone),
        c.status === 'sent' ? '보냄' : '아직 안 보냄',
        c.sent_at ? A.fdate(c.sent_at) : '', c.memo || ''];
    });
    saveCsv('ESC 블로그 공동체 이체목록 ' + m + '.csv', head, body);
    A.toast(CPAY.length + '개 공동체를 저장했습니다');
  };

  /* ③ 전체 기간 개인별 누계 — 연말 지급명세서용 */
  $('btnPayYear').onclick = async function () {
    this.disabled = true;
    try {
      var all = await A.sel('blog_payouts', { order: 'month' });
      if (!all.length) { A.toast('정산 기록이 없습니다'); return; }
      var byId = {};
      all.forEach(function (b) {
        var k = b.blogger_id;
        if (!(b.amount + (b.kw_amount || 0))) return;
        if (!byId[k]) byId[k] = { cnt: 0, amt: 0, months: [] };
        var amt = b.amount + (b.kw_amount || 0);
        if (!amt) return;
        byId[k].cnt += b.post_count; byId[k].amt += amt;
        byId[k].months.push(b.month.slice(0, 7) + '(' + b.post_count + '편 ' + won(amt) + '원)');
      });
      var head = ['이름', '전화번호', '이메일(로그인 아이디)', '공동체', '현재 단계',
        '첫 정산월', '마지막 정산월', '정산 개월 수', '누적 편수', '누적 지급액', '월별 내역'].concat(PAY_TAIL);
      var body = Object.keys(byId).map(function (k) {
        var v = byId[k];
        var p = A.PEOPLE.filter(function (x) { return x.id === k; })[0] || {};
        var mine = all.filter(function (b) { return b.blogger_id === k && b.amount + (b.kw_amount || 0) > 0; });
        return [p.name || '', fmtPhone(p.phone), p.email || '', A.commName(p.community_id),
          (p.level || '') + '단계',
          mine[0].month.slice(0, 7), mine[mine.length - 1].month.slice(0, 7), mine.length,
          v.cnt, v.amt, v.months.join(' / '), '', '', '', ''];
      }).sort(function (a, b) { return b[9] - a[9]; });
      saveCsv('ESC 블로그 개인별 누계 ' + A.today() + '.csv', head, body);
      A.toast(body.length + '명의 누계를 저장했습니다');
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };

  $('payMonth').onchange = loadPay;
  $('btnClose').onclick = async function () {
    var cm = $('payMonth').value;
    if (cm >= A.thisMonth() && !confirm(cm.replace('-', '년 ') + '월이 아직 끝나지 않았습니다.\n\n'
        + '지금 마감하면 지금까지 한 일로 확정됩니다. 오늘 이후에 한 일은 다음 달 정산으로 넘어갑니다.\n그래도 마감할까요?')) return;
    if (!confirm(cm.replace('-', '년 ') + '월을 마감할까요?\n\n화면에 보이는 금액으로 확정됩니다. '
        + '돈을 보내기 전까지는 다시 마감(다시 계산)할 수 있습니다.')) return;
    this.disabled = true;
    try {
      var n = await A.rpc('payout_close', { p_month: $('payMonth').value + '-01' });
      A.toast(n + '개 공동체로 마감했습니다');
      await loadPay();
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };

  $('rpMonth').onchange = renderMyReviewPay;

  /* ═══ 🔔 알림 보내기 ═══ */
  var NOTI = [], NOTI_TAB = 'blogger', NOTI_KIND = '', NOTI_SET = {};
  /* 🔴 알림톡이 «실제로» 나갔는지는 발송 기록(alimtalk_log)에만 있습니다 (2026-11-13).
     저절로 나간 건은 알림에 「보냄」 표시가 찍히지 않습니다 — 보내는 일을 DB가 하고,
     표시를 찍는 일은 화면이 하기 때문입니다. 그래서 11/8~11/12 에 실제로 나간 211건이
     화면에서는 전부 「안 보냄」으로 쌓여 있었습니다.
     이제 기록을 같이 읽어서 «나간 것»과 «손봐야 할 것»을 가릅니다. */
  var ATLOG = {};  /* 알림 id → { ok:true } 또는 { bad:'사유' } */

  /* 알림 종류 이름 — 화면에 보이는 말 */
  var KIND_KO = {
    assigned: '글 배정', due1: '마감 임박', overdue: '마감 지남', rework: '다시 쓰기',
    payout: '정산 확정', approved: '신청 승인', rejected: '신청 거절', edu_wait: '교육 미이수',
    submitted: '검수할 원고', overdue_admin: '마감 지난 글', unpaid_order: '입금 지연',
    unassigned: '미배정 남음', academy_note: '학원 전달사항', custom: '직접 쓴 알림',
    order_paid: '입금 확인', first_post: '첫 글 올라감', half: '절반 진행', order_done: '전부 완료',
    approved_post: '원고 통과', edu_summary: '교육 요약 올라옴', edu_ok: '교육 이수 확인',
    edu_no: '교육 요약 다시쓰기', photos_added: '업체가 사진 보냄', published: '올라간 글 확인',
    info_changed: '업체 내용 바뀜', keyword_changed: '검색어 바뀜',
    taken_back: '글 회수됨', taken_back_admin: '관리자가 회수함',
    review_late: '우리가 늦은 검수', pub_late: '올릴 날 지남',
    deadline_passed: '주문 마감 지남', late_refund: '마감 넘김 환불', deadline_soon: '주문 마감 임박',
    stats_request: '올린 글 성과 요청'
  };
  var KIND_OF = {
    blogger: ['assigned', 'due1', 'overdue', 'rework', 'approved_post', 'payout',
      'approved', 'rejected', 'edu_wait', 'edu_ok', 'edu_no', 'info_changed',
      'keyword_changed', 'taken_back', 'pub_late', 'stats_request', 'custom'],
    staff: ['submitted', 'edu_summary', 'overdue_admin', 'unpaid_order', 'unassigned',
      'academy_note', 'photos_added', 'taken_back_admin', 'review_late', 'custom'],
    academy: ['order_paid', 'first_post', 'half', 'order_done']
  };
  function kindKo(k) { return KIND_KO[k] || k; }

  async function loadNoti(scan) {
    if (scan && A.IS_ADMIN) {        /* 훑기·보냄표시는 관리자만 (서버에서도 막혀 있습니다) */
      try {
        var made = await A.rpc('notify_scan');
        A.toast(made ? made + '건을 새로 찾았습니다' : '새로 챙길 것은 없습니다');
      } catch (e) { A.toast('실패: ' + e.message); }
    }
    NOTI = await A.sel('notifications', { order: 'created_at', asc: false });
    /* 발송 기록 — 관리자만 읽을 수 있습니다. 검수자 화면에서는 빈 채로 둡니다(오류 아님) */
    ATLOG = {};
    if (A.IS_ADMIN) {
      var lg = await A.sel('alimtalk_log', { select: 'ref,status,error,created_at', order: 'created_at' });
      lg.forEach(function (x) {
        if (!x.ref || x.ref.indexOf('noti:') !== 0) return;
        var id = x.ref.slice(5);
        /* 같은 알림에 기록이 여러 줄이면 «나갔다»가 이깁니다 */
        if (ATLOG[id] && ATLOG[id].ok) return;
        ATLOG[id] = x.status === 'sent'
          ? { ok: true, at: x.created_at }
          : { bad: x.error || (x.status === 'skipped' ? '보내지 않았습니다' : '실패했습니다') };
      });
    }
    if (A.IS_ADMIN) {
      var s = await A.sb.from('settings').select('value').eq('key', 'blog').maybeSingle();
      NOTI_SET = (s.data && s.data.value) || {};
      renderNotiSet();
    }
    renderNoti();
    var un = NOTI.filter(notiNeedsHand).length;
    var b = $('cNoti');
    if (b) { b.textContent = un; b.classList.toggle('hide', !un); }
  }

  /* ── 알림 한 건이 지금 어떤 상태인가 (2026-11-13) ──
     'sent'  알림톡이 저절로 나갔습니다 — 더 하실 일이 없습니다
     'hand'  담당자가 「보냄」·「확인함」을 눌러 끝낸 것입니다
     'bad'   보내려다 막혔습니다 — 사유를 보셔야 합니다
     'todo'  아직 아무 일도 안 일어났습니다 */
  function notiState(n) {
    var g = ATLOG[n.id];
    if (g && g.ok) return 'sent';
    if (n.sent_at) return 'hand';
    if (g && g.bad) return 'bad';
    return 'todo';
  }
  /* 🔴 빨간 숫자에 셀 것 — 「손봐야 할 것」만 셉니다 (이은총 님 2026-11-13).
     저절로 나간 것까지 세면 숫자가 끝없이 올라가 아무도 안 보게 됩니다.
     세는 것 = ⑴ 보내려다 막힌 것 ⑵ 아직 아무 일도 안 일어난 것.
     🔴 「우리끼리」 알림은 알림톡이 아예 없으니 늘 'todo' 입니다 —
        「확인함」을 누르시면 빠집니다. 그게 우리 할 일 목록 구실을 합니다. */
  function notiNeedsHand(n) {
    var st = notiState(n);
    return st === 'bad' || st === 'todo';
  }

  /* 누구에게 보내는지 — 이름과 연락처를 같이 보여줘야 카톡에서 찾습니다 */
  function notiWho(n) {
    if (n.audience === 'blogger') {
      var p = A.PEOPLE.filter(function (x) { return x.id === n.blogger_id; })[0];
      return p ? { name: p.name, sub: [A.commName(p.community_id), p.phone].filter(Boolean).join(' · ') }
        : { name: '(지워진 블로거)', sub: '' };
    }
    if (n.audience === 'academy') {
      var o = A.ORDERS.filter(function (x) { return x.id === n.order_id; })[0];
      return o ? { name: o.academy_name, sub: [o.contact_name, o.contact_phone].filter(Boolean).join(' · ') }
        : { name: '(지워진 주문)', sub: '' };
    }
    return { name: '우리 팀', sub: '보낼 곳 없이 확인만 하시면 됩니다' };
  }

  /* ── 손으로 보낼 때 붙는 주소 ──
     🔴 고객용 16~19번은 본문에 주소가 없습니다. 주소는 알림톡 **웹링크 버튼**으로 나가기 때문입니다
        (20번이 그렇게 해서 당일 통과했습니다). 본문에 주소를 넣으면 템플릿과 글자가 어긋나 발송이 막힙니다.
        카톡·문자로 손수 보낼 때는 버튼이 없으니, 복사할 때만 뒤에 붙여 드립니다. */
  function notiBtnUrl(n) {
    if (n.audience !== 'academy' || !n.order_id) return '';
    var o = A.ORDERS.filter(function (x) { return x.id === n.order_id; })[0];
    if (!o || !o.share_key) return '';
    return '\n\n▶ 진행 현황 보기\nhttps://center.intomarketing.co.kr/status.html?k=' + o.share_key;
  }

  function notiRows() {
    var showSent = $('notiShowSent').checked;
    return NOTI.filter(function (n) {
      /* 🔴 「보낸 것도 보기」를 끄면 «끝난 것»을 숨깁니다 — 저절로 나간 것도 끝난 것입니다 */
      return n.audience === NOTI_TAB && (showSent || notiNeedsHand(n))
        && (!NOTI_KIND || n.kind === NOTI_KIND);
    });
  }

  /* 종류 고르기 — 「마감 지남만 보기」 처럼 좁혀서 한 번에 보냅니다 */
  function renderKinds() {
    var showSent = $('notiShowSent').checked;
    var pool = NOTI.filter(function (n) {
      return n.audience === NOTI_TAB && (showSent || notiNeedsHand(n));
    });
    var counts = {};
    pool.forEach(function (n) { counts[n.kind] = (counts[n.kind] || 0) + 1; });
    var kinds = (KIND_OF[NOTI_TAB] || []).filter(function (k) { return counts[k]; });
    if (!kinds.length) { $('notiKinds').innerHTML = ''; return; }
    $('notiKinds').innerHTML = '<div class="row" style="gap:6px">'
      + '<button class="btn btn-s' + (NOTI_KIND ? '' : ' btn-p') + '" data-notikind="">전체 '
      + pool.length + '</button>'
      + kinds.map(function (k) {
        return '<button class="btn btn-s' + (NOTI_KIND === k ? ' btn-p' : '') + '" data-notikind="'
          + k + '">' + esc(kindKo(k)) + ' ' + counts[k] + '</button>';
      }).join('') + '</div>';
  }

  /* ── 📤 알림을 그대로 알림톡으로 보내기 ──
     알림을 만들 때 템플릿 변수가 같이 담기므로(notifications.vars),
     손으로 적을 것이 없습니다. 단추만 누르면 됩니다.
     🔴 변수가 없는 알림(오늘 전에 쌓인 것)은 보낼 수 없습니다 — 단추가 안 나옵니다. */
  function notiPhone(n) {
    if (n.blogger_id) {
      var p = A.PEOPLE.filter(function (x) { return x.id === n.blogger_id; })[0];
      return p ? (p.phone || '') : '';
    }
    if (n.order_id) {
      var o = A.ORDERS.filter(function (x) { return x.id === n.order_id; })[0];
      return o ? (o.contact_phone || '') : '';
    }
    return '';
  }
  function notiCanSend(n) {
    return n.audience !== 'staff'
      && n.alimtalk_ok !== false
      && n.vars && Object.keys(n.vars).length > 0
      && !n.sent_at
      /* 🔴 이미 저절로 나간 건은 또 누르실 일이 없습니다 (2026-11-13).
         눌러도 서버가 「이미 보낸 건입니다」로 걸러 돈은 안 나가지만,
         단추가 보이면 «안 나갔구나» 하고 오해하게 됩니다. */
      && !(ATLOG[n.id] && ATLOG[n.id].ok)
      && !!notiPhone(n);
  }
  /* 한 건 보냅니다. 돌려주는 값 : {ok:true} / {skipped:'이유'} / {error:'사유'} */
  async function notiSendOne(n) {
    var r = await A.sb.functions.invoke('send-alimtalk', {
      body: { kind: n.kind, to: notiPhone(n), vars: n.vars, ref: 'noti:' + n.id }
    });
    var d = r.data;
    if (!d && r.error && r.error.context && r.error.context.json) {
      d = await r.error.context.json().catch(function () { return null; });
    }
    if (!d) return { error: (r.error && r.error.message) || '닿지 못했습니다' };
    if (d.ok && d.message_id) {
      await A.sb.from('notifications')
        .update({ sent_at: new Date().toISOString() }).eq('id', n.id);
      n.sent_at = new Date().toISOString();
      return { ok: true };
    }
    if (d.ok) return { skipped: d.skipped || '보내지 않았습니다' };
    return { error: d.error || '실패했습니다' };
  }

  function renderNoti() {
    /* 검수자는 '우리끼리 챙길 것'만 보고, 보내는 일은 하지 않습니다 */
    var rev = !A.IS_ADMIN;
    if (rev) NOTI_TAB = 'staff';
    ['notiScan', 'notiCopyAll', 'notiSentAll', 'notiTabs', 'notiSendBox'].forEach(function (id) {
      var el = $(id); if (el) el.classList.toggle('hide', rev);
    });
    renderKinds();
    var rows = notiRows();
    if (!rows.length) {
      $('notiList').innerHTML = A.empty(NOTI_TAB === 'staff'
        ? '지금 챙길 것이 없습니다.'
        : '손보실 것이 없습니다. 알림톡은 저절로 나갑니다. '
          + '지나간 것을 보시려면 위 [이미 나간 것도 보기]를 켜 주세요.');
      return;
    }
    var sendable = rows.filter(notiCanSend);
    $('notiList').innerHTML =
      (rev || !sendable.length ? '' :
        '<div class="note" style="margin-bottom:12px">'
        + '<b>알림톡으로 보낼 수 있는 알림이 ' + sendable.length + '건</b> 있습니다. '
        + '변수는 이미 담겨 있어 따로 적으실 것이 없습니다.'
        + '<div class="row" style="margin-top:9px">'
        + '<button class="btn btn-p btn-s" id="notiSendAll"><i class="ic i-send"></i> ' + sendable.length + '건 모두 보내기</button>'
        + '<span class="mono">한 통 14.3원 · 모두 보내면 약 '
        + Math.round(sendable.length * 14.3).toLocaleString() + '원</span></div>'
        + '<div id="notiSendMsg" style="margin-top:9px"></div></div>')
      + rows.map(function (n) {
      var w = notiWho(n);
      return '<div class="card" style="margin-bottom:10px"'
        + (notiNeedsHand(n) ? '' : ' data-sentcard="1"') + '>'
        + '<div class="row" style="justify-content:space-between;align-items:flex-start">'
        + '<div><b style="font-size:14.5px">' + esc(w.name) + '</b> '
        + '<span class="chip c-info">' + esc(n.title) + '</span>'
        /* 🔴 승인된 알림톡 템플릿에 없는 문장이면 알림톡으로 보내면 안 됩니다 (카카오 심사 위반).
           센터 안 알림만 남기고, 담당자가 따로 연락합니다 (행정 2026-10-01 결정) */
        + (n.alimtalk_ok === false
            ? ' <span class="chip c-bad" title="' + esc(n.alimtalk_why || '')
              + '">알림톡 안 보냄 · 따로 연락</span>' : '')
        /* ── 지금 어떤 상태인지 (2026-11-13) ── */
        + (function () {
            var st = notiState(n), g = ATLOG[n.id];
            if (st === 'sent') {
              return ' <span class="chip c-ok" title="센터가 저절로 보냈습니다. 더 하실 일이 없습니다">'
                + '<i class="ic i-circle-check"></i> 알림톡 나감 ' + A.fdate(g.at) + '</span>';
            }
            if (st === 'hand') {
              return ' <span class="chip c-ok">보냄 ' + A.fdate(n.sent_at) + '</span>';
            }
            if (st === 'bad') {
              return ' <span class="chip c-bad" title="' + esc(g.bad)
                + '"><i class="ic i-triangle-alert"></i> 알림톡 막힘</span>';
            }
            return '';
          })()
        + '<div class="mono" style="margin-top:3px">' + esc(w.sub || '') + '</div></div>'
        + '<span style="display:flex;gap:6px;flex-wrap:wrap">'
        + (n.audience === 'staff' || rev ? '' : '<button class="btn btn-p btn-s" data-noticopy="' + n.id + '"><i class="ic i-clipboard-copy"></i> 복사</button>')
        + (rev || !notiCanSend(n) ? ''
          : '<button class="btn btn-a btn-s" data-notisend="' + n.id + '"><i class="ic i-send"></i> 알림톡</button>')
        + (!notiNeedsHand(n) || rev ? '' : '<button class="btn btn-s" data-notisent="' + n.id + '">'
          + (n.audience === 'staff' ? '확인함' : '보냄') + '</button>')
        + '</span></div>'
        + '<pre style="white-space:pre-wrap;font:inherit;margin:11px 0 0;padding:11px 13px;'
        + 'background:var(--surface-2);border:1px solid var(--line);border-radius:8px;'
        + 'font-size:13px;line-height:1.65">' + esc(n.body) + '</pre>'
        + '</div>';
    }).join('');
  }

  $('notiShowSent').onchange = renderNoti;
  $('notiScan').onclick = function () { loadNoti(true); };

  /* 직접 써서 보내기 */
  function renderSendPick() {
    var pick = $('nsWho').value === 'blogger-pick';
    $('nsPick').classList.toggle('hide', !pick);
    if (!pick) return;
    var list = A.PEOPLE.filter(function (p) { return p.status === 'approved'; });
    $('nsPeople').innerHTML = list.length ? list.map(function (p) {
      return '<label class="pickrow"><input type="checkbox" class="ns-p" value="' + p.id + '">'
        + '<span><b>' + esc(p.name) + '</b> <span class="mono">' + esc(A.commName(p.community_id)) + '</span></span>'
        + '</label>';
    }).join('') : '<div class="empty">승인된 블로거가 없습니다.</div>';
  }
  $('nsWho').onchange = renderSendPick;

  $('nsGo').onclick = async function () {
    var who = $('nsWho').value;
    var title = $('nsTitle').value.trim(), body = $('nsBody').value.trim();
    if (!title || !body) { A.toast('제목과 내용을 적어 주세요'); return; }
    var ids = null, aud = 'blogger';
    if (who === 'staff') aud = 'staff';
    else if (who === 'blogger-pick') {
      ids = [].map.call(document.querySelectorAll('.ns-p:checked'), function (c) { return c.value; });
      if (!ids.length) { A.toast('받을 사람을 골라 주세요'); return; }
    }
    var target = who === 'staff' ? '우리끼리'
      : ids ? ids.length + '명' : '블로거 전체';
    if (!confirm('「' + title + '」\n\n' + target + '에게 보낼까요?')) return;
    this.disabled = true;
    try {
      var n = await A.rpc('notify_send_custom',
        { p_audience: aud, p_ids: ids, p_title: title, p_body: body });
      A.toast(n + '건을 만들었습니다. 아래 목록에서 복사해 카톡으로도 보내세요');
      $('nsTitle').value = ''; $('nsBody').value = '';
      $('notiSendBox').open = false;
      NOTI_TAB = aud; NOTI_KIND = '';
      await loadNoti(false);
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };

  /* 설정 — 서명과 '어떤 알림을 만들지' */
  function renderNotiSet() {
    if (!A.IS_ADMIN) return;
    $('notiSign').value = NOTI_SET.sign || '';
    $('notiSignCustomer').value = NOTI_SET.sign_customer || '';
    var on = NOTI_SET.noti || {};
    $('notiToggles').innerHTML = Object.keys(KIND_OF).map(function (aud) {
      var label = aud === 'blogger' ? '블로거에게' : aud === 'academy' ? '업체에게' : '우리끼리';
      return '<div><label class="f">' + label + '</label>'
        + KIND_OF[aud].map(function (k) {
          return '<label style="display:flex;align-items:center;gap:7px;font-size:13px;padding:3px 0">'
            + '<input type="checkbox" data-notikindset="' + k + '"'
            + (on[k] === false ? '' : ' checked') + '>' + esc(kindKo(k)) + '</label>';
        }).join('') + '</div>';
    }).join('');
    renderAtTest();
  }
  /* ── 📤 알림톡 시험 발송 ──
     알림톡은 2026-10-21부터 저절로 나갑니다. 이 칸은 템플릿·변수를 시험해 보는 곳입니다.
     🔴 돈이 나가므로 한 번 더 물어봅니다. 템플릿·발신프로필·채널 가르기는
        모두 서버 함수(send-alimtalk)가 합니다 — 화면은 골라 주기만 합니다. */
  function atTemplates() {
    var t = NOTI_SET.alimtalk_templates || {};
    return Object.keys(t).sort().map(function (k) {
      return { kind: k, name: (t[k] || {}).name || k, approved: (t[k] || {}).approved };
    });
  }
  /* 고객에게 가는 알림 — 인투마케팅 채널로 나갑니다 (서버 함수와 같은 목록) */
  var AT_CUSTOMER = ['order_paid', 'first_post', 'half', 'order_done', 'request_received'];

  /* 알림 종류별로 필요한 템플릿 변수 이름 — 시험 칸을 자동으로 채워 줍니다.
     🔴 정본은 `학원지원센터/알림톡-변수표-1021.md` 입니다. 한 글자라도 다르면 발송이 막힙니다. */
  var VARS_BY_KIND = {
    approved: ['이름'],
    rejected: ['이름', '사유'],
    assigned: ['이름', '학원명', '검색어', '마감일', '주문마감일'],
    due1: ['이름', '마감일', '학원명', '검색어'],
    overdue: ['이름', '마감일', '학원명', '검색어', '주문마감일'],
    rework: ['이름', '학원명', '검색어', '사유', '메모'],
    /* 🔴 2026-11-13 바로잡음 — 「이름」 하나만 적혀 있어 나머지 네 칸이 빈칸으로 나갔습니다 */
    approved_post: ['이름', '학원명', '검색어', '올릴날', '안내'],
    pub_late: ['이름', '올릴날', '학원명', '검색어', '주문마감일'],
    keyword_changed: ['이름', '학원명', '예전검색어', '새검색어', '바꾼이유', '안내1', '안내2'],
    taken_back: ['이름', '학원명', '검색어', '사유', '안내'],
    info_changed: ['이름', '학원명', '바뀐내용', '편수'],   /* 🔴 「바뀜내용」 오타 고침 (2026-11-13) */
    edu_wait: ['이름'],
    edu_ok: ['자료제목', '메모'],
    edu_no: ['자료제목', '메모'],
    payout: ['이름', '정산월', '편수', '금액', '공동체명'],
    deadline_passed: ['이름', '주문마감일', '학원명', '검색어'],
    stats_request: ['이름', '학원명', '편수', '기한'],
    guardian_consent: ['이름', '나이', '공동체명', '동의키'],
    order_paid: ['학원명', '편수', '마감', '주소키'],
    first_post: ['학원명', '검색어', '순위', '주소키'],
    half: ['학원명', '주문편수', '올라간편수', '주소키'],
    order_done: ['학원명', '편수', '주소키'],
    request_received: ['상호', '서비스명']
  };
  function atFillVars() {
    var k = ($('atKind') || {}).value, box = $('atVars');
    if (!box || !k) return;
    var names = VARS_BY_KIND[k];
    box.value = names
      ? names.map(function (v) { return v + '='; }).join('\n')
      : '';
    box.placeholder = names ? '' : '이 종류의 변수를 모릅니다. 변수표를 보고 적어 주세요';
  }

  function renderAtTest() {
    var sel = $('atKind'); if (!sel) return;
    var ts = atTemplates();
    sel.innerHTML = ts.length
      ? ts.map(function (t) {
        return '<option value="' + esc(t.kind) + '">' + esc(t.name)
          + ' — ' + (AT_CUSTOMER.indexOf(t.kind) >= 0 ? '인투마케팅' : 'ESC')
          + (t.approved ? '' : ' (승인 전)') + '</option>';
      }).join('')
      : '<option value="">등록된 템플릿이 없습니다</option>';
    sel.onchange = atFillVars;
    atFillVars();
  }

  function atParseVars(text) {
    var out = {};
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var i = line.indexOf('=');
      if (i <= 0) return;
      var k = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
      if (k) out[k] = v;
    });
    return out;
  }

  if ($('atGo')) $('atGo').onclick = async function () {
    var kind = $('atKind').value;
    var to = ($('atTo').value || '').replace(/[^0-9]/g, '');
    var vars = atParseVars($('atVars').value);
    var msg = $('atMsg');
    if (!kind) { A.toast('보낼 알림을 골라 주세요'); return; }
    if (!to) { A.toast('받는 번호를 적어 주세요'); return; }
    var nm = ($('atKind').selectedOptions[0] || {}).textContent || kind;
    if (!confirm('「' + nm + '」 를\n' + to + ' 로 보냅니다.'
      + '\n\n진짜로 나가고 돈이 듭니다 (한 통 14.3원). 계속할까요?')) return;

    this.disabled = true;
    msg.innerHTML = '<div class="mono">보내는 중…</div>';
    try {
      var r = await A.sb.functions.invoke('send-alimtalk', {
        body: { kind: kind, to: to, vars: vars, ref: null }
      });
      /* 서버가 ok:false 로 돌려주면 invoke 는 error 로 봅니다 — 본문을 지에 읽어 보여 줍니다 */
      var d = r.data;
      if (!d && r.error && r.error.context && r.error.context.json) {
        d = await r.error.context.json().catch(function () { return null; });
      }
      if (!d) throw new Error((r.error && r.error.message) || '닿지 못했습니다');
      msg.innerHTML = d.ok === true && d.message_id
        ? '<div class="note"><b>보냈습니다.</b> 카톡을 확인해 보세요.'
          + '<div class="mono" style="margin-top:4px">솔라피 글 번호 ' + esc(d.message_id) + '</div></div>'
        : d.ok === true
          ? '<div class="note warn"><b>보내지 않았습니다.</b> ' + esc(d.skipped || '') + '</div>'
          : '<div class="note bad"><b>실패했습니다.</b> ' + esc(d.error || '') + '</div>';
    } catch (e) {
      msg.innerHTML = '<div class="note bad"><b>실패했습니다.</b> ' + esc(e.message) + '</div>';
    }
    this.disabled = false;
  };

  /* 솔라피 키가 맞는지 · 잔액이 얼마인지만 봅니다 — 아무것도 보내지 않고 돈도 안 듭니다 */
  if ($('atCheck')) $('atCheck').onclick = async function () {
    var msg = $('atMsg');
    this.disabled = true;
    msg.innerHTML = '<div class="mono">확인하는 중…</div>';
    try {
      var r = await A.sb.functions.invoke('send-alimtalk', { body: { check: true } });
      var d = r.data;
      if (!d && r.error && r.error.context && r.error.context.json) {
        d = await r.error.context.json().catch(function () { return null; });
      }
      if (!d) throw new Error((r.error && r.error.message) || '닿지 못했습니다');
      msg.innerHTML = d.check === 'ok'
        ? '<div class="note"><b>키가 맞습니다.</b> 보낼 준비가 되었습니다.'
          + '<div class="mono" style="margin-top:4px">잔액 ' + A.won(d.balance || 0)
          + '원과 포인트 ' + (d.point || 0) + 'P로 알림톡을 약 '
          + Math.floor((Number(d.balance || 0) + Number(d.point || 0)) / 14.3) + '통 보낼 수 있습니다. 한 통에 14.3원입니다</div></div>'
        : '<div class="note bad"><b>아직 보낼 수 없습니다.</b> ' + esc(d.error || '')
          + (d.check === 'bad_key'
            ? '<div class="mono" style="margin-top:4px">API Key 와 API Secret 이 <b>한 쌍</b>인지 확인해 주세요.</div>'
            : d.check === 'no_key'
              ? '<div class="mono" style="margin-top:4px">Supabase › Edge Functions › Secrets 에 '
                + 'SOLAPI_API_KEY · SOLAPI_API_SECRET 을 넣어 주세요.</div>'
              : '') + '</div>';
    } catch (e) {
      msg.innerHTML = '<div class="note bad"><b>확인하지 못했습니다.</b> ' + esc(e.message) + '</div>';
    }
    this.disabled = false;
  };

  if ($('atLogGo')) $('atLogGo').onclick = async function () {
    var box = $('atLog');
    this.disabled = true;
    var r = await A.sb.from('alimtalk_log')
      .select('created_at,kind,channel,to_phone,status,error,message_id')
      .order('created_at', { ascending: false }).limit(20);
    this.disabled = false;
    if (r.error) { box.innerHTML = '<div class="note bad">기록을 읽지 못했습니다: ' + esc(r.error.message) + '</div>'; return; }
    var rows = r.data || [];
    if (!rows.length) { box.innerHTML = '<div class="mono" style="margin-top:10px">아직 보낸 기록이 없습니다.</div>'; return; }
    box.innerHTML = '<div class="tblbox tblscroll" style="margin-top:12px"><table class="tbl"><thead><tr>'
      + '<th>때</th><th>알림</th><th>채널</th><th>받는 번호</th><th>결과</th></tr></thead><tbody>'
      + rows.map(function (x) {
        var ko = x.status === 'sent' ? '<span class="chip c-ok">보냄</span>'
          : x.status === 'skipped' ? '<span class="chip c-wait">안 보냄</span>'
            : '<span class="chip c-bad">실패</span>';
        return '<tr><td class="mono">' + A.fdt(x.created_at) + '</td>'
          + '<td>' + esc(kindKo(x.kind) || x.kind) + '</td>'
          + '<td class="mono">' + (x.channel === 'intomarketing' ? '인투마케팅' : 'ESC') + '</td>'
          + '<td class="mono">' + esc(fmtPhone(x.to_phone)) + '</td>'
          + '<td>' + ko + (x.error ? ' <span class="mono">' + esc(x.error) + '</span>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  };

  $('notiSetSave').onclick = async function () {
    this.disabled = true;
    var on = {};
    document.querySelectorAll('[data-notikindset]').forEach(function (c) {
      on[c.dataset.notikindset] = c.checked;
    });
    var v = Object.assign({}, NOTI_SET, {
      sign: $('notiSign').value.trim(),
      sign_customer: $('notiSignCustomer').value.trim(),
      noti: on
    });
    var r = await A.sb.from('settings').update({ value: v }).eq('key', 'blog').select();
    this.disabled = false;
    if (r.error || !r.data || !r.data.length) { A.toast('저장 실패'); return; }
    NOTI_SET = v; A.toast('저장했습니다');
  };

  $('notiCopyAll').onclick = async function () {
    var rows = notiRows();
    if (!rows.length) { A.toast('복사할 것이 없습니다'); return; }
    var text = rows.map(function (n) {
      var w = notiWho(n);
      return '── ' + w.name + (w.sub ? ' (' + w.sub + ')' : '') + ' ──\n' + n.body + notiBtnUrl(n);
    }).join('\n\n');
    try { await navigator.clipboard.writeText(text); A.toast(rows.length + '건을 복사했습니다'); }
    catch (e) { A.toast('복사에 실패했습니다'); }
  };

  $('notiSentAll').onclick = async function () {
    var rows = notiRows().filter(notiNeedsHand);
    if (!rows.length) { A.toast('표시할 것이 없습니다'); return; }
    if (!confirm(rows.length + '건을 모두 보낸 것으로 표시할까요?')) return;
    try {
      await A.rpc('notify_sent', { p_ids: rows.map(function (n) { return n.id; }) });
      A.toast(rows.length + '건을 보냄으로 표시했습니다');
      await loadNoti(false);
    } catch (e) { A.toast('실패: ' + e.message); }
  };

  /* ═══ 검수자 본인의 정산 ═══ */
  async function renderMyReviewPay() {
    var me = A.SESSION && A.SESSION.user ? A.SESSION.user.id : null;
    if (!me) return;
    monthPick('rpMonth');
    var mm = $('rpMonth').value, m = mm + '-01';
    var rr = revRate();
    $('rpA').textContent = won(rr.approve); $('rpV').textContent = won(rr.verify);
    $('rpT').textContent = won((Number(rr.approve) || 0) + (Number(rr.verify) || 0));

    /* 고른 달에 내가 한 일 — 통과시킨 날 · 확인한 날 · 검색어 바꾼 날의 달 (약관 제13조⑦⑧)
       원고 통과 수당은 그 글이 끝내 안 올라가도 나갑니다 */
    var mineA = POSTS.filter(function (p) {
      return p.reviewed_by === me && A.kstMonth(p.reviewed_at) === mm && (p.review_pay || 0) > 0
        && ['approved', 'published', 'verified', 'paid'].indexOf(p.status) >= 0;
    });
    var mineV = POSTS.filter(function (p) {
      return p.verified_by === me && A.kstMonth(p.verified_at) === mm && (p.verify_pay || 0) > 0
        && ['verified', 'paid'].indexOf(p.status) >= 0;
    });
    var mineK = KWCHG.filter(function (c) {
      return c.changed_by === me && c.charged && (c.fee_admin || 0) > 0 && A.kstMonth(c.changed_at) === mm;
    });
    var sum = mineA.reduce(function (a, p) { return a + (p.review_pay || 0); }, 0)
      + mineV.reduce(function (a, p) { return a + (p.verify_pay || 0); }, 0)
      + mineK.reduce(function (a, c) { return a + (c.fee_admin || 0); }, 0);

    $('rpStats').innerHTML = st(mineA.length, '원고 통과시킨 글')
      + st(mineV.length, '올라간 글 확인') + st(mineK.length, '유료 검색어 변경')
      + st(sum, mm.replace('-', '년 ') + '월 수당 (원)');
    var mine0 = (await A.sel('review_payouts', { eq: { month: m } }) || []).filter(function (r) { return r.staff_id === me; })[0];
    $('rpNote').innerHTML = '<div class="note" style="margin-bottom:14px">'
      + (mine0 ? '<b>이 달은 마감되었습니다.</b> 확정 금액은 ' + won(mine0.amount + (mine0.kw_amount || 0)) + '원이며 '
          + (mine0.community_payout ? '소속 공동체로 함께 보내 드립니다' : '공동체에 속하지 않아 개별로 보내 드립니다') + '.'
        : '<b>아직 마감 전입니다.</b> 한 일이 생길 때마다 늘어납니다. 관리자가 달을 마감하면 확정됩니다.')
      + '<br>원고 통과는 통과시킨 날, 노출 확인은 확인한 날의 달로 셉니다. '
      + '마감 전에 그 앞 달이 마감되지 않았다면 앞 달 몫이 이 달 마감에 함께 붙을 수 있습니다.</div>';

    var rows = [];
    mineA.forEach(function (p) { rows.push({ p: p, kind: '원고 통과', pay: p.review_pay, at: p.reviewed_at }); });
    mineV.forEach(function (p) { rows.push({ p: p, kind: '노출 확인', pay: p.verify_pay, at: p.verified_at }); });
    mineK.forEach(function (c) {
      var p = POSTS.filter(function (x) { return x.id === c.post_id; })[0] || {};
      rows.push({ p: { order_id: c.order_id, keyword: c.keyword_to, status: p.status }, kind: '검색어 변경', pay: c.fee_admin, at: c.changed_at });
    });
    rows.sort(function (a, b) { return (b.at || '').localeCompare(a.at || ''); });

    $('rpList').innerHTML = rows.length ? '<div class="tblbox tblscroll"><table>'
      + '<thead><tr><th>한 일</th><th>업체</th><th>검색어</th><th>언제</th><th>상태</th><th>수당</th></tr></thead><tbody>'
      + rows.map(function (r) {
        return '<tr><td>' + (r.kind === '원고 통과' ? '<span class="chip c-info">원고 통과</span>'
          : r.kind === '검색어 변경' ? '<span class="chip c-wait">검색어 변경</span>'
            : '<span class="chip c-ok">노출 확인</span>') + '</td>'
          + '<td>' + esc(orderName(r.p.order_id)) + '</td>'
          + '<td>' + esc(r.p.keyword || '') + '</td>'
          + '<td class="mono">' + A.fdate(r.at) + '</td>'
          + '<td>' + A.stChip(r.p.status) + '</td>'
          + '<td class="num"><b>' + won(r.pay) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>'
      : A.empty(mm.replace('-', '년 ') + '월에 검수하신 글이 없습니다.');

    /* 지난달 확정분 */
    var past = await A.sel('review_payouts', { order: 'month', asc: false });
    past = (past || []).filter(function (r) { return r.staff_id === me && r.month !== m && r.amount + (r.kw_amount || 0) > 0; });
    $('rpPast').innerHTML = past.length ? '<div class="sec">지난달</div>'
      + '<div class="tblbox tblscroll"><table><thead><tr>'
      + '<th>기간</th><th>원고 통과</th><th>노출 확인</th><th>검색어 변경</th><th>수당</th></tr></thead><tbody>'
      + past.map(function (r) {
        return '<tr><td>' + r.month.slice(0, 7).replace('-', '년 ') + '월</td>'
          + '<td class="num">' + r.approve_count + '편</td>'
          + '<td class="num">' + r.verify_count + '편</td>'
          + '<td class="num">' + (r.kw_count || 0) + '건</td>'
          + '<td class="num"><b>' + won(r.amount + (r.kw_amount || 0)) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' : '';
  }

  /* ── 나이 ──
     🔴 나이는 **저장하지 않습니다.** 생년월일에서 볼 때마다 계산합니다.
     숫자로 저장해두면 해가 바뀔 때마다 손으로 고쳐야 합니다.
     서버의 blog_age_grade() / blog_age_real() 과 같은 규칙입니다 — 한쪽만 고치지 마세요.
       · 학년나이(세는나이) = 올해 − 태어난 해 + 1   → 화면에 보여 주는 값
       · 만 나이 = 생일이 지났는지까지 따짐          → 만 14세 미만 판정 */
  function ageGrade(p) {
    if (!p || !p.birth_date) return null;
    return Number(A.today().slice(0, 4)) - Number(p.birth_date.slice(0, 4)) + 1;
  }
  function ageReal(p) {
    if (!p || !p.birth_date) return null;
    var t = A.today(), a = Number(t.slice(0, 4)) - Number(p.birth_date.slice(0, 4));
    if (t.slice(5) < p.birth_date.slice(5)) a -= 1;   /* 올해 생일이 아직 안 지났습니다 */
    return a;
  }
  /* 만 14세 미만 = 법정대리인 동의가 필요한 사람 (개인정보보호법 제22조의2) */
  function needGuardian(p) { var r = ageReal(p); return r != null && r < 14; }

  /* 목록에 붙는 딱지 — 동의를 받았는지까지 한눈에 */
  function minorChip(p) {
    if (!needGuardian(p)) return '';
    return p.guardian_consent_at
      ? ' <span class="chip c-ok" title="' + esc(A.fdate(p.guardian_consent_at)) + ' 받음">'
        + '만 ' + ageReal(p) + '세 · 보호자 동의 받음</span>'
      : ' <span class="chip c-wait">만 ' + ageReal(p) + '세 · 보호자 동의 아직</span>';
  }

  /* 나이 칸. 생년월일이 있으면 그쪽을, 없으면 옛 age 를 참고로 보여 줍니다. */
  function ageCell(p) {
    var body = p.birth_date
      ? '<b>' + ageGrade(p) + '세</b>'
        + ' <span class="mono">' + esc(p.birth_date) + ' · 만 ' + ageReal(p) + '세</span>'
      : p.age
        ? '<span class="mono">' + p.age + '세 · 본인이 적은 값 (생년월일 아직)</span>'
        : '<span class="mono">아직 모름</span>';
    if (!A.IS_ADMIN) return body;

    /* ⚠️ 관리자·검수자는 생년월일 받는 화면을 아예 안 봅니다(boot 에서 먼저 갈라집니다).
       직원 겸 블로거는 본인이 넣을 길이 없어서 여기서 넣어 줘야 합니다. */
    if (!BD_EDIT[p.id]) {
      return body + ' <button class="btn btn-s" data-bdedit="' + p.id + '">'
        + (p.birth_date ? '고치기' : '생년월일 넣기') + '</button>';
    }
    var b = (p.birth_date || '').split('-');
    var num = function (x) { return x ? String(Number(x)) : ''; };
    return body
      + '<div class="row" style="gap:5px;margin-top:7px;flex-wrap:nowrap;max-width:340px">'
      + '<input class="inp" data-bdy="' + p.id + '" type="number" placeholder="2010" '
      + 'value="' + esc(b[0] || '') + '" style="flex:1.5;min-width:0">'
      + '<span class="mono">년</span>'
      + '<input class="inp" data-bdm="' + p.id + '" type="number" placeholder="5" '
      + 'value="' + esc(num(b[1])) + '" style="flex:1;min-width:0">'
      + '<span class="mono">월</span>'
      + '<input class="inp" data-bdd="' + p.id + '" type="number" placeholder="17" '
      + 'value="' + esc(num(b[2])) + '" style="flex:1;min-width:0">'
      + '<span class="mono">일</span>'
      + '<button class="btn btn-p btn-s" data-bdsave="' + p.id + '">저장</button>'
      + '<button class="btn btn-s" data-bdcancel="' + p.id + '">취소</button></div>';
  }

  /* ═══ 🔗 주소 모음 ═══ */
  function baseUrl() {
    return location.origin + location.pathname.replace(/[^/]*$/, '');
  }
  var LINKS = [
    { t: '블로거 모집 · 신청서', d: '블로그를 쓰실 분에게 보내는 주소입니다. 로그인 없이 바로 신청서가 열립니다.',
      u: function () { return baseUrl() + '#signup'; }, who: '새로 모집할 사람에게' },
    { t: '블로그 센터 (여기)', d: '블로거·검수자·관리자가 로그인해서 들어오는 곳입니다.',
      u: function () { return baseUrl(); }, who: '승인된 블로거·직원에게' },
    { t: 'ESC 홈페이지', d: '학원이 의뢰를 넣는 곳입니다. 블로그 홍보 신청도 여기서 받습니다.',
      u: function () { return 'https://intomarketing.co.kr/hakwon/'; }, who: '학원에게' },
    { t: 'ESC 관리자 (의뢰 관리)', d: '인력·컨텐츠·마케팅 의뢰를 관리하고 직원 권한을 주는 곳입니다.',
      u: function () { return 'https://intomarketing.co.kr/hakwon/admin.html'; }, who: 'ESC 직원만' },
    { t: '인투마케팅 (회사 대표)', d: '회사 대표 페이지입니다. 학원지원센터는 이 밑에 있습니다.',
      u: function () { return 'https://intomarketing.co.kr/'; }, who: '누구에게나' },
    /* ⚠️ 아래 둘은 **법으로 걸어 둬야 하는 고지**입니다 (2026-09-08 게시 · 시행 09-10).
       카카오 비즈니스 심사 3차 반려 사유가 「약관·개인정보처리방침에 사업자 정보 없음」이었습니다.
       두 페이지 안의 사업자 정보 블록을 지우면 다시 반려됩니다. */
    { t: '개인정보처리방침', d: '블로거·업체가 물어보면 이 주소를 보내시면 됩니다. 개인정보보호법상 공개 의무입니다.',
      u: function () { return 'https://intomarketing.co.kr/privacy/'; }, who: '법적 고지' },
    { t: '이용약관', d: '광고 표기·게시물 12개월 유지·원고료 지급 방식이 여기에 적혀 있습니다.',
      u: function () { return 'https://intomarketing.co.kr/terms/'; }, who: '법적 고지' }
  ];

  function linkRow(title, desc, url, who, extra) {
    return '<div class="card" style="margin-bottom:10px">'
      + '<div class="row" style="justify-content:space-between;align-items:flex-start">'
      + '<div style="min-width:200px"><b style="font-size:14.5px">' + esc(title) + '</b>'
      + (who ? ' <span class="chip c-off">' + esc(who) + '</span>' : '')
      + (desc ? '<div class="mono" style="margin-top:3px">' + esc(desc) + '</div>' : '')
      + (extra || '') + '</div>'
      + '<span style="display:flex;gap:6px;flex-wrap:wrap">'
      + '<button class="btn btn-p btn-s" data-copylink="' + esc(url) + '"><i class="ic i-clipboard-copy"></i> 복사</button>'
      + '<a class="btn btn-s" href="' + esc(url) + '" target="_blank" rel="noopener">열어보기 ↗</a>'
      + '</span></div>'
      + '<div class="mono" style="margin-top:9px;padding:9px 11px;background:var(--surface-2);'
      + 'border:1px solid var(--line);border-radius:8px;word-break:break-all">' + esc(url) + '</div>'
      + '</div>';
  }

  function renderLinks() {
    $('linkFixed').innerHTML = LINKS.map(function (l) {
      return linkRow(l.t, l.d, l.u(), l.who, '');
    }).join('');

    var q = ($('linkQ').value || '').trim();
    var rows = A.ORDERS.filter(function (o) { return !q || o.academy_name.indexOf(q) >= 0; });
    /* 같은 학원은 주소가 하나 — 학원 이름으로 묶습니다 */
    var seen = {}, uniq = [];
    rows.forEach(function (o) {
      var k = (o.academy_name || '').trim();
      if (seen[k]) { seen[k].qty += o.total_qty; seen[k].n++; return; }
      seen[k] = { o: o, qty: o.total_qty, n: 1 }; uniq.push(seen[k]);
    });

    $('linkOrders').innerHTML = uniq.length ? uniq.map(function (g) {
      return linkRow(g.o.academy_name,
        g.n + '건 주문 · 모두 ' + g.qty + '편' + (g.o.region ? ' · ' + g.o.region : ''),
        statusUrl(g.o), '이 업체에게', '');
    }).join('') : A.empty(q ? '찾는 업체가 없습니다.' : '아직 주문이 없습니다.');
  }
  $('linkQ').oninput = renderLinks;

  /* ═══ 화면 진입 시 ═══ */
  A.onShow = function (name) {
    if (!A.IS_REVIEWER) return;      /* 관리자·검수자 둘 다 true */
    if (name === 'links') renderLinks();
    if (name === 'r-pay') renderMyReviewPay();
    if (name === 'noti') loadNoti(true);
    /* 📚 직원 교육(s-edu)도 같은 자료를 읽습니다 — 빠져 있어서 블로거 교육을 먼저 안 열면 빈 화면이었습니다 (9/29) */
    if (name === 'edu' || name === 'r-edu' || name === 's-edu') loadEdu();
    if (name === 'r-make') { rvFill('rmOrder'); rmPaint(); rvPaintSeen(); }
    if (name === 'r-assign') renderRvAssign();
    if (name === 'r-check') renderRvCheck();
    if (name === 'pay') loadPay();
    if (name === 'review') A.view('acad-list');
    if (name === 'kw' && $('kwOrder').value) { $('kwOrder').onchange(); tpFill(); tpLoad(); }  /* 주문 글감을 자동으로 채웁니다 */
  };

  /* ═══ 동작 ═══ */
  document.addEventListener('click', async function (e) {
    var t;

    if ((t = e.target.closest('[data-openacad]'))) { openAcad(t.dataset.openacad); return; }
    if ((t = e.target.closest('[data-opencomm]'))) { openComm(t.dataset.opencomm); return; }
    if ((t = e.target.closest('[data-opencp]'))) { openCP(t.dataset.opencp); return; }
    if ((t = e.target.closest('[data-mem]'))) {
      var mr = document.querySelector('[data-memrow="' + t.dataset.mem + '"]');
      if (mr) { mr.classList.toggle('hide'); t.textContent = mr.classList.contains('hide') ? '멤버 보기' : '접기'; }
      return;
    }
    if ((t = e.target.closest('[data-gokw]'))) {
      if ((A.TRACK || 'blog') === 'review') {
        var rmo = $('rmOrder'); if (rmo) rmo.value = t.dataset.gokw;
        rmPaint(); A.show('r-make'); return;
      }
      $('kwOrder').value = t.dataset.gokw; $('kwOrder').onchange(); A.show('kw'); return;
    }
    if ((t = e.target.closest('[data-openrj]'))) {
      RJ_POST = t.dataset.openrj;
      var p = POSTS.filter(function (x) { return x.id === RJ_POST; })[0] || {};
      var b = A.PEOPLE.filter(function (x) { return x.id === p.blogger_id; })[0] || {};
      $('rjWho').innerHTML = '<b>' + esc(b.name || '') + ' · ' + esc(p.keyword || '') + '</b>'
        + '<div class="mono" style="margin-top:3px">' + esc(A.commName(b.community_id)) + ' · '
        + (b.level || 1) + '단계 · ' + A.fdate(p.submitted_at) + '에 냄</div>';
      A.view('reject'); return;
    }

    if ((t = e.target.closest('[data-approve]'))) {
      t.disabled = true;
      try { await A.rpc('post_review', { p_post: t.dataset.approve, p_ok: true, p_reasons: [], p_note: null });
        seenMark(t.dataset.approve, false);      /* 처리했으니 형광펜을 지웁니다 */
        A.toast('승인했습니다'); await A.loadAdmin(); rvBack(); }
      catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }
    /* [50+] — 한참 내려도 안 보이는 경우. 999 로 넣고 숫자 칸은 잠급니다.
       다시 누르면 풀립니다. 비워 두는 것(=아직 안 재봄)과 구분되어야 합니다. */
    /* 🔑 비밀번호 초기화 — 임시 비밀번호를 만들어 화면에 한 번만 보여 줍니다.
       ⚠️ 메일로 안 보냅니다: 도메인이 없어 메일이 스팸으로 가고, 가입 때 메일 인증을
       안 받았기 때문에 **실제로 못 받는 주소**로 가입한 분도 있습니다.
       알림과 같은 방식으로 관리자가 받아서 카톡으로 전해 주시면 됩니다. */
    /* ── 「보는 중」 형광펜 ── */
    if ((t = e.target.closest('[data-seen]'))) {
      seenMark(t.dataset.seen, true);
      /* 링크는 그대로 새 창으로 열리게 두고, 표만 다시 그립니다 */
      setTimeout(function () { A.refreshReview && A.refreshReview(); rvBack(); }, 50);
      return;
    }
    if ((t = e.target.closest('[data-unseen]'))) {
      seenMark(t.dataset.unseen, false);
      A.refreshReview && A.refreshReview(); rvBack(); return;
    }

    if ((t = e.target.closest('[data-pgshots]'))) {
      var ps = PSTATS.filter(function (x) { return x.post_id === t.dataset.pgshots; })[0];
      if (ps) A.showShots(ps.shots); return;
    }
    /* ── 목록 / 달력 ── */
    if ((t = e.target.closest('[data-pgview]'))) {
      PG_VIEW = t.dataset.pgview; pgViewPaint(); return;
    }
    /* 반려 N번 — 그 글의 반려 이력을 펼치고 접습니다 (12/6) */
    if ((t = e.target.closest('[data-rwopen]'))) {
      var rwr = document.querySelector('[data-rwrow="' + t.dataset.rwopen + '"]');
      if (rwr) rwr.classList.toggle('hide');
      return;
    }
    if ((t = e.target.closest('[data-pglk]'))) { PG_LK = t.dataset.pglk; renderProgress(); return; }
    if ((t = e.target.closest('[data-pglp]'))) { PG_LP = t.dataset.pglp; renderProgress(); return; }

    /* ── 🚫 이 업체 글을 안 받을 사람 — 넣기 · 다시 주기 (2026-11-24 · 블로그-1124-1) ── */
    if ((t = e.target.closest('#blkAdd'))) {
      var bw = $('blkWho') && $('blkWho').value;
      if (!bw) { A.toast('넣을 사람을 고르세요'); return; }
      var bm = ($('blkMemo') && $('blkMemo').value || '').trim();
      if (!bm) { A.toast('왜 빼는지 메모를 적어 주세요. 나중에 다시 줄지 정할 때 봅니다'); return; }
      t.disabled = true;
      try {
        var ba = await A.rpc('company_block_add', { p_order: t.dataset.blkorder, p_bloggers: [bw], p_memo: bm }) || {};
        await A.loadAdmin();
        var busy = (ba.busy || [])[0];
        A.toast(ba.added ? personName(bw) + ' 님은 이제 「' + (ba.academy || '') + '」 글을 받지 않습니다'
          : '이미 목록에 있는 분입니다');
        if (busy) alert(busy.name + ' 님은 이 업체 글을 이미 ' + busy.n + '편 맡고 있습니다.\n\n'
          + '맡은 글은 그대로 두었습니다. 회수할지는 「진행 현황」에서 정해 주세요.');
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }
    if ((t = e.target.closest('[data-unblock]'))) {
      var ub = BLOCKS.filter(function (x) { return x.id === t.dataset.unblock; })[0];
      if (!ub) return;
      var um = prompt(personName(ub.blogger_id) + ' 님에게 「' + (ub.academy_name || '') + '」 글을 다시 줄 수 있게 할까요?\n\n'
        + '왜 다시 주는지 한 줄 적어 주세요. (넣고 뺀 기록은 남습니다)', '');
      if (um === null) return;
      t.disabled = true;
      try {
        var ur = await A.rpc('company_block_remove', { p_block: ub.id, p_memo: um.trim() || null }) || {};
        await A.loadAdmin();
        A.toast((ur.name || '') + ' 님은 다시 이 업체 글을 받을 수 있습니다');
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    /* ── ↩ 맡긴 글 회수 ── */
    if ((t = e.target.closest('[data-takeback]'))) {
      var tp = POSTS.filter(function (x) { return x.id === t.dataset.takeback; })[0];
      if (!tp) { A.toast('글을 찾을 수 없습니다'); return; }
      var tb = A.PEOPLE.filter(function (x) { return x.id === tp.blogger_id; })[0] || {};
      var wrote = TAKEBACK_WROTE.indexOf(tp.status) >= 0;
      /* 🔴 약관 제13조⑨ 단서 — 2026-11-04 시행 (부칙② 「시행일 이후 회수하는 게시물부터」)
         수정 요청을 받고 «다시 낼 날»까지 원고가 오지 않아 회수하는 글은 원고료가 없습니다.
         ⚠️ 서버 post_unassign 과 «같은 셈법»입니다 — 한쪽만 고치지 마세요.
            기한은 그날 22:00 까지(A.duePast · A.DUE_HOUR). */
      var noPayRework = tp.status === 'rework' && A.duePast(tp.rework_due)
        && A.kstNow().toISOString().slice(0, 10) >= '2026-11-04';
      var payIt = wrote && newTerms(tp.order_id) && !noPayRework;
      var msg = (tb.name || '이분') + ' 님에게서 이 글을 회수할까요?\n\n'
        + '· ' + (tp.keyword || '') + '\n'
        + '· ' + orderName(tp.order_id) + '\n\n'
        + (wrote
            ? (tp.status === 'approved'
                ? '이분은 원고를 다 써서 검수까지 통과했습니다.\n'
                : '이분은 이미 원고를 냈습니다.\n')
              + '약관 제10조③에 따라 원고를 낸 글은 최고관리자만 회수합니다.\n'
              + (payIt
                  ? '회수해도 이 글의 원고료' + (tp.payout_rate ? '(' + won(tp.payout_rate) + '원)' : '')
                    + '는 지급됩니다. 제13조⑨에 따라 회수한 달 정산에 붙습니다.\n'
                  : noPayRework
                    ? '수정 요청에 응하지 않아 다시 낼 날을 넘긴 글입니다.\n'
                      + '이 글의 원고료는 지급되지 않습니다 (제13조⑨ 단서 · 2026-11-04 시행).\n'
                    : '이 주문은 9월 25일 약관 시행 전에 성립해 (부칙②)\n'
                      + '이 글의 원고료는 지급되지 않습니다.\n')
              + '따로 연락도 해 주세요.\n\n'
              /* 🔴 10/4 이은총 님 결정 — 수정 요청에 답이 없으면 회수해 재배정합니다.
                 마감까지 두면 원고료는 안 나가지만 고객에게 그 편을 환불해야 해서(제6조②)
                 손해가 더 큽니다.
                 🔑 2026-11-04 부터는 «다시 낼 날»이 지난 뒤 회수하면 원고료가 안 나갑니다
                    (제13조⑨ 단서). 아래 경고는 «아직 기한 전»일 때만 뜹니다. */
              + (tp.status === 'rework' && payIt
                  ? '지금 회수하면 원래 블로거에게 원고료가 지급됩니다(제13조⑨).\n'
                    + '주문 마감까지 다시 쓸 시간이 있으면 회수해 재배정하세요.\n'
                    + '마감을 넘기면 고객 환불이 생깁니다.\n\n'
                  : '')
            : '아직 원고를 안 낸 글이라 부담은 적습니다.\n\n')
        + '글은 그대로 남고 맡은 사람만 빠집니다. 다시 나눠 주실 수 있습니다.';
      if (!confirm(msg)) return;
      var ask = await recallAsk(tb.name || '이분', (A.ORDERS.filter(function (x) { return x.id === tp.order_id; })[0] || {}).academy_name || orderName(tp.order_id), !!blockOf(tp.order_id, tp.blogger_id));
      if (!ask) return;
      var why = ask.why;
      if (wrote && !confirm('마지막 확인입니다.\n\n'
          + (tb.name || '이분') + ' 님이 낸 원고를 두고 회수합니다. 정말 진행할까요?')) return;
      t.disabled = true;
      try {
        var tr = await A.rpc(ask.block ? 'post_unassign_block' : 'post_unassign',
          { p_post: tp.id, p_reason: why.trim() || null, p_force: wrote }) || {};
        await A.loadAdmin();
        A.toast((tr.blogger || '') + ' 님에게서 회수했습니다'
          + (tr.blocked ? ' · 이 업체 글은 앞으로 이분께 안 갑니다' : '')
          + (tr.paid_anyway ? ' · 원고료 ' + won(tr.pay_amount || 0) + '원은 정산에 붙습니다'
             : tr.no_pay_rework ? ' · 수정 불응이라 원고료는 없습니다 (제13조⑨ 단서)'
             : tr.wrote ? ' · 이 주문은 약관 시행 전이라 원고료는 없습니다' : '')
          + (tr.by_owner ? '' : ' · 최고관리자에게 알림이 갑니다'));
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    /* ── ✏️ 검색어 고치기 ── */
    if ((t = e.target.closest('[data-kwedit]'))) { openKwEdit(t.dataset.kwedit); return; }
    if ((t = e.target.closest('[data-kwreason]'))) { kwReasonPick(t.dataset.kwreason); return; }
    if ((t = e.target.closest('[data-kwclose]'))) {
      var km = $('kwModal');
      if (km) { km.classList.add('hide'); km.innerHTML = ''; }
      KW_POST = null; return;
    }
    /* ⚠️ 문구를 data- 속성에 통째로 넣지 않습니다 — 줄바꿈·따옴표가 섞인 긴 글입니다.
       비밀번호 초기화와 같은 방식으로, 누를 때 만들어 복사합니다. */
    if ((t = e.target.closest('[data-kwcopy]'))) {
      var kmm = $('kwModal'), kres = kmm && kmm._kwResult;
      if (!kres) { A.toast('복사할 문구가 없습니다'); return; }
      try { await navigator.clipboard.writeText(kwMsg(kres));
        A.toast('문구를 복사했습니다'
          + (kres.phone ? '. ' + kres.phone + ' 으로 보내세요' : '. 연락처가 없습니다'));
      } catch (err) { A.toast('복사에 실패했습니다'); }
      return;
    }
    if ((t = e.target.closest('[data-kwsave]'))) {
      var kwv = ($('kwNew') || {}).value || '';
      var kwy = (($('kwWhy') || {}).value || '').trim();
      if (!kwv.trim()) { A.toast('새 검색어를 적어 주세요'); return; }
      var kwRsn = ($('kwModal') || { dataset: {} }).dataset.reason;
      if (!kwRsn) { A.toast('누가 바꾸자고 했는지(학원 요청 / 내부 교정) 골라 주세요'); return; }
      var kwPaid = kwRsn === '학원 요청';   /* 9/16 : 배정 전 글도 유료 */
      if (kwPaid && !($('kwOk') || {}).checked) { A.toast('유료 변경입니다. 고객에게 금액을 알리고 확인받았다는 칸에 체크해 주세요'); return; }
      var kwTop = topicOf(POSTS.filter(function (x) { return x.id === KW_POST; })[0] || {});
      var kwStg = kwTop && kwTop.stage ? stageBad(kwv, kwTop.stage) : null;
      if (kwStg && !confirm('이 제목은 글 내용과 학년이 안 맞습니다.\n\n'
          + '· ' + kwv.trim() + '\n· ' + kwStg + '\n\n그래도 이대로 쓰시겠습니까?')) return;
      var kwWhyBad = A.badKeyword(kwv);
      if (kwWhyBad && !confirm('이 제목은 말 조합이 이상합니다.\n\n'
          + '· ' + kwv.trim() + '\n· ' + kwWhyBad + '\n\n'
          + '학부모가 이렇게 검색하지 않으면 글을 써도 헛일입니다.\n'
          + '그래도 이대로 쓰시겠습니까?')) return;
      t.disabled = true; t.textContent = '바꾸는 중…';
      try {
        var kr = await A.rpc('post_set_keyword',
          { p_post: KW_POST, p_keyword: kwv, p_subject: null, p_note: kwy || null, p_reason: kwRsn,
            p_confirmed: kwPaid ? true : null }) || {};
        kr.why = kwy;
        var kmod = $('kwModal'); if (kmod) kmod._kwResult = kr;
        await A.loadAdmin();
        /* 창은 닫지 않습니다 — 여기서 보낼 문구를 복사하셔야 합니다 */
        var box = $('kwDone');
        if (box) box.innerHTML = '<div class="msg ok" style="margin-top:14px">'
          + '<b>바꿨습니다.</b> ' + esc(kr.was || '') + ' → <b>' + esc(kr.keyword || '') + '</b>'
          + (kr.subject ? ' <span class="chip c-off">' + esc(kr.subject) + '</span>' : '')
          + '<br>사유 · <b>' + esc(kr.reason || kwRsn) + '</b>'
          + (kr.charged ? ' <span class="chip c-wait">유료 변경 ' + won(kr.fee) + '원으로 기록</span> '
              + '<span class="mono">바꾼 분 ' + won(kr.fee_admin) + '원 · 블로거 ' + won(kr.fee_blogger) + '원</span>'
            : ' <span class="chip c-off">무료</span>')
          + (kr.topic_moved ? '<br>이 글이 다룰 내용(소재)도 새 과목에 맞춰 다시 붙였습니다.' : '')
          + (kr.notified
              ? '<br><b>블로거에게 알림톡이 나갔습니다.</b> 따로 카톡을 보내지 않으셔도 됩니다. '
                + '연락이 안 닿을 때만 아래 문구를 쓰세요.'
                + '<div class="row" style="margin-top:10px">'
                + '<button class="btn btn-p btn-s" data-kwcopy="1"><i class="ic i-clipboard-copy"></i> 보낼 문구 복사</button></div>'
              : '<br>아직 맡은 사람이 없어 알릴 곳은 없습니다.')
          + '</div>';
        var sv = document.querySelector('[data-kwsave]');
        if (sv) sv.remove();
        A.refreshReview && A.refreshReview();
      } catch (err) {
        A.toast('실패: ' + err.message);
        t.disabled = false; t.textContent = '바꾸고 알리기';
      }
      return;
    }

    /* ── 🗑 개인정보 지우기 (최고관리자 전용) ── */
    if ((t = e.target.closest('[data-erase]'))) {
      var ep = A.PEOPLE.filter(function (x) { return x.id === t.dataset.erase; })[0];
      if (!ep) { A.toast('이 사람을 찾을 수 없습니다'); return; }
      if (!confirm(ep.name + ' 님의 개인정보를 지울까요?\n\n'
        + '지우는 것 : 이름 · 생년월일 · 휴대전화 · 이메일 · 블로그 주소 ·\n'
        + '          네이버 아이디 · 보호자 성함·번호·관계 · 보호자 동의 기록 ·\n'
        + '          이 분께 갔던 알림 · 기록에 남은 이름 · 교육 요약글\n'
        + '남기는 것 : 이 분이 쓴 글(고객 자산) · 원고료 지급 내역(국세기본법 5년)\n\n'
        + '로그인은 영구히 막힙니다. 되돌릴 수 없습니다.')) return;
      var ewhy = prompt('왜 지우는지 적어 주세요.\n(우리 기록에만 남습니다)',
        '앞으로 활동하지 않기로 하여 개인정보를 파기합니다.');
      if (ewhy === null) return;
      if (!ewhy.trim()) { A.toast('지우는 사유를 적어 주세요'); return; }
      if (!confirm('마지막 확인입니다.\n\n'
        + ep.name + ' 님의 개인정보를 지웁니다. 되돌릴 수 없습니다.')) return;
      t.disabled = true; t.textContent = '지우는 중…';
      try {
        var er = await A.sb.functions.invoke('erase-blogger',
          { body: { blogger_id: ep.id, reason: ewhy.trim() } });
        var ed = er.data || {};
        if (er.error || ed.error) throw new Error(ed.error || er.error.message);
        await A.loadAdmin();
        A.toast('지웠습니다. ' + (ed.tag ? ed.tag + ', ' : '') + '알림 ' + (ed.notes_deleted || 0) + '건도 함께 지웠습니다');
      } catch (err) { A.toast('실패: ' + err.message); }
      t.disabled = false; t.innerHTML = '<i class="ic i-trash-2"></i> 개인정보 지우기';
      return;
    }

    /* ── 보호자 성함 · 휴대전화 · 관계 넣기 (관리자 전용) ── */
    if ((t = e.target.closest('[data-gset]'))) {
      var gp = A.PEOPLE.filter(function (x) { return x.id === t.dataset.gset; })[0];
      if (!gp) { A.toast('이 사람을 찾을 수 없습니다'); return; }
      showGuardian(gp);
      return;
    }
    if ((t = e.target.closest('[data-gclose]'))) {
      var gm0 = $('gModal'); if (gm0) { gm0.classList.add('hide'); gm0.innerHTML = ''; }
      return;
    }
    if ((t = e.target.closest('[data-gsave]'))) {
      t.disabled = true;
      try {
        await A.rpc('blogger_guardian_set', {
          p_id: t.dataset.gsave,
          p_name: ($('gName') || {}).value || '',
          p_phone: ($('gPhone') || {}).value || '',
          p_relation: (($('gRel') || {}).value === '기타'
            ? ($('gRelEtc') || {}).value : ($('gRel') || {}).value) || ''
        });
        var gm1 = $('gModal'); if (gm1) { gm1.classList.add('hide'); gm1.innerHTML = ''; }
        await A.loadAdmin();
        A.toast('보호자 정보를 저장했습니다. 문구를 복사해 보호자께 보내 주세요');
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-pwclose]'))) {
      $('pwModal').classList.add('hide'); $('pwModal').innerHTML = ''; return;
    }
    if ((t = e.target.closest('[data-pwcopy]'))) {
      var mm = $('pwModal');
      var w2 = A.PEOPLE.filter(function (x) { return x.id === (mm && mm.dataset.who); })[0] || {};
      var msg2 = w2.name + '님, 안녕하세요. ESC 학원지원센터입니다.\n'
        + '비밀번호를 새로 만들어 드렸습니다.\n\n'
        + '들어가는 곳 : ' + location.origin + location.pathname.replace(/[^/]*$/, '') + '\n'
        + '아이디 : ' + (w2.email || '') + '\n'
        + '비밀번호 : ' + t.dataset.pwcopy + '\n\n'
        + '이 비밀번호는 블로그 센터에서만 씁니다. 메일 비밀번호가 아닙니다.\n\n'
        + '들어가시면 왼쪽 아래 [비밀번호 바꾸기]로 본인만 아는 것으로 바꿔 주세요.\n'
        + '그다음 이 메시지를 지워 주세요. 여기 적힌 비밀번호가 대화방에 계속 남습니다.'
        + '\n\n' + (A.SIGN || 'ESC 이은총 드림');
      navigator.clipboard.writeText(msg2).then(function () {
        A.toast('문구를 복사했습니다' + (w2.phone ? '. ' + w2.phone + ' 으로 보내세요' : '. 연락처가 없습니다'));
      }, function () { A.toast('복사에 실패했습니다'); });
      return;
    }
    /* ── 생년월일 넣기·고치기 (관리자) ── */
    if ((t = e.target.closest('[data-bdedit]'))) {
      BD_EDIT[t.dataset.bdedit] = true; renderStaffAll();
      var f0 = document.querySelector('[data-bdy="' + t.dataset.bdedit + '"]');
      if (f0) { f0.focus(); f0.select(); }
      return;
    }
    if ((t = e.target.closest('[data-bdcancel]'))) {
      delete BD_EDIT[t.dataset.bdcancel]; renderStaffAll(); return;
    }
    if ((t = e.target.closest('[data-bdsave]'))) {
      var bid = t.dataset.bdsave;
      var gv = function (k) {
        var el = document.querySelector('[data-bd' + k + '="' + bid + '"]');
        return el ? parseInt((el.value || '').trim(), 10) : NaN;
      };
      var yy = gv('y'), mm = gv('m'), dd = gv('d');
      if (!yy || !mm || !dd) { A.toast('생년월일을 모두 넣어 주세요'); return; }
      if (yy < 100) yy += (yy > 30 ? 1900 : 2000);
      var dt0 = new Date(yy, mm - 1, dd);
      if (dt0.getFullYear() !== yy || dt0.getMonth() !== mm - 1 || dt0.getDate() !== dd) {
        A.toast('날짜를 다시 확인해 주세요'); return;
      }
      var iso0 = yy + '-' + ('0' + mm).slice(-2) + '-' + ('0' + dd).slice(-2);
      t.disabled = true;
      try {
        var br = await A.rpc('blogger_set_birth_admin', { p_id: bid, p_birth: iso0 }) || {};
        delete BD_EDIT[bid];
        await A.loadAdmin();
        A.toast((br.name || '') + ' 님 · ' + iso0 + ' (학년나이 ' + br.grade_age
          + '세 · 만 ' + br.real_age + '세)');
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    /* ── 보호자께 보낼 동의 요청 문구 복사 (알림톡 20번과 같은 글자) ── */
    if ((t = e.target.closest('[data-copyconsent]'))) {
      var ctxt = CONSENT_TXT[t.dataset.copyconsent] || '';
      try { await navigator.clipboard.writeText(ctxt); A.toast('복사했습니다. 보호자 휴대전화로 보내 주세요'); }
      catch (err) { prompt('복사가 막혀 있습니다. 아래를 길게 눌러 복사해 주세요', ctxt); }
      return;
    }

    /* ── 보호자 동의 표시 (만 14세 미만) ── */
    if ((t = e.target.closest('[data-guardian]'))) {
      var gw = A.PEOPLE.filter(function (x) { return x.id === t.dataset.guardian; })[0] || {};
      var gon = t.dataset.on === '1';
      /* 받은 방법·메모는 같은 상자 안에 있습니다. 상자가 없으면(옛 화면) 물어봅니다. */
      var gbox = t.closest('[data-gbox]');
      var gway = gbox && gbox.querySelector('.gway');
      var gnin = gbox && gbox.querySelector('.gnote');
      var gatin = gbox && gbox.querySelector('.gat');
      var gnote = null, gmethod = null, gat = null;
      if (gon) {
        gmethod = gway ? gway.value : null;
        gat = gatin && gatin.value ? gatin.value : null;
        gnote = gnin ? gnin.value.trim() : prompt(gw.name + ' 님의 보호자 동의를 어떻게 받으셨나요?\n'
          + '(예: 공동체장 통해 부모님 카톡 확인 · 2026-09-12)', '');
        if (gnote === null) return;                 /* 취소 */
        if (!confirm(gw.name + ' 님의 보호자 동의를\n'
          + '「' + (gmethod || '관리자 확인') + '」으로 '
          + (gat || A.today()) + ' 에 받았다고 기록할까요?')) return;
      } else if (!confirm(gw.name + ' 님의 「보호자 동의 받음」 표시를 지울까요?')) return;
      t.disabled = true;
      try {
        await A.rpc('blogger_guardian_consent',
          { p_id: gw.id, p_ok: gon, p_note: gnote || null, p_method: gmethod, p_at: gat });
        await A.loadAdmin();
        A.toast(gon ? '보호자 동의를 표시했습니다' : '표시를 지웠습니다');
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-pwreset]'))) {
      var pwid = t.dataset.pwreset;
      /* ⚠️ 블로거 목록에서만 찾으면 안 됩니다 — 블로거를 겸하지 않는 직원은
         A.PEOPLE 에 없어서 who.id 가 undefined 로 나갑니다(=조용히 실패). */
      var who = A.PEOPLE.filter(function (x) { return x.id === pwid; })[0]
             || (A.ALLSTAFF || []).filter(function (x) { return x.id === pwid; })[0];
      if (!who) { A.toast('이 사람을 찾을 수 없습니다'); return; }
      if (!confirm(who.name + ' 님의 비밀번호를 새로 만들까요?\n\n'
        + '지금 쓰던 비밀번호는 즉시 못 쓰게 됩니다.\n'
        + '새 비밀번호는 이 화면에 한 번만 보입니다. 본인에게 꼭 전해 주세요.')) return;
      t.disabled = true; t.textContent = '만드는 중…';
      try {
        var rr = await A.sb.functions.invoke('reset-password', { body: { blogger_id: who.id } });
        var dd = rr.data || {};
        if (rr.error || dd.error) throw new Error(dd.error || rr.error.message);
        showPw(who, dd.password);
      } catch (err) { A.toast('실패: ' + err.message); }
      t.disabled = false; t.innerHTML = '<i class="ic i-key-round"></i> 비밀번호 초기화';
      return;
    }

    /* 블로그 주소 고치기 */
    if ((t = e.target.closest('[data-nidedit]'))) {
      NID_EDIT[t.dataset.nidedit] = true;
      renderStaffAll();
      var f = document.querySelector('[data-nidin="' + t.dataset.nidedit + '"]');
      if (f) { f.focus(); f.select(); }
      return;
    }
    if ((t = e.target.closest('[data-nidcancel]'))) {
      delete NID_EDIT[t.dataset.nidcancel];
      renderStaffAll();
      return;
    }
    if ((t = e.target.closest('[data-nidsave]'))) {
      var nid0 = t.dataset.nidsave;
      var box = document.querySelector('[data-nidin="' + nid0 + '"]');
      if (!box) return;
      var v = A.normNid(box.value);
      if (!A.NID_OK.test(v)) {
        A.toast('네이버 아이디 형식이 아닙니다. 영문 소문자, 숫자, _, -만 쓸 수 있고 3~20자입니다');
        return;
      }
      t.disabled = true;
      try {
        await A.rpc('blogger_set_blog', { p_id: nid0, p_nid: v });
        delete NID_EDIT[nid0];
        A.toast('blog.naver.com/' + v + ' 로 고쳤습니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-rank50]'))) {
      var rin = document.querySelector('[data-rank="' + t.dataset.rank50 + '"]');
      if (!rin) return;
      var on = Number(rin.value) >= A.RANK_OUT;
      if (on) {
        rin.value = ''; rin.disabled = false;
        t.classList.remove('btn-a'); t.textContent = '50+';
      } else {
        rin.value = String(A.RANK_OUT); rin.disabled = true;
        t.classList.add('btn-a'); t.textContent = '50+ ✓';
      }
      return;
    }

    /* ── 올라간 글 : 확인 완료 ── */
    if ((t = e.target.closest('[data-verify]'))) {
      var pid = t.dataset.verify;
      var rk = document.querySelector('[data-rank="' + pid + '"]');
      t.disabled = true;
      try {
        await A.rpc('post_verify', {
          p_post: pid, p_ok: true, p_rank: rk && rk.value ? Number(rk.value) : null,
          p_note: null, p_reasons: []
        });
        A.toast('확인 완료. 이제 정산 대상입니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    /* ── 올라간 글 : 돌려보내기 — 사유 칸 열기 · 닫기 · 보내기 (2026-11-18) ── */
    if ((t = e.target.closest('[data-unvopen]'))) {
      var ub = document.querySelector('[data-unvbox="' + t.dataset.unvopen + '"]');
      if (ub) ub.classList.toggle('hide');
      return;
    }
    if ((t = e.target.closest('[data-unvetc]'))) {
      var tx = document.querySelector('[data-unvetctext="' + t.dataset.unvetc + '"]');
      if (tx) { tx.classList.toggle('hide', !t.checked); if (t.checked) tx.focus(); }
      return;
    }
    if ((t = e.target.closest('[data-unvcancel]'))) {
      var ub2 = document.querySelector('[data-unvbox="' + t.dataset.unvcancel + '"]');
      if (ub2) ub2.classList.add('hide');
      return;
    }
    if ((t = e.target.closest('[data-unvsend]'))) {
      var vid = t.dataset.unvsend;
      var reasons = [].map.call(
        document.querySelectorAll('[data-unvr="' + vid + '"]:checked'),
        function (c) { return c.value; });
      /* ⭐ 기타 — 목록에 없는 것은 직접 씁니다. 줄이나 쉼표로 나누면 여러 사유가 됩니다 */
      var etcOn2 = document.querySelector('[data-unvetc="' + vid + '"]');
      var etcTx = document.querySelector('[data-unvetctext="' + vid + '"]');
      if (etcOn2 && etcOn2.checked) {
        var etc2 = (etcTx && etcTx.value || '').split(/[\n,]/)
          .map(function (x) { return x.trim(); }).filter(Boolean);
        if (!etc2.length) {
          A.toast('「기타」를 고르셨으면 무엇이 문제인지 적어 주세요');
          if (etcTx) etcTx.focus();
          return;
        }
        reasons = reasons.concat(etc2);
      }
      if (!reasons.length) { A.toast('무엇이 문제인지 하나 이상 골라 주세요'); return; }
      var nt = document.querySelector('[data-unvnote="' + vid + '"]');
      var md = document.querySelector('[data-unvmode="' + vid + '"]:checked');
      var mode = md ? md.value : 'fix';
      t.disabled = true;
      try {
        await A.rpc('post_verify', {
          p_post: vid, p_ok: false, p_rank: null,
          p_note: (nt && nt.value.trim()) || null, p_reasons: reasons, p_mode: mode
        });
        A.toast(mode === 'fix'
          ? '「글만 고치기」로 돌려보냈습니다. 블로거가 고쳐 주소를 다시 넣으면 이 목록으로 옵니다'
          : '「원고부터 다시」로 돌려보냈습니다. 블로거에게 사유가 갑니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-act]'))) {
      var id = t.dataset.id, act = t.dataset.act;
      t.disabled = true;
      try {
        if (act === 'low') {
          var note = prompt('저품질로 표시하고 거절합니다. 사유를 적어 주세요.',
            '블로그가 검색에 노출되지 않습니다.');
          if (note === null) { t.disabled = false; return; }
          await A.rpc('blogger_decide', { p_id: id, p_status: 'rejected', p_reason: note, p_quality: 'low' });
          A.toast('저품질로 표시하고 거절했습니다');
        } else if (act === 'rejected') {
          var why = prompt('거절 사유를 적어 주세요.\n신청한 분 화면에 그대로 보입니다.',
            '블로그를 시작한 지 얼마 되지 않았습니다. 3개월 뒤 다시 신청하실 수 있습니다.');
          if (why === null) { t.disabled = false; return; }
          await A.rpc('blogger_decide', { p_id: id, p_status: 'rejected', p_reason: why });
          A.toast('거절했습니다');
        } else {
          await A.rpc('blogger_decide', { p_id: id, p_status: act, p_reason: null });
          A.toast(act === 'approved' ? '승인했습니다' : act === 'hold' ? '보류함으로 옮겼습니다'
            : act === 'paused' ? '쉬는 중으로 바꿨습니다' : '대기로 되돌렸습니다');
        }
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); }
      t.disabled = false; return;
    }

    /* 여러 명 한꺼번에 처리 */
    if ((t = e.target.closest('[data-bulk]'))) {
      var ids = pickedApply();
      if (!ids.length) { A.toast('먼저 사람을 골라 주세요'); return; }
      var act = t.dataset.bulk;
      var word = act === 'approved' ? '승인' : act === 'hold' ? '보류'
        : act === 'rejected' ? '거절' : '대기로 되돌리기';
      var why = null;
      if (act === 'rejected') {
        why = prompt('고르신 ' + ids.length + '명 모두에게 같은 사유가 갑니다.\n'
          + '신청한 분 화면에 그대로 보입니다.',
          '블로그를 시작한 지 얼마 되지 않았습니다. 3개월 뒤 다시 신청하실 수 있습니다.');
        if (why === null) return;
        if (!why.trim()) { A.toast('사유를 적어 주세요'); return; }
      } else if (!confirm(ids.length + '명을 ' + word + '할까요?'
        + (act === 'approved' ? '\n\n모두 1단계로 시작합니다. 승인 알림도 한 사람씩 따로 만듭니다.' : ''))) return;

      var btns = document.querySelectorAll('[data-bulk]');
      btns.forEach(function (b) { b.disabled = true; });
      t.textContent = '처리 중…';
      try {
        var n = await A.rpc('bloggers_decide_many', { p_ids: ids, p_status: act, p_reason: why });
        A.toast(n + '명을 ' + word + '했습니다');
        await A.loadAdmin();
      } catch (err) {
        A.toast('실패: ' + err.message);
        btns.forEach(function (b) { b.disabled = false; });
        t.textContent = word;
      }
      return;
    }

    if ((t = e.target.closest('[data-nbopen]'))) {
      var who = A.PEOPLE.filter(function (x) { return x.id === t.dataset.nbopen; })[0];
      if (who) nbEdit(t.closest('td'), who);
      return;
    }
    /* 신청자에게 보낼 문구를 만들어 복사합니다 — 그대로 문자·카톡에 붙이시면 됩니다 */
    if ((t = e.target.closest('[data-askmsg]'))) {
      var pr = t.dataset.askmsg.split(':'), kind = pr[0];
      var who = A.PEOPLE.filter(function (x) { return x.id === pr[1]; })[0];
      if (!who) return;
      var sign = '\n\n' + (A.SIGN || 'ESC 이은총 드림');
      var txt = kind === 'url'
        ? who.name + '님, 안녕하세요. ESC 학원지원센터입니다.\n'
          + '블로그 신청 감사합니다. 적어 주신 블로그 주소가 열리지 않아 확인 부탁드립니다.\n\n'
          + '적어 주신 주소 : ' + (who.blog_url || '-') + '\n\n'
          + '내 블로그에 들어가셔서 주소창에 보이는 주소를 그대로 보내 주시면 '
          + '저희가 고쳐 넣겠습니다. (blog.naver.com/ 뒤에 오는 부분입니다)\n'
          + '다시 신청하실 필요는 없습니다.' + sign
        : who.name + '님, 안녕하세요. ESC 학원지원센터입니다.\n'
          + '블로그를 열어 보니 이웃 수가 공개로 되어 있지 않아 확인이 어렵습니다.\n\n'
          + '네이버 블로그 앱에서 [내 블로그 → 통계] 로 들어가시면 이웃 수가 보입니다. '
          + '그 화면을 캡처해서 보내 주시면 됩니다.\n'
          + '꼭 필요한 것은 아니니 어려우시면 넘어가셔도 됩니다. '
          + '단계를 올릴 때 참고만 하는 숫자입니다.' + sign;
      navigator.clipboard.writeText(txt).then(function () {
        A.toast('문구를 복사했습니다' + (who.phone ? '. ' + who.phone + ' 으로 보내세요' : '. 연락처가 없습니다'));
      }, function () { A.toast('복사에 실패했습니다'); });
      return;
    }

    /* 이웃 수 비공개 — 숫자는 비우고 「확인한 때」만 남깁니다.
       그래야 「열어봤는데 안 보이더라」와 「아직 안 열어봤다」가 구분됩니다. */
    if ((t = e.target.closest('[data-nbhide]'))) {
      t.disabled = true;
      try {
        await A.rpc('blogger_set_neighbors', { p_id: t.dataset.nbhide, p_n: null });
        A.toast('비공개로 적어 두었습니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-savenb]'))) {
      var el = document.querySelector('[data-nb="' + t.dataset.savenb + '"]');
      if (!el || el.value === '') { A.toast('숫자를 넣어 주세요'); return; }
      t.disabled = true;
      try { await A.rpc('blogger_set_neighbors', { p_id: t.dataset.savenb, p_n: Number(el.value) });
        A.toast('이웃 수를 저장했습니다'); await A.loadAdmin(); }
      catch (err) { A.toast('실패: ' + err.message); }
      t.disabled = false; return;
    }

    if ((t = e.target.closest('[data-up]'))) {
      t.disabled = true;
      try { await A.rpc('blogger_set_level', { p_id: t.dataset.up, p_level: Number(t.dataset.tolv) });
        A.toast('단계를 올렸습니다'); await A.loadAdmin(); }
      catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-savec]'))) {
      var cid = t.dataset.savec, patch = {};
      document.querySelectorAll('[data-cid="' + cid + '"]').forEach(function (i) {
        patch[i.dataset.cf] = i.value.trim() || null;
      });
      if (!patch.name) { A.toast('공동체 이름은 비울 수 없습니다'); return; }
      t.disabled = true;
      var r = await A.sb.from('communities').update(patch).eq('id', cid).select();
      t.disabled = false;
      if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
      A.toast('저장했습니다'); await A.loadAdmin(); return;
    }

    /* 학원이 뒤늦게 보낸 내용을, 이미 글을 맡고 있는 분들에게 알립니다 */
    if ((t = e.target.closest('[data-chgnoti]'))) {
      var wbox = document.querySelector('[data-chgwhat="' + t.dataset.chgnoti + '"]');
      var what = wbox ? wbox.value.trim() : '';
      if (!what) { A.toast('무엇이 바뀌었는지 한 줄 적어 주세요'); wbox && wbox.focus(); return; }
      t.disabled = true;
      try {
        var cnt = await A.rpc('notify_order_changed', {
          p_order: t.dataset.chgnoti, p_what: what
        });
        A.toast(cnt ? cnt + '명에게 알렸습니다' : '지금 이 업체 글을 맡고 있는 분이 없습니다');
        if (cnt) wbox.value = '';
        await loadNoti(false);
      } catch (err) { A.toast('실패: ' + err.message); }
      t.disabled = false; return;
    }

    /* ── 리뷰 확인 ── */
    if ((t = e.target.closest('[data-rvproof]'))) {
      var r0 = await A.sb.storage.from('request-photos')
        .createSignedUrl(t.dataset.rvproof, 3600);
      if (r0.error || !r0.data) { A.toast('캡처를 불러오지 못했습니다'); return; }
      PICS = [{ url: r0.data.signedUrl, path: t.dataset.rvproof }];
      PICORDER = null; PICTAGS = {}; PSHOWN = 0;
      $('picTitle').textContent = '리뷰어가 올린 화면';
      $('picBody').innerHTML = '';
      morePics();
      $('picModal').classList.add('on');
      return;
    }
    if ((t = e.target.closest('[data-rvok]')) || (t = e.target.closest('[data-rvno]'))) {
      var ok = !!t.dataset.rvok;
      var pid = t.dataset.rvok || t.dataset.rvno;
      t.disabled = true;
      try {
        await A.rpc('post_verify', { p_post: pid, p_ok: ok, p_rank: null,
          p_note: ok ? null : '지도에서 리뷰를 찾지 못했습니다. 다시 확인해 주세요.' });
        A.toast(ok ? '확인했습니다' : '다시 올려 달라고 보냈습니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    /* ── 리뷰 주문 ── */
    if ((t = e.target.closest('[data-savemap]'))) {
      var mu = document.querySelector('[data-mapu="' + t.dataset.savemap + '"]');
      t.disabled = true;
      var r = await A.sb.from('blog_orders')
        .update({ map_url: mu && mu.value.trim() ? mu.value.trim() : null })
        .eq('id', t.dataset.savemap).select();
      t.disabled = false;
      if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
      A.toast('지도 주소를 저장했습니다'); await A.loadAdmin(); return;
    }
    if ((t = e.target.closest('[data-savevisit]'))) {
      var vs = document.querySelector('[data-visit="' + t.dataset.savevisit + '"]');
      t.disabled = true;
      var r2 = await A.sb.from('blog_orders').update({ visit_type: vs ? vs.value : 'visit' })
        .eq('id', t.dataset.savevisit).select();
      t.disabled = false;
      if (r2.error || !r2.data || !r2.data.length) { A.toast('저장 실패'); return; }
      A.toast('저장했습니다'); await A.loadAdmin(); return;
    }
    if ((t = e.target.closest('[data-rvadd]'))) {
      var oid = t.dataset.rvadd;
      var cur = rvCollect(oid); cur.push({ category: '', qty: 0, points: [] });
      document.querySelector('[data-rvspec="' + oid + '"]').innerHTML = rvSpecRows(oid, cur);
      return;
    }
    if ((t = e.target.closest('[data-rvdel]'))) {
      var pr = t.dataset.rvdel.split('_'); var oid2 = pr[0], idx = Number(pr[1]);
      var cur2 = rvCollect(oid2); cur2.splice(idx, 1);
      if (!cur2.length) cur2 = [{ category: '', qty: 0, points: [] }];
      document.querySelector('[data-rvspec="' + oid2 + '"]').innerHTML = rvSpecRows(oid2, cur2);
      return;
    }
    if ((t = e.target.closest('[data-rvsave]'))) {
      var oid3 = t.dataset.rvsave;
      var items = rvCollect(oid3).filter(function (x) { return x.category && x.qty > 0; });
      if (!items.length) { A.toast('갈래와 편수를 채워 주세요'); return; }
      t.disabled = true;
      try {
        var n = await A.rpc('review_specs_set', { p_order: oid3, p_items: items });
        A.toast('리뷰 구성 ' + n + '줄을 저장했습니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); }
      t.disabled = false; return;
    }

    /* 줌 회차 숨기기 — 지우면 참석 기록(면제 판단)이 사라지므로 숨기기만 합니다 (9/17) */
    if ((t = e.target.closest('[data-copyorder]'))) {
      var src = A.ORDERS.filter(function (x) { return x.id === t.dataset.copyorder; })[0];
      if (!src) return;
      var qv = window.prompt(src.academy_name + ' — 같은 조건으로 새 주문을 만듭니다.\n\n'
        + '· 복사하는 것 : 단가 · 업체 정보 · 글감 · 사진' + (src.is_practice ? ' · 연습 주문 원고료' : '') + '\n'
        + '· 새로 하는 것 : 입금 확인 → 자료 확인 → [의뢰 시작] → 30일\n'
        + '· 키워드는 복사하지 않습니다. 같은 검색어로 또 쓰면 글끼리 겹칩니다\n\n'
        + '몇 편으로 할까요?', String(src.total_qty || ''));
      if (qv == null) return;
      var qn2 = parseInt(qv, 10);
      if (!(qn2 > 0)) { A.toast('편수를 숫자로 넣어 주세요'); return; }
      t.disabled = true;
      try {
        await A.rpc('order_copy', { p_order: src.id, p_qty: qn2 });
        A.toast('새 주문 ' + qn2 + '편을 만들었습니다. 입금 확인 뒤 자료를 확인하고 [의뢰 시작]을 눌러 주세요. 키워드는 새로 만들어 주세요');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-practicesave]'))) {
      var pid2 = t.dataset.practicesave;
      var pon = (document.querySelector('[data-practiceon="' + pid2 + '"]') || {}).checked;
      var prv = ((document.querySelector('[data-practicerate="' + pid2 + '"]') || {}).value || '').trim();
      var prate = prv === '' ? null : Number(prv);
      if (pon && (prate == null || !(prate >= 0))) { A.toast('연습 주문의 편당 원고료를 넣어 주세요 (0원도 됩니다)'); return; }
      /* 🔴 켜면 마감이 지워지고 바로 시작됩니다 — 한 번 짚어 드립니다 (2026-11-13) */
      var po2 = A.ORDERS.filter(function (x) { return x.id === pid2; })[0] || {};
      if (pon && !po2.is_practice
        && !confirm((po2.academy_name || '이 주문') + ' 을 연습 주문으로 바꿉니다.\n\n'
          + '· 바로 블로거에게 맡기실 수 있습니다 ([의뢰 시작]을 누르실 필요가 없습니다)\n'
          + '· 주문 마감이 없어집니다' + (po2.deadline ? ' (지금 ' + po2.deadline + ' → 없음)' : '') + '\n'
          + '· 입금을 보지 않습니다\n'
          + '· 업체에는 아무 알림도 가지 않습니다\n'
          + '· 블로거 원고료는 편당 ' + won(prate) + '원이 됩니다\n\n계속할까요?')) return;
      t.disabled = true;
      try {
        var pr = await A.rpc('order_set_practice', { p_order: pid2, p_on: !!pon, p_rate: pon ? prate : null }) || {};
        A.toast(pon ? '연습 주문 · 편당 ' + won(prate) + '원'
            + (pr.now_started ? ' · 바로 맡기실 수 있습니다' : '')
            + (pr.deadline_cleared ? ' · 마감 없앰' : '')
            + (pr.updated_posts ? ' (이미 맡긴 글 ' + pr.updated_posts + '편도 바꿈)' : '')
          : '연습 주문을 껐습니다. 마감은 다시 안 생기니 필요하면 따로 넣어 주세요'
            + (pr.updated_posts ? ' (이미 맡긴 글 ' + pr.updated_posts + '편은 단계 단가로 돌림)' : ''));
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-sesshide]'))) {
      t.disabled = true;
      var hr = await A.sb.from('training_sessions').update({ hidden: t.dataset.on === '1' }).eq('id', t.dataset.sesshide).select();
      t.disabled = false;
      if (hr.error || !hr.data || !hr.data.length) { A.toast('저장 실패'); return; }
      A.toast(t.dataset.on === '1' ? '블로거 화면에서 숨겼습니다' : '블로거 화면에 다시 보입니다');
      await loadEdu(); return;
    }

    if ((t = e.target.closest('[data-refundcancel]'))) {
      var ro = A.ORDERS.filter(function (x) { return x.id === t.dataset.refundcancel; })[0];
      if (!ro) return;
      var can = POSTS.filter(function (p) { return p.order_id === ro.id && ['pending', 'assigned', 'writing'].indexOf(p.status) >= 0; }).length;
      var qs = window.prompt(ro.academy_name + ' — 중도 해지로 몇 편을 환불할까요?\n\n'
        + '· 환불되는 글은 담당자 미정 · 작성 중인 글뿐입니다 (지금 ' + can + '편)\n'
        + '· 담당자 미정 글부터, 순번이 늦은 글부터 취소하고 맡은 분께는 회수 알림이 갑니다\n'
        + '· 원고를 낸 글부터는 환불되지 않습니다', '');
      if (qs == null) return;
      var qn = parseInt(qs, 10);
      if (!(qn > 0)) { A.toast('편수를 숫자로 넣어 주세요'); return; }
      t.disabled = true;
      try {
        var rr = await A.rpc('order_refund', { p_order: ro.id, p_reason: '중도 해지', p_qty: qn, p_amount: null, p_memo: null }) || {};
        A.toast(rr.qty + '편 환불 ' + won(rr.amount) + '원을 만들었습니다. 돌려드린 뒤 [돌려줌 표시]를 눌러 주세요');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }
    if ((t = e.target.closest('[data-refundother]'))) {
      var oo = A.ORDERS.filter(function (x) { return x.id === t.dataset.refundother; })[0];
      if (!oo) return;
      var kind = window.prompt('환불 사유 번호를 넣어 주세요\n\n1 = 우리 잘못\n2 = 그 밖', '1');
      if (kind == null) return;
      var rsn = kind.trim() === '2' ? '그 밖' : kind.trim() === '1' ? '우리 잘못' : null;
      if (!rsn) { A.toast('1 또는 2를 넣어 주세요'); return; }
      var am = parseInt((window.prompt('돌려드릴 금액(원)', '') || '').replace(/[^0-9]/g, ''), 10);
      if (!(am > 0)) { A.toast('금액을 숫자로 넣어 주세요'); return; }
      var why = (window.prompt('이유를 적어 주세요 (꼭 적어야 합니다)', '') || '').trim();
      if (!why) { A.toast('이유를 적어 주세요'); return; }
      t.disabled = true;
      try {
        await A.rpc('order_refund', { p_order: oo.id, p_reason: rsn, p_qty: 0, p_amount: am, p_memo: why });
        A.toast(rsn + ' 환불 ' + won(am) + '원을 기록했습니다'); await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }
    if ((t = e.target.closest('[data-refundsent]'))) {
      var dt = window.prompt('돌려드린 날을 넣어 주세요 (예: ' + A.today() + ')', A.today());
      if (dt == null) return;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dt.trim())) { A.toast('날짜를 2026-09-15 꼴로 넣어 주세요'); return; }
      t.disabled = true;
      try {
        await A.rpc('refund_mark_sent', { p_refund: Number(t.dataset.refundsent), p_date: dt.trim() });
        A.toast('돌려준 날을 찍었습니다. 업체 진행 현황에도 한 줄 보입니다'); await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-start]'))) {
      var so = A.ORDERS.filter(function (x) { return x.id === t.dataset.start; })[0];
      if (!so) { A.toast('주문을 찾을 수 없습니다'); return; }
      var sdl = plusDays(A.today(), 30);
      if (!confirm(so.academy_name + ' — 오늘(' + mdKo(A.today()) + ')부터 시작합니다.\n'
        + '주문 마감은 ' + mdKo(sdl) + '(30일 뒤)로 정해집니다.\n\n'
        + '· 담당자가 자료 확인을 마쳤을 때만 누르세요\n'
        + '· 누르면 업체에 「오늘부터 글 작성을 시작합니다」 알림이 만들어집니다\n'
        + '· 되돌리기는 오늘 안에, 블로거에게 맡기기 전까지만 됩니다')) return;
      t.disabled = true;
      /* 🔴 복사는 «단추를 누른 그 자리»에서 해야 합니다 (2026-11-08).
         서버를 한 번이라도 다녀온 뒤에 복사하면 사파리가 「사람이 누른 것이 아니다」로 보고
         막습니다. 그러면 대신 「아래 문구를 복사해 주세요」 창이 떠서, 누르신 분은
         무엇을 하라는 것인지 알 수 없게 됩니다. 실제로 트루스코리아 때 그랬습니다.
         그래서 시작 뒤에 정해질 값(오늘 · 30일 뒤 마감 · 누른 분)을 미리 채워 먼저 복사합니다.
         🔴 이 복사를 다시 await 아래로 내리지 마세요. */
      var pre = {};
      Object.keys(so).forEach(function (k) { pre[k] = so[k]; });
      pre.started_at = new Date().toISOString();
      pre.deadline = sdl;
      pre.started_by = (A.SESSION && A.SESSION.user) ? A.SESSION.user.id : null;
      var copied = await copyQuiet(startMsg(pre));
      try {
        await A.rpc('order_start', { p_order: so.id });
        await A.loadAdmin();
        A.toast('시작했습니다. 주문 마감은 ' + mdKo(sdl) + '입니다'
          + (copied ? '. 업체에 보낼 시작 안내 문구를 복사했습니다'
                    : '. 안내 문구는 [시작 안내 문구 복사]로 꺼내실 수 있습니다'));
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }
    if ((t = e.target.closest('[data-startcopy]'))) {
      var co = A.ORDERS.filter(function (x) { return x.id === t.dataset.startcopy; })[0];
      if (co) await copyText(startMsg(co), '시작 안내 문구를 복사했습니다');
      return;
    }
    if ((t = e.target.closest('[data-startundo]'))) {
      if (!confirm('의뢰 시작을 되돌릴까요?\n\n마감일도 지워집니다. 업체에 이미 시작을 알렸다면 따로 말씀해 주세요.')) return;
      t.disabled = true;
      try {
        await A.rpc('order_start_undo', { p_order: t.dataset.startundo });
        A.toast('되돌렸습니다'); await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-paid]'))) {
      var amt = document.querySelector('[data-payamt="' + t.dataset.paid + '"]');
      /* 약관 부칙② — 시행(2026-09-25) 전에 성립(= 입금)한 주문에는 새 약관을 적용하지 않습니다.
         서버(order_set_paid)가 입금일이 9/25 전이면 이 주문을 예외(late_exempt)로 바꿉니다 (9/17 확정본) */
      var po = A.ORDERS.filter(function (x) { return x.id === t.dataset.paid; })[0] || {};
      if (!po.late_exempt && A.today() < '2026-09-25'
          && !confirm('약관 시행(9/25) 전 입금입니다.\n\n'
            + '약관 부칙②에 따라 이 주문(' + (po.academy_name || '') + ')은 새 약관 밖이라 '
            + '예외 주문이 됩니다. 주문 마감을 넘겨도 환불이나 원고료 제외가 없습니다.\n\n입금 확인을 계속할까요?')) return;
      t.disabled = true;
      try {
        await A.rpc('order_set_paid', {
          p_order: t.dataset.paid, p_amount: amt ? Number(amt.value) : null, p_when: A.today()
        });
        A.toast('입금을 확인했습니다. 담당자가 자료를 확인한 뒤 [의뢰 시작]을 눌러 주세요');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); }
      t.disabled = false; return;
    }

    if ((t = e.target.closest('[data-saveo]'))) {
      var oid2 = t.dataset.saveo, up = {};
      document.querySelectorAll('[data-oid="' + oid2 + '"]').forEach(function (i) {
        var f = i.dataset.of;
        up[f] = (f === 'info_pack' || f === 'blogger_note') ? (i.value.trim() || null)
          : i.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      });
      t.disabled = true;
      var r2 = await A.sb.from('blog_orders').update(up).eq('id', oid2).select();
      t.disabled = false;
      if (r2.error || !r2.data || !r2.data.length) { A.toast('저장 실패'); return; }
      A.toast('글감을 저장했습니다'); await A.loadAdmin(); return;
    }

    if ((t = e.target.closest('[data-openpm]'))) { openPromote(t.dataset.openpm); return; }
    if ((t = e.target.closest('[data-pmrole]'))) { PM.role = t.dataset.pmrole; pmPaint(); return; }

    if ((t = e.target.closest('[data-listf]'))) {
      var lk = t.dataset.listf;
      if (!lk) { LIST_FILTERS = []; }                 /* 「전체」 = 거르기 끄기 */
      else if (LIST_FILTERS.indexOf(lk) >= 0) {       /* 다시 누르면 꺼집니다 */
        LIST_FILTERS = LIST_FILTERS.filter(function (x) { return x !== lk; });
      } else { LIST_FILTERS = LIST_FILTERS.concat(lk); }
      renderList();
      return;
    }
    if ((t = e.target.closest('[data-staffk]'))) {
      var k = t.dataset.staffk;
      if (!k) STAFF_FILTER = [];
      else {
        var i = STAFF_FILTER.indexOf(k);
        if (i >= 0) STAFF_FILTER.splice(i, 1); else STAFF_FILTER.push(k);
      }
      renderBlogStaff(); return;
    }

    /* 담당 공동체 켜고 끄기 */
    if ((t = e.target.closest('[data-setcomm]'))) {
      var wrap = t.closest('[data-commsfor]'), sid = wrap.dataset.commsfor;
      t.classList.toggle('on');
      var picked = [];
      wrap.querySelectorAll('button.on').forEach(function (b) { picked.push(b.dataset.setcomm); });
      try {
        await A.rpc('blog_staff_set_comms', { p_id: sid, p_comms: picked });
        A.toast(picked.length ? '담당 공동체 ' + picked.length + '곳으로 바꿨습니다' : '담당 공동체를 비웠습니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); await A.loadAdmin(); }
      return;
    }

    /* 검수하기 — 학원별 / 공동체별 */
    if ((t = e.target.closest('[data-rvby]'))) { RV_BY = t.dataset.rvby; renderReview(); return; }

    /* 이름을 누르면 그 아래에 신청 내용이 펼쳐집니다 */
    if ((t = e.target.closest('[data-bopen]'))) {
      var bid = t.dataset.bopen;
      var open = document.querySelector('[data-bdet="' + bid + '"]');
      if (open) { open.remove(); return; }
      document.querySelectorAll('.bdetail').forEach(function (el) { el.remove(); });
      var who = A.PEOPLE.filter(function (x) { return x.id === bid; })[0];
      var row = document.querySelector('[data-brow="' + bid + '"]');
      if (who && row) row.insertAdjacentHTML('afterend', bDetailRow(who));
      return;
    }
    /* 그 블로거가 보는 화면으로 넘어갑니다 */
    if ((t = e.target.closest('[data-seeblog]'))) {
      A.PREVIEW_WANT = t.dataset.seeblog;   /* applyView 가 이 사람을 먼저 엽니다 */
      A.applyView('blogger');
      return;
    }

    /* 「이 사람 화면 보기」 — 왼쪽 전환 스위치를 그 사람으로 맞춥니다 */
    if ((t = e.target.closest('[data-seeas]'))) {
      var sid = t.dataset.seeas;
      A.applyView('reviewer');
      var pw = $('previewWho');
      if (pw) { pw.value = sid; A.pickPreview('reviewer', sid); }
      return;
    }

    if ((t = e.target.closest('[data-noti]'))) {
      NOTI_TAB = t.dataset.noti; NOTI_KIND = ''; renderNoti(); return;
    }
    if ((t = e.target.closest('[data-notikind]'))) {
      NOTI_KIND = t.dataset.notikind; renderNoti(); return;
    }

    if ((t = e.target.closest('[data-noticopy]'))) {
      var nn = NOTI.filter(function (x) { return x.id === t.dataset.noticopy; })[0];
      if (!nn) return;
      var ntxt = nn.body + notiBtnUrl(nn);
      try { await navigator.clipboard.writeText(ntxt); A.toast('문구를 복사했습니다'); }
      catch (err) { window.prompt('아래 내용을 복사해 보내주세요', ntxt); }
      return;
    }

    /* 📤 이 알림을 그대로 알림톡으로 — 변수는 알림에 담겨 있습니다 */
    if ((t = e.target.closest('[data-notisend]'))) {
      var sn = NOTI.filter(function (x) { return x.id === t.dataset.notisend; })[0];
      if (!sn) return;
      if (!confirm('「' + sn.title + '」 를 ' + notiWho(sn).name + ' 님께\n'
        + fmtPhone(notiPhone(sn)) + ' 로 알림톡 보냅니다. (14.3원)')) return;
      t.disabled = true; t.textContent = '보내는 중…';
      var sr = await notiSendOne(sn);
      if (sr.ok) { A.toast('보냈습니다'); renderNoti(); }
      else {
        A.toast(sr.skipped ? '보내지 않았습니다: ' + sr.skipped : '실패: ' + sr.error);
        t.disabled = false; t.innerHTML = '<i class="ic i-send"></i> 알림톡';
      }
      return;
    }
    /* 보낼 수 있는 것을 한꺼번에 — 한 건씩 차례로 보내고 결과를 줄로 쌓습니다 */
    if ((t = e.target.closest('#notiSendAll'))) {
      var list = notiRows().filter(notiCanSend);
      if (!list.length) { A.toast('보낼 수 있는 알림이 없습니다'); return; }
      if (!confirm(list.length + '건을 알림톡으로 보냅니다.\n\n'
        + '진짜로 나가고 약 ' + Math.round(list.length * 14.3).toLocaleString()
        + '원이 듭니다. 계속할까요?')) return;
      t.disabled = true;
      var box = $('notiSendMsg'), ok = 0, skip = 0, bad = 0;
      for (var i = 0; i < list.length; i++) {
        box.innerHTML = '<div class="mono">' + list.length + '건 중 ' + (i + 1) + '건째 보내는 중…</div>';
        var rr = await notiSendOne(list[i]);
        if (rr.ok) ok++;
        else if (rr.skipped) { skip++; box.insertAdjacentHTML('beforeend',
          '<div class="mono">· ' + esc(notiWho(list[i]).name) + ' — 안 보냄: ' + esc(rr.skipped) + '</div>'); }
        else { bad++; box.insertAdjacentHTML('beforeend',
          '<div class="mono"><i class="ic i-circle-alert"></i> ' + esc(notiWho(list[i]).name) + ' — 실패: ' + esc(rr.error) + '</div>'); }
      }
      box.insertAdjacentHTML('beforeend', '<div class="note" style="margin-top:9px"><b>끝났습니다.</b> '
        + '보냄 ' + ok + '건 · 안 보냄 ' + skip + '건 · 실패 ' + bad + '건</div>');
      await A.loadAdmin();
      return;
    }
    if ((t = e.target.closest('[data-notisent]'))) {
      t.disabled = true;
      try { await A.rpc('notify_sent', { p_ids: [t.dataset.notisent] }); await loadNoti(false); }
      catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    /* 「5번으로 가기」 — 남은 글을 먼저 맡기라고 보낼 때 */
    if ((t = e.target.closest('[data-goassign]'))) {
      var ael = $('asOrder');
      if (ael) { ael.value = t.dataset.goassign; if (ael.onchange) ael.onchange(); }
      A.show('assign');
      return;
    }
    /* 「3번으로 가기」 · 「4번으로 가기」 — 그 주문을 골라 둔 채로 넘어갑니다 */
    if ((t = e.target.closest('[data-gopay]'))) {
      A.show('orders');
      setTimeout(function () {
        var el = document.querySelector('[data-ordercard="' + t.dataset.gopay + '"]');
        if (el) {
          el.scrollIntoView({ block: 'center' });
          el.style.outline = '2px solid var(--amber)'; el.style.outlineOffset = '3px';
        }
      }, 150);
      return;
    }
    if ((t = e.target.closest('[data-gokw2]'))) {
      $('kwOrder').value = t.dataset.gokw2;
      $('kwOrder').onchange();
      A.show('kw');
      return;
    }

    /* 잘못 만들어진 글 지우기 (아직 아무도 안 맡은 것만) */
    if ((t = e.target.closest('[data-delpost]'))) {
      e.preventDefault();
      var dp = POSTS.filter(function (x) { return x.id === t.dataset.delpost; })[0] || {};
      if (!confirm('「' + (dp.keyword || '') + '」\n\n이 글을 지울까요? 되돌릴 수 없습니다.')) return;
      try {
        var dn = await A.rpc('posts_delete', { p_posts: [t.dataset.delpost] });
        A.toast(dn ? '지웠습니다' : '이미 맡긴 글이라 지울 수 없습니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); }
      return;
    }
    if ((t = e.target.closest('#delChecked'))) {
      var sel = picked('pk-post');
      if (!sel.length) { A.toast('지울 글을 체크해 주세요'); return; }
      if (!confirm(sel.length + '편을 지울까요? 되돌릴 수 없습니다.')) return;
      try {
        var dn2 = await A.rpc('posts_delete', { p_posts: sel });
        A.toast(dn2 + '편을 지웠습니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); }
      return;
    }

    if ((t = e.target.closest('[data-pullpics]'))) {
      var pullO = A.ORDERS.filter(function (x) { return x.id === t.dataset.pullpics; })[0];
      if (pullO) showPullPhotos(pullO);
      return;
    }
    if ((t = e.target.closest('[data-pullclose]'))) {
      var pm0 = $('pullModal'); if (pm0) { pm0.classList.add('hide'); pm0.innerHTML = ''; }
      return;
    }
    if ((t = e.target.closest('[data-pulldo]'))) {
      var ids = t.dataset.pulldo.split(':');
      var fromO = A.ORDERS.filter(function (x) { return x.id === ids[1]; })[0];
      if (!confirm((fromO ? orderLabel(fromO) + ' 의 ' : '') + '사진을 가져옵니다.'
        + '\n\n이미 글에 쓴 사진이면 네이버가 중복으로 잡을 수 있습니다. 계속할까요?')) return;
      t.disabled = true;
      try {
        var pr = await A.rpc('order_pull_photos', { p_order: ids[0], p_from: ids[1] });
        var pm1 = $('pullModal'); if (pm1) { pm1.classList.add('hide'); pm1.innerHTML = ''; }
        A.toast(pr.added + '장을 가져왔습니다 (이 주문 사진 ' + pr.total + '장)');
        await A.loadAdmin();
        renderOrders();
      } catch (err) {
        A.toast('가져오지 못했습니다: ' + err.message);
        t.disabled = false;
      }
      return;
    }

    /* 학원이 보낸 사진 보기 — 비공개 저장소라 1시간짜리 임시 주소를 만들어 띄웁니다 */
    if ((t = e.target.closest('[data-seepics]'))) {
      var po = A.ORDERS.filter(function (x) { return x.id === t.dataset.seepics; })[0];
      if (!po) return;
      t.disabled = true;
      try { await showPics(po); } catch (err) { A.toast('불러오지 못했습니다: ' + err.message); }
      t.disabled = false;
      return;
    }

    /* 연습 면제 — 연습글을 안 마쳐도 진짜 주문을 맡게 풉니다 (이은총 님 2026-10-27) */
    if ((t = e.target.closest('[data-pexempt]'))) {
      var pxOn = t.dataset.on !== '1';
      var pxName = (A.PEOPLE.filter(function (x) { return x.id === t.dataset.pexempt; })[0] || {}).name || '이 블로거';
      if (pxOn && !confirm(pxName + ' 님의 연습글을 면제합니다.\n\n연습글을 올리지 않아도 업체가 돈을 낸 진짜 주문을 맡게 됩니다. 계속할까요?')) return;
      t.disabled = true;
      try {
        await A.rpc('blogger_set_practice_exempt', { p_blogger: t.dataset.pexempt, p_on: pxOn });
        await A.loadAdmin();
        A.toast(pxOn ? '연습 면제를 켰습니다' : '연습 면제를 껐습니다');
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    /* ── 교육 면제 (이은총 님 2026-11-12) ──
       이미 일을 아는 사람(대표·실무자 등)이 블로거로 글을 쓸 때, 필수 교육 영상과
       1차 줌을 다시 듣지 않아도 글을 받게 풀어 줍니다.
       🔴 승인 상태·품질 검사는 그대로입니다 — 교육 부분만 건너뜁니다.
       🔴 「완료」로 바꾸지 않고 「교육 면제」로 적습니다. 안 들은 것을 들은 것처럼
          적어 두면 나중에 누가 무엇을 들었는지 알 수 없습니다. */
    if ((t = e.target.closest('[data-eexempt]'))) {
      var exOn = t.dataset.on !== '1';
      var exName = (A.PEOPLE.filter(function (x) { return x.id === t.dataset.eexempt; })[0] || {}).name || '이 블로거';
      if (exOn && !confirm(exName + ' 님의 교육을 면제합니다.\n\n'
        + '필수 교육 영상과 1차 줌을 듣지 않아도 글을 받게 됩니다.\n'
        + '이미 일을 잘 아는 분에게만 켜 주세요. 계속할까요?')) return;
      t.disabled = true;
      try {
        await A.rpc('blogger_set_edu_exempt', { p_blogger: t.dataset.eexempt, p_on: exOn });
        await A.loadAdmin();
        A.toast(exOn ? exName + ' 님 교육을 면제했습니다. 이제 글을 받을 수 있습니다'
          : exName + ' 님 교육 면제를 껐습니다');
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-wants]'))) {
      t.disabled = true;
      try {
        await A.rpc('blogger_set_wants_admin',
          { p_id: t.dataset.wants, p_want: t.dataset.on !== '1' });
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-copylink]'))) {
      var lu = t.dataset.copylink;
      try { await navigator.clipboard.writeText(lu); A.toast('주소를 복사했습니다'); }
      catch (err) { window.prompt('아래 주소를 복사해 보내주세요', lu); }
      return;
    }

    if ((t = e.target.closest('[data-copystatus]'))) {
      var url0 = t.dataset.copystatus;
      try { await navigator.clipboard.writeText(url0); A.toast('주소를 복사했습니다. 업체에 보내주세요'); }
      catch (err) { window.prompt('아래 주소를 복사해 업체에 보내주세요', url0); }
      return;
    }

    if ((t = e.target.closest('[data-delorder]'))) {
      var o0 = A.ORDERS.filter(function (x) { return x.id === t.dataset.delorder; })[0] || {};
      var made = (prog(o0.id).made || 0);
      if (!confirm('「' + (o0.academy_name || '') + '」 주문을 지울까요?\n\n'
        + '만들어둔 글 ' + made + '편도 같이 지워집니다. 되돌릴 수 없습니다.\n'
        + '기록을 남기고 싶으시면 취소하고 상태를 「종료」로 바꿔 주세요.')) return;
      t.disabled = true;
      try {
        var res = await A.rpc('order_delete', { p_order: t.dataset.delorder });
        A.toast((res.academy || '') + ' 주문과 글 ' + (res.posts || 0) + '편을 지웠습니다');
        await A.loadAdmin();
      } catch (err) { A.toast(err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-psend]'))) {
      /* 영업실장 커미션을 보냈다고 표시합니다. 표시한 달은 다시 마감할 수 없습니다 */
      if (!confirm('이 영업실장에게 커미션을 보낸 것으로 표시합니다.\n\n표시하면 이 달은 다시 마감할 수 없습니다. 계속할까요?')) return;
      try { await A.rpc('partner_payout_send', { p_id: t.dataset.psend }); A.toast('보낸 것으로 표시했습니다'); await loadPay(); }
      catch (err) { A.toast('실패: ' + err.message); }
      return;
    }
    if ((t = e.target.closest('[data-send]'))) {
      if (!confirm('이 공동체에 돈을 보낸 것으로 표시할까요?\n표시하면 해당 글들이 정산 완료로 바뀝니다.')) return;
      t.disabled = true;
      try { await A.rpc('payout_send', { p_id: t.dataset.send }); A.toast('보낸 것으로 표시했습니다');
        await A.loadAdmin(); await loadPay(); }
      catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }

    if ((t = e.target.closest('[data-att]'))) { await openAttend(t.dataset.att); return; }
    if ((t = e.target.closest('[data-attclose]'))) {
      var was = ATT_OPEN; ATT_OPEN = null; if (was) attBox(was); return;
    }
    if ((t = e.target.closest('[data-matmove]'))) {
      t.disabled = true;
      await matMove(t.dataset.matmove, Number(t.dataset.dir));
      return;
    }
    if ((t = e.target.closest('[data-delmat]'))) {
      if (!confirm('이 자료를 지울까요?')) return;
      await A.sb.from('training_materials').delete().eq('id', t.dataset.delmat);
      A.toast('지웠습니다'); await loadEdu(); return;
    }
    /* ── 직원 교육 ── */
    if ((t = e.target.closest('[data-delsfmat]'))) {
      if (!confirm('이 직원 교육 자료를 지울까요?\n본 기록도 같이 지워집니다.')) return;
      var dr = await A.sb.from('training_materials').delete().eq('id', t.dataset.delsfmat);
      if (dr.error) { A.toast('지우기 실패: ' + dr.error.message); return; }
      A.toast('지웠습니다'); await loadEdu(); return;
    }
    if ((t = e.target.closest('[data-seen]'))) {
      var mid = t.dataset.seen, sid = myStaffId();
      if (!sid) { A.toast('로그인 정보를 못 찾았습니다'); return; }
      t.disabled = true;
      var ir = await A.sb.from('staff_training_seen')
        .insert({ staff_id: sid, material_id: mid });
      t.disabled = false;
      if (ir.error) { A.toast('실패: ' + ir.error.message); return; }
      A.toast('봤다고 남겼습니다'); await loadEdu(); return;
    }
    if ((t = e.target.closest('[data-unseen]'))) {
      var mid2 = t.dataset.unseen, sid2 = myStaffId();
      t.disabled = true;
      var xr = await A.sb.from('staff_training_seen')
        .delete().eq('staff_id', sid2).eq('material_id', mid2);
      t.disabled = false;
      if (xr.error) { A.toast('실패: ' + xr.error.message); return; }
      A.toast('취소했습니다'); await loadEdu(); return;
    }
    if ((t = e.target.closest('[data-sumok]')) || (t = e.target.closest('[data-sumno]'))) {
      var ok = !!t.dataset.sumok, k = (t.dataset.sumok || t.dataset.sumno).split('|');
      var nt = document.querySelector('[data-sumnote="' + (t.dataset.sumok || t.dataset.sumno) + '"]');
      if (!ok && !confirm('다시 써 달라고 돌려보낼까요?\n블로거에게 알림이 갑니다.')) return;
      t.disabled = true;
      try {
        await A.rpc('training_review', {
          p_material: k[0], p_blogger: k[1], p_ok: ok,
          p_note: nt && nt.value.trim() ? nt.value.trim() : null
        });
        A.toast(ok ? '이수 처리했습니다' : '다시 써 달라고 보냈습니다');
        await loadEdu();
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }
    if ((t = e.target.closest('[data-saverp]'))) {
      var rp = document.querySelector('[data-rp="' + t.dataset.saverp + '"]');
      t.disabled = true;
      var r = await A.sb.from('training_sessions')
        .update({ replay_url: rp && rp.value.trim() ? rp.value.trim() : null })
        .eq('id', t.dataset.saverp).select();
      t.disabled = false;
      if (r.error || !r.data || !r.data.length) { A.toast('저장 실패 (권한 확인 필요)'); return; }
      A.toast('녹화본 주소를 저장했습니다'); await loadEdu(); return;
    }
    if ((t = e.target.closest('[data-attok]')) || (t = e.target.closest('[data-attno]'))) {
      var ok = !!t.dataset.attok;
      var kk = (t.dataset.attok || t.dataset.attno).split('|');
      t.disabled = true;
      try {
        await A.rpc('training_attend_confirm', { p_session: kk[0], p_blogger: kk[1], p_ok: ok });
        A.toast(ok ? '이수 처리했습니다' : '되돌렸습니다');
        await loadEdu(); await openAttend(kk[0]);
      } catch (err) { A.toast('실패: ' + err.message); t.disabled = false; }
      return;
    }
    if ((t = e.target.closest('[data-mark]'))) {
      var parts = t.dataset.mark.split('|');
      try { await A.rpc('training_attend', { p_session: parts[0], p_blogger: parts[1], p_mode: parts[2] });
        await loadEdu(); await openAttend(parts[0]); A.toast('저장했습니다'); }
      catch (err) { A.toast('실패: ' + err.message); }
      return;
    }
  });

  /* ── 줌 참석 체크 ──
     ⚠️ 예전엔 이걸 #eduProgress 에 그려서, 누르는 순간 아래의 「누가 어디까지 왔나」
     표가 통째로 사라졌습니다. 이제 줌 일정 바로 아래 자기 자리(#eduAtt)에 폅니다.
     ⚠️ 낸 요약을 여기서 읽던 것도 뺐습니다 — 「낸 내용 확인하기」로 올라갑니다.
     그것 때문에 줄마다 높이가 들쭉날쭉해서 표가 늘어졌습니다. */
  var ATT_OPEN = null;
  function attBox(sid) {
    var s2 = ALLSESS.filter(function (x) { return x.id === sid; })[0];
    if (!s2) return;
    var TK = (s2.track || 'blog');
    var box = $(TK === 'review' ? 'rvEduAtt' : 'eduAtt');
    if (!box) return;
    if (ATT_OPEN !== sid) { box.innerHTML = ''; return; }

    var appr = A.PEOPLE.filter(function (p) { return p.status === 'approved' && inComm(p.id); });
    box.innerHTML = '<div class="card" style="margin:10px 0">'
      + '<div class="row" style="justify-content:space-between;margin-bottom:10px">'
      + '<b>' + (s2.kind === 't1' ? '1차 교육' : '2차 교육') + ' · ' + A.fdt(s2.held_at) + ' 참석 체크</b>'
      + '<div class="row">' + commPick('eduComm3' + (TK === 'review' ? 'R' : ''))
      + '<button class="btn btn-s" data-attclose="1">닫기</button></div></div>'
      + '<div class="mono" style="margin-bottom:8px">못 온 사람이 녹화본을 보고 낸 요약은 '
      + '[낸 내용 확인하기]에서 읽고 통과시키시면 됩니다.</div>'
      + '<div class="tblbox tblscroll"><table><thead><tr><th>이름</th><th>공동체</th>'
      + '<th>지금</th><th></th></tr></thead><tbody>'
      + appr.map(function (p) {
        var a = ATT.filter(function (x) { return x.session_id === sid && x.blogger_id === p.id; })[0];
        var now = !a ? '<span class="mono">체크 안 함</span>'
          : a.mode === 'live'
            ? '<span class="chip c-ok">실시간</span>'
              + (a.self_at ? ' <span class="chip">본인 체크</span>' : '')
            : a.mode === 'video'
              ? (a.confirmed_at ? '<span class="chip c-ok">녹화본 이수</span>'
                : '<span class="chip c-wait">녹화본 확인 대기</span>')
              : '<span class="chip c-bad">결석</span>';
        return '<tr><td><b>' + esc(p.name) + '</b></td>'
          + '<td class="mono">' + esc(A.commName(p.community_id)) + '</td>'
          + '<td>' + now + '</td><td><div class="row" style="gap:4px">'
          + '<button class="btn btn-s" style="padding:3px 7px" data-mark="' + sid + '|' + p.id + '|live">실시간</button>'
          + '<button class="btn btn-s" style="padding:3px 7px" data-mark="' + sid + '|' + p.id + '|video">녹화본</button>'
          + '<button class="btn btn-s" style="padding:3px 7px" data-mark="' + sid + '|' + p.id + '|absent">결석</button>'
          + '</div></td></tr>';
      }).join('') + '</tbody></table></div></div>';
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  async function openAttend(sid) {
    ATT_OPEN = (ATT_OPEN === sid) ? null : sid;   /* 같은 것을 또 누르면 접힙니다 */
    attBox(sid);
  }

  /* 추가 폼 */
  $('btnAddComm').onclick = async function () {
    var name = $('newComm').value.trim(); if (!name) { A.toast('이름을 적어 주세요'); return; }
    this.disabled = true;
    var r = await A.sb.from('communities').insert({ name: name }).select();
    this.disabled = false;
    if (r.error) { A.toast('추가 실패: ' + r.error.message); return; }
    $('newComm').value = ''; A.toast('추가했습니다');
    await A.loadAdmin();
  };
  $('btnAddOrder').onclick = async function () {
    var name = $('no_name').value.trim(), qty = Number($('no_qty').value);
    if (!name || !qty) { A.toast('업체 이름과 편수를 넣어 주세요'); return; }
    this.disabled = true;
    try {
      await A.rpc('order_create', {
        p_academy: name, p_qty: qty, p_sale: Number($('no_price').value) || sale().normal,
        /* 🔴 마감일은 보내지 않습니다 — 「의뢰 시작」 때 서버가 그날 + 30일로 정합니다 */
        p_deadline: null, p_region: $('no_region').value.trim() || null
      });
      /* 지금 보고 있는 갈래로 만듭니다 (order_create 는 블로그 기준이라 뒤에서 표시만 바꿉니다) */
      if ((A.TRACK || 'blog') === 'review') {
        var last = await A.sb.from('blog_orders').select('id')
          .eq('academy_name', name).order('created_at', { ascending: false }).limit(1);
        if (last.data && last.data.length) {
          await A.sb.from('blog_orders').update({ track: 'review' }).eq('id', last.data[0].id);
        }
      }
      A.toast('주문을 만들었습니다');
      $('no_name').value = ''; $('no_qty').value = '';
      await A.loadAdmin();
    } catch (e) { A.toast('실패: ' + e.message); }
    this.disabled = false;
  };
  $('btnAddSession').onclick = async function () {
    if (!$('ns_at').value) { A.toast('날짜를 넣어 주세요'); return; }
    this.disabled = true;
    var r = await A.sb.from('training_sessions').insert({
      kind: $('ns_kind').value, held_at: new Date($('ns_at').value).toISOString(),
      zoom_url: $('ns_url').value.trim() || null
    }).select();
    this.disabled = false;
    if (r.error) { A.toast('추가 실패: ' + r.error.message); return; }
    $('ns_url').value = ''; A.toast('일정을 추가했습니다'); await loadEdu();
  };
  $('btnAddMat').onclick = async function () {
    var title = $('nm_title').value.trim(), url = $('nm_url').value.trim();
    if (!title || !url) { A.toast('제목과 주소를 넣어 주세요'); return; }
    this.disabled = true;
    var r = await A.sb.from('training_materials').insert({
      title: title, url: url, minutes: Number($('nm_min').value) || null,
      min_chars: Number($('nm_chars').value) || 150,
      check_question: $('nm_q').value.trim() || null, required: $('nm_req').checked,
      skip_if_t1: $('nm_skipt1') ? $('nm_skipt1').checked : false,
      sort: MATS.length
    }).select();
    this.disabled = false;
    if (r.error) { A.toast('추가 실패: ' + r.error.message); return; }
    $('nm_title').value = ''; $('nm_url').value = ''; $('nm_q').value = ''; $('nm_chars').value = '';
    A.toast('자료를 올렸습니다'); await loadEdu();
  };

  /* 직원 교육 자료 올리기 — 같은 표에 track 만 'staff' 로 넣습니다.
     ⚠️ 요약을 안 받으므로 min_chars·확인질문은 안 씁니다. 필수도 뜻이 없어 false 입니다. */
  if ($('btnAddSfMat')) $('btnAddSfMat').onclick = async function () {
    var title = $('sm_title').value.trim(), url = $('sm_url').value.trim();
    if (!title || !url) { A.toast('제목과 주소를 넣어 주세요'); return; }
    this.disabled = true;
    var r = await A.sb.from('training_materials').insert({
      title: title, url: url, minutes: Number($('sm_min').value) || null,
      required: false, track: 'staff',
      sort: ALLMATS.filter(function (x) { return x.track === 'staff'; }).length
    }).select();
    this.disabled = false;
    if (r.error) { A.toast('추가 실패: ' + r.error.message); return; }
    $('sm_title').value = ''; $('sm_url').value = ''; $('sm_min').value = '';
    A.toast('자료를 올렸습니다'); await loadEdu();
  };

  /* 리뷰 갈래 교육 — 같은 표에 track 만 'review' 로 넣습니다 */
  if ($('btnAddRvSession')) $('btnAddRvSession').onclick = async function () {
    if (!$('rns_at').value) { A.toast('날짜를 넣어 주세요'); return; }
    this.disabled = true;
    var r = await A.sb.from('training_sessions').insert({
      kind: $('rns_kind').value, held_at: new Date($('rns_at').value).toISOString(),
      zoom_url: $('rns_url').value.trim() || null, track: 'review'
    }).select();
    this.disabled = false;
    if (r.error) { A.toast('추가 실패: ' + r.error.message); return; }
    $('rns_url').value = ''; A.toast('리뷰 교육 일정을 추가했습니다'); await loadEdu();
  };
  if ($('btnAddRvMat')) $('btnAddRvMat').onclick = async function () {
    var title = $('rnm_title').value.trim(), url = $('rnm_url').value.trim();
    if (!title || !url) { A.toast('제목과 주소를 넣어 주세요'); return; }
    this.disabled = true;
    var r = await A.sb.from('training_materials').insert({
      title: title, url: url,
      min_chars: Number($('rnm_min').value) || 150,
      check_question: $('rnm_q').value.trim() || null, required: $('rnm_req').checked,
      sort: ALLMATS.length, track: 'review'
    }).select();
    this.disabled = false;
    if (r.error) { A.toast('추가 실패: ' + r.error.message); return; }
    $('rnm_title').value = ''; $('rnm_url').value = ''; $('rnm_q').value = '';
    A.toast('리뷰 교육 자료를 올렸습니다'); await loadEdu();
  };

  document.addEventListener('change', async function (e) {
    /* 신청 목록 — 전체 선택 / 낱개 체크 */
    if (e.target.id === 'bulkAll') {
      var on = e.target.checked;
      document.querySelectorAll('.pk-apply').forEach(function (c) { c.checked = on; });
      refreshBulk();
    }
    if (e.target.classList.contains('pk-apply')) refreshBulk();

    if (e.target.id === 'allPosts')
      document.querySelectorAll('.pk-post').forEach(function (c) { c.checked = e.target.checked; });
    if (e.target.id === 'allPeople')
      pplSeen().forEach(function (c) { c.checked = e.target.checked; });   /* 이름을 찾는 중이면 보이는 사람만 */
    if (e.target.classList.contains('pk-post') || e.target.classList.contains('pk-ppl')
      || e.target.id === 'allPosts' || e.target.id === 'allPeople') refreshPick();

    if (e.target.dataset && e.target.dataset.ostatus) {
      try { await A.rpc('order_close', { p_order: e.target.dataset.ostatus, p_status: e.target.value });
        A.toast('주문 상태를 바꿨습니다'); await A.loadAdmin(); }
      catch (err) { A.toast('실패: ' + err.message); }
    }

    if (e.target.dataset && e.target.dataset.lv) {
      try { await A.rpc('blogger_set_level', { p_id: e.target.dataset.lv, p_level: Number(e.target.value) });
        A.toast('단계를 바꿨습니다'); await A.loadAdmin(); }
      catch (err) { A.toast('실패: ' + err.message); }
    }

    /* 블로거 병행 체크 */
    if (e.target.dataset && e.target.dataset.also) {
      try {
        await A.rpc('blogger_set_also', { p_id: e.target.dataset.also, p_also: e.target.checked });
        A.toast(e.target.checked ? '글도 받게 했습니다' : '글은 안 받게 했습니다');
        await A.loadAdmin();
      } catch (err) { A.toast('실패: ' + err.message); await A.loadAdmin(); }
    }
  });
  /* ESC 직원 신청·직분은 홈페이지 관리자 페이지에서 다룹니다 */
  ['goEscStaff', 'goEscStaff2'].forEach(function (id) {
    var b = $(id);
    if (b) b.onclick = function () {
      window.open('https://intomarketing.co.kr/hakwon/admin.html#staff', '_blank', 'noopener');
    };
  });

  $('picClose').onclick = function () { $('picModal').classList.remove('on'); };
  /* 사진 칸을 누르면 새 창 대신 넘겨 보기 (12/18) — Ctrl·⌘ 누르고 누르면 예전처럼 새 창.
     꼬리표로 돌려 둔 각도 그대로 보이고, 「더 보기」로 안 펼친 사진까지 넘어갑니다 */
  $('picBody').addEventListener('click', function (e) {
    var a = e.target.closest('[data-pv]'); if (!a) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    A.photoViewer(PICS.map(function (x) {
      var at = A.picStamp(x.path);
      return { url: x.url, when: at ? A.fdt(at) + ' 받음' : '', rot: (PICTAGS[x.path] || {}).r || 0 };
    }), Number(a.dataset.pv));
  });
  $('picModal').onclick = function (e) { if (e.target === this) this.classList.remove('on'); };

  /* 글 나눠주기 — 「연습 필요」 블로거만 한 번에 체크 (다른 사람 체크는 풉니다) */
  if ($('selPractice')) $('selPractice').onclick = function () {
    var boxes = document.querySelectorAll('.pk-ppl'), n = 0;
    [].forEach.call(boxes, function (c) { c.checked = !!c.dataset.practice; if (c.checked) n++; });
    $('pplFind').value = ''; pplFilter();
    $('allPeople').checked = false;
    refreshPick();
    A.toast(n ? '연습 필요 블로거 ' + n + '명을 체크했습니다' : '지금 맡길 수 있는 사람 중 연습 필요 블로거가 없습니다');
  };
  $('fName').oninput = renderList;
  $('fComm').onchange = renderList;
  $('fLevel').onchange = renderList;
})(window.ESC);
