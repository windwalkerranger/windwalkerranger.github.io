// These are public project settings, intended to ship with the browser game.
(function () {
    const url = "https://gtdpxlxjpbhsjappnpbq.supabase.co";
    const publishableKey = "sb_publishable_AXoI8vzII26vapPHRBPMFA_A6dXRIN0";
    const sessionKey = "modecs.supabaseSession";
    let session = null;
    try { session = JSON.parse(localStorage.getItem(sessionKey)); } catch (_) {}
    if (!session?.access_token || !session?.refresh_token || !session?.user?.id) session = null;
    let authTask = null;
    let rows = [];
    const pageSize = 10;
    let currentPage = 0;
    const difficulties = ["hard", "normal", "easy"];
    const metrics = ["score", "time", "kills"];
    const orders = ["score.desc,survived_seconds.desc,enemies_killed.desc,player_name.asc",
        "survived_seconds.desc,score.desc,enemies_killed.desc,player_name.asc",
        "enemies_killed.desc,score.desc,survived_seconds.desc,player_name.asc"];
    let currentDifficulty = 0;
    let currentMetric = 0;
    let hasNext = false;
    let loadNumber = 0;
    let status = 0; // Idle, Loading, Ready, Unavailable, SetupRequired (see leaderboard.odin).
    let submissionStatus = 0; // Idle, Saving, Saved, Failed, SetupRequired.
    let runNumber = 0;
    let reportRun = null;
    const pendingReports = new Set();

    function newReportRun() {
        const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() :
            "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
                const n = Math.floor(Math.random() * 16);
                return (c === "x" ? n : (n & 3) | 8).toString(16);
            });
        return { id, sequence: 0, pending: null, task: null, closed: false };
    }

    function flushReport(state) {
        if (state.task) return state.task;
        let failed = false;
        state.task = (async function () {
            while (state.pending) {
                const payload = state.pending;
                state.pending = null;
                try {
                    let player = await getSession();
                    const options = { method: "POST", body: JSON.stringify(payload), keepalive: true };
                    try { await request("/rest/v1/rpc/record_game_run", options, player.access_token); }
                    catch (error) {
                        if (error.status !== 401) throw error;
                        player = await getSession(true);
                        await request("/rest/v1/rpc/record_game_run", options, player.access_token);
                    }
                } catch (_) {
                    // A newer checkpoint or final result takes priority over a failed old one.
                    if (state.pending) continue;
                    state.pending = payload;
                    failed = true;
                    break;
                }
            }
            return !failed;
        })().finally(() => {
            state.task = null;
            if (!state.pending) pendingReports.delete(state);
            else if (!failed) flushReport(state);
        });
        return state.task;
    }

    function recordReport(snapshot) {
        if (!snapshot || !validName(snapshot.player_name) || !["normal", "hard", "easy"].includes(snapshot.difficulty) ||
            !["playing", "died", "victory", "quit"].includes(snapshot.status) || snapshot.world < 1 || snapshot.wave < 1) {
            return Promise.resolve(false);
        }
        if (!reportRun) reportRun = newReportRun();
        if (reportRun.closed) return Promise.resolve(false);
        const copy = JSON.parse(JSON.stringify(snapshot));
        reportRun.pending = { p_run_id: reportRun.id, p_sequence: ++reportRun.sequence, p_snapshot: copy };
        reportRun.closed = snapshot.status !== "playing";
        pendingReports.add(reportRun);
        return flushReport(reportRun);
    }

    window.addEventListener?.("online", () => { for (const state of pendingReports) flushReport(state); });

    async function request(path, options = {}, accessToken) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const headers = { apikey: publishableKey, "Content-Type": "application/json" };
            if (accessToken) headers.Authorization = "Bearer " + accessToken;
            const response = await fetch(url + path, { ...options, headers, signal: controller.signal });
            const text = await response.text();
            let data = null;
            try { data = text ? JSON.parse(text) : null; } catch (_) {}
            if (!response.ok) {
                const error = new Error(data?.message || data?.msg || "Leaderboard request failed");
                error.status = response.status;
                error.code = data?.code || data?.error_code;
                throw error;
            }
            return data;
        } finally { clearTimeout(timeout); }
    }

    function rememberSession(data) {
        if (!data?.access_token || !data?.refresh_token || !data?.user?.id) throw new Error("Invalid player session");
        session = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: data.expires_at || Math.floor(Date.now() / 1000) + data.expires_in,
            user: { id: data.user.id }
        };
        try { localStorage.setItem(sessionKey, JSON.stringify(session)); } catch (_) {}
        return session;
    }

    async function getSession(forceRefresh = false) {
        if (!forceRefresh && session?.expires_at > Date.now() / 1000 + 60) return session;
        if (!authTask) {
            authTask = (async function () {
                if (session?.refresh_token) {
                    try {
                        return rememberSession(await request("/auth/v1/token?grant_type=refresh_token", {
                            method: "POST", body: JSON.stringify({ refresh_token: session.refresh_token })
                        }));
                    } catch (error) {
                        // Network failures keep the identity so a later attempt can refresh it.
                        if (error.status !== 400 && error.status !== 401) throw error;
                        session = null;
                        try { localStorage.removeItem(sessionKey); } catch (_) {}
                    }
                }
                return rememberSession(await request("/auth/v1/signup", {
                    method: "POST", body: JSON.stringify({ data: {} })
                }));
            })();
        }
        try { return await authTask; }
        finally { authTask = null; }
    }

    function needsSetup(error) {
        return error.code === "anonymous_provider_disabled" || error.code === "PGRST205" ||
            error.code === "PGRST202" || error.code === "42501" || error.status === 401;
    }

    function validName(name) {
        return typeof name === "string" && name.length >= 1 && name.length <= 20 &&
            name === name.trim() && /^[A-Za-z0-9 _-]+$/.test(name);
    }

    async function load(page = currentPage, difficulty = currentDifficulty, metric = currentMetric) {
        const thisLoad = ++loadNumber;
        currentPage = Number.isSafeInteger(page) && page >= 0 ? page : 0;
        currentDifficulty = Number.isInteger(difficulty) && difficulties[difficulty] ? difficulty : 0;
        currentMetric = Number.isInteger(metric) && metrics[metric] ? metric : 0;
        status = 1;
        rows = [];
        hasNext = false;
        const query = "/rest/v1/leaderboard_entries?select=player_name,score,survived_seconds,enemies_killed&difficulty=eq." +
            difficulties[currentDifficulty] + "&metric=eq." + metrics[currentMetric] + "&order=" + orders[currentMetric] +
            "&limit=" + (pageSize + 1) + "&offset=";
        try {
            let result = await request(query + currentPage * pageSize);
            if (thisLoad !== loadNumber) return;
            if (!Array.isArray(result)) throw new Error("Invalid leaderboard response");
            // A page can disappear if scores are removed while someone is browsing.
            if (currentPage > 0 && result.length === 0) {
                currentPage = 0;
                result = await request(query + "0");
                if (thisLoad !== loadNumber) return;
                if (!Array.isArray(result)) throw new Error("Invalid leaderboard response");
            }
            // Fetch one extra row to detect the last page without a separate count query.
            hasNext = result.length > pageSize;
            rows = result.filter(row => validName(row.player_name) && Number.isInteger(row.score) && row.score >= 0 &&
                Number.isInteger(row.survived_seconds) && row.survived_seconds >= 0 &&
                Number.isInteger(row.enemies_killed) && row.enemies_killed >= 0).slice(0, pageSize);
            status = 2;
        } catch (error) {
            if (thisLoad === loadNumber) status = needsSetup(error) ? 4 : 3;
        }
    }

    async function submit(name, score, seconds, kills = 0, difficulty = 0) {
        const thisRun = runNumber;
        submissionStatus = 1;
        try {
            if (!validName(name) || !Number.isInteger(score) || score < 0 || !Number.isInteger(seconds) || seconds < 0 ||
                !Number.isInteger(kills) || kills < 0 || !Number.isInteger(difficulty) || !difficulties[difficulty]) {
                throw new Error("Invalid run result");
            }
            const body = JSON.stringify({ p_player_name: name, p_score: score, p_survived_seconds: seconds,
                p_enemies_killed: kills, p_difficulty: difficulties[difficulty] });
            let player = await getSession();
            try {
                await request("/rest/v1/rpc/submit_run_result", { method: "POST", body }, player.access_token);
            } catch (error) {
                if (error.status !== 401) throw error;
                player = await getSession(true);
                await request("/rest/v1/rpc/submit_run_result", { method: "POST", body }, player.access_token);
            }
            if (thisRun === runNumber) submissionStatus = 2;
            return true;
        } catch (error) {
            if (thisRun === runNumber) submissionStatus = needsSetup(error) ? 4 : 3;
            return false;
        }
    }

    window.modecsLeaderboard = {
        load, submit, recordReport,
        beginRun() {
            runNumber++; submissionStatus = 0;
            for (const state of pendingReports) flushReport(state);
            reportRun = newReportRun();
        },
        get rows() { return rows; },
        get page() { return currentPage; },
        get hasNext() { return hasNext; },
        get status() { return status; },
        get submissionStatus() { return submissionStatus; }
    };
})();
