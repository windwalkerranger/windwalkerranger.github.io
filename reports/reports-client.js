export const PAGE_SIZE = 25;
const SESSION_KEY = "modecs.reportAdminSession";

export class ReportsClient {
    constructor({ url, key, fetch: fetcher = globalThis.fetch, storage = globalThis.sessionStorage, now = () => Date.now() }) {
        this.url = url; this.key = key; this.fetcher = fetcher.bind(globalThis); this.storage = storage; this.now = now;
        this.session = null; this.refreshTask = null; this.generation = 0;
        try { this.session = JSON.parse(storage?.getItem(SESSION_KEY)); } catch (_) {}
        if (!this.session?.access_token || !this.session?.refresh_token) this.clearSession();
    }
    clearSession() { this.session = null; this.refreshTask = null; this.generation++; try { this.storage?.removeItem(SESSION_KEY); } catch (_) {} }
    remember(data, generation = this.generation) {
        if (generation !== this.generation) throw new Error("The sign-in session has ended.");
        if (!data?.access_token || !data?.refresh_token || !data?.user?.id) throw new Error("The sign-in response was incomplete.");
        this.session = { access_token: data.access_token, refresh_token: data.refresh_token,
            expires_at: data.expires_at || Math.floor(this.now() / 1000) + data.expires_in,
            user: { id: data.user.id, email: data.user.email || "Report administrator" } };
        try { this.storage?.setItem(SESSION_KEY, JSON.stringify(this.session)); } catch (_) {}
        return this.session;
    }
    async request(path, options = {}, token) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const headers = { apikey: this.key, "Content-Type": "application/json", ...options.headers };
            if (token) headers.Authorization = "Bearer " + token;
            const response = await this.fetcher(this.url + path, { ...options, headers, cache: "no-store", signal: controller.signal });
            const text = await response.text();
            let data = null;
            try { data = text ? JSON.parse(text) : null; } catch (_) {}
            if (!response.ok) {
                const error = new Error(response.status === 401 ? "Please sign in again." : (data?.message || data?.msg || "The request could not be completed."));
                error.status = response.status;
                throw error;
            }
            return { data, response };
        } finally { clearTimeout(timeout); }
    }
    async getSession(force = false) {
        if (!this.session) throw new Error("Please sign in to view run reports.");
        if (!force && this.session.expires_at > this.now() / 1000 + 60) return this.session;
        if (!this.refreshTask) {
            const generation = this.generation;
            this.refreshTask = (async () => {
                try {
                    const { data } = await this.request("/auth/v1/token?grant_type=refresh_token", {
                        method: "POST", body: JSON.stringify({ refresh_token: this.session.refresh_token })
                    });
                    return this.remember(data,generation);
                } catch (error) {
                    if (generation === this.generation && (error.status === 400 || error.status === 401)) this.clearSession();
                    throw error;
                }
            })();
        }
        const task = this.refreshTask;
        try { return await task; } finally { if(this.refreshTask === task) this.refreshTask = null; }
    }
    async authenticatedRequest(path, options = {}) {
        let session = await this.getSession();
        try { return await this.request(path, options, session.access_token); }
        catch (error) {
            if (error.status !== 401) throw error;
            session = await this.getSession(true);
            return this.request(path, options, session.access_token);
        }
    }
    async isAdmin() {
        const { data } = await this.authenticatedRequest("/rest/v1/rpc/is_run_report_admin", { method: "POST", body: "{}" });
        return data === true;
    }
    async signIn(email, password) {
        const generation = ++this.generation;
        const { data } = await this.request("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: email.trim(), password }) });
        this.remember(data,generation);
        if (!await this.isAdmin()) {
            this.clearSession();
            throw new Error("This account does not have report access. Its User UID must be authorized in Supabase.");
        }
        if(generation !== this.generation) throw new Error("The sign-in session has ended.");
        return this.session;
    }
    async restore() {
        if (!this.session) return false;
        if (!await this.isAdmin()) { this.clearSession(); return false; }
        return true;
    }
    async signOut() {
        const token = this.session?.access_token;
        this.clearSession();
        if (token) { try { await this.request("/auth/v1/logout", { method: "POST" }, token); } catch (_) {} }
    }
    async listRuns(filters = {}, page = 0) {
        page = Number.isSafeInteger(page) && page >= 0 ? page : 0;
        const query = new URLSearchParams({ select: "*", order: "started_at.desc,id.desc", limit: String(PAGE_SIZE + 1), offset: String(page * PAGE_SIZE) });
        if (["hard", "normal", "easy"].includes(filters.difficulty)) query.set("difficulty", "eq." + filters.difficulty);
        if (["1", "2", "3"].includes(String(filters.world))) query.set("world", "eq." + filters.world);
        if (/^[1-9][0-9]{0,3}$/.test(String(filters.wave || ""))) query.set("wave", "eq." + filters.wave);
        if (filters.version?.trim()) query.set("game_version", "eq." + filters.version.trim());
        if (filters.playerId) query.set("user_id", "eq." + filters.playerId);
        else if (filters.name?.trim()) query.set("player_name", "ilike.*" + filters.name.trim() + "*");
        if (["playing", "died", "victory", "quit"].includes(filters.status)) query.set("status", "eq." + filters.status);
        if (filters.status === "unfinished") {
            query.set("status", "eq.playing");
            query.set("updated_at", "lt." + new Date(this.now() - 120000).toISOString());
        }
        if (filters.from) query.append("started_at", "gte." + new Date(filters.from + "T00:00:00").toISOString());
        if (filters.to) {
            const end = new Date(filters.to + "T00:00:00"); end.setDate(end.getDate() + 1);
            query.append("started_at", "lt." + end.toISOString());
        }
        const { data, response } = await this.authenticatedRequest("/rest/v1/game_runs?" + query, { headers: { Prefer: "count=exact" } });
        if (!Array.isArray(data)) throw new Error("The reports response was incomplete.");
        if (page > 0 && data.length === 0) return this.listRuns(filters, 0);
        const range = response.headers?.get("content-range")?.split("/").at(-1);
        return { rows: data.slice(0, PAGE_SIZE), hasNext: data.length > PAGE_SIZE, page,
            total: range && range !== "*" ? Number(range) : null };
    }
}

export function reportStatus(run, now = Date.now()) {
    if (run.status === "playing" && now - new Date(run.updated_at).getTime() > 120000) return "Unfinished";
    return { playing: "In progress", died: "Died", victory: "Victory", quit: "Quit" }[run.status] || "Unknown";
}
export function duration(seconds) {
    seconds = Math.max(0, Math.floor(Number(seconds) || 0));
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
export function humanize(value) { return String(value || "Unknown").replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase()); }
