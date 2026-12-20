/*
 * "Copy scenario" buttons for NCRPG.
 *
 * Copies a scenario's text, from "I would like to ..." to the end of the
 * [CRITICAL SYSTEM DIRECTIVES FOR GM & BUDDY] (the end of the file), so it can
 * be pasted into a new chat in one go.
 *
 * Buttons are added automatically:
 *   - on the index page, next to every link to a page in Scenario/
 *   - at the top of every scenario page, under its title
 *
 * The text comes from Scenario/scenarios.json, which Jekyll builds from the
 * Markdown source of every scenario, so nothing has to be added to the
 * scenario files themselves.
 */
(function () {
  "use strict";

  var START_MARKER = "I would like to";
  var LABEL = "\uD83D\uDCCB Copy scenario";
  var LABEL_COPIED = "\u2705 Copied!";
  var LABEL_ERROR = "Copy failed";
  var SITE_HOST = "nyorogiraffe.github.io"; // index links use absolute URLs
  var HINT_COPIED = "Paste it into a new chat to start.";

  var script = document.currentScript;
  var jsonUrl = script && script.getAttribute("data-scenarios");
  var dataPromise = null;
  var data = null;

  function loadData() {
    if (!dataPromise) {
      dataPromise = fetch(jsonUrl, { cache: "no-cache" })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function (json) {
          data = json;
          return json;
        });
    }
    return dataPromise;
  }

  function extract(raw) {
    if (typeof raw !== "string") return null;
    var text = raw.replace(/\r\n?/g, "\n");
    var start = text.indexOf(START_MARKER);
    if (start < 0) return null;
    return text.slice(start).replace(/\s+$/, "") + "\n";
  }

  function scenarioText(key, json) {
    var text = extract(json && json[key]);
    if (!text) throw new Error("Scenario text not found: " + key);
    return text;
  }

  // Old-style copy, for browsers without the Clipboard API (or http pages).
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok ? Promise.resolve() : Promise.reject(new Error("execCommand failed"));
  }

  function writeText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () {
        return legacyCopy(text);
      });
    }
    return legacyCopy(text);
  }

  function copyScenario(key) {
    // Text already loaded: copy right away, inside the click.
    if (data) {
      try {
        return writeText(scenarioText(key, data));
      } catch (e) {
        return Promise.reject(e);
      }
    }
    // Still loading. Safari only allows clipboard writes during the click,
    // so hand it a promise through ClipboardItem where that is supported.
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      var blob = loadData().then(function (json) {
        return new Blob([scenarioText(key, json)], { type: "text/plain" });
      });
      return navigator.clipboard
        .write([new ClipboardItem({ "text/plain": blob })])
        .catch(function () {
          return loadData().then(function (json) {
            return writeText(scenarioText(key, json));
          });
        });
    }
    return loadData().then(function (json) {
      return writeText(scenarioText(key, json));
    });
  }

  function makeButton(key, title) {
    var wrap = document.createElement("span");
    wrap.className = "copy-scenario";

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-scenario-btn";
    btn.textContent = LABEL;
    btn.title = "Copy the text of \u201C" + title + "\u201D to paste into a new chat";

    var status = document.createElement("span");
    status.className = "copy-scenario-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    var timer = null;
    function show(label, cls, hint) {
      clearTimeout(timer);
      btn.textContent = label;
      btn.classList.remove("is-copied", "is-error");
      if (cls) btn.classList.add(cls);
      status.textContent = hint || "";
      timer = setTimeout(function () {
        btn.textContent = LABEL;
        btn.classList.remove("is-copied", "is-error");
        status.textContent = "";
      }, 4000);
    }

    btn.addEventListener("click", function () {
      copyScenario(key).then(
        function () { show(LABEL_COPIED, "is-copied", HINT_COPIED); },
        function (err) {
          if (window.console) console.error("[copy-scenario]", err);
          show(LABEL_ERROR, "is-error", "Please select and copy the text by hand.");
        }
      );
    });

    wrap.appendChild(btn);
    wrap.appendChild(status);
    return wrap;
  }

  // "/NCRPG/Scenario/School_Festival.html" -> "School_Festival"
  function scenarioKey(url) {
    var m = /\/Scenario\/([^\/?#]+?)(?:\.html)?(?:[?#].*)?$/.exec(url);
    return m ? decodeURIComponent(m[1]) : null;
  }

  function init() {
    if (!jsonUrl) return;
    var main = document.getElementById("content") || document.body;
    var added = 0;

    // Scenario page: one button under the page title.
    var pageKey = scenarioKey(location.pathname);
    if (pageKey) {
      var h1 = main.querySelector("h1");
      if (h1) {
        var block = document.createElement("div");
        block.appendChild(makeButton(pageKey, h1.textContent.trim()));
        h1.parentNode.insertBefore(block, h1.nextSibling);
        added++;
      }
    }

    // Any page (the index): a button next to each link to a scenario.
    var links = main.querySelectorAll("a[href]");
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var url;
      try { url = new URL(a.getAttribute("href"), location.href); } catch (e) { continue; }
      var sameSite = url.origin === location.origin || url.hostname === SITE_HOST;
      if (!sameSite || !/\.html$/.test(url.pathname)) continue;
      var key = scenarioKey(url.pathname);
      if (!key || key === pageKey) continue;
      // Put the button after the link (and after its <strong>/<em> wrapper).
      var anchor = a;
      while (anchor.parentNode && /^(STRONG|EM|B|I)$/.test(anchor.parentNode.tagName)) {
        anchor = anchor.parentNode;
      }
      anchor.parentNode.insertBefore(makeButton(key, a.textContent.trim()), anchor.nextSibling);
      added++;
    }

    if (added) loadData().catch(function () { /* reported on click */ });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
