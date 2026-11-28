/* Shared catalog engine. Driven by window.APP_CONFIG and window.CATALOG (data.js). */
(function () {
  "use strict";

  var cfg = window.APP_CONFIG;
  var filterField = cfg.filterField || "pricing";
  var catalog = window.CATALOG || [];
  var store = safeStore(cfg.storageKey);

  function safeStore(key) {
    var mem = {};
    try {
      var t = "__t" + key;
      window.localStorage.setItem(t, "1");
      window.localStorage.removeItem(t);
      return {
        get: function (k, d) {
          try {
            var v = window.localStorage.getItem(key + ":" + k);
            return v === null ? d : JSON.parse(v);
          } catch (e) { return d; }
        },
        set: function (k, v) {
          try { window.localStorage.setItem(key + ":" + k, JSON.stringify(v)); } catch (e) {}
        },
        remove: function (k) {
          try { window.localStorage.removeItem(key + ":" + k); } catch (e) {}
        }
      };
    } catch (e) {
      return {
        get: function (k, d) { return (k in mem) ? mem[k] : d; },
        set: function (k, v) { mem[k] = v; },
        remove: function (k) { delete mem[k]; }
      };
    }
  }

  var state = {
    q: "",
    cat: "all",
    filter: "all",
    tech: "all",
    sort: "az",
    view: "catalog"
  };

  var favs = new Set(store.get("favorites", []));
  var statuses = store.get("statuses", {});
  var notes = store.get("notes", {});
  var compareSet = store.get("compare", []);

  function saveFavs() { store.set("favorites", Array.from(favs)); }
  function saveStatuses() { store.set("statuses", statuses); }
  function saveNotes() { store.set("notes", notes); }
  function saveCompare() { store.set("compare", compareSet); }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "html") n.innerHTML = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function byId(id) { return catalog.find(function (x) { return x.id === id; }); }

  function pricingLabel(item) {
    var map = cfg.pricingLabels || {};
    return map[item[filterField]] || item[filterField] || "Unverified";
  }

  function pricingClass(item) {
    if (filterField === "pricing" && !item.pricingVerified) return "pricing-unverified";
    if (filterField !== "pricing") return "pricing-type";
    return "pricing-" + String(item[filterField] || "unverified").replace(/_/g, "-");
  }

  function matches(item) {
    var q = state.q.trim().toLowerCase();
    if (q) {
      var hay = [item.name, item.desc, (item.uses || []).join(" "), (item.tech || []).join(" "), (item.cats || []).join(" ")].join(" ").toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    if (state.cat !== "all" && (item.cats || []).indexOf(state.cat) === -1) return false;
    if (state.filter !== "all") {
      if (state.filter === "favorites" && !favs.has(item.id)) return false;
      else if (state.filter !== "favorites" && item[filterField] !== state.filter) return false;
    }
    if (state.tech !== "all" && (item.tech || []).indexOf(state.tech) === -1) return false;
    return true;
  }

  function sortItems(items) {
    var s = state.sort;
    var arr = items.slice();
    if (s === "az") arr.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (s === "za") arr.sort(function (a, b) { return b.name.localeCompare(a.name); });
    return arr;
  }

  function categories() {
    var set = {};
    catalog.forEach(function (i) { (i.cats || []).forEach(function (c) { set[c] = true; }); });
    return Object.keys(set).sort();
  }

  function techs() {
    var set = {};
    catalog.forEach(function (i) { (i.tech || []).forEach(function (c) { set[c] = true; }); });
    return Object.keys(set).sort();
  }

  /* ---------- rendering ---------- */

  function render() {
    var route = location.hash || "#/";
    var app = document.getElementById("app");
    app.innerHTML = "";
    var m;
    if ((m = route.match(/^#\/item\/(.+)$/))) {
      renderDetail(app, decodeURIComponent(m[1]));
    } else if (route === "#/favorites") {
      renderCatalog(app, "favorites");
    } else if (route === "#/compare" && cfg.features.compare) {
      renderCompare(app);
    } else {
      renderCatalog(app, "catalog");
    }
    updateNav(route);
  }

  function updateNav(route) {
    document.querySelectorAll(".main-nav a").forEach(function (a) {
      var href = a.getAttribute("href");
      var current = (href === "#/compare" && route === "#/compare") ||
        (href === "#/favorites" && route === "#/favorites") ||
        (href === "#/" && (route === "#/" || route === ""));
      if (current) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    var badge = document.getElementById("fav-badge");
    if (badge) badge.textContent = String(favs.size);
  }

  function renderCatalog(app, view) {
    state.view = view;
    app.appendChild(renderHero(view));
    app.appendChild(renderControls());
    var items = catalog.filter(function (i) {
      if (view === "favorites" && !favs.has(i.id)) return false;
      return matches(i);
    });
    items = sortItems(items);

    var line = el("div", { class: "result-line", role: "status" });
    line.textContent = items.length + " of " + catalog.length + " " + cfg.nounPlural +
      (view === "favorites" ? " in your favorites (saved in this browser only)" : " shown");
    var wrap = el("div", { class: "controls" }, [line]);
    app.appendChild(wrap);

    if (items.length === 0) {
      var empty = el("div", { class: "empty" }, [
        el("h3", { text: view === "favorites" ? "No favorites yet" : "Nothing matches" }),
        el("p", { text: view === "favorites"
          ? "Save " + cfg.nounPlural + " with the star button and they will show up here."
          : "Try a different search term or clear the filters." })
      ]);
      app.appendChild(empty);
      return;
    }
    var grid = el("div", { class: "grid" });
    items.forEach(function (item) { grid.appendChild(renderCard(item)); });
    app.appendChild(grid);
  }

  function renderHero(view) {
    var hero = el("section", { class: "hero" });
    hero.appendChild(el("h2", { text: view === "favorites" ? "Your favorites" : cfg.heroTitle }));
    hero.appendChild(el("p", { text: view === "favorites"
      ? "Saved only in this browser (localStorage). Clearing browser data removes them."
      : cfg.heroText }));
    if (view !== "favorites") hero.appendChild(el("p", { class: "honesty", text: cfg.honesty }));
    return hero;
  }

  function renderControls() {
    var c = el("section", { class: "controls", "aria-label": "Search and filters" });

    var row1 = el("div", { class: "controls-row" });
    var sw = el("div", { class: "search-wrap" });
    var input = el("input", {
      type: "search", id: "q", placeholder: cfg.searchPlaceholder,
      "aria-label": "Search " + cfg.nounPlural, value: state.q
    });
    input.addEventListener("input", function () { state.q = input.value; render(); });
    sw.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
    sw.appendChild(input);
    row1.appendChild(sw);

    var sort = el("select", { "aria-label": "Sort" });
    [["az", "A to Z"], ["za", "Z to A"]].forEach(function (o) {
      var op = el("option", { value: o[0], text: o[1] });
      if (state.sort === o[0]) op.selected = true;
      sort.appendChild(op);
    });
    sort.addEventListener("change", function () { state.sort = sort.value; render(); });
    row1.appendChild(sort);
    c.appendChild(row1);

    var cats = categories();
    if (cats.length) {
      var row2 = el("div", { class: "chip-row", role: "group", "aria-label": "Category filter" });
      row2.appendChild(el("span", { class: "chip-label", text: "Category:" }));
      row2.appendChild(catChip("all", "All"));
      cats.forEach(function (cat) { row2.appendChild(catChip(cat, cat)); });
      c.appendChild(row2);
    }

    if (cfg.features.pricingFilter) {
      var row3 = el("div", { class: "chip-row", role: "group", "aria-label": cfg.filterLabel + " filter" });
      row3.appendChild(el("span", { class: "chip-label", text: cfg.filterLabel + ":" }));
      row3.appendChild(filterChip("all", "All"));
      Object.keys(cfg.pricingLabels).forEach(function (p) {
        row3.appendChild(filterChip(p, cfg.pricingLabels[p]));
      });
      c.appendChild(row3);
    }

    if (cfg.features.techFilter) {
      var ts = techs();
      if (ts.length) {
        var row4 = el("div", { class: "controls-row" });
        var sel = el("select", { "aria-label": "Technology filter" });
        sel.appendChild(el("option", { value: "all", text: "All technologies" }));
        ts.forEach(function (t) {
          var op = el("option", { value: t, text: t });
          if (state.tech === t) op.selected = true;
          sel.appendChild(op);
        });
        sel.addEventListener("change", function () { state.tech = sel.value; render(); });
        row4.appendChild(sel);
        c.appendChild(row4);
      }
    }

    var hasFilters = state.q || state.cat !== "all" || state.filter !== "all" || state.tech !== "all";
    if (hasFilters) {
      var clr = el("button", { class: "clear-filters", type: "button", text: "Clear all filters" });
      clr.addEventListener("click", function () {
        state.q = ""; state.cat = "all"; state.filter = "all"; state.tech = "all"; render();
      });
      c.appendChild(clr);
    }
    return c;
  }

  function catChip(cat, label) {
    var b = el("button", { class: "chip", type: "button", text: label, "aria-pressed": String(state.cat === cat) });
    b.addEventListener("click", function () { state.cat = cat; render(); });
    return b;
  }

  function filterChip(p, label) {
    var b = el("button", { class: "chip", type: "button", text: label, "aria-pressed": String(state.filter === p) });
    b.addEventListener("click", function () { state.filter = p; render(); });
    return b;
  }

  function renderCard(item) {
    var card = el("article", { class: "card" });
    var h = el("h3");
    var link = el("a", { href: "#/item/" + encodeURIComponent(item.id), text: item.name });
    h.appendChild(link);
    card.appendChild(h);

    if (item[filterField]) {
      card.appendChild(el("span", {
        class: "pricing-pill " + pricingClass(item),
        text: pricingLabel(item) + (filterField === "pricing" && !item.pricingVerified ? " (unverified)" : "")
      }));
    }

    card.appendChild(el("p", { class: "desc", text: item.desc }));

    var tags = el("div", { class: "tag-row" });
    (item.cats || []).slice(0, 3).forEach(function (t) { tags.appendChild(el("span", { class: "tag", text: t })); });
    (item.tech || []).slice(0, 3).forEach(function (t) { tags.appendChild(el("span", { class: "tag", text: t })); });
    card.appendChild(tags);

    var actions = el("div", { class: "actions" });
    var open = el("a", { class: "btn primary", href: "#/item/" + encodeURIComponent(item.id), text: "Details" });
    actions.appendChild(open);

    var fav = el("button", {
      class: "btn icon" + (favs.has(item.id) ? " fav-active" : ""),
      type: "button",
      "aria-pressed": String(favs.has(item.id)),
      "aria-label": (favs.has(item.id) ? "Remove " : "Save ") + item.name + " as favorite",
      title: "Favorite",
      text: favs.has(item.id) ? "★" : "☆"
    });
    fav.addEventListener("click", function () {
      if (favs.has(item.id)) favs.delete(item.id); else favs.add(item.id);
      saveFavs(); render();
    });
    actions.appendChild(fav);

    if (cfg.features.compare) {
      var inCompare = compareSet.indexOf(item.id) !== -1;
      var cmp = el("button", {
        class: "btn", type: "button", "aria-pressed": String(inCompare),
        text: inCompare ? "In compare" : "Compare"
      });
      cmp.addEventListener("click", function () {
        var i = compareSet.indexOf(item.id);
        if (i !== -1) compareSet.splice(i, 1);
        else {
          if (compareSet.length >= 3) { alert("You can compare up to 3 " + cfg.nounPlural + " at once."); return; }
          compareSet.push(item.id);
        }
        saveCompare(); render();
      });
      actions.appendChild(cmp);
    }
    card.appendChild(actions);
    return card;
  }

  function field(dl, label, valueNodes) {
    dl.appendChild(el("dt", { text: label }));
    var dd = el("dd");
    (Array.isArray(valueNodes) ? valueNodes : [valueNodes]).forEach(function (v) {
      dd.appendChild(typeof v === "string" ? document.createTextNode(v) : v);
    });
    dl.appendChild(dd);
  }

  function renderDetail(app, id) {
    var item = byId(id);
    if (!item) {
      app.appendChild(el("div", { class: "empty" }, [
        el("h3", { text: "Not found" }),
        el("p", { text: "This entry does not exist." }),
        el("a", { class: "btn", href: "#/", text: "Back to catalog" })
      ]));
      return;
    }
    var d = el("section", { class: "detail" });
    var back = el("a", { class: "btn", href: "#/", text: "← Back to catalog" });
    d.appendChild(back);
    var card = el("div", { class: "detail-card" });
    card.appendChild(el("h2", { text: item.name }));
    if (item[filterField]) {
      card.appendChild(el("span", {
        class: "pricing-pill " + pricingClass(item),
        text: pricingLabel(item) + (filterField === "pricing" && !item.pricingVerified ? " (not confirmed on the official site)" : "")
      }));
    }
    card.appendChild(el("p", { text: item.desc }));

    var dl = el("dl", { class: "detail-meta" });
    if (item.cats && item.cats.length) field(dl, cfg.catFieldLabel || "Categories", item.cats.join(", "));
    if (item.pricingNote) field(dl, "Free plan details", item.pricingNote);
    if (item.uses && item.uses.length) field(dl, "Good for", item.uses.join(", "));
    if (item.platforms && item.platforms.length) field(dl, "Platforms", item.platforms.join(", "));
    if (item.tech && item.tech.length) field(dl, "Technologies", item.tech.join(", "));
    if (item.type) field(dl, "Project type", item.role ? pricingLabel(item) + " - " + item.role : item.type);
    if (item.level) field(dl, "Learning level (rough guidance)", item.level);
    if (item.creator) field(dl, "Created by", item.creator);
    if (item.learn) field(dl, "What you can learn from it", item.learn);
    if (item.license) field(dl, "License", item.license);
    if (item.url) {
      var a = el("a", { href: item.url, rel: "noopener noreferrer", target: "_blank", text: item.urlLabel || "Official website" });
      field(dl, item.urlFieldLabel || "Official link", [a]);
    }
    field(dl, "Last checked", item.checked || "Unknown");
    card.appendChild(dl);

    (cfg.detailNotices || []).forEach(function (n) {
      card.appendChild(el("p", { class: "notice", text: n }));
    });
    if (filterField === "pricing" && item.pricing && !item.pricingVerified) {
      card.appendChild(el("p", { class: "notice", text: "We could not confirm the pricing model on the official site during our check. Verify it yourself before relying on it." }));
    }

    var actions = el("div", { class: "actions", style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px" });
    if (item.url) actions.appendChild(el("a", { class: "btn primary", href: item.url, rel: "noopener noreferrer", target: "_blank", text: item.urlCta || "Open official site" }));
    var fav = el("button", { class: "btn", type: "button", "aria-pressed": String(favs.has(item.id)), text: favs.has(item.id) ? "★ Saved" : "☆ Save to favorites" });
    fav.addEventListener("click", function () {
      if (favs.has(item.id)) favs.delete(item.id); else favs.add(item.id);
      saveFavs(); render();
    });
    actions.appendChild(fav);
    card.appendChild(actions);

    if (cfg.statuses && cfg.statuses.length) {
      var sg = el("div", { class: "status-group", role: "group", "aria-label": "Your status for this entry" });
      sg.appendChild(el("span", { class: "chip-label", text: "Your status:" }));
      cfg.statuses.forEach(function (s) {
        var b = el("button", { class: "chip", type: "button", text: s, "aria-pressed": String(statuses[item.id] === s) });
        b.addEventListener("click", function () {
          if (statuses[item.id] === s) delete statuses[item.id]; else statuses[item.id] = s;
          saveStatuses(); render();
        });
        sg.appendChild(b);
      });
      card.appendChild(sg);
    }

    if (cfg.features.notes) {
      card.appendChild(el("label", { for: "note", text: "Your note (saved in this browser only)" }));
      var ta = el("textarea", { class: "note-box", id: "note" });
      ta.value = notes[item.id] || "";
      ta.addEventListener("change", function () {
        if (ta.value.trim()) notes[item.id] = ta.value; else delete notes[item.id];
        saveNotes();
      });
      card.appendChild(ta);
    }

    d.appendChild(card);
    app.appendChild(d);
  }

  function renderCompare(app) {
    var d = el("section", { class: "detail" });
    d.appendChild(el("a", { class: "btn", href: "#/", text: "← Back to catalog" }));
    var card = el("div", { class: "detail-card" });
    card.appendChild(el("h2", { text: "Compare " + cfg.nounPlural }));
    var items = compareSet.map(byId).filter(Boolean);
    if (items.length < 2) {
      card.appendChild(el("p", { text: "Pick at least 2 " + cfg.nounPlural + " with the Compare button to see them side by side (up to 3)." }));
      d.appendChild(card); app.appendChild(d); return;
    }
    var wrap = el("div", { class: "compare-wrap" });
    var table = el("table", { class: "compare-table" });
    var thead = el("thead");
    var trh = el("tr");
    trh.appendChild(el("th", { text: "" }));
    items.forEach(function (i) { trh.appendChild(el("th", { scope: "col", text: i.name })); });
    thead.appendChild(trh);
    table.appendChild(thead);
    var tbody = el("tbody");
    var rows = [
      ["Category", function (i) { return (i.cats || []).join(", ") || "—"; }],
      ["Pricing model", function (i) { return pricingLabel(i) + (i.pricingVerified ? "" : " (unverified)"); }],
      ["Free plan details", function (i) { return i.pricingNote || "Not verified"; }],
      ["Good for", function (i) { return (i.uses || []).join(", ") || "—"; }],
      ["Platforms", function (i) { return (i.platforms || []).join(", ") || "—"; }]
    ];
    rows.forEach(function (r) {
      var tr = el("tr");
      tr.appendChild(el("th", { scope: "row", text: r[0] }));
      items.forEach(function (i) { tr.appendChild(el("td", { text: r[1](i) })); });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);
    card.appendChild(el("p", { class: "notice", text: "Comparison only covers fields we have data for. Missing or unverified fields are marked instead of guessed." }));
    d.appendChild(card);
    app.appendChild(d);
  }

  document.getElementById("brand-name").textContent = cfg.appName;
  document.getElementById("brand-tag").textContent = cfg.tagline;
  document.title = cfg.appName + " - " + cfg.tagline;
  var nav = document.getElementById("nav");
  nav.appendChild(el("a", { href: "#/", text: "Catalog" }));
  var favLink = el("a", { href: "#/favorites", text: "Favorites " });
  favLink.appendChild(el("span", { class: "badge", id: "fav-badge", text: String(favs.size) }));
  nav.appendChild(favLink);
  if (cfg.features.compare) nav.appendChild(el("a", { href: "#/compare", text: "Compare" }));
  document.getElementById("footer-note").textContent = cfg.footerNote;

  window.addEventListener("hashchange", render);
  render();
})();
