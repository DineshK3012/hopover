// Hopover app runtime: renders the design kit's .dc screens.
// Minimal renderer for .dc.html: {{holes}}, sc-if, sc-for, onX handlers, state/setState.
(function () {
  function lookup(path, scope) {
    path = path.trim();
    if (path === "true") return true; if (path === "false") return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
    if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
    return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), scope);
  }
  const WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/, ANY = /\{\{\s*([^}]+?)\s*\}\}/g;
  function process(node, scope) {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) { if (ANY.test(child.data)) child.data = child.data.replace(ANY, (_, p) => { const v = lookup(p, scope); return v == null ? "" : v; }); continue; }
      if (child.nodeType !== 1) continue;
      const tag = child.tagName.toLowerCase();
      if (tag === "script" || tag === "style") continue;
      if (tag === "sc-for") {
        const list = lookup((child.getAttribute("list").match(WHOLE) || [, ""])[1], scope) || [];
        const as = child.getAttribute("as") || "item"; const frag = document.createDocumentFragment();
        list.forEach((it, i) => { const wrap = document.createElement("div"); wrap.innerHTML = child.innerHTML; process(wrap, Object.assign(Object.create(scope), { [as]: it, $index: i })); while (wrap.firstChild) frag.appendChild(wrap.firstChild); });
        child.replaceWith(frag); continue;
      }
      if (tag === "sc-if") {
        const m = (child.getAttribute("value") || "").match(WHOLE); const ok = m ? !!lookup(m[1], scope) : false;
        if (!ok) { child.remove(); continue; }
        process(child, scope); child.replaceWith(...child.childNodes); continue;
      }
      for (const a of [...child.attributes]) {
        if (!a.value.includes("{{")) continue;
        const m = a.value.match(WHOLE);
        if (/^on[A-Z]/.test(a.name) || /^on[a-z]/.test(a.name) && m) {
          const fn = m ? lookup(m[1], scope) : null; child.removeAttribute(a.name);
          const ev = a.name.slice(2).toLowerCase().replace("doubleclick", "dblclick");
          if (typeof fn === "function") child.addEventListener(ev === "change" && /input|textarea/i.test(tag) ? "input" : ev, e => { if (ev === "click" && child.tagName === "A" && !child.getAttribute("href")) e.preventDefault(); fn(e); });
          continue;
        }
        if (m) { const v = lookup(m[1], scope); if (v === false || v == null) child.removeAttribute(a.name); else if (a.name === "value") child.value = v; else child.setAttribute(a.name, v === true ? "" : v); }
        else child.setAttribute(a.name, a.value.replace(ANY, (_, p) => { const v = lookup(p, scope); return v == null ? "" : v; }));
      }
      process(child, scope);
    }
  }
  function boot() {
    const xdc = document.querySelector("x-dc"); if (!xdc) return;
    xdc.style.display = "contents";
    const helmet = xdc.querySelector("helmet"); if (helmet) { [...helmet.children].forEach(n => document.head.appendChild(n)); helmet.remove(); }
    const tpl = xdc.innerHTML; const sc = document.querySelector("script[data-dc-script]");
    let props = {}; try { const dp = JSON.parse(sc.getAttribute("data-props") || "{}"); for (const k in dp) if (k[0] !== "$" && dp[k] && "default" in dp[k]) props[k] = dp[k].default; } catch (e) {}
    class DCLogic { constructor(p) { this.props = p; this.state = {}; } setState(u) { Object.assign(this.state, typeof u === "function" ? u(this.state) : u); if (window.__saveState) window.__saveState(this.state); render(); } forceUpdate() { render(); } }
    let inst;
    try { const C = new Function("DCLogic", sc.textContent + "\nreturn Component;")(DCLogic); inst = new C(props); if (window.__restoreState) Object.assign(inst.state, window.__restoreState()); } catch (e) { console.error("DC script error", e); window.__dcError = String(e); return; }
    function render() {
      const all = [...xdc.querySelectorAll("*")], keep = all.map((el, i) => el.scrollTop > 0 ? [i, el.scrollTop] : null).filter(Boolean);
      if (window.__rendered) document.documentElement.classList.add("re");
      xdc.innerHTML = tpl; try { process(xdc, inst.renderVals() || {}); } catch (e) { console.error("render error", e); window.__dcError = String(e); }
      const now = [...xdc.querySelectorAll("*")]; keep.forEach(([i, t]) => { if (now[i]) now[i].scrollTop = t; });
      window.__rendered = true; if (window.__afterRender) window.__afterRender();
    }
    window.__dcInst = inst; render(); try { inst.componentDidMount && inst.componentDidMount(); } catch (e) {}
    window.__dcReady = true;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
