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
    const shareUrl = q => location.origin + location.pathname + '#' + q;

    /* =========================================================
       사다리 타기
       ========================================================= */
    function ladderTool() {
        const MIN = 2, MAX = 12;
        const PRESETS = {
            pen: n => Array.from({ length: n }, (_, i) => i === 0 ? '벌칙' : '통과'),
            win: n => Array.from({ length: n }, (_, i) => i === 0 ? '당첨' : '꽝'),
            coffee: n => Array.from({ length: n }, (_, i) => i === 0 ? '커피 쏘기' : '얻어 마시기'),
            order: n => Array.from({ length: n }, (_, i) => (i + 1) + '번째'),
            team: n => Array.from({ length: n }, (_, i) => i % 2 ? 'B팀' : 'A팀'),
        };
        let n = 4, preset = 'pen', names = [], results = [], rungs = [], R = 0;
        let traces = [];          // {c, pts, len, d, color, done}
        let showAll = false, raf = 0;
        const cv = $('cv'), ctx = cv.getContext('2d');

        const h = readHash();
        if (h.n) { names = h.n.split('|').slice(0, MAX); n = Math.max(MIN, names.length); }
        if (h.r) { results = h.r.split('|').slice(0, n); preset = ''; }

        function fitArrays() {
            names = Array.from({ length: n }, (_, i) => names[i] || '');
            if (preset) results = PRESETS[preset](n);
            else results = Array.from({ length: n }, (_, i) => results[i] != null && results[i] !== '' ? results[i] : '통과');
        }
        const nameOf = i => (names[i] || '').trim() || '참가자' + (i + 1);
        const resOf = i => (results[i] || '').trim() || '통과';

        function renderInputs() {
            $('cnt').textContent = n;
            $('minus').disabled = n <= MIN; $('plus').disabled = n >= MAX;
            $('names').innerHTML = names.map((v, i) => '<label class="li"><span style="background:' + COLORS[i % COLORS.length] + '">' + (i + 1) + '</span><input type="text" maxlength="12" data-k="n" data-i="' + i + '" value="' + esc(v) + '" placeholder="참가자' + (i + 1) + '" aria-label="참가자 ' + (i + 1) + ' 이름"></label>').join('');
            $('results').innerHTML = results.map((v, i) => '<label class="li"><span class="rs">' + (i + 1) + '</span><input type="text" maxlength="12" data-k="r" data-i="' + i + '" value="' + esc(v) + '" placeholder="통과" aria-label="결과 ' + (i + 1) + '"></label>').join('');
            document.querySelectorAll('.presets button').forEach(b => b.classList.toggle('on', b.dataset.p === preset));
        }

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
            ctx.strokeStyle = css('--line') || '#334155'; ctx.lineWidth = 3;
            for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(g.x(i), g.top); ctx.lineTo(g.x(i), g.bot); ctx.stroke(); }
            if (showAll || !$('hide').checked) {
                for (let r = 0; r < R; r++) for (let c = 0; c < n - 1; c++) if (rungs[r][c]) { ctx.beginPath(); ctx.moveTo(g.x(c), g.y(r)); ctx.lineTo(g.x(c + 1), g.y(r)); ctx.stroke(); }
            } else {
                // 가린 상태: 가운데를 반투명 띠로 덮어서 '숨김' 느낌을 줌
                ctx.fillStyle = css('--veil') || 'rgba(15,23,42,.55)';
                const y0 = g.y(0) - 10, y1 = g.y(R - 1) + 10;
                ctx.fillRect(0, y0, g.W, y1 - y0);
            }
            ctx.lineWidth = 5;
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
            const tr = new Map(traces.map(t => [t.c, t]));
            const ends = new Map(traces.filter(t => t.done).map(t => [t.end, t]));
            $('top').style.gridTemplateColumns = $('bot').style.gridTemplateColumns = 'repeat(' + n + ',minmax(0,1fr))';
            $('top').innerHTML = names.map((_, i) => { const t = tr.get(i); return '<button type="button" data-c="' + i + '" class="lnm' + (t ? ' used' : '') + '" style="--c:' + COLORS[i % COLORS.length] + '" title="' + esc(nameOf(i)) + '">' + esc(nameOf(i)) + '</button>'; }).join('');
            $('bot').innerHTML = results.map((_, i) => { const t = ends.get(i); return t ? '<div class="rv on" style="--c:' + t.color + '" title="' + esc(resOf(i)) + '">' + esc(resOf(i)) + '</div>' : '<div class="rv" title="' + (showAll ? esc(resOf(i)) : '?') + '">' + (showAll ? esc(resOf(i)) : '?') + '</div>'; }).join('');
            const done = traces.filter(t => t.done).sort((a, b) => a.c - b.c);
            $('res-list').innerHTML = done.length ? done.map(t => '<div class="rl" style="--c:' + t.color + '"><b>' + esc(nameOf(t.c)) + '</b><i class="fa-solid fa-arrow-right"></i><span>' + esc(resOf(t.end)) + '</span></div>').join('') : '<p class="note">위 이름을 누르면 한 명씩, "모두 보기"를 누르면 한꺼번에 결과를 확인해요.</p>';
        }

        function reveal(t) {
            renderRows();
            const r = resOf(t.end);
            toast(nameOf(t.c) + ' → ' + r);
            if (traces.every(x => x.done) && traces.length === n) { showAll = true; draw(); renderRows(); }
        }

        function startTrace(c, speed) {
            if (traces.some(t => t.c === c)) return;
            const p = pathOf(c);
            traces.push({ c, pts: p.pts, len: p.len, end: p.end, d: 0, color: COLORS[c % COLORS.length], speed: speed || 0.45, done: false });
            renderRows(); kick();
        }

        function reset(newLadder) {
            if (newLadder) makeRungs();
            traces = []; showAll = false;
            cancelAnimationFrame(raf); raf = 0;
            renderRows(); draw();
        }
        function rebuild() { fitArrays(); renderInputs(); reset(true); }

        $('minus').onclick = () => { if (n > MIN) { n--; rebuild(); } };
        $('plus').onclick = () => { if (n < MAX) { n++; rebuild(); } };
        document.querySelectorAll('.presets button').forEach(b => b.onclick = () => { preset = b.dataset.p; fitArrays(); renderInputs(); reset(false); });
        $('setup').addEventListener('input', e => {
            const el = e.target; if (!el.dataset.k) return;
            const i = +el.dataset.i;
            if (el.dataset.k === 'n') names[i] = el.value;
            else { results[i] = el.value; if (preset) { preset = ''; document.querySelectorAll('.presets button').forEach(b => b.classList.remove('on')); } }
            if (traces.length) reset(false); else renderRows();
        });
        $('hide').onchange = () => draw();
        $('top').onclick = e => { const b = e.target.closest('button[data-c]'); if (b) startTrace(+b.dataset.c); };
        cv.addEventListener('click', e => {
            const r = cv.getBoundingClientRect(); const c = Math.floor((e.clientX - r.left) / r.width * n);
            if (c >= 0 && c < n) startTrace(c);
        });
        $('all').onclick = () => { for (let c = 0; c < n; c++) startTrace(c, 0.6); };
        $('shuffle').onclick = () => { reset(true); toast('사다리를 새로 섞었어요'); };
        $('share').onclick = () => copyText(shareUrl('n=' + encodeURIComponent(names.map((_, i) => nameOf(i)).join('|')) + '&r=' + encodeURIComponent(results.map((_, i) => resOf(i)).join('|'))), '이 설정으로 여는 링크를 복사했어요');
        $('copyres').onclick = () => {
            const done = traces.filter(t => t.done).sort((a, b) => a.c - b.c);
            if (!done.length) { toast('먼저 결과를 확인해 주세요'); return; }
            copyText('[ZAP PICK 사다리 타기 결과]\n' + done.map(t => nameOf(t.c) + ' → ' + resOf(t.end)).join('\n') + '\n' + location.origin + '/');
        };
        new ResizeObserver(() => { sizeCanvas(); draw(); }).observe(cv);

        window.addEventListener('zaptheme', draw);
        fitArrays(); renderInputs(); makeRungs(); sizeCanvas(); renderRows(); draw();
        window.ZAP_LADDER = { get rungs() { return rungs; }, pathOf, get n() { return n; } };
    }

    /* =========================================================
       룰렛
       ========================================================= */
    function rouletteTool() {
        const PRESETS = {
            pen: ['커피 쏘기', '통과', '노래 한 곡', '설거지', '통과', '애교 3종 세트', '딱밤 한 대', '꽝'],
            lunch: ['김치찌개', '짜장면', '돈까스', '국밥', '초밥', '햄버거', '마라탕', '쌀국수'],
            yn: ['예', '아니오'],
            num: ['1', '2', '3', '4', '5', '6'],
        };
        const MAXI = 24;
        const ta = $('items'), cv = $('wheel'), ctx = cv.getContext('2d');
        let items = [], ang = 0, spinning = false, sound = true, audio = null, hist = [];

        const h = readHash();
        ta.value = h.i ? h.i.split('|').join('\n') : PRESETS.pen.join('\n');

        function parse() {
            items = ta.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, MAXI);
            $('icount').textContent = items.length + '개' + (ta.value.split('\n').filter(s => s.trim()).length > MAXI ? ' (최대 ' + MAXI + '개까지만 써요)' : '');
            $('spin').disabled = items.length < 2 || spinning;
        }
        function colorOf(i) {
            let c = COLORS[i % 8];
            if (i === items.length - 1 && i % 8 === 0 && i > 0) c = COLORS[9];
            return c;
        }
        function size() {
            const dpr = window.devicePixelRatio || 1, S = cv.clientWidth;
            cv.width = cv.height = Math.round(S * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        function draw() {
            const S = cv.clientWidth, R = S / 2 - 6, cx = S / 2, cy = S / 2;
            ctx.clearRect(0, 0, S, S);
            if (items.length < 2) {
                ctx.fillStyle = css('--well'); ctx.strokeStyle = css('--border'); ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                return;
            }
            const s = Math.PI * 2 / items.length;
            const fs = Math.max(11, Math.min(18, R / 9 - items.length * 0.15));
            for (let i = 0; i < items.length; i++) {
                const a0 = ang + i * s - Math.PI / 2;
                ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a0 + s); ctx.closePath();
                ctx.fillStyle = colorOf(i); ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
                ctx.save(); ctx.translate(cx, cy); ctx.rotate(a0 + s / 2);
                ctx.fillStyle = '#fff'; ctx.font = '700 ' + fs + 'px Inter, "Apple SD Gothic Neo", sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
                ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 3;
                const maxW = R - R * 0.3 - 14; let t = items[i];
                if (ctx.measureText(t).width > maxW) { while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1); t += '…'; }
                ctx.fillText(t, R - 14, 0); ctx.restore();
            }
            ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.strokeStyle = css('--border'); ctx.lineWidth = 4; ctx.stroke();
        }
        const idxAt = a => { const s = Math.PI * 2 / items.length; const p = ((-a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); return Math.floor(p / s) % items.length; };

        function tick() {
            if (!sound) return;
            try {
                audio = audio || new (window.AudioContext || window.webkitAudioContext)();
                const o = audio.createOscillator(), g = audio.createGain();
                o.type = 'triangle'; o.frequency.value = 1400; g.gain.setValueAtTime(0.08, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.04);
                o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.05);
            } catch (e) { }
        }

        function spin() {
            parse(); if (items.length < 2 || spinning) return;
            if (sound) { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume && audio.resume(); } catch (e) { } }
            spinning = true; $('spin').disabled = true; $('wheel-wrap').classList.add('busy');
            $('result').className = 'wres'; $('result').innerHTML = '<span>두구두구두구…</span>';
            const k = ri(items.length), f = 0.15 + rnd() * 0.7, s = Math.PI * 2 / items.length, T = Math.PI * 2;
            const target = -(k + f) * s;
            const delta = ((target - ang) % T + T) % T;
            const from = ang, to = ang + (5 + ri(3)) * T + delta, dur = 4200 + ri(1200);
            const snap = items.slice();
            let t0 = null, lastIdx = idxAt(ang);
            function step(ts) {
                if (t0 == null) t0 = ts;
                const p = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - p, 4);
                ang = from + (to - from) * e;
                const ix = idxAt(ang); if (ix !== lastIdx) { lastIdx = ix; tick(); }
                draw();
                if (p < 1) requestAnimationFrame(step); else done(snap[k]);
            }
            requestAnimationFrame(step);
        }
        function done(win) {
            ang = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            spinning = false; $('wheel-wrap').classList.remove('busy');
            $('result').className = 'wres on'; $('result').innerHTML = '<small>결과</small><b>' + esc(win) + '</b>';
            if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) { }
            hist.unshift(win); hist = hist.slice(0, 10);
            $('hist').innerHTML = hist.map((x, i) => '<li><span>' + (hist.length - i) + '</span>' + esc(x) + '</li>').join('');
            $('hist-box').hidden = false;
            if ($('remove').checked) {
                const lines = ta.value.split('\n'); const j = lines.findIndex(l => l.trim() === win);
                if (j >= 0) { lines.splice(j, 1); ta.value = lines.join('\n'); }
                parse(); draw();
            } else parse();
        }

        ta.addEventListener('input', () => { if (spinning) return; parse(); draw(); document.querySelectorAll('.presets button').forEach(b => b.classList.remove('on')); });
        document.querySelectorAll('.presets button').forEach(b => b.onclick = () => {
            if (spinning) return; ta.value = PRESETS[b.dataset.p].join('\n'); parse(); draw();
            document.querySelectorAll('.presets button').forEach(x => x.classList.toggle('on', x === b));
        });
        $('spin').onclick = spin;
        $('shuf').onclick = () => {
            if (spinning) return; const a = ta.value.split('\n').map(s => s.trim()).filter(Boolean);
            for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1);[a[i], a[j]] = [a[j], a[i]]; }
            ta.value = a.join('\n'); parse(); draw();
        };
        $('snd').onclick = () => { sound = !sound; $('snd').innerHTML = sound ? '<i class="fa-solid fa-volume-high"></i> 소리 켜짐' : '<i class="fa-solid fa-volume-xmark"></i> 소리 꺼짐'; };
        $('share').onclick = () => { parse(); copyText(shareUrl('i=' + encodeURIComponent(items.join('|'))), '이 룰렛으로 여는 링크를 복사했어요'); };
        $('hist-clear').onclick = () => { hist = []; $('hist').innerHTML = ''; $('hist-box').hidden = true; };
        new ResizeObserver(() => { size(); draw(); }).observe(cv);
        if (h.i) document.querySelectorAll('.presets button').forEach(b => b.classList.remove('on'));
        window.addEventListener('zaptheme', draw);
        parse(); size(); draw();
        window.ZAP_ROULETTE = { idxAt, get items() { return items; }, get ang() { return ang; } };
    }

    if (tool === 'ladder') ladderTool();
    if (tool === 'roulette') rouletteTool();
})();

function applyThemeIcon() { const i = document.getElementById('theme-icon'); if (i) i.className = document.documentElement.classList.contains('light') ? 'fa-solid fa-moon' : 'fa-solid fa-sun'; }
function toggleTheme() { const r = document.documentElement; const l = !r.classList.contains('light'); r.classList.toggle('light', l); r.classList.toggle('dark', !l); try { localStorage.setItem('zapip-theme', l ? 'light' : 'dark'); } catch (e) { } applyThemeIcon(); window.dispatchEvent(new Event('zaptheme')); }
applyThemeIcon();
