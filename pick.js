/* ZAP PICK — 사다리 타기 · 룰렛. 모든 동작은 브라우저 안에서만 이뤄집니다. */
(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const tool = document.body.dataset.tool;
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function rnd() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }
    const ri = n => Math.floor(rnd() * n);
    function toast(msg) { const t = $('toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800); }
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const PAL = getComputedStyle(document.documentElement).getPropertyValue('--pal').split(',').map(x => x.trim()).filter(Boolean);
    const COLORS = PAL.length >= 8 ? PAL : ['#10b981', '#06b6d4', '#6366f1', '#f59e0b', '#ef4444', '#ec4899', '#84cc16', '#8b5cf6', '#14b8a6', '#f97316', '#3b82f6', '#eab308'];
    function copyText(txt, msg) {
        const done = () => toast(msg || '복사했어요');
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
        function fallback() { const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('복사하지 못했어요'); } ta.remove(); }
    }
    function readHash() { const o = {}; location.hash.slice(1).split('&').forEach(kv => { const i = kv.indexOf('='); if (i > 0) { try { o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch (e) { } } }); return o; }
    const EN = document.documentElement.lang === 'en';
    const tx = (ko, en) => EN ? en : ko;
    const shareUrl = q => location.origin + location.pathname + '#' + q;

    /* =========================================================
       사다리 타기
       ========================================================= */

    /* =========================================================
       사다리 타기 (간단 모드: 인원 → 시작)
       ========================================================= */
    function ladderTool() {
        const MIN = 2, MAX = 12;
        const PRESETS = {
            pen: n => Array.from({ length: n }, (_, i) => i === 0 ? tx('벌칙', 'Loser') : tx('통과', 'Safe')),
            win: n => Array.from({ length: n }, (_, i) => i === 0 ? tx('당첨', 'Winner') : tx('꽝', 'Nope')),
            coffee: n => Array.from({ length: n }, (_, i) => i === 0 ? tx('커피 쏘기', 'Buys coffee') : tx('얻어 마시기', 'Free coffee')),
            order: n => Array.from({ length: n }, (_, i) => EN ? ['1st', '2nd', '3rd'][i] || (i + 1) + 'th' : (i + 1) + '번째'),
        };
        let n = 4, preset = 'pen', names = [], results = [], rungs = [], R = 0;
        let traces = [], started = false, raf = 0;
        const cv = $('cv'), ctx = cv.getContext('2d');

        function fitArrays() {
            names = Array.from({ length: n }, (_, i) => names[i] || '');
            if (preset) {
                // 섞어서 배치해야 벌칙 위치가 항상 첫 칸이 아님
                const r = PRESETS[preset](n);
                if (preset !== 'order') for (let i = r.length - 1; i > 0; i--) { const j = ri(i + 1);[r[i], r[j]] = [r[j], r[i]]; }
                results = r;
            } else results = Array.from({ length: n }, (_, i) => results[i] != null && results[i] !== '' ? results[i] : tx('통과', 'Safe'));
        }
        const nameOf = i => (names[i] || '').trim() || tx('참가자', 'Player ') + (i + 1);
        const resOf = i => (results[i] || '').trim() || tx('통과', 'Safe');
        function makeRungs() {
            R = Math.max(8, Math.min(14, n + 6));
            rungs = Array.from({ length: R }, () => Array(n - 1).fill(false));
            for (let r = 0; r < R; r++) for (let g = 0; g < n - 1; g++) {
                if (g > 0 && rungs[r][g - 1]) continue;
                if (rnd() < 0.5) rungs[r][g] = true;
            }
            // 모든 칸 사이에 가로줄이 최소 2개는 있게
            for (let g = 0; g < n - 1; g++) {
                let cnt = rungs.reduce((s, row) => s + (row[g] ? 1 : 0), 0), guard = 0;
                while (cnt < 2 && guard++ < 50) {
                    const r = ri(R);
                    if (rungs[r][g]) continue;
                    if (g > 0) rungs[r][g - 1] = false;
                    if (g < n - 2) rungs[r][g + 1] = false;
                    rungs[r][g] = true; cnt++;
                }
            }
        }

        function geom() {
            const W = cv.clientWidth, H = cv.clientHeight;
            const x = i => (i + 0.5) * W / n;
            const top = 6, bot = H - 6;
            const y = r => top + (r + 1) * (bot - top) / (R + 1);
            return { W, H, x, y, top, bot };
        }
        function pathOf(c) {
            const g = geom(); const pts = [[g.x(c), g.top]]; let col = c;
            for (let r = 0; r < R; r++) {
                const yy = g.y(r);
                if (col < n - 1 && rungs[r][col]) { pts.push([g.x(col), yy]); col++; pts.push([g.x(col), yy]); }
                else if (col > 0 && rungs[r][col - 1]) { pts.push([g.x(col), yy]); col--; pts.push([g.x(col), yy]); }
            }
            pts.push([g.x(col), g.bot]);
            let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            return { pts, len, end: col };
        }

        function sizeCanvas() {
            const dpr = window.devicePixelRatio || 1;
            const W = cv.clientWidth, H = cv.clientHeight;
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            // 이미 그린 경로는 새 크기로 다시 계산
            traces.forEach(t => { const p = pathOf(t.c); t.pts = p.pts; t.len = p.len; if (t.done) t.d = t.len; });
        }

        function drawPartial(pts, d) {
            ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); let left = d;
            for (let i = 1; i < pts.length; i++) {
                const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const seg = Math.hypot(x1 - x0, y1 - y0);
                if (left >= seg) { ctx.lineTo(x1, y1); left -= seg; }
                else { const t = left / seg; ctx.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; }
            }
            return pts[pts.length - 1];
        }

        function draw() {
            const g = geom();
            ctx.clearRect(0, 0, g.W, g.H);
            ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.strokeStyle = started ? '#c4c4c4' : '#111'; ctx.lineWidth = 3;
            for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(g.x(i), g.top); ctx.lineTo(g.x(i), g.bot); ctx.stroke(); }
            if (started) {
                for (let r = 0; r < R; r++) for (let c = 0; c < n - 1; c++) if (rungs[r][c]) { ctx.beginPath(); ctx.moveTo(g.x(c), g.y(r)); ctx.lineTo(g.x(c + 1), g.y(r)); ctx.stroke(); }
            } else {
                // 가린 상태: 가운데를 반투명 띠로 덮어서 '숨김' 느낌을 줌
                ctx.fillStyle = css('--veil') || 'rgba(15,23,42,.55)';
                const y0 = g.y(0) - 10, y1 = g.y(R - 1) + 10;
                ctx.fillRect(0, y0, g.W, y1 - y0);
                const cy = (y0 + y1) / 2, big = Math.max(20, Math.min(34, g.W / 12));
                ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.font = '900 ' + big + 'px "Noto Sans KR", sans-serif'; ctx.fillText(tx('스포 방지', 'NO SPOILERS'), g.W / 2, cy - big * 0.35);
                ctx.font = '700 ' + Math.round(big * 0.45) + 'px "Noto Sans KR", sans-serif'; ctx.fillStyle = '#555'; ctx.fillText(tx('시작을 누르면 열려요', 'Opens when you start'), g.W / 2, cy + big * 0.65);
            }
            ctx.lineWidth = 6;
            for (const t of traces) {
                ctx.strokeStyle = t.color;
                const head = drawPartial(t.pts, t.d); ctx.stroke();
                if (!t.done) { ctx.fillStyle = t.color; ctx.beginPath(); ctx.arc(head[0], head[1], 7, 0, Math.PI * 2); ctx.fill(); }
            }
        }

        function loop(ts) {
            let active = false;
            for (const t of traces) {
                if (t.done) continue;
                if (t.last == null) t.last = ts;
                const dt = Math.min(64, ts - t.last); t.last = ts;
                t.d += dt * t.speed;
                if (t.d >= t.len) { t.d = t.len; t.done = true; reveal(t); } else active = true;
            }
            draw();
            raf = active ? requestAnimationFrame(loop) : 0;
        }
        function kick() { if (!raf) raf = requestAnimationFrame(loop); }
        function renderRows() {
            $('top').style.gridTemplateColumns = $('bot').style.gridTemplateColumns = 'repeat(' + n + ',minmax(0,1fr))';
            const tr = new Map(traces.map(t => [t.c, t])), ends = new Map(traces.filter(t => t.done).map(t => [t.end, t]));
            if (!started) {
                $('top').innerHTML = names.map((v, i) => '<input class="lin" type="text" maxlength="10" data-k="n" data-i="' + i + '" value="' + esc(v) + '" placeholder="' + tx('참가자', 'Player ') + (i + 1) + '" aria-label="' + tx('참가자 ', 'Player ') + (i + 1) + '">').join('');
                $('bot').innerHTML = results.map((v, i) => '<input class="lin res" type="text" maxlength="10" data-k="r" data-i="' + i + '" value="' + esc(v) + '" placeholder="' + tx('통과', 'Safe') + '" aria-label="' + tx('결과 ', 'Result ') + (i + 1) + '">').join('');
            } else {
                $('top').innerHTML = names.map((_, i) => '<div class="lnm' + (tr.has(i) ? ' used' : '') + '" style="--c:' + COLORS[i % COLORS.length] + '" title="' + esc(nameOf(i)) + '">' + esc(nameOf(i)) + '</div>').join('');
                $('bot').innerHTML = results.map((_, i) => { const t = ends.get(i); return '<div class="rv' + (t ? ' on' : '') + '"' + (t ? ' style="--c:' + t.color + '"' : '') + ' title="' + esc(resOf(i)) + '">' + esc(resOf(i)) + '</div>'; }).join('');
            }
            const done = traces.filter(t => t.done).sort((a, b) => a.c - b.c);
            const cnt = {}; results.forEach((_, i) => { cnt[resOf(i)] = (cnt[resOf(i)] || 0) + 1; });
            $('res-list').innerHTML = done.length === n ? done.map(t => '<div class="rl' + (n > 2 && cnt[resOf(t.end)] === 1 && preset !== 'order' ? ' hit' : '') + '" style="--c:' + t.color + '"><b>' + esc(nameOf(t.c)) + '</b><i class="fa-solid fa-arrow-right"></i><span>' + esc(resOf(t.end)) + '</span></div>').join('') : '';
        }
        function reveal() {
            if (traces.length === n && traces.every(x => x.done)) {
                renderRows();
                $('go').disabled = false; $('go').innerHTML = '<i class="fa-solid fa-rotate-right"></i> ' + tx('다시 하기', 'Play again');
            } else renderRows();
        }
        function start() {
            if (started) { reset(true); return; }
            started = true; $('go').disabled = true;
            for (let c = 0; c < n; c++) { const p = pathOf(c); traces.push({ c, pts: p.pts, len: p.len, end: p.end, d: 0, color: COLORS[c % COLORS.length], speed: 0.5, done: false }); }
            renderRows(); draw(); if (!raf) raf = requestAnimationFrame(loop);
        }
        function reset(newLadder) {
            if (newLadder) makeRungs();
            traces = []; started = false; cancelAnimationFrame(raf); raf = 0;
            $('go').disabled = false; $('go').innerHTML = '<i class="fa-solid fa-play"></i> ' + tx('사다리 타기 시작', 'Start the ladder');
            renderRows(); draw();
        }
        function rebuild() { fitArrays(); $('cnt').textContent = n; $('minus').disabled = n <= MIN; $('plus').disabled = n >= MAX; reset(true); }

        $('minus').onclick = () => { if (n > MIN) { n--; rebuild(); } };
        $('plus').onclick = () => { if (n < MAX) { n++; rebuild(); } };
        document.querySelectorAll('.presets button').forEach(b => b.onclick = () => {
            preset = b.dataset.p; document.querySelectorAll('.presets button').forEach(x => x.classList.toggle('on', x === b)); fitArrays(); reset(true);
        });
        $('setup').addEventListener('input', e => {
            const el = e.target; if (!el.dataset.k) return; const i = +el.dataset.i;
            if (el.dataset.k === 'n') names[i] = el.value;
            else { results[i] = el.value; if (preset) { preset = ''; document.querySelectorAll('.presets button').forEach(b => b.classList.remove('on')); } }
        });
        $('go').onclick = start;
        new ResizeObserver(() => { sizeCanvas(); draw(); }).observe(cv);
        window.addEventListener('zaptheme', draw);
        rebuild(); sizeCanvas(); draw();
        window.ZAP_LADDER = { get rungs() { return rungs; }, pathOf, get n() { return n; } };
    }

    /* =========================================================
       룰렛 (간단 모드)
       ========================================================= */
    function rouletteTool() {
        const PRESETS = {
            pen: EN ? ['Buy coffee', 'Safe', 'Sing a song', 'Do the dishes', 'Safe', 'Do a dance', 'Push-ups x10', 'Nope'] : ['커피 쏘기', '통과', '노래 한 곡', '설거지', '통과', '애교 3종 세트', '딱밤 한 대', '꽝'],
            lunch: EN ? ['Pizza', 'Burger', 'Sushi', 'Tacos', 'Ramen', 'Salad', 'Pho', 'Fried chicken'] : ['김치찌개', '짜장면', '돈까스', '국밥', '초밥', '햄버거', '마라탕', '쌀국수'],
            yn: EN ? ['Yes', 'No'] : ['예', '아니오'],
            num: ['1', '2', '3', '4', '5', '6'],
        };
        const MAXI = 24, cv = $('wheel'), ctx = cv.getContext('2d');
        let items = PRESETS.pen.slice(), ang = 0, spinning = false, audio = null;

        function renderChips() {
            $('chips').innerHTML = items.map((x, i) => '<span class="ic">' + esc(x) + '<button type="button" data-i="' + i + '" aria-label="' + tx(esc(x) + ' 빼기', 'Remove ' + esc(x)) + '">×</button></span>').join('');
            $('spin').disabled = items.length < 2 || spinning;
            $('addi').disabled = items.length >= MAXI;
        }
        function colorOf(i) { let c = COLORS[i % 8]; if (i === items.length - 1 && i % 8 === 0 && i > 0) c = COLORS[9]; return c; }
        function size() { const dpr = window.devicePixelRatio || 1, S = cv.clientWidth; cv.width = cv.height = Math.round(S * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
        function draw() {
            const S = cv.clientWidth, R = S / 2 - 6, cx = S / 2, cy = S / 2;
            ctx.clearRect(0, 0, S, S);
            if (items.length < 2) { ctx.fillStyle = '#e8e8e6'; ctx.strokeStyle = '#111'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); return; }
            const s = Math.PI * 2 / items.length, fs = Math.max(11, Math.min(18, R / 9 - items.length * 0.15));
            for (let i = 0; i < items.length; i++) {
                const a0 = ang + i * s - Math.PI / 2;
                ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a0 + s); ctx.closePath();
                ctx.fillStyle = colorOf(i); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
                const mid = a0 + s / 2, m = ((mid % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), flip = m > Math.PI / 2 && m < Math.PI * 1.5;
                ctx.save(); ctx.translate(cx, cy); ctx.rotate(mid);
                ctx.fillStyle = '#fff'; ctx.font = '800 ' + fs + 'px "Noto Sans KR", sans-serif'; ctx.textBaseline = 'middle';
                const maxW = R - R * 0.3 - 14; let t = items[i];
                if (ctx.measureText(t).width > maxW) { while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1); t += '…'; }
                if (flip) { ctx.rotate(Math.PI); ctx.textAlign = 'left'; ctx.fillText(t, -(R - 14), 0); } else { ctx.textAlign = 'right'; ctx.fillText(t, R - 14, 0); }
                ctx.restore();
            }
            ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.strokeStyle = '#111'; ctx.lineWidth = 5; ctx.stroke();
        }
        const idxAt = a => { const s = Math.PI * 2 / items.length; const p = ((-a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); return Math.floor(p / s) % items.length; };
        function tick() {
            try {
                audio = audio || new (window.AudioContext || window.webkitAudioContext)();
                const o = audio.createOscillator(), g = audio.createGain();
                o.type = 'triangle'; o.frequency.value = 1400; g.gain.setValueAtTime(0.06, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.04);
                o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.05);
            } catch (e) { }
        }
        function spin() {
            if (items.length < 2 || spinning) return;
            try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume && audio.resume(); } catch (e) { }
            spinning = true; $('spin').disabled = true; $('wheel-wrap').classList.add('busy');
            $('result').className = 'wres'; $('result').innerHTML = '<span>' + tx('두구두구두구…', 'Drumroll…') + '</span>';
            const k = ri(items.length), f = 0.15 + rnd() * 0.7, s = Math.PI * 2 / items.length, T = Math.PI * 2;
            const delta = ((-(k + f) * s - ang) % T + T) % T, from = ang, to = ang + (5 + ri(3)) * T + delta, dur = 4200 + ri(1200), snap = items.slice();
            let t0 = null, lastIdx = idxAt(ang);
            function step(ts) {
                if (t0 == null) t0 = ts;
                const p = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - p, 4);
                ang = from + (to - from) * e;
                const ix = idxAt(ang); if (ix !== lastIdx) { lastIdx = ix; tick(); }
                draw();
                if (p < 1) requestAnimationFrame(step); else done(snap[k], k);
            }
            requestAnimationFrame(step);
        }
        function done(win, k) {
            ang = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            spinning = false; $('wheel-wrap').classList.remove('busy');
            $('result').className = 'wres on'; $('result').innerHTML = '<small>' + tx('결과', 'Result') + '</small><b>' + esc(win) + '</b>';
            if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) { }
            if ($('remove').checked && items.length > 2) { items.splice(k, 1); draw(); }
            renderChips();
        }
        function setItems(a) { if (spinning) return; items = a.slice(0, MAXI); renderChips(); draw(); }
        document.querySelectorAll('.presets button').forEach(b => b.onclick = () => {
            if (spinning) return; setItems(PRESETS[b.dataset.p]);
            document.querySelectorAll('.presets button').forEach(x => x.classList.toggle('on', x === b));
            $('result').className = 'wres'; $('result').innerHTML = '<span>' + tx('가운데 "돌리기"를 눌러 보세요', 'Tap SPIN in the middle') + '</span>';
        });
        $('chips').onclick = e => { const b = e.target.closest('button[data-i]'); if (!b || spinning) return; items.splice(+b.dataset.i, 1); setItems(items); document.querySelectorAll('.presets button').forEach(x => x.classList.remove('on')); };
        $('addf').onsubmit = e => { e.preventDefault(); const v = $('addi').value.trim(); if (!v || items.length >= MAXI || spinning) return; items.push(v); $('addi').value = ''; setItems(items); document.querySelectorAll('.presets button').forEach(x => x.classList.remove('on')); };
        $('spin').onclick = spin;
        new ResizeObserver(() => { size(); draw(); }).observe(cv);
        window.addEventListener('zaptheme', draw);
        renderChips(); size(); draw();
        window.ZAP_ROULETTE = { idxAt, get items() { return items; }, get ang() { return ang; } };
    }


    /* =========================================================
       스톱워치 곱하기 (두 번 멈춰서 끝자리 곱하기)
       ========================================================= */
    function stopwatchTool() {
        let n = 2, names = [], order = [], cur = 0, digits = [], scores = {}, run = false, t0 = 0, raf = 0, phase = 'idle', round = 1;
        const nameOf = i => (names[i] || '').trim() || tx('참가자', 'Player ') + (i + 1);
        const fmt = ms => { const c = Math.floor(ms / 10), s = Math.floor(c / 100), cc = c % 100; return (s < 10 ? '0' : '') + s + '.' + (cc < 10 ? '0' : '') + cc; };
        function drawNames() {
            $('sw-names').innerHTML = Array.from({ length: n }, (_, i) => '<input class="lin" type="text" maxlength="10" data-i="' + i + '" value="' + esc(names[i] || '') + '" placeholder="' + tx('참가자', 'Player ') + (i + 1) + '" aria-label="' + tx('참가자 ', 'Player ') + (i + 1) + '">').join('');
            $('sw-names').style.gridTemplateColumns = 'repeat(' + Math.min(n, 4) + ',minmax(0,1fr))';
            $('cnt').textContent = n; $('minus').disabled = n <= 2 || phase !== 'idle'; $('plus').disabled = n >= 8 || phase !== 'idle';
        }
        function slots() {
            const d = digits.concat(['?', '?']).slice(0, 2);
            const sc = digits.length === 2 ? digits[0] * digits[1] : '?';
            $('sw-d').innerHTML = '<b class="' + (digits.length > 0 ? 'on' : '') + '">' + d[0] + '</b><i>×</i><b class="' + (digits.length > 1 ? 'on' : '') + '">' + d[1] + '</b><i>=</i><b class="sc' + (digits.length === 2 ? ' on' : '') + '">' + sc + '</b>';
        }
        function who() {
            const p = order[cur];
            $('sw-who').innerHTML = (round > 1 ? '<em>' + tx('동점 재대결', 'Tiebreak') + '</em> ' : '') + '<b>' + esc(nameOf(p)) + '</b> ' + tx('차례', '’s turn') + ' · ' + (digits.length + 1 > 2 ? 2 : digits.length + 1) + tx('번째', '/2');
        }
        function tick() { $('sw-t').textContent = fmt(performance.now() - t0); raf = requestAnimationFrame(tick); }
        function setBtn(txt, icon) { $('sw-go').innerHTML = '<i class="fa-solid ' + icon + '"></i> ' + txt; }
        function begin(list) {
            order = list; cur = 0; digits = []; phase = 'ready';
            list.forEach(i => { delete scores[i]; });
            $('sw-names').querySelectorAll('input').forEach(x => x.disabled = true); drawNames();
            $('sw-t').textContent = '00.00'; slots(); who(); setBtn(tx('시작', 'Start'), 'fa-play');
            $('res-list').innerHTML = '';
        }
        function finish() {
            const all = Object.keys(scores).map(Number).sort((a, b) => scores[b].s - scores[a].s);
            const top = scores[all[0]].s, tied = all.filter(i => scores[i].s === top);
            $('res-list').innerHTML = all.map((i, k) => '<div class="rl' + (scores[i].s === top && tied.length === 1 ? ' hit' : '') + '"><i>' + (k + 1) + '</i><b>' + esc(nameOf(i)) + '</b><span>' + scores[i].a + ' × ' + scores[i].b + ' = ' + scores[i].s + '</span></div>').join('');
            if (tied.length > 1) {
                phase = 'tie'; $('sw-who').innerHTML = '<b>' + tied.map(i => esc(nameOf(i))).join(', ') + '</b> ' + tx('동점! 한 판 더', 'tied! One more round');
                setBtn(tx('동점자 재대결', 'Tiebreak round'), 'fa-bolt'); $('sw-go').onclick2 = tied;
            } else {
                phase = 'done'; $('sw-who').innerHTML = '<b>' + esc(nameOf(all[0])) + '</b> ' + tx('승리!', 'wins!');
                setBtn(tx('다시 하기', 'Play again'), 'fa-rotate-right');
            }
        }
        $('sw-go').onclick = () => {
            if (phase === 'idle' || phase === 'done') { round = 1; scores = {}; begin(Array.from({ length: n }, (_, i) => i)); return; }
            if (phase === 'tie') { round++; begin($('sw-go').onclick2); return; }
            if (phase === 'ready') { t0 = performance.now(); run = true; phase = 'run'; $('sw-box').classList.add('run'); setBtn(tx('멈춤', 'Stop'), 'fa-hand'); tick(); return; }
            if (phase === 'run') {
                const ms = performance.now() - t0; cancelAnimationFrame(raf); run = false; $('sw-box').classList.remove('run');
                const txt = fmt(ms); $('sw-t').innerHTML = esc(txt.slice(0, -1)) + '<u>' + txt.slice(-1) + '</u>';
                digits.push(+txt.slice(-1)); slots();
                if (digits.length < 2) { phase = 'ready'; who(); setBtn(tx('한 번 더 시작', 'Start again'), 'fa-play'); return; }
                const p = order[cur]; scores[p] = { a: digits[0], b: digits[1], s: digits[0] * digits[1] };
                if (cur + 1 < order.length) { phase = 'next'; $('sw-who').innerHTML = '<b>' + esc(nameOf(p)) + '</b> ' + digits[0] + ' × ' + digits[1] + ' = <b>' + scores[p].s + '</b>' + tx('점', ' pts'); setBtn(tx('다음 사람', 'Next player') + ': ' + esc(nameOf(order[cur + 1])), 'fa-forward'); }
                else finish();
                return;
            }
            if (phase === 'next') { cur++; digits = []; phase = 'ready'; $('sw-t').textContent = '00.00'; slots(); who(); setBtn(tx('시작', 'Start'), 'fa-play'); }
        };
        $('sw-reset').onclick = () => { cancelAnimationFrame(raf); phase = 'idle'; round = 1; scores = {}; digits = []; $('sw-box').classList.remove('run'); $('sw-t').textContent = '00.00'; $('res-list').innerHTML = ''; slots(); drawNames(); $('sw-who').textContent = tx('이름을 넣고 시작하세요', 'Enter names and start'); setBtn(tx('게임 시작', 'Start game'), 'fa-play'); };
        $('minus').onclick = () => { if (n > 2) { n--; drawNames(); } };
        $('plus').onclick = () => { if (n < 8) { n++; drawNames(); } };
        $('sw-names').oninput = e => { const i = +e.target.dataset.i; names[i] = e.target.value; };
        document.addEventListener('keydown', e => { if (e.code === 'Space' && phase !== 'idle' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('sw-go').click(); } });
        drawNames(); slots();
        window.ZAP_SW = { get phase() { return phase; }, get scores() { return scores; } };
    }

    if (tool === 'ladder') ladderTool();
    if (tool === 'roulette') rouletteTool();
    if (tool === 'stopwatch') stopwatchTool();
})();

function applyThemeIcon() { const i = document.getElementById('theme-icon'); if (i) i.className = document.documentElement.classList.contains('light') ? 'fa-solid fa-moon' : 'fa-solid fa-sun'; }
function toggleTheme() { const r = document.documentElement; const l = !r.classList.contains('light'); r.classList.toggle('light', l); r.classList.toggle('dark', !l); try { localStorage.setItem('zapip-theme', l ? 'light' : 'dark'); } catch (e) { } applyThemeIcon(); window.dispatchEvent(new Event('zaptheme')); }
applyThemeIcon();
