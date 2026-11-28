/* Engine UI interaction tests - generic across catalog apps.
   Requires window.APP_CONFIG + CATALOG loaded. Results appended for dump-dom. */
(function () {
  function report(name, ok) {
    var d = document.createElement("div");
    d.className = "ui-test";
    d.textContent = (ok ? "PASS " : "FAIL ") + name;
    document.body.appendChild(d);
  }
  window.addEventListener("load", function () {
    try { localStorage.clear(); } catch (e) {}
    location.hash = "#/";
    var cfg = window.APP_CONFIG;

    setTimeout(function () {
      var cards = document.querySelectorAll("article.card");
      report("catalog renders cards", cards.length > 0);
      var total = cards.length;

      // Search narrows results
      var q = document.getElementById("q");
      var firstName = window.CATALOG[0].name.split(" ")[0];
      q.value = firstName;
      q.dispatchEvent(new Event("input"));
      var filtered = document.querySelectorAll("article.card");
      report("search narrows results", filtered.length > 0 && filtered.length <= total);
      q.value = "zzz-no-such-entry-zzz";
      q.dispatchEvent(new Event("input"));
      report("search no-match state", document.querySelectorAll("article.card").length === 0);
      q.value = "";
      q.dispatchEvent(new Event("input"));

      // Category chip filters
      var chips = document.querySelectorAll(".chip");
      var catChip = null;
      chips.forEach(function (c) { if (!catChip && c.textContent !== "All" && c.getAttribute("aria-pressed") === "false") catChip = c; });
      if (catChip) {
        var label = catChip.textContent;
        catChip.click();
        var after = document.querySelectorAll("article.card").length;
        report("chip filter applies (" + label + ")", after > 0 && after < total);
        // reset via All chip of the same row
        var row = catChip.closest(".chip-row");
        var allBtn = null;
        row.querySelectorAll(".chip").forEach(function (c) { if (c.textContent === "All") allBtn = c; });
        if (allBtn) allBtn.click();
      } else report("chip filter applies", false);

      // Detail route renders
      var id = window.CATALOG[0].id;
      location.hash = "#/item/" + encodeURIComponent(id);
      setTimeout(function () {
        var detail = document.querySelector(".detail-card");
        report("detail page renders", !!detail);
        report("detail shows entry name", detail && detail.textContent.indexOf(window.CATALOG[0].name) >= 0);
        report("detail shows last checked", detail && detail.textContent.indexOf("2026-11-28") >= 0);

        // Favorite from detail, then favorites view
        var favBtn = null;
        document.querySelectorAll("button").forEach(function (b) { if (b.textContent.indexOf("favorite") >= 0 || b.textContent.indexOf("Save") >= 0) favBtn = b; });
        if (favBtn) {
          favBtn.click();
          var stored = localStorage.getItem(cfg.storageKey + ":favorites") || localStorage.getItem(cfg.storageKey) || "";
          report("favorite persisted to localStorage", localStorage.length > 0);
          location.hash = "#/favorites";
          setTimeout(function () {
            var favCards = document.querySelectorAll("article.card");
            report("favorites view shows saved entry", favCards.length === 1);
            report("DONE", true);
          }, 50);
        } else {
          report("favorite button found", false);
          report("DONE", true);
        }
      }, 50);
    }, 50);
  });
})();
