/* ==========================================================================
   安心チャージ V5 (AnshinCharge V5) — Application Engine
   Features: V4 all features + Charge Journal + Outing Profiles + Scorecard
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();

    // ==========================================================================
    // 0. GLOBAL STATE
    // ==========================================================================
    let currentProfile = 'commute';
    let isSimulatorMode = false;
    let systemBattery = null;
    let isSoundEnabled = true;
    let isBgmEnabled = false;
    let selectedSpotId = null;
    let quizStep = 0;
    let quizAnswers = [];
    let editingProfileId = null;
    let journalView = 'week';
    let audioCtx = null;
    let bgmOsc1 = null, bgmOsc2 = null, bgmLfo = null, bgmGain = null, bgmLfoGain = null;

    const profileEmojis = { commute: '🏢', outing: '🛍️', travel: '✈️', date: '💝', stay: '🏠' };
    const profileNames  = { commute: '通勤', outing: 'お出かけ', travel: '旅行', date: 'デート', stay: '自宅' };
    const profileConsume = { commute: 45, outing: 65, travel: 90, date: 70, stay: 20 };
    const profileRequired = { commute: 70, outing: 80, travel: 100, date: 80, stay: 50 };
    const profileColors  = { commute: 'blue', outing: 'orange', travel: 'purple', date: 'red', stay: 'emerald' };

    // ==========================================================================
    // 1. PARTICLE BACKGROUND
    // ==========================================================================
    const particleCanvas = document.getElementById('particle-canvas');
    const pctx = particleCanvas.getContext('2d');
    let particles = [];

    function resizeParticleCanvas() {
        particleCanvas.width = window.innerWidth;
        particleCanvas.height = window.innerHeight;
    }
    resizeParticleCanvas();
    window.addEventListener('resize', resizeParticleCanvas);

    for (let i = 0; i < 60; i++) {
        particles.push({
            x: Math.random() * window.innerWidth,
            y: Math.random() * window.innerHeight,
            r: Math.random() * 1.5 + 0.3,
            vx: (Math.random() - 0.5) * 0.25,
            vy: (Math.random() - 0.5) * 0.25,
            alpha: Math.random() * 0.5 + 0.1,
            color: Math.random() > 0.5 ? '139,92,246' : '16,185,129'
        });
    }

    function animParticles() {
        pctx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
        particles.forEach(p => {
            p.x += p.vx; p.y += p.vy;
            if (p.x < 0) p.x = particleCanvas.width;
            if (p.x > particleCanvas.width) p.x = 0;
            if (p.y < 0) p.y = particleCanvas.height;
            if (p.y > particleCanvas.height) p.y = 0;
            pctx.beginPath();
            pctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            pctx.fillStyle = `rgba(${p.color},${p.alpha})`;
            pctx.fill();
        });
        requestAnimationFrame(animParticles);
    }
    animParticles();

    // ==========================================================================
    // 2. AUDIO ENGINE
    // ==========================================================================
    function initAudioContext() {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
    }
    function playSynthChime(freq, vol = 0.1, dur = 0.15, type = 'sine', sweep = null) {
        if (!isSoundEnabled) return;
        try {
            initAudioContext();
            const osc = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
            if (sweep) osc.frequency.exponentialRampToValueAtTime(sweep, audioCtx.currentTime + dur);
            g.gain.setValueAtTime(vol, audioCtx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + dur);
            osc.connect(g); g.connect(audioCtx.destination);
            osc.start(); osc.stop(audioCtx.currentTime + dur);
        } catch(e) {}
    }
    function playClick()   { playSynthChime(900, 0.04, 0.07); }
    function playCheck(on) { on ? playSynthChime(660, 0.06, 0.12, 'sine', 990) : playSynthChime(440, 0.05, 0.1, 'sine', 220); }
    function playWarn()    { playSynthChime(160, 0.1, 0.25, 'triangle'); setTimeout(() => playSynthChime(160, 0.1, 0.25, 'triangle'), 300); }
    function playSuccess() { [261.63,329.63,392,523.25,659.25,783.99].forEach((f,i) => setTimeout(() => playSynthChime(f, 0.07, 0.35), i*70)); }
    function playJournal() { playSynthChime(528, 0.06, 0.2, 'sine', 784); }

    function startAmbientBgm() {
        try {
            initAudioContext();
            bgmOsc1 = audioCtx.createOscillator(); bgmOsc2 = audioCtx.createOscillator();
            bgmLfo = audioCtx.createOscillator(); bgmGain = audioCtx.createGain(); bgmLfoGain = audioCtx.createGain();
            bgmOsc1.type = 'sine'; bgmOsc1.frequency.setValueAtTime(82.41, audioCtx.currentTime);
            bgmOsc2.type = 'sine'; bgmOsc2.frequency.setValueAtTime(123.47, audioCtx.currentTime);
            bgmGain.gain.setValueAtTime(0.012, audioCtx.currentTime);
            bgmLfo.type = 'sine'; bgmLfo.frequency.setValueAtTime(0.07, audioCtx.currentTime);
            bgmLfoGain.gain.setValueAtTime(0.007, audioCtx.currentTime);
            bgmLfo.connect(bgmLfoGain); bgmLfoGain.connect(bgmGain.gain);
            bgmOsc1.connect(bgmGain); bgmOsc2.connect(bgmGain); bgmGain.connect(audioCtx.destination);
            bgmOsc1.start(); bgmOsc2.start(); bgmLfo.start();
        } catch(e) {}
    }
    function stopAmbientBgm() {
        try { [bgmOsc1,bgmOsc2,bgmLfo].forEach(n => { if(n) n.stop(); }); bgmOsc1=bgmOsc2=bgmLfo=null; } catch(e) {}
    }

    // Sound / BGM Toggles
    const toggleSoundBtn = document.getElementById('toggle-sound-btn');
    const soundIcon = document.getElementById('sound-icon');
    toggleSoundBtn.addEventListener('click', () => {
        isSoundEnabled = !isSoundEnabled;
        toggleSoundBtn.classList.toggle('muted', !isSoundEnabled);
        soundIcon.setAttribute('data-lucide', isSoundEnabled ? 'volume-2' : 'volume-x');
        toggleSoundBtn.querySelector('span').textContent = isSoundEnabled ? 'Sound ON' : 'Sound OFF';
        lucide.createIcons();
        if (isSoundEnabled) playSynthChime(600, 0.06, 0.1);
    });
    const toggleBgmBtn = document.getElementById('toggle-bgm-btn');
    const bgmIcon = document.getElementById('bgm-icon');
    toggleBgmBtn.addEventListener('click', () => {
        isBgmEnabled = !isBgmEnabled;
        toggleBgmBtn.classList.toggle('muted', !isBgmEnabled);
        toggleBgmBtn.querySelector('span').textContent = isBgmEnabled ? 'BGM ON' : 'BGM OFF';
        isBgmEnabled ? startAmbientBgm() : stopAmbientBgm();
        lucide.createIcons();
    });

    // ==========================================================================
    // 3. THEME TOGGLE
    // ==========================================================================
    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    const themeIcon = document.getElementById('theme-icon');
    themeToggleBtn.addEventListener('click', () => {
        playClick();
        const isDark = document.body.classList.contains('dark-theme');
        document.body.classList.toggle('dark-theme', !isDark);
        document.body.classList.toggle('light-theme', isDark);
        themeIcon.setAttribute('data-lucide', isDark ? 'moon' : 'sun');
        themeToggleBtn.querySelector('.btn-text').textContent = isDark ? 'Dark' : 'Light';
        lucide.createIcons();
        runSimulation();
        drawJournalChart();
        drawScoreHistoryChart();
    });

    // ==========================================================================
    // 4. TAB NAVIGATION
    // ==========================================================================
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            playClick();
            const target = btn.getAttribute('data-tab');
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(target).classList.add('active');
            if (target === 'tab-predict') setTimeout(runSimulation, 50);
            if (target === 'tab-timeline') setTimeout(updateTimelineAndCostUI, 50);
            if (target === 'tab-map') setTimeout(initMapCanvas, 50);
            if (target === 'tab-journal') setTimeout(() => { drawJournalChart(); renderJournalLog(); updateJournalStats(); }, 50);
        });
    });

    // ==========================================================================
    // 5. QUICK PROFILE SELECTOR
    // ==========================================================================
    function setProfile(profileId) {
        currentProfile = profileId;
        // Update header badge
        document.getElementById('header-profile-text').textContent = profileNames[profileId] || profileId;
        document.getElementById('header-profile-pill').textContent = (profileEmojis[profileId] || '') + ' ' + (profileNames[profileId] || profileId);
        // Update quick buttons
        document.querySelectorAll('.qp-btn').forEach(b => b.classList.toggle('active', b.getAttribute('data-profile') === profileId));
        // Update predict banner
        const pname = document.getElementById('predict-profile-name');
        if (pname) pname.textContent = (profileEmojis[profileId] || '') + ' ' + (profileNames[profileId] || profileId);
        // Update sim-schedule
        const schedMap = { commute: 'office', outing: 'outing', travel: 'travel', stay: 'stay', date: 'outing' };
        const sel = document.getElementById('sim-schedule');
        if (sel && schedMap[profileId]) sel.value = schedMap[profileId];
        // Update checklist profile filter
        filterChecklist('all');
        // Update active card in profiles grid
        document.querySelectorAll('.profile-card').forEach(c => c.classList.toggle('active-profile', c.getAttribute('data-profile-id') === profileId));
        runSimulation();
    }

    document.querySelectorAll('.qp-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            playClick();
            setProfile(btn.getAttribute('data-profile'));
        });
    });

    // ==========================================================================
    // 6. VPC BOARD + FULLSCREEN
    // ==========================================================================
    const vpcCards = document.querySelectorAll('.vpc-card');
    vpcCards.forEach(card => {
        card.addEventListener('click', e => {
            e.stopPropagation();
            if (card.classList.contains('highlight-blue') || card.classList.contains('highlight-orange')) {
                clearVpc(); playClick(); return;
            }
            playClick(); clearVpc();
            const isBlue = card.classList.contains('card-blue');
            card.classList.add(isBlue ? 'highlight-blue' : 'highlight-orange');
            const targets = card.getAttribute('data-target') ? card.getAttribute('data-target').split(',') : [];
            vpcCards.forEach(oc => {
                if (oc === card) return;
                const hit = targets.includes(oc.id);
                if (hit) oc.classList.add(oc.classList.contains('card-blue') ? 'highlight-blue' : 'highlight-orange');
                else oc.classList.add('dimmed');
            });
        });
    });
    document.addEventListener('click', clearVpc);
    function clearVpc() { vpcCards.forEach(c => c.classList.remove('highlight-blue','highlight-orange','dimmed')); }

    // VPC Fullscreen
    const vpcGrid = document.getElementById('vpc-grid');
    const fsOverlay = document.getElementById('vpc-fullscreen-overlay');
    const fsContent = document.getElementById('vpc-fullscreen-content');
    const fsClose = document.getElementById('vpc-fullscreen-close');
    document.getElementById('vpc-fullscreen-btn').addEventListener('click', () => {
        playClick();
        fsContent.innerHTML = '';
        const clone = vpcGrid.cloneNode(true);
        clone.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;';
        fsContent.appendChild(clone);
        fsOverlay.classList.add('active');
        lucide.createIcons();
    });
    fsClose.addEventListener('click', () => { fsOverlay.classList.remove('active'); });
    fsOverlay.addEventListener('click', e => { if (e.target === fsOverlay) fsOverlay.classList.remove('active'); });

    // ==========================================================================
    // 7. BATTERY MONITOR
    // ==========================================================================
    const batteryLiquid = document.getElementById('battery-liquid');
    const batteryPercentText = document.getElementById('battery-percentage-text');
    const batteryChargingIcon = document.getElementById('battery-charging-icon');
    const batteryStatusDesc = document.getElementById('battery-status-desc');
    const batterySlider = document.getElementById('battery-slider');
    const toggleSimBtn = document.getElementById('toggle-sim-btn');
    const simBadge = document.getElementById('sim-badge');

    function updateBatteryUI(pct, charging) {
        pct = Math.round(Math.min(100, Math.max(0, pct)));
        batteryPercentText.textContent = pct + '%';
        batteryLiquid.style.height = pct + '%';

        let color;
        if (pct > 50) color = 'linear-gradient(180deg, #34D399, #059669)';
        else if (pct > 20) color = 'linear-gradient(180deg, #FBBF24, #D97706)';
        else color = 'linear-gradient(180deg, #F87171, #DC2626)';
        batteryLiquid.style.background = color;
        batteryChargingIcon.classList.toggle('active', charging);

        let desc = '';
        if (charging) desc = '⚡ 充電中 — 満充電を待ちましょう';
        else if (pct >= 80) desc = '✅ 残量十分 — 外出OK！';
        else if (pct >= 50) desc = '⚠️ 普通 — 長時間外出は要注意';
        else if (pct >= 20) desc = '🔶 残量少 — 充電推奨';
        else { desc = '🔴 危険水域！すぐに充電してください'; playWarn(); }
        batteryStatusDesc.textContent = desc;

        if (pct <= 20 && !charging) {
            const remLow = document.getElementById('reminder-low');
            if (remLow && remLow.checked) sendBrowserNotif('⚠️ バッテリー低下アラート', `残量が ${pct}% になりました！今すぐ充電してください。`);
        }
    }

    if ('getBattery' in navigator) {
        navigator.getBattery().then(bat => {
            systemBattery = bat;
            if (!isSimulatorMode) updateBatteryUI(bat.level * 100, bat.charging);
            bat.addEventListener('levelchange', () => { if (!isSimulatorMode) updateBatteryUI(bat.level * 100, bat.charging); });
            bat.addEventListener('chargingchange', () => { if (!isSimulatorMode) updateBatteryUI(bat.level * 100, bat.charging); });
        });
    } else {
        batteryStatusDesc.textContent = '※このブラウザではリアルタイムバッテリー情報は非対応です。';
        updateBatteryUI(75, false);
    }

    toggleSimBtn.addEventListener('click', () => {
        playClick();
        isSimulatorMode = !isSimulatorMode;
        toggleSimBtn.innerHTML = isSimulatorMode
            ? '<i data-lucide="x-circle"></i> リアルタイムモードに戻す'
            : '<i data-lucide="play"></i> シミュレータモードに切替';
        simBadge.textContent = isSimulatorMode ? 'シミュレーター' : 'リアルタイム';
        if (isSimulatorMode) {
            updateBatteryUI(parseInt(batterySlider.value), false);
        } else if (systemBattery) {
            updateBatteryUI(systemBattery.level * 100, systemBattery.charging);
        }
        lucide.createIcons();
    });

    batterySlider.addEventListener('input', () => {
        if (isSimulatorMode) updateBatteryUI(parseInt(batterySlider.value), false);
    });

    // ==========================================================================
    // 8. BROWSER NOTIFICATIONS
    // ==========================================================================
    function sendBrowserNotif(title, body) {
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(title, { body, icon: '' });
        }
    }
    document.getElementById('btn-request-permission').addEventListener('click', async () => {
        playClick();
        if (!('Notification' in window)) { alert('このブラウザは通知をサポートしていません。'); return; }
        const perm = await Notification.requestPermission();
        if (perm === 'granted') alert('✅ 通知が許可されました！');
        else alert('❌ 通知が拒否されました。ブラウザの設定からご確認ください。');
    });
    document.getElementById('btn-trigger-notification').addEventListener('click', () => {
        playClick();
        sendBrowserNotif('🔋 安心チャージ V5 — テスト通知', 'リマインダー通知のテストです。充電は完了していますか？');
    });

    // ==========================================================================
    // 9. BATTERY HEALTH SCORECARD (V5 NEW)
    // ==========================================================================
    let currentScore = 0;

    function calculateScore() {
        const journal = loadJournal();
        if (journal.length === 0) {
            return { score: 55, rank: '🥉', rankName: 'Bronze', advice: 'まずは充電ジャーナルに記録を追加して、あなたのスコアを正確に算出しましょう！' };
        }
        let score = 50;
        const recent = journal.slice(-7);

        // 朝の充電量チェック
        const avgMorning = recent.reduce((s, e) => s + e.morning, 0) / recent.length;
        if (avgMorning >= 90) score += 15;
        else if (avgMorning >= 70) score += 8;
        else if (avgMorning < 50) score -= 10;

        // 夜の残量チェック (低すぎるのも良くない = 電池切れリスク)
        const avgEvening = recent.reduce((s, e) => s + e.evening, 0) / recent.length;
        if (avgEvening >= 30) score += 10;
        else if (avgEvening < 15) score -= 8;

        // 充電回数チェック (1〜2回が理想)
        const avgCharges = recent.reduce((s, e) => s + parseInt(e.charges), 0) / recent.length;
        if (avgCharges <= 1.5) score += 10;
        else if (avgCharges > 3) score -= 5;

        // 記録継続ボーナス
        if (journal.length >= 7) score += 10;
        if (journal.length >= 14) score += 5;

        score = Math.max(0, Math.min(100, Math.round(score)));

        let rank, rankName, advice;
        if (score >= 90) { rank = '💎'; rankName = 'Diamond'; advice = '完璧な充電習慣です！このまま維持しましょう。あなたはバッテリーマスター！'; }
        else if (score >= 75) { rank = '🥇'; rankName = 'Gold'; advice = '素晴らしい習慣です。夜の残量を30%以上に保つとさらにスコアが上がります。'; }
        else if (score >= 60) { rank = '🥈'; rankName = 'Silver'; advice = '良い傾向です。朝の充電量を90%以上にすることでGoldランクを目指せます！'; }
        else if (score >= 40) { rank = '🥉'; rankName = 'Bronze'; advice = '改善の余地があります。毎晩就寝前に充電する習慣をつけましょう。'; }
        else { rank = '⚡'; rankName = 'Rookie'; advice = 'まずは充電ジャーナルに毎日記録してみましょう！習慣化でスコアが向上します。'; }

        return { score, rank, rankName, advice };
    }

    function animateScore(targetScore) {
        const scoreNum = document.getElementById('score-number');
        const scoreRing = document.getElementById('score-ring');
        const rankName = document.getElementById('rank-name');
        const scoreAdvice = document.getElementById('score-advice');
        const { score, rank, rankName: rn, advice } = calculateScore();

        let current = 0;
        const duration = 1200;
        const start = performance.now();
        function tick(now) {
            const elapsed = now - start;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            current = Math.round(eased * score);
            scoreNum.textContent = current;

            // Update ring (circumference = 2πr = 2π*50 ≈ 314)
            const dashOffset = 314 - (314 * current / 100);
            scoreRing.style.strokeDashoffset = dashOffset;

            // Color ring based on score
            if (score >= 75) scoreRing.style.stroke = '#10B981';
            else if (score >= 50) scoreRing.style.stroke = '#8B5CF6';
            else if (score >= 30) scoreRing.style.stroke = '#F59E0B';
            else scoreRing.style.stroke = '#EF4444';

            if (progress < 1) requestAnimationFrame(tick);
            else {
                document.getElementById('rank-name').textContent = rn;
                document.querySelector('.rank-icon').textContent = rank;
                scoreAdvice.textContent = advice;
                currentScore = score;
                if (score >= 75) playSuccess();
            }
        }
        requestAnimationFrame(tick);
    }

    document.getElementById('btn-calc-score').addEventListener('click', () => {
        playClick();
        animateScore();
        drawScoreHistoryChart();
    });

    // Score history mini chart
    function drawScoreHistoryChart() {
        const canvas = document.getElementById('score-history-chart');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.width = canvas.offsetWidth * window.devicePixelRatio || 300;
        canvas.height = 70 * window.devicePixelRatio;
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        const w = canvas.offsetWidth || 300;
        const h = 70;
        ctx.clearRect(0, 0, w, h);

        const journal = loadJournal();
        const days = 7;
        const scores = [];
        for (let i = days - 1; i >= 0; i--) {
            const d = new Date(); d.setDate(d.getDate() - i);
            const ds = d.toISOString().slice(0, 10);
            const entry = journal.find(e => e.date === ds);
            scores.push(entry ? Math.min(100, 40 + entry.morning / 2 + entry.evening / 5) : 50);
        }

        const stepX = w / (scores.length - 1 || 1);
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, '#8B5CF6'); grad.addColorStop(1, '#10B981');

        ctx.beginPath();
        scores.forEach((s, i) => {
            const x = i * stepX;
            const y = h - (s / 100 * h * 0.85) - 4;
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Dots
        scores.forEach((s, i) => {
            const x = i * stepX; const y = h - (s / 100 * h * 0.85) - 4;
            ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2);
            ctx.fillStyle = '#8B5CF6'; ctx.fill();
        });
    }

    // ==========================================================================
    // 10. PREDICTION CHART
    // ==========================================================================
    let predictionChart = null;

    function runSimulation() {
        const canvas = document.getElementById('consumption-chart');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.offsetWidth || 600;
        const h = 280;
        canvas.width = w * window.devicePixelRatio;
        canvas.height = h * window.devicePixelRatio;
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

        const schedule = document.getElementById('sim-schedule')?.value || 'outing';
        const weather = document.getElementById('sim-weather')?.value || 'normal';
        const health = parseInt(document.getElementById('sim-health')?.value || 90) / 100;

        document.getElementById('health-value-text').textContent = Math.round(health * 100) + '%';

        // Base consumption per hour
        const basePerHour = { office: 4.5, outing: 7.5, travel: 10.5, stay: 2.5 };
        let hourly = basePerHour[schedule] || 7;
        if (weather === 'hot') hourly *= 1.15;
        if (weather === 'cold') hourly *= 1.30;
        hourly /= health;

        // Eco savings
        let ecoPct = 0;
        if (document.getElementById('eco-brightness')?.checked) ecoPct += 0.15;
        if (document.getElementById('eco-bgapp')?.checked)    ecoPct += 0.10;
        if (document.getElementById('eco-gps')?.checked)      ecoPct += 0.20;
        if (document.getElementById('eco-darkmode')?.checked) ecoPct += 0.08;
        if (document.getElementById('eco-wifi')?.checked)     ecoPct += 0.12;
        hourly *= (1 - ecoPct);

        const hours = 12;
        const labels = Array.from({length: hours+1}, (_, i) => `${9+i}:00`);
        const data = [100];
        for (let i = 0; i < hours; i++) data.push(Math.max(0, data[i] - hourly));

        // Draw chart
        const isDark = document.body.classList.contains('dark-theme');
        const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
        const textColor = isDark ? '#A89FC8' : '#4A3B70';

        ctx.clearRect(0, 0, w, h);
        const pad = { top: 20, bottom: 40, left: 45, right: 20 };
        const cw = w - pad.left - pad.right;
        const ch = h - pad.top - pad.bottom;

        // Grid
        ctx.save();
        [0,25,50,75,100].forEach(pct => {
            const y = pad.top + ch - (pct / 100 * ch);
            ctx.strokeStyle = gridColor; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + cw, y); ctx.stroke();
            ctx.fillStyle = textColor; ctx.font = '11px Outfit,sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(pct + '%', pad.left - 6, y + 4);
        });

        // Zone shading
        ctx.fillStyle = 'rgba(239,68,68,0.06)';
        ctx.fillRect(pad.left, pad.top + ch - (15/100*ch), cw, (15/100)*ch);
        ctx.fillStyle = 'rgba(245,158,11,0.06)';
        ctx.fillRect(pad.left, pad.top + ch - (30/100*ch), cw, (15/100)*ch);

        // X-axis labels
        data.forEach((_, i) => {
            const x = pad.left + (i / hours) * cw;
            if (i % 2 === 0) {
                ctx.fillStyle = textColor; ctx.font = '10px Outfit,sans-serif'; ctx.textAlign = 'center';
                ctx.fillText(labels[i], x, h - 8);
            }
        });
        ctx.restore();

        // Gradient fill
        const gradFill = ctx.createLinearGradient(0, pad.top, 0, pad.top + ch);
        gradFill.addColorStop(0, 'rgba(139,92,246,0.3)');
        gradFill.addColorStop(0.5, 'rgba(16,185,129,0.1)');
        gradFill.addColorStop(1, 'rgba(139,92,246,0.01)');

        ctx.beginPath();
        ctx.moveTo(pad.left, pad.top + ch);
        data.forEach((d, i) => {
            const x = pad.left + (i / hours) * cw;
            const y = pad.top + ch - (d / 100 * ch);
            i === 0 ? ctx.lineTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.lineTo(pad.left + cw, pad.top + ch);
        ctx.closePath();
        ctx.fillStyle = gradFill; ctx.fill();

        // Gradient stroke
        const gradLine = ctx.createLinearGradient(pad.left, 0, pad.left + cw, 0);
        gradLine.addColorStop(0, '#8B5CF6');
        gradLine.addColorStop(0.5, '#10B981');
        gradLine.addColorStop(1, '#EF4444');

        ctx.beginPath();
        data.forEach((d, i) => {
            const x = pad.left + (i / hours) * cw;
            const y = pad.top + ch - (d / 100 * ch);
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.strokeStyle = gradLine; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();

        // Dots
        data.forEach((d, i) => {
            const x = pad.left + (i / hours) * cw;
            const y = pad.top + ch - (d / 100 * ch);
            ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fillStyle = d > 30 ? '#10B981' : d > 15 ? '#F59E0B' : '#EF4444';
            ctx.fill();
        });

        // Result text
        const finalPct = Math.round(data[data.length - 1]);
        const emptyHour = data.findIndex(d => d <= 0);
        const result = document.getElementById('prediction-result');
        const ricon = document.getElementById('result-icon');
        const rtitle = document.getElementById('result-title');
        const rdesc = document.getElementById('result-desc');

        if (finalPct > 30) {
            result.style.background = 'rgba(16,185,129,0.08)';
            result.style.borderColor = 'rgba(16,185,129,0.3)';
            ricon.setAttribute('data-lucide', 'check-circle');
            ricon.parentElement.style.background = 'rgba(16,185,129,0.15)';
            rtitle.textContent = `✅ 安全 — 21:00時点で残量 ${finalPct}%`;
            rdesc.textContent = `本日の行動プランに対して十分な充電残量があります。${ecoPct > 0 ? `省エネ対策により約 ${Math.round(ecoPct * 100)}% の消費を削減しています。` : ''}`;
        } else if (finalPct > 0) {
            result.style.background = 'rgba(245,158,11,0.08)';
            result.style.borderColor = 'rgba(245,158,11,0.3)';
            ricon.setAttribute('data-lucide', 'alert-triangle');
            ricon.parentElement.style.background = 'rgba(245,158,11,0.15)';
            rtitle.textContent = `⚠️ 警戒 — 21:00時点で残量 ${finalPct}%`;
            rdesc.textContent = ' 外出中に充電スポットを確認しておくことをお勧めします。省エネ対策でさらに延長できます。';
        } else {
            result.style.background = 'rgba(239,68,68,0.08)';
            result.style.borderColor = 'rgba(239,68,68,0.3)';
            ricon.setAttribute('data-lucide', 'x-circle');
            ricon.parentElement.style.background = 'rgba(239,68,68,0.15)';
            const deadHour = labels[emptyHour] || '不明';
            rtitle.textContent = `🔴 危険 — ${deadHour} 頃に電池切れの予測`;
            rdesc.textContent = '省エネ対策を実施するか、モバイルバッテリーを持参してください。';
            playWarn();
        }
        lucide.createIcons();
    }

    document.getElementById('run-sim-btn').addEventListener('click', () => { playClick(); runSimulation(); });
    ['sim-schedule','sim-weather'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', runSimulation);
    });
    document.getElementById('sim-health').addEventListener('input', runSimulation);
    document.querySelectorAll('.eco-checkbox').forEach(cb => cb.addEventListener('change', runSimulation));

    // ==========================================================================
    // 11. TIMELINE & COST
    // ==========================================================================
    function updateTimelineAndCostUI() {
        updateCostUI();
    }

    document.getElementById('btn-gen-schedule').addEventListener('click', () => {
        playClick();
        const depart = document.getElementById('tl-depart-time').value || '08:00';
        const ret = document.getElementById('tl-return-time').value || '21:00';
        const curBat = parseInt(document.getElementById('tl-current-battery').value) || 45;
        const sched = document.getElementById('tl-schedule').value;

        const deparHr = parseInt(depart.split(':')[0]);
        const bedtime = 23;
        const schedNames = { office: 'オフィスワーク', outing: 'お出かけ', travel: '旅行', stay: '自宅待機' };
        const consume = { office: 45, outing: 65, travel: 90, stay: 20 };
        const dayConsume = consume[sched] || 65;
        const needed = dayConsume;
        const chargeNow = curBat < needed;

        const steps = [];
        const now = new Date();
        const nowHr = now.getHours();

        if (curBat < 30) {
            steps.push({ dot: 'orange', time: '今すぐ', desc: '充電を開始してください！', sub: `残量 ${curBat}% — 危険水域です` });
        }

        const startChargeHr = Math.max(nowHr + 1, bedtime - 2);
        steps.push({
            dot: 'purple',
            time: `${startChargeHr}:00 頃 (就寝前)`,
            desc: '充電開始のタイミング',
            sub: `就寝前に充電器を接続 → 翌朝100%で目覚める`
        });
        steps.push({
            dot: 'emerald',
            time: depart + ' (出発)',
            desc: `${schedNames[sched]}に出発 — 目標: 100% で出発`,
            sub: `充電ケーブルを忘れずに！予定消費: 約 ${dayConsume}%`
        });
        if (dayConsume > 80) {
            steps.push({ dot: 'orange', time: '外出中', desc: 'モバイルバッテリー or 充電スポットを活用', sub: 'ルートナビマップで近くの充電スポットを確認！' });
        }
        steps.push({
            dot: 'emerald',
            time: ret + ' (帰宅)',
            desc: `帰宅後すぐに充電器を接続`,
            sub: `推定残量: 約 ${Math.max(5, 100 - dayConsume)}%`
        });

        const output = document.getElementById('timeline-output');
        const colorMap = { purple: 'var(--purple-400)', emerald: 'var(--emerald-400)', orange: 'var(--orange-500)' };
        output.innerHTML = `<div class="timeline-steps">${steps.map(s => `
            <div class="timeline-step">
                <div class="step-dot ${s.dot}">⚡</div>
                <div class="step-content">
                    <div class="step-time">${s.time}</div>
                    <div class="step-desc">${s.desc}</div>
                    <div class="step-sub">${s.sub}</div>
                </div>
            </div>`).join('')}</div>`;
    });

    function updateCostUI() {
        const phone = parseInt(document.getElementById('cost-phone')?.value || 120000);
        const cycles = parseFloat(document.getElementById('cost-cycles')?.value || 1.5);
        const health = parseInt(document.getElementById('cost-health')?.value || 90) / 100;
        document.getElementById('cost-phone-val').textContent = `¥${phone.toLocaleString()}`;
        document.getElementById('cost-cycles-val').textContent = cycles + '回';
        document.getElementById('cost-health-val').textContent = Math.round(health * 100) + '%';

        const totalCycles = 500 * health;
        const yearsPerBat = totalCycles / (cycles * 365);
        const annualCost = phone * 0.15 / yearsPerBat;
        const savedAnnual = annualCost * 0.3;

        document.getElementById('cost-life').textContent = yearsPerBat.toFixed(1) + ' 年';
        document.getElementById('cost-annual').textContent = `¥${Math.round(annualCost).toLocaleString()}`;
        document.getElementById('cost-save').textContent = `¥${Math.round(savedAnnual).toLocaleString()}`;
    }

    document.getElementById('btn-calc-cost').addEventListener('click', () => { playClick(); updateCostUI(); });
    ['cost-phone','cost-cycles','cost-health'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', updateCostUI);
    });

    // ==========================================================================
    // 12. CHECKLIST
    // ==========================================================================
    function filterChecklist(profileFilter) {
        const items = document.querySelectorAll('.check-item');
        items.forEach(item => {
            const profiles = item.getAttribute('data-profiles').split(',');
            item.classList.toggle('hidden', profileFilter !== 'all' && !profiles.includes(profileFilter));
        });
        updateCheckCount();
    }

    document.querySelectorAll('.pfbtn').forEach(btn => {
        btn.addEventListener('click', () => {
            playClick();
            document.querySelectorAll('.pfbtn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            filterChecklist(btn.getAttribute('data-pfprofile'));
        });
    });

    function updateCheckCount() {
        const visibleItems = document.querySelectorAll('.check-item:not(.hidden)');
        const checkedItems = document.querySelectorAll('.check-item:not(.hidden) .check-input:checked');
        const total = visibleItems.length;
        const checked = checkedItems.length;
        document.getElementById('check-count').textContent = checked;
        document.getElementById('check-total').textContent = total;
        const pct = total > 0 ? (checked / total * 100) : 0;
        document.getElementById('checklist-progress-bar').style.width = pct + '%';
    }

    document.querySelectorAll('.check-input').forEach(cb => {
        cb.addEventListener('change', () => {
            playCheck(cb.checked);
            updateCheckCount();
        });
    });

    document.getElementById('btn-reset-checklist').addEventListener('click', () => {
        playClick();
        document.querySelectorAll('.check-input').forEach(cb => { cb.checked = false; });
        document.getElementById('complete-message').style.display = 'none';
        updateCheckCount();
    });

    document.getElementById('btn-complete-check').addEventListener('click', () => {
        const msg = document.getElementById('complete-message');
        const allChecked = document.querySelectorAll('.check-item:not(.hidden) .check-input:not(:checked)').length === 0;
        if (!allChecked) {
            alert('まだチェックされていない項目があります！全部確認してから出発しましょう。');
            return;
        }
        playSuccess();
        msg.style.display = 'flex';
        confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, colors: ['#8B5CF6','#10B981','#FB923C'] });
        setTimeout(() => confetti({ particleCount: 60, spread: 120, origin: { y: 0.5 }, colors: ['#38BDF8','#8B5CF6'] }), 300);
    });

    updateCheckCount();

    // ==========================================================================
    // 13. SAFETY DIAGNOSIS QUIZ
    // ==========================================================================
    const quizData = [
        { q: '今日の出発前、スマホを充電しましたか？', opts: ['はい、100%です！', '80%程度あります', '50%くらいです', '充電してません'] },
        { q: 'モバイルバッテリーを持ちましたか？', opts: ['はい、フル充電済み', '持っています（充電は不確か）', '持っていない', '普段から持たない'] },
        { q: '今日の外出予定はどのくらいですか？', opts: ['3時間以内の近場', '半日（6時間程度）', '終日（8時間以上）', '旅行で帰宅なし'] },
        { q: '充電スポットがある場所は事前に確認しましたか？', opts: ['はい、確認済み', 'コンビニが近くにある', '特に確認していない', '充電スポットの場所は不明'] },
        { q: '今日のバッテリー消費が多いと思いますか？（地図・動画・カメラ多用など）', opts: ['いいえ、ほぼ普通の使用', 'やや多め', '多い（GPS・動画多用）', 'とても多い（旅行・撮影）'] }
    ];
    const scoreMap = [[0,1,2,3],[0,1,2,3],[0,1,2,4],[0,1,2,3],[0,1,2,4]];
    let quizCurrentStep = -1;

    function startQuiz() {
        quizCurrentStep = 0;
        quizAnswers = [];
        document.getElementById('btn-start-quiz').style.display = 'none';
        document.getElementById('quiz-result').style.display = 'none';
        document.getElementById('quiz-step').style.display = 'block';
        showQuizStep();
    }

    function showQuizStep() {
        document.getElementById('quiz-progress-fill').style.width = (quizCurrentStep / quizData.length * 100) + '%';
        const q = quizData[quizCurrentStep];
        document.getElementById('quiz-question').textContent = `Q${quizCurrentStep + 1}. ${q.q}`;
        const opts = document.getElementById('quiz-options');
        opts.innerHTML = q.opts.map((o, i) => `<button class="quiz-opt" data-idx="${i}">${o}</button>`).join('');
        opts.querySelectorAll('.quiz-opt').forEach(btn => {
            btn.addEventListener('click', () => {
                playCheck(true);
                quizAnswers.push(scoreMap[quizCurrentStep][parseInt(btn.getAttribute('data-idx'))]);
                quizCurrentStep++;
                if (quizCurrentStep < quizData.length) showQuizStep();
                else showQuizResult();
            });
        });
    }

    function showQuizResult() {
        document.getElementById('quiz-progress-fill').style.width = '100%';
        document.getElementById('quiz-step').style.display = 'none';
        const totalRisk = quizAnswers.reduce((a, b) => a + b, 0);
        const maxRisk = 17;
        const riskPct = Math.round((totalRisk / maxRisk) * 100);
        const safeScore = 100 - riskPct;

        let title, desc;
        if (safeScore >= 80) { title = '✅ リスク: 低い'; desc = '素晴らしい準備です！安心してお出かけできます。'; playSuccess(); }
        else if (safeScore >= 60) { title = '⚠️ リスク: 中程度'; desc = '一部準備が不足しています。充電スポットを確認しておくと安心です。'; }
        else if (safeScore >= 40) { title = '🔶 リスク: 高い'; desc = '電池切れのリスクがあります！モバイルバッテリーの持参または充電スポットの確認をお勧めします。'; playWarn(); }
        else { title = '🔴 リスク: 非常に高い'; desc = '今すぐ充電してください！このまま外出すると電池切れの可能性が高いです。'; playWarn(); }

        document.getElementById('quiz-score-text').textContent = safeScore;
        document.getElementById('quiz-result-title').textContent = title;
        document.getElementById('quiz-result-desc').textContent = desc;
        document.getElementById('quiz-result').style.display = 'block';
        document.getElementById('btn-start-quiz').innerHTML = '<i data-lucide="refresh-cw"></i> 再診断する';
        document.getElementById('btn-start-quiz').style.display = 'flex';
        lucide.createIcons();
    }

    document.getElementById('btn-start-quiz').addEventListener('click', () => { playClick(); startQuiz(); });

    // ==========================================================================
    // 14. MAP
    // ==========================================================================
    const mapSpots = [
        { id: 'cafe1',  name: 'スターバックス 渋谷店', type: 'cafe',         icon: '☕', dist: 320,  bat: '-5%',  x: 0.38, y: 0.32 },
        { id: 'conv1',  name: 'セブンイレブン 駅前店', type: 'convenience',  icon: '🏪', dist: 180,  bat: '-3%',  x: 0.55, y: 0.55 },
        { id: 'mall1',  name: 'ショッピングモール',     type: 'mall',         icon: '🏬', dist: 780,  bat: '-12%', x: 0.72, y: 0.28 },
        { id: 'sta1',   name: '渋谷駅 充電コーナー',   type: 'station',      icon: '🚉', dist: 450,  bat: '-7%',  x: 0.25, y: 0.68 },
        { id: 'conv2',  name: 'ファミリーマート',       type: 'convenience',  icon: '🏪', dist: 620,  bat: '-9%',  x: 0.82, y: 0.60 },
    ];
    const spotColors = { cafe: '#FB923C', convenience: '#38BDF8', mall: '#10B981', station: '#F59E0B' };
    const youPos = { x: 0.5, y: 0.5 };

    function initMapCanvas() {
        const canvas = document.getElementById('map-canvas');
        if (!canvas) return;
        const w = canvas.parentElement.clientWidth - 40;
        const h = Math.min(w * 0.55, 320);
        canvas.width = w; canvas.height = h;
        drawMap(canvas, null);
        renderSpotList();
    }

    function drawMap(canvas, activeSpotId) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width; const h = canvas.height;
        const isDark = document.body.classList.contains('dark-theme');
        ctx.clearRect(0, 0, w, h);

        // Background
        ctx.fillStyle = isDark ? '#110E1F' : '#F3F0FF';
        ctx.fillRect(0, 0, w, h);

        // Grid roads
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 8; i++) {
            ctx.beginPath(); ctx.moveTo(i*(w/8), 0); ctx.lineTo(i*(w/8), h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i*(h/8)); ctx.lineTo(w, i*(h/8)); ctx.stroke();
        }

        // Draw route if active spot
        if (activeSpotId) {
            const spot = mapSpots.find(s => s.id === activeSpotId);
            if (spot) {
                const sx = youPos.x * w; const sy = youPos.y * h;
                const tx = spot.x * w; const ty = spot.y * h;
                const grad = ctx.createLinearGradient(sx, sy, tx, ty);
                grad.addColorStop(0, '#8B5CF6'); grad.addColorStop(1, spotColors[spot.type] || '#10B981');
                ctx.beginPath(); ctx.moveTo(sx, sy);
                const cpx = (sx + tx) / 2; const cpy = Math.min(sy, ty) - 40;
                ctx.quadraticCurveTo(cpx, cpy, tx, ty);
                ctx.strokeStyle = grad; ctx.lineWidth = 3; ctx.setLineDash([8, 4]); ctx.stroke();
                ctx.setLineDash([]);
            }
        }

        // Draw spots
        mapSpots.forEach(spot => {
            const x = spot.x * w; const y = spot.y * h;
            const isActive = spot.id === activeSpotId;
            const r = isActive ? 26 : 20;
            ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fillStyle = isActive ? spotColors[spot.type] : isDark ? '#1E1838' : '#E8E0FF';
            ctx.fill();
            ctx.strokeStyle = spotColors[spot.type] || '#8B5CF6';
            ctx.lineWidth = isActive ? 3 : 1.5; ctx.stroke();
            ctx.font = `${isActive ? 18 : 14}px serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = isActive ? 'white' : spotColors[spot.type] || '#8B5CF6';
            ctx.fillText(spot.icon, x, y);
            ctx.font = `bold 9px Outfit,sans-serif`;
            ctx.fillStyle = isDark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)';
            ctx.fillText(spot.dist + 'm', x, y + r + 8);
        });

        // You dot
        const yx = youPos.x * w; const yy = youPos.y * h;
        ctx.beginPath(); ctx.arc(yx, yy, 14, 0, Math.PI * 2);
        ctx.fillStyle = '#8B5CF6'; ctx.fill();
        ctx.strokeStyle = '#A78BFA'; ctx.lineWidth = 3; ctx.stroke();
        ctx.font = '14px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'white'; ctx.fillText('📍', yx, yy);
        ctx.font = 'bold 10px Outfit,sans-serif';
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.7)';
        ctx.fillText('あなた', yx, yy + 22);
    }

    function renderSpotList() {
        const list = document.getElementById('spot-list');
        if (!list) return;
        list.innerHTML = mapSpots.map(s => `
            <div class="spot-item" data-spot-id="${s.id}">
                <span class="spot-icon">${s.icon}</span>
                <div class="spot-info">
                    <div class="spot-name">${s.name}</div>
                    <div class="spot-dist">${s.type === 'cafe' ? 'カフェ' : s.type === 'convenience' ? 'コンビニ' : s.type === 'mall' ? 'モール' : '駅'} • 約${s.dist}m</div>
                </div>
                <span class="spot-battery">${s.bat}</span>
            </div>`).join('');
        list.querySelectorAll('.spot-item').forEach(item => {
            item.addEventListener('click', () => {
                playClick();
                const sid = item.getAttribute('data-spot-id');
                selectedSpotId = selectedSpotId === sid ? null : sid;
                list.querySelectorAll('.spot-item').forEach(i => i.classList.remove('active'));
                if (selectedSpotId) item.classList.add('active');
                const canvas = document.getElementById('map-canvas');
                drawMap(canvas, selectedSpotId);
                updateRouteInfo(selectedSpotId);
            });
        });
    }

    function updateRouteInfo(spotId) {
        const panel = document.getElementById('route-info-panel');
        if (!spotId) { panel.style.display = 'none'; return; }
        const spot = mapSpots.find(s => s.id === spotId);
        if (!spot) return;
        panel.style.display = 'block';
        document.getElementById('route-dest').textContent = spot.name;
        document.getElementById('route-dist').textContent = spot.dist + ' m';
        document.getElementById('route-time').textContent = Math.ceil(spot.dist / 80) + ' 分';
        document.getElementById('route-consume').textContent = spot.bat;
    }

    // ==========================================================================
    // 15. CHARGE JOURNAL (V5 NEW)
    // ==========================================================================
    function loadJournal() { return JSON.parse(localStorage.getItem('v5_journal') || '[]'); }
    function saveJournal(data) { localStorage.setItem('v5_journal', JSON.stringify(data)); }

    // Set today's date
    const journalDate = document.getElementById('journal-date');
    if (journalDate) journalDate.value = new Date().toISOString().slice(0, 10);

    document.getElementById('btn-journal-save').addEventListener('click', () => {
        playJournal();
        const date = document.getElementById('journal-date').value;
        const morning = parseInt(document.getElementById('journal-morning').value) || 85;
        const evening = parseInt(document.getElementById('journal-evening').value) || 23;
        const charges = document.getElementById('journal-charges').value;
        const profile = document.getElementById('journal-profile').value;
        const memo = document.getElementById('journal-memo').value;

        const journal = loadJournal();
        const existIdx = journal.findIndex(e => e.date === date);
        const entry = { date, morning, evening, charges, profile, memo, ts: Date.now() };
        if (existIdx >= 0) journal[existIdx] = entry;
        else journal.push(entry);
        journal.sort((a, b) => a.date.localeCompare(b.date));
        saveJournal(journal);

        renderJournalLog();
        updateJournalStats();
        drawJournalChart();
        showSmartSuggestion();

        confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 }, colors: ['#8B5CF6','#10B981'] });
    });

    function renderJournalLog() {
        const log = document.getElementById('journal-log');
        const journal = loadJournal();
        if (journal.length === 0) {
            log.innerHTML = `<div class="journal-empty"><i data-lucide="book-open"></i><p>まだ記録がありません。<br>左のフォームから記録を追加してください。</p></div>`;
            lucide.createIcons();
            return;
        }
        log.innerHTML = [...journal].reverse().map(e => `
            <div class="journal-entry-log">
                <span class="jel-date">${e.date}</span>
                <span class="jel-profile">${profileEmojis[e.profile] || '📱'}</span>
                <div class="jel-stats">
                    <span>朝: <span class="jel-morning">${e.morning}%</span></span>
                    <span>夜: <span class="jel-evening">${e.evening}%</span></span>
                    <span>充電: ${e.charges}回</span>
                    ${e.memo ? `<span title="${e.memo}">📝</span>` : ''}
                </div>
                <button class="jel-delete" data-date="${e.date}"><i data-lucide="trash-2"></i></button>
            </div>`).join('');
        log.querySelectorAll('.jel-delete').forEach(btn => {
            btn.addEventListener('click', () => {
                playClick();
                const date = btn.getAttribute('data-date');
                const j = loadJournal().filter(e => e.date !== date);
                saveJournal(j);
                renderJournalLog(); updateJournalStats(); drawJournalChart();
            });
        });
        lucide.createIcons();
    }

    function updateJournalStats() {
        const journal = loadJournal();
        if (journal.length === 0) {
            ['jstat-morning','jstat-evening','jstat-consume','jstat-days'].forEach((id, i) => {
                document.getElementById(id).textContent = ['--','--','--','0日'][i];
            }); return;
        }
        const avgM = Math.round(journal.reduce((s,e) => s+e.morning,0)/journal.length);
        const avgE = Math.round(journal.reduce((s,e) => s+e.evening,0)/journal.length);
        const avgC = Math.round(journal.reduce((s,e) => s+(e.morning-e.evening),0)/journal.length);
        document.getElementById('jstat-morning').textContent = avgM + '%';
        document.getElementById('jstat-evening').textContent = avgE + '%';
        document.getElementById('jstat-consume').textContent = avgC + '%';
        document.getElementById('jstat-days').textContent = journal.length + '日';
    }

    function drawJournalChart() {
        const canvas = document.getElementById('journal-chart');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.offsetWidth || 500;
        const h = 180;
        canvas.width = w * window.devicePixelRatio;
        canvas.height = h * window.devicePixelRatio;
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        ctx.clearRect(0, 0, w, h);

        const journal = loadJournal();
        const isDark = document.body.classList.contains('dark-theme');
        const textColor = isDark ? '#A89FC8' : '#4A3B70';
        const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';

        const days = journalView === 'week' ? 7 : 30;
        const labels = [];
        const morningData = [];
        const eveningData = [];

        for (let i = days - 1; i >= 0; i--) {
            const d = new Date(); d.setDate(d.getDate() - i);
            const ds = d.toISOString().slice(0, 10);
            labels.push(ds.slice(5)); // MM-DD
            const entry = journal.find(e => e.date === ds);
            morningData.push(entry ? entry.morning : null);
            eveningData.push(entry ? entry.evening : null);
        }

        const pad = { top: 15, bottom: 30, left: 35, right: 15 };
        const cw = w - pad.left - pad.right;
        const ch = h - pad.top - pad.bottom;

        // Grid
        [0,25,50,75,100].forEach(pct => {
            const y = pad.top + ch - (pct/100*ch);
            ctx.strokeStyle = gridColor; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left+cw, y); ctx.stroke();
            ctx.fillStyle = textColor; ctx.font = '9px Outfit,sans-serif'; ctx.textAlign = 'right';
            ctx.fillText(pct+'%', pad.left-4, y+3);
        });

        // X labels (every N labels)
        const labelStep = Math.ceil(days / 7);
        labels.forEach((lbl, i) => {
            if (i % labelStep === 0) {
                const x = pad.left + (i/(days-1))*cw;
                ctx.fillStyle = textColor; ctx.font = '9px Outfit,sans-serif'; ctx.textAlign = 'center';
                ctx.fillText(lbl, x, h-4);
            }
        });

        function drawLine(data, color) {
            const validPoints = data.map((v,i) => v !== null ? { x: pad.left+(i/(days-1))*cw, y: pad.top+ch-(v/100*ch) } : null);
            ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round';
            let drawing = false;
            validPoints.forEach(pt => {
                if (!pt) { drawing = false; return; }
                if (!drawing) { ctx.moveTo(pt.x, pt.y); drawing = true; }
                else ctx.lineTo(pt.x, pt.y);
            });
            ctx.stroke();
            validPoints.forEach(pt => {
                if (!pt) return;
                ctx.beginPath(); ctx.arc(pt.x, pt.y, 3, 0, Math.PI*2);
                ctx.fillStyle = color; ctx.fill();
            });
        }

        drawLine(morningData, '#10B981');
        drawLine(eveningData, '#8B5CF6');

        // Legend
        ctx.fillStyle = '#10B981'; ctx.fillRect(pad.left, 4, 16, 3);
        ctx.fillStyle = textColor; ctx.font = '9px Outfit,sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('朝の残量', pad.left+20, 9);
        ctx.fillStyle = '#8B5CF6'; ctx.fillRect(pad.left+80, 4, 16, 3);
        ctx.fillText('夜の残量', pad.left+100, 9);
    }

    document.querySelectorAll('.cvs-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            playClick();
            document.querySelectorAll('.cvs-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            journalView = btn.getAttribute('data-view');
            drawJournalChart();
        });
    });

    document.getElementById('btn-clear-journal').addEventListener('click', () => {
        if (!confirm('全ての充電記録を削除しますか？この操作は元に戻せません。')) return;
        saveJournal([]);
        renderJournalLog(); updateJournalStats(); drawJournalChart();
    });

    function showSmartSuggestion() {
        const journal = loadJournal();
        const box = document.getElementById('smart-suggestion');
        const text = document.getElementById('suggestion-text');
        if (journal.length < 3) { box.style.display = 'none'; return; }

        const recent = journal.slice(-7);
        const avgEvening = recent.reduce((s,e) => s+e.evening,0)/recent.length;
        let suggestion = '';

        if (avgEvening < 20) {
            suggestion = `⚠️ 過去${recent.length}日間の平均夜残量が ${Math.round(avgEvening)}% と低めです。\n就寝前21:00に充電リマインダーを設定することをおすすめします。`;
        } else if (avgEvening > 60) {
            suggestion = `✅ 夜の残量に余裕があります！充電頻度を減らし、バッテリーサイクル数を節約しましょう。`;
        } else {
            suggestion = `📊 平均夜残量 ${Math.round(avgEvening)}% — バランスの良い充電習慣です。就寝前の充電を習慣化し続けましょう。`;
        }
        text.textContent = suggestion;
        box.style.display = 'block';
    }

    // ==========================================================================
    // 16. OUTING PROFILE MANAGER (V5 NEW)
    // ==========================================================================
    const defaultProfiles = [
        { id: 'commute', name: '通勤', icon: '🏢', consume: 45, required: 70, color: 'blue',   memo: '毎日の通勤。画面操作少なめ。', builtin: true },
        { id: 'outing',  name: 'お出かけ', icon: '🛍️', consume: 65, required: 80, color: 'orange', memo: 'ショッピングや外食。地図・決済使用あり。', builtin: true },
        { id: 'travel',  name: '旅行',    icon: '✈️', consume: 90, required: 100, color: 'purple', memo: '旅行・観光。GPS・カメラ多用。', builtin: true },
        { id: 'date',    name: 'デート',  icon: '💝', consume: 70, required: 80, color: 'red',    memo: 'お出かけデート。写真撮影多め。', builtin: true },
        { id: 'stay',    name: '自宅',    icon: '🏠', consume: 20, required: 50, color: 'emerald', memo: '自宅待機。充電しやすい。', builtin: true },
    ];

    function loadProfiles() {
        const custom = JSON.parse(localStorage.getItem('v5_profiles') || '[]');
        return [...defaultProfiles, ...custom];
    }
    function saveCustomProfiles(profs) {
        const custom = profs.filter(p => !p.builtin);
        localStorage.setItem('v5_profiles', JSON.stringify(custom));
    }

    const colorBadgeMap = { purple: 'badge-purple', emerald: 'badge-emerald', blue: 'badge-blue', orange: 'badge-orange', red: '#EF4444' };

    function renderProfiles() {
        const grid = document.getElementById('profiles-grid');
        const profiles = loadProfiles();
        grid.innerHTML = profiles.map(p => {
            const badgeClass = p.color === 'red' ? '' : (colorBadgeMap[p.color] || 'badge-purple');
            const badgeStyle = p.color === 'red' ? 'style="background:rgba(239,68,68,0.12);color:#EF4444;border:1px solid rgba(239,68,68,0.3);border-radius:999px;padding:.15rem .6rem;font-size:.72rem;font-weight:700;"' : '';
            return `
            <div class="profile-card ${currentProfile === p.id ? 'active-profile' : ''}" data-profile-id="${p.id}">
                <div class="pc-active-indicator"></div>
                <div class="pc-icon">${p.icon}</div>
                <div class="pc-name">${p.name}</div>
                <div class="pc-consume">推定消費: ${p.consume}%/日</div>
                <div class="pc-badge ${badgeClass}" ${badgeStyle}>必要充電: ${p.required}%</div>
                <div class="pc-actions">
                    <button class="pc-btn pc-select" data-id="${p.id}">選択</button>
                    ${!p.builtin ? `<button class="pc-btn pc-edit" data-id="${p.id}">編集</button>` : ''}
                    ${!p.builtin ? `<button class="pc-btn pc-delete" data-id="${p.id}" style="color:var(--color-danger);">削除</button>` : ''}
                </div>
                ${p.memo ? `<p style="font-size:.7rem;color:var(--text-muted);margin-top:.5rem;">${p.memo}</p>` : ''}
            </div>`;
        }).join('');

        grid.querySelectorAll('.pc-select').forEach(btn => {
            btn.addEventListener('click', () => { playClick(); setProfile(btn.getAttribute('data-id')); renderProfiles(); });
        });
        grid.querySelectorAll('.pc-edit').forEach(btn => {
            btn.addEventListener('click', () => { playClick(); openProfileEditor(btn.getAttribute('data-id')); });
        });
        grid.querySelectorAll('.pc-delete').forEach(btn => {
            btn.addEventListener('click', () => {
                playClick();
                const id = btn.getAttribute('data-id');
                if (!confirm(`「${id}」プロファイルを削除しますか？`)) return;
                const profiles = loadProfiles().filter(p => p.id !== id || p.builtin);
                saveCustomProfiles(profiles);
                renderProfiles();
            });
        });
    }

    function openProfileEditor(profileId) {
        editingProfileId = profileId;
        const profiles = loadProfiles();
        const p = profiles.find(pr => pr.id === profileId);
        const panel = document.getElementById('profile-editor-panel');
        document.getElementById('profile-editor-title').innerHTML = '<i data-lucide="edit"></i> ' + (p ? 'プロファイル編集' : '新しいプロファイルを追加');
        if (p) {
            document.getElementById('pe-name').value = p.name;
            document.getElementById('pe-icon').value = p.icon;
            document.getElementById('pe-consume').value = p.consume;
            document.getElementById('pe-required').value = p.required;
            document.getElementById('pe-memo').value = p.memo || '';
            document.querySelectorAll('.color-pick').forEach(cp => cp.classList.toggle('selected', cp.getAttribute('data-color') === p.color));
        } else {
            document.getElementById('pe-name').value = '';
            document.getElementById('pe-icon').value = '📱';
            document.getElementById('pe-consume').value = 60;
            document.getElementById('pe-required').value = 80;
            document.getElementById('pe-memo').value = '';
        }
        panel.style.display = 'block';
        lucide.createIcons();
        panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    document.querySelectorAll('.color-pick').forEach(cp => {
        cp.addEventListener('click', () => {
            document.querySelectorAll('.color-pick').forEach(c => c.classList.remove('selected'));
            cp.classList.add('selected');
        });
    });

    document.getElementById('btn-profile-save').addEventListener('click', () => {
        playClick();
        const name = document.getElementById('pe-name').value.trim();
        const icon = document.getElementById('pe-icon').value.trim() || '📱';
        const consume = parseInt(document.getElementById('pe-consume').value) || 60;
        const required = parseInt(document.getElementById('pe-required').value) || 80;
        const memo = document.getElementById('pe-memo').value.trim();
        const color = document.querySelector('.color-pick.selected')?.getAttribute('data-color') || 'purple';
        if (!name) { alert('プロファイル名を入力してください。'); return; }

        const profiles = loadProfiles();
        const existIdx = profiles.findIndex(p => p.id === editingProfileId && !p.builtin);
        const newId = editingProfileId || name.toLowerCase().replace(/\s/g,'_') + '_' + Date.now();
        const entry = { id: newId, name, icon, consume, required, color, memo, builtin: false };
        if (existIdx >= 0) profiles[existIdx] = entry;
        else profiles.push(entry);
        saveCustomProfiles(profiles);
        renderProfiles();
        document.getElementById('profile-editor-panel').style.display = 'none';
        editingProfileId = null;
        playSuccess();
    });

    document.getElementById('btn-profile-cancel').addEventListener('click', () => {
        playClick();
        document.getElementById('profile-editor-panel').style.display = 'none';
        editingProfileId = null;
    });

    document.getElementById('btn-add-profile').addEventListener('click', () => {
        playClick();
        editingProfileId = null;
        openProfileEditor(null);
    });

    // ==========================================================================
    // 17. INITIALIZATION
    // ==========================================================================
    setProfile('commute');
    updateCostUI();
    renderJournalLog();
    updateJournalStats();
    renderProfiles();
    updateCheckCount();

    // Init score ring starting position
    document.getElementById('score-ring').style.strokeDashoffset = 314;

    // Lazy init predict chart
    const predObserver = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) { runSimulation(); predObserver.disconnect(); }
    }, { threshold: 0.1 });
    const predCanvas = document.getElementById('consumption-chart');
    if (predCanvas) predObserver.observe(predCanvas);

    // Window resize
    window.addEventListener('resize', () => {
        if (document.getElementById('map-canvas')?.parentElement) initMapCanvas();
        drawScoreHistoryChart();
    });

    console.log('🔋 AnshinCharge V5 — エンジン起動完了！');
});
