/* 블로거 화면 */
(function (A) {
  'use strict';
  var $ = A.$, esc = A.esc, won = A.won;
  var MY = [], SESS = [], MATS = [], MINE = [], ATT = [], PAY = [], NOTI = [], CUR = null;
  var PREVIEW = false;   /* 관리자가 블로거 화면을 들여다보는 중이면 true */
  var LOADN = 0;         /* 불러오는 사이 다른 사람으로 넘어가면 늦게 온 앞사람 자료를 버립니다 (12/29) */

  /* ── 갈래(블로그 / 리뷰) ──
     한 사람이 블로그도 쓰고 리뷰도 올릴 수 있습니다. 그래서 받아온 것은 통째로 두고
     (ALL_*), 지금 고른 갈래 것만 걸러서 화면에 씁니다.
     교육도 갈래마다 따로라서 서버 판정(blogger_ready(id, track))과 같은 기준으로 거릅니다. */
  var ALL_MY = [], ALL_SESS = [], ALL_MATS = [];
  function TK() { return A.isRv() ? 'review' : 'blog'; }
  function ofTrack(list) {
    var t = TK();
    return (list || []).filter(function (x) { return (x.track || 'blog') === t; });
  }
  function applyTrack() {
    /* 강의용 주문의 글은 성과 낼 때만 나옵니다 — 끝낸 글 · 정산 숫자에 섞지 않습니다 (2027-01-01) */
    MY = ofTrack(ALL_MY).filter(function (p) { return !p.is_lecture; }); SESS = ofTrack(ALL_SESS); MATS = ofTrack(ALL_MATS);
    CUR = null;                       /* 갈래가 바뀌면 보고 있던 글은 다른 갈래 것입니다 */
  }
  /* 갈래를 바꾸면 core.js 가 불러 줍니다 */
  A.afterBloggerTrack = function () {
    if (!A.ME) return;
    applyTrack();
    renderInbox(); renderEdu(); renderWork(); renderPay();
    lockPreview();
  };

  /* 내 작업함 맨 위의 [📝 블로그] [⭐ 리뷰] — 관리자 사이드바의 것과 같은 data-track 을 씁니다 */
  function renderTrackSw() {
    var box = $('bTrackSw'); if (!box) return;
    var nB = ALL_MY.filter(function (p) { return (p.track || 'blog') === 'blog'; }).length;
    var nR = ALL_MY.filter(function (p) { return (p.track || 'blog') === 'review'; }).length;
    box.innerHTML = '<div class="tracksw" style="margin-bottom:16px">'
      + '<button data-track="blog"' + (A.isRv() ? '' : ' class="on"') + '><i class="ic i-notebook-pen"></i> 블로그'
      + (nB ? ' <b>' + nB + '</b>' : '') + '</button>'
      + '<button data-track="review"' + (A.isRv() ? ' class="on"' : '') + '><i class="ic i-star"></i> 리뷰'
      + (nR ? ' <b>' + nR + '</b>' : '') + '</button></div>';
  }

  /* 글쓰기 화면에 남겨 두는 상태.
     ⚠️ 예전엔 submitted 가 빠져 있어서 **원고를 내는 순간 글이 화면에서 사라졌습니다.**
     검수 중인지 통과됐는지 볼 데가 없어져 「주소 넣는 곳을 못 찾겠다」가 됩니다. */
  var WORKST = ['assigned', 'writing', 'rework', 'submitted', 'approved', 'published'];

  /* 글 쓰기 화면에서 열 수 있는 글 — 성과를 내는 글은 정산까지 끝났어도(강의용 주문의 글도) 열립니다 (2027-01-02) */
  function findPost(id) { return ofTrack(ALL_MY).filter(function (x) { return x.id === id; })[0]; }
  function statWait(r) { return !r.submitted_at; }
  function workList() {
    var l = MY.filter(function (x) { return WORKST.indexOf(x.status) >= 0; });
    var cur = CUR && stOf(CUR.id);
    STROWS.forEach(function (r) {
      /* 아직 안 낸 글 + 지금 보고 있는 업체의 글 (다 낸 지난 주문까지 쌓이면 고르기가 길어집니다) */
      if (!statWait(r) && !(cur && cur.order_id === r.order_id)) return;
      var x = findPost(r.post_id);
      if (x && l.indexOf(x) < 0) l.push(x);
    });
    return l;
  }

  /* 관리자가 「블로거」로 전환했을 때 — 그 사람 눈으로 보이는 화면을 그대로 그립니다.
     보기만 되고 버튼은 잠급니다. (서버도 남의 글은 못 건드리게 막혀 있습니다) */
  A.loadBloggerPreview = async function (id) {
    var who = A.PEOPLE.filter(function (x) { return x.id === id; })[0];
    if (!who) { A.toast('블로거를 고르세요'); return; }

    /* 자기 자신을 고른 것이면 미리보기가 아니라 「내 블로거 화면」입니다 — 잠그지 않습니다.
       관리자가 블로거를 병행할 때 자기 글을 실제로 쓰고 낼 수 있어야 하니까요.
       (서버는 my_posts 뷰와 RPC 가 전부 auth.uid() 기준이라 남의 것은 어차피 못 건드립니다) */
    if (A.SESSION && A.SESSION.user && id === A.SESSION.user.id) {
      A.ME = who; CUR = null; A.SELF_BLOG = true;
      A.$('previewBar').classList.add('hide');
      A.$('meRole').textContent = '내 블로거 화면';
      await A.loadBlogger();          /* PREVIEW 를 false 로 되돌리고 진짜 내 것을 읽습니다 */
      A.openApp('b-inbox');
      return;
    }

    PREVIEW = true; A.ME = who; CUR = null;
    var n = ++LOADN;
    /* 본인 화면을 보다가 넘어오면 「보는 중」 표시가 꺼져 있습니다 — 다시 켭니다 (12/29) */
    A.SELF_BLOG = false;
    A.$('previewBar').classList.remove('hide');
    A.$('meRole').textContent = A.WORDS().who + ' 화면 보는 중';
    A.$('previewName').textContent = who.name;

    /* ⚠️ 미리보기는 my_posts 뷰가 아니라 blog_posts 를 직접 읽습니다(남의 것을 봐야 하므로).
       그래서 뷰가 붙여 주던 **소재와 태그를 여기서 따로 가져와야** 합니다 —
       안 그러면 관리자 눈에는 「이 글에서 다룰 이야기」가 통째로 빠져 보입니다. */
    var r = await A.sb.from('blog_posts')
      .select('*, blog_orders(academy_name,region,info_pack,blogger_note,academy_url,photo_paths,photo_note,'
        + 'photo_tags,track,map_url,visit_type,tags,is_practice,is_lecture,deadline),'
        + 'blog_topics(title,body,subject,tags)')
      .eq('blogger_id', id).order('due_date');
    var myRows = (r.data || []).map(function (x) {
      var o = x.blog_orders || {}; delete x.blog_orders;
      var t = x.blog_topics || {}; delete x.blog_topics;
      /* my_posts 뷰는 주문 마감을 order_deadline 으로 줍니다 — 미리보기도 같은 이름으로 (2026-11-26 · 블로그-1126-1) */
      x.order_deadline = o.deadline || null; delete o.deadline;
      Object.assign(x, o);
      x.topic_title = t.title; x.topic_body = t.body;
      x.topic_subject = t.subject; x.topic_tags = t.tags;
      return x;
    });
    var d = await Promise.all([
      A.sel('training_sessions', { order: 'held_at' }),
      A.sel('training_materials_public', { order: 'sort' }),
      A.sel('training_progress', { eq: { blogger_id: id } }),
      A.sel('training_attendance', { eq: { blogger_id: id } }),
      A.sel('blog_payouts', { eq: { blogger_id: id }, order: 'month', asc: false }),
      A.sel('notifications', { eq: { blogger_id: id }, order: 'created_at', asc: false }),
      loadStats(id)
    ]);
    if (n !== LOADN) return;
    ALL_MY = myRows; ALL_SESS = d[0]; ALL_MATS = d[1]; MINE = d[2]; ATT = d[3]; PAY = d[4]; NOTI = d[5];
    STROWS = d[6]; STDRAFT = {}; STEDIT = {};

    applyTrack();
    renderInbox(); renderEdu(); renderWork(); renderPay();
    A.openApp('b-inbox');
    lockPreview();
  };

  /* 미리보기에서는 손대지 못하게 잠급니다 */
  function lockPreview() {
    if (!PREVIEW) return;
    ['b-inbox', 'b-edu', 'b-work', 'b-pay'].forEach(function (s) {
      document.querySelectorAll('.screen[data-screen="' + s + '"] button,'
        + ' .screen[data-screen="' + s + '"] input,'
        + ' .screen[data-screen="' + s + '"] textarea,'
        + ' .screen[data-screen="' + s + '"] select').forEach(function (el) {
          if (el.id === 'workPick') return;    /* 글 넘겨보기는 되게 둡니다 */
          /* 갈래 고르기(블로그/리뷰)도 잠그면 안 됩니다 — 무엇을 바꾸는 버튼이 아니라
             무엇을 볼지 고르는 칸입니다. 잠가 두면 관리자가 리뷰어 화면을 못 봅니다. */
          if (el.closest && el.closest('#bTrackSw')) return;
          /* ⚠️ 사진 보기·받기도 잠그면 안 됩니다 — 무엇을 바꾸는 게 아니라 보는 것입니다.
             잠가 두어서 관리자가 블로거 화면에서 사진을 못 보고 ZIP 도 못 받았습니다. */
          if (el.matches && el.matches('[data-getpics],[data-zippics]')) return;
          /* 「AI에 넣을 내용 한 번에 복사」도 읽기만 하는 것이라 관리자가 눌러 확인할 수 있게 둡니다 (12/29) */
          if (el.id === 'btnCopyAi') return;
          if (el.matches && el.matches('[data-stshots]')) return;   /* 낸 캡처 보기 */
          /* 영상 [다시 보기] · [영상 보기]도 보는 것뿐이라 잠그지 않습니다 (11/30) */
          if (el.matches && el.matches('[data-play][data-view]')) return;
          el.disabled = true;
        });
    });
  }
  A.afterBloggerRender = lockPreview;

  A.loadBlogger = async function () {
    PREVIEW = false;
    var n = ++LOADN;
    /* 🔴 반드시 내 것만 골라 읽습니다.
       검수자·관리자를 **병행하는 블로거**는 표를 통째로 읽을 권한이 있어서,
       거르지 않으면 남의 교육 이수·참석·정산·알림이 자기 것처럼 보입니다.
       (2026-09-06 실제로 그렇게 보였습니다 — 남이 이수한 영상이 「이수 완료」로 떴습니다)
       평범한 블로거는 어차피 자기 것만 보이므로 걸러도 결과가 같습니다. */
    var meId = (A.SESSION && A.SESSION.user) ? A.SESSION.user.id : null;
    var d = await Promise.all([
      A.sel('my_posts', { order: 'due_date' }),
      A.sel('training_sessions', { order: 'held_at' }),
      A.sel('training_materials_public', { order: 'sort' }),
      A.sel('training_progress',   { eq: { blogger_id: meId } }),
      A.sel('training_attendance',  { eq: { blogger_id: meId } }),
      A.sel('blog_payouts',   { eq: { blogger_id: meId }, order: 'month', asc: false }),
      A.sel('notifications',
        { eq: { blogger_id: meId, audience: 'blogger' }, order: 'created_at', asc: false }),
      loadStats(meId)
    ]);
    if (n !== LOADN) return;
    ALL_MY = d[0]; ALL_SESS = d[1]; ALL_MATS = d[2]; MINE = d[3]; ATT = d[4]; PAY = d[5]; NOTI = d[6];
    STROWS = d[7]; STDRAFT = {}; STEDIT = {};
    /* 관리자가 만들어 준 임시 비밀번호를 아직 쓰고 있는지 (my_account 는 본인 것만 보입니다) */
    try {
      var acc = await A.sel('my_account');
      A.PW_TEMP = !!(acc && acc[0] && acc[0].pw_temp_at);
    } catch (e) { A.PW_TEMP = false; }
    if (n !== LOADN) return;
    applyTrack();
    renderInbox(); renderEdu(); renderWork(); renderPay();
  };

  /* 글을 많이 받고 싶은지 본인이 켭니다 — 켠 사람에게 먼저 배정됩니다 */
  function renderWants() {
    var box = $('bWants'); if (!box) return;
    var on = !!A.ME.wants_more;
    box.innerHTML = '<div class="card" style="margin-bottom:18px">'
      + '<div class="row" style="justify-content:space-between;gap:12px">'
      + '<div style="min-width:220px;flex:1">'
      + '<b style="font-size:14.5px">글을 더 받고 싶으신가요?</b>'
      + '<div class="mono" style="margin-top:4px;line-height:1.6">'
      + '켜 두시면 남는 글을 먼저 드립니다. 켠 분이 여럿이면 '
      + '이번 달 적게 받은 분부터 차례로 드리니 한 사람에게 몰리지 않습니다.<br>'
      + '언제든 끄실 수 있습니다. 꺼 두셔도 글은 받으실 수 있습니다.</div></div>'
      + '<button class="btn ' + (on ? 'btn-a' : '') + '" id="bWantsBtn">'
      + (on ? '<i class="ic i-star-fill"></i> 많이 받기 끄기' : '많이 받고 싶어요') + '</button>'
      + '</div></div>';

    $('bWantsBtn').onclick = async function () {
      if (PREVIEW) { A.toast('미리보기에서는 바꿀 수 없습니다'); return; }
      this.disabled = true;
      try {
        var v = await A.rpc('blogger_set_wants', { p_want: !on });
        A.ME.wants_more = v;
        A.toast(v ? '많이 받는 것으로 해두었습니다' : '평소대로 받습니다');
        renderWants();
      } catch (e) { A.toast('실패: ' + e.message); this.disabled = false; }
    };
  }

  /* 안 읽은 알림 — 「할 일」 아래에 제목만 3건. 누르면 내용이 펼쳐집니다 (2027-01-02 — 예전엔 본문까지 8건이 떠서 할 일이 밀려났습니다) */
  var NOTIN = 3;
  function renderNoti() {
    var box = $('bNoti'); if (!box) return;
    var unread = NOTI.filter(function (n) { return !n.read_at; });
    if (!unread.length) { box.innerHTML = ''; return; }
    var left = unread.length - NOTIN;
    box.innerHTML = '<div class="sec">새 소식 <small>' + unread.length + '건</small>'
      + '<button class="link" style="float:right" id="bNotiRead">모두 읽음</button></div><div class="notis">'
      + unread.slice(0, NOTIN).map(function (n) {
        return '<details><summary><b>' + esc(n.title) + '</b><span class="mono">' + A.fdt(n.created_at) + '</span></summary>'
          + '<pre>' + esc(n.body) + '</pre>'
          + (n.link ? '<button class="btn btn-s" data-go="' + esc(n.link) + '">바로 가기 →</button>' : '')
          + '</details>';
      }).join('') + '</div>'
      + (left > 0 ? '<button class="btn btn-s" id="bNotiMore" style="margin-top:8px">더 보기 (' + left + '건)</button>' : '');

    if ($('bNotiMore')) $('bNotiMore').onclick = function () { NOTIN += 10; renderNoti(); lockPreview(); };
    $('bNotiRead').onclick = async function () {
      this.disabled = true;
      try { await A.rpc('notify_read'); NOTI.forEach(function (n) { n.read_at = 'x'; }); renderNoti(); }
      catch (e) { A.toast('실패: ' + e.message); }
    };
  }

  /* ══ 올린 글 성과 내기 (2027-01-01 · 나-0101-4 · 블로그-1221-2) ══
     주문 마감 11일 뒤부터(고객 보고가 마감 2주 뒤라 그 전에 모읍니다 · 1/2 결정), 그 주문에서 내가 올린 글마다 조회수 · 공감 · 댓글 수와 화면 캡처를 냅니다.
     🔴 어떤 글이 열리는지는 서버(blog_stats_rows)만 정합니다 — 여기서 날짜를 다시 세지 마세요.
     기한이 지나도 낼 수 있고, 낸 뒤에도 고칠 수 있습니다(고친 때가 남습니다). 원고료와는 상관없습니다.
     ⭐ 2027-01-02 — 내는 곳은 「2 글 쓰기」의 4단계입니다. 내 작업함 「할 일」에는 업체마다 한 줄만 뜹니다. */
  var STROWS = [], STDRAFT = {}, STEDIT = {};
  var BPICS = [];   /* 지금 펼쳐 둔 받은 사진 */
  async function loadStats(id) {
    try { return await A.rpc('blogger_stats_list', { p_blogger: id }) || []; }
    catch (e) { console.warn('성과', e.message); return []; }
  }
  function stOf(id) { return STROWS.filter(function (r) { return r.post_id === id; })[0]; }
  function stDraft(r) {
    return STDRAFT[r.post_id] || (STDRAFT[r.post_id] = {
      v: r.submitted_at ? r.views : '', l: r.submitted_at ? r.likes : '', c: r.submitted_at ? r.comments : '', f: [] });
  }
  function stForm(r) {
    var d = stDraft(r), id = r.post_id;
    var n = function (k, label) {
      return '<label class="stn"><span>' + label + '</span><input class="inp" type="number" inputmode="numeric" min="0" step="1"'
        + ' data-stin="' + k + '" data-id="' + id + '" value="' + esc(String(d[k])) + '" placeholder="0"></label>';
    };
    return '<div class="stnums">' + n('v', '조회수') + n('l', '공감') + n('c', '댓글') + '</div>'
      + '<div class="row" style="margin-top:10px">'
      + '<label class="btn btn-s" style="cursor:pointer"><i class="ic i-image"></i> 화면 캡처 고르기'
      + '<input type="file" accept="image/*" multiple data-stfile="' + id + '" style="display:none"></label>'
      + '<span class="mono" data-stfn="' + id + '">' + stFileText(r) + '</span></div>'
      + '<div class="row" style="margin-top:12px"><button class="btn btn-a btn-s" data-stsend="' + id + '">'
      + (r.submitted_at ? '고친 내용 내기' : '이 글 성과 내기') + '</button>'
      + (r.submitted_at ? '<button class="btn btn-s" data-stcancel="' + id + '">그만두기</button>' : '') + '</div>';
  }
  function stFileText(r) {
    var n = stDraft(r).f.length;
    return n ? n + '장 골랐습니다'
      : r.submitted_at ? '새로 고르지 않으면 전에 낸 캡처 ' + (r.shots || []).length + '장을 그대로 씁니다'
      : '세 숫자가 보이게 1장에서 5장까지';
  }
  function stGroups() {
    var by = {}, keys = [];
    STROWS.forEach(function (r) { if (!by[r.order_id]) { by[r.order_id] = []; keys.push(r.order_id); } by[r.order_id].push(r); });
    return keys.map(function (k) { return by[k]; });
  }
  /* 내 작업함 「할 일」 — 업체마다 한 줄 */
  function stTodo() {
    var today = A.today();
    return stGroups().filter(function (g) { return g.some(statWait); }).map(function (g) {
      var wait = g.filter(statWait), due = g[0].due_on, over = due < today;
      return '<div class="job"><div><h4>' + esc(g[0].academy_name) + '</h4>'
        + '<div class="meta">성과 낼 글 <b>' + wait.length + '편</b>' + (wait.length < g.length ? ' · 낸 글 ' + (g.length - wait.length) + '편' : '')
        + ' · 조회수 · 공감 · 댓글 수와 화면 캡처</div></div><div class="right">'
        + '<span class="dday calm">' + (over ? '기한 지남 · 지금도 낼 수 있습니다' : esc(due) + '까지') + '</span>'
        + '<button class="btn btn-a btn-s" data-open="' + wait[0].post_id + '" data-step4="1">성과 내러 가기</button></div></div>';
    });
  }
  function stOld() {
    var g = stGroups().filter(function (x) { return !x.some(statWait); });
    return g.length ? '<details class="stold"><summary>성과를 다 낸 업체 ' + g.length + '곳</summary>' + g.map(function (x) {
      return '<div class="job"><div><h4>' + esc(x[0].academy_name) + '</h4><div class="meta">낸 글 ' + x.length + '편</div></div>'
        + '<div class="right"><button class="btn btn-s" data-open="' + x[0].post_id + '" data-step4="1">보기 · 고치기</button></div></div>';
    }).join('') + '</details>' : '';
  }
  /* 「2 글 쓰기」의 4단계. 성과를 안 받는 글(연습글 등)에는 그리지 않습니다 */
  function stStep(p) {
    var sh = function (cls, chip) {
      return '<div class="step ' + cls + '" id="step4"><div class="sh"><span class="sn">4</span>성과 내기' + chip + '</div>';
    };
    var r = stOf(p.id);
    if (!r) {
      /* 아직 안 열린 글 — 여기 날짜는 «안내»일 뿐입니다. 실제로 여는 것은 서버(blog_stats_rows)이고, 그 규칙이 바뀌면 여기도 같이 고치세요 */
      if (p.is_practice || p.is_lecture || !p.order_deadline || p.order_deadline < '2027-01-01') return '';
      var from = new Date(Date.parse(p.order_deadline + 'T00:00:00Z') + 11 * 86400000).toISOString().slice(0, 10);
      var soon = from > A.today();
      return sh('lock', '<span class="chip">' + (soon ? from + ' 부터' : '아직 잠겨 있습니다') + '</span>')
        + '<div class="mono">' + (soon ? '주문 마감 11일 뒤인 <b>' + from + '</b>부터 낼 수 있습니다. ' : '글을 올리고 3번에 주소를 넣으시면 열립니다. ')
        + '조회수 · 공감 · 댓글 수를 적고 화면 캡처를 올리시면 됩니다.</div></div>';
    }
    var done = !statWait(r), mates = STROWS.filter(function (x) { return x.order_id === r.order_id; });
    var at = mates.indexOf(r) + 1, over = r.due_on < A.today();
    return sh(done ? 'done' : 'now', done ? '<span class="chip c-ok">냈습니다</span>'
        : '<span class="chip ' + (over ? 'c-wait' : 'c-info') + '">' + (over ? '기한 지남 · 지금도 낼 수 있습니다' : esc(r.due_on) + '까지') + '</span>')
      + '<div class="mono" style="margin-bottom:10px">' + esc(r.academy_name) + ' · ' + mates.length + '편 중 ' + at + '번째 글'
      + ' · 낸 글 ' + (mates.length - mates.filter(statWait).length) + '편</div>'
      + (done && !STEDIT[r.post_id]
        ? '<div class="stgot">조회수 <b>' + won(r.views) + '</b> · 공감 <b>' + won(r.likes) + '</b> · 댓글 <b>' + won(r.comments) + '</b>'
          + '<span class="mono">' + A.fdt(r.submitted_at) + ' 냄' + (r.updated_at ? ' · ' + A.fdt(r.updated_at) + ' 고침' : '') + '</span></div>'
          + '<div class="row"><button class="btn btn-s" data-stshots="' + r.post_id + '">캡처 ' + (r.shots || []).length + '장 보기</button>'
          + '<button class="btn btn-s" data-stedit="' + r.post_id + '">고치기</button></div>'
        : '<div class="note"><b>조회수 · 공감 · 댓글 수</b>를 적고, 글 제목과 그 숫자가 보이는 <b>화면 캡처</b>를 올려 주세요.<br>'
          + '댓글은 화면에 보이는 숫자 그대로 적어 주세요. 내가 단 답글도 포함입니다.<br>'
          + '<span class="mono">기한이 지나도 낼 수 있고, 원고료와는 상관이 없습니다.</span></div>' + stForm(r))
      + '</div>';
  }
  function toStep4() { var el = $('step4'); if (el) el.scrollIntoView({ block: 'center' }); }
  document.addEventListener('input', function (e) {
    var t = e.target.closest && e.target.closest('[data-stin]'); if (!t) return;
    var r = stOf(t.dataset.id); if (r) stDraft(r)[t.dataset.stin] = t.value;
  });
  document.addEventListener('change', function (e) {
    var t = e.target.closest && e.target.closest('[data-stfile]'); if (!t) return;
    var r = stOf(t.dataset.stfile); if (!r) return;
    var f = [].slice.call(t.files || []);
    if (f.length > 5) { A.toast('캡처는 5장까지 올릴 수 있습니다'); f = f.slice(0, 5); }
    if (f.some(function (x) { return x.size > 10 * 1024 * 1024; })) { A.toast('한 장이 10MB를 넘습니다. 다른 캡처를 골라 주세요'); f = []; }
    stDraft(r).f = f;
    var s = document.querySelector('[data-stfn="' + r.post_id + '"]'); if (s) s.textContent = stFileText(r);
  });
  async function stSend(r, btn) {
    var d = stDraft(r), nums = [d.v, d.l, d.c].map(function (x) { return String(x).trim(); });
    if (nums.some(function (x) { return !/^\d{1,9}$/.test(x); })) { A.toast('조회수 · 공감 · 댓글 수를 숫자로 모두 적어 주세요. 없으면 0입니다'); return; }
    if (!d.f.length && !r.submitted_at) { A.toast('화면 캡처를 1장 이상 골라 주세요'); return; }
    btn.disabled = true; btn.textContent = '내는 중…';
    try {
      var paths = d.f.length ? [] : r.shots;
      for (var i = 0; i < d.f.length; i++) {
        var f = d.f[i], ext = ((f.name.split('.').pop() || '').toLowerCase().match(/^(png|jpe?g|webp|heic|heif|gif)$/) || ['jpg'])[0];
        /* 덮어쓰기 권한이 없어 이름을 늘 새로 짓습니다 */
        var path = 'proof/' + A.SESSION.user.id + '/stat-' + r.post_id + '-' + Date.now() + '-' + i + '.' + ext;
        var up = await A.sb.storage.from('request-photos').upload(path, f);
        if (up.error) throw new Error(up.error.message);
        paths.push(path);
      }
      await A.rpc('stats_submit', { p_post: r.post_id, p_views: +nums[0], p_likes: +nums[1], p_comments: +nums[2], p_shots: paths });
      delete STDRAFT[r.post_id]; delete STEDIT[r.post_id];
      var was = statWait(r), me = A.SESSION.user.id, rows = await loadStats(me);
      var left = rows.filter(function (x) { return x.order_id === r.order_id && statWait(x); });
      A.toast(!was ? '고친 성과를 냈습니다' : left.length ? '성과를 냈습니다. 다음 글로 넘어갑니다 (' + left.length + '편 남음)' : '이 업체 글의 성과를 모두 냈습니다. 고맙습니다');
      if (!PREVIEW && A.ME && A.ME.id === me) {
        STROWS = rows; renderInbox();
        /* 올리는 사이 다른 글을 열었으면 그 화면은 건드리지 않습니다 (적던 것이 지워집니다) */
        if (CUR && CUR.id === r.post_id) {
          if (was && left.length) CUR = findPost(left[0].post_id) || CUR;
          renderWork(); toStep4();
        }
      }
    } catch (err) {
      A.toast('실패: ' + err.message);
      btn.disabled = false; btn.textContent = r.submitted_at ? '고친 내용 내기' : '이 글 성과 내기';
    }
  }
  document.addEventListener('click', async function (e) {
    var t = e.target.closest && e.target.closest('[data-stsend],[data-stedit],[data-stcancel],[data-stshots]'); if (!t) return;
    var r = stOf(t.dataset.stsend || t.dataset.stedit || t.dataset.stcancel || t.dataset.stshots); if (!r) return;
    if (t.dataset.stshots) { A.showShots(r.shots); return; }
    if (PREVIEW) return;
    if (t.dataset.stsend) { stSend(r, t); return; }
    delete STDRAFT[r.post_id];
    if (t.dataset.stedit) STEDIT[r.post_id] = 1; else delete STEDIT[r.post_id];
    renderWork(); toStep4();
  });

  /* 이수는 「요약을 내고 → 관리자가 통과시킨 것」만 인정합니다.
     내기만 한 것(waiting)은 아직 이수가 아닙니다. */
  function progOf(id) {
    return MINE.filter(function (g) { return g.material_id === id; })[0] || null;
  }
  /* 1차 줌을 들었나 — 숨긴 회차도 셉니다(서버 blogger_ready 와 같은 규칙: 실시간 또는 녹화본 확인됨) */
  function cameT1() {
    var t1 = SESS.filter(function (s) { return s.kind === 't1'; }).map(function (s) { return s.id; });
    return ATT.some(function (a) {
      return t1.indexOf(a.session_id) >= 0 && (a.mode === 'live' || (a.mode === 'video' && a.confirmed_at));
    });
  }
  function ready() {
    var came = cameT1();
    /* 「1차 줌 면제」 영상은 줌을 들은 분께는 필수가 아닙니다 (9/17) */
    var req = MATS.filter(function (m) { return m.required && !(m.skip_if_t1 && came); });
    var done = req.filter(function (m) {
      var g = progOf(m.id); return g && g.status === 'approved';
    }).length;
    var wait = req.filter(function (m) {
      var g = progOf(m.id); return g && g.status === 'submitted';
    }).length;
    var t1 = SESS.filter(function (s) { return s.kind === 't1'; }).map(function (s) { return s.id; });
    var att1 = ATT.some(function (a) { return t1.indexOf(a.session_id) >= 0 && ['live', 'video'].indexOf(a.mode) >= 0; });
    /* ⚠️ 1차 줌을 배정 조건에서 뺄 수 있습니다 (관리자 설정).
       서버 blogger_ready 와 같은 규칙이어야 화면과 실제가 어긋나지 않습니다. */
    var needT1 = (A.FORM || {}).require_t1 !== false;
    /* 🔴 교육 면제 (2026-11-12) — 관리자가 풀어 준 분께는 교육을 다 마친 것으로 봅니다.
       서버 blogger_ready 도 같게 봅니다. 여기만 빼면 서버는 글을 주는데 화면은
       「교육이 안 끝났습니다」라고 해서 블로거가 헷갈립니다. */
    var exempt = !!(A.ME && A.ME.edu_exempt);
    return {
      videoDone: done, videoWait: wait, videoNeed: req.length,
      t1: att1, needT1: needT1, exempt: exempt,
      ok: exempt || (done >= req.length && (!needT1 || att1))
    };
  }

  /* 「글만 고치기」로 돌려받은 글 (2026-12-11 · 블로그-1211-1) — 원고는 통과 그대로, 올린 네이버 글만 고치면 됩니다 */
  function isFix(p) { return p.status === 'approved' && !!p.fix_asked_at; }

  function renderInbox() {
    var r = ready();
    var lv = A.levelOf(A.ME.level);
    var todo = MY.filter(function (p) {
      return ['assigned', 'writing', 'rework', 'approved'].indexOf(p.status) >= 0;
    });
    /* 이번 달 = 링크를 넣은 날의 달 (확인까지 끝난 글) */
    var monthDone = MY.filter(function (p) {
      return ['verified', 'paid'].indexOf(p.status) >= 0 && A.kstMonth(p.published_at) === A.thisMonth();
    });

    var W = A.WORDS(), RV = A.isRv();

    renderNoti();
    renderWants();
    renderTrackSw();
    var stat = RV ? [] : stTodo();
    $('bhWho').textContent = A.ME.name + ' 님, 반갑습니다.';
    $('bStats').innerHTML =
      s(todo.length + stat.length, '지금 할 일') + s(monthDone.length, '이번 달 끝낸 ' + W.what)
      + s(A.ME.level + '단계', '내 단계 (' + rateLabel(lv) + ')')
      + s(won(monthDone.reduce(function (a, p) { return a + (p.late_nopay ? 0 : (p.payout_rate || 0)) + (p.kw_bonus || 0); }, 0)), '이번 달 받을 돈 (원)');

    /* ⚠️ 임시 비밀번호는 카톡 대화방에 그대로 남아 있습니다. 본인 것으로 바꾸게 띄웁니다.
       막지는 않습니다 — 급한 일은 그대로 하실 수 있어야 합니다. */
    var pw = $('pwWarn');
    if (pw) pw.innerHTML = (A.PW_TEMP && !PREVIEW)
      ? '<div class="note warn" style="margin-bottom:18px">'
        + '<b><i class="ic i-key-round"></i> 비밀번호를 바꿔 주세요.</b> 지금 쓰시는 것은 담당자가 만들어 드린 '
        + '임시 비밀번호입니다. 카톡에 그대로 남아 있어서 다른 사람이 볼 수 있습니다.'
        + '<div class="row" style="margin-top:10px">'
        + '<button class="btn btn-p btn-s" data-pwme="1"><i class="ic i-key-round"></i> 지금 바꾸기</button>'
        + '<span class="mono">1분이면 됩니다</span></div></div>'
      : '';

    $('bGate').innerHTML = r.ok ? '' :
      '<div class="note warn" style="margin-bottom:18px"><b>아직 '
      + (RV ? '리뷰어 교육' : '교육') + '이 안 끝났습니다.</b> '
      + (r.needT1
        ? '1차 교육 참석' + (r.t1 ? ' <span style="color:var(--ok)">✓</span>' : ' <b style="color:var(--bad)">미완</b>') + ' · '
        : '')
      + '필수 영상 ' + r.videoDone + '/' + r.videoNeed
      + '. 다 마치셔야 ' + A.josa(W.what, '이') + ' 배정됩니다. '
      + '<button class="link" data-go="b-edu">' + (RV ? '리뷰어 교육' : '교육') + ' 받으러 가기 →</button></div>';

    /* 통과됐고 **오늘 올릴 날**인 글만 맨 위에 띄웁니다.
       예정일이 아직 안 온 글까지 「올려 주세요」라고 하면 혼란만 줍니다.

       ⚠️ 리뷰는 흐름이 다릅니다 — 검수(approved) 단계가 아예 없고, 대신 **올릴 시각**
       (write_at)이 정해져 있습니다. 그래서 「지금 올릴 것 / 시각을 기다리는 것」으로 가릅니다. */
    var today = A.today();
    if (RV) { renderRvTodo(todo); return renderLevelBox(lv); }
    var pub = todo.filter(function (p) {
      return p.status === 'approved' && (!p.publish_on || p.publish_on <= today);
    });
    var soon = todo.filter(function (p) {
      return p.status === 'approved' && p.publish_on && p.publish_on > today;
    });
    $('bTodo').innerHTML = (pub.length
      ? '<div class="note ok" style="margin-bottom:14px"><b>오늘 올릴 글이 ' + pub.length + '편 있습니다.</b><br>'
      + '올리신 뒤 [2 글 쓰기] 3번 칸에 올린 글 주소를 넣어 주세요. '
      + '주소가 없으면 저희가 올린 줄 몰라서 정산에 잡히지 않습니다.<br>'
      + '<span class="mono">' + pub.map(function (p) { return esc(p.keyword || ''); }).join(' · ') + '</span></div>'
      : '')
      + (soon.length
      ? '<div class="note" style="margin-bottom:14px"><b>원고가 통과됐고 올릴 날을 기다리는 글이 '
      + soon.length + '편 있습니다.</b> 그날이 되면 올리시면 됩니다.<br>'
      + '<span class="mono">' + soon.map(function (p) {
          return esc(p.publish_on) + ' · ' + esc(p.keyword || '');
        }).join(' / ') + '</span></div>'
      : '')
      + stat.join('')
      + (todo.length ? todo.map(function (p) {
      /* 통과된 글은 「원고 마감」이 아니라 「올릴 날」을 보여줘야 합니다 */
      var showDate = (p.status === 'approved' && p.publish_on) ? p.publish_on : p.due_date;
      var d = A.dday(showDate);
      var late = d != null && d <= 0 && p.status !== 'approved';
      if (isFix(p)) { showDate = null; d = null; late = false; }
      var label = isFix(p) ? '글 고치러 가기'
        : p.status === 'approved'
        ? (p.publish_on && p.publish_on > today ? '내용 미리 보기' : '올리고 주소 넣기')
        : p.status === 'rework' ? '고치러 가기' : '글 쓰러 가기';
      return '<div class="job' + (late ? ' due' : '') + '"><div>'
        + '<h4>' + esc(p.keyword || '') + '</h4>'
        + (p.keyword_changed_at && p.keyword_was
            ? '<div class="mono" style="color:var(--wait)"><i class="ic i-pin"></i> 제목이 바뀌었습니다. '
              + '들어가서 확인해 주세요</div>' : '')
        + '<div class="meta">' + (p.is_practice ? '<span class="chip c-info">연습글</span> ' : '') + esc(p.academy_name) + ' · '
          /* 연습글 — 원고료가 없는 이유를 적습니다. 0원만 보이면 왜 0원인지 알 수 없습니다 (매뉴얼 창 10/27 문구)
             마감을 보지 않는 주문이라 주문 마감 날짜도 함께 빼 둡니다 */
          + (p.is_practice
            ? '<span style="color:var(--info)">연습글이라 원고료가 없습니다. 교육 뒤 연습으로 올리는 글입니다</span>'
          /* 주문 마감을 넘긴 글 — 원고료 없음 (약관 개정안 제13조⑤). 21번 알림톡과 같은 말 */
            : p.late_nopay
            ? '<b style="color:var(--bad)">주문 마감(' + esc(p.order_deadline || '') + ')이 지나 원고료가 없는 글입니다 · 고객과 약속한 글이라 꼭 올려 주세요</b>'
            : won(p.payout_rate) + '원' + (p.order_deadline ? ' · 주문 마감 ' + esc(p.order_deadline) : ''))
          + (p.kw_bonus ? ' + 검색어 변경 ' + won(p.kw_bonus) + '원' : '') + ' · '
        + (isFix(p)
          ? '<b style="color:var(--bad)">올린 글 고치기 — ' + esc((p.reject_reasons || []).join(', ')) + '</b>'
          : p.status === 'rework'
          ? '<b style="color:var(--bad)">다시 쓰기 — ' + esc((p.reject_reasons || []).join(', ')) + '</b>'
            + (p.rework_due ? ' <span class="mono">· ' + esc(p.rework_due) + ' 22:00까지</span>' : '')
          : A.ST[p.status] ? A.ST[p.status][0] : p.status) + '</div></div>'
        + '<div class="right">'
        + '<span class="dday' + (late ? '' : ' calm') + '">'
        + (isFix(p) ? '고쳐 주세요' : (p.status === 'approved' && p.publish_on ? '올릴 날 ' : '') + (showDate || '-'))
        + (d != null ? (d < 0 ? ' 지남' : d === 0 ? ' 오늘' : ' D-' + d) : '') + '</span>'
        + '<button class="btn btn-a btn-s" data-open="' + p.id + '">' + label + '</button></div></div>';
    }).join('') : stat.length ? '' : A.empty(r.ok ? '지금 맡으신 글이 없습니다. 배정되면 여기에 뜹니다.' : '교육을 마치면 글이 배정됩니다.'))
      + stOld();

    renderLevelBox(lv);
  }

  /* 내 단계 상자 — 블로그·리뷰가 같이 씁니다 (단계와 단가는 갈래를 안 가립니다) */
  function renderLevelBox(lv) {
    var next = A.LEVELS.filter(function (l) { return l.lv === A.ME.level + 1; })[0];
    var RV = A.isRv();
    $('bLevel').innerHTML = '<div class="card"><div class="row" style="gap:14px">'
      + '<span class="lv' + (A.ME.level >= 5 ? ' l5' : A.ME.level === 4 ? ' l4' : '')
      + '" style="width:34px;height:34px;font-size:15px">' + A.ME.level + '</span>'
      + '<div style="flex:1"><b style="font-size:15px">' + A.ME.level + '단계 · ' + esc(lv.name) + '</b> '
      + '<span class="mono">' + rateLabel(lv) + '</span>'
      + '<div class="mono" style="margin-top:4px">'
      /* ⚠️ 다음 단계 단가를 그냥 숫자로 적으면 안 됩니다 — settings.levels 는 프리미엄 학원
         기준이라, 일반 학원 글(2배)을 받는 사람에겐 「지금 2,000원인데 다음 단계가 1,500원」
         처럼 **승급하면 줄어드는 것처럼** 보입니다. 배수는 학원마다 다르고 블로거는 판매가를
         못 읽으므로, 학원과 무관하게 늘 맞는 **비율**로 말합니다. */
      + (next
        ? '다음은 ' + next.lv + '단계(' + esc(next.name) + ')입니다. '
          + (lv.rate ? '<b>지금보다 편당 '
              + (Math.round(next.rate / lv.rate * 100) / 100) + '배</b>를 받습니다. ' : '')
          + (RV ? '리뷰를 제때 올리고 확인이 잘 되면 올라갑니다.'
                : '글을 꾸준히 쓰고 한 번에 통과되면 올라갑니다.')
        : '가장 높은 단계입니다.')
      + '<br>블로그와 리뷰는 같은 단계를 씁니다.'
      + (myRates().length > 1
        ? '<br>편당 단가는 업체마다 다릅니다. 글마다 정해진 값은 [2 '
          + (RV ? '리뷰 올리기' : '글 쓰기') + ']에서 보실 수 있습니다.'
        : '')
      + '</div></div></div>'
      + (RV
        ? '<div class="note warn" style="margin-top:14px"><b>정해 드린 시각에 올려 주세요.</b><br>'
        + '같은 가게 리뷰가 한꺼번에 올라가면 바로 티가 납니다. '
        + '그래서 날짜와 시각까지 벌려 두었습니다.</div></div>'
        : '<div class="note warn" style="margin-top:14px"><b>' + dailyRule() + '</b><br>'
        + '몰아서 올리면 광고 블로그로 찍혀 검색에 안 나옵니다. '
        + '손해는 내 블로그가 봅니다. 글마다 올릴 날을 정해 드리니 그날 올리시면 됩니다.'
        + '</div></div>');
  }

  /* 리뷰 할 일 — 검수 단계가 없고 「올릴 시각」이 기준입니다 */
  function renderRvTodo(todo) {
    var now = new Date();
    var nowT = todo.filter(function (p) { return !p.write_at || new Date(p.write_at) <= now; });
    var later = todo.filter(function (p) { return p.write_at && new Date(p.write_at) > now; });
    $('bTodo').innerHTML = (nowT.length
      ? '<div class="note ok" style="margin-bottom:14px"><b>지금 올리실 리뷰가 '
      + nowT.length + '건 있습니다.</b><br>'
      + '올리신 뒤 [2 리뷰 올리기] 3번 칸에 화면 캡처를 올려 주세요. 그래야 정산에 잡힙니다. '
      + '네이버 리뷰는 글마다 주소가 없어서 캡처가 있어야 올린 것을 확인할 수 있습니다.<br>'
      + '<span class="mono">' + nowT.map(function (p) {
          return esc((p.academy_name || '') + ' · ' + (p.category || ''));
        }).join(' / ') + '</span></div>'
      : '')
      + (later.length
      ? '<div class="note" style="margin-bottom:14px"><b>올릴 시각을 기다리는 리뷰가 '
      + later.length + '건 있습니다.</b> 그 시각이 되면 올리시면 됩니다.<br>'
      + '<span class="mono">' + later.map(function (p) {
          return A.fdt(p.write_at) + ' · ' + esc(p.academy_name || '');
        }).join(' / ') + '</span></div>'
      : '')
      + (todo.length ? todo.map(function (p) {
      var wa = p.write_at ? new Date(p.write_at) : null;
      var waiting = wa && wa > now;
      return '<div class="job"><div>'
        + '<h4>' + esc(p.category || p.keyword || '리뷰') + '</h4>'
        + '<div class="meta">' + esc(p.academy_name || '') + ' · ' + won(p.payout_rate) + '원 · '
        + (A.ST[p.status] ? A.ST[p.status][0] : p.status) + '</div></div>'
        + '<div class="right">'
        + '<span class="dday' + (waiting ? ' calm' : '') + '">'
        + (wa ? A.fdt(p.write_at) : '시각 미정') + '</span>'
        + '<button class="btn btn-a btn-s" data-open="' + p.id + '">'
        + (waiting ? '내용 미리 보기' : '올리러 가기') + '</button></div></div>';
    }).join('') : A.empty('지금 맡으신 리뷰가 없습니다. 배정되면 여기에 뜹니다.'));
  }
  /* ⚠️ 단계 단가(settings.levels)는 **프리미엄 회원 학원 기준**입니다.
     일반 회원 학원 글은 두 배가 나가는데, 화면엔 「편당 1,000원」이라 적혀 있고
     받을 돈은 2,000원으로 떠서 헷갈렸습니다. 맡은 글의 실제 단가로 말합니다.
     (판매가는 블로거가 못 읽으므로 배수를 계산할 수 없습니다 — 자기 글 값을 씁니다) */
  function myRates() {
    var r = {};
    MY.forEach(function (p) { if (p.payout_rate) r[p.payout_rate] = 1; });
    return Object.keys(r).map(Number).sort(function (a, b) { return a - b; });
  }
  function rateLabel(lv) {
    var rs = myRates();
    if (!rs.length) return '편당 ' + won(lv.rate) + '원부터';
    if (rs.length === 1) return '편당 ' + won(rs[0]) + '원';
    return '편당 ' + won(rs[0]) + '~' + won(rs[rs.length - 1]) + '원';
  }

  function s(n, label) {
    return '<div class="stat"><b>' + (typeof n === 'number' ? won(n) : esc(n)) + '</b><span>' + label + '</span></div>';
  }

  function renderEdu() {
    var r = ready();
    var W = A.WORDS(), RV = A.isRv();
    /* ⚠️ 교육은 갈래마다 따로입니다. 블로그 교육을 다 들으셨어도 리뷰는 리뷰 교육을
       마치셔야 배정됩니다 (서버도 blogger_ready(id, track) 로 같게 봅니다). */
    $('bEduState').innerHTML = '<div class="card"><div class="steps">'
      + '<div class="step done">승인</div>'
      + (r.needT1 ? '<div class="step ' + (r.t1 ? 'done' : 'now') + '">1차 줌</div>' : '')
      + '<div class="step ' + (r.videoDone >= r.videoNeed && r.videoNeed ? 'done'
          : (!r.needT1 || r.t1) ? 'now' : '') + '">영상 보기</div>'
      + '<div class="step ' + (r.ok ? 'now' : '') + '">첫 ' + W.what + ' 1건</div>'
      + '</div>'   /* 9/18 : 2차 줌 없음 */
      + '<div class="note" style="margin-top:15px">'
      + '<b>지금 보시는 것은 ' + (RV ? '<i class="ic i-star"></i> 리뷰어 교육' : '<i class="ic i-notebook-pen"></i> 블로그 교육') + '입니다.</b> '
      + '위 작업함에서 갈래를 바꾸시면 다른 교육이 나옵니다.<br><br>'
      /* 🔴 면제받은 분께 「마치셨습니다」라고 하면 거짓말이 됩니다. 그렇게 적지 않습니다 (2026-11-12) */
      + (r.exempt ? '<b>담당자가 ' + A.josa(W.edu, '을') + ' 면제해 드렸습니다.</b> '
        + '영상을 보지 않으셔도 ' + A.josa(W.what, '이') + ' 배정됩니다. '
        + '아래 영상은 보고 싶으실 때 보시면 됩니다.'
        : r.ok ? '<b>' + A.josa(W.edu, '을') + ' 마치셨습니다.</b> 이제 ' + A.josa(W.what, '이') + ' 배정됩니다.'
        + (RV ? ' 리뷰는 저희가 본문까지 써서 드립니다. 그대로 올리시면 됩니다.'
              : '')
        : '<b>' + (r.needT1 ? '1차 줌 참석과 필수 영상 요약' : '필수 영상 요약')
        + '</b>을 마치셔야 ' + A.josa(W.what, '이') + ' 배정됩니다. '
        + '지금 영상은 ' + r.videoDone + '/' + r.videoNeed + ' 이수하셨습니다.'
        + (r.videoWait ? ' <b style="color:var(--wait)">' + r.videoWait
          + '건은 요약을 내셨고 담당자 확인을 기다리는 중입니다.</b>' : ''))
      + (RV ? '' : '<br><br><b>연습글 표시가 없는 글은 진짜 일입니다.</b> 업체가 돈을 낸 주문이라 통과되면 원고료가 제대로 나갑니다.')
      + '</div></div>';

    /* 지난 회차도 남겨 둡니다 — 못 오신 분이 녹화본으로 이수해야 하니까요 */
    /* 관리자가 「블로거에게 숨기기」 한 회차는 안 보여 줍니다 (9/17 — 지금 1차 줌) */
    var visS = SESS.filter(function (s) { return !s.hidden; });
    /* 9/18 — 줌 교육을 안 하므로 보일 회차가 없으면 「다음 일정」 칸을 통째로 숨깁니다
       (「정해지면 알려드립니다」가 줌을 기다리게 만듭니다) */
    var ssec = $('bEduSessSec'); if (ssec) ssec.style.display = visS.length ? '' : 'none';
    $('bEduSessions').innerHTML = visS.length ? visS.slice().reverse().map(sessRow).join('') : '';

    $('bEduMats').innerHTML = MATS.length
      ? '<div class="matlist">' + MATS.map(matRow).join('') + '</div>'
      : A.empty('아직 올라온 ' + (RV ? '리뷰어 교육 ' : '') + '영상이 없습니다.');
    if (OPEN) openPlayer(OPEN, true);
  }

  /* ══ 교육 영상 ══
     예전에는 「봤습니다」 버튼 하나로 끝나서 안 보고도 누를 수 있었습니다.
     지금은 ① 이 페이지 안에서 영상이 재생되고 ② 실제로 본 시간을 재고
     ③ 요약을 직접 써서 내면 ④ 관리자·검수자가 읽고 통과시켜야 이수됩니다. */
  var PASTED = {}, PASTETXT = {}, OPEN = null, TICK = null, VIEWONLY = false;

  /* ── 붙여넣기 표시 ──
     ⚠️ 예전엔 한 번 붙여넣으면 **영영 표시가 남았습니다.** 지우고 손으로 다시 써도
     빨간 글씨가 그대로라 「고쳤는데도 안 없어진다」가 됐습니다(사용자 신고).
     이제 붙여넣은 글 조각을 기억해 두고, **그 조각이 칸에 아직 남아 있을 때만** 표시합니다.
     통째로 지우고 새로 쓰시면 사라집니다.
     띄어쓰기를 지운 뒤 20글자 창으로 훑기 때문에, 몇 글자 고치는 것으로는 안 없어집니다. */
  function noSpace(t) { return (t || '').replace(/\s+/g, ''); }
  function pasteLeft(id) {
    var ta = $('sum-' + id);
    if (!ta) return !!PASTED[id];
    var frags = PASTETXT[id] || [];
    if (!frags.length) return !!PASTED[id];      /* 붙여넣은 내용을 못 잡았으면 표시를 유지합니다 */
    var cur = noSpace(ta.value), W = 20;
    return frags.some(function (f) {
      var n = noSpace(f);
      if (!n) return false;
      if (n.length <= W) return cur.indexOf(n) >= 0;
      for (var i = 0; i + W <= n.length; i++) {
        if (cur.indexOf(n.slice(i, i + W)) >= 0) return true;
      }
      return false;
    });
  }
  var SEEN = {};        /* 영상id → { 초: 1 } — 실제로 재생된 "서로 다른 초"만 셉니다 */
  var DUR = {};         /* 영상id → 실제 길이(초). 유튜브가 알려줍니다 */
  var PLAYER = null;    /* 지금 열려 있는 유튜브 플레이어 */
  var LOOSE = {};       /* 유튜브 API가 안 뜨면 화면에 띄워둔 시간으로 대신 잽니다 */

  /* 「본 시간」은 화면을 켜 둔 시간이 아니라 **실제로 재생된 구간**입니다.
     0.5초마다 재생 위치를 찍어 초 단위로 모으므로,
     ① 틀어놓고 자리를 비우면 → 재생 중이 아니면 안 셉니다
     ② 막대를 끝으로 끌면   → 지나친 구간은 안 찍혀서 안 셉니다 */
  function skey(id) { return 'esc_seen_' + (A.ME ? A.ME.id : '') + '_' + id; }
  function seenOf(id) {
    if (!SEEN[id]) {
      SEEN[id] = {};
      try {
        (JSON.parse(localStorage.getItem(skey(id)) || '[]') || [])
          .forEach(function (s) { SEEN[id][s] = 1; });
      } catch (e) { /* 사파리 시크릿 모드 */ }
    }
    return SEEN[id];
  }
  function watched(id) { return Object.keys(seenOf(id)).length; }
  function markSec(id, sec) {
    var s = seenOf(id);
    if (s[sec]) return false;
    s[sec] = 1;
    try { localStorage.setItem(skey(id), JSON.stringify(Object.keys(s).map(Number))); } catch (e) { }
    return true;
  }

  /* 유튜브 조작용 스크립트를 한 번만 불러옵니다 */
  var YT_WAIT = [];
  function ytApi(cb) {
    if (window.YT && window.YT.Player) { cb(); return; }
    YT_WAIT.push(cb);
    if (document.getElementById('ytapi')) return;
    var s = document.createElement('script');
    s.id = 'ytapi';
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = function () { YT_WAIT.splice(0).forEach(function (f) { f('fail'); }); };
    document.head.appendChild(s);
    window.onYouTubeIframeAPIReady = function () {
      YT_WAIT.splice(0).forEach(function (f) { f(); });
    };
    setTimeout(function () { YT_WAIT.splice(0).forEach(function (f) { f('fail'); }); }, 6000);
  }

  function mountPlayer(id, vid) {
    ytApi(function (fail) {
      if (OPEN !== id) return;
      if (fail || !window.YT || !window.YT.Player) { LOOSE[id] = true; paint(id); return; }
      try {
        PLAYER = new YT.Player('ytp-' + id, {
          videoId: vid,
          playerVars: { rel: 0, playsinline: 1, modestbranding: 1 },
          events: {
            onReady: function (e) { DUR[id] = Math.round(e.target.getDuration() || 0); paint(id); },
            onStateChange: function () { paint(id); }
          }
        });
      } catch (e) { LOOSE[id] = true; paint(id); }
    });
  }
  function killPlayer() {
    if (PLAYER && PLAYER.destroy) { try { PLAYER.destroy(); } catch (e) { } }
    PLAYER = null;
  }
  var ytId = A.ytId;      /* 주소에서 영상 id 뽑기 — 썸네일과 같은 것을 씁니다 (core.js) */
  var dmId = A.dmId;      /* 다음모션 — 유튜브가 아니면 여기로 봅니다 */
  function mmss(s) {
    s = Math.max(0, Math.round(s));
    return Math.floor(s / 60) + '분 ' + ('0' + (s % 60)).slice(-2) + '초';
  }
  /* 봐야 하는 최소 시간 — 유튜브가 알려준 실제 길이를 먼저 쓰고, 없으면 등록된 분수로 */
  function fullSec(m) { return DUR[m.id] || (m.minutes ? m.minutes * 60 : 0); }
  function needSec(m) { return Math.round(fullSec(m) * 0.7); }
  function matOf(id) { return MATS.filter(function (m) { return m.id === id; })[0]; }

  /* 🔴 보기만 하는 영상 (2026-11-30 · 블로그-1130-1)
     이수 완료된 영상 · 교육 면제받은 분의 영상은 [다시 보기] / [영상 보기]로 영상만 펼칩니다.
     요약 칸 · 확인 질문 · [요약 내기]를 안 띄우고, 본 시간도 새로 재지 않습니다.
     서버에 아무것도 보내지 않으므로 이수 기록 · 본 시간 · 낸 요약은 그대로입니다.
     (예전엔 이수하면 ✓ 칩만 남아 영상을 다시 열 길이 없었습니다) */
  function viewOnly(m) {
    var g = progOf(m.id);
    return !!((g && g.status === 'approved') || (A.ME && A.ME.edu_exempt));
  }

  function matRow(m) {
    var g = progOf(m.id);
    var st = g ? g.status : '';
    var vo = viewOnly(m);
    var tag = st === 'approved' ? '<span style="color:var(--ok)">이수 완료</span>'
      : st === 'submitted' ? '<span style="color:var(--wait)">요약 냄 · 확인 기다리는 중</span>'
        : st === 'rejected' && !vo ? '<b style="color:var(--bad)">다시 써 주세요</b>'
          : vo ? '<span>교육 면제 · 보고 싶으실 때 보시면 됩니다</span>'
          : '<span style="color:var(--wait)">아직 안 보셨습니다</span>';
    return '<div class="mat">' + A.vidThumb(m.url) + '<div style="flex:1;min-width:150px">'
      + '<h4>' + esc(m.title)
      + (m.required && !(m.skip_if_t1 && cameT1()) ? ' <span class="chip c-bad">필수</span>' : '')
      + (m.skip_if_t1 && cameT1() ? ' <span class="chip c-ok">1차 줌을 들으셔서 안 보셔도 됩니다</span>' : '') + '</h4>'
      + '<div class="meta">' + (m.minutes ? m.minutes + '분 · ' : '') + tag + '</div></div>'
      + (vo ? (st === 'approved' ? '<span class="chip c-ok">✓</span> ' : '')
        + '<button class="btn btn-s" data-play="' + m.id + '" data-view="1">'
        + (OPEN === m.id ? '접기' : st === 'approved' ? '다시 보기' : '영상 보기') + '</button>'
        : '<button class="btn btn-a btn-s" data-play="' + m.id + '">'
        + (OPEN === m.id ? '접기' : st === 'rejected' ? '다시 하기' : '영상 보고 요약 쓰기') + '</button>')
      + '</div>'
      + '<div class="matopen" id="mo-' + m.id + '"></div>';
  }

  /* 영상 + 요약 칸을 그 자리에서 펼칩니다 */
  function openPlayer(id, keep) {
    var m = matOf(id); if (!m) return;
    if (OPEN && OPEN !== id) { var old = $('mo-' + OPEN); if (old) old.innerHTML = ''; }
    OPEN = id;
    var g = progOf(id), vid = ytId(m.url), dm = vid ? '' : dmId(m.url), box = $('mo-' + id);
    if (!box) return;
    VIEWONLY = viewOnly(m);

    if (VIEWONLY) {
      box.innerHTML =
        (vid ? '<div class="ytwrap" id="mp-' + id + '"><div id="ytp-' + id + '"></div></div>'
          : dm ? '<div class="ytwrap" id="mp-' + id + '"><iframe src="https://geo.dailymotion.com/player.html?video='
          + encodeURIComponent(dm) + '" allowfullscreen'
          + ' allow="autoplay; fullscreen; picture-in-picture; web-share"'
          + ' referrerpolicy="strict-origin"></iframe></div>'
          : '<div class="note warn" id="mp-' + id + '">여기서 바로 못 트는 영상입니다. '
          + '<a href="' + esc(m.url) + '" target="_blank" rel="noopener">자료 열기 ↗</a></div>')
        + '<div class="mono" style="margin-top:6px">'
        + (g && g.status === 'approved' ? '다시 보시는 중입니다. 이수 기록과 내신 요약은 그대로 남습니다.'
          : '보고 싶으실 때 보시면 됩니다. 요약은 내지 않으셔도 됩니다.') + '</div>';
      killPlayer();
      if (vid) mountPlayer(id, vid);
      if (!keep) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      lockPreview();
      return;
    }

    box.innerHTML =
      (vid
        ? '<div class="ytwrap" id="mp-' + id + '"><div id="ytp-' + id + '"></div></div>'
        + '<div class="mono" style="margin-top:6px">여기서 바로 보시면 됩니다. '
        + '재생하는 동안만 시간이 올라갑니다. 틀어 놓고 자리를 비우거나 '
        + '막대를 끝으로 끌면 올라가지 않습니다.</div>'
        /* ⚠️ 다음모션은 재생 위치를 읽을 수가 없습니다(그러려면 유료 Player ID 가 필요합니다).
              그래서 유튜브가 막혔을 때와 같은 「느슨하게」 방식으로 —
              이 화면을 열어둔 동안만 1초씩 셉니다. */
        : dm
        ? '<div class="ytwrap" id="mp-' + id + '"><iframe src="https://geo.dailymotion.com/player.html?video='
        + encodeURIComponent(dm) + '" allowfullscreen'
        + ' allow="autoplay; fullscreen; picture-in-picture; web-share"'
        + ' referrerpolicy="strict-origin"></iframe></div>'
        + '<div class="mono" style="margin-top:6px">여기서 바로 보시면 됩니다. '
        + '이 화면을 열어 둔 동안 시간이 올라갑니다. 다른 탭으로 넘어가면 멈춥니다.</div>'
        : '<div class="note warn" id="mp-' + id + '">여기서 바로 못 트는 영상입니다. '
        + '<a href="' + esc(m.url) + '" target="_blank" rel="noopener">자료 열기 ↗</a></div>')
      + '<div id="wt-' + id + '" class="wbar"></div>'
      + (g && g.status === 'rejected' && g.review_note
        ? '<div class="note bad" style="margin-top:12px"><b>다시 써 달라는 이유</b><br>' + esc(g.review_note) + '</div>' : '')
      + (m.check_question
        ? '<div style="margin-top:14px"><label class="f">확인 질문 — ' + esc(m.check_question) + '</label>'
        + '<input class="inp" id="ans-' + id + '" value="' + esc(g && g.answer || '') + '" placeholder="영상에서 들은 대로 적어 주세요"></div>' : '')
      + '<div style="margin-top:14px"><label class="f">본 내용을 요약해 주세요 '
      + '<small>' + (m.min_chars || 150) + '자 이상</small></label>'
      + '<textarea class="inp" id="sum-' + id + '" rows="6" '
      + 'placeholder="무엇을 배웠는지, 내 글에 어떻게 쓸지 내 말로 적어 주세요.">' + esc(g && g.summary || '') + '</textarea>'
      + '<div class="row" style="justify-content:space-between;margin-top:6px">'
      + '<span class="mono" id="cnt-' + id + '"></span>'
      + '<span class="mono">직접 손으로 써 주세요. <b>붙여넣기는 표시가 남습니다.</b></span></div></div>'
      + '<div class="row" style="margin-top:12px">'
      + '<button class="btn btn-a" id="sb-' + id + '">요약 내기</button>'
      + '<span class="mono">낸 요약을 담당자가 읽고 이수 처리해 드립니다.</span></div>';

    var ta = $('sum-' + id);
    ta.addEventListener('input', function () { paint(id); });
    ta.addEventListener('paste', function (e) {
      /* 무엇을 붙여넣었는지 붙잡아 둡니다 — 나중에 아직 남아 있는지 보려고 */
      var t = '';
      try { t = ((e.clipboardData || window.clipboardData).getData('text') || '').trim(); }
      catch (err) { t = ''; }
      if (t) (PASTETXT[id] = PASTETXT[id] || []).push(t);
      PASTED[id] = true;
      setTimeout(function () { paint(id); }, 0);
    });
    $('sb-' + id).onclick = function () { submitSummary(id); };
    killPlayer();
    if (vid) mountPlayer(id, vid); else LOOSE[id] = true;
    paint(id);
    startTick();
    if (!keep) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    lockPreview();
  }

  /* 본 시간 막대와 글자 수를 다시 그립니다 */
  function paint(id) {
    var m = matOf(id); if (!m || OPEN !== id) return;
    var need = needSec(m), got = watched(id), ok = !need || got >= need;
    var playing = !!(PLAYER && PLAYER.getPlayerState && PLAYER.getPlayerState() === 1);
    var bar = $('wt-' + id);
    if (bar) bar.innerHTML = need
      ? '<div class="wfill" style="width:' + Math.min(100, Math.round(got / need * 100)) + '%"></div>'
      + '<span>' + (ok ? '✓ 충분히 보셨습니다'
        : (playing ? '▶ ' : '') + '본 부분 ' + mmss(got) + ' / ' + mmss(fullSec(m)) + ' 중 '
        + mmss(need) + ' 이상') + '</span>'
      : '<span>영상을 끝까지 보신 뒤 요약해 주세요.</span>';

    var ta = $('sum-' + id); if (!ta) return;
    var len = ta.value.trim().length, min = m.min_chars || 150;
    /* 붙여넣은 것이 아직 칸에 남아 있는지 매번 다시 봅니다 */
    var pnow = pasteLeft(id);
    if (!pnow) { PASTED[id] = false; PASTETXT[id] = []; }
    var cnt = $('cnt-' + id);
    if (cnt) cnt.innerHTML = '<b style="color:var(--' + (len >= min ? 'ok' : 'bad') + ')">' + len + '자</b> / ' + min + '자'
      + (pnow ? ' · <span style="color:var(--bad)">붙여넣기 있음</span>'
        + ' <span class="mono">(지우고 손으로 다시 쓰시면 없어집니다)</span>' : '');

    var btn = $('sb-' + id); if (!btn || PREVIEW) return;
    var why = !ok ? '영상을 더 보셔야 합니다' : len < min ? (min - len) + '자 더 써 주세요' : '';
    btn.disabled = !!why;
    btn.textContent = why || '요약 내기';
  }

  /* 0.5초마다 재생 위치를 찍습니다. 재생 중일 때만 찍히므로
     틀어만 놓거나 건너뛴 구간은 쌓이지 않습니다. */
  function startTick() {
    if (TICK) return;
    TICK = setInterval(function () {
      if (!OPEN || VIEWONLY) return;                       /* 다시 보기는 본 시간을 새로 재지 않습니다 (11/30) */
      var scr = document.querySelector('.screen[data-screen="b-edu"]');
      if (!scr || !scr.classList.contains('on')) return;
      if (!$('mp-' + OPEN)) return;

      if (PLAYER && PLAYER.getPlayerState) {
        if (!DUR[OPEN] && PLAYER.getDuration) DUR[OPEN] = Math.round(PLAYER.getDuration() || 0);
        if (PLAYER.getPlayerState() !== 1) return;          /* 1 = 재생 중 */
        if (markSec(OPEN, Math.floor(PLAYER.getCurrentTime() || 0))) paint(OPEN);
        return;
      }
      /* 유튜브 조작 스크립트가 막힌 환경 — 화면을 보고 있는 동안만 어림잡아 셉니다 */
      if (LOOSE[OPEN] && !document.hidden) {
        HALF = !HALF; if (!HALF) return;                    /* 0.5초 × 2 = 1초 */
        if (markSec(OPEN, watched(OPEN))) paint(OPEN);
      }
    }, 500);
  }
  var HALF = false;

  async function submitSummary(id) {
    if (PREVIEW) { A.toast('미리보기에서는 낼 수 없습니다'); return; }
    var m = matOf(id), btn = $('sb-' + id);
    var ansEl = $('ans-' + id);
    btn.disabled = true; btn.textContent = '내는 중…';
    try {
      await A.rpc('training_submit', {
        p_material: id,
        p_summary: $('sum-' + id).value.trim(),
        p_answer: ansEl ? ansEl.value.trim() : null,
        p_watched: watched(id),
        p_pasted: pasteLeft(id)
      });
      A.toast('냈습니다. 담당자가 읽고 이수 처리해 드립니다');
      OPEN = null;
      await A.loadBlogger();
    } catch (e) {
      A.toast(e.message); btn.disabled = false; paint(id);
    }
  }

  function renderWork() {
    if (!CUR) CUR = workList()[0];
    if (!CUR) {
      $('bWork').innerHTML = A.empty(A.isRv()
        ? '지금 올리실 리뷰가 없습니다. 배정되면 작업함에 뜹니다.'
        : '지금 쓸 글이 없습니다. 배정되면 작업함에 뜹니다.');
      return;
    }
    var p = findPost(CUR.id) || CUR;
    CUR = p;
    if ((p.track || 'blog') === 'review') { renderRvWork(p); return; }

    var head = '<div class="card" style="margin-bottom:16px">'
      + '<div class="row" style="justify-content:space-between;margin-bottom:12px"><div>'
      + '<h3 style="font-size:16.5px">' + esc(p.keyword || '') + '</h3>'
      + '<div class="mono" style="margin-top:3px">'
      + (p.is_practice ? '<span class="chip c-info">연습글</span> ' : '') + esc(p.academy_name)
      + ' · 원고 ' + (p.due_date || '-') + '까지'
      + (p.publish_on ? ' · <b style="color:var(--amber)">' + p.publish_on + ' 발행</b>' : '')
      /* 연습글은 「0원」 대신 까닭을 적습니다 — 할 일 카드와 같은 문구 (매뉴얼 창 10/27 · 블로그-1126-1) */
      + (p.is_practice ? '' : ' · ' + won(p.payout_rate) + '원') + '</div>'
      + (p.is_practice ? '<div class="mono" style="margin-top:3px;color:var(--info)">연습글이라 원고료가 없습니다. 교육 뒤 연습으로 올리는 글입니다</div>' : '')
      + '</div>'
      + A.stChip(p.status) + '</div>'
      + '<div style="margin-bottom:14px"><button class="btn btn-a btn-s" id="btnCopyAi"><i class="ic i-clipboard-copy"></i> AI에 넣을 내용 한 번에 복사</button>'
      + '<div class="mono" style="margin-top:6px">AI가 쓴 글은 초안입니다. 틀린 내용이 없는지 보고, 내 말투로 고쳐서 내 주세요.</div></div>'
      + (p.status === 'rework' || isFix(p) ? '<div class="note bad" style="margin-bottom:12px"><b>' + (isFix(p) ? '올린 글에서 고쳐야 할 것' : '고쳐야 할 것') + '</b><br>'
        + (p.reject_reasons || []).map(function (r) { return '· ' + esc(r); }).join('<br>')
        + (p.review_note ? '<br><br>' + esc(p.review_note) : '')
        + reworkDueLine(p) + '</div>' : '')
      + kwChangedBox(p)
      + '<dl class="kv">'
      + '<dt>제목에 꼭 넣을 말</dt><dd><b>' + esc(p.keyword || '') + '</b></dd>'
      + '<dt>이 글이 다룰 것</dt><dd>' + esc(p.brief || '-') + '</dd>'
      + '<dt>지역</dt><dd>' + esc(p.region || '-') + '</dd>'
      + '</dl>'
      + topicBlock(p)
      + tagBlock(p)
      + adBlock(p)
      + photoBlock(p)
      /* 🔴 블로거 주의사항 (2026-12-11 · 블로그-1211-2) — 블로거에게만 하는 말입니다. 따로 복사 단추를 두지 않습니다.
         (맨 위 [AI에 넣을 내용 한 번에 복사]에는 「글에는 옮기지 마세요」를 붙여 같이 담습니다 · 12/29)
         정보 박스(정보팩)는 공개 글에 그대로 붙으니, 섞이지 않게 바로 위에 따로 보여 줍니다. */
      + (p.blogger_note ? '<div class="note bad" style="margin:14px 0 12px"><b>이 업체 글을 쓸 때 주의할 것</b> '
        + '<span class="mono">— 블로거님께만 드리는 말입니다. 글에 넣지 마세요</span><br>'
        + '<div style="white-space:pre-wrap;margin-top:6px">' + esc(p.blogger_note) + '</div></div>' : '')
      + (p.info_pack ? '<label class="f">글에 그대로 붙여넣을 정보 박스</label>'
        + '<textarea class="inp" id="ipk" readonly>' + esc(p.info_pack) + '</textarea>'
        + '<div class="row" style="margin-top:8px"><button class="btn btn-s" id="btnCopyPack">정보팩 복사</button>'
        + (p.academy_url ? '<a class="btn btn-s" href="' + esc(p.academy_url) + '" target="_blank" rel="noopener">업체 홈페이지 ↗</a>' : '')
        + '</div>' : '')
      + '</div>';

    var form = '<div class="sec">이 순서대로 쓰시면 됩니다</div><div class="formdoc">'
      + '<div class="fh">노란 <span class="mine">직접</span> 표시가 있는 세 곳만 직접 쓰세요. 나머지는 붙여넣기입니다</div>'
      + fl('제목', '25~35자 · 정해준 검색어를 앞쪽에<br><span style="color:var(--ink)">예) ' + esc(p.keyword || '') + ' 정리</span>')
      /* 🔴 광고 표기 = 제목 바로 다음, 글 첫 줄 (2026-12-19 결정 · 예전엔 맨 아래).
         공정위 추천·보증 심사지침(2024-12-01~)이 블로그는 「제목 또는 첫 부분」에 표시하라고 합니다.
         ⚠️ 광고 표기는 정보팩에 **없습니다.** 글마다 문장이 달라서 위쪽에 따로 뜹니다.
         광고 표기 누락은 법 위반이고 약관 제11조상 원고료 보류 사유입니다. */
      + fl('광고 표기', '<b style="color:var(--ink)">위의 [문구 복사]</b>를 눌러 <b style="color:var(--ink)">제목 바로 아래, 글 첫 줄</b>에 그대로 넣으세요'
        + '<br><span class="mono">맨 아래가 아닙니다. 정보팩에는 안 들어 있고, 글마다 문장이 다릅니다</span>')
      + fl('도입', '3~4줄 · 검색한 사람 상황으로 시작', true)
      + fl('본문 1', '4~6줄 · 위에서 정해준 내용으로', true)
      + fl('본문 2', '4~6줄 · <b style="color:var(--ink)">숫자와 이름을 꼭 넣기</b> (한 반 8명 / 주 3회 90분)', true)
      /* 🔴 아래 aiText() 의 [글쓰기 규칙]과 같은 내용입니다 — 한쪽을 고치면 다른 쪽도 고칩니다 (블로그-1229-7) */
      + fl('사진', '받은 사진 5~8장을 글 중간중간, 내용에 맞는 곳에 넣으세요. 첫 사진은 간판이나 건물 바깥으로 해 주세요.')
      /* ⚠️ 정보팩에는 **홈페이지 주소가 이미 들어 있습니다**(학원명·주소·전화·수업시간·홈페이지).
         예전 「마무리 = 2줄 + 홈페이지 링크 1개」 안내 때문에 같은 링크가 정보 박스 바로
         아래에 또 붙었습니다. 그래서 마무리에서는 링크를 빼라고 적습니다. */
      + fl('정보 박스', '위의 [정보팩 복사] 눌러서 그대로 붙여넣기'
        + '<br><span class="mono">업체명, 주소, 전화, 수업시간, 홈페이지가 다 들어 있습니다</span>')
      + fl('지도', '네이버 지도에서 업체 검색해서 넣기 · 30초')
      + fl('마무리', '2~3줄로 짧게 맺기'
        + '<br><span class="mono">홈페이지 주소는 <b style="color:var(--ink)">위 정보 박스에 이미 있으니</b> 또 넣지 마세요</span>')
      + fl('태그', tagCount(p) ? '아래에 정해 둔 ' + tagCount(p) + '개를 그대로 넣으세요'
        : '7~10개')
      + '</div>'
      + '<div class="grid g2" style="margin-top:14px">'
      + '<div class="card"><label class="f">분량</label><div style="font-size:20px;font-weight:750">1,200~1,500자</div></div>'
      /* 권장은 5~8장, 검수 통과 기준은 2장입니다 (2026-10-01 결정) — 둘 다 보여 줍니다 */
      + '<div class="card"><label class="f">사진</label><div style="font-size:20px;font-weight:750">5~8장</div>'
      + '<div class="mono" style="margin-top:3px">2장 미만이면 돌아갑니다</div></div></div>'
      /* 🔴 블로거는 학원에 가지 않고 받은 자료로 씁니다. 검수 반려 사유 칩(index.html .rj)과
         같은 말이어야 합니다 — 한쪽만 고치면 블로거가 반려 이유를 못 알아봅니다. */
      + '<div class="note warn" style="margin-top:14px"><b>직접 다녀온 것처럼 쓰면 안 됩니다.</b> '
      + '"상담받고 왔어요" 대신 "찾는 분들을 위해 정리해봤습니다"로 써 주세요.'
      + '<br>주신 자료에 없는 내용은 지어내지 마세요. '
      + '모르는 것은 비워 두고 담당자에게 알려 주세요.</div>';

    /* ── 세 단계를 늘 같이 보여줍니다 ──
       예전엔 「원고 내기」와 「주소 넣기」가 상태에 따라 하나씩만 떴습니다. 그래서
       원고를 내면 화면이 통째로 바뀌어 지금 어디까지 왔는지, 주소는 어디에 넣는지
       알 수가 없었습니다. 이제 세 칸이 늘 있고 지금 할 칸만 색이 삽니다. */
    var st = p.status;
    var fin = ['verified', 'paid'].indexOf(st) >= 0;                      /* 확인까지 끝났나 — 성과 낼 때 다시 열립니다 */
    var up = st === 'published' || fin;                                   /* 올렸나 */
    var okd = st === 'approved' || up;                                    /* 통과됐나 */
    var sent = st === 'submitted' || okd;                                 /* 원고를 냈나 */

    /* ① 원고 내기 */
    var s1 = sent
      ? '<div class="step done"><div class="sh"><span class="sn">1</span>원고 내기'
        + '<span class="chip c-ok">냈습니다</span></div>'
        + (p.content_url
          ? '<a class="btn btn-s" href="' + esc(p.content_url) + '" target="_blank" rel="noopener">'
            + '낸 원고 열어보기 ↗</a>' : '')
        + (fin ? '' : '<div class="mono" style="margin-top:8px">고칠 것이 있으면 담당자가 '
        + '돌려보내 드립니다. 그때 다시 열립니다.</div>') + '</div>'
      : '<div class="step now"><div class="sh"><span class="sn">1</span>원고 내기</div>'
        + '<label class="f">구글 문서 링크</label>'
        + '<input class="inp" id="docUrl" value="' + esc(p.content_url || '') + '" placeholder="https://docs.google.com/…">'
        + '<div class="note warn" style="margin-top:10px"><b>링크만 보내시면 저희가 열 수 없습니다.</b><br>'
        + '문서 오른쪽 위 [공유]를 누르고 아래쪽 [제한됨]을 눌러 '
        + '[링크가 있는 모든 사용자]로 바꿔 주세요.<br>'
        + '이렇게 하지 않으시면 저희 화면에 권한 요청만 뜨고 검수가 그만큼 늦어집니다.</div>'
        /* ⭐ 모자이크는 예민한 문제라 두 번 짚습니다 —
              여기서 「알고 있다」, 올릴 때 「가렸다」. 원고 단계에서 미리 알아야
              사진을 다시 찍거나 고르는 수고를 덜 수 있습니다. */
        + '<div class="note warn" style="margin-top:10px">'
        + '<b>블로그에 올리실 때 사진 속 사람 얼굴은 꼭 가려야 합니다.</b><br>'
        + '학생과 학부모의 얼굴입니다. 모자이크나 블러로 알아볼 수 없게 해 주세요.<br>'
        + '가리는 일은 올릴 때 하시면 됩니다. 다만 미리 알고 계셔야 사진 고르기가 편합니다.</div>'
        + '<label class="row" style="gap:8px;margin-top:10px;cursor:pointer;font-size:13.5px">'
        + '<input type="checkbox" id="faceKnow"> '
        + '<span>올릴 때 사람 얼굴을 가려야 한다고 알고 있습니다</span></label>'
        + '<div style="margin-top:12px"><label class="f">남길 말 (안 쓰셔도 됩니다)</label>'
        + '<input class="inp" id="docMemo" value="' + esc(p.memo || '') + '"></div>'
        + ckList('ckSubmit', '원고를 내기 전에, 한 것을 모두 체크해 주세요', submitChecks(p))
        + '<div class="row" style="margin-top:14px"><button class="btn btn-a" id="btnSubmit">원고 내기</button>'
        + '<span class="mono">아직 블로그에 올리지 마세요. 통과된 다음에 올립니다</span></div></div>';

    /* ② 검수 */
    var s2 = st === 'submitted'
      ? '<div class="step wait"><div class="sh"><span class="sn">2</span>검수'
        + '<span class="chip c-wait">보는 중</span></div>'
        + '<div class="mono">담당자가 원고를 읽고 있습니다. <b>2영업일 안에</b> 결과를 알려드립니다. '
        + '결과가 나오면 이 자리에 뜨고 알림도 갑니다.</div></div>'
      : st === 'rework'
        ? '<div class="step bad"><div class="sh"><span class="sn">2</span>검수'
          + '<span class="chip c-bad">고쳐 주세요</span></div>'
          + '<div class="note bad"><b>고쳐야 할 것</b><br>'
          + ((p.reject_reasons || []).map(function (r) { return '· ' + esc(r); }).join('<br>') || '·  —')
          + (p.review_note ? '<br><br>' + esc(p.review_note) : '')
          + reworkDueLine(p) + '</div>'
          + '<div class="mono" style="margin-top:8px">고치신 뒤 위 1번에서 다시 내주세요.</div></div>'
        : okd
          ? '<div class="step ok"><div class="sh"><span class="sn">2</span>검수'
            + '<span class="chip c-ok">통과</span></div>'
            + '<div class="mono">원고가 통과됐습니다.' + (up ? '' : ' 이제 아래 3번으로 가시면 됩니다.') + '</div></div>'
          : '<div class="step lock"><div class="sh"><span class="sn">2</span>검수</div>'
            + '<div class="mono">원고를 내시면 담당자가 읽습니다.</div></div>';

    /* ③ 블로그에 올리고 주소 넣기 — 칸은 처음부터 보이되 통과 전에는 잠깁니다 */
    /* 발행 예정일 — 이날이 되어야 올립니다. 서버에서도 막습니다(post_publish) */
    var pon = p.publish_on || null;
    var waitDay = pon && pon > A.today();          /* 아직 그날이 안 됨 */
    var fx = isFix(p);                              /* 글만 고치기 — 올릴 날을 기다리지 않습니다(서버도 같음) */
    if (fx) waitDay = false;
    var canPub = okd && !waitDay;
    var dleft = pon ? A.dday(pon) : null;

    var s3 = '<div class="step ' + (up ? 'done' : canPub ? 'ok' : 'lock') + '">'
      + '<div class="sh"><span class="sn">3</span>블로그에 올리고 주소 넣기'
      + (up ? '<span class="chip c-ok">넣었습니다</span>'
           : fx ? '<span class="chip c-bad">고쳐 주세요</span>'
           : canPub ? '<span class="chip c-ok">지금 하세요</span>'
                 : waitDay ? '<span class="chip c-wait">' + pon + ' 부터</span>'
                 : '<span class="chip">아직 잠겨 있습니다</span>') + '</div>'
      + (waitDay && okd
        ? '<div class="note warn" style="margin-bottom:12px">'
          + '<b>원고는 통과됐지만 올리는 날은 ' + esc(pon) + ' 입니다'
          + (dleft != null ? ' (' + dleft + '일 남음)' : '') + '.</b><br>'
          + '한 업체 글이 며칠 안에 몰려 올라가면 서로 검색어를 잡아먹고 '
          + '그 블로그가 광고 블로그로 보입니다. 그래서 날짜를 벌려 두었습니다.<br>'
          + '<b>그날 센터에 들어오시면 이 칸이 열립니다.</b> '
          + '미리 예약 발행을 걸어두셔도 됩니다.</div>'
        : '')
      + (fx
        ? '<div class="note bad" style="margin-bottom:12px"><b>올리신 글에 고칠 부분이 있습니다. 원고는 다시 내지 않으셔도 됩니다.</b><br>'
          + ((p.reject_reasons || []).map(function (r) { return '· ' + esc(r); }).join('<br>') || '·  —')
          + (p.review_note ? '<br><br>' + esc(p.review_note) : '')
          + '<br><br>① 내 블로그에서 그 글을 열어 <b>[수정]</b>으로 고쳐 주세요. <b>지우고 새로 올리지 마세요</b> — 주소가 바뀌고 검색 순위가 처음부터 다시 쌓입니다.<br>'
          + '② 고친 뒤 아래 주소가 그대로면 그냥 두고 <b>[다 고쳤습니다]</b>를 눌러 주세요. 처음 올린 날은 그대로 남습니다.</div>'
        : '')
      + (canPub && !up && !fx
        ? '<div class="note" style="margin-bottom:12px"><b>올리기 전에 확인해 주세요.</b><br>'
          + '· ' + dailyRule() + '<br>'
          + '· 제목에 <b>' + esc(p.keyword || '') + '</b> 이 들어갔는지</div>'
          /* 🔴 12/21 전에 낸 원고는 광고 문구가 맨 아래일 수 있습니다 — 원고로 돌려보내지 않고 올릴 때 옮깁니다 (블로그-1221-1) */
          + (adLineOf(p) ? '<div class="note warn" style="margin-bottom:12px"><b>광고 표시 문구는 글 맨 위 첫 줄입니다.</b> '
            + '원고에서 맨 아래에 두셨다면 블로그에 올릴 때 <b>제목 바로 아래 첫 줄</b>로 옮겨 주세요. 원고는 다시 내지 않으셔도 됩니다.</div>' : '')
        : '')
      + (canPub && !up ? ckList('ckPublish', '주소를 넣기 전에, 한 것을 모두 체크해 주세요', publishChecks(p)) : '')
      + '<label class="f">올린 글 주소</label>'
      + '<input class="inp" id="pubUrl" placeholder="https://blog.naver.com/…" '
      + 'value="' + esc(p.published_url || '') + '"'
      + (canPub && !up ? ' style="border-color:var(--ok)"' : ' disabled') + '>'
      + (up
        ? '<div class="row" style="margin-top:10px">'
          + '<a class="btn btn-s" href="' + esc(p.published_url || '') + '" target="_blank" rel="noopener">'
          + '올린 글 열어보기 ↗</a>'
          + '<span class="mono">' + (fin ? '담당자 확인까지 끝났습니다' : '담당자가 검색 순위를 확인하면 정산에 잡힙니다') + '</span></div>'
        : canPub
          ? '<div class="mono" style="margin-top:5px">'
            + '내 블로그에서 그 글을 열어 주소창의 주소를 그대로 복사해 오시면 됩니다.</div>'
            + '<div class="row" style="margin-top:14px">'
            + '<button class="btn btn-a" id="btnPublish">' + (fx ? '다 고쳤습니다' : '다 올렸습니다') + '</button>'
            + '<span class="mono"><b>주소를 넣지 않으시면</b> 저희가 몰라서 정산에 넣을 수 없습니다</span></div>'
          : waitDay
            ? ''
            : '<div class="mono" style="margin-top:5px">'
              + '<b>원고가 통과되어야 열립니다.</b> 통과 전에 올리시면 고쳐 달라고 할 때 '
              + '이미 올라간 글을 내려야 합니다.</div>')
      + '</div>'
      + (up || canPub
        ? '<div class="note warn" style="margin:14px 0"><b>올린 글은 1년 동안 지우지 말아 주세요.</b> '
          + '업체가 그 기간만큼 값을 치렀기 때문에 중간에 지우면 정산을 되돌려야 합니다.</div>'
        : '');

    var act = '<div class="sec">여기까지 오면 끝납니다</div>' + s1 + s2 + s3 + stStep(p);

    var pick = workList();
    if (pick.indexOf(p) < 0) pick.push(p);
    var picker = pick.length > 1 ? '<div class="row" style="margin-bottom:14px">'
      + '<label class="f" style="margin:0">쓸 글 고르기</label>'
      + '<select class="inp" id="workPick" style="width:auto;flex:1;min-width:200px">'
      + pick.map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === p.id ? ' selected' : '') + '>'
          + (x.is_practice ? '[연습] ' : '') + esc(x.keyword || '') + ' (' + (stOf(x.id) ? (statWait(stOf(x.id)) ? '성과 내기' : '성과 냄') : A.ST[x.status] ? A.ST[x.status][0] : x.status) + ')</option>';
      }).join('') + '</select></div>' : '';

    /* 원고가 통과된 뒤에는 「올린 글 주소 넣기」가 맨 위에 옵니다.
       예전에는 긴 작성 가이드 아래에 묻혀 있어서 못 찾으셨습니다. */
    /* 성과를 내는 글은 다 쓴 글이라 글 정보를 접어 둡니다 */
    $('bWork').innerHTML = stOf(p.id)
      ? picker + '<h3 style="font-size:16.5px">' + esc(p.keyword || '') + '</h3><div class="mono" style="margin-top:3px">' + esc(p.academy_name) + '</div>'
        + act + '<details class="foldguide"><summary>글 정보 · 글 쓰는 법 다시 보기</summary>' + head + form + '</details>'
      : picker + head + (sent || st === 'rework'
      ? act + '<details class="foldguide"><summary>글 쓰는 법 다시 보기</summary>' + form + '</details>'
      : form + act);

    if ($('workPick')) $('workPick').onchange = function () {
      CUR = findPost(this.value); renderWork();
    };
    if ($('btnCopyAi')) $('btnCopyAi').onclick = function () {
      navigator.clipboard.writeText(aiText(p)).then(function () { A.toast('AI에 넣을 내용을 복사했습니다'); },
        function () { A.toast('복사하지 못했습니다. 다시 눌러 주세요'); });
    };
    if ($('btnCopyTag')) $('btnCopyTag').onclick = function () {
      var txt = A.tagsFor(p).map(function (x) { return '#' + x; }).join(' ');
      navigator.clipboard.writeText(txt).then(function () { A.toast('태그를 복사했습니다'); });
    };
    if ($('btnCopyAd')) $('btnCopyAd').onclick = function () {
      navigator.clipboard.writeText(adLineOf(p)).then(function () { A.toast('광고 문구를 복사했습니다'); });
    };
    if ($('btnCopyPack')) $('btnCopyPack').onclick = function () {
      navigator.clipboard.writeText(p.info_pack || '').then(function () { A.toast('정보팩을 복사했습니다'); });
    };
    if ($('btnSubmit')) $('btnSubmit').onclick = async function () {
      var u = $('docUrl').value.trim();
      if (!/^https?:\/\//.test(u)) { A.toast('구글 문서 링크를 넣어 주세요'); return; }
      if (ckMissing('ckSubmit')) { A.toast('체크하지 않은 칸이 있습니다. 빨간 칸을 확인해 주세요'); return; }
      /* ⚠️ 서버도 막습니다 — 여기서 먼저 잡아야 「왜 안 되지」를 안 겪습니다 */
      if (!$('faceKnow') || !$('faceKnow').checked) {
        A.toast('얼굴 가리기 안내를 읽고 체크해 주세요');
        if ($('faceKnow')) {
          $('faceKnow').closest('label').style.color = 'var(--bad)';
          $('faceKnow').closest('label').scrollIntoView({ block: 'center' });
        }
        return;
      }
      this.disabled = true;
      try {
        await A.rpc('post_submit', {
          p_post: p.id, p_url: u, p_memo: $('docMemo').value.trim() || null,
          p_face_known: true
        });
        A.toast('냈습니다. 2영업일 안에 결과를 알려드립니다');
        await A.loadBlogger(); A.show('b-inbox');
      } catch (e) { A.toast('실패: ' + e.message); this.disabled = false; }
    };
    if ($('btnPublish')) $('btnPublish').onclick = async function () {
      var u = $('pubUrl').value.trim();
      if (!/^https?:\/\//.test(u)) { A.toast('올린 글 주소를 넣어 주세요'); return; }
      /* ⚠️ 서버도 faceOk 를 막지만, 여기서 먼저 잡아야 「왜 안 되지」를 안 겪습니다 */
      if (ckMissing('ckPublish') || !faceChecked()) {
        A.toast('체크하지 않은 칸이 있습니다. 빨간 칸을 확인해 주세요'); return;
      }
      this.disabled = true;
      try {
        await A.rpc('post_publish', { p_post: p.id, p_url: u, p_proof: null, p_face_ok: true });
        A.toast(isFix(p) ? '고친 글을 다시 넣었습니다. 담당자가 다시 확인합니다'
          : '등록했습니다. 확인이 끝나면 정산에 잡힙니다');
        await A.loadBlogger(); A.show('b-inbox');
      } catch (e) { A.toast('실패: ' + e.message); this.disabled = false; }
    };
    lockPreview();          /* 글을 넘겨봐도 계속 잠겨 있게 */
  }
  /* ── 원고 내기 · 올리기 전 체크 칸 (2026-12-21 블로그-1221-1 · 대표 결정) ──
     🔴 문장은 블로그 창이 준 그대로입니다(블로거가 「내가 했다」고 체크하는 말투).
     그 글에 해당하지 않는 칸(광고 문구 · 태그 · 받은 사진 · 정보팩이 없는 글)은 그리지 않습니다 — 체크할 수 없어 막히면 안 됩니다.
     체크는 저장하지 않습니다. 화면을 다시 그리면 늘 빈 칸이라, 다시 내는 글도 처음부터 체크합니다.
     faceOk 는 리뷰 화면 faceBox 와 같은 id 입니다(서버 post_publish 의 p_face_ok). faceKnow 는 따로 그대로 둡니다. */
  function ckList(id, title, items) {
    items = items.filter(Boolean);
    if (!items.length) return '';
    return '<div class="checks" id="' + id + '"><p>' + title + '</p>'
      + items.map(function (it) {
          return '<label><input type="checkbox" class="ck" id="' + it[0] + '"> <span>' + it[1] + '</span></label>';
        }).join('') + '</div>';
  }
  /* 빠진 칸을 빨갛게 하고 첫 번째 빠진 칸으로 옮깁니다. 다 체크했으면 null */
  function ckMissing(id) {
    var box = $(id); if (!box) return null;
    var first = null;
    box.querySelectorAll('input.ck').forEach(function (b) {
      var l = b.closest('label');
      l.style.color = b.checked ? '' : 'var(--bad)';
      if (!b.checked && !first) first = l;
    });
    if (first) first.scrollIntoView({ block: 'center' });
    return first;
  }
  function submitChecks(p) {
    var f = A.FORM || {};
    var len = Number(f.length_min) || 1200;
    var ph = Number(f.photos_min) || 2;
    var got = myPhotos(p).length;
    if (got && got < ph) ph = got;        /* 받은 사진이 기준보다 적으면 받은 만큼만 — 체크할 수 없어 막히지 않게 */
    return [
      p.keyword ? ['ckKw', '센터에서 정해 준 검색어를 제목에 그대로 넣었다.'] : null,
      ['ckLen', A.won(len) + '자 넘게 썼다.'],
      ['ckNoVisit', '「상담받고 왔어요」처럼 다녀온 척하지 않고, 「찾는 분들을 위해 정리했습니다」처럼 썼다.'],
      ['ckFact', '받은 자료에 있는 사실만 썼다.'],
      ['ckGuideTxt', '「[본문1]」「[정보박스]」 같은 안내용 글자를 모두 지웠다.'],
      (got || p.photo_note) ? ['ckPhoto', '센터에서 받은 사진을 ' + ph + '장 이상 넣었다.'] : null,
      p.info_pack ? ['ckInfo', '업체 정보(상호 · 주소 · 전화번호)를 정보팩 그대로 넣었다.'] : null,
      tagCount(p) ? ['ckTag', '정해 준 태그를 그대로 넣었다.'] : null,
      adLineOf(p) ? ['ckAd', '광고 표시 문구를 글 맨 위 첫 줄에 그대로 넣었다.'] : null,
      ['docShared', '구글 문서를 [링크가 있는 모든 사용자]로 공유했다.']
    ];
  }
  function publishChecks(p) {
    return [
      ['faceOk', '사진 속 얼굴을 모두 모자이크나 블러로 가렸다.'],
      adLineOf(p) ? ['ckAdUp', '올린 글을 열어, 광고 표시 문구가 첫 줄에 보이는 것을 확인했다.'] : null,
      ['ckMap', '네이버 지도에서 그 업체를 찾아 넣었다.'],
      ['ckFont', '글꼴을 섞어 쓰지 않았고, 형광펜과 글자 색은 중요한 곳에만 썼다.'],
      ['ckPublic', '전체 공개로 올렸다.']
    ];
  }

  /* ── 사람 얼굴 가렸는지 확인 ──
     ⚠️ 학원이 보낸 사진에는 **학생 얼굴**이, 리뷰 사진에는 **손님 얼굴**이 들어 있습니다.
     「블로그에서 모자이크 하면 되지」라고 넘어갔다가 실제로 안 한 채 올라간 글이
     이미 있었습니다. 초상권·개인정보 문제라 되돌리기가 어렵습니다.
     그래서 본인이 체크해야만 올라갑니다 (서버 post_publish·review_done 도 막습니다). */
  function faceBox(when) {
    return '<div class="note warn" style="margin-bottom:12px">'
      + '<label class="row" style="gap:9px;cursor:pointer;align-items:flex-start">'
      + '<input type="checkbox" id="faceOk" style="margin-top:3px;width:18px;height:18px;flex:none">'
      + '<span><b>사진 속 사람 얼굴을 다 가렸습니다.</b><br>'
      + '<span class="mono">' + esc(when) + ' 얼굴을 모자이크나 블러로 가려 주세요. '
      + '네이버 글쓰기에서 사진을 누르면 바로 할 수 있습니다. '
      + '<b>본인 얼굴이 아닌 사람은 동의 없이 올리면 안 됩니다.</b></span></span></label></div>';
  }
  function faceChecked() {
    var b = $('faceOk');
    /* ⚠️ 칸이 없으면 통과시키면 안 됩니다 — 서버에는 true 를 보내게 되어 있어서
       「확인 안 했는데 올라가는」 구멍이 됩니다. 블로그·리뷰 두 화면 모두 칸을 그립니다. */
    return !!(b && b.checked);
  }

  /* ── 검색어가 바뀐 글 ──
     관리자가 제목(검색어)을 내용에 맞게 고쳐 준 경우입니다. 여기서 눈에 띄게
     알려 주지 않으면 예전 제목 그대로 올려 버립니다.
     ⚠️ 이미 올린 글에는 안 보여 줍니다 — 그때는 알려 봐야 할 수 있는 일이 없습니다. */
  function kwChangedBox(p) {
    if (!p.keyword_changed_at || !p.keyword_was) return '';
    if (['published', 'verified', 'paid'].indexOf(p.status) >= 0) return '';
    var wrote = ['submitted', 'rework', 'approved'].indexOf(p.status) >= 0;
    return '<div class="note warn" style="margin-bottom:12px">'
      + '<i class="ic i-pin"></i> 제목에 넣을 검색어가 바뀌었습니다.<br>'
      + '<span class="mono" style="text-decoration:line-through">' + esc(p.keyword_was) + '</span>'
      + ' → <b>' + esc(p.keyword || '') + '</b><br>'
      + (wrote
          ? '다시 안 쓰셔도 됩니다. 쓰신 내용에 제목이 안 맞아서 제목을 '
            + '내용에 맞게 고쳤습니다. 원고 <b>제목 한 줄만</b> 새 검색어로 바꿔 주세요.'
          : '아직 안 쓰신 글입니다. 아래 새 검색어로 써 주세요.')
      + '</div>';
  }

  /* 이 글에서 다룰 이야기 — 학원이 보낸 글감 중 이 글 몫만 보여줍니다.
     통째로 주면 50편이 서로 비슷해져 검색에서 통째로 밀립니다. */
  function topicBlock(p) {
    if (!p.topic_title) return '';
    return '<div class="topicbox"><div class="tb-h"><i class="ic i-square-pen"></i> 이 글에서 다룰 이야기'
      + '<span>업체가 알려준 내용입니다</span></div>'
      + '<b>' + esc(p.topic_title) + '</b>'
      + '<pre>' + esc(p.topic_body || '') + '</pre>'
      + '<div class="tb-w"><b>그대로 붙여넣지 마세요.</b> 읽고 이해한 다음 '
      + '내 말로 풀어서 써 주세요. 똑같이 옮겨 적으면 다른 분 글과 겹쳐 '
      + '검색에 안 잡히고 원고도 돌려보내 드립니다.</div></div>';
  }
  /* ── 줌 한 회차 ──
     ⚠️ 예전엔 관리자가 한 명씩 눌러 줘야 했습니다. 100명이 되면 못 합니다.
     실시간 참석은 본인이 누르면 바로 인정하고(줌에 관리자가 같이 있었으니 대조가 됩니다),
     녹화본은 안 보고도 누를 수 있으므로 **한 줄 요약을 받고 관리자가 확인**해야 인정합니다. */
  function sessRow(x) {
    var a = ATT.filter(function (y) { return y.session_id === x.id; })[0];
    var past = new Date(x.held_at) <= new Date();
    var title = x.kind === 't1' ? '1차 교육 (줌)' : '2차 교육 (줌, 내가 쓴 글 피드백)';

    var state = !a ? ''
      : a.mode === 'live'
        ? '<span class="chip c-ok">참석 완료</span>'
        : a.mode === 'video'
          ? (a.confirmed_at
            ? '<span class="chip c-ok">녹화본으로 이수</span>'
            : '<span class="chip c-wait">녹화본 확인 기다리는 중</span>')
          : '<span class="chip c-bad">결석</span>';

    var right = (x.zoom_url && !past
      ? '<a class="btn btn-a btn-s" href="' + esc(x.zoom_url) + '" target="_blank" rel="noopener">줌 링크 ↗</a>'
      : '')
      + (past && x.replay_url
        ? '<a class="btn btn-s" href="' + esc(x.replay_url) + '" target="_blank" rel="noopener">녹화본 보기 ↗</a>'
        : '');

    /* 아직 체크 안 했고 이미 지난 회차면 본인이 고릅니다 */
    var pick = (past && (!a || a.mode === 'absent'))
      ? '<div class="attpick">'
        + '<div class="mono" style="margin-bottom:8px"><b>이 교육을 들으셨나요?</b> 직접 체크해 주세요.</div>'
        + '<div class="row">'
        + '<button class="btn btn-a btn-s" data-att1="' + x.id + '">줌에 참석했습니다</button>'
        + '<button class="btn btn-s" data-att2="' + x.id + '">못 가서 녹화본으로 보겠습니다</button>'
        + '</div>'
        + '<div class="attvid hide" data-attbox="' + x.id + '">'
        + (x.replay_url
          ? '<div class="mono" style="margin:10px 0 8px">위 <b>[녹화본 보기]</b>로 끝까지 보신 뒤 '
            + '아래에 <b>무엇을 배우셨는지 20자 이상</b> 적어 주세요. 담당자가 읽고 이수 처리해 드립니다.</div>'
          : '<div class="note warn" style="margin:10px 0 8px">아직 녹화본이 안 올라왔습니다. '
            + '올라오면 알려드리겠습니다.</div>')
        + '<textarea class="inp" data-attnote="' + x.id + '" rows="3" '
        + 'placeholder="예) 블로그 지수와 C-Rank 개념, 제목 앞쪽에 검색어를 넣어야 하는 이유를 배웠습니다"></textarea>'
        + '<div class="row" style="margin-top:8px">'
        + '<button class="btn btn-a btn-s" data-att3="' + x.id + '">다 보고 요약 내기</button>'
        + '</div></div></div>'
      : '';

    /* 되돌려진 경우(관리자가 확인을 풀었을 때) 다시 낼 수 있게 */
    var again = (a && a.mode === 'video' && !a.confirmed_at)
      ? '<div class="mono" style="margin-top:8px">낸 요약 — ' + esc(a.note || '') + '</div>'
      : '';

    return '<div class="job"><div><h4>' + title + ' ' + state + '</h4>'
      + '<div class="meta">' + A.fdt(x.held_at) + ' · 약 1시간'
      + (past ? ' · 지난 교육' : ' · 예정') + '</div>'
      + again + pick + '</div>'
      + '<div class="right">' + right + '</div></div>';
  }

  /* ── AI에 넣을 내용 한 번에 복사 (2026-12-29 · 블로그-1229-7) ──
     값이 없는 줄은 제목까지 통째로 뺍니다. 광고 문구·태그·사진은 화면에 보이는 것과 같은 함수를 씁니다.
     🔴 원고료 · 마감일 · 검수 메모 · 블로거 이름은 넣지 않습니다.
     🔴 [글쓰기 규칙]은 renderWork 의 「이 순서대로 쓰시면 됩니다」와 같은 내용입니다 — 한쪽을 고치면 다른 쪽도 고칩니다.
     업체 기본정보 칸(ref_note)이 생기면 여기에도 넣습니다. */
  function aiText(p) {
    var tags = p.photo_tags || {}, types = [];
    myPhotos(p).forEach(function (x) {
      var t = String((tags[x] || {}).t || '').trim();
      if (t && types.indexOf(t) < 0) types.push(t);
    });
    function one(label, v) { v = String(v || '').trim(); return v ? '[' + label + '] ' + v : ''; }
    function many(label, v) { v = String(v || '').trim(); return v ? '[' + label + ']\n' + v : ''; }
    function lines(a) { return a.filter(Boolean).join('\n'); }
    var topic = lines([String(p.topic_title || '').trim(), String(p.topic_body || '').trim()]);
    return [
      '아래 자료로 네이버 블로그 글의 초안을 써 주세요.',
      lines([
        one('업체', p.academy_name),
        one('제목에 꼭 넣을 말', p.keyword),
        one('이 글이 다룰 것', p.brief),
        many('이 글의 소재', topic),
        one('지역', p.region),
        many('이 업체 글을 쓸 때 주의할 것 - 글에는 옮기지 마세요', p.blogger_note),
        one('쓸 사진', types.join(', '))
      ]),
      '[글쓰기 규칙]\n'
        + '- 제목은 25~35자, 제목에 꼭 넣을 말을 앞쪽에\n'
        + '- 본문은 1,200~1,500자\n'
        + '- 순서: 제목 → 광고 문구 → 도입 → 본문 1 → 본문 2 → 정보 박스 → 지도 → 마무리 → 태그\n'
        + '- 사진은 5~8장. 첫 사진은 간판이나 건물 바깥으로 하고, 나머지는 내용에 맞는 곳 중간중간에 [사진: 종류]로 자리 표시\n'
        + '- 직접 다녀온 것처럼 쓰지 않기\n'
        + '- 위 자료에 없는 내용은 지어내지 않기\n'
        + '- 광고 문구, 정보 박스, 태그는 아래 글자 그대로 넣기',
      many('광고 문구 - 제목 바로 아래 첫 줄', adLineOf(p)),
      many('정보 박스', p.info_pack),
      many('태그', A.tagsFor(p).map(function (x) { return '#' + x; }).join(' '))
    ].filter(Boolean).join('\n\n');
  }

  /* 이 글에 달 태그 — 글마다 조합이 다릅니다 (규칙은 core.js A.tagsFor) */
  function tagCount(p) { return A.tagsFor(p).length; }
  function tagBlock(p) {
    var tg = A.tagsFor(p);
    if (!tg.length) return '';
    return '<div class="tagbox"><label class="f">이 글에 달 태그 '
      + '<small>글마다 다릅니다 · 이대로 넣어 주세요</small></label>'
      + '<div class="tagline" id="tagLine">'
      + tg.map(function (x) { return '<span>#' + esc(x) + '</span>'; }).join('') + '</div>'
      + '<button class="btn btn-s" id="btnCopyTag">태그 복사</button>'
      + '<span class="mono" style="margin-left:8px">'
      + '<b>태그를 바꾸거나 더 넣지 말아 주세요.</b> 다른 분 글과 겹치지 않게 짜 두었습니다.'
      + '</span></div>';
  }

  /* 광고 표시 문구 — 글마다 다른 문구가 돌아갑니다 (전부 같으면 광고글로 찍힙니다).
     고르는 규칙은 core.js A.adLine 에 있습니다 (관리자 화면과 같은 것을 씁니다) */
  function adLineOf(p) { return A.adLine(p); }

  /* 하루에 몇 편까지 올릴지 — 관리자가 4번 화면 ⚙️에서 정합니다.
     막지는 못합니다(본인 블로그라). 안내만 정확히 해 둡니다. */
  function dailyRule() {
    var f = A.FORM || {};
    var n = Number(f.daily_limit) || 1;
    /* 같은 학원 글을 한 사람이 한 달에 몇 편까지 맡는지 (2026-10-25 새 기준) */
    var am = Number(f.same_academy_month) || 0;
    var tail = (f.same_academy_daily === 0 ? ''
        : '. 다만 <b>같은 업체 글은 하루 한 편만</b> 올려 주세요. '
          + '한 블로그에 같은 업체 글이 몰리면 광고 블로그로 보여 둘 다 검색에서 밀립니다')
      + (am ? '<br>같은 업체 글은 한 달에 <b>' + am + '편까지</b>만 맡겨 드립니다.' : '');
    if (n <= 1) return '오늘 이미 다른 글을 올리셨다면 내일 올려 주세요 <b>(하루 한 편)</b>'
      + (am ? '<br>같은 업체 글은 한 달에 <b>' + am + '편까지</b>만 맡겨 드립니다.' : '');
    return '하루에 ' + n + '편까지 올리실 수 있습니다' + tail;
  }
  function adBlock(p) {
    var line = adLineOf(p);
    if (!line) return '';
    return '<div class="adbox"><label class="f">글 첫 줄(제목 바로 아래)에 넣을 광고 표시 문구 '
      + '<small>글마다 다릅니다 · 이 글은 이 문장을 쓰세요</small></label>'
      + '<div class="adline" id="adLine">' + esc(line) + '</div>'
      + '<button class="btn btn-s" id="btnCopyAd">문구 복사</button>'
      + '<span class="mono" style="margin-left:8px">법으로 정해진 표시라 <b>꼭 넣으셔야</b> 합니다.</span></div>';
  }

  /* ── 이 글에 줄 사진 고르기 ──
     예전엔 순번으로 잘라 주기만 해서, 영어 이야기를 쓰는 글에 수학 사진이 가고
     간판 사진이 한 장도 없는 글이 생겼습니다. 이제 꼬리표를 보고 맞춰 줍니다.
       ① 간판·외부 한 장을 맨 앞에 (글의 첫 사진은 간판이어야 합니다)
       ② 이 글 소재와 같은 과목 사진
       ③ 모자라면 과목이 안 적힌(공통) 사진
       ④ 그래도 모자라면 남은 것에서
     같은 사진이 여러 블로그에 겹치면 중복으로 잡히므로, 각 묶음 안에서는
     글 순번만큼 밀어서 글마다 다른 조합이 나가게 합니다.
     꼬리표를 하나도 안 달았으면 예전처럼 순번으로만 자릅니다. */
  /* ── 리뷰 사진 나누기 ──
     리뷰는 블로그와 나누는 규칙이 다릅니다.
     ① **영수증은 한 사람당 한 장** — 같은 가게에서는 늘 같은 영수증이 갑니다.
        (리뷰마다 다른 영수증을 쓰면 한 사람이 여러 번 결제한 것처럼 보입니다)
     ② **실제 사진은 최대한 안 겹치게** — 리뷰 순번만큼 건너뛰며 집습니다.
        건너뛰는 폭은 1이 아니라 한 리뷰에 쓰는 장수(per)여야 옆 순번과 안 겹칩니다
        (블로그 사진에서 1칸씩 밀었다가 8장 중 6장이 같았던 것과 같은 이유). */
  var RV_PER = 3;                 /* 리뷰 하나에 붙일 실제 사진 장수 */

  function rvPhotos(p) {
    var tags = p.photo_tags || {};
    var all = (p.photo_paths || []).filter(function (x) { return !(tags[x] && tags[x].x); });
    if (!all.length) return [];
    var recs = all.filter(function (x) { return (tags[x] || {}).t === '영수증'; });
    var reals = all.filter(function (x) { return (tags[x] || {}).t !== '영수증'; });
    var out = [];

    /* ① 영수증 한 장 — 사람 + 가게로 정하니 같은 사람은 늘 같은 것을 받습니다.
       (my_posts 에는 order_id 가 없어서 가게 이름을 열쇠로 씁니다) */
    if (recs.length) {
      var who = (A.ME && A.ME.id) || '';
      var shop = p.order_id || p.academy_name || '';
      out.push(recs[A.adIndex(who + ':' + shop, recs.length)]);
    }

    /* ② 실제 사진 — 리뷰 순번만큼 건너뛰며 */
    if (reals.length) {
      var per = Math.min(RV_PER, reals.length);
      var st = ((p.seq || 1) - 1) * per % reals.length;
      for (var i = 0; i < per; i++) out.push(reals[(st + i) % reals.length]);
    }
    return out;
  }

  function myPhotos(p) {
    if ((p.track || 'blog') === 'review') return rvPhotos(p);
    var all = p.photo_paths || [];
    if (!all.length) return [];
    var per = Math.min(8, Math.max(5, Math.floor(all.length / 6) || 5));
    per = Math.min(per, all.length);
    var tags = p.photo_tags || {};
    var seq = (p.seq || 1) - 1;
    /* 「쓰지 않음」으로 빼 둔 사진은 아예 후보에서 뺍니다 (겹친 사진·못 쓸 사진) */
    all = all.filter(function (x) { return !(tags[x] && tags[x].x); });
    if (!all.length) return [];
    per = Math.min(per, all.length);

    /* 글마다 다른 데서 시작합니다. 한 칸씩이 아니라 한 글에 쓰는 장수(per)만큼 건너뛰어야
       옆 순번 글과 사진이 거의 안 겹칩니다 (한 칸씩 밀면 8장 중 6장이 같았습니다). */
    function rotate(list) {
      if (!list.length) return [];
      var s = (seq * per) % list.length;
      return list.slice(s).concat(list.slice(0, s));
    }
    var tagged = all.filter(function (x) { return tags[x] && tags[x].t; });
    if (!tagged.length) {
      /* 🔴 꼬리표가 없을 때 (2026-11-09 고침)
         예전에는 «붙어 있는 몇 장»을 통째로 집었습니다. 그래서 업체가 비슷한 사진을
         몰아서 올리면 한 글에 그 묶음이 다 갔습니다 — 혼공기적에서 8장이 전부 같은
         「성적 향상 포스터」로 나간 까닭입니다.
         게다가 사진 48장에 한 글 8장이면 6편마다 똑같은 8장이 돌아왔습니다.
         이제 글마다 다른 차례로 섞어 앞에서 집습니다.
         · 같은 글은 언제 열어도 같은 사진입니다 (글 id 로 섞으므로)
         · 옆 순번 글과 묶음이 겹치지 않습니다
         🔴 그래도 «과목까지» 맞춰 주지는 못합니다. 그건 꼬리표를 달아야 합니다. */
      return all.map(function (x) {
        return { x: x, k: A.adIndex(String(p.id || '') + '|' + x, 1073741824) };
      }).sort(function (a, b) {
        return a.k - b.k || (a.x < b.x ? -1 : a.x > b.x ? 1 : 0);
      }).slice(0, per).map(function (o) { return o.x; });
    }

    /* ⭐ 사진은 **그 글의 과목**을 따라야 합니다.
       예전엔 소재의 과목(topic_subject)만 봤는데, 소재가 과목을 안 보고 붙던 시절엔
       제목은 국어인데 사진은 영어가 가는 일이 있었습니다.
       이제 소재도 과목에 맞춰 붙지만, 글 자신의 과목을 먼저 봅니다. */
    var subj = p.subject || p.topic_subject || '';
    var signs = rotate(all.filter(function (x) { return (tags[x] || {}).t === '간판·외부'; }));
    var rest = all.filter(function (x) { return (tags[x] || {}).t !== '간판·외부'; });
    var mine = rotate(rest.filter(function (x) { return subj && (tags[x] || {}).s === subj; }));
    var common = rotate(rest.filter(function (x) {
      var s = (tags[x] || {}).s;
      return !s || s === '공통';
    }));
    var other = rotate(rest.filter(function (x) {
      var s = (tags[x] || {}).s;
      return s && s !== '공통' && s !== subj;
    }));

    var out = [], seen = {}, byType = {};
    /* 🔴 같은 «종류»가 한 글에 몰리지 않게 합니다 (2026-11-09).
       혼공기적은 사진 55장 중 성적표가 25장입니다. 과목만 맞추면 성적표가
       일곱 장씩 가는 글이 생겨, 글이 성적표만 늘어선 모양이 됩니다.
       cap 을 주면 그 종류는 한 글에 그만큼까지만 넣습니다 (0 이면 상한 없음). */
    var TCAP = 3;
    function take(list, n, cap) {
      for (var i = 0; i < list.length && n > 0; i++) {
        var x = list[i];
        if (seen[x]) continue;
        var ty = (tags[x] || {}).t || '';
        if (cap && ty && (byType[ty] || 0) >= cap) continue;
        seen[x] = 1; byType[ty] = (byType[ty] || 0) + 1;
        out.push(x); n--;
      }
    }
    take(signs, 1, 0);                         /* 간판 한 장은 반드시 맨 앞 */
    /* 🔴 과목 사진도 «다» 넣지 않습니다 (2026-11-09).
       혼공기적은 영어 사진이 6장뿐인데 영어 글이 15편입니다. 다 넣으면 15편이
       똑같은 6장을 쓰게 됩니다 — 과목은 맞지만 그림이 전부 같아집니다. */
    take(mine, Math.min(3, per - out.length), TCAP);
    take(common, per - out.length, TCAP);
    take(mine, per - out.length, TCAP);
    take(other, per - out.length, TCAP);
    /* 상한 때문에 다 못 채웠으면 상한을 풀고 채웁니다 — 빈자리로 두는 것보다 낫습니다 */
    take(common, per - out.length, 0);
    take(all, per - out.length, 0);
    return out;
  }
  /* ── 다시 내야 하는 날 (2026-10-05 결정) ──
     수정 요청을 받은 날부터 3영업일, 그날 22:00 까지입니다.
     🔴 11월 4일부터는 이 기한을 넘겨 회수된 글에 원고료가 나가지 않습니다
        (약관 제13조⑨ 단서 · 부칙②). 날짜는 서버가 찍습니다(blog_posts.rework_due).
     서버 blog_biz_add() 와 화면 A.duePast() 가 같은 규칙입니다 — 한쪽만 고치지 마세요. */
  var DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
  function reworkDueLine(p) {
    if (!p.rework_due) return '';
    var d = new Date(p.rework_due + 'T00:00:00');
    var txt = (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DOW_KO[d.getDay()] + ') 22:00까지';
    var past = A.duePast(p.rework_due);
    return '<div style="margin-top:10px' + (past ? ';color:var(--bad)' : '') + '">'
      + (past ? '<b>다시 내실 날(' + txt + ')이 지났습니다.</b> 지금이라도 내주시면 됩니다 — '
                + '담당자에게 한 줄 알려 주세요.'
              : '<b>' + txt + ' 다시 내 주세요.</b>')
      + '</div>';
  }

  function photoBlock(p) {
    var mine = myPhotos(p);
    if (!mine.length) {
      return p.photo_note
        ? '<div class="note" style="margin:12px 0">사진은 업체가 링크로 주셨습니다.<br>'
        + '<a href="' + esc(p.photo_note) + '" target="_blank" rel="noopener">' + esc(p.photo_note) + ' ↗</a></div>'
        /* 🔴 블로거는 의뢰처에 가지 않습니다 (10/1 확인). 사진은 고객이 보내 주신 것을 나눠 드립니다.
           「직접 찍으신 사진을 5장 이상」은 가서 찍으라는 말이라 사실과 맞지 않았습니다. */
        : '<div class="note warn" style="margin:12px 0"><b>사진이 아직 없습니다.</b> '
        + '담당자에게 알려 주시면 의뢰처에서 사진을 받아 나눠 드립니다. '
        + '직접 찍으러 가지 않으셔도 됩니다.</div>';
    }
    return '<div style="margin:12px 0"><label class="f">이 글에 쓸 사진 ' + mine.length + '장</label>'
      + '<div class="mono" style="margin-bottom:8px">글마다 다른 사진이 가도록 나눠 뒀습니다. '
      + '<b>맨 앞 사진이 간판·바깥</b>이니 글의 첫 사진으로 쓰세요. '
      + '다른 분과 같은 사진을 쓰면 검색에 안 걸릴 수 있으니 받으신 것만 쓰세요.</div>'
      + '<div class="note warn" style="margin-bottom:8px"><b>학생 얼굴이 나온 사진은 '
      + '올리시기 전에 모자이크로 흐리게 처리해 주세요.</b> 네이버 블로그 사진 편집에 '
      + '[모자이크]가 있습니다. 얼굴이 그대로 올라가면 업체가 곤란해집니다.</div>'
      + '<div class="row">'
      + '<button class="btn btn-a btn-s" data-getpics="' + p.id + '">사진 ' + mine.length + '장 보기</button>'
      + '<button class="btn btn-p btn-s" data-zippics="' + p.id + '"><i class="ic i-download"></i> ' + mine.length + '장 한번에 받기</button>'
      + '</div>'
      + '<div id="picBox" style="margin-top:10px"></div></div>';
  }

  /* ── 리뷰어 화면 ──
     블로그와 완전히 다릅니다. 리뷰어는 글을 쓰지 않습니다.
     ①본문을 복사하고 ②사진을 받고 ③가게에 가서(또는 바로) 올리고 ④캡처를 올립니다. */
  function renderRvWork(p) {
    var wa = p.write_at ? new Date(p.write_at) : null;
    var waitTime = wa && wa > new Date();
    var up = ['published', 'verified', 'paid'].indexOf(p.status) >= 0;
    var pick = MY.filter(function (x) { return WORKST.indexOf(x.status) >= 0; });

    var picker = pick.length > 1 ? '<div class="row" style="margin-bottom:14px">'
      + '<label class="f" style="margin:0">할 일 고르기</label>'
      + '<select class="inp" id="workPick" style="width:auto;flex:1;min-width:200px">'
      + pick.map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === p.id ? ' selected' : '') + '>'
          + (x.is_practice ? '[연습] ' : '') + esc((x.academy_name || '') + ' · ' + (x.category || x.keyword || '')) + '</option>';
      }).join('') + '</select></div>' : '';

    var head = '<div class="card" style="margin-bottom:16px">'
      + '<div class="row" style="justify-content:space-between;margin-bottom:12px"><div>'
      + '<h3 style="font-size:16.5px">' + esc(p.academy_name || '') + '</h3>'
      + '<div class="mono" style="margin-top:3px">'
      + (p.is_practice ? '<span class="chip c-info">연습글</span> ' : '')
      + '<b>' + esc(p.category || '리뷰') + '</b>'
      + (p.keyword ? ' · ' + esc(p.keyword) : '')
      + (p.is_practice ? '' : ' · ' + won(p.payout_rate) + '원') + '</div>'
      + (p.is_practice ? '<div class="mono" style="margin-top:3px;color:var(--info)">연습글이라 원고료가 없습니다. 교육 뒤 연습으로 올리는 글입니다</div>' : '')
      + '</div>'
      + A.stChip(p.status) + '</div>'
      + '<dl class="kv">'
      + '<dt>언제 올리나요</dt><dd><b style="color:var(--amber)">'
      + (wa ? A.fdt(p.write_at) : '아직 안 정해졌습니다') + '</b></dd>'
      + '<dt>어디에 올리나요</dt><dd>'
      + (p.map_url
        ? '<a href="' + esc(p.map_url) + '" target="_blank" rel="noopener">네이버 지도에서 열기 ↗</a>'
        : '<span class="mono">지도 주소가 아직 없습니다</span>') + '</dd>'
      + '<dt>가야 하나요</dt><dd>'
      + (p.visit_type === 'material'
        ? '아니요. 받은 사진과 내용으로 올리시면 됩니다'
        : '네. <b>직접 가서 결제하신 뒤</b> 영수증으로 인증하고 올려 주세요') + '</dd>'
      + '</dl></div>';

    /* ① 본문 */
    var s1 = '<div class="step ' + (up ? 'done' : 'now') + '">'
      + '<div class="sh"><span class="sn">1</span>이 내용을 그대로 올리세요</div>'
      + '<pre class="tpnote" style="margin-top:0;max-height:none">' + esc(p.body || '') + '</pre>'
      + '<div class="row" style="margin-top:10px">'
      + '<button class="btn btn-a btn-s" id="btnCopyRv"><i class="ic i-clipboard-copy"></i> 본문 복사</button>'
      + '<span class="mono"><b>고치지 말고 그대로</b> 올려 주세요. 표현을 바꾸면 다른 분 리뷰와 겹칩니다.</span>'
      + '</div></div>';

    /* ② 사진 — 영수증 한 장 + 실제 사진 몇 장 */
    var mine = myPhotos(p);
    var ptags = p.photo_tags || {};
    var nRec = mine.filter(function (x) { return (ptags[x] || {}).t === '영수증'; }).length;
    var nReal = mine.length - nRec;
    var s2 = '<div class="step ' + (up ? 'done' : 'now') + '">'
      + '<div class="sh"><span class="sn">2</span>사진 붙이기</div>'
      + (mine.length
        ? '<div class="mono" style="margin-bottom:8px">이 리뷰에 쓸 사진 ' + mine.length + '장입니다. '
          + (nRec ? '맨 앞에 영수증 ' + nRec + '장, 그 뒤로 실제 사진 ' + nReal + '장이 있습니다.'
                  : '실제 사진만 ' + nReal + '장입니다.') + '<br>'
          + '<b>실제 사진은 다른 분과 안 겹치게 나눠 뒀습니다.</b> 받으신 것만 쓰세요.'
          + (nRec ? '<br><b>영수증은 한 분당 한 장</b>입니다. 이 가게 리뷰를 여러 건 맡으셨어도 '
                  + '늘 같은 영수증이 갑니다.' : '')
          + '</div>'
          + (p.visit_type === 'visit'
            ? '<div class="note warn" style="margin-bottom:8px"><b>직접 가서 결제하셨다면 '
              + '내 영수증을 쓰세요.</b> 위 영수증은 그러지 못하는 경우에만 씁니다.</div>' : '')
          + '<div class="row">'
          + '<button class="btn btn-a btn-s" data-getpics="' + p.id + '">사진 보기</button>'
          + '<button class="btn btn-p btn-s" data-zippics="' + p.id + '"><i class="ic i-download"></i> ' + mine.length + '장 한번에 받기</button>'
          + '</div><div id="picBox" style="margin-top:10px"></div>'
        : '<div class="mono">받은 사진이 없습니다. 담당자에게 알려 주시면 '
          + '의뢰처에서 사진을 받아 나눠 드립니다.</div>')
      + '</div>';

    /* ③ 올리고 캡처 */
    var s3 = '<div class="step ' + (up ? 'done' : waitTime ? 'lock' : 'ok') + '">'
      + '<div class="sh"><span class="sn">3</span>올리고 화면 캡처 올리기'
      + (up ? '<span class="chip c-ok">냈습니다</span>'
           : waitTime ? '<span class="chip c-wait">' + A.fdt(p.write_at) + ' 부터</span>'
                      : '<span class="chip c-ok">지금 하세요</span>') + '</div>'
      + (waitTime
        ? '<div class="note warn"><b>아직 올리실 때가 아닙니다.</b> '
          + '<b>' + A.fdt(p.write_at) + '</b> 이후에 올려 주세요.<br>'
          + '같은 가게 리뷰가 한꺼번에 올라가면 바로 티가 나서 시각을 벌려 두었습니다.</div>'
        : up
          ? '<div class="note ok">올리신 것을 담당자가 확인하고 있습니다.</div>'
          : '<div class="note" style="margin-bottom:12px"><b>올리신 뒤</b> 그 화면을 캡처해서 아래에 올려 주세요.<br>'
            + '네이버 리뷰는 글마다 주소가 없어서 저희는 캡처로만 확인할 수 있습니다.</div>'
            + faceBox('사진에 다른 손님 얼굴이 나왔다면')
            + '<label class="f">내 네이버 닉네임 <small>담당자가 지도에서 찾을 때 씁니다</small></label>'
            + '<input class="inp" id="rvNick" value="' + esc(p.memo || '') + '" placeholder="예: 먹보아저씨">'
            + '<label class="f" style="margin-top:12px">올린 화면 캡처</label>'
            + '<input type="file" class="inp" id="rvShot" accept="image/*">'
            + '<div class="row" style="margin-top:14px">'
            + '<button class="btn btn-a" id="btnRvDone">다 올렸습니다</button>'
            + '<span class="mono"><b>캡처를 올리셔야 정산에 잡힙니다.</b></span></div>')
      + '</div>';

    $('bWork').innerHTML = picker + head
      + '<div class="sec">이 순서대로 하시면 됩니다</div>' + s1 + s2 + s3;

    if ($('workPick')) $('workPick').onchange = function () {
      CUR = MY.filter(function (x) { return x.id === this.value; }.bind(this))[0]; renderWork();
    };
    if ($('btnCopyRv')) $('btnCopyRv').onclick = function () {
      navigator.clipboard.writeText(p.body || '').then(function () { A.toast('본문을 복사했습니다'); });
    };
    if ($('btnRvDone')) $('btnRvDone').onclick = async function () {
      var f = $('rvShot').files && $('rvShot').files[0];
      if (!f) { A.toast('올린 화면 캡처를 골라 주세요'); return; }
      if (!faceChecked()) {
        A.toast('사람 얼굴을 가렸는지 확인에 체크해 주세요');
        var fb2 = $('faceOk'); if (fb2) fb2.closest('.note').scrollIntoView({ block: 'center' });
        return;
      }
      this.disabled = true;
      try {
        var ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
        var path = 'proof/' + A.SESSION.user.id + '/' + p.id + '.' + ext;
        var upr = await A.sb.storage.from('request-photos').upload(path, f, { upsert: true });
        if (upr.error) throw new Error(upr.error.message);
        await A.rpc('review_done', {
          p_post: p.id, p_proof: path, p_nick: $('rvNick').value.trim() || null,
          p_face_ok: true
        });
        A.toast('냈습니다. 담당자가 확인해 드립니다');
        await A.loadBlogger(); A.show('b-inbox');
      } catch (err) { A.toast('실패: ' + err.message); this.disabled = false; }
    };
    lockPreview();
  }

  function fl(label, desc, mine) {
    return '<div class="formline"><div class="lb' + (mine ? ' me' : '') + '">' + label
      + (mine ? ' <span class="mine">직접</span>' : '') + '</div><div class="ds">' + desc + '</div></div>';
  }

  function renderPay() {
    /* 정산 달 = 링크를 넣은 날의 달. 확인이 다음 달에 끝나도 링크 넣은 달 몫입니다 */
    var thisM = MY.filter(function (p) {
      return ['verified', 'paid'].indexOf(p.status) >= 0 && A.kstMonth(p.published_at) === A.thisMonth();
    });
    var lv = A.levelOf(A.ME.level);
    var W = A.WORDS(), RV = A.isRv();
    $('bPayStats').innerHTML = s(thisM.length, '이번 달 확정 편수')
      + s(lv.rate, '내 단계 단가 (원)')
      + s(thisM.reduce(function (a, p) { return a + (p.late_nopay ? 0 : (p.payout_rate || 0)) + (p.kw_bonus || 0); }, 0), '이번 달 받을 돈 (원)')
      + s(MY.filter(function (p) { return ['verified', 'paid'].indexOf(p.status) >= 0; }).length,
          '지금까지 한 ' + W.what);

    var rows = MY.filter(function (p) { return p.published_at || p.status === 'rework'; });
    $('bPayList').innerHTML =
      '<div class="note" style="margin-bottom:14px">돈은 ' + esc(A.commName(A.ME.community_id))
      + '로 한 번에 보내 드립니다. 공동체에서 나눠 받으시면 됩니다. 보통 다음 달 10일쯤입니다.<br>'
      + '<b>블로그와 리뷰는 합쳐서 한 번에 나갑니다.</b> 위 표에는 지금 고르신 '
      + (RV ? '<i class="ic i-star"></i> 리뷰' : '<i class="ic i-notebook-pen"></i> 블로그') + ' 것만 나옵니다. '
      + '아래 지난달 칸은 둘을 합친 금액입니다.<br>'
      + '<b>링크를 넣은 날의 달</b>로 잡힙니다. 확인이 다음 달에 끝나도 링크 넣은 달 몫입니다.'
      + (MY.some(function (p) { return p.kw_bonus; })
        ? '<br>학원 요청으로 <b>검색어가 바뀐 글</b>은 다시 쓰신 수고로 금액이 더 붙습니다.' : '')
      + '</div>'
      + (rows.length ? '<div class="tblbox tblscroll"><table>'
        + '<thead><tr><th>' + (RV ? '리뷰' : '글') + '</th><th>올린 날</th><th>상태</th>'
        + (RV ? '' : '<th>노출</th>') + '<th>금액</th></tr></thead><tbody>'
        + rows.map(function (p) {
          var pay = ['verified', 'paid'].indexOf(p.status) >= 0;
          return '<tr' + (p.status === 'rework' ? ' class="sent"' : '') + '>'
            + '<td>' + esc(RV ? ((p.academy_name || '') + ' · ' + (p.category || '')) : (p.keyword || '')) + '</td>'
            + '<td class="mono">' + (p.published_at ? A.fdate(p.published_at) : '아직') + '</td>'
            + '<td>' + A.stChip(p.status) + '</td>'
            + (RV ? '' : '<td class="num">' + (p.keyword_rank ? A.rankText(p.keyword_rank) : '-') + '</td>')
            + '<td class="num">' + (pay ? '<b>' + won((p.late_nopay ? 0 : (p.payout_rate || 0)) + (p.kw_bonus || 0)) + '</b>'
              + (p.late_nopay ? '<div class="mono" style="color:var(--bad)">주문 마감 넘김 · 원고료 없음</div>' : '')
              + (p.kw_bonus ? '<div class="mono">검색어 변경 +' + won(p.kw_bonus) + '</div>' : '') : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : A.empty('아직 올린 ' + A.josa(W.what, '이') + ' 없습니다.'))
      + (PAY.length ? '<div class="sec">지난달 <small>블로그·리뷰 합계</small></div>'
        + '<div class="tblbox tblscroll"><table>'
        + '<thead><tr><th>기간</th><th>편수</th><th>금액</th></tr></thead><tbody>'
        + PAY.map(function (b) {
          return '<tr><td>' + b.month.slice(0, 7).replace('-', '년 ') + '월</td>'
            + '<td class="num">' + b.post_count + '</td><td class="num"><b>' + won(b.amount + (b.kw_amount || 0)) + '</b></td></tr>';
        }).join('') + '</tbody></table></div>' : '');
  }

  document.addEventListener('click', async function (e) {
    var t = e.target.closest('[data-open]');
    /* 관리자가 «내 블로거 화면»에서 누를 때도 열립니다 — 예전엔 관리자면 무조건 막혀 단추가 안 눌렸습니다 (2027-01-02) */
    if (t && (!A.IS_ADMIN || A.SELF_BLOG)) {
      CUR = findPost(t.dataset.open);
      renderWork(); A.show('b-work');
      if (t.dataset.step4) toStep4();
      return;
    }
    var bp = e.target.closest('[data-bpic]');
    if (bp) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;   /* 누른 채 누르면 예전처럼 새 창 */
      e.preventDefault();
      A.photoViewer(BPICS, Number(bp.dataset.bpic)); return;
    }
    var g = e.target.closest('[data-getpics]');
    if (g) {
      var post = MY.filter(function (x) { return x.id === g.dataset.getpics; })[0];
      if (!post) return;
      g.disabled = true; g.textContent = '불러오는 중…';
      var paths = myPhotos(post);
      var r = await A.sb.storage.from('request-photos').createSignedUrls(paths, 3600);
      g.disabled = false; g.textContent = '사진 ' + paths.length + '장 보기';
      if (r.error) { A.toast('사진을 불러오지 못했습니다: ' + r.error.message); return; }
      var box = A.$('picBox');
      var gtags = post.photo_tags || {};
      /* 누르면 새 창 대신 그 자리에서 넘겨 봅니다 (2027-01-02 · core.js photoViewer). 번호는 안 붙입니다 —
         글에 꼭 그 순서로 넣는 것이 아니라서요. 누운 사진은 rot 로 바로 세웁니다 (받으시면 파일 자체가 서 있습니다) */
      BPICS = [];
      r.data.forEach(function (x, i) {
        if (!x.signedUrl) return;
        var t = gtags[paths[i]] || {};
        BPICS.push({ url: x.signedUrl, rot: t.r || 0, when: t.t === '영수증' ? '영수증' : i === 0 ? '첫 사진' : '' });
      });
      box.innerHTML = '<div class="row" style="gap:10px;align-items:flex-start">'
        + BPICS.map(function (x, i) {
          return '<a href="' + esc(x.url) + '" target="_blank" rel="noopener" data-bpic="' + i + '" '
            + 'style="display:block;width:96px"><img src="' + esc(x.url) + '" alt="받은 사진"'
            + ' style="width:96px;height:72px;object-fit:cover;border-radius:6px;border:1px solid var(--line)'
            + (x.rot ? ';transform:rotate(' + x.rot + 'deg)' : '') + '">'
            + (x.when ? '<span class="mono">' + x.when + '</span>' : '') + '</a>';
        }).join('') + '</div>'
        + '<div class="mono" style="margin-top:8px">사진을 누르면 크게 열리고, 옆으로 넘겨 보실 수 있습니다. '
        + '한 장만 받으시려면 크게 연 뒤 위의 <b>[원본 새 창]</b>을, 모두 받으시려면 '
        + '<b>[<i class="ic i-download"></i> 한번에 받기]</b>를 눌러 주세요. 1시간이 지나 안 열리면 사진 보기를 다시 눌러 주세요.</div>';
      return;
    }

    /* 내 글 몫 사진을 ZIP 하나로 — 한 장씩 우클릭해서 받지 않아도 됩니다 */
    var z = e.target.closest('[data-zippics]');
    if (z) {
      var zp = MY.filter(function (x) { return x.id === z.dataset.zippics; })[0];
      if (!zp) return;
      var zpaths = myPhotos(zp);
      z.disabled = true; z.textContent = '주소 만드는 중…';
      var zr = await A.sb.storage.from('request-photos').createSignedUrls(zpaths, 3600);
      if (zr.error) {
        A.toast('사진을 불러오지 못했습니다: ' + zr.error.message);
        z.disabled = false; z.innerHTML = '<i class="ic i-download"></i> ' + zpaths.length + '장 한번에 받기'; return;
      }
      var tg = zp.photo_tags || {};
      var items = (zr.data || []).filter(function (x) { return x.signedUrl; })
        .map(function (x, i) {
          var t = tg[zpaths[i]] || {};
          /* 파일 이름 앞에 순서를 붙여 둡니다 — 1번이 간판이라 글 맨 위에 넣으시면 됩니다.
             누운 사진은 rotate 로 바로 세워서 담습니다 (core.js zipDownload) */
          return { url: x.signedUrl, rotate: t.r || 0,
                   name: (i + 1) + '번' + (t.t ? '_' + t.t : '') + '_' + zpaths[i].split('/').pop() };
        });
      try {
        /* 파일 이름에 못 쓰는 글자를 걸러 냅니다 (esc 는 HTML 용이라 여기 쓰면 안 됩니다) */
        var safe = ((zp.academy_name || '') + ' - ' + (zp.keyword || '글'))
          .replace(/[\\/:*?"<>|]/g, ' ').trim();
        var n = await A.zipDownload(items, safe + ' 사진.zip',
          function (i, t) { z.textContent = '받는 중… ' + i + '/' + t; });
        A.toast(n + '장을 받았습니다. 압축을 풀어서 쓰세요');
      } catch (err) { A.toast('실패: ' + err.message); }
      z.disabled = false; z.innerHTML = '<i class="ic i-download"></i> ' + zpaths.length + '장 한번에 받기';
      return;
    }
    /* 줌 참석 — 본인 체크 */
    var s1 = e.target.closest('[data-att1]');
    if (s1) {
      if (PREVIEW) { A.toast('미리보기에서는 바꿀 수 없습니다'); return; }
      s1.disabled = true;
      try {
        await A.rpc('training_self_attend', { p_session: s1.dataset.att1, p_mode: 'live', p_note: null });
        A.toast('참석으로 체크했습니다');
        await A.loadBlogger();
      } catch (err) { A.toast('실패: ' + err.message); s1.disabled = false; }
      return;
    }
    var s2 = e.target.closest('[data-att2]');
    if (s2) {
      var box = document.querySelector('[data-attbox="' + s2.dataset.att2 + '"]');
      if (box) box.classList.toggle('hide');
      return;
    }
    var s3 = e.target.closest('[data-att3]');
    if (s3) {
      if (PREVIEW) { A.toast('미리보기에서는 바꿀 수 없습니다'); return; }
      var nt = document.querySelector('[data-attnote="' + s3.dataset.att3 + '"]');
      var txt = nt ? nt.value.trim() : '';
      if (txt.length < 20) { A.toast('무엇을 배우셨는지 20자 이상 적어 주세요'); nt && nt.focus(); return; }
      s3.disabled = true;
      try {
        await A.rpc('training_self_attend', { p_session: s3.dataset.att3, p_mode: 'video', p_note: txt });
        A.toast('냈습니다. 담당자가 읽고 이수 처리해 드립니다');
        await A.loadBlogger();
      } catch (err) { A.toast('실패: ' + err.message); s3.disabled = false; }
      return;
    }

    var pl = e.target.closest('[data-play]');
    if (pl) {
      var id = pl.dataset.play;
      killPlayer();
      OPEN = (OPEN === id) ? null : id;                /* 같은 걸 또 누르면 접기 */
      renderEdu();
    }
  });
})(window.ESC);
