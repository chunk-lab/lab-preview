(() => {
  // core/store.js
  var PREFIX = "cs:";
  function createStore(space) {
    const p = PREFIX + space + ":";
    return {
      get(k) {
        try {
          const v = localStorage.getItem(p + k);
          return v == null ? null : JSON.parse(v);
        } catch (e) {
          return null;
        }
      },
      set(k, v) {
        try {
          localStorage.setItem(p + k, JSON.stringify(v));
        } catch (e) {
        }
      },
      remove(k) {
        try {
          localStorage.removeItem(p + k);
        } catch (e) {
        }
      },
      keys() {
        const out = [];
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k.startsWith(p)) out.push(k.slice(p.length));
          }
        } catch (e) {
        }
        return out;
      }
    };
  }

  // core/settings.js
  var DEFAULTS = { bgm: 0.5, sfx: 0.8, voice: true, rate: 1 };
  function createSettings(defaultTheme) {
    const st = createStore("core");
    const v = Object.assign({}, DEFAULTS, { theme: defaultTheme || "chic" }, st.get("settings") || {});
    const apply = () => {
      try {
        document.documentElement.dataset.theme = v.theme;
        if (v.theme === "cute" && !document.getElementById("cs-cutefont")) {
          const l = document.createElement("link");
          l.id = "cs-cutefont";
          l.rel = "stylesheet";
          l.href = "https://fonts.googleapis.com/css2?family=Mochiy+Pop+One&family=Zen+Maru+Gothic:wght@500;700;900&display=swap";
          document.head.appendChild(l);
        }
      } catch (e) {
      }
    };
    apply();
    const subs = /* @__PURE__ */ new Set();
    return {
      get: (k) => v[k],
      all: () => Object.assign({}, v),
      set(k, val) {
        v[k] = val;
        st.set("settings", v);
        if (k === "theme") apply();
        subs.forEach((f) => {
          try {
            f(k, val, v);
          } catch (e) {
          }
        });
      },
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      }
    };
  }

  // core/speech.js
  function createSpeech(settings, notice = () => {
  }) {
    let active = null, lastNotice = -Infinity, canceledAt = -Infinity;
    const synth = () => globalThis.speechSynthesis;
    function pick2(ja) {
      try {
        const list = synth().getVoices().filter((v) => (ja ? /^ja/i : /^en/i).test(v.lang));
        const local = list.filter((v) => v.localService);
        const pool = local.length ? local : list;
        return pool.find((v) => v.default) || pool.find((v) => /[-_]US/i.test(v.lang)) || pool[0] || null;
      } catch {
        return null;
      }
    }
    function stop() {
      const old = active;
      active = null;
      if (old) {
        clearTimeout(old.timer);
      }
      try {
        const s = synth();
        if (old?.utterance || s?.speaking || s?.pending) {
          s?.cancel();
          canceledAt = performance.now();
        }
      } catch {
      }
      if (old?.opt.onerror) old.opt.onerror("canceled");
    }
    function speak(text, opt = {}) {
      const manual = opt.manual || opt.practice;
      if (!manual && settings.get("voice") === false || !String(text ?? "").trim()) {
        if (opt.onend) setTimeout(opt.onend, 0);
        return;
      }
      stop();
      const job = active = { opt, utterance: null, timer: null };
      const ja = opt.lang === "ja" || opt.lang === "ja-JP";
      const rate = Math.min(2, Math.max(0.5, (Number(opt.rate) || 1) * (Number(settings.get("rate")) || 1)));
      function finish(error) {
        if (active !== job) return;
        active = null;
        clearTimeout(job.timer);
        job.utterance = null;
        if (error && opt.onerror) {
          opt.onerror(error);
          return;
        }
        if (error && performance.now() - lastNotice > 6e3) {
          lastNotice = performance.now();
          notice(error === "not-allowed" ? "\u753B\u9762\u3092\u30BF\u30C3\u30D7\u3057\u3066\u3001\u3082\u3046\u4E00\u5EA6\u518D\u751F\u3057\u3066\u304F\u3060\u3055\u3044" : (ja ? "\u65E5\u672C\u8A9E" : "\u82F1\u8A9E") + "\u3092\u518D\u751F\u3067\u304D\u307E\u305B\u3093\u3002\u7AEF\u672B\u306E\u97F3\u58F0\u8AAD\u307F\u4E0A\u3052\u8A2D\u5B9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002");
        }
        if (error) {
          if (opt.onend) setTimeout(opt.onend, 0);
        } else opt.onend?.();
      }
      function play(retry) {
        if (active !== job) return;
        let u, started = false;
        const current = () => active === job && job.utterance === u;
        const fail = (reason) => {
          if (!current()) return;
          clearTimeout(job.timer);
          job.utterance = null;
          if (reason === "timeout") {
            try {
              synth().cancel();
            } catch {
            }
          }
          if (!retry && !started && reason !== "not-allowed") {
            job.timer = setTimeout(() => play(true), 120);
          } else finish(reason || "failed");
        };
        try {
          const s = synth();
          if (!s || !globalThis.SpeechSynthesisUtterance) {
            finish("unavailable");
            return;
          }
          if (s.paused) s.resume();
          u = job.utterance = new SpeechSynthesisUtterance(String(text));
          const v = retry ? pick2(ja) : null;
          u.lang = v?.lang || (ja ? "ja-JP" : "en-US");
          if (v) u.voice = v;
          u.volume = 1;
          u.rate = rate;
          u.onstart = () => {
            if (!current() || started) return;
            started = true;
            clearTimeout(job.timer);
            job.timer = setTimeout(() => fail("timeout"), 8e3 + String(text).length * 350 / rate);
            opt.onstart?.();
          };
          u.onerror = (e) => fail(e.error);
          u.onend = () => {
            if (current()) {
              if (started) finish();
              else fail("no-start");
            }
          };
          job.timer = setTimeout(() => fail("timeout"), 4e3);
          s.speak(u);
        } catch {
          if (u) fail("failed");
          else finish("unavailable");
        }
      }
      const pause = 60 - (performance.now() - canceledAt);
      if (pause > 0) job.timer = setTimeout(() => play(false), pause);
      else play(false);
    }
    return { speak, stop, get voice() {
      return pick2(false);
    } };
  }

  // core/sound.js
  function createSound(settings) {
    let ac = null, sfx = null, bgm = null;
    const ensure = () => {
      if (!ac) {
        try {
          ac = new (window.AudioContext || window.webkitAudioContext)();
          sfx = ac.createGain();
          bgm = ac.createGain();
          sfx.connect(ac.destination);
          bgm.connect(ac.destination);
          apply();
        } catch (e) {
          ac = null;
        }
      }
      if (ac && ac.state === "suspended") ac.resume();
      return ac;
    };
    const apply = () => {
      if (!ac) return;
      sfx.gain.value = settings.get("sfx");
      bgm.gain.value = settings.get("bgm");
    };
    settings.onChange(apply);
    return {
      ctx: ensure,
      get sfxBus() {
        ensure();
        return sfx;
      },
      get bgmBus() {
        ensure();
        return bgm;
      },
      /* かんたんな効果音：beep(高さHz, 長さ秒, 波形) */
      beep(f = 660, d = 0.08, type = "triangle", vol = 0.15) {
        const c = ensure();
        if (!c) return;
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
        o.type = type;
        o.frequency.value = f;
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(1e-3, t + d);
        o.connect(g);
        g.connect(sfx);
        o.start(t);
        o.stop(t + d + 0.02);
      }
    };
  }

  // core/rights.js
  function createRights(grants = []) {
    const st = createStore("core");
    const owned = /* @__PURE__ */ new Set([...st.get("rights") || [], ...grants]);
    const subs = /* @__PURE__ */ new Set();
    const has = (id) => owned.has(id) || id.startsWith("game:") && owned.has("sub:all");
    return {
      has,
      list: () => [...owned],
      grant(id) {
        if (owned.has(id)) return;
        owned.add(id);
        st.set("rights", [...owned].filter((x) => !grants.includes(x)));
        subs.forEach((f) => f(id));
      },
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      }
    };
  }

  // core/events.js
  function createEvents() {
    const st = createStore("core");
    const stats = st.get("stats") || { first: null, last: null, count: {} };
    const subs = /* @__PURE__ */ new Set();
    return {
      report(game, name, data = {}) {
        const now = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), key4 = game + ":" + name;
        stats.first = stats.first || now;
        stats.last = now;
        stats.count[key4] = (stats.count[key4] || 0) + 1;
        st.set("stats", stats);
        subs.forEach((f) => {
          try {
            f(game, name, data);
          } catch (e) {
          }
        });
      },
      stats: () => JSON.parse(JSON.stringify(stats)),
      on(f) {
        subs.add(f);
        return () => subs.delete(f);
      }
    };
  }

  // core/profile.js
  function createProfile(events, base2, getLog = () => null) {
    const st = createStore("core");
    const p = Object.assign({ name: "", avatar: "default" }, st.get("profile") || {});
    return {
      get name() {
        return p.name;
      },
      setName(n) {
        p.name = String(n).slice(0, 12);
        st.set("profile", p);
      },
      avatarURL() {
        return base2 + "core/avatar/" + p.avatar + ".svg";
      },
      status() {
        const s = events.stats(), c = s.count, plays = Object.keys(c).filter((k) => k.endsWith(":open")).reduce((a, k) => a + c[k], 0);
        const lg = getLog(), T = lg ? lg.totalSummary() : null, h = (x) => {
          const m = Math.round(x / 60);
          return m >= 60 ? Math.floor(m / 60) + "\u6642\u9593" + m % 60 + "\u5206" : m + "\u5206";
        };
        return [...T ? [{ label: "\u52C9\u5F37\u3057\u305F\u6642\u9593(\u5408\u8A08)", value: h(T.by.study) }, { label: "\u904A\u3093\u3060\u6642\u9593(\u5408\u8A08)", value: h(T.by.tv + T.by.sport) }, { label: "\u8857\u3067\u307E\u3063\u305F\u308A(\u5408\u8A08)", value: h(T.by.relax) }] : [], { label: "\u904A\u3093\u3060\u56DE\u6570", value: plays + "\u56DE" }, { label: "\u306F\u3058\u3081\u305F\u65E5", value: s.first || "\u2014" }, { label: "\u6700\u5F8C\u306B\u904A\u3093\u3060\u65E5", value: s.last || "\u2014" }];
      }
    };
  }

  // core/ui.js
  function scrollHint(el) {
    if (!el || !el.parentElement) return;
    const p = el.parentElement;
    if (getComputedStyle(p).position === "static") p.style.position = "relative";
    const mk = (c, t) => {
      const d = document.createElement("div");
      d.className = "cs-sh " + c;
      d.textContent = t;
      p.appendChild(d);
      return d;
    };
    const up = mk("up", "\u25B2"), dn = mk("dn", "\u25BC");
    const upd = () => {
      if (!el.isConnected) {
        window.removeEventListener("resize", upd);
        return;
      }
      const t = el.scrollTop, rest = el.scrollHeight - el.clientHeight - t, x = el.offsetLeft, w = el.offsetWidth;
      up.style.cssText = `left:${x}px;width:${w}px;top:${el.offsetTop}px`;
      dn.style.cssText = `left:${x}px;width:${w}px;top:${el.offsetTop + el.offsetHeight - 34}px`;
      up.classList.toggle("on", t > 8);
      dn.classList.toggle("on", rest > 8);
    };
    el.addEventListener("scroll", upd, { passive: true });
    window.addEventListener("resize", upd);
    try {
      new ResizeObserver(upd).observe(el);
      new MutationObserver(upd).observe(el, { childList: true, subtree: true });
    } catch (e) {
    }
    setTimeout(upd, 0);
    setTimeout(upd, 350);
  }
  function createUI(core2) {
    const root = document.createElement("div");
    root.className = "cs-ui";
    document.body.appendChild(root);
    const esc12 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const sheet = (html, bind, onClose) => {
      const ov = document.createElement("div");
      ov.className = "cs-ov";
      ov.innerHTML = '<div class="cs-sheet" role="dialog">' + html + '<button class="cs-btn cs-close">\u3068\u3058\u308B</button></div>';
      const fx = document.createElement("button");
      fx.className = "cs-fx";
      fx.setAttribute("aria-label", "\u3068\u3058\u308B");
      fx.textContent = "\u2715";
      ov.appendChild(fx);
      root.appendChild(ov);
      const close = () => {
        if (ov.isConnected) {
          ov.remove();
          onClose?.();
        }
      };
      fx.onclick = close;
      scrollHint(ov.querySelector(".cs-sheet"));
      ov.addEventListener("click", (e) => {
        if (e.target === ov) close();
      });
      ov.querySelector(".cs-close").onclick = close;
      bind && bind(ov, close);
      return close;
    };
    const toast = (t) => {
      const d = document.createElement("div");
      d.className = "cs-toast";
      d.textContent = t;
      root.appendChild(d);
      setTimeout(() => d.remove(), 2200);
    };
    const settings = (onExit) => {
      const s = core2.settings, row2 = (k, label, min, max, step) => `<label class="cs-row"><span>${label}</span><input type="range" id="cs-${k}" min="${min}" max="${max}" step="${step}" value="${s.get(k)}"></label>`;
      sheet(`<h3>\u8A2D\u5B9A</h3>${row2("bgm", "BGM", 0, 1, 0.05)}${row2("sfx", "\u52B9\u679C\u97F3", 0, 1, 0.05)}
      ${core2.playOpening ? '<button class="cs-btn" id="cs-opening">\u25B6 \u30AA\u30FC\u30D7\u30CB\u30F3\u30B0\u3092\u898B\u308B</button>' : ""}
      <label class="cs-row"><span>\u898B\u305F\u76EE</span><select id="cs-theme"><option value="cute" ${s.get("theme") === "cute" ? "selected" : ""}>\u304B\u308F\u3044\u3044</option><option value="chic" ${s.get("theme") === "chic" ? "selected" : ""}>\u30B7\u30C3\u30AF</option></select></label>
      <label class="cs-row"><span>\u82F1\u8A9E\u306E\u8AAD\u307F\u4E0A\u3052</span><input type="checkbox" id="cs-voice" ${s.get("voice") ? "checked" : ""}></label>
      ${row2("rate", "\u8AAD\u307F\u4E0A\u3052\u306E\u901F\u3055", 0.7, 1.3, 0.05)}<button class="cs-btn" id="cs-try">\u8AAD\u307F\u4E0A\u3052\u3092\u8A66\u3059</button><button class="cs-btn" id="cs-aloud">\u{1F4D6} \u5358\u8A9E\u306E\u8AAD\u307F\u4E0A\u3052(\u306A\u306B\u3092\u8AAD\u3080\u304B\u30FB\u5411\u304D\u30FB\u56DE\u6570)</button>
      ${core2.ai ? `<label class="cs-row"><span>AI(\u81EA\u5206\u306E\u30AD\u30FC)</span><select id="cs-aip">${Object.entries({ gemini: "Gemini", openai: "ChatGPT", claude: "Claude" }).map(([k, n]) => `<option value="${k}" ${core2.ai.state.provider === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="cs-row cs-col"><span>AI\u306E\u30AD\u30FC${core2.ai.ready ? "(\u5165\u3063\u3066\u3044\u307E\u3059)" : ""}</span><input id="cs-aik" type="password" autocomplete="off" placeholder="${core2.ai.ready ? "\u5909\u3048\u308B\u3068\u304D\u3060\u3051\u5165\u308C\u308B" : "\u30AD\u30FC\u3092\u8CBC\u308B(3D\u306E\u753A\u3068\u540C\u3058\u30AD\u30FC)"}"></label>
      <p class="cs-note">\u30AD\u30FC\u306F\u3053\u306E\u7AEF\u672B\u306B\u3060\u3051\u4FDD\u5B58\u3057\u307E\u3059\u3002\u4F4F\u4EBA\u3068\u306E\u4F1A\u8A71\u30FB\u300C\u81EA\u7136\u306A\u6587\u304B\u300D\u306E\u5224\u5B9A\u30FB\u4F8B\u6587\u3065\u304F\u308A\u306B\u4F7F\u3044\u307E\u3059\u3002</p>` : ""}
      ${core2.admin && core2.admin.on() ? '<button class="cs-btn" id="cs-admin">\u904B\u55B6</button>' : ""}
      <p class="cs-note" style="text-align:center;opacity:.6">\u7248 ${(() => {
        const b = window.__APP__ && window.__APP__.build, t = b ? parseInt(b, 36) : NaN;
        if (!isFinite(t)) return "-";
        const d = new Date(t + 9 * 36e5).toISOString();
        return d.slice(5, 10) + " " + d.slice(11, 16);
      })()}${window.__APP__ && window.__APP__.rev ? " \u30FB " + window.__APP__.rev : ""}</p>`, (ov, close) => {
        ["bgm", "sfx", "rate"].forEach((k) => ov.querySelector("#cs-" + k).oninput = (e) => s.set(k, +e.target.value));
        const opening = ov.querySelector("#cs-opening");
        if (opening) opening.onclick = () => {
          close();
          core2.playOpening();
        };
        ov.querySelector("#cs-theme").onchange = (e) => s.set("theme", e.target.value);
        ov.querySelector("#cs-voice").onchange = (e) => s.set("voice", e.target.checked);
        ov.querySelector("#cs-try").onclick = () => core2.speech.speak("Hello! Let\u2019s read English in chunks.");
        ov.querySelector("#cs-aloud").onclick = () => {
          close();
          core2.aloud && core2.aloud.open();
        };
        const aip = ov.querySelector("#cs-aip"), aik = ov.querySelector("#cs-aik");
        if (aip) aip.onchange = (e) => core2.ai.configure({ provider: e.target.value });
        if (aik) aik.onchange = (e) => {
          if (e.target.value.trim()) {
            core2.ai.configure({ key: e.target.value });
            e.target.value = "";
            toast("AI\u306E\u30AD\u30FC\u3092\u5165\u308C\u307E\u3057\u305F");
          }
        };
        const ad = ov.querySelector("#cs-admin");
        if (ad) ad.onclick = () => {
          close();
          core2.admin.open();
        };
      }, typeof onExit === "function" ? onExit : void 0);
    };
    const profile = () => {
      const p = core2.profile;
      sheet(`<h3>\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB</h3><div class="cs-prof"><img src="${p.avatarURL()}" alt="\u30A2\u30D0\u30BF\u30FC"><div>
      <label class="cs-row cs-col"><span>\u306A\u307E\u3048</span><input id="cs-name" maxlength="12" placeholder="\u306A\u307E\u3048\u3092\u5165\u308C\u3066\u306D" value="${esc12(p.name)}"></label></div></div>
      <p class="cs-note">\u30A2\u30D0\u30BF\u30FC\u306F\u4F5C\u308A\u76F4\u3057\u4E2D\uFF08\u3044\u307E\u306F\u4EEE\u306E\u7D75\uFF09\u3002\u30B9\u30C6\u30FC\u30BF\u30B9\u306E\u9805\u76EE\u3082\u3053\u308C\u304B\u3089\u6C7A\u3081\u307E\u3059\u3002</p>
      <ul class="cs-stat">${p.status().map((x) => `<li><span>${esc12(x.label)}</span><b>${esc12(x.value)}</b></li>`).join("")}</ul>`, (ov) => {
        ov.querySelector("#cs-name").onchange = (e) => p.setName(e.target.value);
      });
    };
    return { root, sheet, scrollHint, toast, settings, profile };
  }

  // core/host.js
  var loaded = {};
  function versioned(src) {
    try {
      const A = window.__APP__ || {};
      if (!/\?/.test(src)) {
        const k = Object.keys(A.hashes || {}).find((k2) => src.endsWith(k2));
        const v = k ? A.hashes[k] : A.build;
        if (v) src += "?v=" + v;
      }
    } catch (e) {
    }
    return src;
  }
  function loadScript(src) {
    src = versioned(src);
    if (/\/town3d\/town\.js(?:[?#]|$)/.test(src)) {
      return loaded[src] || (loaded[src] = import(new URL(src, document.baseURI).href).then((m) => {
        window.Hoshimiya = m;
      }).catch((e) => {
        delete loaded[src];
        throw e;
      }));
    }
    return loaded[src] || (loaded[src] = new Promise((ok, ng) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => {
        delete loaded[src];
        ng(new Error(src));
      };
      document.head.appendChild(s);
    }));
  }
  function createHost(core2, layer, backBtn) {
    let cur = null;
    const closeListeners = /* @__PURE__ */ new Set();
    const close = () => {
      if (!cur) return;
      const c = cur;
      cur = null;
      try {
        c.inst && c.inst.unmount && c.inst.unmount();
      } catch (e) {
        console.error(e);
      }
      core2.speech.stop();
      c.el.remove();
      layer.hidden = true;
      backBtn.hidden = true;
      document.body.classList.remove("cs-in-game");
      core2.daylog && core2.daylog.act("app", null);
      core2.onClose && core2.onClose(c.game.id);
      closeListeners.forEach((f) => {
        try {
          f(c.game.id);
        } catch (e) {
          console.error(e);
        }
      });
    };
    backBtn.addEventListener("click", close);
    return {
      get current() {
        return cur && cur.game.id;
      },
      onClose(f) {
        closeListeners.add(f);
        return () => closeListeners.delete(f);
      },
      async open(game, opts = {}) {
        if (cur) close();
        if (game.right && !core2.rights.has(game.right)) {
          core2.ui.toast("\u3053\u306E\u30B2\u30FC\u30E0\u306F\u307E\u3060\u4F7F\u3048\u307E\u305B\u3093");
          return false;
        }
        const el = document.createElement("div");
        el.className = "cs-mount";
        layer.appendChild(el);
        layer.hidden = false;
        backBtn.hidden = !core2.config.backButton;
        document.body.classList.add("cs-in-game");
        const ctx = {
          core: core2,
          store: createStore(game.id),
          settings: core2.settings,
          speech: core2.speech,
          sound: core2.sound,
          opts,
          base: core2.base + "g/" + game.id + "/",
          loadScript,
          report: (name, data) => core2.events.report(game.id, name, data),
          earn: (kind, n) => core2.member.earn(kind, n),
          // コインをもらう（'game'＝点数のごほうび。1日の上限つき）
          showBack: (on) => {
            backBtn.hidden = !(on && core2.config.backButton);
          },
          exit: close
        };
        cur = { game, el, inst: null };
        ctx.report("open");
        core2.daylog && core2.daylog.act("app", { cat: "study", label: game.name || game.title || game.id });
        try {
          const inst = await game.mount(el, ctx);
          if (cur && cur.el === el) {
            cur.inst = inst || {};
            return true;
          } else inst && inst.unmount && inst.unmount();
        } catch (e) {
          console.error(e);
          el.innerHTML = '<p class="cs-err">\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F<br><small>' + String(e && e.message || e).slice(0, 160).replace(/[<>&]/g, "") + "</small></p>";
          backBtn.hidden = false;
          return false;
        }
      },
      close
    };
  }

  // core/wallet.js
  function createWallet() {
    const st = createStore("core"), subs = /* @__PURE__ */ new Set();
    let coins = st.get("coins");
    if (coins == null) {
      let old = null;
      try {
        old = JSON.parse(localStorage.getItem("town:coins"));
      } catch (e) {
      }
      coins = Number.isFinite(old) ? old : 50;
      st.set("coins", coins);
    }
    const fire = (delta, reason) => subs.forEach((f) => {
      try {
        f({ coins, delta, reason });
      } catch (e) {
      }
    });
    try {
      window.addEventListener("storage", (e) => {
        if (e.key !== "cs:core:coins") return;
        const v = JSON.parse(e.newValue);
        if (Number.isFinite(v) && v !== coins) {
          const d = v - coins;
          coins = v;
          fire(d, "sync");
        }
      });
    } catch (e) {
    }
    let boost = () => 1;
    return {
      setBoost(f) {
        boost = f;
      },
      get: () => coins,
      // 増減。増やす量に上限はない。持っている分より減らすことはできない(0で止まる)。
      // ※会員の倍率が掛かるので、増えた量は give() の戻り値(または前後の差)で知ること
      add(n, reason = "") {
        n = Math.round(n);
        if (!Number.isFinite(n) || n === 0) return coins;
        if (n > 0 && !/^(admin|test|month|refund)/.test(reason)) n = Math.round(n * boost());
        n = Math.max(-coins, n);
        coins += n;
        st.set("coins", coins);
        fire(n, reason);
        return coins;
      },
      give(n, reason = "") {
        const b = coins;
        this.add(n, reason);
        return coins - b;
      },
      // 増えた量(倍率のあと)を返す
      spend(n, reason = "") {
        n = Math.round(n);
        if (!Number.isFinite(n) || n < 0 || coins < n) return false;
        if (n > 0) {
          coins -= n;
          st.set("coins", coins);
          fire(-n, reason);
        }
        return true;
      },
      set(n, reason = "set") {
        n = Math.max(0, Math.min(999999, Math.round(+n) || 0));
        const d = n - coins;
        coins = n;
        st.set("coins", coins);
        fire(d, reason);
        return coins;
      },
      // テスト用
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      }
    };
  }

  // core/dict.js
  var POSN = { v: "\u52D5\u8A5E", aux: "\u52A9\u52D5\u8A5E", n: "\u540D\u8A5E", adj: "\u5F62\u5BB9\u8A5E", adv: "\u526F\u8A5E", prep: "\u524D\u7F6E\u8A5E", conj: "\u63A5\u7D9A\u8A5E", pr: "\u4EE3\u540D\u8A5E", det: "\u9650\u5B9A\u8A5E", art: "\u51A0\u8A5E", num: "\u6570", int: "\u9593\u6295\u8A5E" };
  function createDict(base2) {
    const D = /* @__PURE__ */ new Map(), F = /* @__PURE__ */ new Map(), PH = /* @__PURE__ */ new Map();
    let state = 0, wait2 = null;
    window.__csDictLoad = (rows, phr) => {
      rows.split("\n").forEach((l) => {
        const [w, pos, forms2] = l.split("	");
        if (!w || !pos) return;
        const e = { w, pos: pos.split(";").map((x) => {
          const i = x.indexOf("=");
          return [x.slice(0, i), x.slice(i + 1).replace(/,/g, "\u3001")];
        }) };
        const k = w.toLowerCase();
        if (!D.has(k)) D.set(k, e);
        (forms2 || "").split(",").filter(Boolean).forEach((f) => {
          const fk = f.toLowerCase();
          if (!F.has(fk)) F.set(fk, []);
          F.get(fk).push({ ...e, form: f });
        });
      });
      phr.split("\n").forEach((l) => {
        const [p, m] = l.split("	");
        if (!p || !m) return;
        const ws = p.split(" ");
        if (!PH.has(ws[0])) PH.set(ws[0], []);
        PH.get(ws[0]).push([ws, m]);
      });
    };
    const ready = () => {
      if (state === 2) return Promise.resolve();
      if (!wait2) {
        state = 1;
        wait2 = loadScript(base2 + "core/dict/data.js").then(() => {
          state = 2;
        }, (e) => {
          state = 0;
          wait2 = null;
          throw e;
        });
      }
      return wait2;
    };
    const norm = (w) => String(w).toLowerCase().replace(/[’]/g, "'").replace(/^[^a-z0-9]+|[^a-z0-9']+$/g, "");
    function lookupAll(raw) {
      const w = norm(raw).replace(/'s$/, "");
      if (!w) return [];
      const out = [], seen = /* @__PURE__ */ new Set(), push = (e) => {
        if (e && !seen.has(e.w)) {
          seen.add(e.w);
          out.push(e);
        }
      };
      push(D.get(w));
      (F.get(w) || []).forEach(push);
      if (/n't$/.test(w)) {
        const b = w === "can't" ? "can" : w === "won't" ? "will" : w.slice(0, -3), e = D.get(b);
        if (e) push({ ...e, form: raw, neg: true });
      }
      const tries = [], add = (b) => tries.push(b);
      if (/ies$/.test(w)) add(w.slice(0, -3) + "y");
      if (/es$/.test(w)) add(w.slice(0, -2));
      if (/s$/.test(w)) add(w.slice(0, -1));
      if (/ied$/.test(w)) add(w.slice(0, -3) + "y");
      if (/ed$/.test(w)) {
        add(w.slice(0, -2));
        add(w.slice(0, -1));
        if (/(.)\1ed$/.test(w)) add(w.slice(0, -3));
      }
      if (/ing$/.test(w)) {
        add(w.slice(0, -3));
        add(w.slice(0, -3) + "e");
        if (/(.)\1ing$/.test(w)) add(w.slice(0, -4));
      }
      if (/er$/.test(w)) {
        add(w.slice(0, -2));
        add(w.slice(0, -1));
        if (/(.)\1er$/.test(w)) add(w.slice(0, -3));
      }
      if (/est$/.test(w)) {
        add(w.slice(0, -3));
        add(w.slice(0, -2));
      }
      if (/ly$/.test(w)) {
        add(w.slice(0, -2));
        if (/ily$/.test(w)) add(w.slice(0, -3) + "y");
      }
      for (const b of tries) {
        const e = D.get(b);
        if (e) push({ ...e, form: raw });
      }
      return out;
    }
    function lookup(raw, prefer) {
      const all = lookupAll(raw);
      if (!all.length) return null;
      if (!prefer || all.length === 1) return all[0];
      const rk = (e) => Math.min(...e.pos.map((p) => {
        const i = prefer.indexOf(p[0]);
        return i < 0 ? 99 : i;
      }));
      return all.reduce((a, e) => rk(e) < rk(a) ? e : a);
    }
    function phraseAt(words, wi) {
      const lem = (w) => {
        const e = lookup(w);
        return e ? e.w.toLowerCase() : norm(w);
      };
      let best = null;
      for (let i = Math.max(0, wi - 3); i <= wi; i++) {
        [.../* @__PURE__ */ new Set([norm(words[i]), lem(words[i])])].forEach((k) => (PH.get(k) || []).forEach(([ws, m]) => {
          const end = i + ws.length - 1;
          if (end < wi || end >= words.length) return;
          for (let j = 1; j < ws.length; j++) {
            const w = words[i + j];
            if (ws[j] !== norm(w) && ws[j] !== lem(w)) return;
          }
          if (!best || ws.length > best.ws.length) best = { ws, m, s: i, e: end };
        }));
      }
      return best;
    }
    const PART = new Set("up out off in on over down away back through along around into with for about after ahead apart across by to from at of aside forward together".split(" ")), VERB = new Set("be get take make put go come give keep let look run turn set bring call carry cut fall hold pull pick break hang hit play pass see tell say think find feel leave lose pay show stand stay work try use want need ask help start stop end move open close change check cover draw drive drop fill follow grow lay lie live mean meet miss pick point push reach read ride ring rule save send settle sit speak spend split step stick strike sweep throw touch walk wash watch wear win".split(" "));
    const phrases = () => {
      const o = [];
      PH.forEach((a) => a.forEach(([ws, m]) => {
        const en = ws.join(" ");
        if (ws.length >= 2 && ws.length <= 4 && /^[a-z' -]+$/i.test(en) && m.length <= 18 && (PART.has(ws[ws.length - 1]) || VERB.has(ws[0]) && ws.length >= 3 || VERB.has(ws[0]) && PART.has(ws[1]))) o.push({ en, ja: m.replace(/[;,]/g, "\u3001") });
      }));
      return o;
    };
    return { ready, phrases, lookup, lookupAll, phraseAt, POSN, get loaded() {
      return state === 2;
    }, get loading() {
      return state === 1;
    }, get size() {
      return D.size;
    } };
  }

  // core/chunk.js
  var RN = { S: ["\u8AB0\u304C\u30FB\u4F55\u304C", "\u4E3B\u8A9E"], V: ["\u3059\u308B", "\u52D5\u8A5E"], O: ["\u4F55\u3092\u30FB\u8AB0\u3092", "\u76EE\u7684\u8A9E"], I: ["\u8AB0\u306B", "\u9593\u63A5\u76EE\u7684\u8A9E"], C: ["\u3069\u3046\u3060", "\u88DC\u8A9E"], P: ["\u3069\u3053\u3067", "\u5834\u6240"], T: ["\u3044\u3064", "\u6642"], M: ["\u3069\u3046\u3084\u3063\u3066", "\u69D8\u5B50\u30FB\u624B\u6BB5"], R: ["\u306A\u305C", "\u7406\u7531"], F: ["\u3082\u3057", "\u6761\u4EF6"], X: ["\u8AAC\u660E", "\u4FEE\u98FE\u8A9E\u53E5"] };
  function parseSentence(str, ja) {
    const units = [], words = [], unitOf = [];
    let who = null;
    if (str[0] === "@") {
      who = str[1];
      str = str.slice(3);
    }
    str.split(" | ").forEach((us) => {
      const role = us[0];
      let rest = us.slice(2), note = null;
      const hi = rest.indexOf("#");
      if (hi >= 0) {
        note = rest.slice(hi + 1).split("|");
        rest = rest.slice(0, hi);
      }
      const ei = rest.indexOf("=");
      const en = ei >= 0 ? rest.slice(0, ei) : rest;
      let jp = ei >= 0 ? rest.slice(ei + 1) : "", subJp = null;
      const m = jp.match(/^(.*)\{(.*)\}$/);
      if (m) {
        jp = m[1];
        subJp = m[2].split("/");
      }
      const u = { role, jp, note, s: words.length, subs: null };
      const parts = en.split(" / ");
      if (parts.length > 1) u.subs = [];
      parts.forEach((p, pi) => {
        const s = words.length;
        p.split(" ").forEach((w) => {
          words.push(w);
          unitOf.push(units.length);
        });
        if (u.subs) u.subs.push({ s, e: words.length - 1, jp: subJp ? subJp[pi] || "" : "" });
      });
      u.e = words.length - 1;
      u.text = words.slice(u.s, u.e + 1).join(" ");
      units.push(u);
    });
    return { units, words, unitOf, ja, en: words.join(" "), who };
  }
  function wordRole(sen, i) {
    const u = sen.units[sen.unitOf[i]];
    if (u.subs && u.role !== "V") {
      const pi = u.subs.findIndex((p) => i >= p.s && i <= p.e);
      if (pi > 0) return "X";
    }
    return u.role;
  }
  var LEADW = /* @__PURE__ */ new Set(["that", "which", "who", "including"]);
  var nw = (w) => String(w || "").toLowerCase().replace(/[^a-z']/g, "");
  function trimEdge(sen, r) {
    let { a, b } = r;
    for (; ; ) {
      const w = nw(sen.words[a]), w2 = nw(sen.words[a + 1]);
      if (a + 2 <= b && w === "such" && w2 === "as") a += 2;
      else if (a + 1 <= b && LEADW.has(w)) a += 1;
      else break;
    }
    return { a, b };
  }
  function gradeRange(sen, q0, ans0) {
    const si = q0.si, eq = (x, y) => x && y && x.si === y.si && x.a === y.a && x.b === y.b, W = (a, b) => sen.words.slice(a, b + 1).join(" ");
    if (!ans0) return { mark: "x", why: "\u672A\u56DE\u7B54" };
    if (eq(ans0, q0) || (q0.alts || []).some((x) => x.a >= 0 && eq(ans0, x))) return { mark: "o", why: "" };
    if ((q0.partials || []).some((x) => eq(ans0, x))) return { mark: "t", why: "\u90E8\u5206\u70B9" };
    if (ans0.si !== si) return { mark: "x", why: "\u5225\u306E\u6587\u3092\u9078\u3093\u3067\u3044\u308B" };
    const q = { ...q0, ...trimEdge(sen, q0) }, ans = { si, ...trimEdge(sen, ans0) };
    if (eq(ans, q) || (q0.alts || []).some((x) => x.a >= 0 && eq(ans, { si, ...trimEdge(sen, x) }))) return { mark: "o", why: "" };
    if (ans.b < q.a || ans.a > q.b) return { mark: "x", why: "\u7B54\u3048\u3068\u91CD\u306A\u3063\u3066\u3044\u306A\u3044" };
    const unitRole = (i) => sen.units[sen.unitOf[i]].role;
    if (ans.a >= q.a && ans.b <= q.b) {
      const u = sen.units[sen.unitOf[q.a]], part = u.subs ? u.subs.find((p) => q.a >= p.s && q.a <= p.e) : u;
      const head = { a: Math.max(q.a, part.s), b: Math.min(q.b, part.e) };
      const miss = [];
      for (let i = q.a; i <= q.b; i++) if (i < ans.a || i > ans.b) miss.push(i);
      if (ans.a <= head.a && ans.b >= head.b) return { mark: "t", why: `\u77ED\u3044\uFF08\u8DB3\u308A\u306A\u3044\uFF1A${miss.map((i) => sen.words[i]).join(" ")}\uFF09` };
      const brk = (i) => /[,;.]$/.test(sen.words[i]);
      if ((ans.a === q.a || brk(ans.a - 1)) && (ans.b === q.b || brk(ans.b)) && /,/.test(W(q.a, q.b).replace(/,$/, ""))) return { mark: "t", why: `\u4F8B\u306E\u4E00\u90E8\uFF08\u307B\u304B\u306E\u4F8B\uFF1A${miss.map((i) => sen.words[i]).join(" ")}\uFF09` };
      return { mark: "x", why: "\u7B54\u3048\u306E\u4E2D\u5FC3\u304C\u5165\u3063\u3066\u3044\u306A\u3044" };
    }
    if (ans.a <= q.a && ans.b >= q.b) {
      const roles = /* @__PURE__ */ new Set();
      for (let i = q.a; i <= q.b; i++) roles.add(unitRole(i));
      const extra = [];
      for (let i = ans.a; i <= ans.b; i++) if (i < q.a || i > q.b) extra.push(i);
      const xr = extra.map(unitRole), cutL = ans.a < q.a && ans.a !== sen.units[sen.unitOf[ans.a]].s, cutR = ans.b > q.b && ans.b !== sen.units[sen.unitOf[ans.b]].e, tolerant = !cutL && !cutR && q.a - ans.a <= 2 && !xr.some((r) => (r === "S" || r === "V") && !roles.has(r)) && (extra.length <= 2 || xr.every((r) => "IMPOC".includes(r)) && extra.length <= 6), old = extra.filter((i) => !roles.has(unitRole(i))), bad = tolerant || !old.length ? [] : old;
      if (!bad.length) return { mark: "t", why: `\u9577\u3044\uFF08\u4F59\u5206\uFF1A${extra.map((i) => sen.words[i]).join(" ")}\uFF09` };
      const br = [...new Set(bad.map(unitRole))].map((r) => RN[r][1]).join("\u30FB");
      return { mark: "x", why: `\u9577\u3044\uFF08\u4F59\u5206\uFF1A${W(bad[0], bad[bad.length - 1])} \uFF1D${br}\uFF09` };
    }
    return { mark: "x", why: "\u7BC4\u56F2\u304C\u305A\u308C\u3066\u3044\u308B" };
  }

  // core/verbForms.js
  var forms = { "has": "have", "had": "have", "having": "have", "goes": "go", "went": "go", "gone": "go", "going": "go", "gets": "get", "got": "get", "gotten": "get", "getting": "get", "likes": "like", "liked": "like", "liking": "like", "makes": "make", "made": "make", "making": "make", "sees": "see", "saw": "see", "seen": "see", "seeing": "see", "takes": "take", "took": "take", "taken": "take", "taking": "take", "comes": "come", "came": "come", "coming": "come", "wrought": "work", "gives": "give", "gave": "give", "given": "give", "giving": "give", "finds": "find", "found": "find", "finding": "find", "tells": "tell", "told": "tell", "telling": "tell", "shows": "show", "showed": "show", "shown": "show", "showing": "show", "feels": "feel", "felt": "feel", "feeling": "feel", "writes": "write", "wrote": "write", "written": "write", "writing": "write", "leaves": "leave", "left": "leave", "leaving": "leave", "meets": "meet", "met": "meet", "meeting": "meet", "puts": "put", "putting": "put", "keeps": "keep", "kept": "keep", "keeping": "keep", "hears": "hear", "heard": "hear", "hearing": "hear", "studies": "study", "studied": "study", "studying": "study", "runs": "run", "ran": "run", "running": "run", "brings": "bring", "brought": "bring", "bringing": "bring", "reads": "read", "reading": "read", "builds": "build", "built": "build", "building": "build", "holds": "hold", "held": "hold", "holding": "hold", "buys": "buy", "bought": "buy", "buying": "buy", "learnt": "learn", "eats": "eat", "ate": "eat", "eaten": "eat", "eating": "eat", "stands": "stand", "stood": "stand", "standing": "stand", "wins": "win", "won": "win", "winning": "win", "sends": "send", "sent": "send", "sending": "send", "sits": "sit", "sat": "sit", "sitting": "sit", "speaks": "speak", "spoke": "speak", "spoken": "speak", "speaking": "speak", "grows": "grow", "grew": "grow", "grown": "grow", "growing": "grow", "falls": "fall", "fell": "fall", "fallen": "fall", "falling": "fall", "sells": "sell", "sold": "sell", "selling": "sell", "carries": "carry", "carried": "carry", "carrying": "carry", "breaks": "break", "broke": "break", "broken": "break", "breaking": "break", "wears": "wear", "wore": "wear", "worn": "wear", "wearing": "wear", "chooses": "choose", "chose": "choose", "chosen": "choose", "choosing": "choose", "draws": "draw", "drew": "draw", "drawn": "draw", "drawing": "draw", "teaches": "teach", "taught": "teach", "teaching": "teach", "forgets": "forget", "forgot": "forget", "forgotten": "forget", "forgetting": "forget", "sleeps": "sleep", "slept": "sleep", "sleeping": "sleep", "sings": "sing", "sang": "sing", "sung": "sing", "singing": "sing", "swims": "swim", "swam": "swim", "swum": "swim", "swimming": "swim", "flies": "fly", "flew": "fly", "flown": "fly", "flying": "fly", "rises": "rise", "rose": "rise", "risen": "rise", "rising": "rise", "affect": "affect", "affects": "affect", "affecting": "affect", "affected": "affect", "answer": "answer", "answers": "answer", "answering": "answer", "answered": "answer", "arrive": "arrive", "arrives": "arrive", "arriving": "arrive", "arrived": "arrive", "ask": "ask", "asks": "ask", "asking": "ask", "asked": "ask", "break": "break", "bring": "bring", "build": "build", "buy": "buy", "call": "call", "calls": "call", "calling": "call", "called": "call", "carry": "carry", "cause": "cause", "causes": "cause", "causing": "cause", "caused": "cause", "change": "change", "changes": "change", "changing": "change", "changed": "change", "check": "check", "checks": "check", "checking": "check", "checked": "check", "choose": "choose", "clean": "clean", "cleans": "clean", "cleaning": "clean", "cleaned": "clean", "close": "close", "closes": "close", "closing": "close", "closed": "close", "come": "come", "contain": "contain", "contains": "contain", "containing": "contain", "contained": "contain", "cook": "cook", "cooks": "cook", "cooking": "cook", "cooked": "cook", "cover": "cover", "covers": "cover", "covering": "cover", "covered": "cover", "cross": "cross", "crosses": "cross", "crossing": "cross", "crossed": "cross", "depend": "depend", "depends": "depend", "depending": "depend", "depended": "depend", "describe": "describe", "describes": "describe", "describing": "describe", "described": "describe", "discuss": "discuss", "discusses": "discuss", "discussing": "discuss", "discussed": "discuss", "display": "display", "displays": "display", "displaying": "display", "displayed": "display", "draw": "draw", "eat": "eat", "enjoy": "enjoy", "enjoys": "enjoy", "enjoying": "enjoy", "enjoyed": "enjoy", "explain": "explain", "explains": "explain", "explaining": "explain", "explained": "explain", "fall": "fall", "feel": "feel", "find": "find", "finish": "finish", "finishes": "finish", "finishing": "finish", "finished": "finish", "fly": "fly", "follow": "follow", "follows": "follow", "following": "follow", "followed": "follow", "forget": "forget", "get": "get", "give": "give", "go": "go", "grow": "grow", "have": "have", "hear": "hear", "help": "help", "helps": "help", "helping": "help", "helped": "help", "hold": "hold", "improve": "improve", "improves": "improve", "improving": "improve", "improved": "improve", "include": "include", "includes": "include", "including": "include", "included": "include", "keep": "keep", "learn": "learn", "learns": "learn", "learning": "learn", "learned": "learn", "leave": "leave", "like": "like", "live": "live", "lives": "live", "living": "live", "lived": "live", "make": "make", "meet": "meet", "move": "move", "moves": "move", "moving": "move", "moved": "move", "need": "need", "needs": "need", "needing": "need", "needed": "need", "offer": "offer", "offers": "offer", "offering": "offer", "offered": "offer", "open": "open", "opens": "open", "opening": "open", "opened": "open", "paint": "paint", "paints": "paint", "painting": "paint", "painted": "paint", "plan": "plan", "plans": "plan", "planning": "plan", "planned": "plan", "play": "play", "plays": "play", "playing": "play", "played": "play", "practice": "practice", "practices": "practice", "practicing": "practice", "practiced": "practice", "prepare": "prepare", "prepares": "prepare", "preparing": "prepare", "prepared": "prepare", "put": "put", "rain": "rain", "rains": "rain", "raining": "rain", "rained": "rain", "reach": "reach", "reaches": "reach", "reaching": "reach", "reached": "reach", "read": "read", "receive": "receive", "receives": "receive", "receiving": "receive", "received": "receive", "rise": "rise", "run": "run", "save": "save", "saves": "save", "saving": "save", "saved": "save", "see": "see", "sell": "sell", "send": "send", "share": "share", "shares": "share", "sharing": "share", "shared": "share", "show": "show", "sing": "sing", "sit": "sit", "sleep": "sleep", "smile": "smile", "smiles": "smile", "smiling": "smile", "smiled": "smile", "speak": "speak", "stand": "stand", "start": "start", "starts": "start", "starting": "start", "started": "start", "stay": "stay", "stays": "stay", "staying": "stay", "stayed": "stay", "stop": "stop", "stops": "stop", "stopping": "stop", "stopped": "stop", "study": "study", "surprise": "surprise", "surprises": "surprise", "surprising": "surprise", "surprised": "surprise", "swim": "swim", "take": "take", "talk": "talk", "talks": "talk", "talking": "talk", "talked": "talk", "teach": "teach", "tell": "tell", "touch": "touch", "touches": "touch", "touching": "touch", "touched": "touch", "turn": "turn", "turns": "turn", "turning": "turn", "turned": "turn", "use": "use", "uses": "use", "using": "use", "used": "use", "visit": "visit", "visits": "visit", "visiting": "visit", "visited": "visit", "wait": "wait", "waits": "wait", "waiting": "wait", "waited": "wait", "walk": "walk", "walks": "walk", "walking": "walk", "walked": "walk", "want": "want", "wants": "want", "wanting": "want", "wanted": "want", "wash": "wash", "washes": "wash", "washing": "wash", "washed": "wash", "watch": "watch", "watches": "watch", "watching": "watch", "watched": "watch", "wear": "wear", "win": "win", "work": "work", "works": "work", "working": "work", "worked": "work", "write": "write", "practise": "practice", "practises": "practice", "practised": "practice", "practising": "practice" };

  // core/verbView.js
  var verbKey = (w) => Object.hasOwn(forms, w) ? forms[w] : "";
  function loadVerbs() {
    if (window.__csVerbs) return Promise.resolve(window.__csVerbs);
    if (!window.__csVerbPromise) {
      window.__csVerbPromise = loadScript((window.__APP__?.base || "./") + "g/verbcore.js").then(() => window.__csVerbs).catch(() => {
        delete window.__csVerbPromise;
        return null;
      });
    }
    return window.__csVerbPromise;
  }
  var senses = {
    play: { play: /遊ぶ|あそぶ|試合/, play2: /演奏|弾く|ひく|奏で/, play3: /演じ|役を/ },
    work: { work: /仕事|働く(?!機械)|はたらく/, work2: /機能|効く|働く機械|作動|うまくいく/ },
    leave: { leave: /出る|去る|出発|離れ/, leave2: /置き忘|置いていく|残す|忘れ/, leave3: /そのまま|ままに|任せ|まかせ|放って/ }
  };
  function meaningKey(word, ja = "") {
    if (!Object.hasOwn(senses, word)) return word;
    const keys = Object.keys(senses[word]).filter((k) => senses[word][k].test(ja));
    return keys.length === 1 ? keys[0] : "";
  }
  function verbCard(k, o) {
    if (!k || typeof customElements === "undefined") return "";
    if (o.pos && !/^(?:v|verb|動詞|自動詞|他動詞|動|自|他)$/i.test(o.pos)) return "";
    const tag = "cs-verb-core";
    if (!customElements.get(tag)) customElements.define(tag, class extends HTMLElement {
      connectedCallback() {
        if (this.firstChild) return;
        loadVerbs().then((lib) => {
          if (!lib || !this.isConnected || this.firstChild) return;
          const keys2 = this.dataset.words.split(" ");
          this.innerHTML = keys2.map((key4) => {
            const data = lib.VERBCORE[key4];
            if (!data) return "";
            const svg = lib.verbMove(key4, { attr: 'style="width:140px;max-width:52%;height:auto;flex:none"' });
            return '<span style="display:flex;align-items:center;justify-content:center;gap:8px">' + svg + (this.hasAttribute("no-ja") ? "" : '<span style="min-width:0;white-space:normal;font-size:15px;line-height:1.35;font-weight:bold">' + data.core + "</span>") + "</span>";
          }).join("");
        });
      }
    });
    const chosen = meaningKey(k, o.meaning);
    const keys = chosen ? [chosen] : Object.keys(senses[k]);
    return '<cs-verb-core class="cs-core" data-words="' + keys.join(" ") + '" ' + (o.ja === 0 ? "no-ja" : "") + ' style="display:block;margin:6px auto;max-width:340px;background:white;border-radius:12px;text-align:left;color:#20303f"></cs-verb-core>';
  }

  // core/coreimg_data.js
  var COREIMG = {
    "on": ['<g transform="translate(0 0) scale(1 1)"><path d="M78.5 9.3L84.8 9.3C85.8 9.3 86.6 10.1 86.6 11.1L86.6 66.9C86.6 67.9 85.8 68.7 84.8 68.7L78.5 68.7C77.5 68.7 76.7 67.9 76.7 66.9L76.7 11.1C76.7 10.1 77.5 9.3 78.5 9.3Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g transform="translate(76.7 39) scale(1 1) translate(-76.7 -39)"><path d="M76.7 39C76.7 45.5 71.5 50.7 65.1 50.7C58.6 50.7 53.4 45.5 53.4 39C53.4 32.5 58.6 27.3 65.1 27.3C71.5 27.3 76.7 32.5 76.7 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u63A5\u89E6", "\u9032\u884C\u4E2D\u30FB\u30D0\u30B9\u30FB\u65E5\u4ED8\u30FB\u66DC\u65E5"],
    "off": ['<g transform="translate(0 0) scale(1 1)"><path d="M13.8 51.6L87 51.6C88 51.6 88.8 52.4 88.8 53.4L88.8 60.6C88.8 61.6 88 62.4 87 62.4L13.8 62.4C12.8 62.4 12 61.6 12 60.6L12 53.4C12 52.4 12.8 51.6 13.8 51.6Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><circle cx="46" cy="43.6" r="7.2" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/><path d="M49.23 32.88L50.48 29.8L51.88 26.79L53.45 23.85L55.18 21.02L57.1 18.3L59.21 15.74L61.53 13.35L64.05 11.19L66.79 9.29L69.71 7.72L72.81 6.52L76.04 5.74L79.35 5.4L82.67 5.53L85.94 6.1L89.12 7.08L92.16 8.42L95.04 10.08L97.76 11.99L100.31 14.13L102.69 16.45L104.91 18.92L106.98 21.52L108.92 24.23L110.71 27.03L112.39 29.9L113.95 32.84L115.4 35.83L116.74 38.87L118 41.95" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(118 41.95) scale(1 1) translate(-118 -41.95)"><g transform="translate(118 41.95) rotate(68.82)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(122 54) scale(1 1) translate(-122 -54)"><circle cx="122" cy="54" r="7.2" fill="#247dcc"/></g>', "\u5B8C\u5168\u306B\u96E2\u308C\u3066\u3044\u308B", ""],
    "in": ['<g transform="translate(0 0) scale(1 1)"><path d="M33.6 17.4L86.6 17.4L106.4 30L106.4 60.6L53.4 60.6L33.6 48Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><path d="M86.6 17.4L86.6 48L106.4 60.6M33.6 48L86.6 48" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g transform="translate(0 0) scale(1 1)"><path d="M78.5 41.7C78.5 45.7 75.3 48.9 71.3 48.9C67.4 48.9 64.2 45.7 64.2 41.7C64.2 37.7 67.4 34.5 71.3 34.5C75.3 34.5 78.5 37.7 78.5 41.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g><g transform="translate(0 0) scale(1 1)"><path d="M33.6 17.4L53.4 30L106.4 30M53.4 30L53.4 60.6" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g>', "\u7ACB\u4F53\u7684\u306A\u7A7A\u9593\u306E\u4E2D", "\u8ECA\u30FB\u301C\u5F8C\u30FB\u6708\u30FB\u5E74\u30FB\u5B63\u7BC0"],
    "at": ['<g transform="translate(70 39.4) scale(1 1) translate(-70 -39.4)"><path d="M70 14.3L70 63.7" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g transform="translate(70 39.4) scale(1 1) translate(-70 -39.4)"><path d="M43 39.4L97 39.4" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g transform="translate(70 39.4) scale(1 1) translate(-70 -39.4)"><path d="M76.3 39.4C76.3 42.9 73.5 45.7 70 45.7C66.5 45.7 63.7 42.9 63.7 39.4C63.7 36 66.5 33.2 70 33.2C73.5 33.2 76.3 36 76.3 39.4Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u70B9", "\u6642\u523B(6\u6642\u300112\u6642\u306A\u3069)"],
    "by": ['<path d="M60.6 18.8L97.4 18.8C98.4 18.8 99.2 19.6 99.2 20.6L99.2 57.4C99.2 58.4 98.4 59.2 97.4 59.2L60.6 59.2C59.6 59.2 58.8 58.4 58.8 57.4L58.8 20.6C58.8 19.6 59.6 18.8 60.6 18.8Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M53.4 41.2C53.4 44.7 50.6 47.5 47.1 47.5C43.6 47.5 40.8 44.7 40.8 41.2C40.8 37.8 43.6 35 47.1 35C50.6 35 53.4 37.8 53.4 41.2Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u8FD1\u304F\u30FB\u305D\u3070\u30FB\u76F4\u524D", "\u76F4\u524D\u307E\u3067\u30FB\u5F37\u8ABF\u30FB\u624B\u6BB5\u30FB\u65B9\u6CD5\u30FB\u301C\u307E\u3067\u306B\u306F(\u305D\u308C\u4EE5\u524D\u306A\u3089\u3044\u3064\u3067\u3082)"],
    "beside": ['<g transform="translate(0 0) scale(1 1)"><path d="M45.3 17.9L77.6 17.9C78.6 17.9 79.4 18.7 79.4 19.7L79.4 58.3C79.4 59.3 78.6 60.1 77.6 60.1L45.3 60.1C44.3 60.1 43.5 59.3 43.5 58.3L43.5 19.7C43.5 18.7 44.3 17.9 45.3 17.9Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g transform="translate(0 0) scale(1 1)"><path d="M96.5 39.4C96.5 43.4 93.3 46.6 89.3 46.6C85.4 46.6 82.1 43.4 82.1 39.4C82.1 35.5 85.4 32.3 89.3 32.3C93.3 32.3 96.5 35.5 96.5 39.4Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u305D\u3070\u306B\u3044\u308B", ""],
    "above": ['<path d="M53.8 46.2L86.2 46.2C87.2 46.2 88 47 88 48L88 59.7C88 60.7 87.2 61.5 86.2 61.5L53.8 61.5C52.8 61.5 52 60.7 52 59.7L52 48C52 47 52.8 46.2 53.8 46.2Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M78.1 23.7C78.1 27.7 74.9 30.9 70.9 30.9C66.9 30.9 63.7 27.7 63.7 23.7C63.7 19.7 66.9 16.5 70.9 16.5C74.9 16.5 78.1 19.7 78.1 23.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u4F4D\u7F6E\u95A2\u4FC2\u3067\u4E0A", ""],
    "below": ['<path d="M53.8 16.1L86.2 16.1C87.2 16.1 88 16.9 88 17.9L88 29.6C88 30.6 87.2 31.4 86.2 31.4L53.8 31.4C52.8 31.4 52 30.6 52 29.6L52 17.9C52 16.9 52.8 16.1 53.8 16.1Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M78.1 54.7C78.1 58.7 74.9 61.9 70.9 61.9C66.9 61.9 63.7 58.7 63.7 54.7C63.7 50.8 66.9 47.5 70.9 47.5C74.9 47.5 78.1 50.8 78.1 54.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u4F4D\u7F6E\u95A2\u4FC2\u3067\u4E0B", ""],
    "over": ['<path d="M42.1 37.7L97.9 37.7C98.9 37.7 99.7 38.5 99.7 39.5L99.7 68.2C99.7 69.2 98.9 70 97.9 70L42.1 70C41.1 70 40.3 69.2 40.3 68.2L40.3 39.5C40.3 38.5 41.1 37.7 42.1 37.7Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><path d="M15.2 45.7C51.7 8 88.3 8 124.8 45.7C127.3 48.2 127.3 52.3 124.8 54.7C122.4 57.2 118.3 57.2 115.8 54.7C85.3 23 54.7 23 24.2 54.7C21.7 57.2 17.6 57.2 15.2 54.7C12.7 52.3 12.7 48.2 15.2 45.7Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-width="1.08" stroke-opacity="0.65"/>', "\u4E0A\u304B\u3089\u5168\u4F53\u3092\u8986\u3046", "\u51FA\u6765\u4E8B\u3092\u4E57\u308A\u8D8A\u3048\u308B\u30FB\u534A\u5206\u30FB\u652F\u914D\u30FB\u4E00\u901A\u308A\u30FB\u51FA\u6765\u4E8B\u2192\u7D50\u679C"],
    "under": ['<g transform="translate(70 23.7) scale(1 1) translate(-70 -23.7)"><path d="M33.1 23.7L106.9 23.7L119.4 65.1L20.6 65.1Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-width="1.08" stroke-opacity="0.65"/></g><path d="M34.9 12.9L105.1 12.9C106.1 12.9 106.9 13.7 106.9 14.7L106.9 21.9C106.9 22.9 106.1 23.7 105.1 23.7L34.9 23.7C33.9 23.7 33.1 22.9 33.1 21.9L33.1 14.7C33.1 13.7 33.9 12.9 34.9 12.9Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M76.3 46.2C76.3 49.7 73.5 52.5 70 52.5C66.5 52.5 63.7 49.7 63.7 46.2C63.7 42.7 66.5 39.9 70 39.9C73.5 39.9 76.3 42.7 76.3 46.2Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u4E0B\u306B\u53CA\u3076\u7BC4\u56F2", "\u652F\u914D\u30FB\u5F71\u97FF"],
    "within": ['<path d="M117.6 39C117.6 54.9 96.3 67.8 70 67.8C43.7 67.8 22.4 54.9 22.4 39C22.4 23.1 43.7 10.2 70 10.2C96.3 10.2 117.6 23.1 117.6 39Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M93.4 46.2C93.4 50.2 90.1 53.4 86.2 53.4C82.2 53.4 79 50.2 79 46.2C79 42.2 82.2 39 86.2 39C90.1 39 93.4 42.2 93.4 46.2Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u3042\u308B\u7BC4\u56F2\u306E\u4E2D", ""],
    "for": ['<g transform="translate(30 39) scale(1 1) translate(-30 -39)"><path d="M30 39L100 3.9C113.5 25.7 113.5 52.3 100 74.1Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-opacity="0.65" stroke-width="1.08"/></g><g transform="translate(43 39) scale(1 1) translate(-43 -39)"><path d="M43 35.4L62 35.4L62 29.1L80.5 39L62 48.9L62 42.6L43 42.6Z" fill="#247dcc"/></g><circle cx="93.5" cy="39" r="6.8" fill="#69737c"/><g transform="translate(30 39) scale(1 1) translate(-30 -39)"><circle cx="30" cy="39" r="6.8" fill="#247dcc"/></g>', "\u3042\u308B\u65B9\u5411\u3078\u5E83\u304C\u308B", "\u76EE\u7684\u30FB\u76EE\u6A19\u30FB\u4EA4\u63DB\u30FB\u671F\u9593\u306E\u9593\u305A\u3063\u3068"],
    "to": ['<path d="M13.8 39C13.8 41 12.2 42.6 10.2 42.6C8.2 42.6 6.6 41 6.6 39C6.6 37 8.2 35.4 10.2 35.4C12.2 35.4 13.8 37 13.8 39Z" fill="#69737c"/><path d="M21 35.4L96.5 35.4" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 42.6L96.5 42.6" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M89.3 28.2L102.8 39L89.3 49.8" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(118.1 39) scale(1 1) translate(-118.1 -39)"><path d="M102.8 23.7L133.4 23.7L133.4 54.3L102.8 54.3Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u884C\u304D\u7740\u304F\u5148(\u5230\u9054\u70B9)", ""],
    "toward": ['<path d="M110.9 26.4L126.2 26.4C127.2 26.4 128 27.2 128 28.2L128 49.8C128 50.8 127.2 51.6 126.2 51.6L110.9 51.6C109.9 51.6 109.1 50.8 109.1 49.8L109.1 28.2C109.1 27.2 109.9 26.4 110.9 26.4Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g opacity="0.28"><circle cx="14" cy="39" r="5.4" fill="#247dcc"/></g><path d="M23.4 39L75.1 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(75.1 39) scale(1 1) translate(-75.1 -39)"><g transform="translate(75.1 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(86 39) scale(1 1) translate(-86 -39)"><circle cx="86" cy="39" r="5.4" fill="#247dcc"/></g>', "\u305F\u3060\u306E\u65B9\u5411", ""],
    "from": ['<g transform="translate(21 39) scale(1 1) translate(-21 -39)"><circle cx="21" cy="39" r="16.2" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-opacity="0.65" stroke-width="1.08"/></g><g transform="translate(131 39) scale(1 1) translate(-131 -39)" opacity="0.3"><circle cx="131" cy="39" r="5.4" fill="#247dcc"/></g><path d="M32.3 39L120.1 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(120.1 39) scale(1 1) translate(-120.1 -39)"><g transform="translate(120.1 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><circle cx="21" cy="39" r="6.3" fill="#247dcc"/>', "\u8D77\u70B9\u304B\u3089\u96E2\u308C\u308B", "\u8D77\u70B9\u306B\u7126\u70B9"],
    "away": ['<path d="M20.6 38.1L60.2 38.1C61.2 38.1 62 38.9 62 39.9L62 66.9C62 67.9 61.2 68.7 60.2 68.7L20.6 68.7C19.6 68.7 18.8 67.9 18.8 66.9L18.8 39.9C18.8 38.9 19.6 38.1 20.6 38.1Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><circle cx="39.5" cy="53.4" r="7.2" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/><path d="M42.82 42.92L44.17 39.48L45.66 36.11L47.3 32.8L49.1 29.59L51.1 26.48L53.29 23.52L55.71 20.74L58.37 18.18L61.28 15.92L64.44 14.02L67.83 12.57L71.39 11.62L75.06 11.23L78.74 11.39L82.36 12.06L85.87 13.18L89.23 14.7L92.43 16.53L95.47 18.63L98.34 20.95L101.05 23.44L103.62 26.09L106.05 28.86L108.35 31.75L110.54 34.72L112.61 37.77L114.57 40.89L116.44 44.08L118.21 47.31L119.89 50.59" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(119.89 50.59) scale(1 1) translate(-119.89 -50.59)"><g transform="translate(119.89 50.59) rotate(63.5)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(125 62) scale(0.8 0.8) translate(-125 -62)"><circle cx="125" cy="62" r="7" fill="#247dcc"/></g>', "\u7279\u5B9A\u306E\u7269\u30FB\u5834\u6240\u30FB\u4EBA\u304B\u3089\u96E2\u308C\u308B", "\u4E0D\u5728\u30FB\u6E1B\u5C11"],
    "beyond": ['<path d="M67.3 37.2L67.3 69.6" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><circle cx="17" cy="57" r="5.4" fill="#69737c"/><path d="M21.02 48.51L23.06 44.83L25.25 41.25L27.61 37.77L30.14 34.42L32.85 31.21L35.74 28.16L38.82 25.3L42.08 22.66L45.52 20.25L49.15 18.13L52.93 16.32L56.87 14.84L60.92 13.74L65.06 13.04L69.25 12.76L73.45 12.89L77.61 13.45L81.7 14.41L85.68 15.75L89.52 17.44L93.2 19.46L96.71 21.77L100.04 24.33L103.18 27.12L106.14 30.1L108.91 33.26L111.51 36.56L113.93 40L116.18 43.54L118.27 47.18" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(118.27 47.18) scale(1 1) translate(-118.27 -47.18)"><g transform="translate(118.27 47.18) rotate(61.37)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(123 57) scale(1 1) translate(-123 -57)"><circle cx="123" cy="57" r="5.4" fill="#247dcc"/></g>', "\u5883\u754C\u7DDA\u3092\u8D8A\u3048\u308B", ""],
    "up": ['<path d="M27.7 66.9L112.3 66.9" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g opacity="0.28"><circle cx="70" cy="59.7" r="5.4" fill="#247dcc"/></g><path d="M70 50.3L70 18.1" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(70 18.1) scale(1 1) translate(-70 -18.1)"><g transform="translate(70 18.1) rotate(-90)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(70 7.2) scale(1 1) translate(-70 -7.2)"><circle cx="70" cy="7.2" r="5.4" fill="#247dcc"/></g>', "\u4E0A\u6607", "\u4E0D\u8DB3\u3092\u88DC\u3046\u30FB\u5B8C\u5168\u306B\u30FB\u63A5\u8FD1"],
    "down": ['<path d="M27.8 67.3L112.2 67.3" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g opacity="0.28"><circle cx="70" cy="7.2" r="5.4" fill="#247dcc"/></g><path d="M70 16.6L70 50.2" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(70 50.2) scale(1 1) translate(-70 -50.2)"><g transform="translate(70 50.2) rotate(90)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(70 61.1) scale(1 1) translate(-70 -61.1)"><circle cx="70" cy="61.1" r="5.4" fill="#247dcc"/></g>', "\u4E0B\u964D", "\u5B8C\u5168\u306B\u30FB\u6D88\u5931\u30FB\u505C\u6B62"],
    "against": ['<g transform="translate(0 0) scale(1 1)"><path d="M86.6 10.7L86.6 67.3" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(0 0) scale(1 1)"><path d="M15.6 39.5L79.4 39.5" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><path d="M74.1 42.7L79.4 39.5L74.1 36.2" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(0 0) scale(1 1)"><path d="M124.4 39.5L91.1 39.5" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><path d="M96.5 36.2L91.1 39.5L96.5 42.7" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g>', "\u5411\u304B\u3044\u5408\u3046\u529B", "\u6B62\u307E\u3063\u3066\u3044\u308B\u3082\u306E\u3067\u3082\u3088\u3044"],
    "into": ['<path d="M132.9 33.2C132.9 44.6 128.1 53.8 122.1 53.8C116.2 53.8 111.3 44.6 111.3 33.2C111.3 21.7 116.2 12.5 122.1 12.5C128.1 12.5 132.9 21.7 132.9 33.2Z" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/><path d="M57.4 60.1L57.4 14.3L83.5 26L83.5 71.8" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><path d="M57.4 14.3L38.5 6.2L38.5 50.2L57.4 60.1Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><path d="M45.7 30.5C45.7 31.5 44.9 32.3 43.9 32.3C42.9 32.3 42.1 31.5 42.1 30.5C42.1 29.5 42.9 28.7 43.9 28.7C44.9 28.7 45.7 29.5 45.7 30.5Z" fill="#69737c"/><g opacity="0.28"><circle cx="12.5" cy="61.9" r="5.4" fill="#247dcc"/></g><path d="M21.59 59.52L111.56 35.96" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(111.56 35.96) scale(1 1) translate(-111.56 -35.96)"><g transform="translate(111.56 35.96) rotate(-14.67)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(122.1 33.2) scale(1 1) translate(-122.1 -33.2)"><circle cx="122.1" cy="33.2" r="5.4" fill="#247dcc"/></g>', "\u4E2D\u306B\u5165\u308A\u8FBC\u3080", "\u6249\u306E\u5411\u3053\u3046\u306E\u5225\u4E16\u754C\u30FB\u5909\u5316"],
    "out": ['<path d="M16.1 11.6L70.9 11.6C71.9 11.6 72.7 12.4 72.7 13.4L72.7 64.6C72.7 65.6 71.9 66.4 70.9 66.4L16.1 66.4C15.1 66.4 14.3 65.6 14.3 64.6L14.3 13.4C14.3 12.4 15.1 11.6 16.1 11.6Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g opacity="0.28"><circle cx="43.5" cy="39" r="5.4" fill="#247dcc"/></g><path d="M52.9 39L119.1 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(119.1 39) scale(1 1) translate(-119.1 -39)"><g transform="translate(119.1 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(130 39) scale(1 1) translate(-130 -39)"><circle cx="130" cy="39" r="5.4" fill="#247dcc"/></g>', "\u4E2D\u304B\u3089\u5916\u3078\u51FA\u308B", "\u51FA\u73FE\u30FB\u5F37\u8ABF\u30FB\u6700\u5F8C\u307E\u3067(\u5B8C\u5168\u306B)\u30FB\u9038\u8131\u30FB\u4E2D\u65AD"],
    "through": ['<g transform="translate(17.9 39) scale(0.87 1) translate(-17.9 -39)"><path d="M28.7 19.2L114.9 19.2C120.9 19.2 125.7 28.1 125.7 39C125.7 49.9 120.9 58.8 114.9 58.8L28.7 58.8C22.7 58.8 17.9 49.9 17.9 39C17.9 28.1 22.7 19.2 28.7 19.2Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g transform="translate(17.9 39) scale(0.87 1) translate(-17.9 -39)"><path d="M39.4 39C39.4 49.9 34.6 58.8 28.7 58.8C22.7 58.8 17.9 49.9 17.9 39C17.9 28.1 22.7 19.2 28.7 19.2C34.6 19.2 39.4 28.1 39.4 39Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g transform="translate(17.9 39) scale(0.87 1) translate(-17.9 -39)"><path d="M125.7 39C125.7 49.9 120.9 58.8 114.9 58.8C109 58.8 104.2 49.9 104.2 39C104.2 28.1 109 19.2 114.9 19.2C120.9 19.2 125.7 28.1 125.7 39Z" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><circle cx="6.2" cy="39" r="4.5" fill="#69737c"/><path d="M13.2 39L121.1 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(121.1 39) scale(1 1) translate(-121.1 -39)"><g transform="translate(121.1 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(132 39) scale(1 1) translate(-132 -39)"><circle cx="132" cy="39" r="5.4" fill="#247dcc"/></g>', "\u5165\u308B\u2192\u901A\u904E\u3059\u308B\u2192\u629C\u3051\u308B", "\u30C8\u30F3\u30CD\u30EB(\u5165\u53E3\u306F\u542B\u307E\u306A\u3044)\u30FB\u904E\u7A0B\u30FB\u7D4C\u9A13\u30FB\u7D42\u4E86\u30FB\u514B\u670D\u30FB\u5B8C\u5168\u306B"],
    "across": ['<path d="M30.4 16.5L127.5 16.5L109.6 61.5L12.5 61.5Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g opacity="0.28"><circle cx="21.5" cy="39" r="4.8" fill="#247dcc"/></g><path d="M30.3 39L108.2 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(108.2 39) scale(1 1) translate(-108.2 -39)"><g transform="translate(108.2 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(118.5 39) scale(1 1) translate(-118.5 -39)"><circle cx="118.5" cy="39" r="4.8" fill="#247dcc"/></g>', "\u7AEF\u304B\u3089\u7AEF\u307E\u3067\u6A2A\u5207\u308B", "\u4EA4\u5DEE\u30FB\u5E45"],
    "along": ['<path d="M7.1 51.6C39.4 12 75.4 64.2 134.7 20.1" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.9 59.7C41.2 20.1 77.2 72.3 136.5 28.2" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g opacity="0.28"><circle cx="7.1" cy="38.6" r="4.6" fill="#247dcc"/></g><path d="M13.02 32.37L15.8 30.09L18.78 28.07L21.93 26.35L25.25 24.96L28.69 23.91L32.21 23.19L35.79 22.78L39.38 22.62L42.98 22.68L46.57 22.9L50.15 23.23L53.73 23.64L57.3 24.09L60.87 24.55L64.44 24.99L68.02 25.38L71.6 25.7L75.19 25.93L78.79 26.06L82.38 26.07L85.98 25.94L89.57 25.66L93.14 25.23L96.69 24.64L100.21 23.89L103.69 22.98L107.13 21.92L110.51 20.71L113.84 19.35L117.12 17.86" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(117.12 17.86) scale(1 1) translate(-117.12 -17.86)"><g transform="translate(117.12 17.86) rotate(-25.59)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(125.98 13.02) scale(1 1) translate(-125.98 -13.02)"><circle cx="125.98" cy="13.02" r="4.6" fill="#247dcc"/></g>', "\u5E73\u884C\u306B\u6CBF\u3063\u3066\u9032\u3080", "\u4E00\u7DD2\u30FB\u4EF2\u304C\u826F\u3044"],
    "about": ['<g transform="translate(70 39) scale(1 1) translate(-70 -39)"><path d="M112.2 39C112.2 53.9 93.3 66 70 66C46.7 66 27.8 53.9 27.8 39C27.8 24.1 46.7 12 70 12C93.3 12 112.2 24.1 112.2 39Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-width="1.08" stroke-opacity="0.65"/></g><path d="M77.2 39C77.2 43 74 46.2 70 46.2C66 46.2 62.8 43 62.8 39C62.8 35 66 31.8 70 31.8C74 31.8 77.2 35 77.2 39Z" fill="#69737c"/><g transform="translate(0 0) scale(1 1)"><path d="M46.6 29.1C46.6 31.1 45 32.7 43 32.7C41 32.7 39.4 31.1 39.4 29.1C39.4 27.1 41 25.5 43 25.5C45 25.5 46.6 27.1 46.6 29.1Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g><g transform="translate(0 0) scale(1 1)"><path d="M97 50.7C97 52.7 95.4 54.3 93.4 54.3C91.4 54.3 89.8 52.7 89.8 50.7C89.8 48.7 91.4 47.1 93.4 47.1C95.4 47.1 97 48.7 97 50.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g><g transform="translate(0 0) scale(1 1)"><path d="M106 24.6C106 26.6 104.3 28.2 102.4 28.2C100.4 28.2 98.8 26.6 98.8 24.6C98.8 22.6 100.4 21 102.4 21C104.3 21 106 22.6 106 24.6Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g><g transform="translate(0 0) scale(1 1)"><path d="M58.3 57C58.3 59 56.7 60.6 54.7 60.6C52.7 60.6 51.1 59 51.1 57C51.1 55 52.7 53.4 54.7 53.4C56.7 53.4 58.3 55 58.3 57Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>', "\u301C\u306E\u5468\u8FBA", ""],
    "around": ['<path d="M77.4 37.9C77.4 42.3 73.7 46 69.3 46C64.8 46 61.2 42.3 61.2 37.9C61.2 33.4 64.8 29.8 69.3 29.8C73.7 29.8 77.4 33.4 77.4 37.9Z" fill="#69737c"/><g opacity="0.28"><circle cx="69.7" cy="8.5" r="5.4" fill="#247dcc"/></g><path d="M79.04 9.44L84.16 10.79L89.08 12.76L93.7 15.35L97.91 18.57L101.57 22.39L104.52 26.79L106.58 31.67L107.61 36.86L107.5 42.15L106.27 47.3L104.02 52.09L100.92 56.39L97.14 60.1L92.84 63.19L88.16 65.66L83.19 67.51L78.04 68.76L72.78 69.4L67.48 69.45L62.21 68.9L57.04 67.76L52.03 66L47.3 63.63L42.92 60.64L39.05 57.03L35.83 52.83L33.43 48.11L32.03 43L31.73 37.72L32.57 32.49" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(32.57 32.49) scale(1 1) translate(-32.57 -32.49)"><g transform="translate(32.57 32.49) rotate(-75.18)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(37.47 22.84) scale(1 1) translate(-37.47 -22.84)"><circle cx="37.47" cy="22.84" r="5.4" fill="#247dcc"/></g>', "\u5468\u8FBA\u3092\u3050\u308B\u3063\u3068\u56DE\u308B", "\u5186\u30FB\u6642\u8A08\u30FB\u89D2\u3092\u66F2\u304C\u308B"],
    "between": ['<g transform="translate(0 0) scale(1 1)"><path d="M22.1 18.5L44.4 18.5C45.3 18.5 46.1 19.3 46.1 20.2L46.1 57.8C46.1 58.7 45.3 59.5 44.4 59.5L22.1 59.5C21.2 59.5 20.4 58.7 20.4 57.8L20.4 20.2C20.4 19.3 21.2 18.5 22.1 18.5Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/></g><g transform="translate(0 0) scale(1 1)"><path d="M95.6 18.5L117.8 18.5C118.8 18.5 119.6 19.3 119.6 20.2L119.6 57.8C119.6 58.7 118.8 59.5 117.8 59.5L95.6 59.5C94.7 59.5 93.9 58.7 93.9 57.8L93.9 20.2C93.9 19.3 94.7 18.5 95.6 18.5Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/></g><path d="M46.1 38.1L93.9 38.1" stroke="#69737c" stroke-width="1.283333" stroke-dasharray="3.422222 3.422222"/><g transform="translate(0 0) scale(1 1)"><path d="M76.8 38.1C76.8 41.9 73.8 45 70 45C66.2 45 63.2 41.9 63.2 38.1C63.2 34.4 66.2 31.3 70 31.3C73.8 31.3 76.8 34.4 76.8 38.1Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>', "\u4E21\u5074\u304C\u660E\u78BA\u306A\u3082\u306E\u306E\u9593", ""],
    "among": ['<g transform="translate(0 0) scale(1 1)"><path d="M62.3 18.5C62.3 21.3 60 23.6 57.2 23.6C54.3 23.6 52.1 21.3 52.1 18.5C52.1 15.7 54.3 13.4 57.2 13.4C60 13.4 62.3 15.7 62.3 18.5Z" fill="#69737c"/></g><g transform="translate(0 0) scale(1 1)"><path d="M90.5 18.5C90.5 21.3 88.2 23.6 85.4 23.6C82.5 23.6 80.3 21.3 80.3 18.5C80.3 15.7 82.5 13.4 85.4 13.4C88.2 13.4 90.5 15.7 90.5 18.5Z" fill="#69737c"/></g><g transform="translate(0 0) scale(1 1)"><path d="M52.1 39C52.1 41.8 49.8 44.1 46.9 44.1C44.1 44.1 41.8 41.8 41.8 39C41.8 36.2 44.1 33.9 46.9 33.9C49.8 33.9 52.1 36.2 52.1 39Z" fill="#69737c"/></g><g transform="translate(0 0) scale(1 1)"><path d="M98.2 41.6C98.2 44.4 95.9 46.7 93.1 46.7C90.2 46.7 87.9 44.4 87.9 41.6C87.9 38.7 90.2 36.4 93.1 36.4C95.9 36.4 98.2 38.7 98.2 41.6Z" fill="#69737c"/></g><g transform="translate(0 0) scale(1 1)"><path d="M65.7 59.5C65.7 62.3 63.4 64.6 60.6 64.6C57.8 64.6 55.5 62.3 55.5 59.5C55.5 56.7 57.8 54.4 60.6 54.4C63.4 54.4 65.7 56.7 65.7 59.5Z" fill="#69737c"/></g><g transform="translate(0 0) scale(1 1)"><path d="M90.5 58.7C90.5 61.5 88.2 63.8 85.4 63.8C82.5 63.8 80.3 61.5 80.3 58.7C80.3 55.8 82.5 53.5 85.4 53.5C88.2 53.5 90.5 55.8 90.5 58.7Z" fill="#69737c"/></g><g transform="translate(0 0) scale(1 1)"><path d="M79.4 38.1C79.4 41.9 76.3 45 72.6 45C68.8 45 65.7 41.9 65.7 38.1C65.7 34.4 68.8 31.3 72.6 31.3C76.3 31.3 79.4 34.4 79.4 38.1Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>', "\u3054\u3061\u3083\u3054\u3061\u3083\u3057\u305F\u3082\u306E\u306E\u9593", ""],
    "as": ['<g transform="translate(33.25 39) scale(1 1) translate(-33.25 -39)"><path d="M44.4 39C44.4 45.1 39.4 50.1 33.3 50.1C27.1 50.1 22.1 45.1 22.1 39C22.1 32.9 27.1 27.9 33.3 27.9C39.4 27.9 44.4 32.9 44.4 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g><g transform="translate(58.9 39) scale(1 1) translate(-58.9 -39)"><path d="M58.9 34.7L81.1 34.7" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/><path d="M58.9 43.3L81.1 43.3" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(106.75 39) scale(1 1) translate(-106.75 -39)"><path d="M117.9 39C117.9 45.1 112.9 50.1 106.7 50.1C100.6 50.1 95.6 45.1 95.6 39C95.6 32.9 100.6 27.9 106.7 27.9C112.9 27.9 117.9 32.9 117.9 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>', "\u30A4\u30B3\u30FC\u30EB", ""],
    "with": ['<g transform="translate(70 39) scale(1 1) translate(-70 -39)"><path d="M115.3 39C115.3 51.7 95 62.1 70 62.1C45 62.1 24.7 51.7 24.7 39C24.7 26.3 45 15.9 70 15.9C95 15.9 115.3 26.3 115.3 39Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/></g><g transform="translate(0 0) scale(1 1)"><path d="M64.9 39C64.9 43.7 61 47.5 56.3 47.5C51.6 47.5 47.8 43.7 47.8 39C47.8 34.3 51.6 30.5 56.3 30.5C61 30.5 64.9 34.3 64.9 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g><g transform="translate(0 0) scale(1 1)"><path d="M92.2 39C92.2 43.7 88.4 47.5 83.7 47.5C79 47.5 75.1 43.7 75.1 39C75.1 34.3 79 30.5 83.7 30.5C88.4 30.5 92.2 34.3 92.2 39Z" fill="#69737c"/></g>', "\u4E00\u7DD2\u306B\u3044\u308B", "\u301C\u306B\u5BFE\u3057\u3066\u30FB\u4E00\u65B9\u901A\u884C\u30FB\u5BFE\u7ACB"],
    "of": ['<path d="M62.4 39L83.4 24.3C77 15.1 65.3 11.2 54.7 14.6C44 17.9 36.8 27.8 36.8 39C36.8 50.2 44 60.1 54.7 63.4C65.3 66.8 77 62.9 83.4 53.7Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M76.1 39L97.1 24.3C103.2 33.1 103.2 44.9 97.1 53.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>', "\u5168\u4F53\u3068\u4E00\u90E8\u5206\u306E\u3064\u306A\u304C\u308A", "\u6240\u6709\u30FB\u5206\u96E2(\u4E00\u90E8\u304C\u3064\u306A\u304C\u308B)\u30FB\u540C\u3058\u6750\u8CEA"],
    "without": ['<path d="M105.5 39C105.5 45.6 100.1 51 93.5 51C86.9 51 81.5 45.6 81.5 39C81.5 32.4 86.9 27 93.5 27C100.1 27 105.5 32.4 105.5 39Z" stroke="#69737c" stroke-width="1.283333" stroke-dasharray="3.422222 3.422222"/><path d="M84.1 29.6L102.9 48.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(1.9 0) scale(1 1)"><path d="M51.6 39C51.6 43.7 47.8 47.5 43.1 47.5C38.4 47.5 34.5 43.7 34.5 39C34.5 34.3 38.4 30.5 43.1 30.5C47.8 30.5 51.6 34.3 51.6 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>', "\u4E00\u7DD2\u306B\u3044\u306A\u3044", ""],
    "besides": ['<path d="M48.6 39C48.6 44.7 44 49.3 38.4 49.3C32.7 49.3 28.1 44.7 28.1 39C28.1 33.3 32.7 28.7 38.4 28.7C44 28.7 48.6 33.3 48.6 39Z" fill="#69737c"/><g transform="translate(70.9 39) scale(1 1) translate(-70.9 -39)"><path d="M62.3 39L79.4 39" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/><path d="M70.9 30.5L70.9 47.5" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(0 0) scale(1 1)"><path d="M111.9 39C111.9 44.7 107.3 49.3 101.6 49.3C96 49.3 91.4 44.7 91.4 39C91.4 33.3 96 28.7 101.6 28.7C107.3 28.7 111.9 33.3 111.9 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>', "\u30D7\u30E9\u30B9\u30FB\u52A0\u3048\u308B", ""],
    "aside from": ['<path d="M21.7 18.9L69.6 18.9C70.5 18.9 71.3 19.7 71.3 20.6L71.3 57.4C71.3 58.3 70.5 59.1 69.6 59.1L21.7 59.1C20.8 59.1 20 58.3 20 57.4L20 20.6C20 19.7 20.8 18.9 21.7 18.9Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/><g opacity="0.45"><circle cx="45.6" cy="39" r="5.2" fill="#247dcc"/></g><path d="M54.8 39L113.3 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(113.3 39) scale(1 1) translate(-113.3 -39)"><g transform="translate(113.3 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(124 39) scale(1 1) translate(-124 -39)"><circle cx="124" cy="39" r="5.2" fill="#247dcc"/></g>', "\u8D77\u70B9\u304B\u3089\u30B5\u30A4\u30C9\u306B\u96E2\u3059", ""],
    "apart from": ['<path d="M25.1 18.9L73 18.9C73.9 18.9 74.7 19.7 74.7 20.6L74.7 57.4C74.7 58.3 73.9 59.1 73 59.1L25.1 59.1C24.2 59.1 23.4 58.3 23.4 57.4L23.4 20.6C23.4 19.7 24.2 18.9 25.1 18.9Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/><path d="M61 28.3L73 28.3C73.9 28.3 74.7 29.1 74.7 30L74.7 45.4C74.7 46.4 73.9 47.1 73 47.1L61 47.1C60.1 47.1 59.3 46.4 59.3 45.4L59.3 30C59.3 29.1 60.1 28.3 61 28.3Z" stroke="#69737c" stroke-width="1.283333" stroke-dasharray="3.422222 3.422222"/><path d="M80.7 37.7L96.9 37.7" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/><path d="M91.8 40.8L96.9 37.7L91.8 34.6" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M102.9 28.3L114.9 28.3C115.8 28.3 116.6 29.1 116.6 30L116.6 45.4C116.6 46.4 115.8 47.1 114.9 47.1L102.9 47.1C101.9 47.1 101.2 46.4 101.2 45.4L101.2 30C101.2 29.1 101.9 28.3 102.9 28.3Z" fill="#247dcc" fill-opacity="0.12"/><path d="M102.9 28.3L114.9 28.3C115.8 28.3 116.6 29.1 116.6 30L116.6 45.4C116.6 46.4 115.8 47.1 114.9 47.1L102.9 47.1C101.9 47.1 101.2 46.4 101.2 45.4L101.2 30C101.2 29.1 101.9 28.3 102.9 28.3Z" stroke="#247dcc" stroke-width="1.026667" stroke-opacity="0.65"/></g>', "\u8D77\u70B9\u304B\u3089\u4E00\u90E8\u5206\u304C\u96E2\u308C\u308B", ""],
    "until": ['<path d="M12.7 42.4L124.7 42.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M117.8 42.4L127.3 42.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M122.2 45.5L127.3 42.4L122.2 39.3" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(0 0) scale(1 1)"><path d="M103.3 22.8L103.3 55.2" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(23 42.4) scale(1 1) translate(-23 -42.4)"><path d="M27.3 42.4C27.3 44.8 25.4 46.7 23 46.7C20.6 46.7 18.7 44.8 18.7 42.4C18.7 40.1 20.6 38.1 23 38.1C25.4 38.1 27.3 40.1 27.3 42.4Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g><path d="M23 42.4L103.3 42.4" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(74.5 0) scale(1 1)"><circle cx="23" cy="42.4" r="4.3" fill="#247dcc"/></g>', "\u57FA\u6E96\u3068\u306A\u308B\u6642\u70B9\u307E\u3067\u305A\u3063\u3068", ""],
    "during": ['<path d="M12.7 39L124.7 39" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M117.9 39L127.3 39" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M122.2 42.1L127.3 39L122.2 35.9" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(24.7 39) scale(1 1) translate(-24.7 -39)"><path d="M26.4 27L111.9 27C112.8 27 113.6 27.8 113.6 28.7L113.6 49.3C113.6 50.2 112.8 51 111.9 51L26.4 51C25.5 51 24.7 50.2 24.7 49.3L24.7 28.7C24.7 27.8 25.5 27 26.4 27Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-width="1.026667" stroke-opacity="0.65"/></g><g transform="translate(74.3 39) scale(1 1) translate(-74.3 -39)"><path d="M80.3 39C80.3 42.3 77.6 45 74.3 45C71 45 68.3 42.3 68.3 39C68.3 35.7 71 33 74.3 33C77.6 33 80.3 35.7 80.3 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>', "\u9014\u4E2D\u306E\u3069\u3053\u304B", ""],
    "since": ['<path d="M12.7 45.4L124.7 45.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M117.9 45.4L127.3 45.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M122.2 48.5L127.3 45.4L122.2 42.3" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(33.25 45.4) scale(1 1) translate(-33.25 -45.4)"><path d="M33.3 33.4L29.8 26.6M39.2 34.3L44.4 28.3M25.6 36L17.9 33.4" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(33.25 45.4) scale(1 1) translate(-33.25 -45.4)"><circle cx="33.25" cy="45.4" r="5.9" fill="#247dcc"/></g><path d="M42.15 45.4L103.2 45.4" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(103.2 45.4) scale(1 1) translate(-103.2 -45.4)"><g transform="translate(103.2 45.4) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(113 45.4) scale(1 1) translate(-113 -45.4)"><circle cx="113" cy="45.4" r="4.3" fill="#247dcc"/></g>', "\u8D77\u70B9\u304B\u3089\u305A\u3063\u3068\u7D9A\u304F", "\u539F\u56E0\u30FB\u30AD\u30C3\u30AB\u30B1"],
    "after": ['<g transform="translate(11 0) scale(1 1)"><path d="M117.4 39C117.4 43.7 113.6 47.5 108.9 47.5C104.2 47.5 100.3 43.7 100.3 39C100.3 34.3 104.2 30.5 108.9 30.5C113.6 30.5 117.4 34.3 117.4 39Z" fill="#69737c"/></g><g opacity="0.28"><circle cx="16" cy="39" r="6.8" fill="#247dcc"/></g><path d="M26.8 39L74.7 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(74.7 39) scale(1 1) translate(-74.7 -39)"><g transform="translate(74.7 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(87 39) scale(1 1) translate(-87 -39)"><circle cx="87" cy="39" r="6.8" fill="#247dcc"/></g>', "\u5F8C\u308D\u304B\u3089\u8FFD\u3044\u304B\u3051\u308B", ""],
    "before": ['<g transform="translate(112.3 39) scale(1 1) translate(-112.3 -39)"><path d="M122.6 39C122.6 44.7 118 49.3 112.3 49.3C106.6 49.3 102 44.7 102 39C102 33.3 106.6 28.7 112.3 28.7C118 28.7 122.6 33.3 122.6 39Z" stroke="#69737c" stroke-width="1.283333" stroke-dasharray="3.422222 3.422222"/></g><path d="M99 39L30.7 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(30.7 39) scale(1 1) translate(-30.7 -39)"><g transform="translate(30.7 39) rotate(180)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g transform="translate(18 39) scale(1 1) translate(-18 -39)"><circle cx="18" cy="39" r="7.2" fill="#247dcc"/></g>', "\u4ECA\u3092\u57FA\u6E96\u306B\u904E\u53BB\u3092\u898B\u308B", ""],
    "for me": ['<g transform="translate(30 39) scale(1 1) translate(-30 -39)"><path d="M30 39L100 3.9C113.5 25.7 113.5 52.3 100 74.1Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-opacity="0.65" stroke-width="1.08"/></g><g transform="translate(43 39) scale(1 1) translate(-43 -39)"><path d="M43 35.4L62 35.4L62 29.1L80.5 39L62 48.9L62 42.6L43 42.6Z" fill="#247dcc"/></g><g transform="translate(30 39) scale(1 1) translate(-30 -39)"><circle cx="30" cy="39" r="6.8" fill="#69737c"/></g><g transform="translate(93.5 39) scale(1 1) translate(-93.5 -39)"><circle cx="93.5" cy="39" r="6.8" fill="#247dcc"/></g>', "\u5E83\u304C\u3063\u305F\u5148\u306B\u81EA\u5206\u304C\u3044\u308B", "\u308F\u305F\u3057\u306B\u306F\u30FB\u308F\u305F\u3057\u306E\u305F\u3081\u306B"]
  };

  // core/coremotion_data.js
  var COREMOTION = {
    "on": '<style>.cm-on-p{animation:cm-on-p var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-on-p{0%{transform:translate(0px,0px)}28%{transform:translate(0px,0px)}32%{transform:translate(5px,0px)}37%{transform:translate(-1.5px,0px)}42%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-on-b{animation:cm-on-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:76.7px 39px}@keyframes cm-on-b{0%{transform:translate(-46px,0px) scale(1)}6%{transform:translate(-46px,0px) scale(1);animation-timing-function:cubic-bezier(.5,0,.9,.5)}28%{transform:translate(0px,0px) scale(1);animation-timing-function:cubic-bezier(.2,.7,.3,1)}32%{transform:translate(5px,0px) scale(0.84,1.1)}37%{transform:translate(-1.5px,0px) scale(1.03,1)}42%{transform:translate(0px,0px) scale(1)}100%{transform:translate(0px,0px) scale(1)}}</style><g class="cm-on-p"><path d="M78.5 9.3L84.8 9.3C85.8 9.3 86.6 10.1 86.6 11.1L86.6 66.9C86.6 67.9 85.8 68.7 84.8 68.7L78.5 68.7C77.5 68.7 76.7 67.9 76.7 66.9L76.7 11.1C76.7 10.1 77.5 9.3 78.5 9.3Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g class="cm-on-b"><path d="M76.7 39C76.7 45.5 71.5 50.7 65.1 50.7C58.6 50.7 53.4 45.5 53.4 39C53.4 32.5 58.6 27.3 65.1 27.3C71.5 27.3 76.7 32.5 76.7 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "off": '<style>.cm-off-p{animation:cm-off-p var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-off-p{0%{transform:translate(0px,0px)}12%{transform:translate(0px,0px)}19%{transform:translate(0px,2.5px)}24%{transform:translate(0px,-1.5px)}30%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-off-g{animation:cm-off-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-off-g{0%{opacity:0}20%{opacity:0}27%{opacity:1}100%{opacity:1}}.cm-off-l{animation:cm-off-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-off-l{0%{opacity:0;stroke-dashoffset:1}20%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}21.93%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}23.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}25.79%{opacity:0;stroke-dashoffset:0.97;animation-timing-function:linear}27.71%{opacity:1;stroke-dashoffset:0.89;animation-timing-function:linear}29.64%{opacity:1;stroke-dashoffset:0.8;animation-timing-function:linear}31.57%{opacity:1;stroke-dashoffset:0.71;animation-timing-function:linear}33.5%{opacity:1;stroke-dashoffset:0.62;animation-timing-function:linear}35.43%{opacity:1;stroke-dashoffset:0.53;animation-timing-function:linear}37.36%{opacity:1;stroke-dashoffset:0.44;animation-timing-function:linear}39.29%{opacity:1;stroke-dashoffset:0.35;animation-timing-function:linear}41.21%{opacity:1;stroke-dashoffset:0.27;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.18;animation-timing-function:linear}45.07%{opacity:1;stroke-dashoffset:0.09;animation-timing-function:linear}47%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-off-h{animation:cm-off-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:118px 41.95px}@keyframes cm-off-h{0%{transform:translate(-68.77px,-9.07px) rotate(-138.14deg);opacity:0}20%{transform:translate(-68.77px,-9.07px) rotate(-138.14deg);opacity:0;animation-timing-function:linear}21.93%{transform:translate(-68.77px,-9.07px) rotate(-138.14deg);opacity:0;animation-timing-function:linear}23.86%{transform:translate(-68.77px,-9.07px) rotate(-138.14deg);opacity:0;animation-timing-function:linear}25.79%{transform:translate(-67.8px,-11.48px) rotate(-135.89deg);opacity:0;animation-timing-function:linear}27.71%{transform:translate(-63.81px,-19.36px) rotate(-127.56deg);opacity:1;animation-timing-function:linear}29.64%{transform:translate(-58.57px,-26.45px) rotate(-116.74deg);opacity:1;animation-timing-function:linear}31.57%{transform:translate(-51.91px,-32.21px) rotate(-102.14deg);opacity:1;animation-timing-function:linear}33.5%{transform:translate(-43.88px,-35.8px) rotate(-82.99deg);opacity:1;animation-timing-function:linear}35.43%{transform:translate(-35.12px,-36.4px) rotate(-62.47deg);opacity:1;animation-timing-function:linear}37.36%{transform:translate(-26.68px,-33.94px) rotate(-43.71deg);opacity:1;animation-timing-function:linear}39.29%{transform:translate(-19.26px,-29.18px) rotate(-29.43deg);opacity:1;animation-timing-function:linear}41.21%{transform:translate(-13.02px,-22.95px) rotate(-18.94deg);opacity:1;animation-timing-function:linear}43.14%{transform:translate(-7.83px,-15.81px) rotate(-10.99deg);opacity:1;animation-timing-function:linear}45.07%{transform:translate(-3.54px,-8.09px) rotate(-4.91deg);opacity:1;animation-timing-function:linear}47%{transform:translate(0px,0px) rotate(0deg);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px) rotate(0deg);opacity:1}}.cm-off-b{animation:cm-off-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:122px 54px}@keyframes cm-off-b{0%{transform:translate(-76px,-10.4px) scale(1)}8%{transform:translate(-76px,-10.4px) scale(1)}18%{transform:translate(-76px,-8.8px) scale(1.14,0.8)}20%{transform:translate(-76px,-10.4px) scale(1);animation-timing-function:linear}21.93%{transform:translate(-73.58px,-18.89px) scale(1);animation-timing-function:linear}23.86%{transform:translate(-70.2px,-27.05px) scale(1);animation-timing-function:linear}25.79%{transform:translate(-65.69px,-34.63px) scale(1);animation-timing-function:linear}27.71%{transform:translate(-59.84px,-41.23px) scale(1);animation-timing-function:linear}29.64%{transform:translate(-52.55px,-46.16px) scale(1);animation-timing-function:linear}31.57%{transform:translate(-44.08px,-48.51px) scale(1);animation-timing-function:linear}33.5%{transform:translate(-35.33px,-47.71px) scale(1);animation-timing-function:linear}35.43%{transform:translate(-27.29px,-44.13px) scale(1);animation-timing-function:linear}37.36%{transform:translate(-20.39px,-38.64px) scale(1);animation-timing-function:linear}39.29%{transform:translate(-14.63px,-31.96px) scale(1);animation-timing-function:linear}41.21%{transform:translate(-9.86px,-24.53px) scale(1);animation-timing-function:linear}43.14%{transform:translate(-5.91px,-16.63px) scale(1);animation-timing-function:linear}45.07%{transform:translate(-2.66px,-8.42px) scale(1);animation-timing-function:linear}47%{transform:translate(0px,0px) scale(1);animation-timing-function:linear}51%{transform:translate(0px,0px) scale(1.12,0.86)}56%{transform:translate(0px,0px) scale(1)}100%{transform:translate(0px,0px) scale(1)}}</style><g class="cm-off-p"><path d="M13.8 51.6L87 51.6C88 51.6 88.8 52.4 88.8 53.4L88.8 60.6C88.8 61.6 88 62.4 87 62.4L13.8 62.4C12.8 62.4 12 61.6 12 60.6L12 53.4C12 52.4 12.8 51.6 13.8 51.6Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g class="cm-off-g"><circle cx="46" cy="43.6" r="7.2" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g class="cm-off-l"><path pathLength="1" d="M49.23 32.88L50.48 29.8L51.88 26.79L53.45 23.85L55.18 21.02L57.1 18.3L59.21 15.74L61.53 13.35L64.05 11.19L66.79 9.29L69.71 7.72L72.81 6.52L76.04 5.74L79.35 5.4L82.67 5.53L85.94 6.1L89.12 7.08L92.16 8.42L95.04 10.08L97.76 11.99L100.31 14.13L102.69 16.45L104.91 18.92L106.98 21.52L108.92 24.23L110.71 27.03L112.39 29.9L113.95 32.84L115.4 35.83L116.74 38.87L118 41.95" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-off-h"><g transform="translate(118 41.95) rotate(68.82)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-off-b"><circle cx="122" cy="54" r="7.2" fill="#247dcc"/></g>',
    "in": '<style>.cm-in-k{animation:cm-in-k var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-in-k{0%{transform:translate(0px,0px)}34%{transform:translate(0px,0px)}38%{transform:translate(0px,1.8px)}43%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-in-b{animation:cm-in-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-in-b{0%{transform:translate(0px,-50px);opacity:0}6%{transform:translate(0px,-50px);opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.5)}34%{transform:translate(0px,4px);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}39%{transform:translate(0px,-5px);opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.5)}44%{transform:translate(0px,1.5px);opacity:1}48%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-in-e{animation:cm-in-e var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-in-e{0%{transform:translate(0px,0px)}34%{transform:translate(0px,0px)}38%{transform:translate(0px,1.8px)}43%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><g class="cm-in-k"><path d="M33.6 17.4L86.6 17.4L106.4 30L106.4 60.6L53.4 60.6L33.6 48Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><path d="M86.6 17.4L86.6 48L106.4 60.6M33.6 48L86.6 48" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g class="cm-in-b"><path d="M78.5 41.7C78.5 45.7 75.3 48.9 71.3 48.9C67.4 48.9 64.2 45.7 64.2 41.7C64.2 37.7 67.4 34.5 71.3 34.5C75.3 34.5 78.5 37.7 78.5 41.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g><g class="cm-in-e"><path d="M33.6 17.4L53.4 30L106.4 30M53.4 30L53.4 60.6" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g>',
    "at": '<style>.cm-at-v{animation:cm-at-v var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 39.4px}@keyframes cm-at-v{0%{transform:scale(1.45);opacity:0.35}6%{transform:scale(1.45);opacity:0.35;animation-timing-function:cubic-bezier(.45,0,.35,1)}30%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-at-h{animation:cm-at-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 39.4px}@keyframes cm-at-h{0%{transform:scale(1.35);opacity:0.35}6%{transform:scale(1.35);opacity:0.35;animation-timing-function:cubic-bezier(.45,0,.35,1)}30%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-at-r{animation:cm-at-r var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 39.4px}@keyframes cm-at-r{0%{transform:scale(0.4);opacity:0}33%{transform:scale(0.4);opacity:0}34%{transform:scale(0.5);opacity:0.9;animation-timing-function:cubic-bezier(.2,.7,.3,1)}52%{transform:scale(1.5);opacity:0}100%{transform:scale(1.5);opacity:0}}.cm-at-b{animation:cm-at-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 39.4px}@keyframes cm-at-b{0%{transform:scale(3.4);opacity:0}6%{transform:scale(3.4);opacity:0.15;animation-timing-function:cubic-bezier(.5,0,.9,.5)}33%{transform:scale(0.8);opacity:1}39%{transform:scale(1.2);opacity:1}44%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}</style><g class="cm-at-v"><path d="M70 14.3L70 63.7" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g class="cm-at-h"><path d="M43 39.4L97 39.4" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g class="cm-at-r"><circle cx="70" cy="39.4" r="13" stroke="#247dcc" stroke-width="2"/></g><g class="cm-at-b"><path d="M76.3 39.4C76.3 42.9 73.5 45.7 70 45.7C66.5 45.7 63.7 42.9 63.7 39.4C63.7 36 66.5 33.2 70 33.2C73.5 33.2 76.3 36 76.3 39.4Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "by": '<style>.cm-by-b{animation:cm-by-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-by-b{0%{transform:translate(-44px,0px)}6%{transform:translate(-44px,0px);animation-timing-function:cubic-bezier(.2,.6,.2,1)}36%{transform:translate(3px,0px)}42%{transform:translate(0px,0px)}54%{transform:translate(0px,0px)}61%{transform:translate(2px,0px)}68%{transform:translate(0px,0px)}75%{transform:translate(2px,0px)}82%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><path d="M60.6 18.8L97.4 18.8C98.4 18.8 99.2 19.6 99.2 20.6L99.2 57.4C99.2 58.4 98.4 59.2 97.4 59.2L60.6 59.2C59.6 59.2 58.8 58.4 58.8 57.4L58.8 20.6C58.8 19.6 59.6 18.8 60.6 18.8Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-by-b"><path d="M53.4 41.2C53.4 44.7 50.6 47.5 47.1 47.5C43.6 47.5 40.8 44.7 40.8 41.2C40.8 37.8 43.6 35 47.1 35C50.6 35 53.4 37.8 53.4 41.2Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "beside": '<style>.cm-beside-p{animation:cm-beside-p var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-beside-p{0%{transform:translate(0px,0px)}44%{transform:translate(0px,0px)}50%{transform:translate(0px,-3.5px)}56%{transform:translate(0px,0px)}62%{transform:translate(0px,-3.5px)}68%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-beside-b{animation:cm-beside-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-beside-b{0%{transform:translate(46px,0px)}6%{transform:translate(46px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}36%{transform:translate(0px,0px)}44%{transform:translate(0px,0px)}50%{transform:translate(0px,-3.5px)}56%{transform:translate(0px,0px)}62%{transform:translate(0px,-3.5px)}68%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><g class="cm-beside-p"><path d="M45.3 17.9L77.6 17.9C78.6 17.9 79.4 18.7 79.4 19.7L79.4 58.3C79.4 59.3 78.6 60.1 77.6 60.1L45.3 60.1C44.3 60.1 43.5 59.3 43.5 58.3L43.5 19.7C43.5 18.7 44.3 17.9 45.3 17.9Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g class="cm-beside-b"><path d="M96.5 39.4C96.5 43.4 93.3 46.6 89.3 46.6C85.4 46.6 82.1 43.4 82.1 39.4C82.1 35.5 85.4 32.3 89.3 32.3C93.3 32.3 96.5 35.5 96.5 39.4Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "above": '<style>.cm-above-b{animation:cm-above-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-above-b{0%{transform:translate(-58px,0px)}6%{transform:translate(-58px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}36%{transform:translate(0px,0px)}47%{transform:translate(0px,-3.5px)}58%{transform:translate(0px,0px)}69%{transform:translate(0px,-3.5px)}80%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><path d="M53.8 46.2L86.2 46.2C87.2 46.2 88 47 88 48L88 59.7C88 60.7 87.2 61.5 86.2 61.5L53.8 61.5C52.8 61.5 52 60.7 52 59.7L52 48C52 47 52.8 46.2 53.8 46.2Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-above-b"><path d="M78.1 23.7C78.1 27.7 74.9 30.9 70.9 30.9C66.9 30.9 63.7 27.7 63.7 23.7C63.7 19.7 66.9 16.5 70.9 16.5C74.9 16.5 78.1 19.7 78.1 23.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "below": '<style>.cm-below-b{animation:cm-below-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-below-b{0%{transform:translate(-58px,0px)}6%{transform:translate(-58px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}36%{transform:translate(0px,0px)}47%{transform:translate(0px,3.5px)}58%{transform:translate(0px,0px)}69%{transform:translate(0px,3.5px)}80%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><path d="M53.8 16.1L86.2 16.1C87.2 16.1 88 16.9 88 17.9L88 29.6C88 30.6 87.2 31.4 86.2 31.4L53.8 31.4C52.8 31.4 52 30.6 52 29.6L52 17.9C52 16.9 52.8 16.1 53.8 16.1Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-below-b"><path d="M78.1 54.7C78.1 58.7 74.9 61.9 70.9 61.9C66.9 61.9 63.7 58.7 63.7 54.7C63.7 50.8 66.9 47.5 70.9 47.5C74.9 47.5 78.1 50.8 78.1 54.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "over": '<style>.cm-over-a{animation:cm-over-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-over-a{0%{clip-path:inset(-9px 100% -9px -9px)}6%{clip-path:inset(-9px 94% -9px -9px);animation-timing-function:linear}46%{clip-path:inset(-9px 0% -9px -9px)}100%{clip-path:inset(-9px 0% -9px -9px)}}.cm-over-b{animation:cm-over-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-over-b{0%{transform:translate(0px,0px);opacity:1}6%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}8.5%{transform:translate(6.3px,-8.3px);opacity:1;animation-timing-function:linear}11%{transform:translate(12.6px,-15.49px);opacity:1;animation-timing-function:linear}13.5%{transform:translate(18.9px,-21.57px);opacity:1;animation-timing-function:linear}16%{transform:translate(25.2px,-26.55px);opacity:1;animation-timing-function:linear}18.5%{transform:translate(31.5px,-30.42px);opacity:1;animation-timing-function:linear}21%{transform:translate(37.8px,-33.19px);opacity:1;animation-timing-function:linear}23.5%{transform:translate(44.1px,-34.85px);opacity:1;animation-timing-function:linear}26%{transform:translate(50.4px,-35.4px);opacity:1;animation-timing-function:linear}28.5%{transform:translate(56.7px,-34.85px);opacity:1;animation-timing-function:linear}31%{transform:translate(63px,-33.19px);opacity:1;animation-timing-function:linear}33.5%{transform:translate(69.3px,-30.42px);opacity:1;animation-timing-function:linear}36%{transform:translate(75.6px,-26.55px);opacity:1;animation-timing-function:linear}38.5%{transform:translate(81.9px,-21.57px);opacity:1;animation-timing-function:linear}41%{transform:translate(88.2px,-15.49px);opacity:1;animation-timing-function:linear}43.5%{transform:translate(94.5px,-8.3px);opacity:1;animation-timing-function:linear}46%{transform:translate(100.8px,0px);opacity:1;animation-timing-function:linear}58%{transform:translate(100.8px,0px);opacity:1}66%{transform:translate(100.8px,0px);opacity:0}100%{transform:translate(100.8px,0px);opacity:0}}</style><path d="M42.1 37.7L97.9 37.7C98.9 37.7 99.7 38.5 99.7 39.5L99.7 68.2C99.7 69.2 98.9 70 97.9 70L42.1 70C41.1 70 40.3 69.2 40.3 68.2L40.3 39.5C40.3 38.5 41.1 37.7 42.1 37.7Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-over-a"><path d="M15.2 45.7C51.7 8 88.3 8 124.8 45.7C127.3 48.2 127.3 52.3 124.8 54.7C122.4 57.2 118.3 57.2 115.8 54.7C85.3 23 54.7 23 24.2 54.7C21.7 57.2 17.6 57.2 15.2 54.7C12.7 52.3 12.7 48.2 15.2 45.7Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-width="1.08" stroke-opacity="0.65"/></g><g class="cm-over-b"><circle cx="19.6" cy="50" r="6.3" fill="#247dcc"/></g>',
    "under": '<style>.cm-under-c{animation:cm-under-c var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 23.7px}@keyframes cm-under-c{0%{transform:scale(1,0);opacity:0}6%{transform:scale(1,0);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}30%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-under-b{animation:cm-under-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-under-b{0%{transform:translate(-72px,6px)}20%{transform:translate(-72px,6px);animation-timing-function:cubic-bezier(.45,0,.35,1)}48%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><g class="cm-under-c"><path d="M33.1 23.7L106.9 23.7L119.4 65.1L20.6 65.1Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-width="1.08" stroke-opacity="0.65"/></g><path d="M34.9 12.9L105.1 12.9C106.1 12.9 106.9 13.7 106.9 14.7L106.9 21.9C106.9 22.9 106.1 23.7 105.1 23.7L34.9 23.7C33.9 23.7 33.1 22.9 33.1 21.9L33.1 14.7C33.1 13.7 33.9 12.9 34.9 12.9Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-under-b"><path d="M76.3 46.2C76.3 49.7 73.5 52.5 70 52.5C66.5 52.5 63.7 49.7 63.7 46.2C63.7 42.7 66.5 39.9 70 39.9C73.5 39.9 76.3 42.7 76.3 46.2Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "within": '<style>.cm-within-b{animation:cm-within-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-within-b{0%{transform:translate(-46px,-8px)}6%{transform:translate(-46px,-8px);animation-timing-function:cubic-bezier(.45,0,.35,1)}20%{transform:translate(-14px,-26px);animation-timing-function:cubic-bezier(.45,0,.35,1)}32%{transform:translate(20px,-9px);animation-timing-function:cubic-bezier(.45,0,.35,1)}44%{transform:translate(-22px,7px);animation-timing-function:cubic-bezier(.45,0,.35,1)}56%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><path d="M117.6 39C117.6 54.9 96.3 67.8 70 67.8C43.7 67.8 22.4 54.9 22.4 39C22.4 23.1 43.7 10.2 70 10.2C96.3 10.2 117.6 23.1 117.6 39Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-within-b"><path d="M93.4 46.2C93.4 50.2 90.1 53.4 86.2 53.4C82.2 53.4 79 50.2 79 46.2C79 42.2 82.2 39 86.2 39C90.1 39 93.4 42.2 93.4 46.2Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "for": '<style>.cm-for-c{animation:cm-for-c var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:30px 39px}@keyframes cm-for-c{0%{transform:scale(0.1,0.04);opacity:0}12%{transform:scale(0.1,0.04);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}46%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-for-a{animation:cm-for-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:43px 39px}@keyframes cm-for-a{0%{transform:scale(0.05,0.4);opacity:0}12%{transform:scale(0.05,0.4);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}46%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-for-g{animation:cm-for-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-for-g{0%{opacity:0.3}30%{opacity:0.3}42%{opacity:1}100%{opacity:1}}.cm-for-b{animation:cm-for-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:30px 39px}@keyframes cm-for-b{0%{transform:scale(1)}4%{transform:scale(0.82)}13%{transform:scale(1.22)}22%{transform:scale(1)}100%{transform:scale(1)}}</style><g class="cm-for-c"><path d="M30 39L100 3.9C113.5 25.7 113.5 52.3 100 74.1Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-opacity="0.65" stroke-width="1.08"/></g><g class="cm-for-a"><path d="M43 35.4L62 35.4L62 29.1L80.5 39L62 48.9L62 42.6L43 42.6Z" fill="#247dcc"/></g><g class="cm-for-g"><circle cx="93.5" cy="39" r="6.8" fill="#69737c"/></g><g class="cm-for-b"><circle cx="30" cy="39" r="6.8" fill="#247dcc"/></g>',
    "to": '<style>.cm-to-l{animation:cm-to-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-to-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1}6.1%{opacity:1;stroke-dashoffset:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}40%{opacity:1;stroke-dashoffset:0}100%{opacity:1;stroke-dashoffset:0}}.cm-to-h{animation:cm-to-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-to-h{0%{transform:translate(-78px,0px);opacity:0}6%{transform:translate(-78px,0px);opacity:0}6.1%{transform:translate(-78px,0px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}40%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-to-s{animation:cm-to-s var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:118.1px 39px}@keyframes cm-to-s{0%{transform:scale(0.82);opacity:0.45}40%{transform:scale(0.82);opacity:0.45;animation-timing-function:cubic-bezier(.3,1.5,.5,1)}50%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}</style><path d="M13.8 39C13.8 41 12.2 42.6 10.2 42.6C8.2 42.6 6.6 41 6.6 39C6.6 37 8.2 35.4 10.2 35.4C12.2 35.4 13.8 37 13.8 39Z" fill="#69737c"/><g class="cm-to-l"><path pathLength="1" d="M21 35.4L96.5 35.4" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><path pathLength="1" d="M21 42.6L96.5 42.6" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-to-h"><path d="M89.3 28.2L102.8 39L89.3 49.8" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-to-s"><path d="M102.8 23.7L133.4 23.7L133.4 54.3L102.8 54.3Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "toward": '<style>.cm-toward-g{animation:cm-toward-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-toward-g{0%{opacity:0}6%{opacity:0}13%{opacity:0.28}100%{opacity:0.28}}.cm-toward-l{animation:cm-toward-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-toward-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}8.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}11.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}14.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}20.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}23.14%{opacity:1;stroke-dashoffset:0.88;animation-timing-function:linear}26%{opacity:1;stroke-dashoffset:0.7;animation-timing-function:linear}28.86%{opacity:1;stroke-dashoffset:0.51;animation-timing-function:linear}31.71%{opacity:1;stroke-dashoffset:0.36;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.23;animation-timing-function:linear}37.43%{opacity:1;stroke-dashoffset:0.13;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.06;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}46%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-toward-h{animation:cm-toward-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:75.1px 39px}@keyframes cm-toward-h{0%{transform:translate(-51.7px,0px);opacity:0}6%{transform:translate(-51.7px,0px);opacity:0;animation-timing-function:linear}8.86%{transform:translate(-51.7px,0px);opacity:0;animation-timing-function:linear}11.71%{transform:translate(-51.7px,0px);opacity:0;animation-timing-function:linear}14.57%{transform:translate(-51.7px,0px);opacity:0;animation-timing-function:linear}17.43%{transform:translate(-51.7px,0px);opacity:0;animation-timing-function:linear}20.29%{transform:translate(-51.7px,0px);opacity:0;animation-timing-function:linear}23.14%{transform:translate(-45.55px,0px);opacity:1;animation-timing-function:linear}26%{transform:translate(-36px,0px);opacity:1;animation-timing-function:linear}28.86%{transform:translate(-26.45px,0px);opacity:1;animation-timing-function:linear}31.71%{transform:translate(-18.37px,0px);opacity:1;animation-timing-function:linear}34.57%{transform:translate(-11.76px,0px);opacity:1;animation-timing-function:linear}37.43%{transform:translate(-6.61px,0px);opacity:1;animation-timing-function:linear}40.29%{transform:translate(-2.94px,0px);opacity:1;animation-timing-function:linear}43.14%{transform:translate(-0.73px,0px);opacity:1;animation-timing-function:linear}46%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-toward-b{animation:cm-toward-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:86px 39px}@keyframes cm-toward-b{0%{transform:translate(-72px,0px)}6%{transform:translate(-72px,0px);animation-timing-function:linear}8.86%{transform:translate(-71.27px,0px);animation-timing-function:linear}11.71%{transform:translate(-69.06px,0px);animation-timing-function:linear}14.57%{transform:translate(-65.39px,0px);animation-timing-function:linear}17.43%{transform:translate(-60.24px,0px);animation-timing-function:linear}20.29%{transform:translate(-53.63px,0px);animation-timing-function:linear}23.14%{transform:translate(-45.55px,0px);animation-timing-function:linear}26%{transform:translate(-36px,0px);animation-timing-function:linear}28.86%{transform:translate(-26.45px,0px);animation-timing-function:linear}31.71%{transform:translate(-18.37px,0px);animation-timing-function:linear}34.57%{transform:translate(-11.76px,0px);animation-timing-function:linear}37.43%{transform:translate(-6.61px,0px);animation-timing-function:linear}40.29%{transform:translate(-2.94px,0px);animation-timing-function:linear}43.14%{transform:translate(-0.73px,0px);animation-timing-function:linear}46%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M110.9 26.4L126.2 26.4C127.2 26.4 128 27.2 128 28.2L128 49.8C128 50.8 127.2 51.6 126.2 51.6L110.9 51.6C109.9 51.6 109.1 50.8 109.1 49.8L109.1 28.2C109.1 27.2 109.9 26.4 110.9 26.4Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-toward-g"><circle cx="14" cy="39" r="5.4" fill="#247dcc"/></g><g class="cm-toward-l"><path pathLength="1" d="M23.4 39L75.1 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-toward-h"><g transform="translate(75.1 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-toward-b"><circle cx="86" cy="39" r="5.4" fill="#247dcc"/></g>',
    "from": '<style>.cm-from-r{animation:cm-from-r var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:21px 39px}@keyframes cm-from-r{0%{transform:scale(0.3);opacity:0}3%{transform:scale(0.3);opacity:0;animation-timing-function:cubic-bezier(.3,1.5,.5,1)}14%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-from-b{animation:cm-from-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:131px 39px}@keyframes cm-from-b{0%{transform:translate(-110px,0px);opacity:0.3}14%{transform:translate(-110px,0px);opacity:0.3;animation-timing-function:linear}16.71%{transform:translate(-108.88px,0px);opacity:0.3;animation-timing-function:linear}19.43%{transform:translate(-105.51px,0px);opacity:0.3;animation-timing-function:linear}22.14%{transform:translate(-99.9px,0px);opacity:0.3;animation-timing-function:linear}24.86%{transform:translate(-92.04px,0px);opacity:0.3;animation-timing-function:linear}27.57%{transform:translate(-81.94px,0px);opacity:0.3;animation-timing-function:linear}30.29%{transform:translate(-69.59px,0px);opacity:0.3;animation-timing-function:linear}33%{transform:translate(-55px,0px);opacity:0.3;animation-timing-function:linear}35.71%{transform:translate(-40.41px,0px);opacity:0.3;animation-timing-function:linear}38.43%{transform:translate(-28.06px,0px);opacity:0.3;animation-timing-function:linear}41.14%{transform:translate(-17.96px,0px);opacity:0.3;animation-timing-function:linear}43.86%{transform:translate(-10.1px,0px);opacity:0.3;animation-timing-function:linear}46.57%{transform:translate(-4.49px,0px);opacity:0.3;animation-timing-function:linear}49.29%{transform:translate(-1.12px,0px);opacity:0.3;animation-timing-function:linear}52%{transform:translate(0px,0px);opacity:0.3;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:0.3}}.cm-from-l{animation:cm-from-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-from-l{0%{opacity:0;stroke-dashoffset:1}14%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}16.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}19.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}22.14%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}24.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}27.57%{opacity:1;stroke-dashoffset:0.93;animation-timing-function:linear}30.29%{opacity:1;stroke-dashoffset:0.79;animation-timing-function:linear}33%{opacity:1;stroke-dashoffset:0.63;animation-timing-function:linear}35.71%{opacity:1;stroke-dashoffset:0.46;animation-timing-function:linear}38.43%{opacity:1;stroke-dashoffset:0.32;animation-timing-function:linear}41.14%{opacity:1;stroke-dashoffset:0.2;animation-timing-function:linear}43.86%{opacity:1;stroke-dashoffset:0.12;animation-timing-function:linear}46.57%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}49.29%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}52%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-from-h{animation:cm-from-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:120.1px 39px}@keyframes cm-from-h{0%{transform:translate(-87.8px,0px);opacity:0}14%{transform:translate(-87.8px,0px);opacity:0;animation-timing-function:linear}16.71%{transform:translate(-87.8px,0px);opacity:0;animation-timing-function:linear}19.43%{transform:translate(-87.8px,0px);opacity:0;animation-timing-function:linear}22.14%{transform:translate(-87.8px,0px);opacity:0;animation-timing-function:linear}24.86%{transform:translate(-87.8px,0px);opacity:0;animation-timing-function:linear}27.57%{transform:translate(-81.94px,0px);opacity:1;animation-timing-function:linear}30.29%{transform:translate(-69.59px,0px);opacity:1;animation-timing-function:linear}33%{transform:translate(-55px,0px);opacity:1;animation-timing-function:linear}35.71%{transform:translate(-40.41px,0px);opacity:1;animation-timing-function:linear}38.43%{transform:translate(-28.06px,0px);opacity:1;animation-timing-function:linear}41.14%{transform:translate(-17.96px,0px);opacity:1;animation-timing-function:linear}43.86%{transform:translate(-10.1px,0px);opacity:1;animation-timing-function:linear}46.57%{transform:translate(-4.49px,0px);opacity:1;animation-timing-function:linear}49.29%{transform:translate(-1.12px,0px);opacity:1;animation-timing-function:linear}52%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}</style><g class="cm-from-r"><circle cx="21" cy="39" r="16.2" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-opacity="0.65" stroke-width="1.08"/></g><g class="cm-from-b"><circle cx="131" cy="39" r="5.4" fill="#247dcc"/></g><g class="cm-from-l"><path pathLength="1" d="M32.3 39L120.1 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-from-h"><g transform="translate(120.1 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><circle cx="21" cy="39" r="6.3" fill="#247dcc"/>',
    "away": '<style>.cm-away-g{animation:cm-away-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-away-g{0%{opacity:0}6%{opacity:0}13%{opacity:1}100%{opacity:1}}.cm-away-l{animation:cm-away-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-away-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}8.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}11.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}14.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}20.29%{opacity:1;stroke-dashoffset:0.9;animation-timing-function:linear}23.14%{opacity:1;stroke-dashoffset:0.77;animation-timing-function:linear}26%{opacity:1;stroke-dashoffset:0.61;animation-timing-function:linear}28.86%{opacity:1;stroke-dashoffset:0.45;animation-timing-function:linear}31.71%{opacity:1;stroke-dashoffset:0.31;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.2;animation-timing-function:linear}37.43%{opacity:1;stroke-dashoffset:0.11;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}46%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-away-h{animation:cm-away-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:119.89px 50.59px}@keyframes cm-away-h{0%{transform:translate(-77.07px,-7.68px) rotate(-133.1deg);opacity:0}6%{transform:translate(-77.07px,-7.68px) rotate(-133.1deg);opacity:0;animation-timing-function:linear}8.86%{transform:translate(-77.07px,-7.68px) rotate(-133.1deg);opacity:0;animation-timing-function:linear}11.71%{transform:translate(-77.07px,-7.68px) rotate(-133.1deg);opacity:0;animation-timing-function:linear}14.57%{transform:translate(-77.07px,-7.68px) rotate(-133.1deg);opacity:0;animation-timing-function:linear}17.43%{transform:translate(-77.07px,-7.68px) rotate(-133.1deg);opacity:0;animation-timing-function:linear}20.29%{transform:translate(-72.75px,-17.49px) rotate(-125.98deg);opacity:1;animation-timing-function:linear}23.14%{transform:translate(-64.21px,-29.83px) rotate(-110.29deg);opacity:1;animation-timing-function:linear}26%{transform:translate(-49.17px,-38.84px) rotate(-75.42deg);opacity:1;animation-timing-function:linear}28.86%{transform:translate(-31.85px,-36.48px) rotate(-38.49deg);opacity:1;animation-timing-function:linear}31.71%{transform:translate(-19.58px,-27.86px) rotate(-19.97deg);opacity:1;animation-timing-function:linear}34.57%{transform:translate(-11.4px,-18.67px) rotate(-10.83deg);opacity:1;animation-timing-function:linear}37.43%{transform:translate(-5.98px,-10.77px) rotate(-5.45deg);opacity:1;animation-timing-function:linear}40.29%{transform:translate(-2.53px,-4.86px) rotate(-2.24deg);opacity:1;animation-timing-function:linear}43.14%{transform:translate(-0.61px,-1.22px) rotate(-0.55deg);opacity:1;animation-timing-function:linear}46%{transform:translate(0px,0px) rotate(0deg);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px) rotate(0deg);opacity:1}}.cm-away-b{animation:cm-away-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:125px 62px}@keyframes cm-away-b{0%{transform:translate(-85.5px,-8.6px) scale(1)}6%{transform:translate(-85.5px,-8.6px) scale(1);animation-timing-function:linear}8.86%{transform:translate(-85.14px,-9.92px) scale(0.99);animation-timing-function:linear}11.71%{transform:translate(-83.97px,-13.86px) scale(0.97);animation-timing-function:linear}14.57%{transform:translate(-81.71px,-20.32px) scale(0.96);animation-timing-function:linear}17.43%{transform:translate(-77.78px,-29.05px) scale(0.94);animation-timing-function:linear}20.29%{transform:translate(-71.02px,-39.33px) scale(0.93);animation-timing-function:linear}23.14%{transform:translate(-59.3px,-48.58px) scale(0.91);animation-timing-function:linear}26%{transform:translate(-41.91px,-49.75px) scale(0.9);animation-timing-function:linear}28.86%{transform:translate(-26.58px,-40.99px) scale(0.89);animation-timing-function:linear}31.71%{transform:translate(-16.4px,-29.93px) scale(0.87);animation-timing-function:linear}34.57%{transform:translate(-9.57px,-19.68px) scale(0.86);animation-timing-function:linear}37.43%{transform:translate(-5.03px,-11.25px) scale(0.84);animation-timing-function:linear}40.29%{transform:translate(-2.13px,-5.05px) scale(0.83);animation-timing-function:linear}43.14%{transform:translate(-0.52px,-1.27px) scale(0.81);animation-timing-function:linear}46%{transform:translate(0px,0px) scale(0.8);animation-timing-function:linear}100%{transform:translate(0px,0px) scale(0.8)}}</style><path d="M20.6 38.1L60.2 38.1C61.2 38.1 62 38.9 62 39.9L62 66.9C62 67.9 61.2 68.7 60.2 68.7L20.6 68.7C19.6 68.7 18.8 67.9 18.8 66.9L18.8 39.9C18.8 38.9 19.6 38.1 20.6 38.1Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-away-g"><circle cx="39.5" cy="53.4" r="7.2" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g class="cm-away-l"><path pathLength="1" d="M42.82 42.92L44.17 39.48L45.66 36.11L47.3 32.8L49.1 29.59L51.1 26.48L53.29 23.52L55.71 20.74L58.37 18.18L61.28 15.92L64.44 14.02L67.83 12.57L71.39 11.62L75.06 11.23L78.74 11.39L82.36 12.06L85.87 13.18L89.23 14.7L92.43 16.53L95.47 18.63L98.34 20.95L101.05 23.44L103.62 26.09L106.05 28.86L108.35 31.75L110.54 34.72L112.61 37.77L114.57 40.89L116.44 44.08L118.21 47.31L119.89 50.59" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-away-h"><g transform="translate(119.89 50.59) rotate(63.5)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-away-b"><circle cx="125" cy="62" r="7" fill="#247dcc"/></g>',
    "beyond": '<style>.cm-beyond-g{animation:cm-beyond-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-beyond-g{0%{opacity:0}6%{opacity:0}13%{opacity:1}100%{opacity:1}}.cm-beyond-l{animation:cm-beyond-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-beyond-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}8.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}11.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}14.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.43%{opacity:1;stroke-dashoffset:0.97;animation-timing-function:linear}20.29%{opacity:1;stroke-dashoffset:0.86;animation-timing-function:linear}23.14%{opacity:1;stroke-dashoffset:0.73;animation-timing-function:linear}26%{opacity:1;stroke-dashoffset:0.58;animation-timing-function:linear}28.86%{opacity:1;stroke-dashoffset:0.43;animation-timing-function:linear}31.71%{opacity:1;stroke-dashoffset:0.3;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.19;animation-timing-function:linear}37.43%{opacity:1;stroke-dashoffset:0.11;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}46%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-beyond-h{animation:cm-beyond-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:118.27px 47.18px}@keyframes cm-beyond-h{0%{transform:translate(-97.25px,1.32px) rotate(-123.48deg);opacity:0}6%{transform:translate(-97.25px,1.32px) rotate(-123.48deg);opacity:0;animation-timing-function:linear}8.86%{transform:translate(-97.25px,1.32px) rotate(-123.48deg);opacity:0;animation-timing-function:linear}11.71%{transform:translate(-97.25px,1.32px) rotate(-123.48deg);opacity:0;animation-timing-function:linear}14.57%{transform:translate(-97.25px,1.32px) rotate(-123.48deg);opacity:0;animation-timing-function:linear}17.43%{transform:translate(-95.52px,-1.82px) rotate(-121.46deg);opacity:1;animation-timing-function:linear}20.29%{transform:translate(-87.99px,-12.94px) rotate(-112.67deg);opacity:1;animation-timing-function:linear}23.14%{transform:translate(-76.32px,-24.44px) rotate(-98.68deg);opacity:1;animation-timing-function:linear}26%{transform:translate(-59.05px,-33.03px) rotate(-76.03deg);opacity:1;animation-timing-function:linear}28.86%{transform:translate(-39.82px,-33.57px) rotate(-49.96deg);opacity:1;animation-timing-function:linear}31.71%{transform:translate(-24.66px,-27.47px) rotate(-29.72deg);opacity:1;animation-timing-function:linear}34.57%{transform:translate(-14.14px,-19.15px) rotate(-16.77deg);opacity:1;animation-timing-function:linear}37.43%{transform:translate(-7.27px,-11.29px) rotate(-8.61deg);opacity:1;animation-timing-function:linear}40.29%{transform:translate(-3.02px,-5.15px) rotate(-3.63deg);opacity:1;animation-timing-function:linear}43.14%{transform:translate(-0.73px,-1.31px) rotate(-0.76deg);opacity:1;animation-timing-function:linear}46%{transform:translate(0px,0px) rotate(0deg);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px) rotate(0deg);opacity:1}}.cm-beyond-b{animation:cm-beyond-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:123px 57px}@keyframes cm-beyond-b{0%{transform:translate(-106px,0px)}6%{transform:translate(-106px,0px);animation-timing-function:linear}8.86%{transform:translate(-105.41px,-1.37px);animation-timing-function:linear}11.71%{transform:translate(-103.53px,-5.44px);animation-timing-function:linear}14.57%{transform:translate(-100.02px,-12.03px);animation-timing-function:linear}17.43%{transform:translate(-94.27px,-20.75px);animation-timing-function:linear}20.29%{transform:translate(-85.29px,-30.71px);animation-timing-function:linear}23.14%{transform:translate(-71.76px,-39.92px);animation-timing-function:linear}26%{transform:translate(-53px,-44.25px);animation-timing-function:linear}28.86%{transform:translate(-34.24px,-39.92px);animation-timing-function:linear}31.71%{transform:translate(-20.71px,-30.71px);animation-timing-function:linear}34.57%{transform:translate(-11.73px,-20.75px);animation-timing-function:linear}37.43%{transform:translate(-5.98px,-12.03px);animation-timing-function:linear}40.29%{transform:translate(-2.47px,-5.44px);animation-timing-function:linear}43.14%{transform:translate(-0.59px,-1.37px);animation-timing-function:linear}46%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M67.3 37.2L67.3 69.6" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g class="cm-beyond-g"><circle cx="17" cy="57" r="5.4" fill="#69737c"/></g><g class="cm-beyond-l"><path pathLength="1" d="M21.02 48.51L23.06 44.83L25.25 41.25L27.61 37.77L30.14 34.42L32.85 31.21L35.74 28.16L38.82 25.3L42.08 22.66L45.52 20.25L49.15 18.13L52.93 16.32L56.87 14.84L60.92 13.74L65.06 13.04L69.25 12.76L73.45 12.89L77.61 13.45L81.7 14.41L85.68 15.75L89.52 17.44L93.2 19.46L96.71 21.77L100.04 24.33L103.18 27.12L106.14 30.1L108.91 33.26L111.51 36.56L113.93 40L116.18 43.54L118.27 47.18" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-beyond-h"><g transform="translate(118.27 47.18) rotate(61.37)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-beyond-b"><circle cx="123" cy="57" r="5.4" fill="#247dcc"/></g>',
    "up": '<style>.cm-up-g{animation:cm-up-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-up-g{0%{opacity:0}6%{opacity:0}13%{opacity:0.28}100%{opacity:0.28}}.cm-up-l{animation:cm-up-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-up-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}8.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}11.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}14.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}20.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}23.14%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}26%{opacity:1;stroke-dashoffset:0.82;animation-timing-function:linear}28.86%{opacity:1;stroke-dashoffset:0.6;animation-timing-function:linear}31.71%{opacity:1;stroke-dashoffset:0.42;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.27;animation-timing-function:linear}37.43%{opacity:1;stroke-dashoffset:0.15;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.07;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.02;animation-timing-function:linear}46%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-up-h{animation:cm-up-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 18.1px}@keyframes cm-up-h{0%{transform:translate(0px,32.2px);opacity:0}6%{transform:translate(0px,32.2px);opacity:0;animation-timing-function:linear}8.86%{transform:translate(0px,32.2px);opacity:0;animation-timing-function:linear}11.71%{transform:translate(0px,32.2px);opacity:0;animation-timing-function:linear}14.57%{transform:translate(0px,32.2px);opacity:0;animation-timing-function:linear}17.43%{transform:translate(0px,32.2px);opacity:0;animation-timing-function:linear}20.29%{transform:translate(0px,32.2px);opacity:0;animation-timing-function:linear}23.14%{transform:translate(0px,32.2px);opacity:0;animation-timing-function:linear}26%{transform:translate(0px,26.25px);opacity:1;animation-timing-function:linear}28.86%{transform:translate(0px,19.29px);opacity:1;animation-timing-function:linear}31.71%{transform:translate(0px,13.39px);opacity:1;animation-timing-function:linear}34.57%{transform:translate(0px,8.57px);opacity:1;animation-timing-function:linear}37.43%{transform:translate(0px,4.82px);opacity:1;animation-timing-function:linear}40.29%{transform:translate(0px,2.14px);opacity:1;animation-timing-function:linear}43.14%{transform:translate(0px,0.54px);opacity:1;animation-timing-function:linear}46%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-up-b{animation:cm-up-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 7.2px}@keyframes cm-up-b{0%{transform:translate(0px,52.5px)}6%{transform:translate(0px,52.5px);animation-timing-function:linear}8.86%{transform:translate(0px,51.96px);animation-timing-function:linear}11.71%{transform:translate(0px,50.36px);animation-timing-function:linear}14.57%{transform:translate(0px,47.68px);animation-timing-function:linear}17.43%{transform:translate(0px,43.93px);animation-timing-function:linear}20.29%{transform:translate(0px,39.11px);animation-timing-function:linear}23.14%{transform:translate(0px,33.21px);animation-timing-function:linear}26%{transform:translate(0px,26.25px);animation-timing-function:linear}28.86%{transform:translate(0px,19.29px);animation-timing-function:linear}31.71%{transform:translate(0px,13.39px);animation-timing-function:linear}34.57%{transform:translate(0px,8.57px);animation-timing-function:linear}37.43%{transform:translate(0px,4.82px);animation-timing-function:linear}40.29%{transform:translate(0px,2.14px);animation-timing-function:linear}43.14%{transform:translate(0px,0.54px);animation-timing-function:linear}46%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M27.7 66.9L112.3 66.9" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g class="cm-up-g"><circle cx="70" cy="59.7" r="5.4" fill="#247dcc"/></g><g class="cm-up-l"><path pathLength="1" d="M70 50.3L70 18.1" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-up-h"><g transform="translate(70 18.1) rotate(-90)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-up-b"><circle cx="70" cy="7.2" r="5.4" fill="#247dcc"/></g>',
    "down": '<style>.cm-down-g{animation:cm-down-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-down-g{0%{opacity:0}6%{opacity:0}13%{opacity:0.28}100%{opacity:0.28}}.cm-down-l{animation:cm-down-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-down-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}8.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}11.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}14.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}20.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}23.14%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}26%{opacity:1;stroke-dashoffset:0.8;animation-timing-function:linear}28.86%{opacity:1;stroke-dashoffset:0.59;animation-timing-function:linear}31.71%{opacity:1;stroke-dashoffset:0.41;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.26;animation-timing-function:linear}37.43%{opacity:1;stroke-dashoffset:0.15;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.07;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.02;animation-timing-function:linear}46%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-down-h{animation:cm-down-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 50.2px}@keyframes cm-down-h{0%{transform:translate(0px,-33.6px);opacity:0}6%{transform:translate(0px,-33.6px);opacity:0;animation-timing-function:linear}8.86%{transform:translate(0px,-33.6px);opacity:0;animation-timing-function:linear}11.71%{transform:translate(0px,-33.6px);opacity:0;animation-timing-function:linear}14.57%{transform:translate(0px,-33.6px);opacity:0;animation-timing-function:linear}17.43%{transform:translate(0px,-33.6px);opacity:0;animation-timing-function:linear}20.29%{transform:translate(0px,-33.6px);opacity:0;animation-timing-function:linear}23.14%{transform:translate(0px,-33.6px);opacity:0;animation-timing-function:linear}26%{transform:translate(0px,-26.95px);opacity:1;animation-timing-function:linear}28.86%{transform:translate(0px,-19.8px);opacity:1;animation-timing-function:linear}31.71%{transform:translate(0px,-13.75px);opacity:1;animation-timing-function:linear}34.57%{transform:translate(0px,-8.8px);opacity:1;animation-timing-function:linear}37.43%{transform:translate(0px,-4.95px);opacity:1;animation-timing-function:linear}40.29%{transform:translate(0px,-2.2px);opacity:1;animation-timing-function:linear}43.14%{transform:translate(0px,-0.55px);opacity:1;animation-timing-function:linear}46%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-down-b{animation:cm-down-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 61.1px}@keyframes cm-down-b{0%{transform:translate(0px,-53.9px)}6%{transform:translate(0px,-53.9px);animation-timing-function:linear}8.86%{transform:translate(0px,-53.35px);animation-timing-function:linear}11.71%{transform:translate(0px,-51.7px);animation-timing-function:linear}14.57%{transform:translate(0px,-48.95px);animation-timing-function:linear}17.43%{transform:translate(0px,-45.1px);animation-timing-function:linear}20.29%{transform:translate(0px,-40.15px);animation-timing-function:linear}23.14%{transform:translate(0px,-34.1px);animation-timing-function:linear}26%{transform:translate(0px,-26.95px);animation-timing-function:linear}28.86%{transform:translate(0px,-19.8px);animation-timing-function:linear}31.71%{transform:translate(0px,-13.75px);animation-timing-function:linear}34.57%{transform:translate(0px,-8.8px);animation-timing-function:linear}37.43%{transform:translate(0px,-4.95px);animation-timing-function:linear}40.29%{transform:translate(0px,-2.2px);animation-timing-function:linear}43.14%{transform:translate(0px,-0.55px);animation-timing-function:linear}46%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M27.8 67.3L112.2 67.3" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g class="cm-down-g"><circle cx="70" cy="7.2" r="5.4" fill="#247dcc"/></g><g class="cm-down-l"><path pathLength="1" d="M70 16.6L70 50.2" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-down-h"><g transform="translate(70 50.2) rotate(90)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-down-b"><circle cx="70" cy="61.1" r="5.4" fill="#247dcc"/></g>',
    "against": '<style>.cm-against-w{animation:cm-against-w var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-against-w{0%{transform:translate(0px,0px)}26%{transform:translate(0px,0px)}32%{transform:translate(3px,0px)}40%{transform:translate(-3px,0px)}48%{transform:translate(3px,0px)}56%{transform:translate(-2.5px,0px)}64%{transform:translate(2px,0px)}72%{transform:translate(-1.5px,0px)}80%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-against-a{animation:cm-against-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-against-a{0%{transform:translate(-30px,0px);opacity:0}6%{transform:translate(-30px,0px);opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.5)}26%{transform:translate(0px,0px);opacity:1}32%{transform:translate(3px,0px);opacity:1}40%{transform:translate(-3px,0px);opacity:1}48%{transform:translate(3px,0px);opacity:1}56%{transform:translate(-2.5px,0px);opacity:1}64%{transform:translate(2px,0px);opacity:1}72%{transform:translate(-1.5px,0px);opacity:1}80%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-against-z{animation:cm-against-z var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-against-z{0%{transform:translate(26px,0px);opacity:0}6%{transform:translate(26px,0px);opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.5)}26%{transform:translate(0px,0px);opacity:1}32%{transform:translate(3px,0px);opacity:1}40%{transform:translate(-3px,0px);opacity:1}48%{transform:translate(3px,0px);opacity:1}56%{transform:translate(-2.5px,0px);opacity:1}64%{transform:translate(2px,0px);opacity:1}72%{transform:translate(-1.5px,0px);opacity:1}80%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}</style><g class="cm-against-w"><path d="M86.6 10.7L86.6 67.3" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-against-a"><path d="M15.6 39.5L79.4 39.5" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/><path d="M74.1 42.7L79.4 39.5L74.1 36.2" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-against-z"><path d="M124.4 39.5L91.1 39.5" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><path d="M96.5 36.2L91.1 39.5L96.5 42.7" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/></g>',
    "into": '<style>.cm-into-e{animation:cm-into-e var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-into-e{0%{opacity:0.25}20%{opacity:0.25}40%{opacity:1}100%{opacity:1}}.cm-into-q{animation:cm-into-q var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-into-q{0%{transform:matrix(-1.38,-1.05,0,1,136.67,60.13)}4%{transform:matrix(-1.38,-1.05,0,1,136.67,60.13);animation-timing-function:linear}6%{transform:matrix(-1.32,-1.02,0,1,133.29,58.65);animation-timing-function:linear}8%{transform:matrix(-1.15,-0.94,0,1,123.17,54.19);animation-timing-function:linear}10%{transform:matrix(-0.85,-0.81,0,1,106.3,46.77);animation-timing-function:linear}12%{transform:matrix(-0.44,-0.63,0,1,82.68,36.38);animation-timing-function:linear}14%{transform:matrix(0.06,-0.41,0,1,53.99,23.76);animation-timing-function:linear}16%{transform:matrix(0.47,-0.23,0,1,30.37,13.36);animation-timing-function:linear}18%{transform:matrix(0.76,-0.1,0,1,13.5,5.94);animation-timing-function:linear}20%{transform:matrix(0.94,-0.03,0,1,3.37,1.48);animation-timing-function:linear}22%{transform:matrix(1,0,0,1,0,0);animation-timing-function:linear}100%{transform:matrix(1,0,0,1,0,0)}}.cm-into-g{animation:cm-into-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-into-g{0%{opacity:0}20%{opacity:0}27%{opacity:0.28}100%{opacity:0.28}}.cm-into-l{animation:cm-into-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-into-l{0%{opacity:0;stroke-dashoffset:1}20%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}22.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}24.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}27.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}29.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}32.14%{opacity:1;stroke-dashoffset:0.91;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.77;animation-timing-function:linear}37%{opacity:1;stroke-dashoffset:0.61;animation-timing-function:linear}39.43%{opacity:1;stroke-dashoffset:0.45;animation-timing-function:linear}41.86%{opacity:1;stroke-dashoffset:0.31;animation-timing-function:linear}44.29%{opacity:1;stroke-dashoffset:0.2;animation-timing-function:linear}46.71%{opacity:1;stroke-dashoffset:0.11;animation-timing-function:linear}49.14%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}51.57%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}54%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-into-h{animation:cm-into-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:111.56px 35.96px}@keyframes cm-into-h{0%{transform:translate(-89.96px,23.56px) rotate(0deg);opacity:0}20%{transform:translate(-89.96px,23.56px) rotate(0deg);opacity:0;animation-timing-function:linear}22.43%{transform:translate(-89.96px,23.56px) rotate(0deg);opacity:0;animation-timing-function:linear}24.86%{transform:translate(-89.96px,23.56px) rotate(0deg);opacity:0;animation-timing-function:linear}27.29%{transform:translate(-89.96px,23.56px) rotate(0deg);opacity:0;animation-timing-function:linear}29.71%{transform:translate(-89.96px,23.56px) rotate(0deg);opacity:0;animation-timing-function:linear}32.14%{transform:translate(-81.64px,21.38px) rotate(0deg);opacity:1;animation-timing-function:linear}34.57%{transform:translate(-69.34px,18.16px) rotate(0deg);opacity:1;animation-timing-function:linear}37%{transform:translate(-54.8px,14.35px) rotate(0deg);opacity:1;animation-timing-function:linear}39.43%{transform:translate(-40.26px,10.54px) rotate(0deg);opacity:1;animation-timing-function:linear}41.86%{transform:translate(-27.96px,7.32px) rotate(0deg);opacity:1;animation-timing-function:linear}44.29%{transform:translate(-17.89px,4.69px) rotate(0deg);opacity:1;animation-timing-function:linear}46.71%{transform:translate(-10.07px,2.64px) rotate(0deg);opacity:1;animation-timing-function:linear}49.14%{transform:translate(-4.47px,1.17px) rotate(0deg);opacity:1;animation-timing-function:linear}51.57%{transform:translate(-1.12px,0.29px) rotate(0deg);opacity:1;animation-timing-function:linear}54%{transform:translate(0px,0px) rotate(0deg);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px) rotate(0deg);opacity:1}}.cm-into-b{animation:cm-into-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:122.1px 33.2px}@keyframes cm-into-b{0%{transform:translate(-109.6px,28.7px)}20%{transform:translate(-109.6px,28.7px);animation-timing-function:linear}22.43%{transform:translate(-108.48px,28.41px);animation-timing-function:linear}24.86%{transform:translate(-105.13px,27.53px);animation-timing-function:linear}27.29%{transform:translate(-99.53px,26.06px);animation-timing-function:linear}29.71%{transform:translate(-91.71px,24.01px);animation-timing-function:linear}32.14%{transform:translate(-81.64px,21.38px);animation-timing-function:linear}34.57%{transform:translate(-69.34px,18.16px);animation-timing-function:linear}37%{transform:translate(-54.8px,14.35px);animation-timing-function:linear}39.43%{transform:translate(-40.26px,10.54px);animation-timing-function:linear}41.86%{transform:translate(-27.96px,7.32px);animation-timing-function:linear}44.29%{transform:translate(-17.89px,4.69px);animation-timing-function:linear}46.71%{transform:translate(-10.07px,2.64px);animation-timing-function:linear}49.14%{transform:translate(-4.47px,1.17px);animation-timing-function:linear}51.57%{transform:translate(-1.12px,0.29px);animation-timing-function:linear}54%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><g class="cm-into-e"><path d="M132.9 33.2C132.9 44.6 128.1 53.8 122.1 53.8C116.2 53.8 111.3 44.6 111.3 33.2C111.3 21.7 116.2 12.5 122.1 12.5C128.1 12.5 132.9 21.7 132.9 33.2Z" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><path d="M57.4 60.1L57.4 14.3L83.5 26L83.5 71.8" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g class="cm-into-q"><path d="M57.4 14.3L38.5 6.2L38.5 50.2L57.4 60.1Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><path d="M45.7 30.5C45.7 31.5 44.9 32.3 43.9 32.3C42.9 32.3 42.1 31.5 42.1 30.5C42.1 29.5 42.9 28.7 43.9 28.7C44.9 28.7 45.7 29.5 45.7 30.5Z" fill="#69737c"/></g><g class="cm-into-g"><circle cx="12.5" cy="61.9" r="5.4" fill="#247dcc"/></g><g class="cm-into-l"><path pathLength="1" d="M21.59 59.52L111.56 35.96" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-into-h"><g transform="translate(111.56 35.96) rotate(-14.67)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-into-b"><circle cx="122.1" cy="33.2" r="5.4" fill="#247dcc"/></g>',
    "out": '<style>.cm-out-g{animation:cm-out-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-out-g{0%{opacity:0}6%{opacity:0}13%{opacity:0.28}100%{opacity:0.28}}.cm-out-l{animation:cm-out-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-out-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}8.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}11.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}14.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}20.29%{opacity:0;stroke-dashoffset:0.97;animation-timing-function:linear}23.14%{opacity:1;stroke-dashoffset:0.83;animation-timing-function:linear}26%{opacity:1;stroke-dashoffset:0.65;animation-timing-function:linear}28.86%{opacity:1;stroke-dashoffset:0.48;animation-timing-function:linear}31.71%{opacity:1;stroke-dashoffset:0.33;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.21;animation-timing-function:linear}37.43%{opacity:1;stroke-dashoffset:0.12;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}46%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-out-h{animation:cm-out-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:119.1px 39px}@keyframes cm-out-h{0%{transform:translate(-66.2px,0px);opacity:0}6%{transform:translate(-66.2px,0px);opacity:0;animation-timing-function:linear}8.86%{transform:translate(-66.2px,0px);opacity:0;animation-timing-function:linear}11.71%{transform:translate(-66.2px,0px);opacity:0;animation-timing-function:linear}14.57%{transform:translate(-66.2px,0px);opacity:0;animation-timing-function:linear}17.43%{transform:translate(-66.2px,0px);opacity:0;animation-timing-function:linear}20.29%{transform:translate(-64.43px,0px);opacity:0;animation-timing-function:linear}23.14%{transform:translate(-54.72px,0px);opacity:1;animation-timing-function:linear}26%{transform:translate(-43.25px,0px);opacity:1;animation-timing-function:linear}28.86%{transform:translate(-31.78px,0px);opacity:1;animation-timing-function:linear}31.71%{transform:translate(-22.07px,0px);opacity:1;animation-timing-function:linear}34.57%{transform:translate(-14.12px,0px);opacity:1;animation-timing-function:linear}37.43%{transform:translate(-7.94px,0px);opacity:1;animation-timing-function:linear}40.29%{transform:translate(-3.53px,0px);opacity:1;animation-timing-function:linear}43.14%{transform:translate(-0.88px,0px);opacity:1;animation-timing-function:linear}46%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-out-b{animation:cm-out-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:130px 39px}@keyframes cm-out-b{0%{transform:translate(-86.5px,0px)}6%{transform:translate(-86.5px,0px);animation-timing-function:linear}8.86%{transform:translate(-85.62px,0px);animation-timing-function:linear}11.71%{transform:translate(-82.97px,0px);animation-timing-function:linear}14.57%{transform:translate(-78.56px,0px);animation-timing-function:linear}17.43%{transform:translate(-72.38px,0px);animation-timing-function:linear}20.29%{transform:translate(-64.43px,0px);animation-timing-function:linear}23.14%{transform:translate(-54.72px,0px);animation-timing-function:linear}26%{transform:translate(-43.25px,0px);animation-timing-function:linear}28.86%{transform:translate(-31.78px,0px);animation-timing-function:linear}31.71%{transform:translate(-22.07px,0px);animation-timing-function:linear}34.57%{transform:translate(-14.12px,0px);animation-timing-function:linear}37.43%{transform:translate(-7.94px,0px);animation-timing-function:linear}40.29%{transform:translate(-3.53px,0px);animation-timing-function:linear}43.14%{transform:translate(-0.88px,0px);animation-timing-function:linear}46%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M16.1 11.6L70.9 11.6C71.9 11.6 72.7 12.4 72.7 13.4L72.7 64.6C72.7 65.6 71.9 66.4 70.9 66.4L16.1 66.4C15.1 66.4 14.3 65.6 14.3 64.6L14.3 13.4C14.3 12.4 15.1 11.6 16.1 11.6Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-out-g"><circle cx="43.5" cy="39" r="5.4" fill="#247dcc"/></g><g class="cm-out-l"><path pathLength="1" d="M52.9 39L119.1 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-out-h"><g transform="translate(119.1 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-out-b"><circle cx="130" cy="39" r="5.4" fill="#247dcc"/></g>',
    "through": '<style>.cm-through-p{animation:cm-through-p var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:17.9px 39px}@keyframes cm-through-p{0%{transform:scale(0.87,1)}100%{transform:scale(0.87,1)}}.cm-through-i{animation:cm-through-i var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:17.9px 39px}@keyframes cm-through-i{0%{transform:scale(0.87,1)}100%{transform:scale(0.87,1)}}.cm-through-q{animation:cm-through-q var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:17.9px 39px}@keyframes cm-through-q{0%{transform:scale(0.87,1)}100%{transform:scale(0.87,1)}}.cm-through-g{animation:cm-through-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-through-g{0%{opacity:0}6%{opacity:0}13%{opacity:1}100%{opacity:1}}.cm-through-l{animation:cm-through-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-through-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}9.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}12.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}15.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}19.14%{opacity:0;stroke-dashoffset:0.98;animation-timing-function:linear}22.43%{opacity:1;stroke-dashoffset:0.87;animation-timing-function:linear}25.71%{opacity:1;stroke-dashoffset:0.74;animation-timing-function:linear}29%{opacity:1;stroke-dashoffset:0.58;animation-timing-function:linear}32.29%{opacity:1;stroke-dashoffset:0.43;animation-timing-function:linear}35.57%{opacity:1;stroke-dashoffset:0.3;animation-timing-function:linear}38.86%{opacity:1;stroke-dashoffset:0.19;animation-timing-function:linear}42.14%{opacity:1;stroke-dashoffset:0.11;animation-timing-function:linear}45.43%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}48.71%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}52%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-through-h{animation:cm-through-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:121.1px 39px}@keyframes cm-through-h{0%{transform:translate(-107.9px,0px);opacity:0}6%{transform:translate(-107.9px,0px);opacity:0;animation-timing-function:linear}9.29%{transform:translate(-107.9px,0px);opacity:0;animation-timing-function:linear}12.57%{transform:translate(-107.9px,0px);opacity:0;animation-timing-function:linear}15.86%{transform:translate(-107.9px,0px);opacity:0;animation-timing-function:linear}19.14%{transform:translate(-105.26px,0px);opacity:0;animation-timing-function:linear}22.43%{transform:translate(-93.71px,0px);opacity:1;animation-timing-function:linear}25.71%{transform:translate(-79.59px,0px);opacity:1;animation-timing-function:linear}29%{transform:translate(-62.9px,0px);opacity:1;animation-timing-function:linear}32.29%{transform:translate(-46.21px,0px);opacity:1;animation-timing-function:linear}35.57%{transform:translate(-32.09px,0px);opacity:1;animation-timing-function:linear}38.86%{transform:translate(-20.54px,0px);opacity:1;animation-timing-function:linear}42.14%{transform:translate(-11.55px,0px);opacity:1;animation-timing-function:linear}45.43%{transform:translate(-5.13px,0px);opacity:1;animation-timing-function:linear}48.71%{transform:translate(-1.28px,0px);opacity:1;animation-timing-function:linear}52%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-through-b{animation:cm-through-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:132px 39px}@keyframes cm-through-b{0%{transform:translate(-125.8px,0px)}6%{transform:translate(-125.8px,0px);animation-timing-function:linear}9.29%{transform:translate(-124.52px,0px);animation-timing-function:linear}12.57%{transform:translate(-120.67px,0px);animation-timing-function:linear}15.86%{transform:translate(-114.25px,0px);animation-timing-function:linear}19.14%{transform:translate(-105.26px,0px);animation-timing-function:linear}22.43%{transform:translate(-93.71px,0px);animation-timing-function:linear}25.71%{transform:translate(-79.59px,0px);animation-timing-function:linear}29%{transform:translate(-62.9px,0px);animation-timing-function:linear}32.29%{transform:translate(-46.21px,0px);animation-timing-function:linear}35.57%{transform:translate(-32.09px,0px);animation-timing-function:linear}38.86%{transform:translate(-20.54px,0px);animation-timing-function:linear}42.14%{transform:translate(-11.55px,0px);animation-timing-function:linear}45.43%{transform:translate(-5.13px,0px);animation-timing-function:linear}48.71%{transform:translate(-1.28px,0px);animation-timing-function:linear}52%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><g class="cm-through-p"><path d="M28.7 19.2L114.9 19.2C120.9 19.2 125.7 28.1 125.7 39C125.7 49.9 120.9 58.8 114.9 58.8L28.7 58.8C22.7 58.8 17.9 49.9 17.9 39C17.9 28.1 22.7 19.2 28.7 19.2Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g class="cm-through-i"><path d="M39.4 39C39.4 49.9 34.6 58.8 28.7 58.8C22.7 58.8 17.9 49.9 17.9 39C17.9 28.1 22.7 19.2 28.7 19.2C34.6 19.2 39.4 28.1 39.4 39Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/></g><g class="cm-through-q"><path d="M125.7 39C125.7 49.9 120.9 58.8 114.9 58.8C109 58.8 104.2 49.9 104.2 39C104.2 28.1 109 19.2 114.9 19.2C120.9 19.2 125.7 28.1 125.7 39Z" stroke="#69737c" stroke-width="1.35" stroke-dasharray="3.6 3.6"/></g><g class="cm-through-g"><circle cx="6.2" cy="39" r="4.5" fill="#69737c"/></g><g class="cm-through-l"><path pathLength="1" d="M13.2 39L121.1 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-through-h"><g transform="translate(121.1 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-through-b"><circle cx="132" cy="39" r="5.4" fill="#247dcc"/></g>',
    "across": '<style>.cm-across-g{animation:cm-across-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-across-g{0%{opacity:0}6%{opacity:0}13%{opacity:0.28}100%{opacity:0.28}}.cm-across-l{animation:cm-across-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-across-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}8.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}11.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}14.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}20.29%{opacity:1;stroke-dashoffset:0.93;animation-timing-function:linear}23.14%{opacity:1;stroke-dashoffset:0.79;animation-timing-function:linear}26%{opacity:1;stroke-dashoffset:0.62;animation-timing-function:linear}28.86%{opacity:1;stroke-dashoffset:0.46;animation-timing-function:linear}31.71%{opacity:1;stroke-dashoffset:0.32;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.2;animation-timing-function:linear}37.43%{opacity:1;stroke-dashoffset:0.11;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}46%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-across-h{animation:cm-across-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:108.2px 39px}@keyframes cm-across-h{0%{transform:translate(-77.9px,0px);opacity:0}6%{transform:translate(-77.9px,0px);opacity:0;animation-timing-function:linear}8.86%{transform:translate(-77.9px,0px);opacity:0;animation-timing-function:linear}11.71%{transform:translate(-77.9px,0px);opacity:0;animation-timing-function:linear}14.57%{transform:translate(-77.9px,0px);opacity:0;animation-timing-function:linear}17.43%{transform:translate(-77.9px,0px);opacity:0;animation-timing-function:linear}20.29%{transform:translate(-72.26px,0px);opacity:1;animation-timing-function:linear}23.14%{transform:translate(-61.37px,0px);opacity:1;animation-timing-function:linear}26%{transform:translate(-48.5px,0px);opacity:1;animation-timing-function:linear}28.86%{transform:translate(-35.63px,0px);opacity:1;animation-timing-function:linear}31.71%{transform:translate(-24.74px,0px);opacity:1;animation-timing-function:linear}34.57%{transform:translate(-15.84px,0px);opacity:1;animation-timing-function:linear}37.43%{transform:translate(-8.91px,0px);opacity:1;animation-timing-function:linear}40.29%{transform:translate(-3.96px,0px);opacity:1;animation-timing-function:linear}43.14%{transform:translate(-0.99px,0px);opacity:1;animation-timing-function:linear}46%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-across-b{animation:cm-across-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:118.5px 39px}@keyframes cm-across-b{0%{transform:translate(-97px,0px)}6%{transform:translate(-97px,0px);animation-timing-function:linear}8.86%{transform:translate(-96.01px,0px);animation-timing-function:linear}11.71%{transform:translate(-93.04px,0px);animation-timing-function:linear}14.57%{transform:translate(-88.09px,0px);animation-timing-function:linear}17.43%{transform:translate(-81.16px,0px);animation-timing-function:linear}20.29%{transform:translate(-72.26px,0px);animation-timing-function:linear}23.14%{transform:translate(-61.37px,0px);animation-timing-function:linear}26%{transform:translate(-48.5px,0px);animation-timing-function:linear}28.86%{transform:translate(-35.63px,0px);animation-timing-function:linear}31.71%{transform:translate(-24.74px,0px);animation-timing-function:linear}34.57%{transform:translate(-15.84px,0px);animation-timing-function:linear}37.43%{transform:translate(-8.91px,0px);animation-timing-function:linear}40.29%{transform:translate(-3.96px,0px);animation-timing-function:linear}43.14%{transform:translate(-0.99px,0px);animation-timing-function:linear}46%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M30.4 16.5L127.5 16.5L109.6 61.5L12.5 61.5Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.35" stroke-linejoin="round"/><g class="cm-across-g"><circle cx="21.5" cy="39" r="4.8" fill="#247dcc"/></g><g class="cm-across-l"><path pathLength="1" d="M30.3 39L108.2 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-across-h"><g transform="translate(108.2 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-across-b"><circle cx="118.5" cy="39" r="4.8" fill="#247dcc"/></g>',
    "along": '<style>.cm-along-g{animation:cm-along-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-along-g{0%{opacity:0}6%{opacity:0}13%{opacity:0.28}100%{opacity:0.28}}.cm-along-l{animation:cm-along-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-along-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}9.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}12.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}16.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}19.71%{opacity:0;stroke-dashoffset:0.98;animation-timing-function:linear}23.14%{opacity:1;stroke-dashoffset:0.87;animation-timing-function:linear}26.57%{opacity:1;stroke-dashoffset:0.74;animation-timing-function:linear}30%{opacity:1;stroke-dashoffset:0.59;animation-timing-function:linear}33.43%{opacity:1;stroke-dashoffset:0.43;animation-timing-function:linear}36.86%{opacity:1;stroke-dashoffset:0.3;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.19;animation-timing-function:linear}43.71%{opacity:1;stroke-dashoffset:0.11;animation-timing-function:linear}47.14%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}50.57%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}54%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-along-h{animation:cm-along-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:117.12px 17.86px}@keyframes cm-along-h{0%{transform:translate(-104.1px,14.51px) rotate(-16.04deg);opacity:0}6%{transform:translate(-104.1px,14.51px) rotate(-16.04deg);opacity:0;animation-timing-function:linear}9.43%{transform:translate(-104.1px,14.51px) rotate(-16.04deg);opacity:0;animation-timing-function:linear}12.86%{transform:translate(-104.1px,14.51px) rotate(-16.04deg);opacity:0;animation-timing-function:linear}16.29%{transform:translate(-104.1px,14.51px) rotate(-16.04deg);opacity:0;animation-timing-function:linear}19.71%{transform:translate(-102.6px,13.23px) rotate(-13.64deg);opacity:0;animation-timing-function:linear}23.14%{transform:translate(-92.6px,7.37px) rotate(4.36deg);opacity:1;animation-timing-function:linear}26.57%{transform:translate(-78.7px,4.79px) rotate(24.14deg);opacity:1;animation-timing-function:linear}30%{transform:translate(-61.96px,5.96px) rotate(32.72deg);opacity:1;animation-timing-function:linear}33.43%{transform:translate(-45.27px,7.86px) rotate(29.97deg);opacity:1;animation-timing-function:linear}36.86%{transform:translate(-31.06px,8.08px) rotate(22.35deg);opacity:1;animation-timing-function:linear}40.29%{transform:translate(-19.53px,6.61px) rotate(14.13deg);opacity:1;animation-timing-function:linear}43.71%{transform:translate(-10.79px,4.32px) rotate(7.67deg);opacity:1;animation-timing-function:linear}47.14%{transform:translate(-4.72px,2.1px) rotate(3.27deg);opacity:1;animation-timing-function:linear}50.57%{transform:translate(-1.17px,0.55px) rotate(0.81deg);opacity:1;animation-timing-function:linear}54%{transform:translate(0px,0px) rotate(0deg);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px) rotate(0deg);opacity:1}}.cm-along-b{animation:cm-along-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:125.98px 13.02px}@keyframes cm-along-b{0%{transform:translate(-118.88px,25.58px)}6%{transform:translate(-118.88px,25.58px);animation-timing-function:linear}9.43%{transform:translate(-118.05px,24.59px);animation-timing-function:linear}12.86%{transform:translate(-115.44px,21.72px);animation-timing-function:linear}16.29%{transform:translate(-110.63px,17.42px);animation-timing-function:linear}19.71%{transform:translate(-102.88px,12.8px);animation-timing-function:linear}23.14%{transform:translate(-91.66px,9.9px);animation-timing-function:linear}26.57%{transform:translate(-77.47px,10.05px);animation-timing-function:linear}30%{transform:translate(-60.79px,12.06px);animation-timing-function:linear}33.43%{transform:translate(-44.03px,13.06px);animation-timing-function:linear}36.86%{transform:translate(-29.9px,11.74px);animation-timing-function:linear}40.29%{transform:translate(-18.65px,8.84px);animation-timing-function:linear}43.71%{transform:translate(-10.24px,5.49px);animation-timing-function:linear}47.14%{transform:translate(-4.47px,2.59px);animation-timing-function:linear}50.57%{transform:translate(-1.11px,0.67px);animation-timing-function:linear}54%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M7.1 51.6C39.4 12 75.4 64.2 134.7 20.1" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.9 59.7C41.2 20.1 77.2 72.3 136.5 28.2" stroke="#69737c" stroke-width="1.53" stroke-linecap="round" stroke-linejoin="round"/><g class="cm-along-g"><circle cx="7.1" cy="38.6" r="4.6" fill="#247dcc"/></g><g class="cm-along-l"><path pathLength="1" d="M13.02 32.37L15.8 30.09L18.78 28.07L21.93 26.35L25.25 24.96L28.69 23.91L32.21 23.19L35.79 22.78L39.38 22.62L42.98 22.68L46.57 22.9L50.15 23.23L53.73 23.64L57.3 24.09L60.87 24.55L64.44 24.99L68.02 25.38L71.6 25.7L75.19 25.93L78.79 26.06L82.38 26.07L85.98 25.94L89.57 25.66L93.14 25.23L96.69 24.64L100.21 23.89L103.69 22.98L107.13 21.92L110.51 20.71L113.84 19.35L117.12 17.86" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-along-h"><g transform="translate(117.12 17.86) rotate(-25.59)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-along-b"><circle cx="125.98" cy="13.02" r="4.6" fill="#247dcc"/></g>',
    "about": '<style>.cm-about-c{animation:cm-about-c var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 39px}@keyframes cm-about-c{0%{transform:scale(0.25);opacity:0}6%{transform:scale(0.25);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}26%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-about-a{animation:cm-about-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-about-a{0%{transform:translate(27px,10px);opacity:0}6%{transform:translate(27px,10px);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}24%{transform:translate(6px,-4px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}36%{transform:translate(-5px,-3px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}48%{transform:translate(4px,3px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}60%{transform:translate(-2px,2px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}70%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-about-b{animation:cm-about-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-about-b{0%{transform:translate(-23px,-12px);opacity:0}6%{transform:translate(-23px,-12px);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}24%{transform:translate(-6px,4px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}36%{transform:translate(5px,3px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}48%{transform:translate(-4px,-3px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}60%{transform:translate(2px,-2px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}70%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-about-d{animation:cm-about-d var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-about-d{0%{transform:translate(-32px,14px);opacity:0}6%{transform:translate(-32px,14px);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}24%{transform:translate(6px,-4px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}36%{transform:translate(-5px,-3px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}48%{transform:translate(4px,3px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}60%{transform:translate(-2px,2px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}70%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-about-e{animation:cm-about-e var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-about-e{0%{transform:translate(15px,-18px);opacity:0}6%{transform:translate(15px,-18px);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}24%{transform:translate(-6px,4px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}36%{transform:translate(5px,3px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}48%{transform:translate(-4px,-3px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}60%{transform:translate(2px,-2px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}70%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}</style><g class="cm-about-c"><path d="M112.2 39C112.2 53.9 93.3 66 70 66C46.7 66 27.8 53.9 27.8 39C27.8 24.1 46.7 12 70 12C93.3 12 112.2 24.1 112.2 39Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-width="1.08" stroke-opacity="0.65"/></g><path d="M77.2 39C77.2 43 74 46.2 70 46.2C66 46.2 62.8 43 62.8 39C62.8 35 66 31.8 70 31.8C74 31.8 77.2 35 77.2 39Z" fill="#69737c"/><g class="cm-about-a"><path d="M46.6 29.1C46.6 31.1 45 32.7 43 32.7C41 32.7 39.4 31.1 39.4 29.1C39.4 27.1 41 25.5 43 25.5C45 25.5 46.6 27.1 46.6 29.1Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g><g class="cm-about-b"><path d="M97 50.7C97 52.7 95.4 54.3 93.4 54.3C91.4 54.3 89.8 52.7 89.8 50.7C89.8 48.7 91.4 47.1 93.4 47.1C95.4 47.1 97 48.7 97 50.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g><g class="cm-about-d"><path d="M106 24.6C106 26.6 104.3 28.2 102.4 28.2C100.4 28.2 98.8 26.6 98.8 24.6C98.8 22.6 100.4 21 102.4 21C104.3 21 106 22.6 106 24.6Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g><g class="cm-about-e"><path d="M58.3 57C58.3 59 56.7 60.6 54.7 60.6C52.7 60.6 51.1 59 51.1 57C51.1 55 52.7 53.4 54.7 53.4C56.7 53.4 58.3 55 58.3 57Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.35"/></g>',
    "around": '<style>.cm-around-g{animation:cm-around-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-around-g{0%{opacity:0}6%{opacity:0}13%{opacity:0.28}100%{opacity:0.28}}.cm-around-l{animation:cm-around-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-around-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}9.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}13.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}21.43%{opacity:1;stroke-dashoffset:0.94;animation-timing-function:linear}25.29%{opacity:1;stroke-dashoffset:0.84;animation-timing-function:linear}29.14%{opacity:1;stroke-dashoffset:0.71;animation-timing-function:linear}33%{opacity:1;stroke-dashoffset:0.56;animation-timing-function:linear}36.86%{opacity:1;stroke-dashoffset:0.41;animation-timing-function:linear}40.71%{opacity:1;stroke-dashoffset:0.29;animation-timing-function:linear}44.57%{opacity:1;stroke-dashoffset:0.18;animation-timing-function:linear}48.43%{opacity:1;stroke-dashoffset:0.1;animation-timing-function:linear}52.29%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}56.14%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}60%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-around-h{animation:cm-around-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:32.57px 32.49px}@keyframes cm-around-h{0%{transform:translate(46.46px,-23.06px) rotate(86.47deg);opacity:0}6%{transform:translate(46.46px,-23.06px) rotate(86.47deg);opacity:0;animation-timing-function:linear}9.86%{transform:translate(46.46px,-23.06px) rotate(86.47deg);opacity:0;animation-timing-function:linear}13.71%{transform:translate(46.46px,-23.06px) rotate(86.47deg);opacity:0;animation-timing-function:linear}17.57%{transform:translate(46.46px,-23.06px) rotate(86.47deg);opacity:0;animation-timing-function:linear}21.43%{transform:translate(55.03px,-20.4px) rotate(98.56deg);opacity:1;animation-timing-function:linear}25.29%{transform:translate(68.32px,-10.91px) rotate(124.6deg);opacity:1;animation-timing-function:linear}29.14%{transform:translate(75.1px,7.53px) rotate(167.33deg);opacity:1;animation-timing-function:linear}33%{transform:translate(64.22px,27.89px) rotate(216.2deg);opacity:1;animation-timing-function:linear}36.86%{transform:translate(42.46px,36.7px) rotate(248.55deg);opacity:1;animation-timing-function:linear}40.71%{transform:translate(22.58px,34.68px) rotate(-86.25deg);opacity:1;animation-timing-function:linear}44.57%{transform:translate(8.43px,26.5px) rotate(-61.96deg);opacity:1;animation-timing-function:linear}48.43%{transform:translate(1.07px,16.14px) rotate(-37.11deg);opacity:1;animation-timing-function:linear}52.29%{transform:translate(-0.86px,7.24px) rotate(-16.81deg);opacity:1;animation-timing-function:linear}56.14%{transform:translate(-0.42px,1.78px) rotate(-3.69deg);opacity:1;animation-timing-function:linear}60%{transform:translate(0px,0px) rotate(0deg);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px) rotate(0deg);opacity:1}}.cm-around-b{animation:cm-around-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:37.47px 22.84px}@keyframes cm-around-b{0%{transform:translate(32.23px,-14.34px)}6%{transform:translate(32.23px,-14.34px);animation-timing-function:linear}9.86%{transform:translate(34.06px,-14.3px);animation-timing-function:linear}13.71%{transform:translate(39.52px,-13.77px);animation-timing-function:linear}17.57%{transform:translate(48.35px,-11.45px);animation-timing-function:linear}21.43%{transform:translate(59.43px,-5.13px);animation-timing-function:linear}25.29%{transform:translate(68.88px,8.11px);animation-timing-function:linear}29.14%{transform:translate(67.43px,27.65px);animation-timing-function:linear}33%{transform:translate(49.99px,43.12px);animation-timing-function:linear}36.86%{transform:translate(26.68px,46.34px);animation-timing-function:linear}40.71%{transform:translate(7.91px,39.6px);animation-timing-function:linear}44.57%{transform:translate(-3.03px,27.53px);animation-timing-function:linear}48.43%{transform:translate(-5.75px,15.15px);animation-timing-function:linear}52.29%{transform:translate(-3.72px,6.28px);animation-timing-function:linear}56.14%{transform:translate(-1.08px,1.48px);animation-timing-function:linear}60%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M77.4 37.9C77.4 42.3 73.7 46 69.3 46C64.8 46 61.2 42.3 61.2 37.9C61.2 33.4 64.8 29.8 69.3 29.8C73.7 29.8 77.4 33.4 77.4 37.9Z" fill="#69737c"/><g class="cm-around-g"><circle cx="69.7" cy="8.5" r="5.4" fill="#247dcc"/></g><g class="cm-around-l"><path pathLength="1" d="M79.04 9.44L84.16 10.79L89.08 12.76L93.7 15.35L97.91 18.57L101.57 22.39L104.52 26.79L106.58 31.67L107.61 36.86L107.5 42.15L106.27 47.3L104.02 52.09L100.92 56.39L97.14 60.1L92.84 63.19L88.16 65.66L83.19 67.51L78.04 68.76L72.78 69.4L67.48 69.45L62.21 68.9L57.04 67.76L52.03 66L47.3 63.63L42.92 60.64L39.05 57.03L35.83 52.83L33.43 48.11L32.03 43L31.73 37.72L32.57 32.49" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-around-h"><g transform="translate(32.57 32.49) rotate(-75.18)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-around-b"><circle cx="37.47" cy="22.84" r="5.4" fill="#247dcc"/></g>',
    "between": '<style>.cm-between-a{animation:cm-between-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-between-a{0%{transform:translate(-20px,0px);opacity:0.3}6%{transform:translate(-20px,0px);opacity:0.3;animation-timing-function:cubic-bezier(.2,.7,.3,1)}20%{transform:translate(0px,0px);opacity:1}27%{transform:translate(0px,0px);opacity:1}30%{transform:translate(-1.5px,0px);opacity:1}34%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-between-z{animation:cm-between-z var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-between-z{0%{transform:translate(20px,0px);opacity:0.3}6%{transform:translate(20px,0px);opacity:0.3;animation-timing-function:cubic-bezier(.2,.7,.3,1)}20%{transform:translate(0px,0px);opacity:1}36%{transform:translate(0px,0px);opacity:1}39%{transform:translate(1.5px,0px);opacity:1}43%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-between-l{animation:cm-between-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-between-l{0%{opacity:0}20%{opacity:0;animation-timing-function:cubic-bezier(.2,.7,.3,1)}26%{opacity:1}100%{opacity:1}}.cm-between-b{animation:cm-between-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-between-b{0%{transform:translate(0px,-46px);opacity:0}12%{transform:translate(0px,-46px);opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.5)}22%{transform:translate(0px,0px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}28%{transform:translate(-17px,0px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}38%{transform:translate(17px,0px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}47%{transform:translate(-5px,0px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}54%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}</style><g class="cm-between-a"><path d="M22.1 18.5L44.4 18.5C45.3 18.5 46.1 19.3 46.1 20.2L46.1 57.8C46.1 58.7 45.3 59.5 44.4 59.5L22.1 59.5C21.2 59.5 20.4 58.7 20.4 57.8L20.4 20.2C20.4 19.3 21.2 18.5 22.1 18.5Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/></g><g class="cm-between-z"><path d="M95.6 18.5L117.8 18.5C118.8 18.5 119.6 19.3 119.6 20.2L119.6 57.8C119.6 58.7 118.8 59.5 117.8 59.5L95.6 59.5C94.7 59.5 93.9 58.7 93.9 57.8L93.9 20.2C93.9 19.3 94.7 18.5 95.6 18.5Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/></g><g class="cm-between-l"><path d="M46.1 38.1L93.9 38.1" stroke="#69737c" stroke-width="1.283333" stroke-dasharray="3.422222 3.422222"/></g><g class="cm-between-b"><path d="M76.8 38.1C76.8 41.9 73.8 45 70 45C66.2 45 63.2 41.9 63.2 38.1C63.2 34.4 66.2 31.3 70 31.3C73.8 31.3 76.8 34.4 76.8 38.1Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>',
    "among": '<style>.cm-among-a{animation:cm-among-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-among-a{0%{transform:translate(0px,0px)}14%{transform:translate(-3px,-2px)}24%{transform:translate(-4.8px,-3.2px)}38%{transform:translate(1.8px,-2px)}52%{transform:translate(-1.5px,0.8px)}62%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-among-c{animation:cm-among-c var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-among-c{0%{transform:translate(0px,0px)}14%{transform:translate(3px,-3px)}24%{transform:translate(4.8px,-4.8px)}38%{transform:translate(-1.8px,-3px)}52%{transform:translate(1.5px,1.2px)}62%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-among-d{animation:cm-among-d var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-among-d{0%{transform:translate(0px,0px)}14%{transform:translate(-4px,2px)}24%{transform:translate(-6.4px,3.2px)}38%{transform:translate(2.4px,2px)}52%{transform:translate(-2px,-0.8px)}62%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-among-e{animation:cm-among-e var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-among-e{0%{transform:translate(0px,0px)}14%{transform:translate(4px,1px)}24%{transform:translate(6.4px,1.6px)}38%{transform:translate(-2.4px,1px)}52%{transform:translate(2px,-0.4px)}62%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-among-g{animation:cm-among-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-among-g{0%{transform:translate(0px,0px)}14%{transform:translate(-2px,3px)}24%{transform:translate(-3.2px,4.8px)}38%{transform:translate(1.2px,3px)}52%{transform:translate(-1px,-1.2px)}62%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-among-i{animation:cm-among-i var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-among-i{0%{transform:translate(0px,0px)}14%{transform:translate(3px,3px)}24%{transform:translate(4.8px,4.8px)}38%{transform:translate(-1.8px,3px)}52%{transform:translate(1.5px,-1.2px)}62%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-among-b{animation:cm-among-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-among-b{0%{transform:translate(-62px,11px)}6%{transform:translate(-62px,11px);animation-timing-function:cubic-bezier(.45,0,.35,1)}24%{transform:translate(-20px,13px);animation-timing-function:cubic-bezier(.45,0,.35,1)}38%{transform:translate(5px,-11px);animation-timing-function:cubic-bezier(.45,0,.35,1)}50%{transform:translate(3px,5px);animation-timing-function:cubic-bezier(.45,0,.35,1)}60%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><g class="cm-among-a"><path d="M62.3 18.5C62.3 21.3 60 23.6 57.2 23.6C54.3 23.6 52.1 21.3 52.1 18.5C52.1 15.7 54.3 13.4 57.2 13.4C60 13.4 62.3 15.7 62.3 18.5Z" fill="#69737c"/></g><g class="cm-among-c"><path d="M90.5 18.5C90.5 21.3 88.2 23.6 85.4 23.6C82.5 23.6 80.3 21.3 80.3 18.5C80.3 15.7 82.5 13.4 85.4 13.4C88.2 13.4 90.5 15.7 90.5 18.5Z" fill="#69737c"/></g><g class="cm-among-d"><path d="M52.1 39C52.1 41.8 49.8 44.1 46.9 44.1C44.1 44.1 41.8 41.8 41.8 39C41.8 36.2 44.1 33.9 46.9 33.9C49.8 33.9 52.1 36.2 52.1 39Z" fill="#69737c"/></g><g class="cm-among-e"><path d="M98.2 41.6C98.2 44.4 95.9 46.7 93.1 46.7C90.2 46.7 87.9 44.4 87.9 41.6C87.9 38.7 90.2 36.4 93.1 36.4C95.9 36.4 98.2 38.7 98.2 41.6Z" fill="#69737c"/></g><g class="cm-among-g"><path d="M65.7 59.5C65.7 62.3 63.4 64.6 60.6 64.6C57.8 64.6 55.5 62.3 55.5 59.5C55.5 56.7 57.8 54.4 60.6 54.4C63.4 54.4 65.7 56.7 65.7 59.5Z" fill="#69737c"/></g><g class="cm-among-i"><path d="M90.5 58.7C90.5 61.5 88.2 63.8 85.4 63.8C82.5 63.8 80.3 61.5 80.3 58.7C80.3 55.8 82.5 53.5 85.4 53.5C88.2 53.5 90.5 55.8 90.5 58.7Z" fill="#69737c"/></g><g class="cm-among-b"><path d="M79.4 38.1C79.4 41.9 76.3 45 72.6 45C68.8 45 65.7 41.9 65.7 38.1C65.7 34.4 68.8 31.3 72.6 31.3C76.3 31.3 79.4 34.4 79.4 38.1Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>',
    "as": '<style>.cm-as-a{animation:cm-as-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:33.25px 39px}@keyframes cm-as-a{0%{transform:scale(1)}6%{transform:scale(1)}10%{transform:scale(1.08)}16%{transform:scale(1)}100%{transform:scale(1)}}.cm-as-e{animation:cm-as-e var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:58.9px 39px}@keyframes cm-as-e{0%{transform:scale(0,1);opacity:0}14%{transform:scale(0,1);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}30%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-as-b{animation:cm-as-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:106.75px 39px}@keyframes cm-as-b{0%{transform:translate(-73.5px,0px) scale(1)}10%{transform:translate(-73.5px,0px) scale(1);animation-timing-function:cubic-bezier(.45,0,.35,1)}42%{transform:translate(0px,0px) scale(1)}48%{transform:translate(0px,0px) scale(1.08)}54%{transform:translate(0px,0px) scale(1)}100%{transform:translate(0px,0px) scale(1)}}</style><g class="cm-as-a"><path d="M44.4 39C44.4 45.1 39.4 50.1 33.3 50.1C27.1 50.1 22.1 45.1 22.1 39C22.1 32.9 27.1 27.9 33.3 27.9C39.4 27.9 44.4 32.9 44.4 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g><g class="cm-as-e"><path d="M58.9 34.7L81.1 34.7" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/><path d="M58.9 43.3L81.1 43.3" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-as-b"><path d="M117.9 39C117.9 45.1 112.9 50.1 106.7 50.1C100.6 50.1 95.6 45.1 95.6 39C95.6 32.9 100.6 27.9 106.7 27.9C112.9 27.9 117.9 32.9 117.9 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>',
    "with": '<style>.cm-with-o{animation:cm-with-o var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70px 39px}@keyframes cm-with-o{0%{transform:scale(1.25);opacity:0}33%{transform:scale(1.25);opacity:0;animation-timing-function:cubic-bezier(.2,.7,.3,1)}46%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-with-b{animation:cm-with-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-with-b{0%{transform:translate(-44px,0px)}6%{transform:translate(-44px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}30%{transform:translate(5px,0px);animation-timing-function:cubic-bezier(.2,.7,.3,1)}37%{transform:translate(0px,0px)}54%{transform:translate(0px,0px)}60%{transform:translate(0px,-3px)}66%{transform:translate(0px,0px)}72%{transform:translate(0px,-3px)}78%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}.cm-with-g{animation:cm-with-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-with-g{0%{transform:translate(44px,0px)}6%{transform:translate(44px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}30%{transform:translate(-5px,0px);animation-timing-function:cubic-bezier(.2,.7,.3,1)}37%{transform:translate(0px,0px)}54%{transform:translate(0px,0px)}60%{transform:translate(0px,-3px)}66%{transform:translate(0px,0px)}72%{transform:translate(0px,-3px)}78%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><g class="cm-with-o"><path d="M115.3 39C115.3 51.7 95 62.1 70 62.1C45 62.1 24.7 51.7 24.7 39C24.7 26.3 45 15.9 70 15.9C95 15.9 115.3 26.3 115.3 39Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/></g><g class="cm-with-b"><path d="M64.9 39C64.9 43.7 61 47.5 56.3 47.5C51.6 47.5 47.8 43.7 47.8 39C47.8 34.3 51.6 30.5 56.3 30.5C61 30.5 64.9 34.3 64.9 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g><g class="cm-with-g"><path d="M92.2 39C92.2 43.7 88.4 47.5 83.7 47.5C79 47.5 75.1 43.7 75.1 39C75.1 34.3 79 30.5 83.7 30.5C88.4 30.5 92.2 34.3 92.2 39Z" fill="#69737c"/></g>',
    "of": '<style>.cm-of-s{animation:cm-of-s var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-of-s{0%{transform:translate(-13.7px,0px)}12%{transform:translate(-13.7px,0px);animation-timing-function:cubic-bezier(.2,.7,.3,1)}30%{transform:translate(9px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}44%{transform:translate(-12.7px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}58%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><path d="M62.4 39L83.4 24.3C77 15.1 65.3 11.2 54.7 14.6C44 17.9 36.8 27.8 36.8 39C36.8 50.2 44 60.1 54.7 63.4C65.3 66.8 77 62.9 83.4 53.7Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/><g class="cm-of-s"><path d="M76.1 39L97.1 24.3C103.2 33.1 103.2 44.9 97.1 53.7Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>',
    "without": '<style>.cm-without-r{animation:cm-without-r var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-without-r{0%{opacity:0}38%{opacity:0;animation-timing-function:cubic-bezier(.2,.7,.3,1)}45%{opacity:1}100%{opacity:1}}.cm-without-x{animation:cm-without-x var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-without-x{0%{opacity:0;stroke-dashoffset:1}46%{opacity:0;stroke-dashoffset:1}46.1%{opacity:1;stroke-dashoffset:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}54%{opacity:1;stroke-dashoffset:0}100%{opacity:1;stroke-dashoffset:0}}.cm-without-g{animation:cm-without-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:93.5px 39px}@keyframes cm-without-g{0%{transform:translate(-31px,0px) scale(1);opacity:1}8%{transform:translate(-31px,0px) scale(1);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}28%{transform:translate(0px,0px) scale(1);opacity:1}36%{transform:translate(0px,0px) scale(1);opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.5)}44%{transform:translate(0px,0px) scale(0.5);opacity:0}100%{transform:translate(0px,0px) scale(0.5);opacity:0}}.cm-without-b{animation:cm-without-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-without-b{0%{transform:translate(1.9px,0px)}100%{transform:translate(1.9px,0px)}}</style><g class="cm-without-r"><path d="M105.5 39C105.5 45.6 100.1 51 93.5 51C86.9 51 81.5 45.6 81.5 39C81.5 32.4 86.9 27 93.5 27C100.1 27 105.5 32.4 105.5 39Z" stroke="#69737c" stroke-width="1.283333" stroke-dasharray="3.422222 3.422222"/></g><g class="cm-without-x"><path pathLength="1" d="M84.1 29.6L102.9 48.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-without-g"><circle cx="93.5" cy="39" r="8.5" fill="#69737c"/></g><g class="cm-without-b"><path d="M51.6 39C51.6 43.7 47.8 47.5 43.1 47.5C38.4 47.5 34.5 43.7 34.5 39C34.5 34.3 38.4 30.5 43.1 30.5C47.8 30.5 51.6 34.3 51.6 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>',
    "besides": '<style>.cm-besides-p{animation:cm-besides-p var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:70.9px 39px}@keyframes cm-besides-p{0%{transform:rotate(-90deg) scale(0);opacity:0}10%{transform:rotate(-90deg) scale(0);opacity:0;animation-timing-function:cubic-bezier(.3,1.5,.5,1)}20%{transform:rotate(0deg) scale(1);opacity:1}100%{transform:rotate(0deg) scale(1);opacity:1}}.cm-besides-b{animation:cm-besides-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-besides-b{0%{transform:translate(44px,0px);opacity:0}16%{transform:translate(44px,0px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.35,1)}40%{transform:translate(-4px,0px);opacity:1}46%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}</style><path d="M48.6 39C48.6 44.7 44 49.3 38.4 49.3C32.7 49.3 28.1 44.7 28.1 39C28.1 33.3 32.7 28.7 38.4 28.7C44 28.7 48.6 33.3 48.6 39Z" fill="#69737c"/><g class="cm-besides-p"><path d="M62.3 39L79.4 39" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/><path d="M70.9 30.5L70.9 47.5" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-besides-b"><path d="M111.9 39C111.9 44.7 107.3 49.3 101.6 49.3C96 49.3 91.4 44.7 91.4 39C91.4 33.3 96 28.7 101.6 28.7C107.3 28.7 111.9 33.3 111.9 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>',
    "aside from": '<style>.cm-aside-from-g{animation:cm-aside-from-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-aside-from-g{0%{opacity:0}6%{opacity:0}13%{opacity:0.45}100%{opacity:0.45}}.cm-aside-from-l{animation:cm-aside-from-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-aside-from-l{0%{opacity:0;stroke-dashoffset:1}6%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}8.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}11.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}14.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}17.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}20.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}23.14%{opacity:1;stroke-dashoffset:0.85;animation-timing-function:linear}26%{opacity:1;stroke-dashoffset:0.67;animation-timing-function:linear}28.86%{opacity:1;stroke-dashoffset:0.49;animation-timing-function:linear}31.71%{opacity:1;stroke-dashoffset:0.34;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.22;animation-timing-function:linear}37.43%{opacity:1;stroke-dashoffset:0.12;animation-timing-function:linear}40.29%{opacity:1;stroke-dashoffset:0.05;animation-timing-function:linear}43.14%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}46%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-aside-from-h{animation:cm-aside-from-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:113.3px 39px}@keyframes cm-aside-from-h{0%{transform:translate(-58.5px,0px);opacity:0}6%{transform:translate(-58.5px,0px);opacity:0;animation-timing-function:linear}8.86%{transform:translate(-58.5px,0px);opacity:0;animation-timing-function:linear}11.71%{transform:translate(-58.5px,0px);opacity:0;animation-timing-function:linear}14.57%{transform:translate(-58.5px,0px);opacity:0;animation-timing-function:linear}17.43%{transform:translate(-58.5px,0px);opacity:0;animation-timing-function:linear}20.29%{transform:translate(-58.4px,0px);opacity:0;animation-timing-function:linear}23.14%{transform:translate(-49.6px,0px);opacity:1;animation-timing-function:linear}26%{transform:translate(-39.2px,0px);opacity:1;animation-timing-function:linear}28.86%{transform:translate(-28.8px,0px);opacity:1;animation-timing-function:linear}31.71%{transform:translate(-20px,0px);opacity:1;animation-timing-function:linear}34.57%{transform:translate(-12.8px,0px);opacity:1;animation-timing-function:linear}37.43%{transform:translate(-7.2px,0px);opacity:1;animation-timing-function:linear}40.29%{transform:translate(-3.2px,0px);opacity:1;animation-timing-function:linear}43.14%{transform:translate(-0.8px,0px);opacity:1;animation-timing-function:linear}46%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-aside-from-b{animation:cm-aside-from-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:124px 39px}@keyframes cm-aside-from-b{0%{transform:translate(-78.4px,0px)}6%{transform:translate(-78.4px,0px);animation-timing-function:linear}8.86%{transform:translate(-77.6px,0px);animation-timing-function:linear}11.71%{transform:translate(-75.2px,0px);animation-timing-function:linear}14.57%{transform:translate(-71.2px,0px);animation-timing-function:linear}17.43%{transform:translate(-65.6px,0px);animation-timing-function:linear}20.29%{transform:translate(-58.4px,0px);animation-timing-function:linear}23.14%{transform:translate(-49.6px,0px);animation-timing-function:linear}26%{transform:translate(-39.2px,0px);animation-timing-function:linear}28.86%{transform:translate(-28.8px,0px);animation-timing-function:linear}31.71%{transform:translate(-20px,0px);animation-timing-function:linear}34.57%{transform:translate(-12.8px,0px);animation-timing-function:linear}37.43%{transform:translate(-7.2px,0px);animation-timing-function:linear}40.29%{transform:translate(-3.2px,0px);animation-timing-function:linear}43.14%{transform:translate(-0.8px,0px);animation-timing-function:linear}46%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M21.7 18.9L69.6 18.9C70.5 18.9 71.3 19.7 71.3 20.6L71.3 57.4C71.3 58.3 70.5 59.1 69.6 59.1L21.7 59.1C20.8 59.1 20 58.3 20 57.4L20 20.6C20 19.7 20.8 18.9 21.7 18.9Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/><g class="cm-aside-from-g"><circle cx="45.6" cy="39" r="5.2" fill="#247dcc"/></g><g class="cm-aside-from-l"><path pathLength="1" d="M54.8 39L113.3 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-aside-from-h"><g transform="translate(113.3 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-aside-from-b"><circle cx="124" cy="39" r="5.2" fill="#247dcc"/></g>',
    "apart from": '<style>.cm-apart-from-t{animation:cm-apart-from-t var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-apart-from-t{0%{opacity:0}12%{opacity:0;animation-timing-function:cubic-bezier(.2,.7,.3,1)}16%{opacity:1}100%{opacity:1}}.cm-apart-from-a{animation:cm-apart-from-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-apart-from-a{0%{opacity:0}38%{opacity:0;animation-timing-function:cubic-bezier(.2,.7,.3,1)}46%{opacity:1}100%{opacity:1}}.cm-apart-from-b{animation:cm-apart-from-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-apart-from-b{0%{transform:translate(-41.9px,0px)}8%{transform:translate(-41.9px,0px)}12%{transform:translate(-40px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}40%{transform:translate(3px,0px)}47%{transform:translate(0px,0px)}100%{transform:translate(0px,0px)}}</style><path d="M25.1 18.9L73 18.9C73.9 18.9 74.7 19.7 74.7 20.6L74.7 57.4C74.7 58.3 73.9 59.1 73 59.1L25.1 59.1C24.2 59.1 23.4 58.3 23.4 57.4L23.4 20.6C23.4 19.7 24.2 18.9 25.1 18.9Z" fill="#edf0f2" stroke="#69737c" stroke-width="1.283333" stroke-linejoin="round"/><g class="cm-apart-from-t"><path d="M61 28.3L73 28.3C73.9 28.3 74.7 29.1 74.7 30L74.7 45.4C74.7 46.4 73.9 47.1 73 47.1L61 47.1C60.1 47.1 59.3 46.4 59.3 45.4L59.3 30C59.3 29.1 60.1 28.3 61 28.3Z" stroke="#69737c" stroke-width="1.283333" stroke-dasharray="3.422222 3.422222"/></g><g class="cm-apart-from-a"><path d="M80.7 37.7L96.9 37.7" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/><path d="M91.8 40.8L96.9 37.7L91.8 34.6" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-apart-from-b"><path d="M102.9 28.3L114.9 28.3C115.8 28.3 116.6 29.1 116.6 30L116.6 45.4C116.6 46.4 115.8 47.1 114.9 47.1L102.9 47.1C101.9 47.1 101.2 46.4 101.2 45.4L101.2 30C101.2 29.1 101.9 28.3 102.9 28.3Z" fill="#247dcc" fill-opacity="0.12"/><path d="M102.9 28.3L114.9 28.3C115.8 28.3 116.6 29.1 116.6 30L116.6 45.4C116.6 46.4 115.8 47.1 114.9 47.1L102.9 47.1C101.9 47.1 101.2 46.4 101.2 45.4L101.2 30C101.2 29.1 101.9 28.3 102.9 28.3Z" stroke="#247dcc" stroke-width="1.026667" stroke-opacity="0.65"/></g>',
    "until": '<style>.cm-until-w{animation:cm-until-w var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-until-w{0%{transform:translate(0px,0px);opacity:0.4}50%{transform:translate(0px,0px);opacity:0.4}52%{transform:translate(2.5px,0px);opacity:1}58%{transform:translate(-1.5px,0px);opacity:1}64%{transform:translate(0px,0px);opacity:1}100%{transform:translate(0px,0px);opacity:1}}.cm-until-b{animation:cm-until-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:23px 42.4px}@keyframes cm-until-b{0%{transform:scale(1)}5%{transform:scale(1.25)}12%{transform:scale(1)}100%{transform:scale(1)}}.cm-until-l{animation:cm-until-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-until-l{0%{opacity:0;stroke-dashoffset:1}8%{opacity:0;stroke-dashoffset:1}8.1%{opacity:1;stroke-dashoffset:1;animation-timing-function:linear}50%{opacity:1;stroke-dashoffset:0}100%{opacity:1;stroke-dashoffset:0}}.cm-until-m{animation:cm-until-m var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-until-m{0%{transform:translate(0px,0px)}8%{transform:translate(0px,0px);animation-timing-function:linear}50%{transform:translate(74.5px,0px)}54%{transform:translate(72px,0px)}58%{transform:translate(74.5px,0px)}100%{transform:translate(74.5px,0px)}}</style><path d="M12.7 42.4L124.7 42.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M117.8 42.4L127.3 42.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M122.2 45.5L127.3 42.4L122.2 39.3" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><g class="cm-until-w"><path d="M103.3 22.8L103.3 55.2" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-until-b"><path d="M27.3 42.4C27.3 44.8 25.4 46.7 23 46.7C20.6 46.7 18.7 44.8 18.7 42.4C18.7 40.1 20.6 38.1 23 38.1C25.4 38.1 27.3 40.1 27.3 42.4Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g><g class="cm-until-l"><path pathLength="1" d="M23 42.4L103.3 42.4" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-until-m"><circle cx="23" cy="42.4" r="4.3" fill="#247dcc"/></g>',
    "during": '<style>.cm-during-c{animation:cm-during-c var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:24.7px 39px}@keyframes cm-during-c{0%{transform:scale(0,1);opacity:0}6%{transform:scale(0,1);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}22%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-during-b{animation:cm-during-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:74.3px 39px}@keyframes cm-during-b{0%{transform:translate(-32px,0px) scale(0)}22%{transform:translate(-32px,0px) scale(0);animation-timing-function:cubic-bezier(.3,1.5,.5,1)}28%{transform:translate(-32px,0px) scale(1)}33%{transform:translate(-32px,0px) scale(1)}36%{transform:translate(-32px,0px) scale(0)}36.1%{transform:translate(26px,0px) scale(0);animation-timing-function:cubic-bezier(.3,1.5,.5,1)}42%{transform:translate(26px,0px) scale(1)}47%{transform:translate(26px,0px) scale(1)}50%{transform:translate(26px,0px) scale(0)}50.1%{transform:translate(0px,0px) scale(0);animation-timing-function:cubic-bezier(.3,1.5,.5,1)}57%{transform:translate(0px,0px) scale(1)}100%{transform:translate(0px,0px) scale(1)}}</style><path d="M12.7 39L124.7 39" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M117.9 39L127.3 39" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M122.2 42.1L127.3 39L122.2 35.9" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><g class="cm-during-c"><path d="M26.4 27L111.9 27C112.8 27 113.6 27.8 113.6 28.7L113.6 49.3C113.6 50.2 112.8 51 111.9 51L26.4 51C25.5 51 24.7 50.2 24.7 49.3L24.7 28.7C24.7 27.8 25.5 27 26.4 27Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-width="1.026667" stroke-opacity="0.65"/></g><g class="cm-during-b"><path d="M80.3 39C80.3 42.3 77.6 45 74.3 45C71 45 68.3 42.3 68.3 39C68.3 35.7 71 33 74.3 33C77.6 33 80.3 35.7 80.3 39Z" fill="#247dcc" stroke="#247dcc" stroke-width="1.283333"/></g>',
    "since": '<style>.cm-since-f{animation:cm-since-f var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:33.25px 45.4px}@keyframes cm-since-f{0%{transform:scale(0.4);opacity:0}9%{transform:scale(0.4);opacity:0;animation-timing-function:cubic-bezier(.3,1.5,.5,1)}18%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-since-g{animation:cm-since-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:33.25px 45.4px}@keyframes cm-since-g{0%{transform:scale(0)}4%{transform:scale(0);animation-timing-function:cubic-bezier(.3,1.5,.5,1)}12%{transform:scale(1)}100%{transform:scale(1)}}.cm-since-l{animation:cm-since-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-since-l{0%{opacity:0;stroke-dashoffset:1}20%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}23%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}26%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}32%{opacity:1;stroke-dashoffset:0.93;animation-timing-function:linear}35%{opacity:1;stroke-dashoffset:0.84;animation-timing-function:linear}38%{opacity:1;stroke-dashoffset:0.75;animation-timing-function:linear}41%{opacity:1;stroke-dashoffset:0.65;animation-timing-function:linear}44%{opacity:1;stroke-dashoffset:0.56;animation-timing-function:linear}47%{opacity:1;stroke-dashoffset:0.47;animation-timing-function:linear}50%{opacity:1;stroke-dashoffset:0.37;animation-timing-function:linear}53%{opacity:1;stroke-dashoffset:0.28;animation-timing-function:linear}56%{opacity:1;stroke-dashoffset:0.19;animation-timing-function:linear}59%{opacity:1;stroke-dashoffset:0.09;animation-timing-function:linear}62%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-since-h{animation:cm-since-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:103.2px 45.4px}@keyframes cm-since-h{0%{transform:translate(-61.05px,0px);opacity:0}20%{transform:translate(-61.05px,0px);opacity:0;animation-timing-function:linear}23%{transform:translate(-61.05px,0px);opacity:0;animation-timing-function:linear}26%{transform:translate(-61.05px,0px);opacity:0;animation-timing-function:linear}29%{transform:translate(-61.05px,0px);opacity:0;animation-timing-function:linear}32%{transform:translate(-56.96px,0px);opacity:1;animation-timing-function:linear}35%{transform:translate(-51.27px,0px);opacity:1;animation-timing-function:linear}38%{transform:translate(-45.57px,0px);opacity:1;animation-timing-function:linear}41%{transform:translate(-39.88px,0px);opacity:1;animation-timing-function:linear}44%{transform:translate(-34.18px,0px);opacity:1;animation-timing-function:linear}47%{transform:translate(-28.48px,0px);opacity:1;animation-timing-function:linear}50%{transform:translate(-22.79px,0px);opacity:1;animation-timing-function:linear}53%{transform:translate(-17.09px,0px);opacity:1;animation-timing-function:linear}56%{transform:translate(-11.39px,0px);opacity:1;animation-timing-function:linear}59%{transform:translate(-5.7px,0px);opacity:1;animation-timing-function:linear}62%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-since-b{animation:cm-since-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:113px 45.4px}@keyframes cm-since-b{0%{transform:translate(-79.75px,0px)}20%{transform:translate(-79.75px,0px);animation-timing-function:linear}23%{transform:translate(-74.05px,0px);animation-timing-function:linear}26%{transform:translate(-68.36px,0px);animation-timing-function:linear}29%{transform:translate(-62.66px,0px);animation-timing-function:linear}32%{transform:translate(-56.96px,0px);animation-timing-function:linear}35%{transform:translate(-51.27px,0px);animation-timing-function:linear}38%{transform:translate(-45.57px,0px);animation-timing-function:linear}41%{transform:translate(-39.88px,0px);animation-timing-function:linear}44%{transform:translate(-34.18px,0px);animation-timing-function:linear}47%{transform:translate(-28.48px,0px);animation-timing-function:linear}50%{transform:translate(-22.79px,0px);animation-timing-function:linear}53%{transform:translate(-17.09px,0px);animation-timing-function:linear}56%{transform:translate(-11.39px,0px);animation-timing-function:linear}59%{transform:translate(-5.7px,0px);animation-timing-function:linear}62%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><path d="M12.7 45.4L124.7 45.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M117.9 45.4L127.3 45.4" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><path d="M122.2 48.5L127.3 45.4L122.2 42.3" stroke="#69737c" stroke-width="1.454444" stroke-linecap="round" stroke-linejoin="round"/><g class="cm-since-f"><path d="M33.3 33.4L29.8 26.6M39.2 34.3L44.4 28.3M25.6 36L17.9 33.4" stroke="#247dcc" stroke-width="2.138889" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-since-g"><circle cx="33.25" cy="45.4" r="5.9" fill="#247dcc"/></g><g class="cm-since-l"><path pathLength="1" d="M42.15 45.4L103.2 45.4" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-since-h"><g transform="translate(103.2 45.4) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-since-b"><circle cx="113" cy="45.4" r="4.3" fill="#247dcc"/></g>',
    "after": '<style>.cm-after-r{animation:cm-after-r var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-after-r{0%{transform:translate(-58px,0px)}6%{transform:translate(-58px,0px);animation-timing-function:cubic-bezier(.45,0,.35,1)}44%{transform:translate(11px,0px)}54%{transform:translate(14px,0px)}60%{transform:translate(11px,0px)}66%{transform:translate(14px,0px)}72%{transform:translate(11px,0px)}100%{transform:translate(11px,0px)}}.cm-after-g{animation:cm-after-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-after-g{0%{opacity:0}16%{opacity:0}23%{opacity:0.28}100%{opacity:0.28}}.cm-after-l{animation:cm-after-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-after-l{0%{opacity:0;stroke-dashoffset:1}16%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}18.57%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}21.14%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}23.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}26.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}28.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}31.43%{opacity:0;stroke-dashoffset:0.94;animation-timing-function:linear}34%{opacity:1;stroke-dashoffset:0.74;animation-timing-function:linear}36.57%{opacity:1;stroke-dashoffset:0.54;animation-timing-function:linear}39.14%{opacity:1;stroke-dashoffset:0.38;animation-timing-function:linear}41.71%{opacity:1;stroke-dashoffset:0.24;animation-timing-function:linear}44.29%{opacity:1;stroke-dashoffset:0.14;animation-timing-function:linear}46.86%{opacity:1;stroke-dashoffset:0.06;animation-timing-function:linear}49.43%{opacity:1;stroke-dashoffset:0.02;animation-timing-function:linear}52%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-after-h{animation:cm-after-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:74.7px 39px}@keyframes cm-after-h{0%{transform:translate(-47.9px,0px);opacity:0}16%{transform:translate(-47.9px,0px);opacity:0;animation-timing-function:linear}18.57%{transform:translate(-47.9px,0px);opacity:0;animation-timing-function:linear}21.14%{transform:translate(-47.9px,0px);opacity:0;animation-timing-function:linear}23.71%{transform:translate(-47.9px,0px);opacity:0;animation-timing-function:linear}26.29%{transform:translate(-47.9px,0px);opacity:0;animation-timing-function:linear}28.86%{transform:translate(-47.9px,0px);opacity:0;animation-timing-function:linear}31.43%{transform:translate(-44.92px,0px);opacity:0;animation-timing-function:linear}34%{transform:translate(-35.5px,0px);opacity:1;animation-timing-function:linear}36.57%{transform:translate(-26.08px,0px);opacity:1;animation-timing-function:linear}39.14%{transform:translate(-18.11px,0px);opacity:1;animation-timing-function:linear}41.71%{transform:translate(-11.59px,0px);opacity:1;animation-timing-function:linear}44.29%{transform:translate(-6.52px,0px);opacity:1;animation-timing-function:linear}46.86%{transform:translate(-2.9px,0px);opacity:1;animation-timing-function:linear}49.43%{transform:translate(-0.72px,0px);opacity:1;animation-timing-function:linear}52%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-after-b{animation:cm-after-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:87px 39px}@keyframes cm-after-b{0%{transform:translate(-71px,0px)}16%{transform:translate(-71px,0px);animation-timing-function:linear}18.57%{transform:translate(-70.28px,0px);animation-timing-function:linear}21.14%{transform:translate(-68.1px,0px);animation-timing-function:linear}23.71%{transform:translate(-64.48px,0px);animation-timing-function:linear}26.29%{transform:translate(-59.41px,0px);animation-timing-function:linear}28.86%{transform:translate(-52.89px,0px);animation-timing-function:linear}31.43%{transform:translate(-44.92px,0px);animation-timing-function:linear}34%{transform:translate(-35.5px,0px);animation-timing-function:linear}36.57%{transform:translate(-26.08px,0px);animation-timing-function:linear}39.14%{transform:translate(-18.11px,0px);animation-timing-function:linear}41.71%{transform:translate(-11.59px,0px);animation-timing-function:linear}44.29%{transform:translate(-6.52px,0px);animation-timing-function:linear}46.86%{transform:translate(-2.9px,0px);animation-timing-function:linear}49.43%{transform:translate(-0.72px,0px);animation-timing-function:linear}52%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><g class="cm-after-r"><path d="M117.4 39C117.4 43.7 113.6 47.5 108.9 47.5C104.2 47.5 100.3 43.7 100.3 39C100.3 34.3 104.2 30.5 108.9 30.5C113.6 30.5 117.4 34.3 117.4 39Z" fill="#69737c"/></g><g class="cm-after-g"><circle cx="16" cy="39" r="6.8" fill="#247dcc"/></g><g class="cm-after-l"><path pathLength="1" d="M26.8 39L74.7 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-after-h"><g transform="translate(74.7 39) rotate(0)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-after-b"><circle cx="87" cy="39" r="6.8" fill="#247dcc"/></g>',
    "before": '<style>.cm-before-n{animation:cm-before-n var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:112.3px 39px}@keyframes cm-before-n{0%{transform:scale(0.7);opacity:0.3}4%{transform:scale(0.7);opacity:0.3;animation-timing-function:cubic-bezier(.3,1.5,.5,1)}14%{transform:scale(1.12);opacity:1}20%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-before-g{animation:cm-before-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both}@keyframes cm-before-g{0%{opacity:0}20%{opacity:0}27%{opacity:0}100%{opacity:0}}.cm-before-l{animation:cm-before-l var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;stroke-dasharray:1 2}@keyframes cm-before-l{0%{opacity:0;stroke-dashoffset:1}20%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}22.43%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}24.86%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}27.29%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}29.71%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}32.14%{opacity:0;stroke-dashoffset:1;animation-timing-function:linear}34.57%{opacity:1;stroke-dashoffset:0.87;animation-timing-function:linear}37%{opacity:1;stroke-dashoffset:0.69;animation-timing-function:linear}39.43%{opacity:1;stroke-dashoffset:0.51;animation-timing-function:linear}41.86%{opacity:1;stroke-dashoffset:0.35;animation-timing-function:linear}44.29%{opacity:1;stroke-dashoffset:0.23;animation-timing-function:linear}46.71%{opacity:1;stroke-dashoffset:0.13;animation-timing-function:linear}49.14%{opacity:1;stroke-dashoffset:0.06;animation-timing-function:linear}51.57%{opacity:1;stroke-dashoffset:0.01;animation-timing-function:linear}54%{opacity:1;stroke-dashoffset:0;animation-timing-function:linear}100%{opacity:1;stroke-dashoffset:0}}.cm-before-h{animation:cm-before-h var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:30.7px 39px}@keyframes cm-before-h{0%{transform:translate(68.3px,0px);opacity:0}20%{transform:translate(68.3px,0px);opacity:0;animation-timing-function:linear}22.43%{transform:translate(68.3px,0px);opacity:0;animation-timing-function:linear}24.86%{transform:translate(68.3px,0px);opacity:0;animation-timing-function:linear}27.29%{transform:translate(68.3px,0px);opacity:0;animation-timing-function:linear}29.71%{transform:translate(68.3px,0px);opacity:0;animation-timing-function:linear}32.14%{transform:translate(68.3px,0px);opacity:0;animation-timing-function:linear}34.57%{transform:translate(59.66px,0px);opacity:1;animation-timing-function:linear}37%{transform:translate(47.15px,0px);opacity:1;animation-timing-function:linear}39.43%{transform:translate(34.64px,0px);opacity:1;animation-timing-function:linear}41.86%{transform:translate(24.06px,0px);opacity:1;animation-timing-function:linear}44.29%{transform:translate(15.4px,0px);opacity:1;animation-timing-function:linear}46.71%{transform:translate(8.66px,0px);opacity:1;animation-timing-function:linear}49.14%{transform:translate(3.85px,0px);opacity:1;animation-timing-function:linear}51.57%{transform:translate(0.96px,0px);opacity:1;animation-timing-function:linear}54%{transform:translate(0px,0px);opacity:1;animation-timing-function:linear}100%{transform:translate(0px,0px);opacity:1}}.cm-before-b{animation:cm-before-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:18px 39px}@keyframes cm-before-b{0%{transform:translate(94.3px,0px)}20%{transform:translate(94.3px,0px);animation-timing-function:linear}22.43%{transform:translate(93.34px,0px);animation-timing-function:linear}24.86%{transform:translate(90.45px,0px);animation-timing-function:linear}27.29%{transform:translate(85.64px,0px);animation-timing-function:linear}29.71%{transform:translate(78.9px,0px);animation-timing-function:linear}32.14%{transform:translate(70.24px,0px);animation-timing-function:linear}34.57%{transform:translate(59.66px,0px);animation-timing-function:linear}37%{transform:translate(47.15px,0px);animation-timing-function:linear}39.43%{transform:translate(34.64px,0px);animation-timing-function:linear}41.86%{transform:translate(24.06px,0px);animation-timing-function:linear}44.29%{transform:translate(15.4px,0px);animation-timing-function:linear}46.71%{transform:translate(8.66px,0px);animation-timing-function:linear}49.14%{transform:translate(3.85px,0px);animation-timing-function:linear}51.57%{transform:translate(0.96px,0px);animation-timing-function:linear}54%{transform:translate(0px,0px);animation-timing-function:linear}100%{transform:translate(0px,0px)}}</style><g class="cm-before-n"><path d="M122.6 39C122.6 44.7 118 49.3 112.3 49.3C106.6 49.3 102 44.7 102 39C102 33.3 106.6 28.7 112.3 28.7C118 28.7 122.6 33.3 122.6 39Z" stroke="#69737c" stroke-width="1.283333" stroke-dasharray="3.422222 3.422222"/></g><g class="cm-before-g"><circle cx="112.3" cy="39" r="10.3" fill="#247dcc"/></g><g class="cm-before-l"><path pathLength="1" d="M99 39L30.7 39" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cm-before-h"><g transform="translate(30.7 39) rotate(180)"><path d="M-5.3 -3.3L0 0L-5.3 3.3" stroke="#247dcc" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></g></g><g class="cm-before-b"><circle cx="18" cy="39" r="7.2" fill="#247dcc"/></g>',
    "for me": '<style>.cm-for-me-c{animation:cm-for-me-c var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:30px 39px}@keyframes cm-for-me-c{0%{transform:scale(0.1,0.04);opacity:0}12%{transform:scale(0.1,0.04);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}46%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-for-me-a{animation:cm-for-me-a var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:43px 39px}@keyframes cm-for-me-a{0%{transform:scale(0.05,0.4);opacity:0}12%{transform:scale(0.05,0.4);opacity:1;animation-timing-function:cubic-bezier(.2,.7,.3,1)}46%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}.cm-for-me-g{animation:cm-for-me-g var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:30px 39px}@keyframes cm-for-me-g{0%{transform:scale(1)}4%{transform:scale(0.82)}13%{transform:scale(1.15)}22%{transform:scale(1)}100%{transform:scale(1)}}.cm-for-me-b{animation:cm-for-me-b var(--cm-t,3.4s) ease-in-out var(--cm-n,infinite) both;transform-origin:93.5px 39px}@keyframes cm-for-me-b{0%{transform:translate(0px,0px) scale(1)}34%{transform:translate(0px,0px) scale(1)}40%{transform:translate(4px,0px) scale(1.25)}48%{transform:translate(0px,0px) scale(0.95)}54%{transform:translate(0px,0px) scale(1)}100%{transform:translate(0px,0px) scale(1)}}</style><g class="cm-for-me-c"><path d="M30 39L100 3.9C113.5 25.7 113.5 52.3 100 74.1Z" fill="#247dcc" fill-opacity="0.12" stroke="#247dcc" stroke-opacity="0.65" stroke-width="1.08"/></g><g class="cm-for-me-a"><path d="M43 35.4L62 35.4L62 29.1L80.5 39L62 48.9L62 42.6L43 42.6Z" fill="#247dcc"/></g><g class="cm-for-me-g"><circle cx="30" cy="39" r="6.8" fill="#69737c"/></g><g class="cm-for-me-b"><circle cx="93.5" cy="39" r="6.8" fill="#247dcc"/></g>'
  };

  // core/coremotion.js
  var key = (w) => String(w == null ? "" : w).trim().toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, "").replace(/\s+/g, " ");
  function coreMove(w, o = {}) {
    const k = key(w);
    if (!Object.prototype.hasOwnProperty.call(COREMOTION, k)) return "";
    return `<svg viewBox="${o.view || "0 0 140 78"}" fill="none" aria-hidden="true" ${o.attr || ""}>${o.once ? '<g style="--cm-n:1;--cm-t:1.7s">' : "<g>"}${COREMOTION[k]}</g></svg>`;
  }

  // core/coreimg.js
  var key2 = (w) => String(w == null ? "" : w).trim().toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, "").replace(/\s+/g, " ");
  var get = (w) => Object.prototype.hasOwnProperty.call(COREIMG, key2(w)) ? COREIMG[key2(w)] : null;
  var hasCore = (w) => !!get(w) || !!verbKey(key2(w));
  var row = (k, ja) => {
    const c = COREIMG[k];
    return `<span style="display:flex;align-items:center;justify-content:center;gap:10px">${coreMove(k, { attr: 'style="flex:0 0 122px;width:122px;height:68px;display:block"' })}${ja === 0 ? "" : `<span style="flex:1;min-width:0;line-height:1.35"><strong style="display:block;font-size:14px;font-weight:800;color:#20303f">${c[1]}</strong>${c[2] ? `<span style="display:block;font-size:11.5px;color:#566476;font-weight:500">${c[2]}</span>` : ""}</span>`}</span>`;
  };
  function coreImg(w, o = {}) {
    if (!get(w)) return verbCard(verbKey(key2(w)), o);
    const k = key2(w);
    return `<span class="cs-core" style="display:block;margin:6px auto;padding:6px 10px;max-width:340px;background:#fff;border:1.5px solid #cfe0f1;border-radius:12px;text-align:left;color:#20303f">${(k === "for" ? ["for", "for me"] : [k]).map((x) => row(x, o.ja)).join("")}</span>`;
  }

  // core/reader.js
  var FONT = { xs: 14, s: 17, m: 20, l: 23, xl: 28 };
  var FK = Object.keys(FONT);
  var POSPREF = {
    S: ["n", "pr", "art", "det", "adj", "num"],
    O: ["n", "pr", "art", "det", "adj", "num"],
    I: ["pr", "n"],
    C: ["adj", "n", "pr"],
    P: ["prep", "n", "art", "det", "adj", "adv"],
    T: ["prep", "conj", "n", "adv", "det", "art"],
    M: ["prep", "adv", "n", "art", "det", "adj"],
    R: ["conj", "prep"],
    F: ["conj"]
  };
  var esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var HTML = `<header class="rdTop"><button class="gear" data-k="back"></button><div class="rdStory" data-k="title"></div>
  <button class="gear" data-k="fontM" aria-label="\u6587\u5B57\u3092\u5C0F\u3055\u304F">A\u2212</button><button class="gear" data-k="fontP" aria-label="\u6587\u5B57\u3092\u5927\u304D\u304F">A\uFF0B</button><button class="gear" data-k="set" aria-label="\u8868\u793A\u306E\u8A2D\u5B9A">\u2699</button></header>
<div class="rdModeRow" data-k="modeRow"><div class="rdSeg" data-k="seg"><button data-v="read">\u8AAD\u3080</button><button data-v="solve">\u89E3\u304F</button></div><button class="gear" data-k="gram">\u30C1\u30E3\u30F3\u30AF</button><button class="gear" data-k="jaBtn">\u8A33</button><button class="gear" data-k="hint">\u{1F4A1}\u30D2\u30F3\u30C8</button></div>
<div class="rdQ"><button data-k="qPrev" class="qNav" aria-label="\u524D\u306E\u554F\u984C">\u2039</button>
  <div class="rdQText"><span class="rdQNum" data-k="qNum"></span><b data-k="q"></b><span class="rdAns" data-k="ans"></span></div>
  <button data-k="qNext" class="qNav" aria-label="\u6B21\u306E\u554F\u984C">\u203A</button></div>
<div class="rdChoices" data-k="choices"></div>
<div class="rdGest" data-k="gest"><div class="rdPad"><div class="rdPadHint">\u3053\u306E\u5E83\u3044\u5834\u6240\u306E\u3069\u3053\u3092\u30C9\u30E9\u30C3\u30B0\u3057\u3066\u3082\u3001\u82F1\u6587\u304C\u52D5\u304F\u3088</div>
  <div class="rdCtxBox" data-k="prevLine"></div>
  <section class="rdLane" data-k="lane" aria-label="\u304A\u8A71\u306E\u6587"><div class="strip" data-k="strip"></div><div class="cutline" data-k="cutline" data-lbl="\u7DDA\u306E\u4F4D\u7F6E"></div><div class="fadeL"></div><div class="fadeR"></div></section>
  <div class="rdCtxBox" data-k="nextLine"></div></div>
<div class="rdInfo" data-k="info" hidden></div>
<div class="rdSenNav"><button data-k="up" class="navBtn" aria-label="\u524D\u306E\u6587">\u25B2</button><span data-k="senNum"></span><button data-k="down" class="navBtn" aria-label="\u6B21\u306E\u6587">\u25BC</button><button data-k="say" class="navBtn wide" aria-label="\u3053\u306E\u6587\u3092\u8AAD\u307F\u4E0A\u3052\u308B">\u{1F50A} \u805E\u304F</button><button data-k="lines" class="navBtn wide" aria-label="\u8868\u793A\u3059\u308B\u6587\u306E\u6570">\u8868\u793A 1</button></div>
<input type="range" data-k="bar" class="scrub" min="0" max="10" step="1" aria-label="\u6587\u306E\u4E2D\u306E\u4F4D\u7F6E">
<p class="rdHelp" data-k="help"></p></div>
<div class="rdBtns" data-k="btns"></div>
<button class="primary rdCheck" data-k="check">\u7B54\u3048\u5408\u308F\u305B</button>
<div class="rdModal" data-k="modal" hidden><div class="rdSheet" data-k="sheet" role="dialog" aria-modal="true"></div></div>`;
  function createReader(core2) {
    const store = createStore("reader");
    const S = Object.assign({ font: "m", lines: 2, seg: true, role: true, ja: true, always: false, view: "read", disp: "easy" }, store.get("settings") || {});
    const save = () => store.set("settings", S);
    if (!S.v2) {
      S.lines = 2;
      S.v2 = 1;
      save();
    }
    let cur = null;
    function open(story, opts = {}) {
      if (cur) cur.close(true);
      const root = document.createElement("div");
      root.className = "cs-reader";
      root.innerHTML = HTML;
      document.body.appendChild(root);
      const $ = (k) => root.querySelector(`[data-k="${k}"]`);
      const dict = core2.dict;
      let dictReady = dict.loaded;
      const sens = story.list.map(([en, ja]) => parseSentence(en, ja));
      const qs = (story.questions || []).map((q) => {
        if (Array.isArray(q)) {
          const [si, ui, qq] = q, u = sens[si].units[ui];
          return { type: "range", si, a: u.s, b: u.e, alts: [], partials: [], q: qq, ans: null };
        }
        return { alts: [], partials: [], ...q, ans: null };
      });
      const test = story.mode === "test";
      const RD = {
        qi: 0,
        si: 0,
        p: 0,
        start: null,
        sel: null,
        hints: 0,
        hintOn: false,
        hintQ: /* @__PURE__ */ new Set(),
        gpos: [],
        view: opts.view || S.view,
        gramOn: !!S.always,
        showJa: false,
        info: null,
        fullOpen: false,
        saying: false,
        hintPolicy: test ? story.hint || "none" : "grammar",
        hintCost: test ? story.hintCost == null ? 20 : +story.hintCost : 0
      };
      const sen = () => sens[RD.si];
      const view = () => test ? "solve" : qs.length ? RD.view : "read";
      const applyFont = () => root.style.setProperty("--laneFont", FONT[S.font] + "px");
      const speak = (t) => core2.speech.speak(t, { rate: 0.9 });
      const stopSay = () => {
        core2.speech.stop();
        RD.saying = false;
        $("say").textContent = "\u{1F50A} \u805E\u304F";
      };
      const beep = (k) => {
        const s = core2.sound;
        ({ mini: () => s.beep(1250, 0.04, "triangle", 0.07), great: () => s.beep(988, 0.09, "sine", 0.13), excellent: () => {
          s.beep(880, 0.07, "sine", 0.14);
          setTimeout(() => s.beep(1320, 0.09, "sine", 0.12), 55);
        } }[k] || (() => {
        }))();
      };
      const lineX = () => Math.round($("lane").clientWidth * 0.34);
      const ro = new ResizeObserver(() => render(true));
      if (!dictReady) dict.ready().then(() => {
        dictReady = true;
        if (cur && cur.root === root) infoUI();
      }, () => {
      });
      const sheet = (html, closable = true) => {
        $("sheet").innerHTML = html;
        $("modal").hidden = false;
        $("modal").onclick = (e) => {
          if (closable && e.target === $("modal")) closeSheet();
        };
      };
      const closeSheet = () => {
        $("modal").hidden = true;
        $("sheet").innerHTML = "";
      };
      const ask = (msg, yes) => new Promise((ok) => {
        sheet(`<p class="note" style="white-space:pre-line;font-size:14px">${esc(msg)}</p><div class="btns"><button class="ghost" data-a="no">\u3084\u3081\u308B</button><button class="primary" data-a="yes">${esc(yes)}</button></div>`, false);
        $("sheet").querySelector("[data-a=no]").onclick = () => {
          closeSheet();
          ok(false);
        };
        $("sheet").querySelector("[data-a=yes]").onclick = () => {
          closeSheet();
          ok(true);
        };
      });
      function modeUI(v) {
        const hasQ = qs.length > 0;
        $("seg").hidden = test || !hasQ;
        $("seg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
        $("gram").hidden = v !== "read";
        $("gram").classList.toggle("on", !!RD.gramOn);
        $("jaBtn").hidden = v !== "read" || test || S.ja === false;
        $("jaBtn").classList.toggle("on", !!RD.showJa);
        $("hint").hidden = v !== "solve" || RD.hintPolicy === "none";
        $("hint").classList.toggle("on", !!RD.hintOn);
        $("hint").textContent = "\u{1F4A1}\u30D2\u30F3\u30C8" + (RD.hintCost ? `\uFF08\u2212${RD.hintCost}\u70B9\uFF09` : "");
        $("modeRow").hidden = [...$("modeRow").children].every((c) => c.hidden);
      }
      function wordInfoHTML(sn, wi, ja) {
        const raw = sn.words[wi], clean = raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9'’]+$/g, ""), u = sn.units[sn.unitOf[wi]];
        let pref = POSPREF[u.role] || [];
        if (u.role === "V") pref = wi < u.e ? ["aux", "v"] : ["v", "aux"];
        const e = dict.lookup(raw, pref);
        const ph = dict.phraseAt(sn.words, wi), phH = ph ? `<div class="riNote">\u719F\u8A9E\u30FB\u8907\u5408\u8A9E\uFF1A<b>${esc(ph.ws.join(" "))}</b>${ja ? ` \uFF1D ${esc(ph.m)}` : ""}</div>` : "";
        if (!e) return `<div><span class="posTag">${!dictReady ? "\u8F9E\u66F8\u3092\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026" : /^[A-Z]/.test(clean) && wi > 0 ? "\u540D\u524D\u306A\u3069" : "\u8F9E\u66F8\u306B\u306A\u3044\u5358\u8A9E"}</span> <b>${esc(clean)}</b>${phH}</div>`;
        if (u.role === "V" && wi < u.e && !e.pos.some((p) => p[0] === "aux")) pref = ["v", "aux"];
        const rk = (t) => {
          const i = pref.indexOf(t);
          return i < 0 ? 99 : i;
        };
        const [main, ...rest] = [...e.pos].sort((x, y) => rk(x[0]) - rk(y[0]));
        const P = dict.POSN, base2 = e.w.toLowerCase() !== clean.toLowerCase() ? `<small class="riBase">\uFF08\u5143\u306E\u5F62 ${esc(e.w)}${e.neg ? "\uFF0Bnot" : ""}\uFF09</small>` : "";
        return `<div><span class="posTag">${P[main[0]] || main[0]}</span> <b>${esc(clean)}</b>${base2}${ja ? ` \uFF1D ${esc(main[1])}` : ""}` + (rest.length ? `<div class="riNote">\u307B\u304B\u306B\uFF1A${rest.map(([t, m]) => (P[t] || t) + (ja ? `\uFF08${esc(m)}\uFF09` : "")).join("\u3001")}</div>` : "") + phH + coreImg(clean, { pos: main[0], meaning: main[1], ja: ja ? 1 : 0 }) + "</div>";
      }
      function infoUI() {
        const el = $("info");
        if (view() !== "read") {
          el.innerHTML = "";
          el.hidden = true;
          return;
        }
        const sn = sen(), d2 = S.disp, ja = RD.showJa, roleOn = RD.gramOn && S.role !== false;
        let h = "";
        const inf = RD.info && RD.info.si === RD.si && RD.info.chunk === !!RD.gramOn ? RD.info : null;
        if (inf && inf.chunk) {
          const u = sn.units[inf.u], rn = RN[u.role] || ["", u.role], note = u.note || [];
          const tag = d2 === "gram" ? rn[1] : d2 === "both" ? `${rn[0]}\uFF0F${rn[1]}` : rn[0];
          const nt = d2 === "gram" ? note[1] || "" : d2 === "both" ? [note[0], note[1]].filter(Boolean).join("\uFF0F") : note[0] || "";
          h += `<div><span class="roleTag r${u.role}">${esc(tag) || "\u3000"}</span> <b>${esc(u.text)}</b>${ja && u.jp ? ` \uFF1D ${esc(u.jp)}` : ""}${nt ? `<div class="riNote">${esc(nt)}</div>` : ""}</div>`;
        }
        if (inf && !inf.chunk) h += wordInfoHTML(sn, inf.wi, ja);
        if (ja) {
          h += `<button class="riFull" data-a="full">\u5168\u6587\u306E\u8A33 ${RD.fullOpen ? "\u25B2" : "\u25BC"}</button>`;
          if (RD.fullOpen) {
            if (sn.units.some((u) => u.jp)) h += `<div class="il">${sn.units.map((u) => `<span class="ilItem"${roleOn ? ` style="--c:var(--c${u.role})"` : ""}><span class="ilEn">${esc(u.text)}</span>${u.jp ? `<span class="ilJp">${esc(u.jp)}</span>` : ""}</span>`).join("")}</div>`;
            if (sn.ja) h += `<div class="riJa">${esc(sn.ja)}</div>`;
          }
        }
        el.innerHTML = h;
        el.hidden = !h;
        const f = el.querySelector("[data-a=full]");
        if (f) f.onclick = () => {
          RD.fullOpen = !RD.fullOpen;
          infoUI();
        };
      }
      function infoTap(wi) {
        if (wi < 0) {
          RD.info = null;
          render(true);
          return;
        }
        const sn = sen(), ui = sn.unitOf[wi], u = sn.units[ui], chunk = !!RD.gramOn;
        if (!test) {
          stopSay();
          speak(chunk ? u.text : sn.words[wi].replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9'’]+$/g, ""));
        }
        const same = RD.info && RD.info.si === RD.si && RD.info.chunk === chunk && (chunk ? RD.info.u === ui : RD.info.wi === wi);
        RD.info = same ? null : chunk ? { si: RD.si, chunk: true, u: ui, s: u.s, e: u.e } : { si: RD.si, chunk: false, wi, s: wi, e: wi };
        render(true);
      }
      function settingsUI() {
        const sel = (k, v, list) => `<select data-s="${k}">${list.map(([a, b]) => `<option value="${a}"${String(v) === a ? " selected" : ""}>${b}</option>`).join("")}</select>`;
        const onoff = (k, v) => sel(k, v ? "on" : "off", [["on", "\u30AA\u30F3"], ["off", "\u30AA\u30D5"]]);
        sheet(`<h2>\u8868\u793A\u306E\u8A2D\u5B9A</h2>
        ${test ? "" : `<p class="note">\u300C\u8AAD\u3080\u300D\u3067\u300C\u30C1\u30E3\u30F3\u30AF\u300D\u3092\u62BC\u3057\u305F\u3068\u304D\u306E\u898B\u3048\u65B9\u3092\u9078\u3079\u307E\u3059\u3002</p>
        <div class="row"><label>\u533A\u5207\u308A</label>${onoff("seg", S.seg !== false)}</div>
        <div class="row"><label>\u5F79\u5272\u306E\u8272</label>${onoff("role", S.role !== false)}</div>
        <div class="row"><label>\u65E5\u672C\u8A9E\u306E\u300C\u8A33\u300D\u30DC\u30BF\u30F3</label>${onoff("ja", S.ja !== false)}</div>
        <div class="row"><label>\u6700\u521D\u304B\u3089\u30C1\u30E3\u30F3\u30AF\u3067\u898B\u308B</label>${onoff("always", !!S.always)}</div>
        <div class="row"><label>\u5F79\u5272\u306E\u540D\u524D</label>${sel("disp", S.disp, [["easy", "\u304B\u3093\u305F\u3093\uFF08\u8AB0\u304C\u30FB\u3059\u308B\uFF09"], ["gram", "\u6587\u6CD5\uFF08\u4E3B\u8A9E\u30FB\u52D5\u8A5E\uFF09"], ["both", "\u4E21\u65B9"]])}</div>`}
        <div class="row"><label>\u8868\u793A\u3059\u308B\u6587\u306E\u6570</label>${sel("lines", S.lines, [["1", "1\u6587\uFF08\u4ECA\u306E\u6587\u3060\u3051\uFF09"], ["2", "2\u6587\uFF08\u6B21\u306E\u6587\u3082\uFF09"], ["3", "3\u6587\uFF08\u524D\u5F8C\u306E\u6587\u3082\uFF09"]])}</div>
        <p class="note" style="font-size:10px">\u5358\u8A9E\u306E\u8F9E\u66F8\uFF1AEJDict\uFF08CC0\uFF09\uFF0F\u54C1\u8A5E\uFF1AWordNet 3.1\uFF08Princeton University\uFF09\uFF0F\u8A9E\u306E\u9078\u3073\u65B9\uFF1AFrequencyWords\uFF08CC BY-SA 4.0\uFF09</p>
        <div class="btns"><button class="primary" data-a="close">\u9589\u3058\u308B</button></div>`);
        $("sheet").querySelectorAll("select").forEach((s) => s.onchange = () => {
          const k = s.dataset.s, v = s.value;
          if (k === "lines") S.lines = +v;
          else if (k === "disp") S.disp = v;
          else {
            S[k] = v === "on";
            if (k === "always") RD.gramOn = S.always;
          }
          save();
        });
        $("sheet").querySelector("[data-a=close]").onclick = () => {
          closeSheet();
          render(true);
        };
      }
      function range() {
        if (RD.sel && RD.sel.si === RD.si) return [RD.sel.a, RD.sel.b];
        if (RD.start && RD.start.si === RD.si) {
          const g1 = Math.min(RD.start.g, RD.p), g2 = Math.max(RD.start.g, RD.p);
          return [g1, g2 - 1];
        }
        return [-1, -2];
      }
      function render(noAnim) {
        if (!root.isConnected) return;
        setTimeout(coachTick, 0);
        const sn = sen(), n = sn.words.length, [ra, rb] = range(), q = qs[RD.qi];
        const unitEnds = new Set(sn.units.map((u) => u.e));
        const v = view(), gOn = v === "read" ? RD.gramOn : RD.hintOn && RD.hintPolicy === "grammar";
        const segOn = gOn && (v !== "read" || S.seg !== false), roleOn = gOn && (v !== "read" || S.role !== false);
        const st = $("strip");
        const selOn = RD.sel && RD.sel.si === RD.si, startOn = RD.start && RD.start.si === RD.si;
        st.innerHTML = sn.words.map((w, i) => {
          let cls = "w";
          if (i >= ra && i <= rb) cls += " sel";
          else if (roleOn) cls += " r" + wordRole(sn, i);
          if (RD.info && RD.info.si === RD.si && i >= RD.info.s && i <= RD.info.e) cls += " hl";
          const pre = selOn && i === ra || startOn && i === RD.start.g ? '<span class="cutmark brk">\uFF3B</span>' : "";
          let post = selOn && i === rb ? '<span class="cutmark brk">\uFF3D</span>' : "";
          if (!post && segOn && unitEnds.has(i) && i < n - 1) post = '<span class="cutmark hint">\uFF5C</span>';
          return `${pre}<span class="${cls}">${esc(w)}</span>${post}`;
        }).join("");
        const ws = [...st.querySelectorAll(".w")];
        RD.gpos = [];
        for (let g = 0; g <= n; g++) {
          if (g === 0) RD.gpos.push(ws[0].offsetLeft - 4);
          else if (g === n) RD.gpos.push(ws[n - 1].offsetLeft + ws[n - 1].offsetWidth + 6);
          else RD.gpos.push((ws[g - 1].offsetLeft + ws[g - 1].offsetWidth + ws[g].offsetLeft) / 2);
        }
        st.classList.toggle("step", !noAnim);
        st.style.transform = `translate(${lineX() - RD.gpos[RD.p]}px,-50%)`;
        $("cutline").style.left = lineX() + "px";
        const bar = $("bar");
        bar.max = n;
        bar.value = RD.p;
        const k = S.lines === 3 ? 2 : S.lines === 2 ? 1 : 0, ctxL = (step, mark) => {
          const out = [];
          for (let j = 1; j <= k; j++) {
            const t = sens[RD.si + step * j];
            if (t) out.push(`<div class="rdCtx${j > 1 ? " far" : ""}">${mark} ${esc(t.en)}</div>`);
          }
          return out;
        };
        $("prevLine").innerHTML = ctxL(-1, "\u25B2").reverse().join("");
        $("nextLine").innerHTML = ctxL(1, "\u25BC").join("");
        $("lines").textContent = "\u8868\u793A " + S.lines;
        $("say").hidden = test;
        $("senNum").textContent = `${RD.si + 1} / ${sens.length} \u6587\u76EE`;
        $("up").disabled = RD.si === 0;
        $("down").disabled = RD.si === sens.length - 1;
        root.classList.toggle("vRead", v === "read");
        modeUI(v);
        infoUI();
        if (v === "read") {
          $("help").textContent = RD.gramOn ? `\u30C1\u30E3\u30F3\u30AF\u3092\u30BF\u30C3\u30D7\u3059\u308B\u3068\u3001\u767A\u97F3\u3057\u3066\u5F79\u5272${RD.showJa ? "\u3068\u610F\u5473" : ""}\u304C\u51FA\u307E\u3059` : `\u5358\u8A9E\u3092\u30BF\u30C3\u30D7\u3059\u308B\u3068\u3001\u767A\u97F3\u3057\u3066\u54C1\u8A5E${RD.showJa ? "\u3068\u610F\u5473" : ""}\u304C\u51FA\u307E\u3059\u3002\u300C\u30C1\u30E3\u30F3\u30AF\u300D\u3067\u30C1\u30E3\u30F3\u30AF\u3054\u3068\u306B\u898B\u3089\u308C\u307E\u3059`;
          return;
        }
        if (!q) {
          $("qNum").textContent = "";
          $("q").textContent = "\uFF08\u554F\u984C\u306A\u3057\uFF1A\u8AAD\u3080\u3060\u3051\uFF09";
          $("ans").textContent = "";
          $("choices").innerHTML = "";
          $("btns").innerHTML = "";
          $("help").textContent = "\u5DE6\u53F3\u30FB\u4E0A\u4E0B\u306B\u30C9\u30E9\u30C3\u30B0\u3057\u3066\u8AAD\u3081\u307E\u3059";
          $("check").hidden = true;
          return;
        }
        $("check").hidden = false;
        $("qNum").textContent = `Q${RD.qi + 1} / ${qs.length}`;
        $("q").textContent = q.q;
        $("qPrev").disabled = RD.qi === 0;
        $("qNext").disabled = RD.qi === qs.length - 1;
        const answered = qs.filter((x) => x.ans).length;
        $("check").textContent = test ? `\u63D0\u51FA\u3059\u308B\uFF08${answered}/${qs.length}\u554F\uFF09` : `\u7B54\u3048\u5408\u308F\u305B\uFF08${answered}/${qs.length}\u554F\uFF09`;
        if (q.type === "choice") {
          $("ans").textContent = q.ans ? "\u3042\u306A\u305F\u306E\u7B54\u3048\uFF1A" + q.options[q.ans.choice] : "";
          $("choices").innerHTML = q.options.map((o, i) => `<button data-c="${i}" class="${q.ans && q.ans.choice === i ? "on" : ""}">${String.fromCharCode(65 + i)}. ${esc(o)}</button>`).join("");
          $("choices").querySelectorAll("button").forEach((b) => b.onclick = () => {
            q.ans = { choice: +b.dataset.c };
            beep("mini");
            render(true);
            const qi = RD.qi;
            setTimeout(() => {
              if (RD.qi === qi) nextUnanswered();
            }, 350);
          });
          $("btns").innerHTML = "";
          $("help").textContent = "\u82F1\u6587\u3092\u8AAD\u3093\u3067\u3001\u9078\u629E\u80A2\u304B\u3089\u7B54\u3048\u3092\u9078\u307C\u3046";
          return;
        }
        $("choices").innerHTML = "";
        $("ans").textContent = q.ans ? "\u3042\u306A\u305F\u306E\u7B54\u3048\uFF1A" + sens[q.ans.si].words.slice(q.ans.a, q.ans.b + 1).join(" ") : "";
        const help = RD.sel ? "\u3053\u306E\u7BC4\u56F2\u3067\u3044\u3044\uFF1F" : startOn ? "\u7B54\u3048\u306E\u7D42\u308F\u308A\u3092\u7DDA\u306B\u5408\u308F\u305B\u3066\u300C\u3053\u3053\u307E\u3067 \uFF3D\u300D" : "\u7B54\u3048\u306E\u59CB\u307E\u308A\u3092\u7DDA\u306B\u5408\u308F\u305B\u3066\u300C\uFF3B \u3053\u3053\u304B\u3089\u300D\uFF08\u30EC\u30FC\u30F3\u3092\u5DE6\u53F3\u306B\u30C9\u30E9\u30C3\u30B0\u3057\u3066\u52D5\u304B\u3059\uFF09\u3002\u5358\u8A9E\u3092\u9577\u62BC\u3057\u3057\u3066\u306A\u305E\u3063\u3066\u3001\u56F2\u3093\u3067\u3082OK";
        $("help").textContent = (RD.hintQ.has(RD.qi) && q.si != null ? `\u{1F4A1} \u7B54\u3048\u306F ${q.si + 1} \u6587\u76EE\u306B\u3042\u308B\u3088\u3002 ` : "") + help;
        $("btns").innerHTML = RD.sel ? '<button data-a="redo">\u9078\u3073\u306A\u304A\u3057</button><button data-a="ok" class="ok">\u6C7A\u5B9A</button>' : `${startOn ? '<button data-a="redo">\u3084\u3081\u308B</button>' : ""}<button data-a="cut" class="cutMain">${startOn ? "\u3053\u3053\u307E\u3067 \uFF3D" : "\uFF3B \u3053\u3053\u304B\u3089"}</button>`;
        const B = (a) => $("btns").querySelector(`[data-a=${a}]`);
        if (B("redo")) B("redo").onclick = () => {
          RD.sel = null;
          RD.start = null;
          render(true);
        };
        if (B("ok")) B("ok").onclick = decide;
        if (B("cut")) B("cut").onclick = cut2;
      }
      function cut2() {
        if (RD.sel) return;
        if (!RD.start || RD.start.si !== RD.si) RD.start = { si: RD.si, g: RD.p };
        else {
          if (RD.p === RD.start.g) return;
          RD.sel = { si: RD.si, a: Math.min(RD.start.g, RD.p), b: Math.max(RD.start.g, RD.p) - 1 };
          RD.start = null;
        }
        beep("mini");
        const lw = $("lane");
        lw.classList.remove("flash");
        void lw.offsetWidth;
        lw.classList.add("flash");
        render(true);
      }
      function decide() {
        const q = qs[RD.qi];
        q.ans = RD.sel;
        RD.sel = null;
        RD.start = null;
        beep("great");
        nextUnanswered();
      }
      function nextUnanswered() {
        const next = qs.findIndex((x, i) => i > RD.qi && !x.ans), first = qs.findIndex((x) => !x.ans), to = next >= 0 ? next : first;
        if (to >= 0 && to !== RD.qi) {
          RD.qi = to;
          render(true);
          qFlash(1);
        } else {
          render(true);
          if (to < 0) toast(test ? "\u5168\u90E8\u7B54\u3048\u307E\u3057\u305F\u3002\u4E0B\u306E\u300C\u63D0\u51FA\u3059\u308B\u300D\u3078" : "\u5168\u90E8\u7B54\u3048\u307E\u3057\u305F\u3002\u4E0B\u306E\u300C\u7B54\u3048\u5408\u308F\u305B\u300D\u3078");
        }
      }
      const qFlash = (d2) => $("q").animate(reduce ? [{ opacity: 0.4 }, { opacity: 1 }] : [{ transform: `translateX(${d2 * 30}px)`, opacity: 0.3 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "ease-out" });
      const toast = (t) => {
        const el = $("help");
        el.textContent = t;
        el.animate([{ color: "var(--accent)" }, { color: "var(--muted)" }], { duration: 1600 });
      };
      const goQ = (i, d2) => {
        if (i < 0 || i >= qs.length || i === RD.qi) return;
        RD.qi = i;
        RD.hintOn = false;
        RD.sel = null;
        RD.start = null;
        render(true);
        qFlash(d2);
      };
      const move = (p, noAnim) => {
        const n = sen().words.length;
        p = Math.max(0, Math.min(n, p));
        if (p === RD.p) return;
        RD.p = p;
        render(noAnim);
      };
      function say() {
        if (test) return;
        if (RD.saying) {
          stopSay();
          return;
        }
        if (!core2.settings.get("voice")) {
          toast("\u8AAD\u307F\u4E0A\u3052\u304C\u30AA\u30D5\u306B\u306A\u3063\u3066\u3044\u307E\u3059\uFF08\u2699 \u8A2D\u5B9A\u3067\u5909\u3048\u3089\u308C\u307E\u3059\uFF09");
          return;
        }
        RD.saying = true;
        $("say").textContent = "\u25A0 \u6B62\u3081\u308B";
        core2.speech.speak(sen().en, { rate: 0.9, onend: () => {
          if (RD.saying) {
            RD.saying = false;
            $("say").textContent = "\u{1F50A} \u805E\u304F";
          }
        } });
      }
      function sentence(d2) {
        const si = RD.si + d2;
        if (si < 0 || si >= sens.length) return;
        stopSay();
        RD.si = si;
        RD.p = 0;
        if (si === sens.length - 1 && opts.onEnd && !RD.ended) {
          RD.ended = true;
          try {
            opts.onEnd();
          } catch (e) {
          }
        }
        RD.fullOpen = false;
        RD.start = null;
        if (RD.sel && RD.sel.si !== si) RD.sel = null;
        render(true);
        $("lane").animate(reduce ? [{ opacity: 0.4 }, { opacity: 1 }] : [{ transform: `translateY(${d2 * 18}px)`, opacity: 0.3 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "ease-out" });
      }
      const RV = { i: 0, on: false, tok: 0 };
      const rvStop = () => {
        RV.on = false;
        RV.tok++;
        core2.speech.stop();
      };
      const rvUI = () => {
        const b = $("sheet").querySelector("[data-a=rvPlay]");
        if (!b) return;
        b.textContent = RV.on ? "\u23F8 \u4E00\u6642\u505C\u6B62" : RV.i > 0 ? "\u25B6 \u3064\u3065\u304D" : "\u25B6 \u6700\u521D\u304B\u3089";
        $("sheet").querySelectorAll(".rvSen").forEach((el) => el.classList.toggle("on", RV.on && +el.dataset.i === RV.i));
      };
      function rvSpeak() {
        if (RV.i >= sens.length) {
          RV.on = false;
          RV.i = 0;
          rvUI();
          return;
        }
        const tok = ++RV.tok;
        RV.on = true;
        rvUI();
        const el = $("sheet").querySelector(`.rvSen[data-i="${RV.i}"]`);
        if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
        core2.speech.speak(sens[RV.i].en, { rate: 0.9, onend: () => {
          if (tok !== RV.tok || !RV.on) return;
          RV.i++;
          rvSpeak();
        } });
      }
      const judge = (q) => q.type === "choice" ? q.ans && q.ans.choice === q.correct ? "o" : "x" : gradeRange(sens[q.si], q, q.ans).mark;
      const spanHTML = (sn, exp, mine) => sn.words.map((w, i) => {
        const e = exp && i >= exp.a && i <= exp.b, m = mine && mine.si === exp.si && i >= mine.a && i <= mine.b;
        return `<span class="spw${e ? " spE" : ""}${m ? " spM" : ""}">${esc(w)}</span>`;
      }).join(" ");
      const summary = () => qs.map((q, i) => {
        if (q.type === "choice") return { q: q.q, mine: q.ans ? q.options[q.ans.choice] : "", mark: judge(q), why: "", pts: q.pts || 100, hint: RD.hintQ.has(i) };
        const g = gradeRange(sens[q.si], q, q.ans);
        return { q: q.q, mine: q.ans ? sens[q.ans.si].words.slice(q.ans.a, q.ans.b + 1).join(" ") : "", mark: g.mark, why: g.why, pts: q.pts || 100, hint: RD.hintQ.has(i) };
      });
      async function grade() {
        const pending = RD.sel || RD.start ? RD.qi : -1;
        const un = qs.map((q, i) => !q.ans ? i : -1).filter((i) => i >= 0), names = un.map((i) => `Q${i + 1}`).join("\u30FB");
        const pendNote = pending >= 0 && !qs[pending].ans ? `<p class="note">Q${pending + 1} \u306F\u7BC4\u56F2\u3092\u9078\u3073\u304B\u3051\u305F\u307E\u307E\u300C\u6C7A\u5B9A\u300D\u3055\u308C\u3066\u3044\u307E\u305B\u3093\u3002</p>` : "";
        const goUn = () => {
          closeSheet();
          if (!(pending >= 0 && un[0] === pending)) goQ(un[0], 1);
        };
        if (un.length && !test) {
          sheet(`<h2>\u307E\u3060\u7B54\u3048\u3066\u3044\u306A\u3044\u554F\u984C\u304C\u3042\u308A\u307E\u3059</h2><p class="note">${names} \u306B\u7B54\u3048\u3066\u304B\u3089\u3001\u7B54\u3048\u5408\u308F\u305B\u3092\u3057\u307E\u3057\u3087\u3046\u3002</p>${pendNote}<div class="btns"><button class="primary" data-a="go">${names.split("\u30FB")[0]} \u3078</button></div>`);
          $("sheet").querySelector("[data-a=go]").onclick = goUn;
          return;
        }
        if (test) {
          if (un.length) {
            const go = await new Promise((ok) => {
              sheet(`<h2>\u672A\u56DE\u7B54\u306E\u554F\u984C\u304C\u3042\u308A\u307E\u3059</h2><p class="note"><b>${names}</b> \u304C\u672A\u56DE\u7B54\u3067\u3059\u3002<br>\u672A\u56DE\u7B54\u306E\u554F\u984C\u306F\u70B9\u6570\u304C\u5165\u308A\u307E\u305B\u3093\u3002\u672C\u5F53\u306B\u63D0\u51FA\u3057\u307E\u3059\u304B\uFF1F</p>${pendNote}
            <div class="btns"><button class="primary" data-a="go">\u672A\u56DE\u7B54\u306E\u554F\u984C\u3078</button><button class="ghost" data-a="force">\u305D\u308C\u3067\u3082\u63D0\u51FA\u3059\u308B</button></div>`);
              $("sheet").querySelector("[data-a=go]").onclick = () => ok(false);
              $("sheet").querySelector("[data-a=force]").onclick = () => ok(true);
            });
            if (!go) {
              goUn();
              return;
            }
            if (!await ask(`\u3082\u3046\u4E00\u5EA6\u78BA\u8A8D\u3057\u307E\u3059\u3002
${names} \u306F0\u70B9\u306B\u306A\u308A\u307E\u3059\u3002\u63D0\u51FA\u3059\u308B\u3068\u7B54\u3048\u306F\u5909\u3048\u3089\u308C\u307E\u305B\u3093\u3002\u63D0\u51FA\u3057\u307E\u3059\u304B\uFF1F`, "\u63D0\u51FA\u3059\u308B")) return;
          } else if (!await ask("\u63D0\u51FA\u3057\u307E\u3059\u304B\uFF1F\n\u63D0\u51FA\u3059\u308B\u3068\u7B54\u3048\u306F\u5909\u3048\u3089\u308C\u307E\u305B\u3093\u3002", "\u63D0\u51FA\u3059\u308B")) return;
          const sm = summary(), cost = RD.hintCost;
          const score = sm.reduce((a, x) => a + Math.max(0, Math.round(x.pts * { o: 1, t: 0.4, x: 0 }[x.mark]) - (x.hint ? cost : 0)), 0), max = sm.reduce((a, x) => a + x.pts, 0);
          opts.onSubmit && opts.onSubmit({ answers: sm, score, max });
          sheet('<h2>\u63D0\u51FA\u3057\u307E\u3057\u305F</h2><p class="note">\u7B54\u3048\u306F\u5148\u751F\u304C\u78BA\u8A8D\u3057\u307E\u3059\u3002</p><div class="btns"><button class="primary" data-a="back">\u3082\u3069\u308B</button></div>', false);
          $("sheet").querySelector("[data-a=back]").onclick = () => close();
          return;
        }
        const res = qs.map(judge), pts = res.reduce((a, r, i) => a + Math.round((qs[i].pts || 100) * { o: 1, t: 0.4, x: 0 }[r]), 0);
        beep(res.every((r) => r === "o") ? "excellent" : "great");
        core2.events.report("reader", "grade", { title: story.title, n: qs.length, o: res.filter((r) => r === "o").length, hints: RD.hints });
        RD.graded = true;
        setTimeout(coachTick, 0);
        if (opts.autoClose) setTimeout(() => {
          try {
            if (root.isConnected) $("back").click();
          } catch (e) {
          }
        }, 4500);
        const extra = opts.onGrade ? opts.onGrade({ res, pts, hints: RD.hints, n: qs.length, answered: qs.filter((x) => x.ans).length }) : "";
        const MK = { o: ["\u25EF", "k-excellent"], t: ["\u25B3", "k-good"], x: ["\xD7", "k-miss"] };
        sheet(`<h2>\u7B54\u3048\u5408\u308F\u305B</h2>
        <div class="big">${Math.max(0, pts)} pt <span style="font-size:14px;color:var(--muted)">\u25EF${res.filter((r) => r === "o").length}\uFF0F${qs.length}\u554F\u3000\u30D2\u30F3\u30C8\u4F7F\u7528${RD.hints}\u554F</span></div>
        ${extra ? `<p class="note" style="color:var(--accent);font-weight:800">${esc(extra)}</p>` : ""}
        ${qs.map((q, i) => {
          const r = res[i];
          if (q.type === "choice") return `<div class="rvw"><span class="lab">Q${i + 1}. ${esc(q.q)}</span><div class="en"><span class="mk ${MK[r][1]}">${MK[r][0]}</span>\u3042\u306A\u305F\uFF1A${q.ans ? esc(q.options[q.ans.choice]) : "\uFF08\u672A\u56DE\u7B54\uFF09"}</div><div class="en">\u7B54\u3048\uFF1A${esc(q.options[q.correct] || "")}</div></div>`;
          const sn = sens[q.si], g = gradeRange(sn, q, q.ans);
          return `<div class="rvw"><span class="lab">Q${i + 1}. ${esc(q.q)}</span><div class="en"><span class="mk ${MK[g.mark][1]}">${MK[g.mark][0]}</span>${g.why ? `<small class="why">${esc(g.why)}</small>` : ""}</div>
            <div class="en">${spanHTML(sn, q, q.ans)}</div><small class="legendSp"><span class="spE">\u60F3\u5B9A\u3057\u305F\u7B54\u3048</span>\u3000<span class="spM">\u3042\u306A\u305F\u306E\u9078\u629E</span></small><div class="ja">${esc(sn.ja)}</div></div>`;
        }).join("")}
        <div class="rvAll"><div class="rvAllHead"><b>\u5168\u6587\u3092\u805E\u304F</b><button class="primary" data-a="rvPlay">\u25B6 \u6700\u521D\u304B\u3089</button></div><small class="note">\u6587\u3092\u30BF\u30C3\u30D7\u3059\u308B\u3068\u3001\u305D\u3053\u304B\u3089\u4E0B\u3092\u8AAD\u307F\u307E\u3059\u3002</small>
          ${sens.map((sn, i) => `<div class="rvSen" data-i="${i}"><div class="en">${esc(sn.en)}</div><div class="ja">${esc(sn.ja)}</div></div>`).join("")}</div>
        <div class="btns"><button class="ghost" data-a="back">${esc(opts.backLabel || "\u3082\u3069\u308B")}</button><button class="ghost" data-a="again">\u3082\u3046\u4E00\u5EA6</button>${opts.next ? `<button class="primary" data-a="next">${esc(opts.next.label)}</button>` : ""}</div>`, false);
        const B = (a) => $("sheet").querySelector(`[data-a=${a}]`);
        RV.i = 0;
        RV.on = false;
        RV.tok++;
        rvUI();
        B("rvPlay").onclick = () => {
          if (RV.on) {
            rvStop();
            rvUI();
          } else rvSpeak();
        };
        $("sheet").querySelectorAll(".rvSen").forEach((el) => el.onclick = () => {
          RV.i = +el.dataset.i;
          RV.tok++;
          rvSpeak();
        });
        B("back").onclick = () => close();
        B("again").onclick = () => {
          rvStop();
          closeSheet();
          open(story, opts);
        };
        if (B("next")) B("next").onclick = () => {
          rvStop();
          close(true);
          opts.next.fn();
        };
      }
      const gest = $("gest");
      let d = null;
      $("set").onclick = settingsUI;
      $("lines").onclick = () => {
        S.lines = S.lines >= 3 ? 1 : S.lines + 1;
        save();
        render(true);
      };
      $("seg").querySelectorAll("button").forEach((b) => b.onclick = () => {
        S.view = b.dataset.v;
        save();
        RD.view = b.dataset.v;
        RD.sel = null;
        RD.start = null;
        RD.info = null;
        RD.hintOn = false;
        render(true);
      });
      $("gram").onclick = () => {
        RD.gramOn = !RD.gramOn;
        RD.info = null;
        render(true);
      };
      $("jaBtn").onclick = () => {
        RD.showJa = !RD.showJa;
        RD.fullOpen = false;
        render(true);
      };
      gest.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button,.rdInfo")) return;
        const onBar = e.target.dataset.k === "bar";
        if (!onBar) {
          e.preventDefault();
          try {
            gest.setPointerCapture(e.pointerId);
          } catch (_) {
          }
        }
        const w = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList && x.classList.contains("w") && root.contains(x));
        d = { onBar, onLane: !onBar, wi: w ? [...$("strip").querySelectorAll(".w")].indexOf(w) : -1, x: e.clientX, y: e.clientY, g0: RD.gpos[RD.p], moved: false, axis: null };
        const q0 = qs[RD.qi];
        if (!onBar && d.wi >= 0 && q0 && q0.type !== "choice" && view() !== "read" && !RD.sel) {
          const me = d;
          d.hold = setTimeout(() => {
            if (d !== me || me.moved || me.axis) return;
            me.hold = null;
            me.sel = { a: me.wi, b: me.wi };
            me.moved = true;
            dragSel(me);
            try {
              navigator.vibrate && navigator.vibrate(15);
            } catch (_) {
            }
          }, 260);
        }
      });
      const wordIdx = (x, y) => {
        const w = document.elementsFromPoint(x, y).find((t) => t.classList && t.classList.contains("w") && root.contains(t));
        return w ? [...$("strip").querySelectorAll(".w")].indexOf(w) : -1;
      };
      const dragSel = (o) => {
        RD.sel = { si: RD.si, a: Math.min(o.sel.a, o.sel.b), b: Math.max(o.sel.a, o.sel.b) };
        RD.start = null;
        if (o.sel.a === o.sel.b) beep("mini");
        render(true);
      };
      gest.addEventListener("pointermove", (e) => {
        if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (d.hold && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
          clearTimeout(d.hold);
          d.hold = null;
        }
        if (d.sel) {
          const i = wordIdx(e.clientX, e.clientY);
          if (i >= 0 && i !== d.sel.b) {
            d.sel.b = i;
            dragSel(d);
          }
          return;
        }
        if (!d.axis && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) d.axis = Math.abs(dy) >= Math.abs(dx) * 2 ? "y" : "x";
        if (d.axis === "x" && !d.onBar) {
          d.moved = true;
          const target = d.g0 + dx;
          let best = 0;
          RD.gpos.forEach((g, i) => {
            if (Math.abs(g - target) < Math.abs(RD.gpos[best] - target)) best = i;
          });
          move(best, true);
        }
        if (d.axis === "y") {
          d.moved = true;
          if (!d.done && Math.abs(dy) >= 20) {
            d.done = true;
            sentence(dy < 0 ? 1 : -1);
            $("senNum").animate([{ color: "var(--accent)", transform: "scale(1.25)" }, { color: "var(--muted)", transform: "none" }], { duration: 500 });
          }
        }
      });
      const end = (e) => {
        if (!d) return;
        if (d.hold) clearTimeout(d.hold);
        if (!d.moved && e.type === "pointerup" && d.onLane) {
          if (view() === "read") infoTap(d.wi);
          else cut2();
        }
        d = null;
      };
      gest.addEventListener("pointerup", end);
      gest.addEventListener("pointercancel", end);
      $("bar").addEventListener("input", (e) => move(+e.target.value, true));
      $("say").onclick = say;
      $("up").onclick = () => sentence(-1);
      $("down").onclick = () => sentence(1);
      $("qPrev").onclick = () => goQ(RD.qi - 1, -1);
      $("qNext").onclick = () => goQ(RD.qi + 1, 1);
      {
        const box = $("q").parentElement;
        let dd = null;
        box.addEventListener("pointerdown", (e) => {
          dd = { x: e.clientX, y: e.clientY, done: false };
        });
        box.addEventListener("pointermove", (e) => {
          if (!dd || dd.done) return;
          const dx = e.clientX - dd.x, dy = e.clientY - dd.y;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            dd.done = true;
            dx < 0 ? goQ(RD.qi + 1, 1) : goQ(RD.qi - 1, -1);
          }
        });
        ["pointerup", "pointercancel"].forEach((ev) => box.addEventListener(ev, () => {
          dd = null;
        }));
      }
      $("back").textContent = opts.backLabel || "\u2190 \u3082\u3069\u308B";
      $("back").onclick = () => close();
      $("fontM").onclick = () => {
        const i = FK.indexOf(S.font);
        if (i > 0) {
          S.font = FK[i - 1];
          save();
          applyFont();
          render(true);
        }
      };
      $("fontP").onclick = () => {
        const i = FK.indexOf(S.font);
        if (i < FK.length - 1) {
          S.font = FK[i + 1];
          save();
          applyFont();
          render(true);
        }
      };
      $("hint").onclick = () => {
        if (RD.hintOn) {
          RD.hintOn = false;
          render(true);
          return;
        }
        const q = qs[RD.qi];
        if (q && q.type === "choice" && RD.hintPolicy !== "grammar") {
          toast("\u3053\u306E\u554F\u984C\u3067\u306F\u3001\u30D2\u30F3\u30C8\u306F\u4F7F\u3048\u307E\u305B\u3093");
          return;
        }
        RD.hintOn = RD.hintPolicy === "grammar";
        if (!RD.hintQ.has(RD.qi)) {
          RD.hintQ.add(RD.qi);
          RD.hints++;
        }
        render(true);
      };
      $("check").onclick = grade;
      $("title").textContent = `${opts.label ? opts.label + "\uFF5C" : test ? "TEST\uFF5C" : ""}${story.title || ""}${story.level && !opts.label ? `\uFF08Lv${story.level}\uFF09` : ""}`;
      function close(silent) {
        if (!cur || cur.root !== root) return;
        cur = null;
        RV.tok++;
        core2.speech.stop();
        ro.disconnect();
        root.remove();
        if (!silent && opts.onClose) opts.onClose();
      }
      cur = { root, close };
      let coachI = 0, coachEl = null;
      function coachTick() {
        const C = opts.coach;
        if (!C || !root.isConnected) return;
        const done = (u) => u === "drag" ? RD.p >= 3 || RD.si > 0 : u === "last" ? RD.si >= sens.length - 1 : u === "solve" ? view() === "solve" : u === "answered" ? qs.every((x) => x.ans) : u === "graded" ? !!RD.graded : false;
        while (coachI < C.length && C[coachI].until && done(C[coachI].until)) coachI++;
        const st = C[Math.min(coachI, C.length - 1)];
        if (!coachEl) {
          coachEl = document.createElement("div");
          coachEl.style.cssText = "margin:8px 6px;background:#141a36;color:#fff;border:3px solid #ffd166;border-radius:12px;padding:10px 14px;font:700 15px/1.6 inherit;pointer-events:none;white-space:pre-wrap";
          const hp = $("help");
          hp.parentNode.insertBefore(coachEl, hp);
        }
        coachEl.textContent = st.text;
      }
      applyFont();
      ro.observe($("lane"));
      render(true);
      core2.events.report("reader", "open", { title: story.title });
      return { close: () => close(true) };
    }
    return { open, close: () => cur && cur.close(true), get isOpen() {
      return !!cur;
    } };
  }

  // core/notebook.js
  var KINDS = [
    { k: "word", n: "\u5358\u8A9E" },
    { k: "phrase", n: "\u719F\u8A9E\u30FB\u8868\u73FE" },
    { k: "short", n: "\u77ED\u6587" },
    { k: "quote", n: "\u683C\u8A00\u30FB\u4F1A\u8A71" }
  ];
  var MAX = 1e4;
  function guessKind(en) {
    const n = String(en).trim().split(/\s+/).filter(Boolean).length;
    return n <= 1 ? "word" : n <= 4 ? "phrase" : "short";
  }
  function createNotebook() {
    const st = createStore("core"), subs = /* @__PURE__ */ new Set();
    let list = st.get("notebook") || [];
    const save = () => {
      st.set("notebook", list);
      subs.forEach((f) => {
        try {
          f();
        } catch (e) {
        }
      });
    };
    const keyOf = (kind, en) => kind + "|" + String(en).trim().toLowerCase().replace(/\s+/g, " ");
    return {
      // 足す。同じ英語がもうあれば、訳が空なら埋めて印を足すだけ（重ならない）
      add(it, quiet) {
        const en = String(it.en || "").trim().replace(/\s+/g, " ");
        if (!en || !/[a-zA-Z]/.test(en)) return null;
        const kind = KINDS.some((x) => x.k === it.kind) ? it.kind : guessKind(en), k = keyOf(kind, en);
        let cur = list.find((x) => keyOf(x.kind, x.en) === k);
        if (cur) {
          if (!cur.ja && it.ja) cur.ja = String(it.ja).trim();
          (it.marks || []).forEach((m) => {
            if (!cur.marks.includes(m)) cur.marks.push(m);
          });
          cur.n = (cur.n || 1) + 1;
          cur.at = Date.now();
        } else {
          cur = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind, en, pos: it.pos || "", ja: String(it.ja || "").trim(), src: it.src || "", note: it.note || "", marks: (it.marks || []).slice(), n: 1, at: Date.now() };
          list.unshift(cur);
          if (list.length > MAX) list.length = MAX;
        }
        if (!quiet) save();
        return cur;
      },
      addMany(items) {
        const out = items.map((it) => this.add(it, true)).filter(Boolean);
        save();
        return out;
      },
      list({ kind, mark } = {}) {
        return list.filter((x) => (!kind || x.kind === kind) && (!mark || x.marks.includes(mark)));
      },
      count(kind) {
        return kind ? list.filter((x) => x.kind === kind).length : list.length;
      },
      mark(id, m, on) {
        const x = list.find((y) => y.id === id);
        if (!x) return;
        const has = x.marks.includes(m);
        if (on == null) on = !has;
        if (on && !has) x.marks.push(m);
        if (!on && has) x.marks = x.marks.filter((y) => y !== m);
        save();
      },
      // ドリルの記録(復習の状態)。sr = {s:'unk'わからない|'cant'わかるけど使えない|'off'外す, box, due, n, w, ok, last}
      sr(id, patch) {
        const x = list.find((y) => y.id === id);
        if (!x) return;
        x.sr = Object.assign({}, x.sr || {}, patch);
        save();
        return x.sr;
      },
      srSet(id, v) {
        const x = list.find((y) => y.id === id);
        if (!x) return;
        if (v) x.sr = v;
        else delete x.sr;
        save();
      },
      // 戻るとき、記録をそっくり元にもどす
      srClear(id) {
        const x = list.find((y) => y.id === id);
        if (!x) return;
        delete x.sr;
        save();
      },
      edit(id, patch) {
        const x = list.find((y) => y.id === id);
        if (!x) return;
        ["en", "ja", "note", "kind"].forEach((k) => {
          if (patch[k] != null) x[k] = String(patch[k]).trim();
        });
        save();
      },
      remove(id) {
        list = list.filter((x) => x.id !== id);
        save();
      },
      // 書き出し・読み込み(機種変更など。サーバーは使わない)
      exportText() {
        return JSON.stringify({ app: "chunk-notebook", v: 1, at: Date.now(), list });
      },
      importText(txt) {
        let d;
        try {
          d = JSON.parse(txt);
        } catch (e) {
          return -1;
        }
        const arr = Array.isArray(d) ? d : d && Array.isArray(d.list) ? d.list : null;
        if (!arr) return -1;
        const before = list.length;
        arr.forEach((it) => it && this.add({ en: it.en, ja: it.ja, kind: it.kind, src: it.src, note: it.note, marks: Array.isArray(it.marks) ? it.marks : [] }, true));
        save();
        return list.length - before;
      },
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      }
    };
  }

  // core/eigo.js
  function createEigoInbox() {
    const st = createStore("core"), K = "eigoInbox", BK = "eigoBatch";
    const list = () => st.get(K) || [];
    return {
      send(items, batch) {
        const L = list();
        let n = 0;
        const bid = batch?.id || (batch && batch.label ? "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) : "");
        (items || []).forEach((it) => {
          const en = String(it && it.en || "").trim().replace(/\s+/g, " ");
          if (!en || !/[a-zA-Z]/.test(en)) return;
          const old = L.find((x) => (x.bid || "") === (bid || it.bid || "") && x.en.toLowerCase() === en.toLowerCase());
          if (old) {
            if (it.play) old.play = true;
            if (!old.ex && it.ex) {
              old.ex = it.ex;
              old.exja = it.exja || "";
            }
            if (!old.ai && it.ai) old.ai = it.ai;
            return;
          }
          L.push({ bid: it.bid || bid || void 0, en, ja: String(it.ja || "").trim(), kind: it.kind || "", ex: it.ex || "", exja: it.exja || "", ai: it.ai || void 0, play: !!it.play, at: Date.now() });
          n++;
        });
        st.set(K, L.slice(-200));
        if (bid && n > 0) {
          const B = st.get(BK) || [], prior = B.find((x) => x.id === bid);
          if (prior) prior.n += n;
          else B.push({ id: bid, label: String(batch.label), local: !!batch.local, at: Date.now(), n, items: [], done: false, idx: 0 });
          st.set(BK, B.slice(-60));
        }
        return n;
      },
      prepared(bid, en, play) {
        const L = list(), item = L.find((x) => x.bid === bid && x.en.toLowerCase() === en.trim().replace(/\s+/g, " ").toLowerCase());
        if (item) {
          item.prepared = play;
          st.set(K, L);
        }
      },
      pending: list,
      received(items) {
        const key4 = (q) => JSON.stringify([q.bid, q.at, q.en]);
        const done = new Set(items.map(key4));
        st.set(K, list().filter((q) => !done.has(key4(q))));
      },
      take() {
        const L = list();
        st.set(K, []);
        return L;
      },
      // 箱をからにして、中身を返す(英ラボが開いたとき)
      count: () => list().length,
      batches: () => st.get(BK) || [],
      // まとまりの一覧(古い順)
      saveBatches: (B) => st.set(BK, (B || []).slice(-60))
    };
  }

  // core/plays.js
  var WANTS = [
    { k: "word", n: "\u5358\u8A9E" },
    { k: "read", n: "\u8AAD\u3080" },
    { k: "make", n: "\u6587\u3092\u4F5C\u308B" },
    { k: "talk", n: "\u8A71\u3059\u30FB\u805E\u304F" },
    { k: "chill", n: "\u307E\u3063\u305F\u308A" }
  ];
  var MOODS = [{ k: "study", n: "\u52C9\u5F37" }, { k: "game", n: "\u30B2\u30FC\u30E0" }, { k: "any", n: "\u6C7A\u3081\u3066\u306A\u3044" }];
  var TIMES = [{ k: 5, n: "5\u5206" }, { k: 15, n: "15\u5206" }, { k: 30, n: "\u3058\u3063\u304F\u308A" }];
  var PLAYS = [
    { id: "stream.word", n: "\u5358\u8A9E\u7DF4\u7FD2(\u30B9\u30C8\u30DF\u30F3)", want: "word", mood: "both", time: [5, 15], place: "school", go: { game: "stream" } },
    { id: "note.practice", n: "\u307E\u3061\u304C\u3048\u305F\u8A00\u8449\u306E\u3084\u308A\u76F4\u3057", want: "word", mood: "study", time: [5, 15, 30], place: "home", go: { to: "note" } },
    { id: "test", n: "\u5358\u8A9E\u529B\u30C6\u30B9\u30C8", want: "word", mood: "study", time: [5, 15], place: "school", go: { to: "test" } },
    { id: "role.test", n: "\u5F79\u5272\u3055\u304C\u3057(\u4E3B\u5F79\u30FB\u3069\u3046\u3057\u3066\u308B\uFF1F\u3092\u3048\u3089\u3076)", want: "make", mood: "study", time: [5, 15], place: "school", go: { to: "role" } },
    { id: "eigo.prac", n: "\u719F\u8A9E\u30FB\u53E5\u52D5\u8A5E\u306E\u308C\u3093\u3057\u3085\u3046(\u82F1\u30E9\u30DC)", want: "word", mood: "study", time: [15, 30], place: "school", go: { game: "eigonou", opts: { view: "prac", pmode: "pv" } } },
    // 英ラボのトップではなく、句動詞の練習をすぐ始める
    { id: "lib.weekly", n: "\u8AB2\u984C\u56F3\u66F8\u3092\u8AAD\u3080", want: "read", mood: "study", time: [15, 30], place: "library", go: { game: "library", opts: { tab: "weekly" } } },
    { id: "stream.read", n: "\u9577\u6587\u3092\u30B9\u30C8\u30DF\u30F3\u3067\u8AAD\u3080", want: "read", mood: "both", time: [5, 15], place: "library", go: { game: "library", opts: { tab: "level" } } },
    { id: "cc.read", n: "\u30EA\u30FC\u30C7\u30A3\u30F3\u30B0(\u8AAD\u3080\u30FB\u89E3\u304F)", want: "read", mood: "study", time: [15, 30], place: "library", go: { game: "library", opts: { tab: "featured" } } },
    { id: "cc.game", n: "\u4ECA\u30B9\u30E9\u306E\u30C1\u30E3\u30EC\u30F3\u30B8", want: "read", mood: "study", time: [5], place: "school", go: { game: "chunkchunk", opts: { face: "arcade" } } },
    { id: "cc.lesson", n: "\u30C1\u30E3\u30F3\u30AF\u30EC\u30C3\u30B9\u30F3", want: "make", mood: "study", time: [15, 30], place: "school", go: { game: "chunkchunk", opts: { face: "lesson" } } },
    { id: "eigo", n: "\u82F1\u30E9\u30DC\u3067\u6587\u3092\u4F5C\u308B", want: "make", mood: "study", time: [15, 30], place: "library", go: { game: "eigonou" } },
    { id: "cards", n: "\u30C1\u30E3\u30F3\u30AF\u30FB\u30AB\u30FC\u30C9", want: "make", mood: "game", time: [5, 15], place: "game", go: { game: "cards" } },
    { id: "listen", n: "\u30E9\u30F3\u30C0\u30E0\u30C1\u30E3\u30F3\u30AF(\u805E\u304D\u53D6\u308A)", want: "talk", mood: "game", time: [5, 15], place: "game", go: { game: "listen" } },
    { id: "note.mimic", n: "\u805E\u3044\u3066\u307E\u306D\u308B(\u52C9\u5F37\u30CE\u30FC\u30C8)", want: "talk", mood: "study", time: [5, 15], place: "home", go: { to: "note", kind: "short" } },
    { id: "town.chat", n: "\u4F4F\u4EBA\u3068\u82F1\u8A9E\u3067\u304A\u3057\u3083\u3079\u308A", want: "talk", mood: "both", time: [5, 15, 30], place: "town", go: { to: "3d" } },
    { id: "town.ogiri", n: "\u82F1\u8A9E\u3067\u5927\u559C\u5229", want: "chill", mood: "any", time: [15], place: "town", go: { to: "3d" } },
    { id: "town.walk", n: "\u753A\u3092\u6563\u6B69(\u683C\u8A00\u30FB\u30AA\u30AB\u30EA\u30CA\u30FB\u304A\u307F\u304F\u3058)", want: "chill", mood: "any", time: [5, 15, 30], place: "town", go: { to: "3d" } },
    { id: "eigo.dict", n: "\u82F1\u30E9\u30DC\u3067\u6C17\u306B\u306A\u308B\u8A00\u8449\u3092\u8ABF\u3079\u308B", want: "chill", mood: "study", time: [5, 15], place: "library", go: { game: "eigonou" } }
  ];
  var playOf = (id) => PLAYS.find((p) => p.id === id) || null;

  // core/record.js
  var day = (d = /* @__PURE__ */ new Date()) => {
    const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4);
    return z.toISOString().slice(0, 10);
  };
  function createRecord(events, notebook) {
    const st = createStore("core"), subs = /* @__PURE__ */ new Set();
    const R = Object.assign({ days: {}, last: null, goal: { min: 15 } }, st.get("record") || {});
    const save = () => {
      st.set("record", R);
      subs.forEach((f) => {
        try {
          f();
        } catch (e) {
        }
      });
    };
    const today = () => R.days[day()] = R.days[day()] || { min: {}, plays: {}, words: 0, done: 0 };
    const MAIN = (game, play) => {
      const p = String(play || "");
      if (game === "chunkchunk" || p.startsWith("cc.")) return "cc";
      if (game === "stream" || p.startsWith("stream")) return "stream";
      if (game === "eigonou" || p.startsWith("eigo")) return "eigo";
      if (game === "fish" || p.startsWith("fish")) return "fish";
      return null;
    };
    events.on((game, name, d = {}) => {
      if (name === "done" || name === "clear" || name === "stage_done") {
        const k = MAIN(game, d.play);
        if (k) {
          const t = today();
          t.games = t.games || {};
          if (!t.games[k]) {
            t.games[k] = 1;
            save();
          }
        }
      }
      if (name === "done") {
        const p = playOf(d.play) || { want: "chill" }, t = today(), m = Math.max(0, Math.min(180, +d.min || 0));
        t.min[p.want] = Math.round(((t.min[p.want] || 0) + m) * 10) / 10;
        t.plays[d.play || game] = (t.plays[d.play || game] || 0) + 1;
        if (d.finished) {
          R.fin = R.fin || {};
          const k = d.play || game, f = R.fin[k] = R.fin[k] || { n: 0, min: 0 };
          f.n++;
          f.min = Math.round((f.min + m) * 10) / 10;
        }
        const bk = d.book || (d.passage && d.whole ? "st:" + d.passage : null);
        if (bk && d.finished) {
          R.books = R.books || {};
          R.books[bk] = (R.books[bk] || 0) + 1;
        }
        t.words += Math.max(0, +d.words || 0) | 0;
        t.done++;
        if (Array.isArray(d.missed) && d.missed.length) notebook.addMany(d.missed.slice(0, 50).map((x) => ({ ...x, src: x.src || (p.n || game), marks: ["miss"] })));
        if (R.last && R.last.play === d.play && d.finished) R.last = null;
        save();
      } else if (name === "word") {
        notebook.add({ ...d, src: d.src || game });
      } else if (name === "resume") {
        R.last = { game, play: d.play || "", label: String(d.label || ""), opts: d.opts || {}, at: Date.now() };
        save();
      }
    });
    const sumMin = (t) => Object.values(t && t.min || {}).reduce((a, b) => a + b, 0);
    return {
      today: () => JSON.parse(JSON.stringify(today())),
      days(n = 7) {
        const out = [];
        for (let i = n - 1; i >= 0; i--) {
          const d = /* @__PURE__ */ new Date();
          d.setDate(d.getDate() - i);
          const k = day(d);
          out.push({ day: k, ...R.days[k] || { min: {}, plays: {}, words: 0, done: 0 } });
        }
        return out;
      },
      streak() {
        let n = 0;
        const d = /* @__PURE__ */ new Date();
        if (!sumMin(R.days[day(d)]) && !(R.days[day(d)] || {}).done) d.setDate(d.getDate() - 1);
        while ((R.days[day(d)] || {}).done) {
          n++;
          d.setDate(d.getDate() - 1);
        }
        return n;
      },
      sumMin,
      total: (id) => Object.values(R.days).reduce((a, d) => a + ((d.plays || {})[id] || 0), 0),
      // これまでの回数
      bookDone: (id) => !!(R.books || {})[id],
      // その本を最後まで読んだ(通しクリアした)ことがあるか
      last: () => R.last,
      // メダル:課題(ミッション)を1つでもクリアした日・目標の勉強時間をこなした日・英語ゲームをした日が、何日続いたか
      markMission() {
        const t = today();
        t.mis = (t.mis || 0) + 1;
        save();
      },
      medalDay(k) {
        const t = R.days[k];
        return !!t && (sumMin(t) >= R.goal.min || (t.mis || 0) > 0 || ((t.plays || {})["gamebox.en"] || 0) > 0);
      },
      medalStreak() {
        const d = /* @__PURE__ */ new Date();
        if (!this.medalDay(day(d))) d.setDate(d.getDate() - 1);
        let n = 0;
        while (this.medalDay(day(d))) {
          n++;
          d.setDate(d.getDate() - 1);
        }
        return n;
      },
      medals() {
        R.medals = R.medals || {};
        const s = this.medalStreak();
        let ch = false;
        for (const n of [3, 7, 14, 30, 60, 100, 200, 365]) if (s >= n && !R.medals[n]) {
          R.medals[n] = day();
          ch = true;
        }
        if (ch) save();
        return Object.keys(R.medals).map(Number);
      },
      daysSince(id) {
        const ks = Object.keys(R.days).filter((k) => (R.days[k].plays || {})[id]).sort();
        if (!ks.length) return 999;
        return Math.floor((new Date(day()) - new Date(ks[ks.length - 1])) / 864e5);
      },
      // その遊びを最後にした日から何日
      variety() {
        return Object.keys(today().games || {}).length;
      },
      // 今日クリアしたメインゲームの種類(0〜4)
      finOf(id) {
        const f = (R.fin || {})[id];
        return { n: f ? f.n : 0, min: f ? f.min : 0 };
      },
      playsOf(id) {
        return Object.values(R.days).reduce((n, d) => n + ((d.plays || {})[id] || 0), 0);
      },
      // その遊びの合計回数
      clearLast() {
        R.last = null;
        save();
      },
      goal: () => R.goal,
      setGoal(min) {
        R.goal.min = Math.max(5, Math.min(120, Math.round(+min) || 15));
        save();
      },
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      }
    };
  }

  // core/daylog.js
  var DAY_START_H = 4;
  var IDLE_SEC = 120;
  var FORCE_N = 20;
  var FORCE_DAYS = 3;
  var CATS = {
    study: { n: "\u52C9\u5F37", top: "study", col: "#5aa8f0" },
    tv: { n: "\u30C6\u30EC\u30D3\u30B2\u30FC\u30E0", top: "play", col: "#ff7aa2" },
    sport: { n: "\u5B63\u7BC0\u306E\u30B9\u30DD\u30FC\u30C4", top: "play", col: "#f5b83d" },
    relax: { n: "\u8857\u3067\u307E\u3063\u305F\u308A", top: "relax", col: "#8fe0b0" }
  };
  var TOPS = { study: { n: "\u52C9\u5F37", col: "#5aa8f0" }, play: { n: "\u904A\u3073", col: "#ff7aa2" }, relax: { n: "\u8857\u3067\u307E\u3063\u305F\u308A", col: "#8fe0b0" } };
  var dayKey = (d = /* @__PURE__ */ new Date()) => {
    const z = new Date(d.getTime() - DAY_START_H * 36e5);
    return `${z.getFullYear()}-${String(z.getMonth() + 1).padStart(2, "0")}-${String(z.getDate()).padStart(2, "0")}`;
  };
  var dayNum = (k) => Math.round(Date.parse(k + "T00:00:00Z") / 864e5);
  var isChunk = (w) => !!w && (w.kind === "chunk" || w.kind === "word" && /\s/.test(String(w.en).trim()) && /chunk|チャンク/i.test(String(w.src || "")));
  function createDayLog(core2) {
    const st = createStore("core");
    const S = Object.assign({ days: {}, total: {}, queue: [], known: {}, graceAt: null, lastEnter: null, lastTest: null }, st.get("daylog") || {});
    const L = { chat: null, sub: null, app: null, base: null };
    let lastTouch = Date.now(), tickN = 0, dirty = false;
    const subs = /* @__PURE__ */ new Set();
    const dayOf = (k = dayKey()) => S.days[k] = S.days[k] || { t: {}, words: {}, rev: null, pts: {} };
    function save() {
      dirty = false;
      const ks = Object.keys(S.days).sort();
      while (ks.length > 120) delete S.days[ks.shift()];
      st.set("daylog", S);
      subs.forEach((f) => {
        try {
          f();
        } catch (e) {
        }
      });
    }
    const cur = () => L.chat || L.sub || L.app || L.base;
    ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"].forEach((ev) => document.addEventListener(ev, () => {
      lastTouch = Date.now();
    }, { passive: true, capture: true }));
    const timer = setInterval(() => {
      const c = cur();
      if (!c || document.visibilityState !== "visible" || Date.now() - lastTouch > IDLE_SEC * 1e3) return;
      const k = c.cat + "/" + c.label, d = dayOf();
      d.t[k] = (d.t[k] || 0) + 1;
      S.total[k] = (S.total[k] || 0) + 1;
      dirty = true;
      if (++tickN % 10 === 0) save();
    }, 1e3);
    const flush = () => {
      if (dirty) save();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
    const api = {
      act(layer, v) {
        if (layer in L) L[layer] = v && v.cat ? { cat: v.cat, label: String(v.label || v.cat) } : null;
      },
      current: () => cur(),
      // ---- 時間のまとめ ----
      summary(k = dayKey()) {
        const d = S.days[k] || { t: {} }, items = [], by = { study: 0, tv: 0, sport: 0, relax: 0 };
        for (const [key4, s] of Object.entries(d.t)) {
          const i = key4.indexOf("/"), cat = key4.slice(0, i);
          if (!(cat in by)) continue;
          by[cat] += s;
          items.push({ cat, label: key4.slice(i + 1), sec: s });
        }
        items.sort((a, b) => b.sec - a.sec);
        return { day: k, by, study: by.study, play: by.tv + by.sport, relax: by.relax, total: by.study + by.tv + by.sport + by.relax, items };
      },
      totalSummary() {
        const items = [], by = { study: 0, tv: 0, sport: 0, relax: 0 };
        for (const [key4, s] of Object.entries(S.total)) {
          const i = key4.indexOf("/"), cat = key4.slice(0, i);
          if (!(cat in by)) continue;
          by[cat] += s;
          items.push({ cat, label: key4.slice(i + 1), sec: s });
        }
        items.sort((a, b) => b.sec - a.sec);
        return { by, items, days: Object.keys(S.days).length };
      },
      // ---- 単語・文(その日に出会ったもの) ----
      // d: {en, ja(すべての意味), pos, kind:'word'|'sentence', src, miss:true/false, multi:意味の数, slow:true}
      addWord(d) {
        if (!d || !d.en) return;
        const day2 = dayOf(), key4 = String(d.en).toLowerCase().trim(), w = day2.words[key4] || (day2.words[key4] = { en: d.en, ja: "", pos: "", kind: d.kind || "word", src: "", miss: false, multi: 0, slow: false, n: 0 });
        w.n++;
        if (d.ja) w.ja = d.ja;
        if (d.pos) w.pos = d.pos;
        if (d.src) w.src = d.src;
        if (d.miss) w.miss = true;
        if (d.slow) w.slow = true;
        w.multi = Math.max(w.multi || 0, d.multi || 0);
        dirty = true;
        if (d.slow && !S.queue.some((q) => q.en.toLowerCase() === key4)) S.queue.push({ ...w, added: dayKey(), unk: 1, slow: true });
      },
      words(k = dayKey()) {
        return Object.values((S.days[k] || { words: {} }).words);
      },
      wordCount: (k = dayKey()) => Object.keys((S.days[k] || { words: {} }).words).length,
      // 直近(n日ぶん)で、まちがえた・なやんだ・まだ覚えていない言葉(立ち上げのLoading中のおさらい用)。文は入れない
      missed(n = 14) {
        const out = /* @__PURE__ */ new Map(), ok = (w) => w && w.en && w.ja && w.kind !== "sentence";
        Object.keys(S.days).sort().slice(-n).forEach((k) => Object.values(S.days[k].words || {}).forEach((w) => {
          if (ok(w) && (w.miss || w.slow)) out.set(w.en.toLowerCase(), { ...w, day: k });
        }));
        S.queue.forEach((w) => {
          if (!ok(w)) return;
          const key4 = w.en.toLowerCase(), o = out.get(key4);
          out.set(key4, { ...o || w, day: o && o.day || w.added || "", unk: w.unk || 0 });
        });
        return [...out.values()];
      },
      // ---- ふりかえり(復習) ----
      // 前回までに残っているもの:覚えていないキュー+ふりかえりをしなかった日の単語。新しい順
      pending() {
        const today = dayKey(), out = /* @__PURE__ */ new Map();
        S.queue.forEach((w) => out.set(w.en.toLowerCase(), w));
        for (const k of Object.keys(S.days).sort()) {
          if (k >= today) continue;
          const d = S.days[k];
          if (d.rev || d.carried) continue;
          Object.values(d.words).forEach((w) => {
            const key4 = w.en.toLowerCase();
            if (!out.has(key4)) out.set(key4, { ...w, day: k, unk: 0 });
          });
        }
        return [...out.values()].filter((w) => w.kind !== "sentence" && !isChunk(w));
      },
      // 前回(きのう)のふりかえりを忘れていたか(単語があったのに「今日はここまで」を押していない)
      forgotten() {
        const today = dayKey();
        const ks = Object.keys(S.days).filter((k) => k < today).sort();
        const last = ks[ks.length - 1];
        if (!last) return null;
        const d = S.days[last];
        return !d.rev && Object.keys(d.words).length ? last : null;
      },
      forced() {
        const q = api.pending();
        if (!q.length) return false;
        if (q.length >= FORCE_N) return true;
        const old = q.reduce((m, w) => Math.min(m, dayNum(w.added || w.day || dayKey())), 1e9);
        return dayNum(dayKey()) - old >= FORCE_DAYS;
      },
      // 復習の結果をしまう:known=覚えている → キューから外す / 覚えていない → キューに残す
      // 読み上げ・フラッシュカードの結果だけをしまう(日のふりかえり扱いにしない)
      applyKnown(results, k = dayKey()) {
        const q = new Map(S.queue.map((w) => [w.en.toLowerCase(), w]));
        S.known = S.known || {};
        for (const r of results) {
          const key4 = r.en.toLowerCase();
          if (r.known) {
            q.delete(key4);
            S.known[key4] = 1;
          } else {
            delete S.known[key4];
            const o = q.get(key4) || { ...r.item, added: k, unk: 0 };
            o.unk = (o.unk || 0) + 1;
            delete o.known;
            q.set(key4, o);
          }
        }
        S.queue = [...q.values()].slice(-300);
        save();
      },
      finishReview(k, results) {
        const d = dayOf(k);
        const q = new Map(S.queue.map((w) => [w.en.toLowerCase(), w]));
        S.known = S.known || {};
        for (const r of results) {
          const key4 = r.en.toLowerCase();
          if (r.known) {
            q.delete(key4);
            S.known[key4] = 1;
          } else {
            delete S.known[key4];
            const o = q.get(key4) || { ...r.item, added: k, unk: 0 };
            o.unk = (o.unk || 0) + 1;
            delete o.known;
            q.set(key4, o);
          }
        }
        S.queue = [...q.values()].slice(-300);
        Object.keys(S.days).forEach((x) => {
          if (x < dayKey()) S.days[x].carried = true;
        });
        d.rev = { at: Date.now(), n: results.length, known: results.filter((r) => r.known).length };
        save();
      },
      reviewed: (k = dayKey()) => !!(S.days[k] && S.days[k].rev),
      // ---- ポイント・「1日のいろいろ」のしるし(日ごと) ----
      flag(name, v = true, k = dayKey()) {
        const d = dayOf(k);
        if (d.pts[name] === v) return;
        d.pts[name] = v;
        save();
      },
      flagged: (name, k = dayKey()) => !!(S.days[k] && S.days[k].pts[name]),
      flags: (k = dayKey()) => ({ ...(S.days[k] || {}).pts || {} }),
      enqueue(list) {
        const q = new Map(S.queue.map((w) => [w.en.toLowerCase(), w]));
        S.known = S.known || {};
        list.forEach((w) => {
          const k = w.en.toLowerCase();
          delete S.known[k];
          const o = q.get(k) || { ...w, added: dayKey(), unk: 0 };
          o.unk = (o.unk || 0) + 1;
          q.set(k, o);
        });
        S.queue = [...q.values()].slice(-300);
        save();
      },
      lastTest: () => S.lastTest,
      setTest(k) {
        S.lastTest = k;
        save();
      },
      // 今までに出会った言葉(意味つき)すべて。定期の単語テストの出題もと
      knownKeys: () => Object.keys(S.known || {}),
      // フラッシュカードで「覚えてる」にした言葉(テストには出さない)
      pool() {
        const m = /* @__PURE__ */ new Map();
        Object.values(S.days).forEach((d) => Object.values(d.words).forEach((w) => {
          if (w.ja && w.kind !== "sentence" && !isChunk(w)) m.set(w.en.toLowerCase(), w);
        }));
        S.queue.forEach((w) => {
          if (w.ja && w.kind !== "sentence" && !isChunk(w)) m.set(w.en.toLowerCase(), w);
        });
        return [...m.values()].filter((w) => !(S.known || {})[w.en.toLowerCase()]);
      },
      graceAt: () => S.graceAt,
      setGrace(k) {
        S.graceAt = k;
        save();
      },
      lastEnter: () => S.lastEnter,
      setEnter(k) {
        S.lastEnter = k;
        save();
      },
      prevDay() {
        const ks = Object.keys(S.days).filter((k) => k < dayKey()).sort();
        return ks[ks.length - 1] || null;
      },
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      },
      save,
      dayKey,
      destroy() {
        clearInterval(timer);
      }
    };
    core2.events.on((game, name, d = {}) => {
      if (name === "done" && Array.isArray(d.missed)) d.missed.slice(0, 50).forEach((x) => api.addWord({ en: x.en, ja: x.ja, src: x.src || game, miss: true }));
      else if (name === "word" && d.en) api.addWord({ en: d.en, ja: d.ja || "", src: d.src || game, kind: d.kind === "quote" || d.kind === "sentence" || d.kind === "short" ? "sentence" : d.kind === "expr" ? "expr" : "word" });
    });
    return api;
  }

  // core/study.js
  var esc2 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function createStudy(core2) {
    let ov = null, tab = "today", opt = {};
    const rec = core2.record, nb = core2.notebook;
    const canPlay = (g) => typeof opt.play === "function" && (!opt.has || opt.has(g));
    const close = () => {
      if (!ov) return;
      ov.remove();
      ov = null;
      offs.forEach((f) => f());
      offs = [];
    };
    let offs = [];
    function open(o = {}) {
      if (o.tab === "note" && o.sec !== "secret" && core2.drill) return core2.drill.open(o);
      opt = o;
      if (ov) close();
      if (o.tab) tab = o.tab === "note" ? "log" : o.tab;
      ov = document.createElement("div");
      ov.className = "cs-ov cs-study-ov";
      ov.innerHTML = `<div class="cs-study" role="dialog" aria-label="\u52C9\u5F37\u90E8\u5C4B"><header><b>\u52C9\u5F37\u90E8\u5C4B</b><button class="cs-x" aria-label="\u3068\u3058\u308B">\u2715</button></header>
      <nav class="cs-tabs">${[["today", "\u4ECA\u65E5"], ["log", "\u8A18\u9332"], ["me", "\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB"]].map(([k, n]) => `<button data-t="${k}">${n}</button>`).join("")}</nav><main></main></div>`;
      core2.ui.root.appendChild(ov);
      core2.ui.scrollHint && core2.ui.scrollHint(ov.querySelector("main"));
      ov.querySelector(".cs-x").onclick = close;
      ov.addEventListener("click", (e) => {
        if (e.target === ov) close();
      });
      ov.querySelectorAll(".cs-tabs button").forEach((b) => b.onclick = () => {
        tab = b.dataset.t;
        draw();
      });
      offs.push(rec.onChange(() => draw()), core2.member.onChange(() => draw()), core2.level.onChange(() => tab === "today" && draw()));
      draw();
    }
    const go = (g, o) => {
      close();
      opt.play(g, o);
    };
    function draw(keep) {
      if (!ov) return;
      ov.querySelectorAll(".cs-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
      const m = ov.querySelector("main"), top = keep ? m.scrollTop : 0;
      m.innerHTML = tab === "today" ? today() : tab === "log" ? log() : me();
      bind(m);
      m.scrollTop = top;
    }
    function today() {
      const t = rec.today(), mins = rec.sumMin(t), goal = rec.goal().min, pct = Math.min(100, Math.round(mins / goal * 100)), last = rec.last();
      const plays = Object.entries(t.plays).map(([id, n]) => `<li><span>${esc2((playOf(id) || {}).n || id)}</span><b>${n}\u56DE</b></li>`).join("");
      return `<section class="cs-panel"><div class="cs-goal"><span>\u4ECA\u65E5 <b>${Math.round(mins)}</b>\u5206 / \u76EE\u6A19 ${goal}\u5206</span>
        <select data-goal>${[5, 10, 15, 20, 30, 45, 60].map((v) => `<option value="${v}" ${v === goal ? "selected" : ""}>\u76EE\u6A19 ${v}\u5206</option>`).join("")}</select></div>
        <div class="cs-bar"><i style="width:${pct}%"></i></div>
        <p class="cs-sub">\u7D9A\u3051\u305F\u65E5\u6570 <b>${rec.streak()}</b>\u65E5 \u30FB \u30B3\u30A4\u30F3 <b>${core2.wallet.get()}</b></p></section>
      ${(() => {
        const m = core2.mission.current();
        return m && m.date === core2.member.keys.dayKey() ? `<section class="cs-panel"><h4>${m.done ? "\u30AF\u30EA\u30A2\u3057\u305F\u30DF\u30C3\u30B7\u30E7\u30F3" : "\u3044\u307E\u306E\u30DF\u30C3\u30B7\u30E7\u30F3"}</h4><div class="cs-mis"><b>${esc2(m.title)}</b><small>${m.done ? "\u30AF\u30EA\u30A2!" : esc2(m.how)}</small></div></section>` : "";
      })()}
      <button class="cs-btn cs-go cs-big" data-today>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</button>
      <button class="cs-btn cs-big" data-drill>\u{1F4D2} \u52C9\u5F37\u30CE\u30FC\u30C8(\u30C9\u30EA\u30EB)</button>
      ${lvCard()}
      ${last && canPlay(last.game) ? `<button class="cs-btn cs-resume" data-resume>\u3064\u3065\u304D\u304B\u3089:${esc2(last.label || (playOf(last.play) || {}).n || "")}</button>` : ""}
      <section class="cs-panel"><h4>\u4ECA\u65E5\u3084\u3063\u305F\u3053\u3068</h4>${plays ? `<ul class="cs-stat">${plays}</ul>` : '<p class="cs-sub">\u307E\u3060\u3042\u308A\u307E\u305B\u3093\u3002\u7D42\u308F\u3063\u305F\u904A\u3073\u304C\u3053\u3053\u306B\u5165\u308A\u307E\u3059\u3002</p>'}</section>`;
    }
    function lvCard() {
      const L = core2.level;
      if (!L) return "";
      const sc = L.score(), nx = sc.next, pct = nx ? Math.round((sc.total - nx.from) / (nx.at - nx.from) * 100) : 100;
      return `<section class="cs-panel"><div class="cs-goal"><span>${L.lv ? "\u30EC\u30D9\u30EB " + L.name() : "\u30EC\u30D9\u30EB \u307E\u3060"} \u30FB ${sc.rank}</span><b>${sc.total}\u70B9</b></div>
      <div class="cs-bar"><i style="width:${pct}%"></i></div><p class="cs-sub">${nx ? `${nx.name}\u307E\u3067 \u3042\u3068${nx.need}\u70B9` : "\u6700\u9AD8\u30E9\u30F3\u30AF"} \u30FB ${sc.parts.map((p) => `${p.n} ${p.v}`).join(" \u30FB ")}</p>
      ${L.lv ? `<p class="cs-sub">\u63A8\u5B9A\u8A9E\u5F59 \u7D04${(L.vocab() || 0).toLocaleString()}\u8A9E</p>` : ""}
      <div class="cs-adm-row">${!L.lv ? '<button class="cs-btn cs-go" data-place>\u30EC\u30D9\u30EB\u8A3A\u65AD(\u7D0420\u554F)</button>' : L.testLeft() > 0 ? `<span class="cs-sub">\u5358\u8A9E\u529B\u30C6\u30B9\u30C8\u307E\u3067 \u30DF\u30C3\u30B7\u30E7\u30F3\u3042\u3068${L.testLeft()}\u500B</span>` : '<button class="cs-btn cs-go" data-test>\u5358\u8A9E\u529B\u30C6\u30B9\u30C8\u3092\u53D7\u3051\u308B</button>'}</div></section>`;
    }
    function log() {
      const ds = rec.days(7), max = Math.max(10, ...ds.map((d) => rec.sumMin(d)));
      const cols = ds.map((d) => `<div class="cs-col7"><div class="cs-stack">${WANTS.map((w) => {
        const v = d.min[w.k] || 0;
        return v ? `<i class="w-${w.k}" style="height:${v / max * 100}%" title="${w.n} ${Math.round(v)}\u5206"></i>` : "";
      }).join("")}</div><small>${+d.day.slice(8)}\u65E5</small></div>`).join("");
      const wk = {};
      ds.forEach((d) => WANTS.forEach((w) => wk[w.k] = (wk[w.k] || 0) + (d.min[w.k] || 0)));
      const words = ds.reduce((a, d) => a + (d.words || 0), 0);
      return `<section class="cs-panel"><h4>\u3053\u306E7\u65E5\u9593(\u5206)</h4><div class="cs-week">${cols}</div>
        <div class="cs-key">${WANTS.map((w) => `<span><i class="w-${w.k}"></i>${w.n} ${Math.round(wk[w.k])}\u5206</span>`).join("")}</div></section>
      <section class="cs-panel"><ul class="cs-stat"><li><span>\u8AAD\u3093\u3060\u8A9E\u6570(7\u65E5)</span><b>${words}\u8A9E</b></li><li><span>\u52C9\u5F37\u30CE\u30FC\u30C8\u306E\u8A00\u8449</span><b>${nb.count()}\u500B</b></li><li><span>\u307E\u3061\u304C\u3048\u305F\u8A00\u8449</span><b>${nb.list({ mark: "miss" }).length}\u500B</b></li></ul></section>`;
    }
    function me() {
      const p = core2.profile;
      return `<section class="cs-panel"><div class="cs-prof"><img src="${p.avatarURL()}" alt="\u30A2\u30D0\u30BF\u30FC"><div><label class="cs-row cs-col"><span>\u306A\u307E\u3048</span><input data-name maxlength="12" placeholder="\u306A\u307E\u3048\u3092\u5165\u308C\u3066\u306D" value="${esc2(p.name)}"></label></div></div>
      <p class="cs-note">\u30A2\u30D0\u30BF\u30FC\u306F\u4F5C\u308A\u76F4\u3057\u4E2D(\u3044\u307E\u306F\u4EEE\u306E\u7D75)\u3002</p></section>
      <section class="cs-panel"><ul class="cs-stat"><li><span>\u4F1A\u54E1</span><b>${core2.member.isPaid() ? "\u6709\u6599\u4F1A\u54E1" : "\u7121\u6599\u4F1A\u54E1"}</b></li><li><span>\u30B3\u30A4\u30F3</span><b>${core2.wallet.get()}(\u6708\u66FF\u308F\u308A\u306B\u6B8B\u305B\u308B\u4E0A\u9650 ${core2.member.coinCapText()})</b></li><li><span>\u30C0\u30A4\u30E4</span><b>${core2.member.gems()}</b></li><li><span>\u5171\u6709\u306E\u6559\u6750\u306E\u67A0</span><b>${core2.member.slots().length} / ${core2.member.slotMax()}</b></li>${core2.member.isPaid() ? `<li><span>\u4ECA\u6708\u306EAI\u306E\u56DE\u6570</span><b>\u3042\u3068${core2.member.aiLeft()}\u56DE</b></li>` : ""}</ul>
      ${core2.member.today().cmLeft > 0 ? `<button class="cs-btn" data-cm>CM\u3092\u898B\u3066\u30B3\u30A4\u30F3 +${core2.member.coinPreview(core2.econ.daily.cm.each)}(\u4ECA\u65E5\u3042\u3068${core2.member.today().cmLeft}\u56DE)</button>` : ""}</section>
      <button class="cs-btn" data-settings>\u8A2D\u5B9A</button>`;
    }
    function bind(m) {
      const q = (s) => m.querySelector(s);
      if (q("[data-goal]")) q("[data-goal]").onchange = (e) => rec.setGoal(e.target.value);
      if (q("[data-today]")) q("[data-today]").onclick = () => {
        close();
        core2.today.open({ has: opt.has });
      };
      if (q("[data-drill]")) q("[data-drill]").onclick = () => {
        close();
        core2.drill.open({});
      };
      if (q("[data-test]")) q("[data-test]").onclick = () => core2.level.test();
      if (q("[data-place]")) q("[data-place]").onclick = () => core2.level.placement();
      if (q("[data-resume]")) q("[data-resume]").onclick = () => {
        const l = rec.last();
        go(l.game, l.opts);
      };
      if (q("[data-name]")) q("[data-name]").onchange = (e) => core2.profile.setName(e.target.value);
      if (q("[data-settings]")) q("[data-settings]").onclick = () => core2.ui.settings();
      if (q("[data-cm]")) q("[data-cm]").onclick = () => {
        const g = core2.member.earn("cm");
        core2.ui.toast(g ? `\u30B3\u30A4\u30F3 +${g}(CM\u306F\u30A2\u30D7\u30EA\u306B\u3057\u305F\u3068\u304D\u306B\u672C\u7269\u3092\u5165\u308C\u307E\u3059)` : "\u4ECA\u65E5\u306F\u3082\u3046\u898B\u3089\u308C\u307E\u305B\u3093");
        draw();
      };
    }
    return { open, close, get isOpen() {
      return !!ov;
    } };
  }

  // core/drill.js
  var esc3 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var DAY = 864e5;
  var IV = { unk: [1, 2, 4, 7, 14, 30, 60], cant: [2, 4, 8, 16, 30, 60] };
  var SN = { unk: "\u308F\u304B\u3089\u306A\u3044", cant: "\u4F7F\u3048\u306A\u3044", off: "\u5916\u3057\u305F" };
  var SRC = { stream: "\u30B9\u30C8\u30DF\u30F3", chunkchunk: "\u4ECA\u30B9\u30E9\uFF01", eigonou: "\u82F1\u30E9\u30DC", cards: "\u30AB\u30FC\u30C9", town3d: "3D\u306E\u753A", note: "\u624B\u6253\u3061" };
  var dayNo = (t) => Math.floor((t - new Date(t).getTimezoneOffset() * 6e4) / DAY);
  var shuffle = (a) => a.slice().sort(() => Math.random() - 0.5);
  var drillable = (x) => x.ja && (x.kind === "word" || x.kind === "phrase");
  function advance(sr, ok, now = Date.now()) {
    const s = Object.assign({ box: 0, n: 0, w: 0, ok: 0, last: 0 }, sr), same = s.last && dayNo(s.last) === dayNo(now);
    s.n++;
    s.last = now;
    if (ok) {
      s.ok++;
      if (!same) s.box++;
    } else {
      s.w++;
      s.ok = 0;
      s.box = Math.max(0, s.box - 2);
    }
    if (s.s === "unk" && ok && s.box >= 3) {
      s.s = "cant";
      s.box = 1;
    }
    if (!ok) {
      s.due = now + 10 * 6e4;
      return s;
    }
    const tb = IV[s.s] || IV.unk, d = tb[Math.min(tb.length - 1, Math.max(0, s.box - 1))], rate = s.n >= 4 ? s.w / s.n : 0;
    s.due = now + Math.max(0.5, d * (1 - Math.min(0.5, rate))) * DAY;
    return s;
  }
  var CSS = `.dr-card{text-align:center;padding:18px 10px}.dr-card small{color:#789}.dr-card h2{font-size:30px;margin:8px 0}.dr-card p{margin:4px 0 12px;color:#456;font-size:16px}
.dr-ch{display:grid;gap:8px;margin:12px 0}.dr-ch button{padding:13px 10px;font-size:16px;border-radius:12px;border:1px solid #bcd;background:#fff;color:#123;text-align:left}
.dr-ch button.ok{background:#d8f5de;border-color:#4a4}.dr-ch button.ng{background:#fde0e0;border-color:#c55}
.dr-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:8px 0}.dr-row .cs-btn{flex:1 1 auto}
.dr-st{display:inline-block;font-size:11px;padding:1px 6px;border-radius:8px;background:#e8eef5;color:#456;margin-left:6px}.dr-st.unk{background:#fde7d6}.dr-st.cant{background:#fff3c4}.dr-st.off{background:#e5e5e5}
.dr-n{display:flex;gap:6px;justify-content:center;margin:6px 0}.dr-n b{font-size:20px}`;
  function createDrill(core2) {
    const nb = core2.notebook;
    let hist = [], curIt = null, curMut = false, t0 = Date.now(), ov = null, view = "home", offs = [], Q = [], stat = { ok: 0, ng: 0 }, opt = {}, lkind = "word";
    const find = (id) => nb.list().find((x) => x.id === id);
    const pool = () => nb.list().filter(drillable);
    const counts = () => {
      const L = pool(), on = L.filter((x) => !(x.sr && x.sr.s === "off")), now = Date.now();
      return { fresh: on.filter((x) => !x.sr), due: on.filter((x) => x.sr && x.sr.due <= now), unk: on.filter((x) => x.sr && x.sr.s === "unk").length, cant: on.filter((x) => x.sr && x.sr.s === "cant").length, off: L.filter((x) => x.sr && x.sr.s === "off").length, noJa: nb.list().filter((x) => (x.kind === "word" || x.kind === "phrase") && !x.ja).length };
    };
    function close() {
      if (!ov) return;
      ov.remove();
      ov = null;
      offs.forEach((f) => f());
      offs = [];
    }
    function open(o = {}) {
      opt = o;
      if (ov) close();
      if (!document.getElementById("dr-css")) {
        const s = document.createElement("style");
        s.id = "dr-css";
        s.textContent = CSS;
        document.head.appendChild(s);
      }
      ov = document.createElement("div");
      ov.className = "cs-ov cs-study-ov";
      ov.innerHTML = `<div class="cs-study" role="dialog" aria-label="\u52C9\u5F37\u30CE\u30FC\u30C8"><header><button class="cs-x dr-back" aria-label="\u3082\u3069\u308B" hidden>\u2190</button><b>\u52C9\u5F37\u30CE\u30FC\u30C8</b><button class="cs-x" aria-label="\u3068\u3058\u308B">\u2715</button></header><main></main></div>`;
      core2.ui.root.appendChild(ov);
      core2.ui.scrollHint && core2.ui.scrollHint(ov.querySelector("main"));
      ov.querySelectorAll(".cs-x")[1].onclick = close;
      ov.addEventListener("click", (e) => {
        if (e.target === ov) close();
      });
      ov.querySelector(".dr-back").onclick = () => {
        view = "home";
        draw();
      };
      offs.push(nb.onChange(() => {
        if (view === "list") draw(true);
      }));
      view = o.kind || o.list ? "list" : "home";
      if (o.kind) lkind = o.kind;
      draw();
    }
    function draw(keep) {
      if (!ov) return;
      const m = ov.querySelector("main"), top = keep ? m.scrollTop : 0;
      ov.querySelector(".dr-back").hidden = view === "home";
      if (view === "quiz") {
        m.scrollTop = 0;
        return;
      }
      m.innerHTML = view === "home" ? home() : view === "more" ? more() : list();
      bind(m);
      m.scrollTop = top;
    }
    function home() {
      const c = counts(), n = c.fresh.length + c.due.length;
      return `<section class="cs-panel"><div class="dr-n"><span>\u5FA9\u7FD2 <b>${c.due.length}</b></span><span>\u65B0\u3057\u304F\u5206\u3051\u308B <b>${c.fresh.length}</b></span></div>
      ${n ? `<button class="cs-btn cs-go cs-big" data-start>\u306F\u3058\u3081\u308B(${Math.min(12, c.due.length) + Math.min(5, c.fresh.length)}\u500B)</button>` : '<p class="cs-sub" style="text-align:center">\u3044\u307E\u3084\u308B\u5206\u306F\u3042\u308A\u307E\u305B\u3093\u3002\u6642\u9593\u304C\u305F\u3064\u3068\u3001\u307E\u305F\u51FA\u3066\u304D\u307E\u3059\u3002</p>'}
      <p class="cs-sub" style="text-align:center">\u308F\u304B\u3089\u306A\u3044 ${c.unk} \u30FB \u308F\u304B\u308B\u3051\u3069\u4F7F\u3048\u306A\u3044 ${c.cant} \u30FB \u5916\u3057\u305F ${c.off}</p>
      ${c.noJa ? `<p class="cs-note">\u65E5\u672C\u8A9E\u304C\u306A\u3044\u8A00\u8449\u304C ${c.noJa}\u500B\u3042\u308A\u307E\u3059(\u30C9\u30EA\u30EB\u306B\u306F\u51FA\u307E\u305B\u3093)\u3002\u4E00\u89A7\u304B\u3089\u65E5\u672C\u8A9E\u3092\u5165\u308C\u3066\u306D\u3002</p>` : ""}</section>
      <div class="cs-io"><button class="cs-btn" data-list>\u8A00\u8449\u306E\u4E00\u89A7\u30FB\u767B\u9332(${nb.count()})</button></div>
      <div class="cs-io"><button class="cs-btn" data-free>\u2728 \u4F7F\u3063\u3066\u307F\u308B(\u82F1\u8A9E\u3092\u6253\u3061\u8FBC\u3080)</button></div>
      <div class="cs-io"><button class="cs-btn" data-more>\u3082\u3063\u3068\u3084\u308B(\u7A2E\u985E\u3068\u30EC\u30D9\u30EB\u3092\u3048\u3089\u3076)</button></div>`;
    }
    let mk = "word", mlv = "1";
    function more() {
      const b = (on, a, t) => `<button class="cs-btn${on ? " cs-go" : ""}" ${a}>${t}</button>`;
      return `<section class="cs-panel"><p class="cs-sub">\u3069\u308C\u3092\u3084\u308B\uFF1F</p>
      <div class="cs-io">${b(mk === "word", 'data-mk="word"', "\u5358\u8A9E")}${b(mk === "phrase", 'data-mk="phrase"', "\u719F\u8A9E\u30FB\u8868\u73FE")}</div>
      <div class="cs-io">${["1", "2", "3"].map((l) => b(mlv === l, 'data-ml="' + l + '"', ["", "\u521D\u7D1A", "\u4E2D\u7D1A", "\u4E0A\u7D1A"][+l])).join("")}</div>
      <button class="cs-btn cs-go cs-big" data-morego>5\u500B\u3075\u3084\u3057\u3066\u3001\u306F\u3058\u3081\u308B</button></section>`;
    }
    async function moreGo(btn) {
      btn.disabled = true;
      btn.textContent = "\u96C6\u3081\u3066\u3044\u307E\u3059\u2026";
      try {
        await loadScript(core2.base + "g/stream/words.js");
      } catch (e) {
      }
      const src = mk === "word" ? typeof WORDS !== "undefined" ? WORDS : null : typeof IDIOMS !== "undefined" ? IDIOMS : null, arr = src && src[mlv] || [];
      const have = new Set(nb.list().map((x) => x.en.toLowerCase())), pool2 = arr.filter((r) => r[0] && r[2] && !have.has(String(r[0]).toLowerCase()));
      if (!pool2.length) {
        btn.disabled = false;
        btn.textContent = "5\u500B\u3075\u3084\u3057\u3066\u3001\u306F\u3058\u3081\u308B";
        return core2.ui.toast(arr.length ? "\u3053\u306E\u7D44\u306F\u305C\u3093\u3076\u5165\u3063\u3066\u3044\u307E\u3059" : "\u4E00\u89A7\u3092\u8AAD\u3081\u307E\u305B\u3093\u3067\u3057\u305F");
      }
      const pick2 = pool2.sort(() => Math.random() - 0.5).slice(0, 5);
      nb.addMany(pick2.map((r) => ({ en: r[0], ja: r[2], kind: mk, src: "list" })));
      view = "home";
      start();
    }
    function start() {
      const c = counts();
      Q = [...c.due.sort((a, b) => a.sr.due - b.sr.due).slice(0, 12).map((x) => ({ id: x.id, t: "q" })), ...c.fresh.slice(0, 5).map((x) => ({ id: x.id, t: "c" }))];
      stat = { ok: 0, ng: 0 };
      hist = [];
      t0 = Date.now();
      view = "quiz";
      draw();
      step();
    }
    const sub = (h) => {
      const mm2 = ov.querySelector("main");
      mm2.innerHTML = h;
      const bk2 = mm2.querySelector("[data-back]");
      if (bk2) bk2.onclick = back;
      return mm2;
    };
    const bk = () => hist.length ? '<button class="cs-btn" data-back>\u2190 \u3072\u3068\u3064\u3082\u3069\u308B</button>' : "";
    const mut = (x, it) => {
      hist.push({ id: x.id, it, sr: x.sr ? JSON.parse(JSON.stringify(x.sr)) : null, ok: stat.ok, ng: stat.ng });
      curMut = true;
    };
    function back() {
      const h = hist.pop();
      if (!h) return;
      nb.srSet(h.id, h.sr);
      stat.ok = h.ok;
      stat.ng = h.ng;
      if (!h.it.rq) Q = Q.filter((q) => !(q.id === h.id && q.rq));
      if (!curMut && curIt) Q.unshift(curIt);
      Q.unshift(h.it);
      step();
    }
    async function fillPos(x, host) {
      const el = host.querySelector("[data-pos]");
      if (!el) return;
      if (/\s/.test(x.en)) {
        el.textContent = x.kind === "phrase" ? "(\u719F\u8A9E\u30FB\u8868\u73FE)" : "";
        return;
      }
      let t = x.pos || "";
      if (!t) {
        try {
          await core2.dict.ready();
          const e = core2.dict.lookup(x.en);
          if (e) {
            const P = core2.dict.POSN || {}, js = String(x.ja).split(/[、,，]/)[0], hp = e.pos.find((p) => p[1] && (p[1].includes(js) || String(x.ja).includes(p[1].split("\u3001")[0]))), pick2 = hp ? [hp] : e.pos;
            t = [...new Set(pick2.map((p) => P[p[0]] || p[0]))].join("\u30FB");
          }
        } catch (e2) {
        }
      }
      if (el.isConnected) el.textContent = t ? `(${t})` : "";
    }
    function step() {
      if (!ov) return;
      if (!Q.length) return done();
      const it = Q.shift(), x = find(it.id);
      if (!x || x.sr && x.sr.s === "off") return step();
      curIt = it;
      curMut = false;
      if (it.t === "c") return classify(x);
      quiz(x, it);
    }
    async function eg(x, host) {
      host.innerHTML = '<p class="cs-sub">\u4F8B\u6587\u3092\u3055\u304C\u3057\u3066\u3044\u307E\u3059\u2026</p>';
      let L = [];
      try {
        L = await core2.useit.find(x.en);
      } catch (e) {
      }
      if (!host.isConnected) return;
      const list2 = (L2) => {
        host.innerHTML = `<ul class="cs-nb" style="text-align:left">${L2.slice(0, 4).map((e2, i) => `<li><b>${esc3(e2.en)}</b><span>${esc3(e2.ja)}</span><small>${esc3(e2.from)}</small><div class="cs-nb-a"><button data-s="${i}">\u{1F50A}</button><button data-m="${i}">\u805E\u3044\u3066\u307E\u306D\u308B</button></div></li>`).join("")}</ul>`;
        host.querySelectorAll("[data-s]").forEach((b2) => b2.onclick = () => core2.speech.speak(L2[+b2.dataset.s].en));
        host.querySelectorAll("[data-m]").forEach((b2) => b2.onclick = () => core2.useit.mimic(L2[+b2.dataset.m].en, b2));
      };
      if (L.length) return list2(L);
      const ai = core2.ai;
      host.innerHTML = `<p class="cs-sub">\u5185\u8535\u306E\u6587\u306B\u306F\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3067\u3057\u305F\u3002</p>${ai && ai.ready ? '<button class="cs-btn cs-go" data-ai>\u2728 AI\u3067\u4F8B\u6587\u3092\u4F5C\u308B</button>' : '<p class="cs-note">\u8A2D\u5B9A\u3067AI\u306E\u30AD\u30FC\u3092\u5165\u308C\u308B\u3068\u3001AI\u3067\u4F8B\u6587\u3092\u4F5C\u308C\u307E\u3059\u3002</p>'}`;
      const b = host.querySelector("[data-ai]");
      if (!b) return;
      b.onclick = async () => {
        b.disabled = true;
        b.textContent = "\u4F5C\u3063\u3066\u3044\u307E\u3059\u2026";
        try {
          const r = await ai.examples(x.en, core2.level ? core2.level.name() : ""), ex = (r.examples || []).filter((t) => t && t.en).map((t) => ({ en: t.en, ja: t.ja || "", from: "AI" }));
          if (!ex.length) throw new Error("\u4F8B\u6587\u304C\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F");
          nb.addMany(ex.map((t) => ({ en: t.en, ja: t.ja, kind: "short", src: "ai" })));
          if (host.isConnected) list2(ex);
        } catch (e) {
          if (host.isConnected) {
            b.disabled = false;
            b.textContent = "\u2728 AI\u3067\u4F8B\u6587\u3092\u4F5C\u308B";
          }
          core2.ui.toast(String(e && e.message || e).slice(0, 60));
        }
      };
    }
    function classify(x) {
      const m = sub(`<section class="cs-panel dr-card"><small>\u3053\u306E\u8A00\u8449\u306F\u3001\u3069\u3046\uFF1F</small><h2>${esc3(x.en)}</h2><div class="dr-row"><button class="cs-btn" data-say>\u{1F50A} \u304D\u304F</button></div>
      <div class="dr-ch"><button data-c="unk">\u308F\u304B\u3089\u306A\u3044</button><button data-c="cant">\u610F\u5473\u306F\u308F\u304B\u308B\u3051\u3069\u3001\u81EA\u5206\u3067\u306F\u4F7F\u3048\u306A\u3044</button><button data-c="off">\u3082\u3046\u77E5\u3063\u3066\u3044\u308B\u30FB\u62BC\u3057\u307E\u3061\u304C\u3044(\u51FA\u3055\u306A\u3044)</button></div>${bk()}</section>`);
      m.querySelector("[data-say]").onclick = () => core2.speech.speak(x.en);
      m.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => {
        const c = b.dataset.c;
        mut(x, curIt);
        if (c === "off") {
          nb.sr(x.id, { s: "off", at: Date.now() });
          core2.ui.toast("\u5916\u3057\u307E\u3057\u305F(\u4E00\u89A7\u304B\u3089\u623B\u305B\u307E\u3059)");
          return step();
        }
        nb.sr(x.id, { s: c, box: 0, n: 0, w: 0, ok: 0, last: 0, due: Date.now() + 0.7 * DAY });
        const mm2 = sub(`<section class="cs-panel dr-card"><small>${c === "unk" ? "\u3053\u306E\u610F\u5473\u3067\u3059" : "\u8A00\u3048\u308B\u3088\u3046\u306B\u3001\u58F0\u306B\u51FA\u3057\u3066\u307F\u3088\u3046"}</small><h2>${esc3(x.en)}</h2><p style="font-size:20px">${esc3(x.ja)} <small data-pos style="color:#789"></small></p>${coreImg(x.en, { pos: x.pos, meaning: x.ja })}
        <div class="dr-row"><button class="cs-btn" data-say>\u{1F50A} \u304D\u304F</button><button class="cs-btn" data-eg>\u4F8B\u6587\u3092\u898B\u308B</button></div><div data-egl></div><div class="dr-row"><button class="cs-btn" data-back>\u2190 \u3082\u3069\u308B</button><button class="cs-btn cs-go cs-big" data-next>\u3064\u304E\u3078</button></div></section>`);
        fillPos(x, mm2);
        core2.speech.speak(x.en);
        mm2.querySelector("[data-say]").onclick = () => core2.speech.speak(x.en);
        mm2.querySelector("[data-eg]").onclick = () => eg(x, mm2.querySelector("[data-egl]"));
        mm2.querySelector("[data-next]").onclick = step;
      });
    }
    function quiz(x, it) {
      const s = x.sr && x.sr.s || "unk", toEn = s === "cant", L = pool().filter((y) => y.id !== x.id);
      const key4 = (y) => toEn ? y.en : y.ja, ans = key4(x);
      const bad = shuffle([...new Set(L.filter((y) => y.kind === x.kind).map(key4).concat(L.map(key4)))].filter((v) => v && v !== ans && v.toLowerCase() !== ans.toLowerCase())).slice(0, 3);
      const self = bad.length < 3, opts = self ? [] : shuffle([ans, ...bad]);
      const m = sub(`<section class="cs-panel dr-card"><small>${toEn ? "\u82F1\u8A9E\u3067\u8A00\u3046\u3068\uFF1F" : "\u3053\u306E\u610F\u5473\u306F\uFF1F"}${it.rq ? "(\u3082\u3046\u4E00\u5EA6)" : ""}</small><h2>${esc3(toEn ? x.ja : x.en)}</h2>
      ${toEn ? "" : '<div class="dr-row"><button class="cs-btn" data-say>\u{1F50A} \u304D\u304F</button></div>'}
      ${self ? `<div class="dr-ch"><button data-show>\u7B54\u3048\u3092\u898B\u308B</button></div>` : `<div class="dr-ch">${opts.map((o, i) => `<button data-o="${i}">${esc3(o)}</button>`).join("")}</div>`}
      <div data-fb></div>${bk()}</section>`);
      if (m.querySelector("[data-say]")) m.querySelector("[data-say]").onclick = () => core2.speech.speak(x.en);
      const finish = (ok) => {
        mut(x, it);
        nb.sr(x.id, advance(x.sr, ok));
        stat[ok ? "ok" : "ng"]++;
        if (!ok && !it.rq) Q.push({ id: x.id, t: "q", rq: 1 });
        if (ok || toEn) try {
          core2.speech.speak(x.en);
        } catch (e) {
        }
        const fb = m.querySelector("[data-fb]");
        fb.innerHTML = `<p style="font-size:17px"><b>${ok ? "\u2B55 \u305B\u3044\u304B\u3044" : "\u2716 \u3056\u3093\u306D\u3093"}</b><br>${esc3(x.en)} <small data-pos style="color:#789"></small> = ${esc3(x.ja)}</p>${coreImg(x.en, { pos: x.pos, meaning: x.ja })}
        <div class="dr-row"><button class="cs-btn" data-say2>\u{1F50A}</button><button class="cs-btn" data-eg>\u4F8B\u6587\u3092\u898B\u308B</button><button class="cs-btn" data-off>\u5916\u3059</button></div><div data-egl></div>
        <div class="dr-row"><button class="cs-btn" data-back>\u2190 \u3082\u3069\u308B</button><button class="cs-btn cs-go cs-big" data-next>\u3064\u304E\u3078</button></div>`;
        fillPos(x, fb);
        fb.querySelector("[data-back]").onclick = back;
        m.querySelectorAll(".dr-card > [data-back]").forEach((z) => z.remove());
        fb.querySelector("[data-say2]").onclick = () => core2.speech.speak(x.en);
        fb.querySelector("[data-eg]").onclick = () => eg(x, fb.querySelector("[data-egl]"));
        fb.querySelector("[data-off]").onclick = () => {
          nb.sr(x.id, { s: "off", at: Date.now() });
          core2.ui.toast("\u5916\u3057\u307E\u3057\u305F(\u4E00\u89A7\u304B\u3089\u623B\u305B\u307E\u3059)");
          step();
        };
        fb.querySelector("[data-next]").onclick = step;
        fb.querySelector("[data-next]").focus && fb.querySelector("[data-next]").focus();
      };
      if (self) {
        m.querySelector("[data-show]").onclick = () => {
          m.querySelector(".dr-ch").innerHTML = `<p style="font-size:18px">${esc3(ans)}</p><button data-y>${toEn ? "\u8A00\u3048\u305F" : "\u308F\u304B\u3063\u305F"}</button><button data-n>${toEn ? "\u8A00\u3048\u306A\u3044" : "\u308F\u304B\u3089\u306A\u3044"}</button>`;
          m.querySelector("[data-y]").onclick = () => {
            m.querySelector(".dr-ch").remove();
            finish(true);
          };
          m.querySelector("[data-n]").onclick = () => {
            m.querySelector(".dr-ch").remove();
            finish(false);
          };
        };
        return;
      }
      m.querySelectorAll("[data-o]").forEach((b) => b.onclick = () => {
        const ok = opts[+b.dataset.o] === ans;
        m.querySelectorAll("[data-o]").forEach((z) => {
          z.disabled = true;
          if (opts[+z.dataset.o] === ans) z.classList.add("ok");
        });
        if (!ok) b.classList.add("ng");
        finish(ok);
      });
    }
    function done() {
      const c = counts(), more2 = c.due.length + c.fresh.length;
      sub(`<section class="cs-panel dr-card"><h2>\u304A\u3064\u304B\u308C\u3055\u307E</h2><p>\u305B\u3044\u304B\u3044 ${stat.ok} \u30FB \u307E\u3061\u304C\u3044 ${stat.ng}</p><p class="cs-sub">\u307E\u3061\u304C\u3048\u305F\u8A00\u8449\u306F\u3001\u77ED\u3044\u9593\u9694\u3067\u307E\u305F\u51FA\u307E\u3059\u3002\u6B63\u89E3\u304C\u7D9A\u304F\u307B\u3069\u3001\u9593\u304C\u3042\u304D\u307E\u3059\u3002</p>
      ${more2 ? '<button class="cs-btn cs-go cs-big" data-again>\u3064\u3065\u3051\u3066\u3084\u308B</button>' : ""}<button class="cs-btn" data-home>\u3082\u3069\u308B</button></section>`);
      const m = ov.querySelector("main");
      if (m.querySelector("[data-again]")) m.querySelector("[data-again]").onclick = start;
      m.querySelector("[data-home]").onclick = () => {
        view = "home";
        draw();
      };
      try {
        if (stat.ok + stat.ng) core2.events.report("note", "done", { play: "note.practice", min: Math.round((Date.now() - t0) / 6e3) / 10, words: stat.ok + stat.ng, finished: true });
      } catch (e) {
      }
    }
    function list() {
      const items = nb.list({ kind: lkind });
      return `<nav class="cs-chips">${KINDS.map((k) => `<button data-kind="${k.k}" class="${k.k === lkind ? "on" : ""}">${k.n} ${nb.count(k.k)}</button>`).join("")}</nav>
      <form class="cs-add" data-add><input name="en" placeholder="\u82F1\u8A9E" autocomplete="off" autocapitalize="off" spellcheck="false" required><input name="ja" placeholder="\u65E5\u672C\u8A9E" autocomplete="off"><button class="cs-btn">\u767B\u9332</button></form>
      <div class="cs-io"><button class="cs-btn" data-exp>\u{1F4E4} \u66F8\u304D\u51FA\u3059</button><button class="cs-btn" data-imp>\u{1F4E5} \u8AAD\u307F\u8FBC\u3080</button><small>\u30CE\u30FC\u30C8\u306F\u3053\u306E\u7AEF\u672B\u306E\u4E2D\u3060\u3051\u306B\u4FDD\u5B58\u3002\u6A5F\u7A2E\u5909\u66F4\u306E\u3068\u304D\u306F\u66F8\u304D\u51FA\u3057\u305F\u30D5\u30A1\u30A4\u30EB\u3092\u65B0\u3057\u3044\u7AEF\u672B\u3067\u8AAD\u307F\u8FBC\u3093\u3067\u306D</small></div>
      ${items.length ? `<ul class="cs-nb">${items.slice(0, 300).map((x) => {
        const s = x.sr && x.sr.s;
        return `<li data-id="${x.id}"><div class="cs-nb-t"><b>${esc3(x.en)}</b><span>${esc3(x.ja)}</span><small>${esc3(SRC[x.src] || x.src)}</small>${s ? `<span class="dr-st ${s}">${SN[s]}</span>` : ""}</div>
          <div class="cs-nb-a"><button data-say aria-label="\u8AAD\u307F\u4E0A\u3052">\u{1F50A}</button><button data-use class="cs-use">\u4F7F\u3063\u3066\u307F\u308B</button>${drillable(x) || (x.kind === "word" || x.kind === "phrase") ? `<button data-s="unk">\u308F\u304B\u3089\u306A\u3044</button><button data-s="cant">\u4F7F\u3048\u306A\u3044</button><button data-s="${s === "off" ? "back" : "off"}">${s === "off" ? "\u3082\u3069\u3059" : "\u5916\u3059"}</button>` : ""}<button data-del class="cs-del" aria-label="\u6D88\u3059">\u{1F5D1}</button></div></li>`;
      }).join("")}</ul>` : '<p class="cs-sub">\u307E\u3060\u3042\u308A\u307E\u305B\u3093\u3002\u30B2\u30FC\u30E0\u3067\u307E\u3061\u304C\u3048\u305F\u8A00\u8449\u3084\u3001\u5404\u30A2\u30D7\u30EA\u3067\u767B\u9332\u3057\u305F\u8A00\u8449\u304C\u3053\u3053\u306B\u96C6\u307E\u308A\u307E\u3059\u3002\u4E0A\u306E\u6B04\u304B\u3089\u624B\u6253\u3061\u3067\u3082\u767B\u9332\u3067\u304D\u307E\u3059\u3002</p>'}`;
    }
    function bind(m) {
      const q = (s) => m.querySelector(s);
      if (q("[data-start]")) q("[data-start]").onclick = start;
      if (q("[data-list]")) q("[data-list]").onclick = () => {
        view = "list";
        draw();
      };
      if (q("[data-free]")) q("[data-free]").onclick = () => core2.useit.open({});
      if (q("[data-more]")) q("[data-more]").onclick = () => {
        view = "more";
        draw();
      };
      m.querySelectorAll("[data-mk]").forEach((b) => b.onclick = () => {
        mk = b.dataset.mk;
        draw();
      });
      m.querySelectorAll("[data-ml]").forEach((b) => b.onclick = () => {
        mlv = b.dataset.ml;
        draw();
      });
      if (q("[data-morego]")) q("[data-morego]").onclick = (e) => moreGo(e.currentTarget);
      m.querySelectorAll("[data-kind]").forEach((b) => b.onclick = () => {
        lkind = b.dataset.kind;
        draw();
      });
      if (q("[data-exp]")) q("[data-exp]").onclick = async () => {
        const txt = nb.exportText(), d = /* @__PURE__ */ new Date(), name = `chunk-note-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.json`;
        try {
          const f = new File([txt], name, { type: "application/json" });
          if (navigator.canShare && navigator.canShare({ files: [f] })) {
            await navigator.share({ files: [f], title: "\u52C9\u5F37\u30CE\u30FC\u30C8" });
            return;
          }
        } catch (e) {
          if (e && e.name === "AbortError") return;
        }
        try {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([txt], { type: "application/json" }));
          a.download = name;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            URL.revokeObjectURL(a.href);
            a.remove();
          }, 2e3);
          core2.ui.toast("\u66F8\u304D\u51FA\u3057\u307E\u3057\u305F");
        } catch (e) {
          try {
            await navigator.clipboard.writeText(txt);
            core2.ui.toast("\u30B3\u30D4\u30FC\u3057\u307E\u3057\u305F(\u30E1\u30E2\u306A\u3069\u306B\u8CBC\u3063\u3066\u4FDD\u5B58\u3057\u3066\u306D)");
          } catch (e2) {
            core2.ui.toast("\u66F8\u304D\u51FA\u305B\u307E\u305B\u3093\u3067\u3057\u305F");
          }
        }
      };
      if (q("[data-imp]")) q("[data-imp]").onclick = () => {
        const inp = document.createElement("input");
        inp.type = "file";
        inp.accept = ".json,application/json,text/plain";
        inp.onchange = async () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const n = nb.importText(await f.text());
          core2.ui.toast(n < 0 ? "\u30CE\u30FC\u30C8\u306E\u30D5\u30A1\u30A4\u30EB\u3067\u306F\u306A\u3044\u307F\u305F\u3044" : `${n}\u500B \u3075\u3048\u307E\u3057\u305F`);
        };
        inp.click();
      };
      if (q("[data-add]")) q("[data-add]").onsubmit = (e) => {
        e.preventDefault();
        const f = e.target, en = f.en.value.trim(), ja = f.ja.value.trim();
        if (!/[a-zA-Z]/.test(en)) {
          core2.ui.toast("\u82F1\u8A9E\u3092\u5165\u308C\u3066\u304F\u3060\u3055\u3044");
          return;
        }
        const it = nb.add({ en, ja, kind: lkind === "quote" ? "quote" : void 0, src: "note" });
        if (it && it.kind !== lkind) {
          lkind = it.kind;
          draw();
        }
        core2.ui.toast("\u767B\u9332\u3057\u307E\u3057\u305F");
      };
      m.querySelectorAll(".cs-nb li").forEach((li) => {
        const id = li.dataset.id, x = find(id);
        li.querySelector("[data-say]").onclick = () => core2.speech.speak(x.en);
        li.querySelector("[data-use]").onclick = () => core2.useit.open(x);
        li.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => {
          const v = b.dataset.s;
          if (v === "back") nb.srClear(id);
          else if (v === "off") nb.sr(id, { s: "off", at: Date.now() });
          else nb.sr(id, { s: v, box: 0, n: 0, w: 0, ok: 0, last: 0, due: Date.now() });
        });
        li.querySelector("[data-del]").onclick = () => nb.remove(id);
      });
    }
    return { open, close, provider: null, get isOpen() {
      return !!ov;
    } };
  }

  // core/roletest.js
  var esc4 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var GROUPS = [
    { g: "S", easy: "\u4E3B\u5F79", gram: "\u4E3B\u8A9E", ini: "\u4E3B", roles: "S" },
    { g: "V", easy: "\u3069\u3046\u3057\u3066\u308B\uFF1F", gram: "\u52D5\u8A5E", ini: "\u52D5", roles: "V" },
    { g: "O", easy: "\u304A\u76F8\u624B", gram: "\u76EE\u7684\u8A9E", ini: "\u76EE", roles: "OI" },
    { g: "C", easy: "\u3069\u3046\u3060\uFF1F", gram: "\u88DC\u8A9E", ini: "\u88DC", roles: "C" },
    { g: "A", easy: "\u98FE\u308A", gram: "\u4FEE\u98FE\u8A9E", ini: "\u98FE", roles: "PTMRFX" }
  ];
  var gOf = (r) => (GROUPS.find((x) => x.roles.includes(r)) || {}).g;
  function parseSentence2(s) {
    return String(s || "").replace(/^@\w /, "").split(" | ").map((u) => {
      const m = u.match(/^([A-Z]):(.*)$/);
      if (!m) return null;
      return { r: m[1], en: m[2].replace(/=.*$/, "").replace(/#.*$/, "").replace(/\s*\/\s*/g, " ").trim() };
    }).filter((x) => x && x.en);
  }
  function createRoleTest(core2) {
    const st = createStore("core");
    let ov = null, disp = st.get("roleDisp") || "easy", stat = { ok: 0, ng: 0 }, q = null, t0 = 0, pool = null;
    const label = (g, big) => {
      const x = GROUPS.find((y) => y.g === g);
      return big === "easy" ? x.easy : x.gram;
    };
    const both = (g) => {
      const x = GROUPS.find((y) => y.g === g);
      return disp === "easy" ? `<b>${esc4(x.easy)}</b><small>${esc4(x.gram)}</small>` : `<b>${esc4(x.gram)}</b><small>${esc4(x.easy)}</small>`;
    };
    async function load() {
      if (pool) return pool;
      const B = core2.books;
      if (!B) return pool = [];
      try {
        await B.load();
        const lv = core2.level && core2.level.lv || 1;
        if (B.need) await B.need(1).catch(() => {
        });
      } catch (e) {
      }
      const out = [];
      for (const b of B.all()) {
        if (b.lv !== 1) continue;
        let s = null;
        try {
          s = b.story();
        } catch (e) {
        }
        (s && s.list || []).forEach((x) => {
          const ch = parseSentence2(x[0]);
          if (ch.length >= 3 && ch.length <= 6 && ch.every((c) => c.en.split(/\s+/).length <= 7)) out.push({ ch, ja: x[1] || "", from: b.title });
        });
      }
      return pool = out;
    }
    function close() {
      if (ov) {
        ov.remove();
        ov = null;
      }
    }
    async function open() {
      if (ov) close();
      ov = document.createElement("div");
      ov.className = "cs-ov cs-study-ov";
      ov.innerHTML = `<div class="cs-study" role="dialog" aria-label="\u5F79\u5272\u3055\u304C\u3057"><header><b>\u5F79\u5272\u3055\u304C\u3057</b><button class="cs-x" data-sw style="font-size:12px;width:auto;padding:0 8px">\u540D\u524D\u3092\u5207\u308A\u66FF\u3048</button><button class="cs-x" data-x aria-label="\u3068\u3058\u308B">\u2715</button></header><main><p class="cs-sub" style="text-align:center">\u6587\u3092\u96C6\u3081\u3066\u3044\u307E\u3059\u2026</p></main></div>`;
      core2.ui.root.appendChild(ov);
      ov.querySelector("[data-x]").onclick = () => {
        finish();
        close();
      };
      ov.addEventListener("click", (e) => {
        if (e.target === ov) {
          finish();
          close();
        }
      });
      ov.querySelector("[data-sw]").onclick = () => {
        disp = disp === "easy" ? "gram" : "easy";
        st.set("roleDisp", disp);
        if (q) show();
      };
      stat = { ok: 0, ng: 0 };
      t0 = Date.now();
      const P = await load();
      if (!ov) return;
      if (!P.length) {
        ov.querySelector("main").innerHTML = '<p class="cs-sub" style="text-align:center">\u4F7F\u3048\u308B\u6587\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u901A\u4FE1\u3092\u78BA\u304B\u3081\u3066\u3001\u3082\u3046\u4E00\u5EA6\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002</p>';
        return;
      }
      next();
    }
    function finish() {
      try {
        if (stat.ok + stat.ng) core2.events.report("role", "done", { play: "role.test", min: Math.round((Date.now() - t0) / 6e3) / 10, words: 0, finished: true });
      } catch (e) {
      }
      stat = { ok: 0, ng: 0 };
    }
    function next() {
      for (let k = 0; k < 40; k++) {
        const s = pool[Math.floor(Math.random() * pool.length)], gs = [...new Set(s.ch.map((c) => gOf(c.r)).filter(Boolean))].filter((g2) => s.ch.filter((c) => gOf(c.r) === g2).length <= 3);
        if (!gs.length) continue;
        const g = gs[Math.floor(Math.random() * gs.length)];
        q = { s, g, sel: /* @__PURE__ */ new Set(), done: false };
        return show();
      }
    }
    function show() {
      const { s, g } = q, ans = s.ch.map((c, i) => gOf(c.r) === g ? i : -1).filter((i) => i >= 0), m = ov.querySelector("main");
      m.innerHTML = `<section class="cs-panel" style="text-align:center"><p class="cs-sub">\u3053\u306E\u6587\u3067\u3001\u3053\u308C\u306B\u3042\u305F\u308B\u8A9E\u3092 ${ans.length > 1 ? "\u305C\u3093\u3076 " : ""}\u30BF\u30C3\u30D7</p>
      <div class="rl-q" style="margin:8px 0;line-height:1.25">${both(g).replace("<b>", '<b style="font-size:26px">').replace("<small>", '<br><small style="font-size:12px;color:#789">')}</div>
      <div class="rl-ch" style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:14px 0">${s.ch.map((c, i) => `<button data-i="${i}" style="padding:11px 12px;font-size:18px;border-radius:12px;border:2px solid #bcd;background:#fff;color:#123">${esc4(c.en)}</button>`).join("")}</div>
      <div data-fb></div><button class="cs-btn cs-go cs-big" data-ok>\u3053\u305F\u3048\u3042\u308F\u305B</button></section>
      <p class="cs-sub" data-stat style="text-align:center">\u305B\u3044\u304B\u3044 ${stat.ok} \u30FB \u307E\u3061\u304C\u3044 ${stat.ng}</p>`;
      const paint = () => m.querySelectorAll("[data-i]").forEach((b) => {
        const on = q.sel.has(+b.dataset.i);
        b.style.borderColor = on ? "#2d6be0" : "#bcd";
        b.style.background = on ? "#e3edff" : "#fff";
      });
      m.querySelectorAll("[data-i]").forEach((b) => b.onclick = () => {
        if (q.done) return;
        const i = +b.dataset.i;
        if (q.sel.has(i)) q.sel.delete(i);
        else q.sel.add(i);
        paint();
      });
      m.querySelector("[data-ok]").onclick = () => {
        if (q.done) return next();
        if (!q.sel.size) return core2.ui.toast("\u3048\u3089\u3093\u3067\u306D");
        q.done = true;
        const ok = ans.length === q.sel.size && ans.every((i) => q.sel.has(i));
        stat[ok ? "ok" : "ng"]++;
        m.querySelectorAll("[data-i]").forEach((b) => {
          const i = +b.dataset.i, isA = ans.includes(i), on = q.sel.has(i);
          b.style.borderColor = isA ? "#4a4" : on ? "#c55" : "#bcd";
          b.style.background = isA ? "#d8f5de" : on ? "#fde0e0" : "#fff";
        });
        m.querySelector("[data-fb]").innerHTML = `<p style="font-size:17px"><b>${ok ? "\u2B55 \u305B\u3044\u304B\u3044" : "\u2716 \u3056\u3093\u306D\u3093"}</b></p><p class="cs-sub">${esc4(s.ch.map((c) => c.en).join(" "))}<br>${esc4(s.ja)}</p>
        <p class="cs-sub">${s.ch.map((c) => {
          const x = GROUPS.find((y) => y.g === gOf(c.r));
          return x ? `${esc4(c.en)}\uFF1D${esc4(label(x.g, disp))}` : "";
        }).filter(Boolean).join(" \u30FB ")}</p>`;
        m.querySelector("[data-ok]").textContent = "\u3064\u304E\u3078";
        m.querySelector("[data-stat]").textContent = `\u305B\u3044\u304B\u3044 ${stat.ok} \u30FB \u307E\u3061\u304C\u3044 ${stat.ng}`;
      };
    }
    return { open, close, parseSentence: parseSentence2 };
  }

  // core/import.js
  var json = (v) => {
    if (typeof v !== "string") return v;
    try {
      return JSON.parse(v);
    } catch (e) {
      return null;
    }
  };
  function importOld(nb) {
    const st = createStore("core"), done = st.get("nbImport") || {};
    const run = (key4, fn) => {
      if (done[key4]) return;
      try {
        const items = fn() || [];
        if (items.length) nb.addMany(items);
        done[key4] = Date.now();
      } catch (e) {
        console.warn("import", key4, e);
      }
    };
    run("stream", () => (json(createStore("stream").get("cs-wordlists")) || []).flatMap((L) => (L.lines || []).map((l) => {
      const c = String(l).split("	");
      return { en: c[0], ja: c[1] || "", src: "stream" };
    })));
    run("eigonou", () => {
      const db = createStore("eigonou").get("db") || {};
      return (db.sets || []).flatMap((s) => [
        ...(s.items || []).filter((it) => String(it.id || "").startsWith("u") && it.en).map((it) => ({ en: it.en, ja: it.ja || "", src: "eigonou" })),
        ...(s.sentences || []).map((x) => ({ en: x.en, ja: x.ja || "", kind: "short", src: "eigonou" }))
      ]);
    });
    run("town3d", () => {
      let n = null;
      try {
        n = JSON.parse(localStorage.getItem("town:notes"));
      } catch (e) {
      }
      return (n || []).map((x) => ({ en: x.text, ja: x.meaning || "", kind: x.kind === "quote" ? "quote" : x.kind === "sentence" ? "short" : void 0, src: "town3d" }));
    });
    st.set("nbImport", done);
  }

  // core/economy.js
  var ECON = {
    coinCap: { free: 2e3, paid: Infinity },
    // 月替わりに残せる上限(有料会員は上限なし)
    paidCoinMult: 4,
    // 有料会員がもらえるコインは無料会員の4倍(課題・CM・ゲーム・3Dの町、すべて)
    daily: {
      task: 30,
      // 今日の課題=メイン課題(1日1回。必須)
      pt: { prev: 10, other: 20, goal: 20, review: 10 },
      // ほかの課題(どれも1日1回。メイン以外の3つ以上でOK)。前回の振り返り/それ以外の勉強/目標時間/今日の振り返り
      cm: { each: 10, max: 3 },
      // CM(1日3回まで)
      game: 0
      // ゲームの点数ではコインはもらえない(ランキングだけ)
    },
    slots: { free: 1, paid: 3 },
    // 共有の教材(コイン教材)を手元に置ける枠
    swap: { free: { coins: 2500, gems: 50 } },
    // 無料会員が枠を入れ替える値段(どちらかで払う)。有料会員は無料
    ai: { paidPerMonth: 3, gems: 30 },
    // AIで例文・長文を作る/登録する：有料会員は月3回、超えたらダイヤ。無料会員はダイヤのみ
    avatar: { gems: 120 },
    // 有料アバターをずっと持つ値段。有料会員は月に1回、その月のアバターを枠に入れられる
    test: { free: "week", paid: "day", extraGems: 20 },
    // 実力テスト：無料は週1回、有料は1日1回。追加はダイヤ
    unlock: { packCoins: 200, packGems: 20 },
    exc: { setGems: 1, rankGems: [30, 30, 15], openAt: 10 },
    // 英ラボの単語集:前のセットの半分(10/20語)で次が開く。ダイヤで1セット1、ランクまとめて 初級30・中級30・上級15(ずっと開いたまま)      // 単語パック(約100語)の解放
    // 家具の値段は 3Dの町の town3d/src/game/furniture.js にある(元の約5倍：小物150〜250、中300〜500、大600〜800)
    // 自宅の広げ方：コインは「1列・1行ごと」に 3,000。ダイヤなら 広げる(1列・1行 60)ことも 部屋そのものを増やす(1部屋 250)こともできる
    photo: { free: 1, max: 5, gemsPerSlot: 40 },
    // 写真アルバム：はじめ1枚。ダイヤ40で1枠ずつ、5枚まで
    house: { coinsPerLine: 3e3, coinLines: 3, gemsPerRoom: 25 },
    // 2026-11-21: 部屋を増やす 25→50→100…(倍々)。行・列はダイヤで部屋ごとに 1→2→4…(最初の部屋だけコインで3回まで)
    start: { coins: 50, gems: 0 }
    // はじめてのとき
  };
  var PLAN_NAME = { free: "\u7121\u6599\u4F1A\u54E1", paid: "\u6709\u6599\u4F1A\u54E1" };

  // core/member.js
  var pad = (n) => String(n).padStart(2, "0");
  var dayKey2 = (d = /* @__PURE__ */ new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  var monthKey = (d = /* @__PURE__ */ new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  var weekKey = (d = /* @__PURE__ */ new Date()) => {
    const t = new Date(d);
    t.setHours(0, 0, 0, 0);
    t.setDate(t.getDate() - (t.getDay() + 6) % 7);
    return dayKey2(t);
  };
  function createMember(wallet, ui) {
    const st = createStore("core"), subs = /* @__PURE__ */ new Set();
    const M = Object.assign({ plan: "free", gems: ECON.start.gems, month: monthKey(), slots: [], swaps: [], avatar: { month: "", id: "" }, owned: [], ai: { month: "", n: 0 }, day: { k: "", task: 0, cm: 0, game: 0 }, tests: [], extraTests: 0 }, st.get("member") || {});
    const save = () => {
      st.set("member", M);
      subs.forEach((f) => {
        try {
          f();
        } catch (e) {
        }
      });
    };
    const isPaid = () => M.plan === "paid";
    const cap = () => ECON.coinCap[isPaid() ? "paid" : "free"];
    function tick() {
      const mk = monthKey();
      if (M.month !== mk) {
        const c = wallet.get(), lim = cap();
        if (c > lim) {
          wallet.set(lim, "month");
          ui && ui.toast && setTimeout(() => ui.toast(`\u6708\u304C\u5909\u308F\u3063\u305F\u306E\u3067\u3001\u4E0A\u9650(${lim})\u3092\u8D85\u3048\u305F\u30B3\u30A4\u30F3 ${c - lim} \u679A\u304C\u6D88\u3048\u307E\u3057\u305F`), 800);
        }
        M.month = mk;
        if (!isPaid() && M.slots.length > ECON.slots.free) M.slots = M.slots.slice(0, ECON.slots.free);
        save();
      }
      if (M.day.k !== dayKey2()) {
        M.day = { k: dayKey2(), task: 0, cm: 0, game: 0, pt: {} };
        save();
      }
    }
    try {
      window.addEventListener("storage", (e) => {
        if (e.key !== "cs:core:member" || !e.newValue) return;
        try {
          Object.assign(M, JSON.parse(e.newValue));
          subs.forEach((f) => {
            try {
              f();
            } catch (x) {
            }
          });
        } catch (x) {
        }
      });
    } catch (e) {
    }
    tick();
    wallet.setBoost && wallet.setBoost(() => isPaid() ? ECON.paidCoinMult : 1);
    const api = {
      get plan() {
        return M.plan;
      },
      isPaid,
      coinPreview: (n) => Math.round(n * (isPaid() ? ECON.paidCoinMult : 1)),
      // 「コイン +N」と予告するときは、これを通した数(会員の倍率のあと)を出す
      coinCap: cap,
      coinCapText: () => isFinite(cap()) ? String(cap()) : "\u306A\u3057",
      setPlan(p) {
        if (!["free", "paid"].includes(p) || p === M.plan) return;
        M.plan = p;
        if (p === "free" && M.slots.length > ECON.slots.free) {
          const keep = M.slots.find((s) => s.keep) || M.slots[M.slots.length - 1];
          M.slots = [keep];
        }
        save();
      },
      // ---- ダイヤ ----
      gems: () => M.gems,
      addGems(n, why) {
        n = Math.floor(+n);
        if (!(n > 0)) return false;
        M.gems += n;
        save();
        return true;
      },
      spendGems(n, why) {
        n = Math.floor(+n);
        if (!(n > 0) || M.gems < n) return false;
        M.gems -= n;
        save();
        return true;
      },
      // ---- コインのもらい方（1日の上限つき） ----
      // kind：'task'（今日の課題）/ 'cm'（CM）/ 'game'（ゲームの点数。n は希望の枚数）/ 'once'（レッスンの初回クリアなど一度きり）
      earn(kind, n) {
        tick();
        let g = 0;
        const D = ECON.daily;
        if (kind === "task") {
          if (!M.day.task) {
            g = D.task;
            M.day.task = 1;
          }
        } else if (D.pt[kind]) {
          M.day.pt = M.day.pt || {};
          if (!M.day.pt[kind]) {
            g = D.pt[kind];
            M.day.pt[kind] = 1;
          }
        } else if (kind === "cm") {
          if (M.day.cm < D.cm.max) {
            g = D.cm.each;
            M.day.cm++;
          }
        } else if (kind === "game") {
          g = Math.max(0, Math.min(Math.floor(+n || 0), D.game - M.day.game));
          M.day.game += g;
        } else if (kind === "once") g = Math.max(0, Math.floor(+n || 0));
        if (g > 0) {
          const before = wallet.get();
          wallet.add(g, "earn:" + kind);
          g = wallet.get() - before;
          save();
        }
        return g;
      },
      today: () => ({ ...M.day, pt: { ...M.day.pt || {} }, gameLeft: ECON.daily.game - M.day.game, cmLeft: ECON.daily.cm.max - M.day.cm }),
      // ---- 共有の教材の枠 ----
      slots: () => M.slots.slice(),
      slotMax: () => ECON.slots[isPaid() ? "paid" : "free"],
      hasSlot: (id) => M.slots.some((s) => s.id === id),
      // 枠に入れる。空きがなければ out（外すもの）を指定。無料会員の入れ替えはコインかダイヤ（pay:'coins'|'gems'）
      slotIn(item, { out, pay } = {}) {
        tick();
        if (api.hasSlot(item.id)) return { ok: true };
        const max = api.slotMax(), full = M.slots.length >= max;
        if (full && !out) return { ok: false, why: "full" };
        if (full && !isPaid()) {
          const price = ECON.swap.free;
          if (pay === "gems") {
            if (!api.spendGems(price.gems)) return { ok: false, why: "gems" };
          } else {
            if (!wallet.spend(price.coins, "buy:swap")) return { ok: false, why: "coins" };
          }
          M.swaps.push({ at: Date.now(), pay: pay || "coins" });
        }
        if (full) M.slots = M.slots.filter((s) => s.id !== out);
        M.slots.push({ id: item.id, title: item.title || "", kind: item.kind || "long", at: Date.now() });
        save();
        return { ok: true };
      },
      slotKeep(id) {
        M.slots.forEach((s) => s.keep = s.id === id);
        save();
      },
      slotOut(id) {
        M.slots = M.slots.filter((s) => s.id !== id);
        save();
      },
      // 外すだけ(有料会員の入れ替え用)。無料会員は入れ替えでしか外さない
      // ---- ダイヤで買って、ずっと持つもの（ダイヤ教材・有料アバター） ----
      owns: (id) => M.owned.includes(id),
      buy(id, gems) {
        if (M.owned.includes(id)) return true;
        if (!api.spendGems(gems)) return false;
        M.owned.push(id);
        save();
        return true;
      },
      // ---- 有料アバターの枠：有料会員は月に1回、その月のアバターに変えられる ----
      avatarSlot: () => ({ ...M.avatar, canChange: isPaid() && M.avatar.month !== monthKey() }),
      setMonthlyAvatar(id) {
        if (!isPaid() || M.avatar.month === monthKey()) return false;
        M.avatar = { month: monthKey(), id };
        save();
        return true;
      },
      // ---- AI（例文・長文を作る、AIでの登録） ----
      aiLeft: () => isPaid() ? Math.max(0, ECON.ai.paidPerMonth - (M.ai.month === monthKey() ? M.ai.n : 0)) : 0,
      useAI(pay) {
        if (api.aiLeft() > 0) {
          if (M.ai.month !== monthKey()) M.ai = { month: monthKey(), n: 0 };
          M.ai.n++;
          save();
          return true;
        }
        return pay === "gems" && api.spendGems(ECON.ai.gems);
      },
      // ---- 実力テスト：無料は週1回、有料は1日1回。足りなければダイヤで追加 ----
      canTest() {
        const k = isPaid() ? dayKey2() : weekKey();
        return !M.tests.some((t) => t.k === k) || M.extraTests > 0;
      },
      nextTest() {
        return isPaid() ? "\u660E\u65E5" : "\u6765\u9031\u306E\u6708\u66DC";
      },
      useTest() {
        const k = isPaid() ? dayKey2() : weekKey();
        if (M.tests.some((t) => t.k === k)) {
          if (M.extraTests > 0) M.extraTests--;
          else return false;
        }
        M.tests.push({ k, at: Date.now() });
        if (M.tests.length > 400) M.tests = M.tests.slice(-400);
        save();
        return true;
      },
      buyTest() {
        if (!api.spendGems(ECON.test.extraGems)) return false;
        M.extraTests++;
        save();
        return true;
      },
      // 運営画面のテスト用：月替わりを試す
      _forceMonth(m) {
        M.month = m;
        save();
        tick();
      },
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      },
      keys: { dayKey: dayKey2, monthKey, weekKey }
    };
    return api;
  }

  // core/cloud.js
  var CLOUD_RULES = { VOTE_DAYS: 14, SHELF_TOP: 5, RATE_MIN: 20, VOTES_PER_WEEK: 5, IDLE_DAYS: 90, THANKS_GEMS: 10 };
  var DAY2 = 864e5;
  function createCloud(member) {
    const st = createStore("cloud"), subs = /* @__PURE__ */ new Set();
    const D = Object.assign({ items: [], votes: {}, rated: {}, reports: [] }, st.get("db") || {});
    const save = () => {
      st.set("db", D);
      subs.forEach((f) => {
        try {
          f();
        } catch (e) {
        }
      });
    };
    const find = (id) => D.items.find((x) => x.id === id);
    const pub = (x) => x && { id: x.id, title: x.title, author: x.author, level: x.level, kind: x.kind, state: x.state, at: x.at, votes: x.votes, good: x.good, bad: x.bad, uses: x.uses, lastUse: x.lastUse, story: x.story, pick: !!x.pick, note: x.note || "" };
    const weekKey2 = () => member.keys.weekKey();
    function settle() {
      const now = Date.now(), due = D.items.filter((x) => x.state === "new" && now - x.at > CLOUD_RULES.VOTE_DAYS * DAY2);
      if (!due.length) return;
      due.sort((a, b) => b.votes - a.votes).forEach((x, i) => {
        x.state = i < CLOUD_RULES.SHELF_TOP && x.votes > 0 ? "shelf" : "passed";
        x.decided = now;
      });
      save();
    }
    return {
      RULES: CLOUD_RULES,
      // ---- 利用者 ----
      share({ title, story, level, author, kind = "long" }) {
        if (!member.isPaid()) return { ok: false, why: "paid" };
        if (!title || !story || !(story.list || []).length) return { ok: false, why: "empty" };
        const x = { id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: String(title).slice(0, 60), story, level: level || 0, author: author || "\u3060\u308C\u304B", kind, state: "new", at: Date.now(), votes: 0, good: 0, bad: 0, uses: 0, lastUse: 0 };
        D.items.unshift(x);
        save();
        return { ok: true, id: x.id };
      },
      listNew() {
        settle();
        return D.items.filter((x) => x.state === "new").map(pub);
      },
      listShelf() {
        settle();
        return D.items.filter((x) => x.state === "shelf").map(pub);
      },
      get: (id) => pub(find(id)),
      votesLeft() {
        const k = weekKey2();
        return CLOUD_RULES.VOTES_PER_WEEK - Object.values(D.votes).filter((v) => v === k).length;
      },
      voted: (id) => !!D.votes[id],
      vote(id) {
        const x = find(id);
        if (!x || x.state !== "new" || D.votes[id]) return false;
        if (this.votesLeft() <= 0) return false;
        D.votes[id] = weekKey2();
        x.votes++;
        save();
        return true;
      },
      used(id) {
        const x = find(id);
        if (!x) return;
        x.uses++;
        x.lastUse = Date.now();
        save();
      },
      canRate: (id) => !D.rated[id],
      rate(id, good) {
        const x = find(id);
        if (!x || D.rated[id]) return false;
        D.rated[id] = 1;
        good ? x.good++ : x.bad++;
        save();
        return true;
      },
      report(id, why) {
        D.reports.push({ id, why: String(why || "").slice(0, 200), at: Date.now() });
        save();
      },
      // ---- 運営 ----
      all() {
        settle();
        return D.items.map(pub);
      },
      reports: () => D.reports.slice(),
      setState(id, state, note) {
        const x = find(id);
        if (!x) return;
        if (state === "shelf" && !x.pick) {
          x.pick = true;
        }
        x.state = state;
        x.note = note || x.note || "";
        x.decided = Date.now();
        save();
      },
      remove(id) {
        D.items = D.items.filter((x) => x.id !== id);
        D.reports = D.reports.filter((r) => r.id !== id);
        save();
      },
      // 権利侵害など：全員から消す
      // 見直しの候補：棚にあって、使われていない or 満足度が低い
      reviewList() {
        const now = Date.now();
        return D.items.filter((x) => x.state === "shelf").map((x) => {
          const rated = x.good + x.bad, low = rated >= CLOUD_RULES.RATE_MIN && x.good / rated < 0.5, idle = now - Math.max(x.lastUse, x.decided || x.at) > CLOUD_RULES.IDLE_DAYS * DAY2;
          return low || idle ? { ...pub(x), why: low ? `\u6E80\u8DB3\u5EA6\u304C\u4F4E\u3044(\u3088\u304B\u3063\u305F ${x.good}/${rated})` : `${CLOUD_RULES.IDLE_DAYS}\u65E5\u4F7F\u308F\u308C\u3066\u3044\u306A\u3044` } : null;
        }).filter(Boolean);
      },
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      }
    };
  }

  // core/ai.js
  var KEY = "town:ai";
  var MODELS = { gemini: "gemini-flash-lite-latest", openai: "gpt-4o-mini", claude: "claude-haiku-5-5" };
  function createAI() {
    const load = () => {
      try {
        return Object.assign({ provider: "gemini", key: "", model: "" }, JSON.parse(localStorage.getItem(KEY)) || {});
      } catch (e) {
        return { provider: "gemini", key: "", model: "" };
      }
    };
    const save = (s) => {
      try {
        localStorage.setItem(KEY, JSON.stringify(s));
      } catch (e) {
      }
    };
    async function ask(system, user, maxTokens = 600) {
      const s = load(), key4 = String(s.key || "").trim();
      if (!key4) throw new Error("AI\u306E\u30AD\u30FC\u304C\u5165\u3063\u3066\u3044\u307E\u305B\u3093(\u8A2D\u5B9A\u304B\u3089\u5165\u308C\u3089\u308C\u307E\u3059)");
      const p = MODELS[s.provider] ? s.provider : "gemini", model = s.model || MODELS[p];
      let url, headers = { "content-type": "application/json" }, body, pick2;
      if (p === "gemini") {
        url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        headers["x-goog-api-key"] = key4;
        body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { maxOutputTokens: maxTokens, temperature: 0.7 } };
        pick2 = (j) => (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("");
      } else if (p === "openai") {
        url = "https://api.openai.com/v1/chat/completions";
        headers.authorization = "Bearer " + key4;
        body = { model, max_completion_tokens: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content: user }] };
        pick2 = (j) => j.choices?.[0]?.message?.content || "";
      } else {
        url = "https://api.anthropic.com/v1/messages";
        headers["x-api-key"] = key4;
        headers["anthropic-version"] = "2023-06-01";
        headers["anthropic-dangerous-direct-browser-access"] = "true";
        body = { model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] };
        pick2 = (j) => (j.content || []).map((x) => x.text || "").join("");
      }
      let res;
      try {
        res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), referrerPolicy: "no-referrer", credentials: "omit" });
      } catch (e) {
        throw new Error("\u901A\u4FE1\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F");
      }
      if (!res.ok) throw new Error(res.status === 429 ? "\u4F7F\u3044\u3059\u304E\u304B\u3001\u7121\u6599\u67A0\u306E\u4E0A\u9650\u307F\u305F\u3044\u3002\u5C11\u3057\u5F85\u3063\u3066\u306D" : res.status >= 500 ? "AI\u306E\u4F1A\u793E\u5074\u304C\u6DF7\u307F\u5408\u3063\u3066\u3044\u307E\u3059" : "\u30AD\u30FC\u304C\u4F7F\u3048\u306A\u3044\u307F\u305F\u3044(" + res.status + ")");
      return String(pick2(await res.json()) || "").trim();
    }
    async function askJSON(system, user, maxTokens) {
      const t = await ask(system + "\n\u51FA\u529B\u306FJSON\u3060\u3051\u3002\u524D\u5F8C\u306B\u8AAC\u660E\u3092\u66F8\u304B\u306A\u3044\u3002", user, maxTokens);
      const m = t.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
      if (!m) throw new Error("AI\u306E\u8FD4\u4E8B\u3092\u8AAD\u3081\u307E\u305B\u3093\u3067\u3057\u305F");
      return JSON.parse(m[0]);
    }
    return {
      get ready() {
        return !!String(load().key || "").trim();
      },
      get state() {
        const s = load();
        return { provider: s.provider, hasKey: !!s.key };
      },
      configure({ provider, key: key4 }) {
        const s = load();
        if (provider && MODELS[provider]) s.provider = provider;
        if (key4 !== void 0) s.key = String(key4).trim();
        save(s);
      },
      ask,
      askJSON,
      // 自然な文か：{ok:'o'|'t'|'x', fix:'直した文', why:'理由(日本語)'}
      check(en, word) {
        return askJSON(
          "\u3042\u306A\u305F\u306F\u82F1\u8A9E\u306E\u5148\u751F\u3002\u5B66\u7FD2\u8005\u304C\u66F8\u3044\u305F\u82F1\u6587\u304C\u81EA\u7136\u304B\u3069\u3046\u304B\u3092\u5224\u5B9A\u3059\u308B\u3002o=\u81EA\u7136\u3001t=\u901A\u3058\u308B\u304C\u4E0D\u81EA\u7136\u3001x=\u307E\u3061\u304C\u3044\u3002fix \u306F\u81EA\u7136\u306A\u82F1\u6587(o \u306A\u3089\u540C\u3058\u6587)\u3002why \u306F\u65E5\u672C\u8A9E\u306740\u5B57\u4EE5\u5185\u3002",
          `\u82F1\u6587:${en}${word ? `
\u4F7F\u3044\u305F\u3044\u8A00\u8449:${word}` : ""}
{"ok":"o|t|x","fix":"...","why":"..."}`,
          300
        );
      },
      // 例文3つと短い長文：{examples:[{en,ja}], passage:[{en,ja}]}
      examples(word, levelName) {
        return askJSON(
          "\u82F1\u8A9E\u5B66\u7FD2\u30A2\u30D7\u30EA\u306E\u6559\u6750\u3092\u4F5C\u308B\u3002\u4E2D\u9AD8\u751F\u5411\u3051\u3002\u81EA\u7136\u3067\u3001\u307E\u3061\u304C\u3044\u306E\u306A\u3044\u82F1\u8A9E\u3002\u65E5\u672C\u8A9E\u8A33\u306F\u3084\u3055\u3057\u3044\u81EA\u7136\u306A\u65E5\u672C\u8A9E\u3002",
          `\u300C${word}\u300D\u3092\u4F7F\u3063\u305F\u4F8B\u6587\u30923\u3064\u3068\u3001\u300C${word}\u300D\u3092\u4F7F\u3063\u305F3\u301C5\u6587\u306E\u77ED\u3044\u304A\u8A71\u3092\u4F5C\u308B\u3002\u30EC\u30D9\u30EB:${levelName || "\u4E2D\u7D1A"}\u3002
{"examples":[{"en":"","ja":""}],"passage":[{"en":"","ja":""}]}`,
          900
        );
      }
    };
  }

  // core/today.js
  var esc5 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function createToday(core2) {
    const st = createStore("core");
    const pref = () => Object.assign({ want: "read", time: 15, mood: "any" }, st.get("todayPref") || {});
    let hasGame = () => true;
    const usable = (p) => p.go.to === "3d" ? !!core2.to3D : p.go.to === "note" ? !!core2.study : p.go.to === "test" ? !!core2.level && hasGame("stream") : p.go.to === "role" ? !!core2.roletest && !!core2.books : !!core2.openGame && hasGame(p.go.game);
    function go(p) {
      if (!p) return;
      if (p.go.to === "3d") core2.to3D();
      else if (p.go.to === "test") core2.level.test();
      else if (p.go.to === "role") core2.roletest.open();
      else if (p.go.to === "note") core2.study.open({ play: core2.openGame, has: hasGame, tab: "note", kind: p.go.kind || "word", mark: p.go.kind ? "" : "miss" });
      else core2.openGame(p.go.game, p.go.opts || {});
    }
    function pick2({ want, time, mood }) {
      const done = core2.record.today().plays || {}, weak = core2.level && core2.level.weak && core2.level.weak() || "";
      let list = PLAYS.filter((p) => usable(p) && p.want === want && p.time.includes(time));
      if (!list.length) list = PLAYS.filter((p) => usable(p) && p.want === want);
      const score = (p) => (mood === "any" ? Math.random() * 2 : p.mood === mood ? 3 : p.mood === "both" || p.mood === "any" ? 2 : 0) + (done[p.id] ? -1 : 0) + (weak === p.want ? 0.5 : 0) + Math.random() * 0.3;
      return list.map((p) => [score(p), p]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    }
    function open(o = {}) {
      if (o.has) hasGame = o.has;
      const P = pref(), last = core2.record.last(), wk = core2.books ? core2.books.weekly() : [], taskDone = core2.member.today().task;
      const sel = (k, list, cur) => `<nav class="cs-chips" data-k="${k}">${list.map((x) => `<button data-v="${x.k}" class="${String(x.k) === String(cur) ? "on" : ""}">${x.n}</button>`).join("")}</nav>`;
      const rec = pick2(P), main = rec[0], more = rec.slice(1, 3);
      core2.ui.sheet(`<h3>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</h3>
      ${last && core2.openGame && hasGame(last.game) ? `<button class="cs-btn cs-resume" data-resume>\u3064\u3065\u304D\u304B\u3089:${esc5(last.label || (playOf(last.play) || {}).n || "")}</button>` : ""}
      ${wk.length ? `<button class="cs-btn ${taskDone ? "" : "cs-go"}" data-task>\u4ECA\u65E5\u306E\u8AB2\u984C:\u8AB2\u984C\u56F3\u66F8\u30921\u518A${taskDone ? "(\u4ECA\u65E5\u306F\u30AF\u30EA\u30A2\u6E08\u307F)" : `(\u30B3\u30A4\u30F3 +${core2.member.coinPreview(core2.econ.daily.task)})`}<small>${wk.map((b) => esc5(b.title)).join(" \u30FB ")}</small></button>` : ""}
      <p class="cs-note">\u3057\u305F\u3044\u3053\u3068</p>${sel("want", WANTS, P.want)}
      <p class="cs-note">\u6642\u9593\u3068\u6C17\u5206</p>${sel("time", TIMES, P.time)}${sel("mood", MOODS, P.mood)}
      ${main ? `<button class="cs-btn cs-go cs-big" data-p="${main.id}">${esc5(main.n)}<small>\u304A\u3059\u3059\u3081</small></button>` : '<p class="cs-note">\u3053\u306E\u7D44\u307F\u5408\u308F\u305B\u306E\u904A\u3073\u306F\u3001\u3053\u306E\u30A2\u30D7\u30EA\u306B\u306F\u3042\u308A\u307E\u305B\u3093\u3002</p>'}
      ${more.map((p) => `<button class="cs-btn" data-p="${p.id}">${esc5(p.n)}</button>`).join("")}`, (ov, close) => {
        ov.querySelectorAll("[data-k] button").forEach((b) => b.onclick = () => {
          const k = b.parentNode.dataset.k, v = b.dataset.v;
          const n = pref();
          n[k] = k === "time" ? +v : v;
          st.set("todayPref", n);
          close();
          open(o);
        });
        ov.querySelectorAll("[data-p]").forEach((b) => b.onclick = () => {
          close();
          go(playOf(b.dataset.p));
        });
        const r = ov.querySelector("[data-resume]");
        if (r) r.onclick = () => {
          close();
          core2.openGame(last.game, last.opts);
        };
        const t = ov.querySelector("[data-task]");
        if (t) t.onclick = () => {
          close();
          core2.openGame("library", { tab: "weekly" });
        };
      });
    }
    let band = null, hideT = 0;
    core2.events.on((game, name, d = {}) => {
      if (name !== "done") return;
      const p = playOf(d.play), coins0 = core2.wallet.get();
      setTimeout(() => {
        const got = core2.wallet.get() - coins0, next = p ? pick2({ want: p.want, time: 15, mood: "any" }).find((x) => x.id !== p.id) : null;
        if (band) band.remove();
        clearTimeout(hideT);
        band = document.createElement("div");
        band.className = "cs-band";
        band.innerHTML = `<span>\u8A18\u9332\u306B\u8DB3\u3057\u307E\u3057\u305F${d.min ? `(${Math.max(1, Math.round(d.min))}\u5206)` : ""}${got > 0 ? ` \u30FB \u30B3\u30A4\u30F3 +${got}` : ""}</span>
        <div><button data-n>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</button><button data-x aria-label="\u3068\u3058\u308B">\u2715</button></div>`;
        core2.ui.root.appendChild(band);
        band.querySelector("[data-x]").onclick = () => band.remove();
        const nb = band.querySelector("[data-n]");
        if (nb) nb.onclick = () => {
          band.remove();
          core2.host.close();
          core2.mission.open();
        };
        hideT = setTimeout(() => band && band.remove(), 9e3);
      }, 300);
    });
    return { open: (o) => core2.mission.open(o), go, pick: pick2 };
  }

  // core/dict/excfmt.js
  var AB = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&()*+,-./:;<=>?@[]^_{}";
  var KIND = { t: "things", v: "verbs", p: "people", s: "states", l: "places", w: "times", m: "manners", f: "leads" };
  var KEY2 = { a: "past", b: "pp", c: "s3", d: "tail", e: "e", f: "fr", g: "g", h: "idh", i: "idm", j: "jt", k: "part", l: "lk", m: "more", n: "np", o: "jtopic", p: "pl", q: "nq", r: "sni", s: "stative", t: "ts", u: "to", v: "vt", w: "jat", x: "jn", y: "pic", z: "act", A: "jaAdj", B: "sep", C: "clj", D: "vcj", E: "motion", F: "weather", G: "caus", H: "causJa", I: "cl", J: "dt", K: "loc", L: "jf", M: "idj", N: "id" };
  var NUM = /* @__PURE__ */ new Set(["idm", "more", "np", "jtopic", "pl", "nq", "sni", "stative", "jaAdj", "sep", "motion", "weather", "loc", "jf"]);
  var CKEY = { s: "subj", o: "obj", i: "iobj", h: "thing", w: "with", n: "than", p: "place", t: "time", m: "manner", a: "padv", l: "lead", T: "tense", M: "modal", P: "poss", A: "aord", L: "link", N: "neg", F: "freq", Y: "type", S: "subs" };
  var REF = /* @__PURE__ */ new Set(["subj", "obj", "iobj", "thing", "with", "than", "place", "time", "manner", "padv", "lead"]);
  var IRR = Object.fromEntries("arise,arose,arisen be,was,been beat,beat,beaten become,became,become beg,begged begin,began,begun bend,bent bet,bet bid,bid bind,bound bite,bit,bitten bleed,bled blow,blew,blown blur,blurred bob,bobbed break,broke,broken breed,bred bring,brought broadcast,broadcast build,built bust,bust buy,bought cast,cast catch,caught chat,chatted choose,chose,chosen chop,chopped clap,clapped clog,clogged come,came,come control,controlled,controled cop,copped cost,cost creep,crept cut,cut deal,dealt defer,deferred dig,dug dip,dipped do,did,done drag,dragged draw,drew,drawn drink,drank,drunk drip,dripped drive,drove,driven drop,dropped dwell,dwelt eat,ate,eaten excel,excelled fall,fell,fallen feed,fed feel,felt fight,fought find,found fit,fit flap,flapped flee,fled fling,flung flip,flipped flop,flopped fly,flew,flown forbid,forbade,forbidden forget,forgot,forgotten forgive,forgave,forgiven freeze,froze,frozen fret,fretted gag,gagged get,got,gotten give,gave,given go,went,gone grab,grabbed grind,ground grow,grew,grown hang,hung have,had hear,heard hide,hid,hidden hit,hit hold,held hop,hopped hum,hummed hurt,hurt infer,inferred,infered jog,jogged keep,kept kneel,knelt knit,knitted know,knew,known lag,lagged lay,laid lead,led leave,left lend,lent let,let lie,lay,lain light,lit lose,lost make,made mean,meant meet,met nag,nagged nip,nipped nod,nodded offset,offset omit,omitted,omited overcome,overcame,overcome overlap,overlapped overrun,overran,overrun pat,patted pay,paid plan,planned plug,plugged pop,popped prefer,preferred put,put quit,quit read,read refer,referred regret,regretted repel,repelled,repeled ride,rode,ridden ring,rang,rung rip,ripped rise,rose,risen rub,rubbed run,ran,run say,said scan,scanned scrub,scrubbed see,saw,seen seek,sought sell,sold send,sent set,set sew,sewed,sewn shake,shook,shaken shed,shed shine,shone shoot,shot show,showed,shown shrink,shrank,shrunk shut,shut sing,sang,sung sink,sank,sunk sit,sat skid,skidded skim,skimmed skip,skipped slam,slammed slap,slapped sleep,slept slide,slid sling,slung slip,slipped snap,snapped speak,spoke,spoken spend,spent spin,spun spit,spat split,split spread,spread stab,stabbed stand,stood steal,stole,stolen stem,stemmed step,stepped stick,stuck sting,stung stir,stirred stop,stopped strike,struck strip,stripped strive,strove,striven submit,submitted,submited sum,summed sweep,swept swim,swam,swum swing,swung take,took,taken tap,tapped teach,taught tear,tore,torn tell,told think,thought throb,throbbed throw,threw,thrown thrust,thrust tread,trod,trodden trim,trimmed tug,tugged understand,understood undertake,undertook,undertaken undo,undid,undone wake,woke,woken wear,wore,worn weave,wove,woven weep,wept win,won withdraw,withdrew,withdrawn wrap,wrapped write,wrote,written zip,zipped".split(" ").map((x) => {
    const [w, a, b] = x.split(",");
    return [w, [a, b || a]];
  }));
  var s3 = (w) => w === "have" ? "has" : /(s|x|z|ch|sh|o)$/.test(w) ? w + "es" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : w + "s";
  var ed = (w) => /e$/.test(w) ? w + "d" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ied" : w + "ed";
  var jt = (ja) => /する$/.test(ja) ? "s" : /ある$/.test(ja) ? "aru" : /[えけげせてねべめれいきぎじちにひびみり]る$/.test(ja) ? "i" : "g";
  function base(kind, en, ja, fr = "tr") {
    if (kind === "things") return { e: "\u{1F4E6}", t: ["thing"], pl: 0 };
    if (kind === "people") return { e: "\u{1F9D1}", p: 3, pl: 0, animal: 0 };
    if (kind === "verbs") {
      const r = IRR[en];
      return { e: "\u2728", tail: null, past: r ? r[0] : ed(en), pp: r ? r[1] : ed(en), fr, t: fr === "intr" ? null : ["thing"], jt: jt(ja), an: "bob" };
    }
    if (kind === "states") return { e: "\u{1F4AB}", jt: "na", vt: "g", more: en.length > 7 || /(ful|ous|ive|ed|ing)$/.test(en) ? 1 : 0 };
    if (kind === "places") return { e: "\u{1F4CD}", to: en.replace(/^(in|at|on|by|near|inside) /, "to "), jat: ja.replace(/で$/, "\u3078"), jn: ja.replace(/[でにへ]$/, "") };
    if (kind === "times") return { e: "\u{1F552}", ts: ["past", "pres", "fut"] };
    if (kind === "leads") return { e: "\u{1F4AC}", g: "link" };
    return { e: "\u2728" };
  }
  var pick = (s, from) => s[0] === "~" ? from.substr(AB.indexOf(s[1]), AB.indexOf(s[2])) : s;
  var ids = (head, no) => /^h/.test(no) ? (i) => no + "_" + i : (i) => "x" + (+no + i) + "_" + head.replace(/[^a-z0-9]/gi, "").slice(0, 12);
  function unpack(head, [en, ja, no, parts, c, v]) {
    const id = ids(head, no), w = parts ? parts.split("\n").map((line, i) => {
      const [a, b, ...opt] = line.split("|"), kind = KIND[a[0]], E = pick(a.slice(1), en), J = pick(b, ja), o = {};
      for (const x of opt) {
        if (x === "O") {
          o.cl = 1;
          continue;
        }
        const k = KEY2[x[0]], y = x.slice(1);
        o[k] = k === "ts" ? y.split(",") : NUM.has(k) ? y === "" ? 1 : +y : k === "s3" && !y ? s3(E) : k === "idh" && !y ? head : y;
      }
      return Object.assign({ kind, id: id(i), en: E, ja: J }, base(kind, E, J, o.fr), o);
    }) : [];
    const ref = (i) => (w[i].kind === "people" ? "p:" : w[i].kind === "things" ? "t:" : "") + w[i].id;
    const frame = (z) => {
      const o = {};
      for (const k in z) {
        if (k === "v" || k === "a_") o.pred = { k: k === "v" ? "v" : "s", id: typeof z[k] === "number" ? w[z[k]].id : z[k] };
        else {
          const n = CKEY[k] || k, x = z[k];
          o[n] = REF.has(n) && typeof x === "number" ? ref(x) : n === "subs" ? Object.fromEntries(Object.entries(x).map(([s, y]) => [s, y && y.c ? { ...y, c: frame(y.c) } : y])) : x;
        }
      }
      if (o.obj && o.useObj === void 0) o.useObj = true;
      return o;
    };
    const r = { en, ja, w, c: frame(c) };
    if (v) {
      const [s, t, nq] = v.split("/");
      r.v = { ...s && { s: s.split("").map((x) => "p:" + { i: "i", y: "you", h: "he", s: "she", w: "we", t: "they" }[x]) }, ...t && { t: t.split("").map((x) => ({ n: "pres", p: "past", f: "fut", g: "prog", k: "perf" })[x]) }, .../n/.test(nq) && { n: 1 }, .../q/.test(nq) && { q: 1 } };
    }
    return r;
  }

  // core/useit.js
  var esc6 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var plainEn = (s) => String(s || "").replace(/^@\w /, "").split(" | ").map((u) => u.replace(/^[A-Z]:/, "").replace(/=.*$/, "").replace(/#.*$/, "")).join(" ").replace(/\s+/g, " ").trim();
  var wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function createUseit(core2) {
    let exP = null;
    const exReady = () => exP || (exP = loadScript(core2.base + "core/dict/ex.js").catch(() => {
      exP = null;
    }));
    let sentP = null;
    const sentReady = () => sentP || (sentP = loadScript(core2.base + "core/dict/sent.js").catch(() => {
      sentP = null;
    }));
    const excP = {};
    const excOf = async (w) => {
      const k = / |^bullshit$/.test(w) ? "ph" : /^[a-z]/.test(w) ? w[0] : "_";
      if (!excP[k]) excP[k] = loadScript(core2.base + "core/dict/exc/" + k + ".js").catch(() => {
        delete excP[k];
      });
      await excP[k];
      const x = (window.__csExcZ || {})[w];
      return x ? unpack(w, x) : null;
    };
    let entries;
    async function examples() {
      if (entries) return entries;
      await exReady();
      if (!window.__csEx) return /* @__PURE__ */ new Map();
      if (!entries) {
        entries = /* @__PURE__ */ new Map();
        for (const line of window.__csEx.split("\n")) {
          const [word, , en, ja] = line.split("	");
          if (!word || !en) continue;
          const key4 = word.toLowerCase();
          if (!entries.has(key4)) entries.set(key4, []);
          entries.get(key4).push({ en, ja, from: "\u4F8B\u6587\u96C6" });
        }
      }
      return entries;
    }
    async function find(en, quick = false) {
      const w = String(en).trim().toLowerCase(), esc22 = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), ws = w.split(/\s+/), stem = ws[0].replace(/e$/, ""), re = ws.length > 1 ? new RegExp("\\b" + esc22(stem) + "(e|es|ed|d|ing|s)?\\s+" + ws.slice(1).map(esc22).join("\\s+") + "\\b", "i") : new RegExp("\\b" + esc22(w) + "(s|es|ed|d|ing)?\\b", "i");
      const hit = (t) => re.test(t);
      const out = [], first = [], seen = /* @__PURE__ */ new Set(), push = (e, j, from) => {
        const k = e.toLowerCase();
        if (!seen.has(k) && hit(e)) {
          seen.add(k);
          out.push({ en: e, ja: j || "", from });
        }
      };
      try {
        const x = await excOf(w);
        if (x) {
          seen.add(x.en.toLowerCase());
          first.push({ en: x.en, ja: x.ja, from: "\u82F1\u30E9\u30DC", exc: x });
        }
      } catch (e) {
      }
      for (const row2 of (await examples()).get(w) || []) {
        const key4 = row2.en.toLowerCase();
        if (!seen.has(key4)) {
          seen.add(key4);
          first.push(row2);
        }
      }
      if (quick && first.length) return first.slice(0, 8);
      if (core2.books) {
        await core2.books.load();
        if (core2.books.need) await Promise.all([1, 2, 3].map((l) => Promise.resolve(core2.books.need(l)).catch(() => {
        })));
        for (const b of core2.books.all()) {
          let s = null;
          try {
            s = b.story();
          } catch (e) {
          }
          (s && s.list || []).forEach((x) => push(plainEn(x[0]), x[1], b.title));
        }
      }
      core2.notebook.list({ kind: "short" }).forEach((x) => push(x.en, x.ja, "\u52C9\u5F37\u30CE\u30FC\u30C8"));
      try {
        await sentReady();
        (window.__csSent || "").split("\n").forEach((l) => {
          const t = l.indexOf("	");
          if (t > 0) push(l.slice(0, t), l.slice(t + 1), "TOEIC\u4F8B\u6587");
        });
      } catch (e) {
      }
      out.sort((a, b) => Math.abs(a.en.length - 60) - Math.abs(b.en.length - 60));
      return first.concat(out).slice(0, 8);
    }
    const BRK = /^(to|in|on|at|with|for|from|of|about|by|into|over|under|after|before|because|when|while|if|that|which|who|and|but|or|so|than|as|until|since|during|through|around|near)$/i;
    const chunksOf = (en) => {
      const ws = String(en).trim().split(/\s+/).filter(Boolean), out = [];
      let cur = [];
      ws.forEach((w, i) => {
        if (cur.length >= 2 && (BRK.test(w.replace(/[^\w']/g, "")) || /[,;:]$/.test(ws[i - 1]))) {
          out.push(cur);
          cur = [];
        }
        cur.push(w);
      });
      if (cur.length) out.push(cur);
      for (let i = out.length - 1; i > 0; i--) if (out[i].length === 1) {
        out[i - 1].push(...out[i]);
        out.splice(i, 1);
      }
      if (out.length > 1 && out[0].length === 1) {
        out[1].unshift(...out[0]);
        out.shift();
      }
      return out;
    };
    let mimicRun = null;
    async function mimic(en, btn) {
      if (mimicRun && mimicRun.btn === btn) return;
      if (mimicRun) mimicRun.stop();
      const sp = core2.speech, li = btn && btn.closest("li"), b = li && li.querySelector("b"), plain = b && b.textContent;
      const parts = chunksOf(en), run = { btn, dead: false, stop() {
        this.dead = true;
        this.cancel?.();
        try {
          sp.stop();
        } catch (e) {
        }
      } };
      mimicRun = run;
      if (btn) {
        btn.classList.add("cs-busy");
        btn.setAttribute("aria-pressed", "true");
      }
      const mark = (k) => {
        if (!b) return;
        b.innerHTML = parts.map((c, j) => j === k ? '<mark class="cs-mimnow">' + esc6(c.join(" ")) + "</mark>" : esc6(c.join(" "))).join(" ");
      };
      try {
        for (let k = 0; k < parts.length && !run.dead && (!b || b.isConnected); k++) {
          const text = parts[k].join(" ");
          mark(k);
          const error = await new Promise((resolve) => {
            run.cancel = () => resolve("canceled");
            sp.speak(text, { practice: true, rate: 0.85, onend: () => resolve(""), onerror: resolve });
          });
          run.cancel = null;
          if (error) {
            if (!run.dead) {
              const msg = "\u82F1\u8A9E\u3092\u518D\u751F\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u7AEF\u672B\u306E\u82F1\u8A9E\u306E\u8AAD\u307F\u4E0A\u3052\u97F3\u58F0\u3092\u78BA\u8A8D\u3057\u3066\u3001\u3082\u3046\u4E00\u5EA6\u62BC\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
              const step = btn?.closest(".cs-sheet")?.querySelector("[data-step]");
              if (step) step.textContent = msg;
              else core2.ui.toast(msg);
            }
            return false;
          }
          if (!run.dead) await wait(500 + parts[k].length * 450);
        }
      } finally {
        if (b && plain != null) b.textContent = plain;
        if (btn) {
          btn.classList.remove("cs-busy");
          btn.removeAttribute("aria-pressed");
        }
        if (mimicRun === run) mimicRun = null;
      }
      return !run.dead;
    }
    function open(x0, finishLesson) {
      const lesson = typeof finishLesson === "function";
      let completed = false, stopReading;
      const x = Object.assign({ en: "", ja: "" }, x0 || {});
      const ai = core2.ai, M = core2.member, aiPrice = M.isPaid() && M.aiLeft() > 0 ? `\u4ECA\u6708\u3042\u3068${M.aiLeft()}\u56DE` : `\u30C0\u30A4\u30E4 ${ECON.ai.gems}`;
      const sent = (s, i) => `<li><b>${esc6(s.en)}</b><span>${esc6(s.ja)}</span><small>${esc6(s.from || "")}</small><div class="cs-nb-a"><button data-say="${i}">\u{1F50A}</button><button data-mim="${i}">\u805E\u3044\u3066\u307E\u306D\u308B</button><button data-add="${i}">\u30CE\u30FC\u30C8\u306B\u5165\u308C\u308B</button></div></li>`;
      let found = [];
      core2.ui.sheet(`<h3>\u2728 \u4F7F\u3063\u3066\u307F\u308B</h3>
      ${lesson ? "<b>\u597D\u304D\u306A\u82F1\u5358\u8A9E\u3092\u5165\u529B\u3057\u3066\u3001\u5019\u88DC\u3092\u9078\u3076\u304B\u300C\u4F8B\u6587\u3092\u63A2\u3059\u300D\u3092\u62BC\u305D\u3046\uFF01</b>" : ""}
      <div class="cs-adm"><input class="cs-ta" data-en placeholder="\u82F1\u8A9E(\u5358\u8A9E\u30FB\u719F\u8A9E\u30FB\u30C1\u30E3\u30F3\u30AF\u30FB\u6587 \u306A\u3093\u3067\u3082)" value="${esc6(x.en)}" autocomplete="off" autocapitalize="off" spellcheck="false" style="width:100%;box-sizing:border-box;margin-bottom:6px" enterkeyhint="search">
        <div class="cs-nb-a" data-words style="display:flex;flex-wrap:wrap;gap:6px"></div>
        <button class="cs-btn cs-go" data-find style="width:100%;margin:6px 0">\u4F8B\u6587\u3092\u63A2\u3059</button>
        <input ${lesson ? "hidden" : ""} class="cs-ta" data-ja placeholder="\u65E5\u672C\u8A9E(\u7A7A\u3067\u3082OK)" value="${esc6(x.ja)}" autocomplete="off" style="width:100%;box-sizing:border-box"></div>
      <section class="cs-adm"><h4 data-step>${lesson ? "\u4F8B\u6587" : "1. \u6587\u306E\u4E2D\u3067\u898B\u3066\u307F\u308B"}</h4><ul class="cs-nb" data-found><li class="cs-note">\u82F1\u8A9E\u3092\u5165\u529B\u3057\u3066\u306D</li></ul></section>
      ${lesson ? "" : `${core2.openGame ? '<button class="cs-btn cs-go" data-eigo style="width:100%;margin-top:8px;font-size:16px">\u{1F9E0} \u82F1\u30E9\u30DC\u3067\u6587\u306B\u3057\u3066\u3001\u3059\u3050\u904A\u3076</button><p class="cs-note">AI\u304C\u3075\u3055\u308F\u3057\u3044\u6587\u3092\u4F5C\u3063\u3066\u3001\u82F1\u30E9\u30DC\u306B\u30BB\u30C3\u30C8\u3057\u307E\u3059\u3002\u6C17\u306B\u5165\u3063\u305F\u6587\u306F\u82F1\u30E9\u30DC\u306E\u300C\u{1F4BE} \u8A18\u61B6\u300D\u3067\u6B8B\u305B\u307E\u3059\u3002</p>' : ""}
      <section class="cs-adm"><h4>2. \u81EA\u5206\u3067\u6587\u3092\u4F5C\u308B</h4>
        <textarea class="cs-ta" data-mine rows="2" placeholder="\u300C${esc6(x.en)}\u300D\u3092\u4F7F\u3063\u3066\u82F1\u6587\u3092\u66F8\u3044\u3066\u307F\u3088\u3046" autocapitalize="off" spellcheck="false"></textarea>
        <div class="cs-adm-row">${ai.ready ? '<button class="cs-btn" data-check>\u81EA\u7136\u306A\u6587\u304B\u5224\u5B9A(AI)</button>' : ""}<button class="cs-btn" data-keep>\u30CE\u30FC\u30C8\u306B\u5165\u308C\u308B</button></div>
        ${ai.ready ? "" : '<p class="cs-note">\u8A2D\u5B9A\u3067AI\u306E\u30AD\u30FC\u3092\u5165\u308C\u308B\u3068\u3001\u81EA\u7136\u306A\u6587\u304B\u3092\u5224\u5B9A\u3067\u304D\u307E\u3059(\u7121\u6599)\u3002</p>'}<p class="cs-note" data-judge></p></section>
      <section class="cs-adm"><h4>3. AI\u3067\u4F8B\u6587\u3068\u304A\u8A71\u3092\u4F5C\u308B</h4><p class="cs-note">\u300C${esc6(x.en)}\u300D\u3092\u4F7F\u3063\u305F\u4F8B\u65873\u3064\u3068\u3001\u77ED\u3044\u304A\u8A71\u3092\u4F5C\u308A\u307E\u3059(${aiPrice})\u3002\u3067\u304D\u305F\u6587\u306F\u52C9\u5F37\u30CE\u30FC\u30C8\u306B\u5165\u308A\u307E\u3059\u3002</p>
        ${ai.ready ? `<button class="cs-btn" data-gen>\u4F5C\u308B</button>` : '<p class="cs-note">AI\u306E\u30AD\u30FC\u304C\u5FC5\u8981\u3067\u3059\u3002</p>'}<ul class="cs-nb" data-gened></ul></section>`}`, (ov, close) => {
        const q = (s) => ov.querySelector(s);
        if (lesson) {
          q(".cs-close").textContent = "\u7DF4\u7FD2\u3092\u30B9\u30AD\u30C3\u30D7";
          q(".cs-fx").setAttribute("aria-label", "\u7DF4\u7FD2\u3092\u30B9\u30AD\u30C3\u30D7");
          ov.addEventListener("click", (e) => {
            if (e.target === ov) e.stopImmediatePropagation();
          }, true);
          q("[data-en]").focus();
        }
        stopReading = () => {
          if (mimicRun?.btn && ov.contains(mimicRun.btn)) mimicRun.stop();
        };
        const bindList = (ul2, list) => {
          ul2.querySelectorAll("[data-say]").forEach((b) => b.onclick = () => {
            stopReading();
            core2.speech.speak(list[+b.dataset.say].en, {
              practice: true,
              onend() {
              },
              onerror: () => core2.ui.toast("\u7AEF\u672B\u306E\u82F1\u8A9E\u306E\u8AAD\u307F\u4E0A\u3052\u97F3\u58F0\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044")
            });
          });
          ul2.querySelectorAll("[data-mim]").forEach((b) => b.onclick = async () => {
            const done = await mimic(list[+b.dataset.mim].en, b);
            if (lesson && done && b.isConnected) {
              completed = true;
              close();
            }
          });
          ul2.querySelectorAll("[data-add]").forEach((b) => b.onclick = () => {
            const s = list[+b.dataset.add];
            core2.notebook.add({ en: s.en, ja: s.ja, kind: "short", src: s.src || "useit" });
            b.textContent = "\u5165\u308C\u307E\u3057\u305F";
            b.disabled = true;
          });
        };
        const input = q("[data-en]"), words = q("[data-words]"), ul = q("[data-found]");
        let revision = 0;
        const doFind = async (blur = true) => {
          const key4 = input.value.trim();
          if (!key4) {
            input.focus();
            return;
          }
          if (blur) input.blur();
          const n = ++revision;
          x.en = key4;
          words.replaceChildren();
          stopReading();
          ul.textContent = "\u3055\u304C\u3057\u3066\u3044\u307E\u3059\u2026";
          try {
            const list = await find(key4, lesson);
            if (n !== revision || !ov.isConnected) return;
            found = list;
            ul.innerHTML = (hasCore(key4) ? `<li>${coreImg(key4)}</li>` : "") + (list.length ? list.map(sent).join("") : '<li class="cs-note">\u4F8B\u6587\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u5225\u306E\u8A00\u8449\u3067\u3082\u8A66\u3057\u3066\u306D\u3002</li>');
            bindList(ul, list);
            if (lesson && list.length) {
              q("[data-step]").textContent = "\u300C\u805E\u3044\u3066\u307E\u306D\u308B\u300D\u3092\u62BC\u3057\u3066\u3001\u58F0\u306B\u51FA\u3057\u3066\u307F\u3088\u3046\uFF01";
              q("[data-step]").scrollIntoView({ block: "nearest" });
            }
          } catch (e) {
            if (n === revision) ul.textContent = "\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u3082\u3046\u4E00\u5EA6\u300C\u4F8B\u6587\u3092\u63A2\u3059\u300D\u3092\u62BC\u3057\u3066\u306D\u3002";
          }
        };
        input.oninput = async () => {
          const n = ++revision;
          stopReading();
          found = [];
          words.replaceChildren();
          ul.replaceChildren();
          x.en = input.value;
          x.kind = "";
          if (lesson) q("[data-step]").textContent = "\u4F8B\u6587";
          const prefix = x.en.trim().toLowerCase();
          if (!/^[a-z]/.test(prefix)) return;
          const dict = await examples();
          if (n !== revision || !ov.isConnected) return;
          const hits = [];
          for (const key4 of dict.keys()) if (key4.startsWith(prefix)) hits.push(key4);
          hits.sort((a, b) => a.length - b.length || a.localeCompare(b));
          for (const key4 of hits.slice(0, 6)) {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = key4;
            b.onclick = () => {
              input.value = key4;
              doFind();
            };
            words.append(b);
          }
        };
        input.onkeydown = (e) => {
          if (e.key === "Enter" && !e.isComposing) {
            e.preventDefault();
            doFind();
          }
        };
        q("[data-find]").onclick = () => doFind();
        if (!lesson) input.onchange = () => {
          const n = revision;
          setTimeout(() => {
            if (n === revision && ov.isConnected && x.en.trim()) doFind(false);
          }, 350);
        };
        q("[data-ja]").oninput = (e) => {
          x.ja = e.target.value;
        };
        if (x.en) doFind();
        if (lesson) return;
        q("[data-keep]").onclick = () => {
          const en = q("[data-mine]").value.trim();
          if (!/[a-zA-Z]/.test(en)) return core2.ui.toast("\u82F1\u6587\u3092\u66F8\u3044\u3066\u306D");
          core2.notebook.add({ en, ja: "", kind: "short", src: "note" });
          core2.ui.toast("\u30CE\u30FC\u30C8\u306B\u5165\u308C\u307E\u3057\u305F");
        };
        if (q("[data-eigo]")) q("[data-eigo]").onclick = function() {
          const btn = this, say = (t) => {
            btn.textContent = t;
          };
          const en0 = String(x.en || "").trim();
          if (!/[a-zA-Z]/.test(en0)) {
            say("\u82F1\u8A9E\u3092\u5165\u308C\u3066\u306D");
            setTimeout(() => {
              btn.textContent = "\u{1F9E0} \u82F1\u30E9\u30DC\u3067\u6587\u306B\u3057\u3066\u3001\u3059\u3050\u904A\u3076";
            }, 1500);
            return;
          }
          const isSen = x.kind === "short" || x.kind === "quote" || /[.!?]$/.test(en0) || en0.split(/\s+/).length >= 6;
          try {
            if (!core2.notebook.list({}).some((n) => n.en.toLowerCase() === en0.toLowerCase())) core2.notebook.add({ en: en0, ja: x.ja || "", kind: isSen ? "short" : /\s/.test(en0) ? "phrase" : "word", src: "useit" });
          } catch (e) {
            console.error(e);
          }
          say("\u23F3 \u9001\u3063\u3066\u3044\u307E\u3059\u2026");
          try {
            core2.eigo.send([{ en: en0, ja: x.ja || "", kind: isSen ? "sentence" : "", play: true, ex: found[0] && found[0].en, exja: found[0] && found[0].ja }], { label: "\u30CE\u30FC\u30C8" });
            say("\u2705 \u9001\u308A\u307E\u3057\u305F\u3002\u82F1\u30E9\u30DC\u3092\u958B\u304D\u307E\u3059\u2026");
            if (!core2.openGame) throw new Error("\u3053\u306E\u753B\u9762\u3067\u306F\u82F1\u30E9\u30DC\u3092\u958B\u3051\u307E\u305B\u3093");
            setTimeout(() => {
              try {
                close();
                core2.study && core2.study.close();
                setTimeout(() => {
                  try {
                    core2.openGame("eigonou");
                  } catch (e) {
                    console.error(e);
                    core2.ui.toast("\u82F1\u30E9\u30DC\u3092\u958B\u3051\u307E\u305B\u3093\u3067\u3057\u305F:" + String(e && e.message || e).slice(0, 80));
                  }
                }, 120);
              } catch (e) {
                console.error(e);
                say("\u274C " + String(e && e.message || e).slice(0, 60));
              }
            }, 350);
          } catch (e) {
            console.error(e);
            say("\u274C \u5931\u6557:" + String(e && e.message || e).slice(0, 60));
          }
        };
        if (q("[data-check]")) q("[data-check]").onclick = async () => {
          const en = q("[data-mine]").value.trim(), out = q("[data-judge]");
          if (!/[a-zA-Z]/.test(en)) return core2.ui.toast("\u82F1\u6587\u3092\u66F8\u3044\u3066\u306D");
          out.textContent = "\u5224\u5B9A\u3057\u3066\u3044\u307E\u3059\u2026";
          try {
            const r = await ai.check(en, x.en);
            out.innerHTML = `<b>${{ o: "\u25CE \u81EA\u7136\u306A\u6587", t: "\u25B3 \u901A\u3058\u308B\u3051\u308C\u3069\u5C11\u3057\u4E0D\u81EA\u7136", x: "\xD7 \u307E\u3061\u304C\u3044\u304C\u3042\u308B" }[r.ok] || ""}</b><br>${r.fix && r.fix !== en ? "\u76F4\u3057\u305F\u6587:" + esc6(r.fix) + "<br>" : ""}${esc6(r.why || "")}`;
          } catch (e) {
            out.textContent = e.message;
          }
        };
        if (q("[data-gen]")) q("[data-gen]").onclick = async () => {
          const btn = q("[data-gen]");
          const byGems = !(M.isPaid() && M.aiLeft() > 0);
          if (!M.useAI(byGems ? "gems" : "")) return core2.ui.toast(M.isPaid() ? `\u4ECA\u6708\u306E\u56DE\u6570\u304C\u306A\u304F\u3001\u30C0\u30A4\u30E4\u3082\u8DB3\u308A\u307E\u305B\u3093(\u30C0\u30A4\u30E4 ${ECON.ai.gems})` : `\u30C0\u30A4\u30E4\u304C\u8DB3\u308A\u307E\u305B\u3093(\u30C0\u30A4\u30E4 ${ECON.ai.gems})`);
          btn.disabled = true;
          btn.textContent = "\u4F5C\u3063\u3066\u3044\u307E\u3059\u2026";
          try {
            const lv = core2.level ? core2.level.name() : "";
            const r = await ai.examples(x.en, lv), list = [...r.examples || [], ...r.passage || []].filter((s) => s && s.en).map((s) => ({ en: s.en, ja: s.ja || "", from: "AI", src: "ai" }));
            core2.notebook.addMany(list.map((s) => ({ en: s.en, ja: s.ja, kind: "short", src: "ai" })));
            try {
              core2.eigo.send([{ en: x.en, ja: x.ja || "", ex: list[0] && list[0].en, exja: list[0] && list[0].ja }, ...list.slice(1).map((t) => ({ en: t.en, ja: t.ja, kind: "sentence" }))], { label: "\u30CE\u30FC\u30C8\u306E\u4F8B\u6587" });
            } catch (e) {
              console.error(e);
            }
            const ul2 = q("[data-gened]");
            ul2.innerHTML = list.map(sent).join("");
            bindList(ul2, list);
            btn.textContent = "\u52C9\u5F37\u30CE\u30FC\u30C8\u3068\u82F1\u30E9\u30DC\u306B\u5165\u308C\u307E\u3057\u305F";
          } catch (e) {
            if (byGems) M.addGems(ECON.ai.gems, "refund");
            btn.disabled = false;
            btn.textContent = "\u4F5C\u308B";
            core2.ui.toast(e.message + "(\u4F7F\u3063\u305F\u5206\u306F\u623B\u3057\u307E\u3057\u305F)");
          }
        };
      }, () => {
        stopReading?.();
        if (lesson) finishLesson(completed);
      });
    }
    async function example(en) {
      const hits = (await examples()).get(String(en || "").trim().toLowerCase());
      if (!hits?.length) return null;
      const row2 = hits[Math.floor(Math.random() * hits.length)];
      return { en: row2.en, ja: row2.ja };
    }
    return { open, find, mimic, example, excOf };
  }

  // core/level.js
  var LV_NAME = { 1: "\u521D\u7D1A", 2: "\u4E2D\u7D1A", 3: "\u4E0A\u7D1A" };
  var EDGES = [0, 500, 1e3, 2e3, 3e3, 4500, 6500, 9e3, 13e3, 19e3, 32e3];
  var BAND_NOTE = ["\u82F1\u8A9E\u3092\u306F\u3058\u3081\u305F\u3068\u3053\u308D", "\u4E2D1\u304F\u3089\u3044", "\u4E2D\u5B66\u5352\u696D\u30FB\u9AD8\u6821\u5165\u8A66\u304F\u3089\u3044", "\u9AD8\u68211\u5E74\u304F\u3089\u3044", "\u5171\u901A\u30C6\u30B9\u30C8\u304F\u3089\u3044", "\u96E3\u95A2\u5927\u304F\u3089\u3044", "\u82F1\u691C\u6E961\u7D1A\u304F\u3089\u3044", "\u82F1\u691C1\u7D1A\u304F\u3089\u3044", "\u30CD\u30A4\u30C6\u30A3\u30D6\u306E\u5927\u4EBA\u304F\u3089\u3044", "\u30CD\u30A4\u30C6\u30A3\u30D6\u306E\u5927\u4EBA\u4EE5\u4E0A"];
  var NEED = 10;
  var HOLD_MS = 2e4;
  var QN = 20;
  var RANKS = [[0, "\u30EB\u30FC\u30AD\u30FC"], [300, "\u30D6\u30ED\u30F3\u30BA"], [800, "\u30B7\u30EB\u30D0\u30FC"], [1600, "\u30B4\u30FC\u30EB\u30C9"], [3e3, "\u30D7\u30E9\u30C1\u30CA"], [5e3, "\u30C0\u30A4\u30E4\u30E2\u30F3\u30C9"], [8e3, "\u30DE\u30B9\u30BF\u30FC"]];
  var esc7 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var shuf = (a) => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  var json2 = (v) => {
    if (typeof v !== "string") return v;
    try {
      return JSON.parse(v);
    } catch (e) {
      return null;
    }
  };
  var vocabNote = (n) => BAND_NOTE[Math.max(0, EDGES.findIndex((e) => e > n) - 1)] || BAND_NOTE[BAND_NOTE.length - 1];
  var lvOfVocab = (n) => n < 2e3 ? 1 : n < 4500 ? 2 : 3;
  function createLevel(core2) {
    const st = createStore("core"), subs = /* @__PURE__ */ new Set();
    const L = Object.assign({ lv: 0, max: 0, allowed: [], vocab: 0, passed: [], weak: "", tests: 0, lastCleared: 0, adj: 0 }, st.get("level") || {});
    const save = () => {
      st.set("level", L);
      subs.forEach((f) => {
        try {
          f();
        } catch (e) {
        }
      });
    };
    let G = null, ready = null;
    const load = () => ready || (ready = Promise.all(["words.js", "data.js", "bank.js", "wlv.js"].map((f) => loadScript(core2.base + "g/stream/" + f))).then(() => core2.dict && core2.dict.ready()).then(() => true).catch(() => false));
    const PM = { n: ["n"], v: ["v"], a: ["adj"], r: ["adv"] };
    const dictJa = (w, p) => {
      try {
        const e = core2.dict.lookupAll(w)[0];
        if (!e || e.w.toLowerCase() !== String(w).toLowerCase()) return "";
        const q = e.pos.find((x) => (PM[p] || [p]).includes(x[0]));
        return q ? q[1] : "";
      } catch (e) {
        return "";
      }
    };
    function list() {
      if (G) return G;
      let W = null, B = "";
      try {
        W = WORDS;
      } catch (e) {
      }
      try {
        B = BANK_SRC;
      } catch (e) {
      }
      if (!W) return null;
      const seen = /* @__PURE__ */ new Set();
      G = [];
      const add = (en, pos, ja) => {
        const k = en + "|" + pos;
        if (!en || !ja || seen.has(k)) return;
        seen.add(k);
        G.push([en, pos, ja]);
      };
      [1, 2, 3].forEach((l) => (W[l] || []).forEach((w) => add(w[0], w[1], w[2])));
      String(B).split("\n").forEach((l) => {
        const c = l.split("	");
        add(c[0], c[1], c[2] || dictJa(c[0], c[1]));
      });
      return G;
    }
    let WL = null;
    const CEFR = ["", "A1", "A2", "B1", "B2", "C1", "C2"], EIKEN = ["", "5\u301C3\u7D1A", "\u6E962\u7D1A", "2\u7D1A", "\u6E961\u7D1A", "1\u7D1A", "1\u7D1A\u4EE5\u4E0A"], TOEIC = ["", "\u301C220\u70B9", "225\u301C545\u70B9", "550\u301C780\u70B9", "785\u301C940\u70B9", "945\u70B9\u301C", "945\u70B9\u301C"], SCH = ["", "\u4E2D\u5B66", "\u4E2D\u5B66", "\u9AD8\u6821", "\u5927\u5B66\u53D7\u9A13\u30FB\u5927\u5B66", "\u5927\u5B66\u4EE5\u4E0A", "\u5927\u5B66\u4EE5\u4E0A"];
    function cefrNote(v) {
      try {
        if (!WL) {
          WL = {};
          WLV_SRC.split(",").forEach((s) => {
            const i = s.lastIndexOf(":");
            WL[s.slice(0, i)] = +s.slice(i + 1);
          });
        }
        const g = list(), lo = Math.max(0, Math.round(v) - 200), hi = Math.min(g.length, Math.round(v) + 200), ls = [];
        for (let i = lo; i < hi; i++) {
          const l = WL[String(g[i][0]).toLowerCase()];
          if (l) ls.push(l);
        }
        if (ls.length < 20) return "";
        ls.sort((a, b) => a - b);
        const m = ls[Math.floor(ls.length / 2)];
        return `\uFF08CEFR ${CEFR[m]}\u30FB\u82F1\u691C${EIKEN[m]}\u30FBTOEIC ${TOEIC[m]}\u30FB${SCH[m]}\u304F\u3089\u3044\u306E\u5358\u8A9E\u3002\u516C\u5F0F\u306E\u5BFE\u5FDC\u3067\u306F\u306A\u304F\u76EE\u5B89\u3067\u3059\uFF09`;
      } catch (e) {
        return "";
      }
    }
    const bandOf = (i) => Math.max(0, EDGES.findIndex((e) => e > i) - 1);
    let RK = null;
    const rankOf = (en) => {
      const g = list();
      if (!g) return -1;
      if (!RK) {
        RK = /* @__PURE__ */ new Map();
        g.forEach((w, i) => {
          const k = String(w[0]).toLowerCase();
          if (!RK.has(k)) RK.set(k, i);
        });
      }
      const r = RK.get(String(en || "").toLowerCase().trim());
      return r == null ? -1 : r;
    };
    const effBand = () => Math.max(0, Math.min(EDGES.length - 2, bandOf(L.vocab || 1500) + (L.adj || 0)));
    const tooEasy = (en) => {
      if (!L.vocab) return false;
      const r = rankOf(en);
      return r >= 0 && r < EDGES[effBand()];
    };
    function wordQ(band, used) {
      const g = list(), lo = EDGES[band], hi = Math.min(EDGES[band + 1], g.length);
      if (hi - lo < 10) return null;
      for (let t = 0; t < 40; t++) {
        const i = lo + Math.floor(Math.random() * (hi - lo)), w = g[i];
        if (used.has(w[0])) continue;
        const near = [];
        for (let j = Math.max(0, i - 600); j < Math.min(g.length, i + 600) && near.length < 60; j += 1 + Math.floor(Math.random() * 8)) {
          const x = g[j];
          if (x[1] === w[1] && x[2] !== w[2] && x[0] !== w[0]) near.push(x[2]);
        }
        const opts = shuf([...new Set(near)]).slice(0, 3);
        if (opts.length < 3) continue;
        used.add(w[0]);
        return { kind: "word", band, q: w[0], a: w[2], opts: shuf([w[2], ...opts]) };
      }
      return null;
    }
    function chunkQs(lv, n) {
      let PS = [];
      try {
        PS = PASSAGES;
      } catch (e) {
      }
      const out = [];
      shuf(PS.filter((p) => p.lv === lv)).forEach((p) => {
        const cs = p.chunks.map((c) => ({ en: (c.tk || []).map((t) => t[1]).join(" ").replace(/\s+([,.!?;:])/g, "$1"), ja: c.ja })).filter((c) => c.en.split(" ").length >= 3 && c.ja);
        shuf(cs).slice(0, 2).forEach((c) => {
          const o = shuf(cs.filter((x) => x.ja !== c.ja)).slice(0, 3).map((x) => x.ja);
          if (o.length === 3) out.push({ kind: "chunk", q: c.en, a: c.ja, opts: shuf([c.ja, ...o]) });
        });
      });
      return out.slice(0, n);
    }
    function run(title, startBand, extra, done) {
      const used = /* @__PURE__ */ new Set(), res = [];
      let band = startBand, asked = 0, counted = 0, hold = 0;
      const queue = extra.slice();
      const next = () => {
        if (counted >= QN && !queue.length) return done(res, hold);
        if (asked > QN + 12 && !queue.length) return done(res, hold);
        const q = counted >= QN ? queue.shift() : wordQ(band, used);
        if (!q) return done(res, hold);
        asked++;
        const t0 = Date.now();
        core2.ui.sheet(`<h3>${esc7(title)}</h3><p class="cs-note">${Math.min(asked, QN + extra.length)} \u554F\u76EE \u30FB ${q.kind === "chunk" ? "\u307E\u3068\u307E\u308A\u306E\u610F\u5473" : "\u5358\u8A9E\u306E\u610F\u5473"}\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044</p>
        <p class="cs-q">${esc7(q.q)}</p>${q.opts.map((o, k) => `<button class="cs-btn" data-k="${k}">${esc7(o)}</button>`).join("")}<button class="cs-btn cs-dk" data-k="-1">\u308F\u304B\u3089\u306A\u3044</button>`, (ov, close) => {
          ov.querySelector(".cs-close").hidden = true;
          ov.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => {
            const k = +b.dataset.k, ok = k >= 0 && q.opts[k] === q.a, slow = Date.now() - t0 > HOLD_MS;
            close();
            if (slow) {
              hold++;
              if (q.kind === "chunk") {
              }
              return next();
            }
            res.push({ ...q, ok });
            if (q.kind === "word") {
              counted++;
              band = ok ? Math.min(EDGES.length - 2, band + 1) : Math.max(0, band - 1);
            }
            next();
          });
        });
      };
      next();
    }
    function estimate(res) {
      const nb = EDGES.length - 1, acc = Array(nb).fill(null), g = list().length;
      for (let b = 0; b < nb; b++) {
        const r = res.filter((x) => x.kind === "word" && x.band === b);
        if (r.length) acc[b] = r.filter((x) => x.ok).length / r.length;
      }
      const asked = acc.map((a, b) => a == null ? -1 : b).filter((b) => b >= 0);
      if (!asked.length) return 0;
      const lo = Math.min(...asked), hi = Math.max(...asked);
      let n = 0;
      for (let b = 0; b < nb; b++) {
        let a = acc[b];
        if (a == null) a = b < lo ? 1 : b > hi ? 0 : acc[b - 1] != null ? acc[b - 1] : 0.5;
        n += a * (Math.min(EDGES[b + 1], g) - EDGES[b]);
      }
      return Math.round(n / 50) * 50;
    }
    const miss = (res) => core2.notebook.addMany(res.filter((x) => !x.ok).map((x) => ({ en: x.q, ja: x.a, src: "test", marks: ["miss"] })));
    const intro = (title, n, cb) => core2.ui.sheet(`<h3>${title}</h3><p class="cs-note">\u7D04${n}\u554F\u3002\u6B63\u78BA\u306A\u8A3A\u65AD\u306E\u305F\u3081\u3001\u5F53\u3066\u305A\u3063\u307D\u3046\u3067\u9078\u3070\u306A\u3044\u3088\u3046\u306B\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u308F\u304B\u3089\u306A\u3044\u3068\u304D\u306F\u300C\u308F\u304B\u3089\u306A\u3044\u300D\u3092\u62BC\u3057\u3066\u304F\u3060\u3055\u3044\u3002<br>\u7B54\u3048\u308B\u307E\u3067\u306B20\u79D2\u4EE5\u4E0A\u304B\u304B\u3063\u305F\u554F\u984C\u306F\u3001\u7D50\u679C\u306B\u5165\u308C\u307E\u305B\u3093\u3002</p><button class="cs-btn cs-go" data-go>\u306F\u3058\u3081\u308B</button>`, (ov, close) => ov.querySelector("[data-go]").onclick = () => {
      close();
      cb();
    });
    async function placement() {
      if (!await load() || !list()) return core2.ui.toast("\u3053\u306E\u30A2\u30D7\u30EA\u3067\u306F\u3001\u30EC\u30D9\u30EB\u8A3A\u65AD\u304C\u307E\u3060\u4F7F\u3048\u307E\u305B\u3093");
      intro("\u30EC\u30D9\u30EB\u8A3A\u65AD", QN, () => run("\u30EC\u30D9\u30EB\u8A3A\u65AD", 3, [], (res, hold) => {
        const v = estimate(res), lv = lvOfVocab(v);
        L.vocab = v;
        L.lv = lv;
        L.max = Math.max(L.max, lv);
        L.allowed = [lv - 1, lv, lv + 1].filter((x) => x >= 1 && x <= 3);
        L.at = Date.now();
        L.lastCleared = core2.mission ? core2.mission.cleared() : 0;
        save();
        miss(res);
        core2.ui.sheet(`<h3>\u63A8\u5B9A\u8A9E\u5F59 \u7D04${v.toLocaleString()}\u8A9E</h3><p class="cs-note">${vocabNote(v)}${cefrNote(v)}\u3002\u30A2\u30D7\u30EA\u306E\u30EC\u30D9\u30EB\u306F\u300C${LV_NAME[lv]}\u300D\u304B\u3089\u59CB\u307E\u308A\u307E\u3059(\u9078\u3079\u308B\u306E\u306F ${L.allowed.map((x) => LV_NAME[x]).join("\u30FB")})\u3002${hold ? `<br>20\u79D2\u4EE5\u4E0A\u304B\u304B\u3063\u305F ${hold} \u554F\u306F\u3001\u7D50\u679C\u306B\u5165\u308C\u3066\u3044\u307E\u305B\u3093\u3002` : ""}<br>\u307E\u3061\u304C\u3048\u305F\u5358\u8A9E\u306F\u52C9\u5F37\u30CE\u30FC\u30C8\u306B\u5165\u308A\u307E\u3057\u305F\u3002</p>`);
      }));
    }
    const progress = () => Math.max(0, (core2.mission ? core2.mission.cleared() : 0) - (L.lastCleared || 0));
    const canTest = () => !!L.lv && core2.member.canTest();
    async function test() {
      if (!L.lv) return placement();
      const M = core2.member;
      if (!M.canTest()) return core2.ui.sheet(`<h3>\u5358\u8A9E\u529B\u30C6\u30B9\u30C8</h3><p class="cs-note">\u6B21\u306B\u53D7\u3051\u3089\u308C\u308B\u306E\u306F${M.nextTest()}\u3067\u3059(${M.isPaid() ? "\u6709\u6599\u4F1A\u54E1\u306F1\u65E51\u56DE" : "\u7121\u6599\u4F1A\u54E1\u306F\u90311\u56DE"})\u3002\u30C0\u30A4\u30E4 ${core2.econ.test.extraGems} \u3067\u3082\u30461\u56DE\u53D7\u3051\u3089\u308C\u307E\u3059(\u6301\u3063\u3066\u3044\u308B:${M.gems()})\u3002</p><button class="cs-btn" data-buy>\u30C0\u30A4\u30E4\u3067\u53D7\u3051\u308B</button>`, (ov, close) => ov.querySelector("[data-buy]").onclick = () => {
        close();
        if (M.buyTest()) test();
        else core2.ui.toast("\u30C0\u30A4\u30E4\u304C\u8DB3\u308A\u307E\u305B\u3093");
      });
      if (!await load() || !list()) return core2.ui.toast("\u3053\u306E\u30A2\u30D7\u30EA\u3067\u306F\u3001\u5358\u8A9E\u529B\u30C6\u30B9\u30C8\u304C\u307E\u3060\u4F7F\u3048\u307E\u305B\u3093");
      intro("\u5358\u8A9E\u529B\u30C6\u30B9\u30C8", QN + 6, () => {
        M.useTest();
        run("\u5358\u8A9E\u529B\u30C6\u30B9\u30C8", Math.max(1, bandOf(L.vocab || 1500)), chunkQs(L.lv, 6), (res, hold) => {
          const v = estimate(res), before = L.vocab || 0, nl = lvOfVocab(v), cr = res.filter((x) => x.kind === "chunk"), cacc = cr.length ? cr.filter((x) => x.ok).length / cr.length : 1;
          L.tests++;
          L.vocab = v;
          L.lastCleared = core2.mission ? core2.mission.cleared() : 0;
          L.weak = cacc < 0.7 ? "read" : "word";
          let msg = "";
          if (nl > L.lv && cacc >= 0.6) {
            L.passed.push({ lv: nl, at: Date.now(), vocab: v });
            L.lv = nl;
            L.max = Math.max(L.max, nl);
            msg = `\u5408\u683C! ${LV_NAME[nl]}\u304C\u958B\u304D\u307E\u3057\u305F\u3002`;
          }
          L.allowed = [L.lv - 1, L.lv, L.lv + 1].filter((x) => x >= 1 && x <= Math.min(3, L.max + 1));
          save();
          miss(res);
          core2.events.report("level", "done", { play: "test", min: Math.round(res.length * 0.25 * 10) / 10, score: Math.round(res.filter((x) => x.ok).length / Math.max(1, res.length) * 100), finished: true });
          core2.ui.sheet(`<h3>\u63A8\u5B9A\u8A9E\u5F59 \u7D04${v.toLocaleString()}\u8A9E</h3><p class="cs-note">${vocabNote(v)}${cefrNote(v)}(\u524D\u56DE ${before.toLocaleString()}\u8A9E)\u3002\u30C1\u30E3\u30F3\u30AF\u306E\u610F\u5473 ${Math.round(cacc * 100)}%\u3002<br>${msg || (L.lv < 3 ? `\u6B21\u306E\u30EC\u30D9\u30EB\u306F \u63A8\u5B9A\u8A9E\u5F59 ${nl < 2 ? "2,000" : "4,500"}\u8A9E \u3068\u3001\u30C1\u30E3\u30F3\u30AF\u306E\u610F\u54736\u5272 \u3067\u958B\u304D\u307E\u3059\u3002` : "\u3044\u3061\u3070\u3093\u4E0A\u306E\u30EC\u30D9\u30EB\u3067\u3059\u3002")}${hold ? `<br>20\u79D2\u4EE5\u4E0A\u304B\u304B\u3063\u305F ${hold} \u554F\u306F\u3001\u7D50\u679C\u306B\u5165\u308C\u3066\u3044\u307E\u305B\u3093\u3002` : ""}<br>\u307E\u3061\u304C\u3048\u305F\u8A00\u8449\u306F\u52C9\u5F37\u30CE\u30FC\u30C8\u306B\u5165\u308A\u307E\u3057\u305F\u3002</p>`);
        });
      });
    }
    function score() {
      const sv = json2(createStore("stream").get("chunkstream.v1")) || {}, mk = createStore("chunkchunk").get("make") || {};
      let stars = 0;
      Object.values(sv.best || {}).forEach((b) => Object.values(b).forEach((s) => {
        if (s && typeof s === "object") stars += Math.max(s.ta ? s.ta.stars || 0 : 0, s.rh ? s.rh.stars || 0 : 0);
      }));
      const lessons = Object.keys(mk.done || {}).length, books = core2.record.total("cc.read");
      const parts = [{ n: "\u30B9\u30C8\u30DF\u30F3\u306E\u661F", v: stars, p: stars * 10 }, { n: "\u30EC\u30C3\u30B9\u30F3\u306E\u30AF\u30EA\u30A2", v: lessons, p: lessons * 20 }, { n: "\u8AAD\u307F\u7D42\u3048\u305F\u672C", v: books, p: books * 15 }, { n: "\u30EC\u30D9\u30EB\u306E\u5408\u683C", v: L.passed.length, p: L.passed.length * 300 }];
      const total = parts.reduce((a, x) => a + x.p, 0), ri = RANKS.reduce((a, r, i) => total >= r[0] ? i : a, 0);
      return { total, parts, rank: RANKS[ri][1], next: RANKS[ri + 1] ? { name: RANKS[ri + 1][1], need: RANKS[ri + 1][0] - total, at: RANKS[ri + 1][0], from: RANKS[ri][0] } : null };
    }
    return {
      step(d) {
        L.adj = Math.max(-4, Math.min(4, (L.adj || 0) + d));
        save();
        return this.bandNote();
      },
      bandNote() {
        const b = effBand();
        return `${EDGES[b].toLocaleString()}\u301C${EDGES[b + 1].toLocaleString()}\u8A9E` + (L.adj || 0 ? L.adj > 0 ? " (\u2191\u3080\u305A\u304B\u3057\u3081)" : " (\u2193\u3084\u3055\u3057\u3081)" : "");
      },
      get lv() {
        return L.lv;
      },
      allowed: () => L.allowed.slice(),
      name: () => LV_NAME[L.lv] || "",
      weak: () => L.weak,
      vocab: () => L.vocab,
      // 単語テストの穴うめ:その人のレベル帯(推定語彙のまわり)の単語を n こ。exclude(英語の小文字)は出さない
      async fillWords(n, exclude = /* @__PURE__ */ new Set(), spread = 0) {
        if (!await load()) return [];
        const g = list();
        if (!g) return [];
        const band = effBand(), lo = EDGES[Math.max(0, band - spread)], hi = Math.min(EDGES[Math.min(EDGES.length - 1, band + 1 + spread)], g.length), out = [], used = new Set(exclude);
        for (let t = 0; t < n * 30 && out.length < n && hi > lo; t++) {
          const w = g[lo + Math.floor(Math.random() * (hi - lo))];
          const k = String(w[0]).toLowerCase();
          if (used.has(k) || w[0].includes(" ")) continue;
          used.add(k);
          out.push({ en: w[0], pos: w[1], ja: w[2] });
        }
        return out;
      },
      // 読み上げ用:「新しい単語」をレベル帯(0〜9)から n こ。exclude(英語の小文字)は出さない
      bands: () => EDGES.slice(0, -1).map((e, i) => ({ i, note: BAND_NOTE[i], from: e, to: EDGES[i + 1] })),
      async wordsOf(bs, n = 20, exclude = /* @__PURE__ */ new Set()) {
        if (!await load()) return [];
        const g = list();
        if (!g || !bs || !bs.length) return [];
        const pool = [];
        bs.forEach((b) => {
          const lo = EDGES[b], hi = Math.min(EDGES[b + 1], g.length);
          for (let i = lo; i < hi; i++) pool.push(g[i]);
        });
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const out = [], used = new Set(exclude);
        for (const w of pool) {
          if (out.length >= n) break;
          const k = String(w[0]).toLowerCase();
          if (used.has(k) || w[0].includes(" ") || !w[2]) continue;
          used.add(k);
          out.push({ en: w[0], pos: w[1], ja: w[2], kind: "word", src: "new" });
        }
        return out;
      },
      tooEasy,
      // ランダムに出す問題では、これが true の単語は出さない(本人が自分で選んだときだけ例外)
      canTest,
      testLeft: () => Math.max(0, NEED - progress()),
      placement,
      test,
      score,
      load,
      onChange(f) {
        subs.add(f);
        return () => subs.delete(f);
      }
    };
  }

  // core/admin.js
  var esc8 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var evLoad = () => {
    try {
      const v = JSON.parse(localStorage.getItem("town:events"));
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  };
  var evSave = (v) => {
    try {
      localStorage.setItem("town:events", JSON.stringify(v));
    } catch (e) {
    }
  };
  var pad2 = (n) => String(n).padStart(2, "0");
  var localIso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  var durLoad = () => {
    try {
      return JSON.parse(localStorage.getItem("town:evdur")) || {};
    } catch (e) {
      return {};
    }
  };
  var T3 = () => window.town3d && window.town3d.event;
  var ST = { new: "\u65B0\u7740(\u6295\u7968\u4E2D)", shelf: "\u5171\u6709\u306E\u68DA", passed: "\u898B\u9001\u308A" };
  function createAdmin(core2) {
    const st = createStore("core");
    try {
      const q = new URLSearchParams(location.search).get("admin");
      if (q === "1") st.set("admin", true);
      if (q === "0") st.remove("admin");
    } catch (e) {
    }
    const on = () => !!st.get("admin");
    function durRow() {
      const d = durLoad(), f = (k) => d[k] ? +(d[k] / 60).toFixed(2) : "";
      const one = (k, lab) => `<label style="display:flex;gap:4px;align-items:center">${lab}<input data-dur="${k}" type="number" step="0.5" min="0.2" inputmode="decimal" placeholder="\u6A19\u6E96" value="${f(k)}" style="width:62px;padding:5px;border-radius:8px;border:2px solid #cbb;font:inherit">\u5206</label>`;
      const T = T3(), L = T && T.lengths ? T.lengths() : null, mm2 = (x) => {
        const m = Math.floor(x / 60), r = x % 60;
        return (m ? m + "\u5206" : "") + (r ? r + "\u79D2" : "") || "0\u79D2";
      };
      const std = L ? `\u6A19\u6E96\u306E\u9577\u3055:\u82B1\u706B(\u30C0\u30A4\u30B8\u30A7\u30B9\u30C8 ${mm2(L.digest)}\u30FB\u30D5\u30EB ${mm2(L.full)}\u30FB\u30B9\u30BF\u30FC\u30DE\u30A4\u30F3 ${mm2(L.starmine)}\u30FB\u30D5\u30A3\u30CA\u30FC\u30EC ${mm2(L.finale)}) / \u65E5\u98DF ${mm2(L.solar)} / \u6708\u98DF ${mm2(L.lunar)} / \u96E8\u3068\u8679 ${mm2(L.rain)}` : "";
      return `<p class="cs-note">${std}</p><p class="cs-note">\u305C\u3093\u305F\u3044\u306E\u9577\u3055(\u304B\u3089\u3063\u307D=\u6A19\u6E96\u3002\u5909\u3048\u305F\u3089\u4E0B\u306E\u300C\u9577\u3055\u3092\u4FDD\u5B58\u300D):</p><div class="cs-adm-row" style="flex-wrap:wrap">${one("fw", "\u{1F386}\u82B1\u706B")}${one("solar", "\u{1F311}\u65E5\u98DF")}${one("lunar", "\u{1F315}\u6708\u98DF")}${one("rain", "\u2614\u96E8\u3068\u8679")}</div><div class="cs-adm-row"><button data-durs="1">\u9577\u3055\u3092\u4FDD\u5B58</button></div>`;
    }
    function evSection() {
      const T = T3(), list = evLoad();
      if (!T) return '<section class="cs-adm"><h4>\u30A4\u30D9\u30F3\u30C8(\u82B1\u706B\u30FB\u65E5\u98DF\u30FB\u6708\u98DF)</h4><p class="cs-note">3D\u306E\u753A\u3092\u958B\u3044\u3066\u304B\u3089\u3001\u3053\u3053\u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002</p></section>';
      const opts = Object.entries(T.kinds).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
      const fwb = Object.keys(T.fwTypes).map((k) => `<button data-ev="fw:${k}">${esc8(T.fwTypes[k])}</button>`).join("");
      const now = new Date(Date.now() + 6e4);
      return `<section class="cs-adm"><h4>\u30A4\u30D9\u30F3\u30C8(\u82B1\u706B\u30FB\u65E5\u98DF\u30FB\u6708\u98DF)</h4>
      <p class="cs-note">\u62BC\u3059\u3068\u904B\u55B6\u753B\u9762\u304C\u9589\u3058\u3066\u3001\u753A\u3067\u3059\u3050\u59CB\u307E\u308A\u307E\u3059(\u591C\u306B\u5207\u308A\u304B\u308F\u308A\u307E\u3059)\u3002</p>
      <div class="cs-adm-row"><button data-bday="day">\u{1F382} \u8A95\u751F\u65E5\u3092\u305F\u3081\u3059(\u4ECA\u3059\u3050)</button><button data-bday="night">\u{1F382} \u8A95\u751F\u65E5\u306E\u591C\u3092\u305F\u3081\u3059(\u82B1\u706B\u3068\u5199\u771F)</button><button data-bday="after">\u{1F382} \u7FCC\u6708\u306E\u534A\u984D\u306E\u304A\u77E5\u3089\u305B</button><button data-bday="off">\u8A95\u751F\u65E5\u30C6\u30B9\u30C8\u3092\u3084\u3081\u308B</button></div><div class="cs-adm-row"><button data-ev="fw:digest">\u82B1\u706B\u30C0\u30A4\u30B8\u30A7\u30B9\u30C8</button><button data-ev="fw:full">\u82B1\u706B\u30D5\u30EB</button><button data-ev="fw:starmine">\u30B9\u30BF\u30FC\u30DE\u30A4\u30F3</button><button data-ev="fw:finale">\u30D5\u30A3\u30CA\u30FC\u30EC</button><button data-ev="solar">\u{1F311}\u65E5\u98DF</button><button data-ev="lunar">\u{1F315}\u6708\u98DF</button><button data-ev="rain">\u2614\u96E8\u3068\u8679</button></div>
      ${durRow()}
      <p class="cs-note">\u82B1\u706B1\u7A2E\u985E\u305A\u3064:</p><div class="cs-adm-row">${fwb}</div>
      <p class="cs-note">\u4E88\u7D04(\u3053\u306E\u7AEF\u672B\u306E\u6642\u8A08\u3067\u3002\u8A95\u751F\u65E5\u306F\u753A\u306B\u767B\u9332\u3055\u308C\u305F\u8A95\u751F\u65E5\u306E\u591C\u306B1\u56DE):</p>
      <div class="cs-adm-row"><select id="evK" style="font:inherit;padding:6px">${opts}</select></div>
      <div class="cs-adm-row" style="align-items:center"><input id="evAt" type="datetime-local" value="${localIso(now)}" style="font:inherit;padding:6px"><button data-evadd="date">\u3053\u306E\u65E5\u6642\u306B\u4E88\u7D04</button></div>
      <div class="cs-adm-row"><button data-evadd="birthday">\u307F\u3093\u306A\u306E\u8A95\u751F\u65E5\u306E\u591C(20\u6642\u301C)\u306B\u4E88\u7D04</button><button data-evadd="soon">30\u79D2\u5F8C\u306B\u59CB\u3081\u308B</button></div>
      <ul class="cs-adm-list">${list.map((e) => `<li><b>${esc8(T.kinds[e.kind] || e.kind)}</b><small>${e.when === "birthday" ? "\u8A95\u751F\u65E5\u306E\u591C" : esc8((e.at || "").replace("T", " "))}</small><div class="cs-adm-row"><button data-evdel="${esc8(e.id)}">\u6D88\u3059</button></div></li>`).join("") || '<li class="cs-note">\u4E88\u7D04\u306F\u3042\u308A\u307E\u305B\u3093</li>'}</ul></section>`;
    }
    function open() {
      const M = core2.member, C = core2.cloud, B = core2.books;
      const items = C.all(), rev = C.reviewList(), reps = C.reports();
      const week = B ? B.weekly().map((b) => esc8(b.title)).join("\u3001") : "";
      core2.ui.sheet(
        `<h3>\u904B\u55B6</h3>
      <section class="cs-adm"><h4>\u4F1A\u54E1\u3068\u304A\u91D1(\u3053\u306E\u7AEF\u672B\u3067\u8A66\u3059)</h4>
        <p class="cs-note">${PLAN_NAME[M.plan]} \u30FB \u30B3\u30A4\u30F3 ${core2.wallet.get()}(\u6708\u66FF\u308F\u308A\u306B\u6B8B\u305B\u308B\u4E0A\u9650 ${M.coinCapText()}) \u30FB \u30C0\u30A4\u30E4 ${M.gems()} \u30FB \u5171\u6709\u306E\u67A0 ${M.slots().length}/${M.slotMax()}</p>
        <div class="cs-adm-row"><button class="cs-btn" data-a="plan">${M.isPaid() ? "\u7121\u6599\u4F1A\u54E1\u306B\u3059\u308B" : "\u6709\u6599\u4F1A\u54E1\u306B\u3059\u308B"}</button><button class="cs-btn" data-a="month">\u6708\u66FF\u308F\u308A\u3092\u8A66\u3059</button></div>
        <div class="cs-adm-row" style="align-items:center"><span>\u{1F48E}</span><input id="adG" type="number" inputmode="numeric" value="100" style="width:90px;padding:6px;border-radius:8px;border:2px solid #cbb;font:inherit"><button class="cs-btn" data-a="gems">\u30C0\u30A4\u30E4\u3092\u5897\u3084\u3059</button></div>
        <div class="cs-adm-row" style="align-items:center"><span>\u{1FA99}</span><input id="adC" type="number" inputmode="numeric" value="1000" style="width:90px;padding:6px;border-radius:8px;border:2px solid #cbb;font:inherit"><button class="cs-btn" data-a="coins">\u30B3\u30A4\u30F3\u3092\u5897\u3084\u3059</button></div>
        <p class="cs-note">\u6570\u5B57\u3092\u5165\u308C\u3066\u62BC\u3059\u3068\u3001\u305D\u306E\u6570\u3060\u3051\u5897\u3048\u307E\u3059(\u30DE\u30A4\u30CA\u30B9\u3067\u6E1B\u3089\u305B\u307E\u3059)\u3002</p></section>
      ${evSection()}
      <section class="cs-adm"><h4>\u5171\u6709\u306E\u6559\u6750(${items.length})</h4>
        ${reps.length ? `<p class="cs-note">\u901A\u5831 ${reps.length}\u4EF6:${reps.map((r) => esc8((C.get(r.id) || {}).title || r.id) + "\u300C" + esc8(r.why) + "\u300D").join(" / ")}</p>` : ""}
        ${rev.length ? `<p class="cs-note">\u898B\u76F4\u3057\u306E\u5019\u88DC:${rev.map((x) => esc8(x.title) + "(" + esc8(x.why) + ")").join(" / ")}</p>` : ""}
        <ul class="cs-adm-list">${items.map((x) => `<li><b>${esc8(x.title)}</b><small>${ST[x.state] || x.state} \u30FB ${esc8(x.author)} \u30FB \u7968${x.votes} \u30FB \u3088\u304B\u3063\u305F${x.good}/\u3044\u307E\u3044\u3061${x.bad} \u30FB \u4F7F\u7528${x.uses} \u30FB id sh:${x.id}</small>
          <div class="cs-adm-row">${x.state !== "shelf" ? `<button data-s="shelf" data-id="${x.id}">\u68DA\u3078</button>` : `<button data-s="passed" data-id="${x.id}">\u68DA\u304B\u3089\u5916\u3059</button>`}<button data-del="${x.id}">\u5168\u54E1\u304B\u3089\u6D88\u3059</button></div></li>`).join("") || '<li class="cs-note">\u307E\u3060\u3042\u308A\u307E\u305B\u3093</li>'}</ul>
        <p class="cs-note">\u68DA\u306E\u672C\u3092\u8AB2\u984C\u56F3\u66F8\u306B\u3059\u308B\u3068\u304D\u306F\u3001data/library.js \u306E weekly \u306B id(sh:\u2026)\u3092\u66F8\u304D\u307E\u3059\u3002\u9078\u3070\u308C\u305F\u4F5C\u8005\u3078\u306E\u304A\u793C\u306F\u30C0\u30A4\u30E4 ${C.RULES.THANKS_GEMS}(\u8AB2\u91D1\u3068\u3064\u306A\u3044\u3060\u3089\u81EA\u52D5)\u3002</p></section>
      <section class="cs-adm"><h4>\u56F3\u66F8\u9928</h4><p class="cs-note">\u4ECA\u9031\u306E\u8AB2\u984C\u56F3\u66F8:${week || "\u306A\u3057"}<br>\u5909\u3048\u308B\u3068\u304D\u306F data/library.js(\u9031\u3054\u3068\u306E\u8AB2\u984C\u56F3\u66F8\u30FB\u8A71\u984C\u306E\u672C\u30FB\u51FA\u3055\u306A\u3044\u672C)\u3002</p></section>
      <section class="cs-adm"><h4>\u6570\u5B57(core/economy.js)</h4><p class="cs-note">1\u65E5:\u8AB2\u984C ${ECON.daily.task} \u30FB CM ${ECON.daily.cm.each}\xD7${ECON.daily.cm.max} \u30FB \u30B2\u30FC\u30E0 ${ECON.daily.game}<br>\u4E0A\u9650:\u7121\u6599 ${ECON.coinCap.free} \u30FB \u6709\u6599 \u306A\u3057(\u3082\u3089\u3048\u308B\u6570\u306F\u7121\u6599\u306E${ECON.paidCoinMult}\u500D) / \u67A0:\u7121\u6599 ${ECON.slots.free} \u30FB \u6709\u6599 ${ECON.slots.paid} / \u5165\u308C\u66FF\u3048:\u30B3\u30A4\u30F3 ${ECON.swap.free.coins} \u304B\u30C0\u30A4\u30E4 ${ECON.swap.free.gems}<br>AI:\u6709\u6599\u306F\u6708 ${ECON.ai.paidPerMonth} \u56DE\u3001\u8D85\u3048\u305F\u3089\u30C0\u30A4\u30E4 ${ECON.ai.gems} / \u5B9F\u529B\u30C6\u30B9\u30C8:\u7121\u6599\u306F\u90311\u30FB\u6709\u6599\u306F1\u65E51\u3001\u8FFD\u52A0\u30C0\u30A4\u30E4 ${ECON.test.extraGems}</p></section>`,
        (ov, close) => {
          const re = () => {
            close();
            open();
          };
          ov.querySelectorAll("[data-a]").forEach((b) => b.onclick = () => {
            const a = b.dataset.a;
            if (a === "plan") M.setPlan(M.isPaid() ? "free" : "paid");
            const num = (id) => Math.trunc(+(ov.querySelector(id) || {}).value) || 0;
            if (a === "gems") {
              const n = num("#adG");
              if (n > 0) M.addGems(n, "admin");
              else if (n < 0) M.spendGems(Math.min(-n, M.gems()), "admin");
            }
            if (a === "coins") core2.wallet.set(core2.wallet.get() + num("#adC"), "admin");
            if (a === "month") {
              const d = /* @__PURE__ */ new Date();
              d.setMonth(d.getMonth() - 1);
              M._forceMonth(M.keys.monthKey(d));
            }
            re();
          });
          ov.querySelectorAll("[data-bday]").forEach((b) => b.onclick = () => {
            const k = b.dataset.bday;
            close();
            setTimeout(() => T3() && T3().birthday && T3().birthday(k), 150);
          });
          ov.querySelectorAll("[data-ev]").forEach((b) => b.onclick = () => {
            const k = b.dataset.ev;
            close();
            setTimeout(() => T3() && T3().run(k), 150);
          });
          ov.querySelectorAll("[data-durs]").forEach((b) => b.onclick = () => {
            const o = {};
            ov.querySelectorAll("[data-dur]").forEach((i) => {
              const v = +i.value;
              if (v > 0) o[i.dataset.dur] = Math.round(v * 60);
            });
            try {
              localStorage.setItem("town:evdur", JSON.stringify(o));
            } catch (e) {
            }
            re();
          });
          ov.querySelectorAll("[data-evadd]").forEach((b) => b.onclick = () => {
            const kind = (ov.querySelector("#evK") || {}).value || "fw:digest", t = b.dataset.evadd, l = evLoad(), id = "e" + Date.now().toString(36);
            if (t === "birthday") l.push({ id, kind, when: "birthday", hour: 20 });
            else if (t === "soon") l.push({ id, kind, when: "date", at: "soon" + id, _s: Date.now() + 3e4 });
            else {
              const v = (ov.querySelector("#evAt") || {}).value;
              if (!v) return;
              l.push({ id, kind, when: "date", at: v });
            }
            evSave(l);
            re();
          });
          ov.querySelectorAll("[data-evdel]").forEach((b) => b.onclick = () => {
            evSave(evLoad().filter((e) => e.id !== b.dataset.evdel));
            re();
          });
          ov.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => {
            C.setState(b.dataset.id, b.dataset.s);
            re();
          });
          ov.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => {
            if (confirmDel(b)) {
              C.remove(b.dataset.del);
              re();
            }
          });
        }
      );
    }
    function confirmDel(b) {
      if (b.dataset.sure) return true;
      b.dataset.sure = 1;
      b.textContent = "\u3082\u3046\u4E00\u5EA6\u62BC\u3059\u3068\u6D88\u3048\u307E\u3059";
      return false;
    }
    return { on, open };
  }

  // core/review.js
  var esc9 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var mm = (s) => {
    const m = Math.round(s / 60);
    return s > 0 && m === 0 ? "1\u5206\u672A\u6E80" : m + "\u5206";
  };
  var dayJa = (k) => {
    const [, m, d] = k.split("-");
    return `${+m}\u6708${+d}\u65E5`;
  };
  var OTHERS = [["prev", "\u524D\u56DE\u306E\u3075\u308A\u304B\u3048\u308A"], ["other", "\u305D\u308C\u4EE5\u5916\u306E\u52C9\u5F37"], ["goal", "\u76EE\u6A19\u6642\u9593"], ["review", "\u4ECA\u65E5\u306E\u3075\u308A\u304B\u3048\u308A"]];
  function createReview(core2) {
    const dl = core2.daylog;
    const give = (kind) => {
      let g = 0;
      try {
        g = core2.member.earn(kind);
      } catch (e) {
      }
      dl.flag(kind, true);
      return g;
    };
    function status() {
      const f = dl.flags(), main = !!core2.member.today().task, others = OTHERS.map(([k, n2]) => ({ k, n: n2, ok: !!f[k] }));
      const n = others.filter((o) => o.ok).length;
      return { main, others, n, ok: main && n >= 3 };
    }
    const watch = () => {
      try {
        const goal = core2.record && core2.record.goal && core2.record.goal().min || 15;
        if (!dl.flagged("goal") && dl.summary().study >= goal * 60) {
          const g = give("goal");
          core2.ui.toast(`\u76EE\u6A19\u306E\u52C9\u5F37\u6642\u9593\u306B\u306A\u3063\u305F\u3088!${g ? " +" + g + "\u30B3\u30A4\u30F3" : ""}`);
        }
      } catch (e) {
      }
    };
    dl.onChange(watch);
    core2.events.on((game, name) => {
      if (name !== "done" || dl.flagged("other")) return;
      const M = core2.mission && core2.mission.current && core2.mission.current();
      if (!M || M.done && Date.now() - M.done > 3e3 || M.kind !== "task") {
        const g = give("other");
        core2.ui.toast(`\u307B\u304B\u306E\u52C9\u5F37\u3082\u3067\u304D\u305F\u306D!${g ? " +" + g + "\u30B3\u30A4\u30F3" : ""}`);
      }
    });
    function open(o = {}) {
      const free = Array.isArray(o.words);
      const mode = free ? "free" : o.mode === "prev" ? "prev" : "today", day2 = mode === "prev" ? o.day || dl.prevDay() : dl.dayKey();
      if (!day2) {
        core2.ui.toast("\u307E\u3060\u8A18\u9332\u304C\u3042\u308A\u307E\u305B\u3093");
        return;
      }
      const title = mode === "prev" ? `${dayJa(day2)}\u306E\u3075\u308A\u304B\u3048\u308A` : "\u4ECA\u65E5\u306E\u3075\u308A\u304B\u3048\u308A";
      let items = (free ? o.words : dl.words(day2)).map((w) => ({ ...w }));
      const sents = free ? [] : items.filter((w) => w.kind === "sentence");
      items = items.filter((w) => w.kind !== "sentence" && !isChunk(w));
      const forced = free ? false : dl.forced();
      if (forced || mode === "prev") {
        const have = new Set(items.map((w) => w.en.toLowerCase())), rest = dl.pending().filter((w) => !have.has(w.en.toLowerCase())).sort((a, b) => (b.unk || 0) - (a.unk || 0));
        if (forced) rest.slice(0, Math.max(0, FORCE_N - items.length)).forEach((w) => items.push({ ...w, old: true }));
      }
      if (!free) items.sort((a, b) => (b.miss ? 1 : 0) + (b.multi > 1 ? 0.5 : 0) - ((a.miss ? 1 : 0) + (a.multi > 1 ? 0.5 : 0)));
      let stopAudio = () => {
      };
      core2.ui.sheet('<div class="rv"></div>', (ov, close) => {
        const box = ov.querySelector(".rv"), closeBtn = ov.querySelector(".cs-close");
        const orig = closeBtn.onclick;
        closeBtn.onclick = () => {
          stopAudio();
          orig();
        };
        const go = (html, bind) => {
          box.innerHTML = html;
          bind && bind();
          box.scrollTop = 0;
        };
        function stepTime() {
          const s = dl.summary(day2), tops = { study: s.study, play: s.play, relax: s.relax }, tot = s.total || 1;
          const bar = Object.entries(tops).filter(([, v]) => v > 0).map(([k, v]) => `<i style="width:${(v / tot * 100).toFixed(1)}%;background:${TOPS[k].col}" title="${TOPS[k].n}"></i>`).join("");
          const rows = ["study", "tv", "sport", "relax"].map((c) => {
            const it = s.items.filter((x) => x.cat === c);
            if (!it.length) return "";
            const top = CATS[c].top;
            return `<div class="rv-g"><b style="color:${CATS[c].col}">${top === "play" ? "\u904A\u3073 / " : ""}${CATS[c].n} <span>${mm(s.by[c])}</span></b>${it.map((x) => `<small>${esc9(x.label)} ${mm(x.sec)}</small>`).join("")}</div>`;
          }).join("");
          let say = "";
          if (mode === "prev" && s.total > 0 && s.play > s.study * 2) say = '<p class="rv-say">\u3053\u306E\u3042\u3044\u3060\u306F\u904A\u3073\u304C\u591A\u3081\u3060\u3063\u305F\u306D\u3002\u4ECA\u65E5\u306F\u52C9\u5F37\u306B\u3059\u308B?</p>';
          else if (s.total > 0 && s.study === 0) say = '<p class="rv-say">\u52C9\u5F37\u306E\u6642\u9593\u304C\u306A\u304B\u3063\u305F\u3088\u3002\u6B21\u306F\u3061\u3087\u3063\u3068\u3060\u3051\u3084\u3063\u3066\u307F\u3088\u3046!</p>';
          go(`<h3>${title}</h3>${s.total ? `<div class="rv-bar">${bar}</div>
          <div class="rv-leg"><span style="color:${TOPS.study.col}">\u25A0\u52C9\u5F37 ${mm(s.study)}</span><span style="color:${TOPS.play.col}">\u25A0\u904A\u3073 ${mm(s.play)}</span><span style="color:${TOPS.relax.col}">\u25A0\u8857\u3067\u307E\u3063\u305F\u308A ${mm(s.relax)}</span></div>
          ${rows}${say}` : '<p class="cs-note">\u3053\u306E\u65E5\u306E\u6642\u9593\u306E\u8A18\u9332\u306F\u3042\u308A\u307E\u305B\u3093\u3002</p>'}
          <button class="cs-btn" id="rv-n">${items.length || sents.length ? "\u3064\u304E\u3078(\u8A00\u8449\u306E\u4E00\u89A7)" : "\u304A\u308F\u308B"}</button>`, () => {
            box.querySelector("#rv-n").onclick = () => items.length || sents.length ? stepList() : finish([]);
          });
        }
        function stepList() {
          let tab = "w";
          const row2 = (w, i, chk) => `<li data-i="${i}"><b>${esc9(w.en)}</b>${w.multi > 1 ? `<em>\uFF0B${w.multi - 1}</em>` : ""}${w.miss ? "<u>\u307E\u3061\u304C\u3048\u305F</u>" : ""}${w.old ? "<u>\u524D\u304B\u3089</u>" : ""}${chk ? `<span class="rv-k2" data-k="${i}"><button class="g${w._k ? " on" : ""}" data-v="1">\u899A\u3048\u3066\u308B</button><button class="r${w._k ? "" : " on"}" data-v="0">\u307E\u3060</button></span>` : ""}<small>${esc9(w.ja)}</small></li>`;
          const draw = () => {
            const cur = tab === "w" ? items : sents;
            go(`<h3>\u51FA\u4F1A\u3063\u305F${tab === "w" ? "\u8A00\u8449" : "\u6587\u7AE0"}(${cur.length})</h3>
            ${sents.length ? `<nav class="cs-chips"><button data-t="w" class="${tab === "w" ? "on" : ""}">\u8A00\u8449 ${items.length}</button><button data-t="s" class="${tab === "s" ? "on" : ""}">\u6587\u7AE0 ${sents.length}</button></nav>` : ""}
            <p class="cs-note">\u97F3\u58F0\u304C\u9806\u756A\u306B\u6D41\u308C\u307E\u3059\u3002\u300C\uFF0B\u300D\u306F\u3001\u307B\u304B\u306E\u610F\u5473\u3082\u3042\u308B\u8A00\u8449\u3002${tab === "w" ? "<br>\u53F3\u306E\u300C\u899A\u3048\u3066\u308B(\u7DD1)/\u307E\u3060(\u8D64)\u300D\u3067\u632F\u308A\u5206\u3051\u3002\u300C\u307E\u3060\u300D\u306E\u8A00\u8449\u3067\u30C6\u30B9\u30C8\u3057\u307E\u3059\u3002" : ""}</p>
            <ul class="rv-list${tab === "w" ? " rv-chk2" : ""}">${cur.map((w, i) => row2(w, i, tab === "w")).join("")}</ul>
            <div class="rv-two"><button class="cs-btn" id="rv-p">\u25B6 \u97F3\u58F0</button><button class="cs-btn" id="rv-n">${items.length ? "\u30D5\u30E9\u30C3\u30B7\u30E5\u30AB\u30FC\u30C9\u3067\u898B\u76F4\u3059" : "\u304A\u308F\u308B"}</button></div>
            ${tab === "w" && items.length ? '<button class="cs-btn rv-ok" id="rv-reg">\u3053\u308C\u3067\u767B\u9332\u3057\u3066\u3001\u5358\u8A9E\u30C6\u30B9\u30C8\u3078</button>' : ""}`, () => {
              let on = false, i = 0;
              const lis = [...box.querySelectorAll("li")], pb = box.querySelector("#rv-p");
              const stop = () => {
                on = false;
                core2.speech.stop();
                pb.textContent = "\u25B6 \u97F3\u58F0";
                lis.forEach((l) => l.classList.remove("now"));
              };
              stopAudio = stop;
              box.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => {
                stop();
                tab = b.dataset.t;
                draw();
              });
              box.querySelectorAll(".rv-k2 button").forEach((b) => {
                b.onclick = () => {
                  const sp = b.parentNode, on2 = b.dataset.v === "1";
                  items[+sp.dataset.k]._k = on2;
                  sp.querySelector(".g").classList.toggle("on", on2);
                  sp.querySelector(".r").classList.toggle("on", !on2);
                };
              });
              const next = () => {
                if (!on) return;
                if (i >= cur.length) return stop();
                const w = cur[i];
                lis.forEach((l) => l.classList.remove("now"));
                lis[i].classList.add("now");
                lis[i].scrollIntoView({ block: "nearest" });
                i++;
                core2.speech.speak(w.en, { onend: () => setTimeout(next, 450) });
              };
              pb.onclick = () => {
                if (on) return stop();
                on = true;
                i = 0;
                pb.textContent = "\u25A0 \u3068\u3081\u308B";
                next();
              };
              const rg = box.querySelector("#rv-reg");
              if (rg) rg.onclick = () => {
                stop();
                const res = items.map((w) => ({ en: w.en, known: !!w._k, item: w })), rest = items.filter((w) => !w._k);
                const g = commit(res);
                if (g) core2.ui.toast("+" + g + "\u30B3\u30A4\u30F3");
                close();
                test(rest.length ? rest : items);
              };
              box.querySelector("#rv-n").onclick = () => {
                stop();
                if (!items.length) return finish([]);
                const known = items.filter((w) => w._k), rest = items.filter((w) => !w._k);
                items = known.concat(rest);
                stepCards.pre = known.length;
                stepCards.resume = known.map((w) => ({ en: w.en, known: true, item: w }));
                stepCards();
              };
              if (tab === "w" && core2.settings.get("voice")) setTimeout(() => {
                if (box.contains(pb) && !on) pb.click();
              }, 400);
            });
          };
          draw();
        }
        function stepCards() {
          const res = stepCards.resume || [];
          stepCards.resume = null;
          let idx = res.length;
          const card = () => {
            if (idx >= items.length) return stepCheck(res);
            const w = items[idx];
            go(`<h3>\u30D5\u30E9\u30C3\u30B7\u30E5\u30AB\u30FC\u30C9 <small>${idx + 1}/${items.length}</small></h3>
            <p class="cs-note">\u53F3\u3078\u30C1\u30E7\u30F3=\u899A\u3048\u3066\u308B / \u5DE6\u3078\u30C1\u30E7\u30F3=\u307E\u3060 / \u30BF\u30C3\u30D7\u3067\u3081\u304F\u308B</p>
            <div class="rv-card" id="rv-c"><div class="f"><b>${esc9(w.en)}</b>${w.pos ? `<small>${esc9(w.pos)}</small>` : ""}<span class="b" hidden>${esc9(w.ja || "(\u610F\u5473\u306E\u8A18\u9332\u306A\u3057)")}${w.multi > 1 ? `<em>\u307B\u304B\u306E\u610F\u5473\u3082\u3042\u308B\u3088(\uFF0B${w.multi - 1})</em>` : ""}${coreImg(w.en, { pos: w.pos, meaning: w.ja })}</span></div></div>
            <div class="rv-two"><button class="cs-btn rv-no" id="rv-x">\u2190 \u307E\u3060</button><button class="cs-btn rv-ok" id="rv-o">\u899A\u3048\u3066\u308B \u2192</button></div>
            <div class="rv-two"><button class="cs-btn" id="rv-c2">\u610F\u5473\u306F\u308F\u304B\u308B\u3051\u3069\u3001\u8A00\u3048\u306A\u3044</button></div>
            ${idx > (stepCards.pre || 0) ? '<button class="cs-btn" id="rv-b">\u21A9 \u3072\u3068\u3064 \u3082\u3069\u308B</button>' : '<button class="cs-btn" id="rv-qt">\u3059\u3050\u5358\u8A9E\u529B\u30C6\u30B9\u30C8\u3092\u3059\u308B</button>'}`, () => {
              const c = box.querySelector("#rv-c"), back = c.querySelector(".b");
              let x0 = null, dx = 0, moved = false, flipped = false, done = false;
              core2.speech.speak(w.en);
              const answer = (known, cant) => {
                if (done) return;
                done = true;
                res.push({ en: w.en, known, cant: !!cant, item: w });
                c.style.transition = "transform .12s,opacity .12s";
                c.style.transform = `translateX(${known ? 140 : -140}%) rotate(${known ? 14 : -14}deg)`;
                c.style.opacity = 0;
                setTimeout(() => {
                  idx++;
                  card();
                }, 110);
              };
              const FLICK = 14, FAST = 0.45;
              let t0 = 0;
              const reset = () => {
                x0 = null;
                if (done) return;
                c.style.transition = "transform .15s";
                c.style.transform = "";
                c.classList.remove("r", "l");
              };
              c.onpointerdown = (e) => {
                x0 = e.clientX;
                dx = 0;
                moved = false;
                t0 = e.timeStamp;
                try {
                  c.setPointerCapture(e.pointerId);
                } catch (_) {
                }
                c.style.transition = "none";
              };
              c.onpointermove = (e) => {
                if (x0 == null || done) return;
                dx = e.clientX - x0;
                if (Math.abs(dx) > 6) moved = true;
                c.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
                c.classList.toggle("r", dx > 8);
                c.classList.toggle("l", dx < -8);
                const v = Math.abs(dx) / Math.max(16, e.timeStamp - t0);
                if (dx > FLICK || dx > 8 && v > FAST) answer(true);
                else if (dx < -FLICK || dx < -8 && v > FAST) answer(false);
              };
              c.onpointerup = () => {
                if (x0 == null || done) {
                  x0 = null;
                  return;
                }
                x0 = null;
                c.style.transition = "transform .15s";
                c.style.transform = "";
                c.classList.remove("r", "l");
                if (!moved) {
                  flipped = !flipped;
                  back.hidden = !flipped;
                  c.classList.toggle("flip", flipped);
                  if (flipped) core2.speech.speak(w.en);
                }
              };
              c.onpointercancel = reset;
              c.onlostpointercapture = () => {
                if (x0 != null) reset();
              };
              box.querySelector("#rv-x").onclick = () => answer(false);
              box.querySelector("#rv-o").onclick = () => answer(true);
              box.querySelector("#rv-c2").onclick = () => answer(false, true);
              const qt = box.querySelector("#rv-qt");
              if (qt) qt.onclick = () => {
                close();
                const rest = items.filter((w2) => !w2._k);
                test(rest.length ? rest : items);
              };
              const bb = box.querySelector("#rv-b");
              if (bb) bb.onclick = () => {
                res.pop();
                idx--;
                card();
              };
            });
          };
          card();
        }
        function stepCheck(res) {
          go(`<h3>\u3055\u3044\u3054\u306B \u304B\u304F\u306B\u3093</h3><p class="cs-note">\u30C1\u30A7\u30C3\u30AF\u304C\u5165\u3063\u3066\u3044\u308B\u8A00\u8449\u306F\u300C\u899A\u3048\u3066\u308B\u300D\u3002\u307E\u3061\u304C\u3044\u306F\u3001\u3053\u3053\u3067\u76F4\u305B\u307E\u3059\u3002</p>
          <div class="rv-two"><button class="cs-btn" id="rv-all">\u305C\u3093\u3076 \u899A\u3048\u3066\u308B</button><button class="cs-btn" id="rv-none">\u305C\u3093\u3076 \u307E\u3060</button></div>
          <ul class="rv-list rv-chk">${res.map((r, i) => `<li><label><input type="checkbox" data-i="${i}" ${r.known ? "checked" : ""}><span class="t"><b>${esc9(r.en)}</b><small>${esc9(r.item.ja || "")}</small></span></label></li>`).join("")}</ul>
          <div class="rv-two">${free && o.after === "list" ? "" : '<button class="cs-btn" id="rv-bk">\u21A9 \u30AB\u30FC\u30C9\u306B\u3082\u3069\u308B</button>'}<button class="cs-btn rv-ok" id="rv-d">\u3053\u308C\u3067\u6C7A\u5B9A</button></div>`, () => {
            const cbs = [...box.querySelectorAll("input[type=checkbox]")];
            let paint = null, swallow = false;
            const lst = box.querySelector(".rv-chk");
            const under = (e) => {
              const el = document.elementFromPoint(e.clientX, e.clientY), cb = el && el.closest && el.closest("li") && el.closest("li").querySelector("input");
              return cb || null;
            };
            lst.onpointerdown = (e) => {
              if (e.target.type !== "checkbox") return;
              e.preventDefault();
              swallow = true;
              paint = !e.target.checked;
              e.target.checked = paint;
              try {
                lst.setPointerCapture(e.pointerId);
              } catch (_) {
              }
            };
            lst.onpointermove = (e) => {
              if (paint == null) return;
              const cb = under(e);
              if (cb) cb.checked = paint;
            };
            lst.onpointerup = lst.onpointercancel = () => {
              paint = null;
            };
            lst.onclick = (e) => {
              if (swallow && e.target.type === "checkbox") e.preventDefault();
              swallow = false;
            };
            box.querySelector("#rv-all").onclick = () => cbs.forEach((c) => {
              c.checked = true;
            });
            box.querySelector("#rv-none").onclick = () => cbs.forEach((c) => {
              c.checked = false;
            });
            const bk = box.querySelector("#rv-bk");
            if (bk) bk.onclick = () => {
              res.pop();
              stepCardsFrom(res);
            };
            box.querySelector("#rv-d").onclick = () => {
              cbs.forEach((c) => {
                res[+c.dataset.i].known = c.checked;
              });
              finish(res);
            };
          });
        }
        function stepCardsFrom(res) {
          const keep = res.slice();
          stepCards.resume = keep;
          stepCards();
        }
        function toNote(res) {
          const now = Date.now();
          res.forEach((r) => {
            try {
              const w = r.item || {};
              if (r.known || !w.ja || w.kind === "sentence") return;
              const it = core2.notebook.add({ en: r.en, ja: w.ja, pos: w.pos, src: "review" }, true);
              if (it && !it.sr) core2.notebook.sr(it.id, { s: r.cant ? "cant" : "unk", box: 0, n: 0, w: 0, ok: 0, last: 0, due: now + 0.7 * 864e5 });
            } catch (e) {
            }
          });
        }
        function commit(res) {
          if (free) {
            toNote(res);
            dl.applyKnown(res);
            return 0;
          }
          toNote(res);
          dl.finishReview(day2, res);
          return mode === "today" ? give("review") : !o.noPt ? give("prev") : 0;
        }
        function finish(res) {
          stopAudio();
          const ng = res.filter((r) => !r.known);
          let g = 0, msg = "";
          if (res.length || !items.length) g = commit(res);
          go(`<h3>\u304A\u3064\u304B\u308C\u3055\u307E!</h3>${res.length ? `<p>\u899A\u3048\u3066\u308B ${res.length - ng.length} \u30FB \u307E\u3060 ${ng.length}</p>${ng.length ? '<p class="cs-note">\u300C\u307E\u3060\u300D\u306E\u8A00\u8449\u306F\u3001\u3042\u3068\u3067 \u307E\u305F\u3067\u3066\u304F\u308B\u3088\u3002</p>' : ""}` : ""}
          ${g ? `<p class="rv-pt">+${g} \u30B3\u30A4\u30F3</p>` : free ? "" : '<p class="cs-note">\u3053\u306E\u3075\u308A\u304B\u3048\u308A\u306E\u30B3\u30A4\u30F3\u306F\u3001\u3082\u3089\u3048\u306A\u304B\u3063\u305F\u3088(\u53D7\u3051\u53D6\u308A\u6E08\u307F\u3001\u307E\u305F\u306F\u5FD8\u308C\u305F\u65E5)\u3002</p>'}
          ${mode === "today" ? `<p class="cs-note">${statusLine()}</p>` : ""}<button class="cs-btn" id="rv-e">${mode === "today" ? "\u4ECA\u65E5\u306F\u3053\u3053\u307E\u3067!" : "\u3064\u3065\u3051\u308B"}</button>${items.length ? '<button class="cs-btn" id="rv-t">\u5358\u8A9E\u30C6\u30B9\u30C8\u3082\u3084\u308B</button>' : ""}`, () => {
            box.querySelector("#rv-e").onclick = () => close();
            const tb = box.querySelector("#rv-t");
            if (tb) tb.onclick = () => {
              close();
              test(ng.length ? ng.map((r) => r.item) : items);
            };
          });
        }
        if (free) {
          if (!items.length) close();
          else if (o.after === "list") stepCheck(items.map((w) => ({ en: w.en, known: false, item: w })));
          else stepCards();
        } else if (mode === "today" && !o.noConfirm) go(`<h3>\u4ECA\u65E5\u306F\u3053\u3053\u307E\u3067\u306B\u3059\u308B?</h3><p class="cs-note">\u3053\u306E\u65E5\u306E\u3075\u308A\u304B\u3048\u308A(\u6642\u9593\u30FB\u8A00\u8449\u30FB\u30AB\u30FC\u30C9)\u3092\u3057\u3066\u3001\u4ECA\u65E5\u3092\u7D42\u308F\u308A\u307E\u3059\u3002</p><p class="cs-note">${statusLine()}</p>
        <button class="cs-btn" id="rv-y">\u3053\u3053\u307E\u3067\u306B\u3057\u3066\u3001\u3075\u308A\u304B\u3048\u308B</button><button class="cs-btn" id="rv-no">\u307E\u3060 \u3042\u305D\u3076</button>`, () => {
          box.querySelector("#rv-y").onclick = stepTime;
          box.querySelector("#rv-no").onclick = close;
        });
        else stepTime();
      });
    }
    const statusLine = () => {
      const s = status();
      return s.ok ? "\u4ECA\u65E5\u306E\u8AB2\u984C\u306F\u305C\u3093\u3076OK!\u307E\u305F\u660E\u65E5\u306D\u3002" : !s.main ? "\u4ECA\u65E5\u306E\u30E1\u30A4\u30F3\u8AB2\u984C\u304C \u307E\u3060\u3060\u3088\u3002" : `\u307B\u304B\u306E\u8AB2\u984C\u306F \u3042\u3068${3 - s.n}\u3064 \u3067OK\u3002`;
    };
    const TEST_N = 10, TEST_DAYS = 3, SLOW = 10;
    const testDue = () => {
      if (dl.pool().length + dl.knownKeys().length < 8) return false;
      const l = dl.lastTest();
      return !l || (Date.parse(dl.dayKey()) - Date.parse(l)) / 864e5 >= TEST_DAYS;
    };
    const firstJa = (w) => String(w.ja).split(/[、,・]/)[0].trim();
    function makeQs(pool, n, dist) {
      dist = dist || pool;
      return pool.slice().sort(() => Math.random() - 0.5).slice(0, n).map((w) => {
        const bad = dist.filter((x) => x.en !== w.en && firstJa(x) !== firstJa(w)).sort(() => Math.random() - 0.5).slice(0, 3).map(firstJa);
        return { w, ans: firstJa(w), ch: [firstJa(w), ...bad].sort(() => Math.random() - 0.5) };
      }).filter((q) => q.ch.length >= 4);
    }
    function record(Q, ok, slow, src) {
      try {
        dl.addWord({ en: Q.w.en, ja: Q.ans, pos: Q.w.pos, src: src || "test", miss: !ok, slow: !!slow });
        core2.learn && core2.learn.hit(Q.w.en, ok, { ja: Q.ans });
      } catch (e) {
      }
    }
    async function test(only) {
      const fixed = Array.isArray(only) && only.length ? only.filter((w) => w && w.en && w.ja).filter((w, i, a) => a.findIndex((x) => x.en.toLowerCase() === w.en.toLowerCase()) === i) : null;
      let pool = fixed ? fixed.slice() : dl.pool(), extra = [];
      if (!fixed) {
        try {
          await core2.level.load();
          pool = pool.filter((w) => !core2.level.tooEasy(w.en));
        } catch (e) {
        }
      }
      if (fixed) {
        try {
          const ex = new Set(pool.map((w) => w.en.toLowerCase()));
          extra = dl.pool().filter((w) => !ex.has(w.en.toLowerCase()));
          if (pool.length + extra.length < 6) extra = extra.concat(await core2.level.fillWords(6, /* @__PURE__ */ new Set([...ex, ...extra.map((w) => w.en.toLowerCase())])));
        } catch (e) {
        }
      } else if (pool.length < TEST_N) {
        try {
          const ex = /* @__PURE__ */ new Set([...dl.knownKeys(), ...pool.map((w) => w.en.toLowerCase())]);
          pool = pool.concat(await core2.level.fillWords(TEST_N - pool.length + 3, ex));
        } catch (e) {
        }
      }
      if (pool.length < (fixed ? 1 : 4)) {
        core2.ui.toast("\u30C6\u30B9\u30C8\u3067\u304D\u308B\u8A00\u8449\u304C\u3001\u307E\u3060\u5C11\u306A\u3044\u3088");
        return;
      }
      const qs = makeQs(pool, TEST_N, pool.concat(extra));
      core2.ui.sheet('<div class="rv"></div>', (ov, close) => {
        const box = ov.querySelector(".rv");
        let i = 0;
        const res = [];
        let t0 = 0;
        dl.act("sub", { cat: "study", label: "\u5358\u8A9E\u30C6\u30B9\u30C8" });
        const wt = setInterval(() => {
          if (!ov.isConnected) {
            clearInterval(wt);
            dl.act("sub", null);
          }
        }, 800);
        const q = () => {
          if (i >= qs.length) return end();
          const Q = qs[i];
          t0 = Date.now();
          core2.speech.speak(Q.w.en);
          box.innerHTML = `<h3>\u5358\u8A9E\u30C6\u30B9\u30C8 <small>${i + 1}/${qs.length}</small></h3><div class="rv-card" style="cursor:default"><div class="f"><b>${esc9(Q.w.en)}</b>${Q.w.pos ? `<small>${esc9(Q.w.pos)}</small>` : ""}</div></div>
          <div class="rv-ch">${Q.ch.map((c, k) => `<button class="cs-btn" data-k="${k}">${esc9(c)}</button>`).join("")}</div><p class="cs-note">10\u79D2\u4EE5\u4E0A\u306A\u3084\u3093\u3060\u8A00\u8449\u306F\u3001\u3042\u3068\u3067\u3082\u3046\u4E00\u5EA6\u51FA\u307E\u3059\u3002</p>`;
          box.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => {
            const ok = Q.ch[+b.dataset.k] === Q.ans, slow = (Date.now() - t0) / 1e3 > SLOW;
            res.push({ ok, slow, w: Q.w });
            record(Q, ok, slow, "test");
            b.style.background = ok ? "#bff0cf" : "#ffc9c9";
            box.querySelectorAll("[data-k]").forEach((x) => {
              x.disabled = true;
              if (Q.ch[+x.dataset.k] === Q.ans) x.style.background = "#bff0cf";
            });
            setTimeout(() => {
              i++;
              q();
            }, ok ? 450 : 1100);
          });
        };
        function end() {
          const again = res.filter((r) => !r.ok || r.slow).map((r) => r.w);
          if (again.length) dl.enqueue(again);
          dl.setTest(dl.dayKey());
          box.innerHTML = `<h3>\u30C6\u30B9\u30C8\u304A\u308F\u308A</h3><p style="text-align:center;font-size:20px;font-weight:900">${res.filter((r) => r.ok).length} / ${res.length} \u6B63\u89E3</p>
          ${again.length ? `<p class="cs-note">\u307E\u3061\u304C\u3048\u305F\u8A00\u8449\u30FB10\u79D2\u4EE5\u4E0A\u306A\u3084\u3093\u3060\u8A00\u8449 ${again.length}\u3053 \u306F\u3001\u3042\u3068\u306E\u5FA9\u7FD2\u306B\u5165\u308C\u305F\u3088\u3002</p>` : '<p class="cs-note">\u305C\u3093\u3076 \u3059\u3070\u3084\u304F\u6B63\u89E3!</p>'}<button class="cs-btn" id="rv-e">\u304A\u308F\u308B</button>`;
          box.querySelector("#rv-e").onclick = close;
        }
        q();
      });
    }
    function entrance() {
      const today = dl.dayKey(), last = dl.lastEnter();
      if (last === today) {
        const s = dl.summary(), goal = core2.record && core2.record.goal && core2.record.goal().min || 15, st = status();
        const say = s.study >= goal * 60 ? "\u52C9\u5F37\u304C\u3093\u3070\u3063\u305F\u306D\u3002\u3061\u3087\u3063\u3068\u606F\u629C\u304D\u3059\u308B?" : s.study < goal * 20 ? "\u4F55\u304B\u52C9\u5F37\u3057\u5FD8\u308C\u3066\u305F?" : "\u304A\u304B\u3048\u308A!";
        return { kind: "again", say, left: [!st.main && "\u30E1\u30A4\u30F3\u8AB2\u984C", ...st.others.filter((o) => !o.ok && o.k !== "prev").map((o) => o.n)].filter(Boolean) };
      }
      dl.setEnter(today);
      const prev = dl.prevDay();
      if (!prev) return { kind: "first" };
      const forgot = dl.forgotten();
      if (forgot) {
        const gk = dl.graceAt(), can = !gk || (Date.parse(today) - Date.parse(gk)) / 864e5 >= 7;
        if (can) {
          dl.setGrace(today);
        }
        return { kind: "forgot", day: forgot, grace: can, say: `${dayJa(forgot)}\u306E\u3075\u308A\u304B\u3048\u308A\u3092 \u308F\u3059\u308C\u3066\u305F\u3088\u3002${can ? "\u4ECA\u56DE\u3060\u3051\u7279\u5225\u306B\u30B3\u30A4\u30F3\u3092\u3042\u3052\u308B\u306D\u3002\u3067\u3082\u6B21\u304B\u3089\u306F\u3001\u30DD\u30A4\u30F3\u30C8\u304C\u3082\u3089\u3048\u306A\u304F\u306A\u3063\u3061\u3083\u3046\u304B\u3089\u6C17\u3092\u3064\u3051\u3066\u306D\u3002" : "\u3075\u308A\u304B\u3048\u308A\u3092\u3059\u308B\u3068\u3001\u30B3\u30A4\u30F3\u304C\u3082\u3089\u3048\u308B\u3088\u3002\u3082\u3063\u305F\u3044\u306A\u3044\u304B\u3089\u5FD8\u308C\u306A\u3044\u3067\u306D\u3002"}` };
      }
      return { kind: dl.words(prev).length ? "prev" : "none", day: prev };
    }
    function enter() {
      const e = entrance();
      if (e.kind === "again") {
        core2.ui.toast(e.say);
        return e;
      }
      if ((e.kind === "prev" || e.kind === "forgot") && dl.words(e.day).length) {
        if (e.kind === "forgot") core2.ui.toast(e.say);
        setTimeout(() => open({ mode: "prev", day: e.day, noPt: e.kind === "forgot" && !e.grace }), e.kind === "forgot" ? 600 : 300);
      }
      if (!(e.kind === "prev" || e.kind === "forgot") && testDue()) {
        core2.ui.toast("\u5358\u8A9E\u30C6\u30B9\u30C8\u306E\u65E5\u3060\u3088!");
        setTimeout(test, 1200);
      }
      return e;
    }
    const mark = (k) => {
      if (dl.flagged(k)) return 0;
      const g = give(k);
      core2.ui.toast(`${OTHERS.find((o) => o[0] === k)?.[1] || ""}${g ? " +" + g + "\u30B3\u30A4\u30F3" : ""}`);
      return g;
    };
    return { open, status, entrance, enter, mark, test, testDue, makeQs, record };
  }

  // core/aloud.js
  var esc10 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var DEF = { v: 2, src: ["missed", "pending"], bands: [], newN: 20, dir: "en-ja", reps: 1, gap: 1, order: "random", after: "cards" };
  var MAXN = 150;
  var cut = (t) => String(t || "").split(/[、,;;／\/]/).map((x) => x.trim()).filter(Boolean);
  var jaShort = (t) => cut(t).slice(0, 2).join("\u3001");
  var jaSay = (t) => (cut(t)[0] || "").replace(/[((][^))]*[))]/g, "").trim();
  var shuf2 = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  function createAloud(core2) {
    const st = createStore("core"), C = Object.assign({}, DEF, st.get("aloud") || {});
    if (C.v !== 2) {
      C.v = 2;
      C.dir = "en-ja";
    }
    const save = () => st.set("aloud", C);
    let cur = null;
    async function collect(o = {}) {
      const dl = core2.daylog, m = /* @__PURE__ */ new Map();
      const ok = (w) => w && w.en && w.ja && w.kind !== "sentence";
      const add = (w) => {
        if (ok(w)) {
          const k = w.en.toLowerCase();
          if (!m.has(k)) m.set(k, { en: w.en, ja: w.ja, pos: w.pos, kind: w.kind || "word", multi: w.multi, miss: !!w.miss, src: w.src });
        }
      };
      let src = C.src;
      if (o.noNew && !src.some((k) => k !== "new")) src = ["missed", "pending"];
      try {
        if (src.includes("missed")) dl.missed(14).forEach(add);
      } catch (e) {
      }
      try {
        if (src.includes("pending")) dl.pending().forEach(add);
      } catch (e) {
      }
      if (o.noNew && !m.size) {
        try {
          dl.pool().forEach(add);
        } catch (e) {
        }
      }
      if (C.src.includes("new") && !o.noNew && core2.level && core2.level.wordsOf) {
        try {
          let bs = C.bands.slice();
          if (!bs.length) {
            const v = core2.level.vocab() || 1500, B = core2.level.bands();
            bs = [Math.max(0, B.findIndex((b) => b.to > v))];
          }
          const ex = /* @__PURE__ */ new Set([...m.keys(), ...dl.knownKeys()]);
          (await core2.level.wordsOf(bs, C.newN, ex)).forEach(add);
        } catch (e) {
        }
      }
      try {
        await core2.level.load();
        const easy = core2.level.tooEasy;
        for (const [k, w] of m) if (w.src !== "new" && easy(w.en)) m.delete(k);
      } catch (e) {
      }
      if (o.noNew && !m.size) {
        try {
          (await core2.level.fillWords(30, /* @__PURE__ */ new Set())).forEach(add);
        } catch (e) {
        }
      }
      return [...m.values()].slice(0, MAXN);
    }
    function run(list0, o = {}) {
      const c = Object.assign({}, C, o.cfg || {}), list = c.order === "random" ? shuf2(list0.slice()) : list0.slice();
      let alive = true, token = 0, paused = false, timer = null, i = 0;
      const F = o.fast ? 0.1 : 1;
      const wait2 = (ms) => new Promise((r) => {
        timer = setTimeout(r, ms);
      });
      const voiceOn = () => {
        try {
          return !!core2.settings.get("voice");
        } catch (e) {
          return true;
        }
      };
      const blocked = () => paused || document.body.classList.contains("tw-talking") || document.body.classList.contains("md-app-open");
      const say = (text2, lang, minMs) => new Promise((res) => {
        if (!voiceOn()) {
          wait2(Math.max(minMs, 1200 * F)).then(res);
          return;
        }
        const t0 = Date.now();
        let done = false;
        const fin = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          const rest = minMs * F - (Date.now() - t0);
          rest > 0 ? timer = setTimeout(res, rest) : res();
        };
        timer = setTimeout(fin, 7e3);
        try {
          core2.speech.speak(text2, { lang, onend: fin });
        } catch (e) {
          fin();
        }
      });
      const text = (x, l) => l === "en" ? x.en : jaSay(x.ja);
      async function loop(my) {
        const live = () => alive && my === token;
        while (live()) {
          if (i >= list.length) {
            if (o.loop && list.length) {
              i = 0;
              if (c.order === "random") shuf2(list);
            } else {
              alive = false;
              o.onEnd && o.onEnd(true, list.slice());
              return;
            }
          }
          while (blocked() && live()) await wait2(400);
          if (!live()) return;
          const x = list[i], first = c.dir === "en-ja" ? "en" : "ja", second = first === "en" ? "ja" : "en", info = { i, n: list.length, first };
          for (let k = 0; k < c.reps && live(); k++) {
            o.ui && o.ui.show(x, { ...info, phase: "first" });
            await say(text(x, first), first, 900);
            if (!live()) return;
            await wait2(Math.max(0, c.gap) * 1e3 * F);
            if (!live()) return;
            o.ui && o.ui.show(x, { ...info, phase: "second" });
            await say(text(x, second), second, 800);
            if (!live()) return;
            await wait2(450 * F);
          }
          i++;
        }
      }
      loop(++token);
      return {
        stop() {
          alive = false;
          token++;
          clearTimeout(timer);
          try {
            core2.speech.stop();
          } catch (e) {
          }
        },
        pause(on) {
          paused = !!on;
          if (paused) {
            try {
              core2.speech.stop();
            } catch (e) {
            }
          }
        },
        restart() {
          clearTimeout(timer);
          try {
            core2.speech.stop();
          } catch (e) {
          }
          loop(++token);
        },
        // ローディング: 最初のタップのあとで、いまの言葉から読み直す
        played: () => list.slice(0, i + 1),
        get paused() {
          return paused;
        }
      };
    }
    function pair(x, info) {
      const t = (l) => l === "en" ? x.en : jaShort(x.ja), second = info.first === "en" ? "ja" : "en";
      return { a: t(info.first), b: t(second), onA: info.phase === "first", onB: info.phase === "second" };
    }
    function band(host, o = {}) {
      if (!host && cur) cur();
      const el = document.createElement("div");
      el.className = "al-band" + (host ? " in" : "");
      el.innerHTML = '<div class="al-w"><b></b><i>\u2192</i><b></b></div><em></em>' + (host ? "" : '<span class="al-ctl"><button data-a="p" aria-label="\u4E00\u6642\u505C\u6B62">\u23F8</button><button data-a="x" aria-label="\u3068\u3081\u308B">\u25A0</button></span>');
      (host || document.body).appendChild(el);
      const [eA, eB] = el.querySelectorAll("b"), eN = el.querySelector("em");
      let h = null, dead = false, stopFn;
      const end = (fin, played) => {
        if (dead) return;
        dead = true;
        if (h) h.stop();
        el.remove();
        if (cur === stopFn) cur = null;
        o.onEnd && o.onEnd(fin, played);
      };
      stopFn = () => {
        if (dead) return;
        dead = true;
        if (h) h.stop();
        el.remove();
        if (cur === stopFn) cur = null;
      };
      let paused = false;
      stopFn.pause = (on) => {
        paused = !!on;
        if (h) h.pause(paused);
      };
      if (!host) cur = stopFn;
      const ui = { show(x, info) {
        const p = pair(x, info);
        eA.textContent = p.a;
        eB.textContent = p.b;
        eA.classList.toggle("on", p.onA);
        eB.classList.toggle("on", p.onB);
        eN.textContent = `${info.i + 1} / ${info.n}`;
      } };
      const start = (list) => {
        if (dead) return;
        if (!list.length) {
          eA.textContent = "\u8AAD\u3080\u8A00\u8449\u304C\u3042\u308A\u307E\u305B\u3093";
          eB.textContent = "";
          el.querySelector("i").remove();
          setTimeout(() => end(false, []), 1800);
          return;
        }
        h = run(list, { loop: !!o.loop, ui, onEnd: (fin, all) => {
          eA.textContent = "\u304A\u308F\u308A!";
          eB.textContent = "";
          setTimeout(() => end(true, all), 500);
        } });
        if (paused) h.pause(true);
        const ctl = el.querySelector(".al-ctl");
        if (ctl) ctl.onclick = (e) => {
          const b = e.target.closest("button");
          if (!b) return;
          if (b.dataset.a === "p") {
            h.pause(!h.paused);
            b.textContent = h.paused ? "\u25B6" : "\u23F8";
          } else {
            const pl = h.played();
            end(false, pl);
          }
        };
      };
      eA.textContent = "\u2026";
      if (o.list) start(o.list);
      else collect({ noNew: o.noNew }).then(start);
      return stopFn;
    }
    const play = (list) => band(null, { list, onEnd: (fin, played) => {
      if (played && played.length) core2.review.open({ words: played, after: C.after });
    } });
    function open() {
      core2.ui.sheet('<div class="al"></div>', (ov, close) => {
        const box = ov.querySelector(".al"), go = (html, bind) => {
          box.innerHTML = html;
          if (bind) bind();
          ov.querySelector(".cs-sheet").scrollTop = 0;
        };
        const seg = (key4, opts) => `<div class="al-seg">${opts.map(([v, l]) => `<button data-k="${key4}" data-v="${v}" class="${C[key4] == v ? "on" : ""}">${l}</button>`).join("")}</div>`;
        const num = (v) => v !== "" && !isNaN(+v) ? +v : v;
        function settingsScreen() {
          const bands = core2.level && core2.level.bands ? core2.level.bands() : [], isNew = C.src.includes("new");
          go(`<h3>\u{1F4D6} \u5358\u8A9E\u306E\u8AAD\u307F\u4E0A\u3052</h3>
          <p class="cs-note">\u8AAD\u3080\u8A00\u8449(\u3044\u304F\u3064\u3067\u3082)</p>
          <div class="al-lv">${[["missed", "\u307E\u3061\u304C\u3048\u305F\u5358\u8A9E"], ["pending", "\u307E\u3060\u899A\u3048\u3066\u306A\u3044\u5358\u8A9E"], ["new", "\u65B0\u3057\u3044\u5358\u8A9E"]].map(([k, l]) => `<button data-s="${k}" class="${C.src.includes(k) ? "on" : ""}">${l}</button>`).join("")}</div>
          ${isNew ? `<p class="cs-note">\u65B0\u3057\u3044\u5358\u8A9E\u306E\u30EC\u30D9\u30EB(\u3044\u304F\u3064\u3067\u3082)</p><div class="al-lv">${bands.map((b) => `<button data-b="${b.i}" class="${C.bands.includes(b.i) ? "on" : ""}">Lv${b.i + 1} ${esc10(b.note)}</button>`).join("")}</div>
          <div class="al-row"><span>\u65B0\u3057\u3044\u5358\u8A9E\u306E\u6570</span>${seg("newN", [[10, "10"], [20, "20"], [30, "30"], [50, "50"]])}</div><p class="cs-note">\u30EC\u30D9\u30EB\u3092\u9078\u3070\u306A\u3044\u3068\u304D\u306F\u3001\u3044\u307E\u306E\u5B9F\u529B\u306E\u30EC\u30D9\u30EB\u304B\u3089\u51FA\u3057\u307E\u3059\u3002</p>` : ""}
          <div class="al-row"><span>\u8AAD\u3080\u5411\u304D</span>${seg("dir", [["ja-en", "\u65E5\u672C\u8A9E\u2192\u82F1\u8A9E"], ["en-ja", "\u82F1\u8A9E\u2192\u65E5\u672C\u8A9E"]])}</div>
          <div class="al-row"><span>\u8AAD\u3080\u56DE\u6570</span>${seg("reps", [[1, "1\u56DE"], [2, "2\u56DE"], [3, "3\u56DE"]])}</div>
          <div class="al-row"><span>\u9593\u306E\u79D2\u6570</span>${seg("gap", [[1, "1\u79D2"], [2, "2\u79D2"], [3, "3\u79D2"], [5, "5\u79D2"]])}</div>
          <div class="al-row"><span>\u9806\u756A</span>${seg("order", [["random", "\u30E9\u30F3\u30C0\u30E0"], ["seq", "\u9806\u756A"]])}</div>
          <div class="al-row"><span>\u8AAD\u3093\u3060\u3042\u3068</span>${seg("after", [["cards", "\u30D5\u30E9\u30C3\u30B7\u30E5\u30AB\u30FC\u30C9"], ["list", "\u4E00\u89A7"]])}</div>
          <button class="cs-btn rv-ok" id="al-next">\u4E00\u89A7\u3092\u898B\u308B</button>`, () => {
            box.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => {
              const k = b.dataset.s;
              C.src = C.src.includes(k) ? C.src.filter((x) => x !== k) : [...C.src, k];
              save();
              settingsScreen();
            });
            box.querySelectorAll("[data-b]").forEach((b) => b.onclick = () => {
              const k = +b.dataset.b;
              C.bands = C.bands.includes(k) ? C.bands.filter((x) => x !== k) : [...C.bands, k];
              save();
              settingsScreen();
            });
            box.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => {
              C[b.dataset.k] = num(b.dataset.v);
              save();
              settingsScreen();
            });
            box.querySelector("#al-next").onclick = () => {
              if (!C.src.length) {
                core2.ui.toast("\u8AAD\u3080\u8A00\u8449\u30921\u3064\u4EE5\u4E0A\u3048\u3089\u3093\u3067\u306D");
                return;
              }
              listScreen();
            };
          });
        }
        async function listScreen() {
          go('<h3>\u{1F4D6} \u5358\u8A9E\u306E\u8AAD\u307F\u4E0A\u3052</h3><p class="cs-note">\u8A00\u8449\u3092\u96C6\u3081\u3066\u3044\u307E\u3059\u2026</p>');
          const list = await collect(), off = /* @__PURE__ */ new Set();
          if (!box.isConnected) return;
          if (!list.length) {
            go('<h3>\u{1F4D6} \u5358\u8A9E\u306E\u8AAD\u307F\u4E0A\u3052</h3><p class="cs-note">\u8AAD\u3080\u8A00\u8449\u304C\u3042\u308A\u307E\u305B\u3093\u3002\u8AAD\u3080\u8A00\u8449\u306E\u7A2E\u985E\u3092\u8DB3\u3059\u304B\u3001\u65B0\u3057\u3044\u5358\u8A9E\u306E\u30EC\u30D9\u30EB\u3092\u9078\u3093\u3067\u306D\u3002</p><button class="cs-btn" id="al-bk">\u2190 \u305B\u3063\u3066\u3044</button>', () => {
              box.querySelector("#al-bk").onclick = settingsScreen;
            });
            return;
          }
          go(`<h3>\u8AAD\u307F\u4E0A\u3052\u306E\u4E00\u89A7 <small id="al-n"></small></h3>
          <p class="cs-note">\u306F\u3058\u3081\u306F\u5168\u90E8\u300C\u8AAD\u3080\u300D\u3002\u8AAD\u307E\u306A\u3044\u8A00\u8449\u3060\u3051\u3001\u53F3\u306E\u300C\u8AAD\u307E\u306A\u3044\u300D\u3092\u62BC\u3057\u3066\u306D\u3002</p>
          <button class="cs-btn" id="al-all">\u305C\u3093\u3076 \u8AAD\u3080</button>
          <ul class="al-list">${list.map((w, i) => `<li data-i="${i}"><span class="t"><b>${esc10(w.en)}</b>${w.miss ? "<u>\u307E\u3061\u304C\u3048\u305F</u>" : ""}<small>${esc10(jaShort(w.ja))}</small></span><span class="al-tg"><button class="g on" data-v="1">\u8AAD\u3080</button><button class="r" data-v="0">\u8AAD\u307E\u306A\u3044</button></span></li>`).join("")}</ul>
          <div class="rv-two"><button class="cs-btn" id="al-bk">\u2190 \u305B\u3063\u3066\u3044</button><button class="cs-btn rv-ok" id="al-go">\u25B6 \u8AAD\u307F\u4E0A\u3052\u308B</button></div>`, () => {
            const cnt = () => {
              const n = list.length - off.size;
              box.querySelector("#al-n").textContent = `(\u8AAD\u3080 ${n} / ${list.length})`;
              box.querySelector("#al-go").textContent = `\u25B6 \u8AAD\u307F\u4E0A\u3052\u308B(${n})`;
            };
            const setLi = (li, on) => {
              const i = +li.dataset.i;
              on ? off.delete(i) : off.add(i);
              li.classList.toggle("off", !on);
              li.querySelector(".g").classList.toggle("on", on);
              li.querySelector(".r").classList.toggle("on", !on);
            };
            box.querySelectorAll(".al-tg button").forEach((b) => b.onclick = () => {
              setLi(b.closest("li"), b.dataset.v === "1");
              cnt();
            });
            box.querySelector("#al-all").onclick = () => {
              box.querySelectorAll(".al-list li").forEach((li) => setLi(li, true));
              cnt();
            };
            box.querySelector("#al-bk").onclick = settingsScreen;
            box.querySelector("#al-go").onclick = () => {
              const sel = list.filter((w, i) => !off.has(i));
              if (!sel.length) {
                core2.ui.toast("\u8AAD\u3080\u8A00\u8449\u304C\u3042\u308A\u307E\u305B\u3093");
                return;
              }
              close();
              play(sel);
            };
            cnt();
          });
        }
        settingsScreen();
      });
    }
    return { open, band, run, collect, play, pair, stop: () => {
      if (cur) cur();
    }, cfg: () => ({ ...C }), get playing() {
      return !!cur;
    } };
  }

  // core/learn.js
  var key3 = (en) => String(en || "").trim().toLowerCase();
  function createLearn(events) {
    const st = createStore("core");
    let R = st.get("learn") || {}, tm = 0;
    const save = () => {
      clearTimeout(tm);
      tm = setTimeout(() => st.set("learn", R), 300);
    };
    const api = {
      hit(en, ok, o = {}) {
        const k = key3(en);
        if (!k) return null;
        const r = R[k] || (R[k] = { c: 0, ok: 0, ng: 0, t: 0 });
        if (ok) {
          r.c++;
          r.ok++;
        } else {
          r.c = 0;
          r.ng++;
        }
        r.t = Date.now();
        if (o.ja) r.ja = o.ja;
        save();
        return { ...r };
      },
      get(en) {
        const r = R[key3(en)];
        return r ? { ...r } : null;
      },
      seen(n = 200) {
        return Object.entries(R).filter(([, r]) => r.ja).sort((a, b) => b[1].t - a[1].t).slice(0, n).map(([en, r]) => ({ en, ja: r.ja }));
      },
      // 見たことのある単語(新しい順)
      weak(n = 30) {
        return Object.entries(R).filter(([, r]) => r.ja && r.ng > 0 && r.c < 3).sort((a, b) => b[1].t - a[1].t).slice(0, n).map(([en, r]) => ({ en, ja: r.ja }));
      }
    };
    events.on((game, name, d) => {
      if (game !== "stream" || name !== "done" || !d || d.play !== "stream.word" || !Array.isArray(d.wl)) return;
      const miss = new Map((d.missed || []).map((x) => [key3(x.en), x.ja]));
      d.wl.forEach((w) => {
        const en = Array.isArray(w) ? w[0] : w, ja = Array.isArray(w) ? w[1] : "";
        api.hit(en, !miss.has(key3(en)), { ja: ja || miss.get(key3(en)) });
      });
    });
    return api;
  }

  // data/library.js
  var LIBRARY = {
    weekly: [
      { from: "2026-10-19", books: ["st:beg1", "cc:\u30B1\u30F3\u306E\u65E5\u66DC\u65E5", "st:int1"] },
      { from: "2026-10-26", books: ["st:beg2", "cc:\u96E8\u306E\u65E5\u306E\u56F3\u66F8\u9928", "st:int2"] },
      { from: "2026-11-02", books: ["st:adv1", "cc:\u7956\u7236\u306E\u7551", "st:beg1"] }
    ],
    featured: ["st:adv2", "st:int1", "cc:\u99C5\u3067\u306E\u51FA\u6765\u4E8B"],
    hidden: []
  };
  function weeklyBooks(t) {
    const w = LIBRARY.weekly.filter((x) => x.from <= t).sort((a, b) => a.from < b.from ? 1 : -1)[0];
    return w ? w.books.slice() : [];
  }

  // core/mission.js
  var esc11 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var OPP = { 1: "mii", 2: "baron", 3: "gon" };
  var OPPN = { mii: "\u30DF\u30A4", baron: "\u30CF\u30C3\u30BF\u30EA\u7537\u7235", gon: "\u3072\u308D\u3044\u5C4B\u30B4\u30F3" };
  var LVN = { 1: "\u521D\u7D1A", 2: "\u4E2D\u7D1A", 3: "\u4E0A\u7D1A" };
  var CATS2 = [{ k: "word", n: "\u5358\u8A9E\u30FB\u719F\u8A9E" }, { k: "chunk", n: "\u30C1\u30E3\u30F3\u30AF\u3084\u6587\u578B" }, { k: "read", n: "\u8AAD\u66F8" }, { k: "lesson", n: "\u82F1\u8A9E\u30EC\u30C3\u30B9\u30F3\u3092\u898B\u308B" }, { k: "any", n: "\u304A\u307E\u304B\u305B" }];
  var DAY3 = 864e5;
  function createMission(core2) {
    const st = createStore("core"), subs = /* @__PURE__ */ new Set();
    let M = st.get("mission") || null, H = st.get("missionHist") || { kinds: {}, cleared: 0 }, hasGame = () => true;
    const save = () => {
      st.set("mission", M);
      st.set("missionHist", H);
      subs.forEach((f) => {
        try {
          f();
        } catch (e) {
        }
      });
    };
    const today = () => core2.member.keys.dayKey();
    if (M && M.date !== today() && M.kind === "task") {
      M = null;
      save();
    }
    const lv = () => Math.max(1, core2.level && core2.level.lv || 1);
    const can = (g) => hasGame(g) && !!core2.openGame;
    const match = (c, d) => {
      if (!c || d.play !== c.play) return false;
      if (c.play === "stream.read") return d.passage === c.passage && d.whole && d.finished;
      if (c.play === "stream.word") return c.set ? d.set === c.set : c.nb ? String(d.set || "").startsWith("nb-") : true;
      if (c.play === "cc.read") return d.book === c.book && (c.solved ? d.solved : d.finished);
      if (c.play === "cards") return !c.opp || d.opp === c.opp;
      if (c.play === "listen") return d.lv === c.lv && d.n >= 10;
      return true;
    };
    core2.events.on((game, name, d = {}) => {
      if (name !== "done" || !M || M.done || !match(M.check, d)) return;
      M.got = (M.got || 0) + 1;
      if (M.got < (M.need || 1)) {
        save();
        setTimeout(() => core2.ui.toast(`\u30DF\u30C3\u30B7\u30E7\u30F3 ${M.got}/${M.need}`), 700);
        return;
      }
      M.done = Date.now();
      H.cleared = (H.cleared || 0) + 1;
      H.kinds[M.type] = Date.now();
      save();
      try {
        core2.record && core2.record.markMission();
      } catch (e) {
      }
      let coins = 0;
      if (M.kind === "task") coins = core2.member.earn("task");
      setTimeout(() => after(coins), 1200);
    });
    function kinds(L) {
      const nb = core2.notebook.list({ mark: "miss" }).filter((x) => x.ja), out = [];
      const books = core2.books ? core2.books.all().filter((b) => !b.shared && b.lv === L) : [];
      const pick2 = (a) => a[Math.floor(Math.random() * a.length)];
      const unread = (f) => {
        const a = books.filter(f), u = a.filter((b) => !core2.record.bookDone(b.id));
        return u.length ? u : a;
      };
      const k6 = () => Math.floor(Math.random() * 6), k3 = () => Math.floor(Math.random() * 3);
      if (can("stream")) {
        const k = k6();
        out.push({ type: "ws", cats: ["word", "game"], time: "s", title: `${LVN[L]}\u306E\u5358\u8A9E \u30BB\u30C3\u30C8${k + 1}`, how: "\u30B9\u30C8\u30DF\u30F3\u3067\u6700\u5F8C\u307E\u3067\u7DF4\u7FD2\u3059\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "stream", opts: { wordset: { lv: L, k } } }, check: { play: "stream.word", set: `w${L}-${k + 1}` } });
        const i = k3();
        out.push({ type: "wi", cats: ["word"], time: "s", title: `${LVN[L]}\u306E\u719F\u8A9E \u30BB\u30C3\u30C8${i + 1}`, how: "\u30B9\u30C8\u30DF\u30F3\u3067\u6700\u5F8C\u307E\u3067\u7DF4\u7FD2\u3059\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "stream", opts: { wordset: { lv: L, k: i, kind: "i" } } }, check: { play: "stream.word", set: `i${L}-${i + 1}` } });
        out.push({ type: "ws2", cats: ["word"], time: "l", need: 2, title: `${LVN[L]}\u306E\u5358\u8A9E\u30BB\u30C3\u30C8\u30922\u3064`, how: "\u30B9\u30C8\u30DF\u30F3\u306E\u5358\u8A9E\u7DF4\u7FD2\u30922\u30BB\u30C3\u30C8\u3001\u6700\u5F8C\u307E\u3067\u3084\u308B\u3068\u30AF\u30EA\u30A2(\u30BB\u30C3\u30C8\u306F\u81EA\u7531)", go: { game: "stream", opts: { wordset: { lv: L, k: k6() } } }, check: { play: "stream.word" } });
        if (nb.length >= 4) out.push({ type: "nb", cats: ["word"], time: "s", title: `\u307E\u3061\u304C\u3048\u305F\u8A00\u8449 ${Math.min(20, nb.length)}\u500B\u306E\u7DF4\u7FD2`, how: "\u30B9\u30C8\u30DF\u30F3\u3067\u6700\u5F8C\u307E\u3067\u7DF4\u7FD2\u3059\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "stream", opts: { words: nb.slice(0, 20).map((x) => [x.en, x.ja]), title: "\u52C9\u5F37\u30CE\u30FC\u30C8:\u307E\u3061\u304C\u3048\u305F\u8A00\u8449" } }, check: { play: "stream.word", nb: true } });
        const s = unread((b) => b.canStream);
        if (s.length) {
          const b = pick2(s);
          out.push({ type: "st", cats: ["read", "game"], time: "l", title: `\u300C${b.title}\u300D\u3092\u30B9\u30C8\u30DF\u30F3\u3067\u6700\u521D\u304B\u3089\u6700\u5F8C\u307E\u3067`, how: "\u30B9\u30C8\u30DF\u30F3\u30671\u6BB5\u76EE\u304B\u3089\u901A\u3057\u3067\u30AF\u30EA\u30A2\u3059\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "stream", opts: { passage: b.pid, run: true } }, check: { play: "stream.read", passage: b.pid } });
        }
      }
      if (can("listen")) out.push({ type: "ls", cats: ["word", "chunk", "game"], time: "s", title: `\u30E9\u30F3\u30C0\u30E0\u30C1\u30E3\u30F3\u30AF(${LVN[L]})\u309210\u554F`, how: "\u58F0\u3060\u3051\u805E\u3044\u3066\u610F\u5473\u3092\u9078\u3076\u300210\u554F\u7B54\u3048\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "listen", opts: { lv: L } }, check: { play: "listen", lv: L } });
      if (can("chunkchunk")) {
        out.push({ type: "le", cats: ["lesson", "chunk"], time: "s", title: "\u82F1\u8A9E\u30EC\u30C3\u30B9\u30F3(\u6B21\u306E\u30EC\u30C3\u30B9\u30F3\u30921\u3064)", how: "\u30EC\u30C3\u30B9\u30F3\u3092\u6700\u5F8C\u307E\u3067\u7D42\u3048\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "chunkchunk", opts: { face: "lesson", lesson: "next" } }, check: { play: "cc.lesson" } });
        out.push({ type: "le2", cats: ["lesson", "chunk"], time: "l", need: 2, title: "\u82F1\u8A9E\u30EC\u30C3\u30B9\u30F3(\u6B21\u306E\u30EC\u30C3\u30B9\u30F3\u30922\u3064)", how: "\u30EC\u30C3\u30B9\u30F3\u30922\u3064\u3001\u6700\u5F8C\u307E\u3067\u7D42\u3048\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "chunkchunk", opts: { face: "lesson", lesson: "next" } }, check: { play: "cc.lesson" } });
        out.push({ type: "cg", cats: ["game"], time: "s", title: "\u4ECA\u30B9\u30E9\u306E\u30C1\u30E3\u30EC\u30F3\u30B8\u30921\u56DE", how: "\u30C1\u30E3\u30EC\u30F3\u30B8\u3092\u6642\u9593\u3044\u3063\u3071\u3044\u307E\u3067\u3084\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "chunkchunk", opts: { face: "arcade" } }, check: { play: "cc.game" } });
      }
      if (can("cards")) {
        const o = OPP[L];
        out.push({ type: "ca", cats: ["chunk", "game"], time: "s", title: `\u30C1\u30E3\u30F3\u30AF\u30FB\u30AB\u30FC\u30C9\u3067${OPPN[o]}\u30681\u8A66\u5408`, how: "\u8A66\u5408\u3092\u6700\u5F8C\u307E\u3067\u3084\u308B\u3068\u30AF\u30EA\u30A2(\u52DD\u3061\u8CA0\u3051\u306F\u554F\u308F\u306A\u3044)", go: { game: "cards", opts: { cpu: o } }, check: { play: "cards", opp: o } });
        out.push({ type: "ca3", cats: ["chunk", "game"], time: "l", need: 3, title: "\u30C1\u30E3\u30F3\u30AF\u30FB\u30AB\u30FC\u30C9\u30673\u8A66\u5408", how: "\u76F8\u624B\u306F\u81EA\u7531\u30023\u8A66\u5408\u3092\u6700\u5F8C\u307E\u3067\u3084\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "cards" }, check: { play: "cards" } });
      }
      const st2 = unread((b) => b.src === "chunkchunk");
      if (st2.length) {
        const b = pick2(st2);
        out.push({ type: "rs", cats: ["read"], time: "s", title: `\u304A\u8A71\u300C${b.title}\u300D\u3092\u6700\u5F8C\u307E\u3067\u8AAD\u3080`, how: "\u8AAD\u3080\u753B\u9762\u3067\u6700\u5F8C\u306E\u6587\u307E\u3067\u9032\u3080\u3068\u30AF\u30EA\u30A2", go: { book: b.id }, check: { play: "cc.read", book: b.id } });
      }
      const rq = unread((b) => b.canRead && core2.books.hasQ(b));
      if (rq.length) {
        const b = pick2(rq);
        out.push({ type: "rq", cats: ["read"], time: "l", title: `\u300C${b.title}\u300D\u306E\u554F\u984C\u3092\u5168\u90E8\u89E3\u304F`, how: "\u30EA\u30FC\u30C7\u30A3\u30F3\u30B0\u3067\u554F\u984C\u306B\u5168\u90E8\u7B54\u3048\u3066\u300C\u7B54\u3048\u5408\u308F\u305B\u300D\u3059\u308B\u3068\u30AF\u30EA\u30A2(\u307E\u3061\u304C\u3063\u3066\u3044\u3066\u3082OK)", go: { book: b.id, view: "solve" }, check: { play: "cc.read", book: b.id, solved: true } });
      }
      return out;
    }
    function candidates(cat, time2) {
      const all = kinds(lv()), now = Date.now();
      return all.filter((x) => (cat === "any" ? !x.cats.every((c) => c === "game") : x.cats.includes(cat)) && (time2 === "any" || x.time === time2)).map((x) => [Math.min(14, (now - (H.kinds[x.type] || 0)) / DAY3) + Math.random() * 1.5, x]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    }
    function task() {
      if (!core2.books) return null;
      const ids2 = weeklyBooks(today());
      if (!ids2.length) return null;
      const b = core2.books.byId(ids2[(/* @__PURE__ */ new Date()).getDay() % ids2.length]);
      return b || null;
    }
    function taskWays(b) {
      const out = [];
      if (core2.books.hasQ(b)) out.push(["slow", "\u3058\u3063\u304F\u308A\u8AAD\u3080(\u30EA\u30FC\u30C7\u30A3\u30F3\u30B0\u3067\u554F\u984C\u3092\u89E3\u304F)", { kind: "task", type: "task", cats: ["read"], title: `\u4ECA\u65E5\u306E\u8AB2\u984C:\u300C${b.title}\u300D\u306E\u554F\u984C\u3092\u5168\u90E8\u89E3\u304F`, how: "\u30EA\u30FC\u30C7\u30A3\u30F3\u30B0\u3067\u554F\u984C\u306B\u5168\u90E8\u7B54\u3048\u3066\u300C\u7B54\u3048\u5408\u308F\u305B\u300D\u3059\u308B\u3068\u30AF\u30EA\u30A2(\u307E\u3061\u304C\u3063\u3066\u3044\u3066\u3082OK)", go: { book: b.id, view: "solve" }, check: { play: "cc.read", book: b.id, solved: true } }]);
      else out.push(["slow", "\u3058\u3063\u304F\u308A\u8AAD\u3080(\u30EA\u30FC\u30C7\u30A3\u30F3\u30B0)", { kind: "task", type: "task", cats: ["read"], title: `\u4ECA\u65E5\u306E\u8AB2\u984C:\u300C${b.title}\u300D\u3092\u6700\u5F8C\u306E\u6587\u307E\u3067\u8AAD\u3080`, how: "\u8AAD\u3080\u753B\u9762\u3067\u6700\u5F8C\u306E\u6587\u307E\u3067\u9032\u3080\u3068\u30AF\u30EA\u30A2", go: { book: b.id }, check: { play: "cc.read", book: b.id } }]);
      if (b.canStream && can("stream")) out.push(["game", "\u30B2\u30FC\u30E0\u3067\u8AAD\u3080(Story\u30DF\u30F3\u30B0\uFF01)", { kind: "task", type: "task", cats: ["read"], title: `\u4ECA\u65E5\u306E\u8AB2\u984C:\u300C${b.title}\u300D\u3092\u30B9\u30C8\u30DF\u30F3\u3067\u6700\u521D\u304B\u3089\u6700\u5F8C\u307E\u3067`, how: "\u30B9\u30C8\u30DF\u30F3\u30671\u6BB5\u76EE\u304B\u3089\u901A\u3057\u3067\u30AF\u30EA\u30A2\u3059\u308B\u3068\u30AF\u30EA\u30A2", go: { game: "stream", opts: { passage: b.pid, run: true } }, check: { play: "stream.read", passage: b.pid } }]);
      return out;
    }
    function begin(m) {
      M = { ...m, kind: m.kind || "pick", date: today(), at: Date.now(), done: 0, got: 0 };
      save();
      go(M);
    }
    function go(m) {
      if (m.go.book) {
        const b = core2.books.byId(m.go.book);
        core2.openGame("library", { tab: "weekly" });
        setTimeout(() => {
          if (!b) return;
          if (m.go.view === "solve") core2.books.solveIntro(() => core2.books.read(b, { view: "solve" }));
          else core2.books.read(b);
        }, 250);
      } else core2.openGame(m.go.game, m.go.opts || {});
    }
    const sheet = (html, bind) => core2.ui.sheet(html, bind);
    const btns = (list) => list.map(([k, n, cls]) => `<button class="cs-btn ${cls || ""}" data-v="${k}">${n}</button>`).join("");
    const on = (ov, close, map) => ov.querySelectorAll("[data-v]").forEach((b) => b.onclick = () => {
      close();
      map[b.dataset.v] && map[b.dataset.v]();
    });
    async function open(o = {}) {
      if (o.has) hasGame = o.has;
      if (core2.books) await core2.books.load();
      if (M && !M.done && M.date === today()) return sheet(`<h3>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</h3><p class="cs-note">\u3044\u307E\u306E\u30DF\u30C3\u30B7\u30E7\u30F3</p><div class="cs-mis"><b>${esc11(M.title)}</b><small>${esc11(M.how)}${M.need > 1 ? `(${M.got || 0}/${M.need})` : ""}</small></div>${btns([["go", "\u3064\u3065\u3051\u308B", "cs-go"], ["drop", "\u3084\u3081\u3066\u3001\u307B\u304B\u306E\u3053\u3068\u306B\u3059\u308B"]])}`, (ov, close) => on(ov, close, { go: () => go(M), drop: () => {
        M = null;
        save();
        open(o);
      } }));
      const t = task();
      if (t && !core2.member.today().task && !o.skipTask) {
        const ways = taskWays(t);
        return sheet(`<h3>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</h3><div class="cs-mis"><b>\u4ECA\u65E5\u306E\u8AB2\u984C:\u300C${esc11(t.title)}\u300D</b><small>${esc11(t.ja || "")} \u30FB \u30AF\u30EA\u30A2\u3067\u30B3\u30A4\u30F3 +${core2.member.coinPreview(core2.econ.daily.task)}</small></div><p class="cs-note">\u3069\u3046\u3084\u3063\u3066\u8AAD\u3080?</p>${btns([...ways.map((w) => [w[0], w[1], "cs-go"]), ["other", "\u307B\u304B\u306E\u3053\u3068\u3092\u3059\u308B"]])}`, (ov, close) => on(ov, close, { ...Object.fromEntries(ways.map((w) => [w[0], () => begin(w[2])])), other: () => open({ ...o, skipTask: true }) }));
      }
      mood();
    }
    function mood() {
      sheet(`<h3>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</h3><p class="cs-note">\u3069\u3093\u306A\u6C17\u5206?</p>${btns([["study", "\u52C9\u5F37\u6C17\u5206"], ["game", "\u904A\u3073\u6C17\u5206"], ["free", "\u81EA\u7531\u306B\u3059\u308B"]])}`, (ov, close) => on(ov, close, {
        study: () => time((t) => catSel(t)),
        game: () => time((t) => result("game", t, 0)),
        free: () => free()
      }));
    }
    function time(cb) {
      sheet(`<h3>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</h3><p class="cs-note">\u6642\u9593\u306F?</p>${btns([["s", "5\u5206\u4EE5\u5185"], ["l", "\u305D\u308C\u4EE5\u4E0A"], ["any", "\u6C7A\u3081\u3066\u306A\u3044"]])}`, (ov, close) => on(ov, close, { s: () => cb("s"), l: () => cb("l"), any: () => cb("any") }));
    }
    function catSel(t) {
      sheet(`<h3>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</h3><p class="cs-note">\u4F55\u3092\u52C9\u5F37\u3059\u308B?</p>${btns(CATS2.map((c) => [c.k, c.n]))}`, (ov, close) => on(ov, close, Object.fromEntries(CATS2.map((c) => [c.k, () => result(c.k, t, 0)]))));
    }
    function result(cat, t, i, shown) {
      const list = candidates(cat, t), seen = shown || [];
      const rest = list.filter((x) => !seen.includes(x.type)), m = rest[0] || list[i % Math.max(1, list.length)];
      if (!m) return sheet(`<h3>\u4ECA\u65E5\u306A\u306B\u3059\u308B?</h3><p class="cs-note">\u3053\u306E\u7D44\u307F\u5408\u308F\u305B\u3067\u3067\u304D\u308B\u3053\u3068\u304C\u3001\u3053\u306E\u30A2\u30D7\u30EA\u306B\u306F\u3042\u308A\u307E\u305B\u3093\u3002</p>${btns([["back", "\u3048\u3089\u3073\u306A\u304A\u3059"], ["free", "\u81EA\u7531\u306B\u3059\u308B"]])}`, (ov, close) => on(ov, close, { back: mood, free }));
      sheet(`<h3>\u3053\u308C\u3067\u3044\u3044?</h3><div class="cs-mis"><b>${esc11(m.title)}</b><small>${esc11(m.how)}</small></div>${btns([["ok", "\u306F\u3058\u3081\u308B", "cs-go"], ...list.length > 1 ? [["next", "\u307B\u304B\u306E\u306B\u3059\u308B"]] : [], ["back", "\u3048\u3089\u3073\u306A\u304A\u3059"]])}`, (ov, close) => on(ov, close, {
        ok: () => begin({ ...m, cat }),
        next: () => result(cat, t, i + 1, rest.length > 1 ? [...seen, m.type] : []),
        back: mood
      }));
    }
    function free() {
      const list = [];
      if (core2.to3D) list.push(["town", "3D\u306E\u753A\u3092\u6B69\u304F"]);
      list.push(["note", "\u81EA\u5B85\u306E\u52C9\u5F37\u30CE\u30FC\u30C8\u304B\u3089"]);
      if (!core2.to3D) list.push(["map", "\u5730\u56F3\u304B\u3089\u65BD\u8A2D\u3092\u9078\u3076"]);
      sheet(`<h3>\u81EA\u7531\u306B\u3059\u308B</h3><p class="cs-note">\u30DF\u30C3\u30B7\u30E7\u30F3\u306A\u3057\u3067\u3001\u597D\u304D\u306B\u904A\u3079\u307E\u3059(\u8A18\u9332\u306B\u306F\u5165\u308A\u307E\u3059)\u3002</p>${btns(list)}`, (ov, close) => on(ov, close, {
        town: () => to3DAt(),
        note: () => core2.study.open({ play: core2.openGame, has: hasGame, tab: "note" }),
        map: () => {
        }
      }));
    }
    function after(coins) {
      const last = M;
      sheet(`<h3>\u30DF\u30C3\u30B7\u30E7\u30F3\u30AF\u30EA\u30A2!</h3><div class="cs-mis"><b>${esc11(last.title)}</b><small>${coins ? `\u4ECA\u65E5\u306E\u8AB2\u984C\u306E\u30B3\u30A4\u30F3 +${coins}` : "\u3088\u304F\u3067\u304D\u307E\u3057\u305F"}</small></div><p class="cs-note">\u3053\u308C\u304B\u3089\u3069\u3046\u3057\u307E\u3059\u304B?</p>
      ${btns([["more", "\u3082\u3063\u3068\u3084\u308A\u305F\u3044(\u540C\u3058\u7CFB\u7D71)"], ["any", "\u30C6\u30AD\u30C8\u30FC\u306B\u304A\u3059\u3059\u3081\u3057\u3066\u307B\u3057\u3044"], ["free", "\u81EA\u7531\u306B\u904A\u3076"], ["coin", "\u3082\u3063\u3068\u30B3\u30A4\u30F3\u304C\u6B32\u3057\u3044"], ["rec", "\u81EA\u5206\u306E\u8A18\u9332\u3092\u898B\u308B"]])}`, (ov, close) => on(ov, close, {
        more: () => result(last.cat && last.cat !== "any" ? last.cat : (last.cats || ["any"])[0], "any", 0, [last.type]),
        any: () => result("any", "any", 0, [last.type]),
        free: () => free(),
        coin: () => coinWays(),
        rec: () => records()
      }));
    }
    function coinWays() {
      const d = core2.member.today(), E = core2.econ, list = [];
      if (d.cmLeft > 0) list.push(["cm", `CM\u3092\u898B\u308B(+${E.daily.cm.each}\u30FB\u4ECA\u65E5\u3042\u3068${d.cmLeft}\u56DE)`]);
      if (d.gameLeft > 0) list.push(["game", `\u30B2\u30FC\u30E0\u306E\u3054\u307B\u3046\u3073(\u4ECA\u65E5\u3042\u3068${d.gameLeft}\u679A\u307E\u3067)`]);
      if (!d.task && task()) list.push(["task", `\u4ECA\u65E5\u306E\u8AB2\u984C(+${E.daily.task})`]);
      const dd = /* @__PURE__ */ new Date(), omiKey = `${dd.getFullYear()}${dd.getMonth()}${dd.getDate()}`;
      let omiDone = false;
      try {
        omiDone = JSON.parse(localStorage.getItem("town:app:omikuji:day")) === omiKey;
      } catch (e) {
      }
      if (core2.to3D && !omiDone) list.push(["omi", "3D\u306E\u753A\u306E\u795E\u793E\u3067\u304A\u307F\u304F\u3058(1\u65E51\u56DE)"]);
      const home = core2.to3D ? [["home", "3D\u306E\u81EA\u5B85\u3078"], ["town", "3D\u306E\u753A\u3078"]] : [["map", "\u5730\u56F3\u3078\u3082\u3069\u308B"]];
      if (!list.length) {
        return sheet(`<h3>\u4ECA\u65E5\u306F\u3053\u3053\u307E\u3067</h3><p class="cs-note">\u4ECA\u65E5\u3082\u3089\u3048\u308B\u30B3\u30A4\u30F3\u306F\u3001\u3082\u3046\u5168\u90E8\u3082\u3089\u3044\u307E\u3057\u305F\u3002\u307E\u305F\u660E\u65E5!</p>${btns(home)}`, (ov, close) => on(ov, close, { home: toHome3D, town: () => to3DAt(), map: () => {
        } }));
      }
      sheet(`<h3>\u3082\u3063\u3068\u30B3\u30A4\u30F3\u304C\u6B32\u3057\u3044</h3><p class="cs-note">\u4ECA\u65E5\u307E\u3060\u3082\u3089\u3048\u308B\u3082\u306E</p>${btns(list)}`, (ov, close) => on(ov, close, {
        cm: () => {
          const g = core2.member.earn("cm");
          core2.ui.toast(g ? `\u30B3\u30A4\u30F3 +${g}(CM\u306F\u30A2\u30D7\u30EA\u306B\u3057\u305F\u3068\u304D\u306B\u672C\u7269\u3092\u5165\u308C\u307E\u3059)` : "\u4ECA\u65E5\u306F\u3082\u3046\u898B\u3089\u308C\u307E\u305B\u3093");
          setTimeout(coinWays, 600);
        },
        game: () => time((t) => result("game", t, 0)),
        task: () => open({}),
        omi: () => to3DAt((t) => {
          t.goToApp("omikuji");
          core2.ui.toast("\u304A\u3055\u3044\u305B\u3093\u7BB1\u306E\u524D\u3067\u3059\u3002\u300C\u304A\u307E\u3044\u308A\u3059\u308B\u300D\u3067\u304A\u307F\u304F\u3058\u304C\u5F15\u3051\u307E\u3059");
        })
      }));
    }
    async function to3DAt(fn) {
      try {
        core2.host.close();
      } catch (e) {
      }
      try {
        await core2.to3D();
      } catch (e) {
      }
      let n = 0;
      const tick = () => {
        const t = window.town3d;
        if (t && t.quickStart) {
          try {
            t.quickStart();
            fn && fn(t);
          } catch (e) {
            console.error(e);
          }
        } else if (n++ < 40) setTimeout(tick, 250);
      };
      setTimeout(tick, 300);
    }
    const toHome3D = () => to3DAt((t) => t.openApp("home"));
    function records() {
      const json3 = (v) => {
        if (typeof v !== "string") return v;
        try {
          return JSON.parse(v);
        } catch (e) {
          return null;
        }
      };
      const sv = json3(createStore("stream").get("chunkstream.v1")) || {}, cs = json3(createStore("chunkchunk").get("ccs3-settings")) || {}, vs = createStore("cards").get("vs") || {};
      const runs = Object.entries(sv.best || {}).filter(([, b]) => b && b.run).map(([id, b]) => `<li><span>\u30B9\u30C8\u30DF\u30F3 ${esc11(id)} \u901A\u3057</span><b>${b.run.time}\u79D2 ${b.run.rank}</b></li>`);
      const chal = Object.entries(cs.bestTimed || {}).flatMap(([band, o]) => Object.entries(o || {}).map(([sec, v]) => `<li><span>\u30C1\u30E3\u30EC\u30F3\u30B8 ${sec}\u79D2(${esc11(band)})</span><b>${v}\u70B9</b></li>`));
      const cards = Object.entries(vs).map(([id, r]) => `<li><span>\u30AB\u30FC\u30C9 ${esc11(OPPN[id] || id)}</span><b>${r.w}\u52DD ${r.l}\u6557</b></li>`);
      const sc = core2.level ? core2.level.score() : null;
      sheet(`<h3>\u81EA\u5206\u306E\u8A18\u9332</h3>${sc ? `<ul class="cs-stat"><li><span>\u7DCF\u5408</span><b>${sc.total}\u70B9 \u30FB ${sc.rank}</b></li><li><span>\u30AF\u30EA\u30A2\u3057\u305F\u30DF\u30C3\u30B7\u30E7\u30F3</span><b>${H.cleared || 0}\u500B</b></li></ul>` : ""}
      <ul class="cs-stat">${[...runs, ...chal, ...cards].join("") || "<li><span>\u307E\u3060\u8A18\u9332\u304C\u3042\u308A\u307E\u305B\u3093</span></li>"}</ul><p class="cs-note">\u307F\u3093\u306A\u3068\u306E\u30E9\u30F3\u30AD\u30F3\u30B0\u306F\u3001\u30A2\u30AB\u30A6\u30F3\u30C8\u3068\u3064\u306A\u3044\u3060\u3042\u3068\u306B\u51FA\u307E\u3059\u3002</p>`);
    }
    return { open, after, current: () => M, cleared: () => H.cleared || 0, clear() {
      M = null;
      save();
    }, onChange(f) {
      subs.add(f);
      return () => subs.delete(f);
    } };
  }

  // core/index.js
  function createCore(config) {
    const base2 = config.base || "./";
    const core2 = { config, base: base2 };
    core2.settings = createSettings(config.theme);
    core2.speech = createSpeech(core2.settings, (message) => core2.ui?.toast(message));
    core2.sound = createSound(core2.settings);
    core2.rights = createRights(config.grants || []);
    core2.events = createEvents();
    core2.wallet = createWallet();
    core2.member = createMember(core2.wallet, { toast: (t) => core2.ui && core2.ui.toast(t) });
    core2.profile = createProfile(core2.events, base2, () => core2.daylog);
    core2.cloud = createCloud(core2.member);
    core2.openGame = null;
    core2.eigo = createEigoInbox();
    core2.notebook = createNotebook();
    importOld(core2.notebook);
    core2.record = createRecord(core2.events, core2.notebook);
    core2.daylog = createDayLog(core2);
    core2.learn = createLearn(core2.events);
    core2.ui = createUI(core2);
    core2.study = createStudy(core2);
    core2.roletest = createRoleTest(core2);
    core2.drill = createDrill(core2);
    core2.econ = ECON;
    core2.ai = createAI();
    core2.level = createLevel(core2);
    core2.useit = createUseit(core2);
    core2.mission = createMission(core2);
    core2.review = createReview(core2);
    core2.aloud = createAloud(core2);
    core2.today = createToday(core2);
    core2.admin = createAdmin(core2);
    core2.to3D = null;
    core2.dict = createDict(base2);
    core2.reader = createReader(core2);
    const layer = document.createElement("div");
    layer.className = "cs-layer";
    layer.hidden = true;
    const back = document.createElement("button");
    back.className = "cs-back";
    back.hidden = true;
    back.textContent = config.backLabel || "\u2190 \u3082\u3069\u308B";
    document.body.append(layer, back);
    core2.host = createHost(core2, layer, back);
    return core2;
  }

  // games/chunkrace/game.js
  var game_default = {
    id: "chunkrace",
    name: "\u30C1\u30E3\u30F3\u30AF\u30EC\u30FC\u30B9",
    right: "game:chunkrace",
    async mount(el, ctx) {
      await ctx.loadScript(ctx.base + "race.js");
      if (!el.isConnected) return;
      const base2 = ctx.base, core2 = ctx.core, btn = document.querySelector('button[aria-label="\u52C9\u5F37\u30CE\u30FC\u30C8"]');
      const prev = btn?.style.display;
      const datum = (p) => ({ kind: p.word ? "word" : "sentence", en: p.word || /[.?!]$/.test(p.phrase) ? p.phrase : p.phrase + "!", ja: p.ja, src: "\u30C1\u30E3\u30F3\u30AF\u30EC\u30FC\u30B9" });
      const instance = window.ChunkRace3D.mount(el, {
        base: base2,
        rev: window.__APP__?.build,
        read: () => ctx.store.get("progress-v1"),
        write: (v) => ctx.store.set("progress-v1", v),
        sound: ctx.sound,
        speech: ctx.speech,
        learn: (p) => core2.daylog?.addWord(datum(p)),
        note: (p) => core2.notebook.add({ ...datum(p), kind: p.word ? "word" : "short" }),
        start: (d) => ctx.report("raceStart", d),
        finish: (d) => ctx.report("done", { play: "gamebox.en", game: "race", min: Math.round(d.seconds / 6) / 10, ...d }),
        screen: (k) => {
          if (btn) btn.style.display = k === "menu" ? prev : "none";
        }
      });
      return { unmount() {
        if (btn) btn.style.display = prev;
        instance.unmount();
      } };
    }
  };

  // games/index.js
  var GAMES = { chunkrace: game_default };

  // apps/solo/main.js
  var app = window.__APP__;
  var core = createCore({ ...app, backButton: false });
  document.body.style.background = "#0b1626";
  core.openGame = (g, o) => {
    if (!GAMES[g]) {
      core.ui.toast("\u3053\u306E\u30A2\u30D7\u30EA\u306B\u306F\u300C" + g + "\u300D\u304C\u5165\u3063\u3066\u3044\u307E\u305B\u3093");
      return;
    }
    Promise.resolve(core.host.open(GAMES[g], o || {})).catch((e) => {
      console.error(e);
      core.ui.toast("\u958B\u3051\u307E\u305B\u3093\u3067\u3057\u305F:" + String(e && e.message || e).slice(0, 80));
    });
  };
  core.host.open(GAMES[app.games[0]], app.opts || {});
  {
    const b = document.createElement("button");
    b.textContent = "\u{1F4D2}";
    b.setAttribute("aria-label", "\u52C9\u5F37\u30CE\u30FC\u30C8");
    b.style.cssText = "position:fixed;right:0;top:46%;z-index:2147483000;width:34px;height:46px;border:0;border-radius:12px 0 0 12px;background:#ffc93ccc;font-size:20px;line-height:1;padding:0;box-shadow:-2px 2px 8px #0004";
    b.onclick = () => core.drill.open({});
    document.body.appendChild(b);
  }
})();
