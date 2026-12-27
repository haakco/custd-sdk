// \0rolldown/runtime.js
var e = (e, t) => () => (t || (e((t = { exports: {} }).exports, t, t.exports), e = null), t.exports), t = 1e3, n = 5e3, r = 40, i = 50, a = 1e3;
function o() {
	let e = s(), t = typeof document < "u" && document.visibilityState === "hidden", n = {
		lcp: void 0,
		fcp: void 0
	}, i = {
		value: 0,
		session: 0,
		first: 0,
		last: 0
	}, a = /* @__PURE__ */ new Map(), o = [], d = (t, n, r = {}) => {
		if (!e.includes(t)) return;
		let i = new PerformanceObserver((e) => n(e.getEntries()));
		i.observe({
			type: t,
			buffered: !0,
			...r
		}), o.push(i);
	};
	return d("largest-contentful-paint", (e) => {
		let t = e[e.length - 1];
		t && (n.lcp = t.startTime);
	}), d("paint", (e) => {
		let t = e.find((e) => e.name === "first-contentful-paint");
		t && (n.fcp = t.startTime);
	}), d("layout-shift", (e) => ee(i, e)), d("event", (e) => c(a, e), { durationThreshold: r }), d("first-input", (e) => c(a, e)), {
		snapshot: () => {
			let r = {};
			return u(r, "lcp", t ? void 0 : n.lcp), u(r, "fcp", t ? void 0 : n.fcp), u(r, "inp", te(a)), u(r, "ttfb", l()), e.includes("layout-shift") && Number.isFinite(i.value) && i.value >= 0 && (r.cls = Math.round(i.value * 1e4) / 1e4), r;
		},
		stop: () => {
			for (let e of o.splice(0, o.length)) e.disconnect();
		}
	};
}
function s() {
	return typeof PerformanceObserver > "u" ? [] : PerformanceObserver.supportedEntryTypes ?? [];
}
function ee(e, r) {
	for (let i of r) i.hadRecentInput || (e.session > 0 && i.startTime - e.last < t && i.startTime - e.first < n ? e.session += i.value : (e.session = i.value, e.first = i.startTime), e.last = i.startTime, e.value = Math.max(e.value, e.session));
}
function c(e, t) {
	for (let n of t) {
		let t = n.interactionId ?? 0;
		t === 0 || !e.has(t) && e.size >= a || e.set(t, Math.max(e.get(t) ?? 0, n.duration));
	}
}
function te(e) {
	if (e.size === 0) return;
	let t = [...e.values()].sort((e, t) => t - e);
	return t[Math.min(Math.floor(e.size / i), t.length - 1)];
}
function l() {
	if (typeof performance > "u" || typeof performance.getEntriesByType != "function") return;
	let e = performance.getEntriesByType("navigation")[0];
	if (e) return e.responseStart - Math.max(e.activationStart ?? 0, 0);
}
function u(e, t, n) {
	n !== void 0 && Number.isFinite(n) && n >= 0 && (e[t] = Math.round(n));
}
// src/handwritten-lists.ts
var d = ["allowedOrigins"];
// src/request.ts
function ne(e, t) {
	let n = { answer: e };
	for (let e of t) {
		let t = e.replace(/\[\]/g, ".[]").split(".").filter(Boolean);
		f(n, e === "[]" ? ["answer"] : ["answer", ...t]);
	}
	return n.answer;
}
function f(e, [t = "", ...n]) {
	if (typeof e != "object" || !e) return;
	if (t === "[]" || t === "{}") {
		for (let t of Object.values(e)) f(t, n);
		return;
	}
	let r = e, i = t.replace("{}", "");
	n.length > 0 ? f(r[i], n) : r[i] === null && (r[i] = i === t ? [] : {});
}
(/* @__PURE__ */ e(((e, t) => {
	t.exports = {};
})))();
var re = [
	"localhost",
	"127.0.0.1",
	"[::1]",
	"host.docker.internal"
];
function ie(e) {
	return re.includes(e);
}
new Set(Object.values({
	windowError: "auto.browser.global_handlers.onerror",
	unhandledRejection: "auto.browser.global_handlers.onunhandledrejection"
})), new Uint32Array([
	0x428a2f98,
	0x71374491,
	0xb5c0fbcf,
	0xe9b5dba5,
	961987163,
	0x59f111f1,
	0x923f82a4,
	0xab1c5ed5,
	0xd807aa98,
	310598401,
	607225278,
	0x550c7dc3,
	0x72be5d74,
	0x80deb1fe,
	0x9bdc06a7,
	0xc19bf174,
	0xe49b69c1,
	0xefbe4786,
	0xfc19dc6,
	604807628,
	770255983,
	0x4a7484aa,
	0x5cb0a9dc,
	0x76f988da,
	0x983e5152,
	0xa831c66d,
	0xb00327c8,
	0xbf597fc7,
	0xc6e00bf3,
	0xd5a79147,
	0x6ca6351,
	338241895,
	666307205,
	773529912,
	0x4d2c6dfc,
	0x53380d13,
	0x650a7354,
	0x766a0abb,
	0x81c2c92e,
	0x92722c85,
	0xa2bfe8a1,
	0xa81a664b,
	0xc24b8b70,
	0xc76c51a3,
	0xd192e819,
	0xd6990624,
	0xf40e3585,
	275423344,
	430227734,
	506948616,
	659060556,
	883997877,
	958139571,
	0x4ed8aa4a,
	0x5b9cca4f,
	0x682e6ff3,
	0x748f82ee,
	0x78a5636f,
	0x84c87814,
	0x8cc70208,
	0x90befffa,
	0xa4506ceb,
	0xbef9a3f7,
	0xc67178f2
]), new TextEncoder();
// src/index.ts
var ae = class {
	constructor() {
		this.events = [];
	}
	load() {
		return [...this.events];
	}
	save(e) {
		this.events = [...e];
	}
	clear() {
		this.events = [];
	}
}, p = class {
	constructor(e = "custd_event_queue") {
		this.key = e;
	}
	load() {
		if (typeof localStorage > "u") return [];
		let e = localStorage.getItem(this.key);
		if (!e) return [];
		try {
			let t = JSON.parse(e);
			if (Array.isArray(t)) return t;
		} catch {
			return [];
		}
		return [];
	}
	save(e) {
		typeof localStorage < "u" && localStorage.setItem(this.key, JSON.stringify(e));
	}
	clear() {
		typeof localStorage < "u" && localStorage.removeItem(this.key);
	}
}, m = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/, h = "custd.environment", g = /^[a-z][a-z0-9-]{0,31}$/;
function oe(e) {
	if (e !== "") {
		if (e !== e.trim() || !g.test(e)) throw Error(`custd: environment ${JSON.stringify(e)} must be lowercase letters, digits and hyphens, at most 32 characters`);
		if (e === "unclassified") throw Error("custd: environment \"unclassified\" is reserved");
	}
}
function se(e, t) {
	let n = e.environment || t || "";
	n !== "" && (e.labels = { ...e.labels ?? {} }, e.labels["custd.environment"] === void 0 && (e.labels[h] = n));
}
function ce(e) {
	if ("resolvedLabels" in e || "vocabularyFingerprint" in e) throw Error("custd: server-owned label fields are not accepted");
	if (e.labels === void 0) return;
	if (e.labels === null || typeof e.labels != "object" || Array.isArray(e.labels)) throw Error("custd: labels must be an object of strings");
	let t = Object.entries(e.labels);
	if (t.length > 16) throw Error("custd: labels may contain at most 16 entries");
	for (let [e, n] of t) {
		if (!m.test(e) || _(e) > 64 || e.startsWith("custd.")) throw Error(`custd: labels.${e} has an invalid key`);
		if (typeof n != "string" || n === "" || n !== n.trim() || _(n) > 128) throw Error(`custd: labels.${e} has an invalid value`);
	}
}
function _(e) {
	return new TextEncoder().encode(e).length;
}
function le(e) {
	let t = [];
	if (e.eventUuid || t.push("eventUuid"), e.eventTypeSlug || t.push("eventTypeSlug"), e.schemaVersion || t.push("schemaVersion"), e.timestamp || t.push("timestamp"), e.context || t.push("context"), e.payload || t.push("payload"), e.payload?.siteUuid || t.push("payload.siteUuid"), e.context?.device?.type || t.push("context.device.type"), t.length > 0) throw Error(`custd: missing required browser fields: ${t.join(", ")}`);
	oe(e.environment ?? ""), ce(e);
}
function ue(e, t = {}) {
	return t.mode === "browser-cookieless" ? {
		...e,
		eventUuid: e.eventUuid || b(),
		sessionId: e.sessionId ?? "",
		anonymousId: e.anonymousId ?? ""
	} : {
		...e,
		eventUuid: e.eventUuid || b(),
		sessionId: e.sessionId || b(),
		anonymousId: e.anonymousId || b()
	};
}
var v = class extends Error {};
function de(e) {
	return {
		maxAttempts: e?.maxAttempts ?? 3,
		baseDelayMs: e?.baseDelayMs ?? 200,
		maxDelayMs: e?.maxDelayMs ?? 2e3,
		jitter: e?.jitter ?? .2,
		retryOnStatuses: e?.retryOnStatuses ?? [
			408,
			429,
			500,
			502,
			503,
			504
		]
	};
}
async function y(e, t) {
	let n = 0;
	for (;;) {
		n++;
		try {
			return await t();
		} catch (t) {
			if (!(t instanceof v || t instanceof TypeError) || n >= e.maxAttempts) throw t;
			await pe(fe(e, n));
		}
	}
}
function fe(e, t) {
	let n = e.baseDelayMs * 2 ** (t - 1), r = Math.min(n, e.maxDelayMs), i = r * e.jitter * (Math.random() * 2 - 1);
	return Math.max(0, r + i);
}
function pe(e) {
	return new Promise((t) => setTimeout(t, e));
}
function b() {
	return typeof crypto < "u" && typeof crypto.randomUUID == "function" ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (e) => (Number(e) ^ Math.random() * 16 >> Number(e) / 4).toString(16));
}
// src/browser-tracker.ts
var x = "1.0.0", S = "page-view", C = "web-vitals", w = "ai-assistant", T = /* @__PURE__ */ new Map([
	["chatgpt.com", "chatgpt"],
	["chat.openai.com", "chatgpt"],
	["perplexity.ai", "perplexity"],
	["claude.ai", "claude"],
	["gemini.google.com", "gemini"],
	["bard.google.com", "gemini"],
	["copilot.microsoft.com", "copilot"],
	["chat.deepseek.com", "deepseek"],
	["chat.mistral.ai", "mistral"],
	["grok.com", "grok"],
	["meta.ai", "meta-ai"],
	["you.com", "you"],
	["phind.com", "phind"]
]), E = /^[0-9]+\.[0-9]+\.[0-9]+$/u, D = 1e3, O = "[redacted]", k = /^[A-Za-z][A-Za-z0-9._~-]{0,63}$/u, A = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu, j = /^[A-Za-z0-9_-]{24,}$/u, M = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u, N = [
	["utm_source", "utmSource"],
	["utm_medium", "utmMedium"],
	["utm_campaign", "utmCampaign"],
	["utm_term", "utmTerm"],
	["utm_content", "utmContent"]
], P = 100, F = /^[A-Za-z0-9._~:{}*[\]-]*$/u, I = 1024, L = 200, R = /* @__PURE__ */ new Set([
	408,
	429,
	500,
	502,
	503,
	504
]);
function z(e) {
	return new B(e);
}
var B = class {
	constructor(e) {
		this.queue = [], this.installedSpaTracking = !1, this.lastTrackedPath = null, this.referrerClassified = !1, this.webVitals = null, this.originalPushState = null, this.originalReplaceState = null, this.onlineHandler = () => this.detach("flush", () => this.flush()), this.pagehideHandler = () => {
			this.enqueueWebVitals(), this.flushWithKeepalive();
		}, this.visibilityHandler = () => {
			document.visibilityState === "hidden" && this.enqueueWebVitals() && this.flushWithKeepalive();
		}, this.popstateHandler = () => this.detachPathChange(() => this.trackPageView()), this.config = e, this.baseUrl = e.baseUrl.replace(/\/$/, ""), this.schemaVersion = X(e.schemaVersion), this.pageViewSchemaVersion = e.pageViewSchemaVersion === void 0 ? this.schemaVersion : X(e.pageViewSchemaVersion), this.labels = { ...e.labels ?? {} }, this.queueStorage = e.queueStorage ?? Me(e.siteUuid, e.persistentQueue === !0), this.retry = de(e.retry), this.maxQueueSize = e.maxQueueSize ?? 1e3, this.queue = this.queueStorage.load(), this.trimQueue(), this.consent = e.consent === "required" ? "denied" : "granted", this.trackingDisabled() && this.clearStoredState(), $(this.baseUrl, "baseUrl"), Ee(e), window.addEventListener("online", this.onlineHandler), window.addEventListener("pagehide", this.pagehideHandler), e.webVitals === !0 && (this.webVitalsPath = this.pageContext().path, this.webVitals = o(), window.addEventListener("visibilitychange", this.visibilityHandler));
	}
	async track(e, t = {}) {
		if (this.trackingDisabled()) return;
		let n = this.buildEvent(e, t);
		(this.config.batchSize ?? 0) > 1 ? (this.enqueue(n), this.queue.length >= (this.config.batchSize ?? 0) && await this.flush()) : await this.sendEvent(n);
	}
	trackPageView() {
		this.lastTrackedPath = window.location.pathname;
		let e = this.trackingDisabled() ? {} : this.landingReferral();
		return this.track("page-view", {
			...xe(new URL(window.location.href).searchParams),
			...e
		});
	}
	installSpaTracking() {
		this.installedSpaTracking || (this.installedSpaTracking = !0, this.originalPushState = window.history.pushState, this.originalReplaceState = window.history.replaceState, window.history.pushState = this.wrapHistoryMethod(this.originalPushState), window.history.replaceState = this.wrapHistoryMethod(this.originalReplaceState), window.addEventListener("popstate", this.popstateHandler), this.config.trackInitialPageView !== !1 && this.detach("page-view", () => this.trackPageView()));
	}
	setConsent(e) {
		this.consent = e, e === "denied" && this.clearStoredState();
	}
	async flush() {
		if (this.trackingDisabled()) {
			this.clearStoredState();
			return;
		}
		if (this.queue.length === 0 || !Re()) return;
		let e = this.queue.splice(0, this.queue.length), t;
		try {
			t = await this.sendBatch(e);
		} catch (t) {
			throw this.queue.unshift(...e), this.trimQueue(), this.queueStorage.save(this.queue), t;
		}
		if (this.applyBatchOutcome("flush", t), t.retryable.length > 0) throw new q(t.retryableStatus ?? 503);
	}
	close() {
		window.removeEventListener("online", this.onlineHandler), window.removeEventListener("pagehide", this.pagehideHandler), window.removeEventListener("popstate", this.popstateHandler), window.removeEventListener("visibilitychange", this.visibilityHandler), this.webVitals?.stop(), this.webVitals = null, this.originalPushState && (window.history.pushState = this.originalPushState), this.originalReplaceState && (window.history.replaceState = this.originalReplaceState), this.installedSpaTracking = !1, this.originalPushState = null, this.originalReplaceState = null;
	}
	wrapHistoryMethod(e) {
		return ((...t) => {
			let n = window.location.pathname, r = e.apply(window.history, t);
			return window.location.pathname !== n && this.detach("page-view", () => this.trackPageView()), r;
		});
	}
	trackingDisabled() {
		return !!(this.consent !== "granted" || Le());
	}
	enqueue(e) {
		this.queue.push(e), this.trimQueue(), this.queueStorage.save(this.queue);
	}
	trimQueue() {
		this.queue.length > this.maxQueueSize && (this.queue = this.queue.slice(this.queue.length - this.maxQueueSize));
	}
	clearStoredState() {
		this.queue = [], this.queueStorage.clear(), typeof localStorage < "u" && (localStorage.removeItem(V(this.config.siteUuid)), localStorage.removeItem(me(this.config.siteUuid))), typeof sessionStorage < "u" && sessionStorage.removeItem(H(this.config.siteUuid));
	}
	buildEvent(e, t) {
		let n = this.identityFields(), r = this.pageContext(), i = {
			eventTypeSlug: e,
			schemaVersion: e === S ? this.pageViewSchemaVersion : this.schemaVersion,
			timestamp: (/* @__PURE__ */ new Date()).toISOString(),
			...n,
			context: _e(r),
			payload: {
				siteUuid: this.config.siteUuid,
				...e === S && r.path !== void 0 ? { path: r.path } : {},
				...t
			}
		};
		Object.keys(this.labels).length > 0 && (i.labels = { ...this.labels });
		let a = ue(i, { mode: this.config.identityMode === "extended" ? "producer" : "browser-cookieless" });
		return le(a), se(a, this.config.environment), a;
	}
	landingReferral() {
		if (this.referrerClassified) return {};
		this.referrerClassified = !0;
		let e = be(document.referrer);
		return e ? {
			referrerClass: w,
			aiAssistant: e
		} : {};
	}
	enqueueWebVitals() {
		let e = this.webVitals;
		if (!e || this.trackingDisabled()) return !1;
		this.webVitals = null, e.stop();
		let t = e.snapshot();
		if (Object.keys(t).length === 0) return !1;
		let n = this.webVitalsPath === void 0 ? {} : { path: this.webVitalsPath };
		try {
			this.enqueue(this.buildEvent(C, {
				...n,
				...t
			}));
		} catch {
			return !1;
		}
		return !0;
	}
	identityFields() {
		return this.config.identityMode === "extended" ? {
			anonymousId: Q(V(this.config.siteUuid), localStorage),
			sessionId: Q(H(this.config.siteUuid), sessionStorage)
		} : {
			anonymousId: "",
			sessionId: ""
		};
	}
	async sendEvent(e) {
		await y(this.retry, async () => {
			G(await fetch(`${this.baseUrl}/api/v1/collect/events`, {
				method: "POST",
				headers: W(this.config.writeKey),
				body: JSON.stringify(e),
				credentials: "omit"
			}));
		});
	}
	async sendBatch(e, t = !1) {
		return Te(e, await y(this.retry, async () => {
			let n = await fetch(`${this.baseUrl}/api/v1/collect/events/batch`, {
				method: "POST",
				headers: W(this.config.writeKey),
				body: JSON.stringify({ events: e }),
				credentials: "omit",
				keepalive: t
			});
			return G(n), we(n, e.length);
		}));
	}
	applyBatchOutcome(e, t) {
		t.retryable.length > 0 && (this.queue.unshift(...t.retryable), this.trimQueue()), this.queueStorage.save(this.queue), t.rejected.length > 0 && this.notifyFailure({
			source: e,
			rejectedEvents: t.rejected.length
		});
	}
	pageContext() {
		let e = {
			path: Se(window.location.pathname),
			title: document.title
		}, t = this.config.pageContext;
		if (!t) return e;
		let n;
		try {
			n = t(e);
		} catch {
			return {};
		}
		return ve(n, e.path);
	}
	detach(e, t) {
		t().catch((t) => this.notifyFailure({
			source: e,
			status: Y(t)
		}));
	}
	detachPathChange(e) {
		window.location.pathname !== this.lastTrackedPath && this.detach("page-view", e);
	}
	notifyFailure(e) {
		let t = this.config.onFailure;
		if (t) try {
			Promise.resolve(t(e)).catch(() => void 0);
		} catch {}
	}
	flushWithKeepalive() {
		if (this.trackingDisabled()) {
			this.clearStoredState();
			return;
		}
		if (this.queue.length === 0) return;
		let e = this.queue.splice(0, this.queue.length);
		this.sendBatch(e, !0).then((e) => {
			this.applyBatchOutcome("flush", e), e.retryable.length > 0 && this.notifyFailure({
				source: "flush",
				status: e.retryableStatus ?? 503
			});
		}, (t) => {
			this.queue.unshift(...e), this.trimQueue(), this.queueStorage.save(this.queue), this.notifyFailure({
				source: "flush",
				status: Y(t)
			});
		});
	}
};
function V(e) {
	return `custd:${e}:anonymous_id`;
}
function H(e) {
	return `custd:${e}:session_id`;
}
function me(e) {
	return `custd:${e}:event_queue`;
}
async function he(e) {
	let t = e ?? Ne(), n = De();
	try {
		let e = t.dataset.siteUuid, r = t.dataset.writeKey;
		if (!e || !r) throw Error("custd: browser script requires data-site-uuid and data-write-key");
		let i = t.dataset.baseUrl ?? new URL(t.src).origin;
		$(i, "baseUrl");
		let a = await ge(i, e), o = z({
			baseUrl: i,
			siteUuid: e,
			writeKey: r,
			identityMode: a.identityMode,
			allowedOrigins: a.allowedOrigins,
			pageViewSchemaVersion: Ve(a.pageViewSchemaVersion),
			batchSize: Number(t.dataset.batchSize || Ie(a)),
			consent: Pe(t, a),
			persistentQueue: t.dataset.persistentQueue === "true",
			webVitals: t.dataset.webVitals === "true"
		});
		return window.custd = {
			track: (e, t) => o.track(e, t),
			trackPageView: () => o.trackPageView(),
			setConsent: (e) => o.setConsent(e)
		}, await ke(o, n), o;
	} catch (e) {
		throw Ae(n, e), je(e), e;
	}
}
async function ge(e, t, n = (e, t) => globalThis.fetch(e, t)) {
	let r = `/api/v1/sites/${encodeURIComponent(t)}/config`, i = await n(`${e.replace(/\/$/, "")}${r}`, { credentials: "omit" });
	if (!i.ok) throw Error(`custd: site config request failed with status ${i.status}`);
	return ne(await i.json(), d);
}
function _e(e) {
	let t = {
		device: { type: ze() },
		locale: navigator.language,
		timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
	};
	return (e.path !== void 0 || e.title !== void 0) && (t.page = e), t;
}
function ve(e, t) {
	let n = {};
	typeof e?.path == "string" && (n.path = U(e.path) ? e.path : t);
	let r = ye(e?.title);
	return r !== void 0 && (n.title = r), n;
}
function U(e) {
	return e.length === 0 || e.length > I || !e.startsWith("/") || e.startsWith("//") ? !1 : e.split("/").every((e) => F.test(e));
}
function ye(e) {
	if (typeof e != "string") return;
	let t = e.replace(/[\p{Cc}]/gu, "").trim();
	return t === "" ? void 0 : t.slice(0, L);
}
function be(e) {
	if (!e) return;
	let t;
	try {
		t = new URL(e).hostname.toLowerCase();
	} catch {
		return;
	}
	return T.get(t.replace(/^www\./u, ""));
}
function xe(e) {
	let t = e.get("ref") ?? "";
	if (e.get("source") === "powered-by" && M.test(t)) return {
		utmSource: t,
		utmMedium: "powered-by"
	};
	let n = {};
	for (let [t, r] of N) {
		let i = e.get(t)?.toLowerCase().split(/\p{White_Space}+/u).filter(Boolean).join("_");
		i && [...i].length <= P && !/\p{Cc}/u.test(i) && (n[r] = i);
	}
	return n;
}
function Se(e) {
	return (e.startsWith("/") ? e : `/${e}`).split("/").map(Ce).join("/") || "/";
}
function Ce(e) {
	if (e === "") return "";
	let t;
	try {
		t = decodeURIComponent(e);
	} catch {
		return O;
	}
	return !k.test(t) || A.test(t) || /^\d+$/u.test(t) || j.test(t) ? O : t;
}
function W(e) {
	return {
		"Content-Type": "application/json",
		Authorization: `Bearer ${e}`
	};
}
function G(e) {
	if (!e.ok) throw R.has(e.status) ? new q(e.status) : new K(e.status);
}
var K = class extends Error {
	constructor(e) {
		super(`custd: collector request failed with status ${e}`), this.status = e;
	}
}, q = class extends v {
	constructor(e) {
		super(`custd: retryable collector status ${e}`), this.status = e;
	}
}, J = class extends v {
	constructor() {
		super("custd: collector response did not match the batch contract");
	}
};
function Y(e) {
	if (e instanceof q || e instanceof K) return e.status;
}
async function we(e, t) {
	let n;
	try {
		n = await e.json();
	} catch {
		throw new J();
	}
	let r = typeof n == "object" && n ? n.results : void 0;
	if (!Array.isArray(r) || r.length !== t) throw new J();
	return r.map((e) => {
		let t = typeof e == "object" && e ? e : {};
		if (typeof t.success != "boolean" || typeof t.status != "number") throw new J();
		return {
			success: t.success,
			status: t.status
		};
	});
}
function Te(e, t) {
	let n = {
		rejected: [],
		retryable: []
	};
	return t.forEach((t, r) => {
		t.success || (R.has(t.status) ? (n.retryable.push(e[r]), n.retryableStatus ??= t.status) : n.rejected.push(e[r]));
	}), n;
}
function X(e) {
	if (e === void 0) return x;
	if (!E.test(e)) throw Error(`custd: schemaVersion ${JSON.stringify(e)} must be a dotted numeric version such as "1.0.0"`);
	return e;
}
function Ee(e) {
	let t = e.allowedOrigins ?? [];
	if (t.length === 0) throw Error("custd: site config must include allowed origins for this site");
	if (!t.includes(window.location.origin)) throw Error("custd: origin is not allowed for this site");
}
function De() {
	let e = {
		calls: [],
		promises: []
	};
	return window.custd = {
		track: (t, n) => Z(e, {
			type: "track",
			eventTypeSlug: t,
			payload: n
		}),
		trackPageView: () => Z(e, { type: "trackPageView" }),
		setConsent: (t) => {
			Oe(e, {
				type: "setConsent",
				state: t
			});
		}
	}, e;
}
function Z(e, t) {
	return e.calls.length >= D ? Promise.reject(/* @__PURE__ */ Error("custd: queued global call limit exceeded")) : new Promise((n, r) => {
		e.calls.push(t), e.promises.push({
			resolve: n,
			reject: r
		});
	});
}
function Oe(e, t) {
	e.calls.length >= D || e.calls.push(t);
}
async function ke(e, t) {
	for (let n of t.calls) {
		let r = n.type === "setConsent" ? void 0 : t.promises.shift();
		try {
			n.type === "track" ? await e.track(n.eventTypeSlug, n.payload) : n.type === "trackPageView" ? await e.trackPageView() : e.setConsent(n.state), r?.resolve();
		} catch (e) {
			r?.reject(e);
		}
	}
}
function Ae(e, t) {
	for (let n of e.promises.splice(0, e.promises.length)) n.reject(t);
}
function je(e) {
	window.custd = {
		track: () => Promise.reject(e),
		trackPageView: () => Promise.reject(e),
		setConsent: () => {
			throw e;
		}
	};
}
function Q(e, t) {
	let n = t.getItem(e);
	if (n) return n;
	let r = Be();
	return t.setItem(e, r), r;
}
function Me(e, t) {
	return !t || typeof localStorage > "u" ? new ae() : new p(`custd:${e}:event_queue`);
}
function Ne() {
	let e = document.currentScript;
	if (!e) throw Error("custd: browser script could not find document.currentScript");
	return e;
}
function Pe(e, t) {
	return e.dataset.consent === "granted" ? "granted" : Fe(t);
}
function Fe(e) {
	return e.identityMode === "extended" ? "required" : void 0;
}
function Ie(e) {
	return e.identityMode === "extended" ? 25 : 1;
}
function Le() {
	let e = navigator.doNotTrack;
	return e === "1" || e === "yes";
}
function Re() {
	return typeof navigator.onLine != "boolean" || navigator.onLine;
}
function ze() {
	return /Mobi|Android/i.test(navigator.userAgent) ? "mobile" : "desktop";
}
function $(e, t) {
	let n = new URL(e);
	if (n.protocol !== "https:" && !(n.protocol === "http:" && ie(n.hostname))) throw Error(`custd: ${t} must use https unless it targets localhost`);
}
function Be() {
	return typeof crypto < "u" && typeof crypto.randomUUID == "function" ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (e) => (Number(e) ^ Math.random() * 16 >> Number(e) / 4).toString(16));
}
function Ve(e) {
	return typeof e == "string" && E.test(e) ? e : void 0;
}
he(Array.from(document.scripts).find((e) => e.src === import.meta.url)).then((e) => e.installSpaTracking()).catch(() => void 0);
