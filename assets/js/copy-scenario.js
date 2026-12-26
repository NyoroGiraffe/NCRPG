/*
 * "Copy scenario" buttons for NCRPG.
 *
 * Copies a scenario's text, from "I would like to ..." to the end of the
 * [CRITICAL SYSTEM DIRECTIVES FOR GM & BUDDY] (the end of the file), so it can
 * be pasted into a new chat in one go.
 *
 * A scenario can have a light version in a second file whose name ends in
 * "_Light" (School_Festival.md and School_Festival_Light.md). It must stay
 * under 10,000 characters: ChatGPT turns longer pastes into an attached file
 * unless they are pasted with Ctrl+Shift+V. When a light version exists, the
 * player gets one button for each version.
 *
 * Buttons are added automatically:
 *   - on the index page, next to the first link to each scenario in Scenario/
 *   - at the top of every scenario page, under its title
 *
 * The text comes from Scenario/scenarios.json, which Jekyll builds from the
 * Markdown source of every scenario, so nothing has to be added to the
 * scenario files themselves.
 */
(function () {
  "use strict";

  var START_MARKER = "I would like to";
  var LIGHT_SUFFIX = "_Light";
  var LABEL = "\uD83D\uDCCB Copy scenario";
  var LABEL_FULL = "\uD83D\uDCCB Copy full version";
  var LABEL_LIGHT = "\uD83D\uDCCB Copy light version";
  var LABEL_COPIED = "\u2705 Copied!";
  var LABEL_ERROR = "Copy failed";
  var SITE_HOST = "nyorogiraffe.github.io"; // index links use absolute URLs
  var HINT_FULL = "Now paste it into a new chat with Ctrl + Shift + V (not Ctrl + V).";
  var HINT_LIGHT = "Now paste it into a new chat as usual (Ctrl + V).";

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

  function makeButtons(key, title) {
    var wrap = document.createElement("span");
    wrap.className = "copy-scenario";

    var status = document.createElement("span");
    status.className = "copy-scenario-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    function addButton(textKey, label, hint) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-scenario-btn";
      btn.textContent = label;
      btn.title = "Copy the text of \u201C" + title + "\u201D to paste into a new chat";

      var timer = null;
      // The button label goes back after a moment; the hint stays, because the
      // player still needs it when they come back from the chat window.
      function show(tempLabel, cls, message) {
        clearTimeout(timer);
        btn.textContent = tempLabel;
        btn.classList.remove("is-copied", "is-error");
        btn.classList.add(cls);
        status.textContent = message;
        timer = setTimeout(function () {
          btn.textContent = btn.getAttribute("data-label");
          btn.classList.remove("is-copied", "is-error");
        }, 4000);
      }

      btn.setAttribute("data-label", label);
      btn.addEventListener("click", function () {
        copyScenario(textKey).then(
          function () { show(LABEL_COPIED, "is-copied", hint); },
          function (err) {
            if (window.console) console.error("[copy-scenario]", err);
            show(LABEL_ERROR, "is-error", "Please select and copy the text by hand.");
          }
        );
      });
      wrap.insertBefore(btn, status);
      return btn;
    }

    wrap.appendChild(status);
    var fullBtn = addButton(key, LABEL, HINT_FULL);

    // The light button appears once the data shows that a light version exists.
    loadData().then(function (json) {
      if (!json[key + LIGHT_SUFFIX]) return;
      if (fullBtn.textContent === LABEL) fullBtn.textContent = LABEL_FULL;
      fullBtn.setAttribute("data-label", LABEL_FULL);
      addButton(key + LIGHT_SUFFIX, LABEL_LIGHT, HINT_LIGHT);
    }).catch(function () { /* reported on click */ });

    return wrap;
  }

  // "/NCRPG/Scenario/School_Festival.html" -> "School_Festival"
  function scenarioKey(url) {
    var m = /\/Scenario\/([^\/?#]+?)(?:\.html)?(?:[?#].*)?$/.exec(url);
    return m ? decodeURIComponent(m[1]) : null;
  }

  // "School_Festival_Light" -> "School_Festival"
  function fullKey(key) {
    return key && key.slice(-LIGHT_SUFFIX.length) === LIGHT_SUFFIX
      ? key.slice(0, -LIGHT_SUFFIX.length)
      : key;
  }

  function init() {
    if (!jsonUrl) return;
    var main = document.getElementById("content") || document.body;
    var done = {}; // scenarios that already have buttons on this page

    // Scenario page (full or light): the buttons go under the page title.
    var pageKey = fullKey(scenarioKey(location.pathname));
    if (pageKey) {
      var h1 = main.querySelector("h1");
      if (h1) {
        var block = document.createElement("div");
        block.appendChild(makeButtons(pageKey, h1.textContent.trim()));
        h1.parentNode.insertBefore(block, h1.nextSibling);
        done[pageKey] = true;
      }
    }

    // Any page (the index): buttons next to the first link to each scenario.
    var links = main.querySelectorAll("a[href]");
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var url;
      try { url = new URL(a.getAttribute("href"), location.href); } catch (e) { continue; }
      var sameSite = url.origin === location.origin || url.hostname === SITE_HOST;
      if (!sameSite || !/\.html$/.test(url.pathname)) continue;
      var key = fullKey(scenarioKey(url.pathname));
      if (!key || done[key]) continue;
      // Put the button after the link (and after its <strong>/<em> wrapper).
      var anchor = a;
      while (anchor.parentNode && /^(STRONG|EM|B|I)$/.test(anchor.parentNode.tagName)) {
        anchor = anchor.parentNode;
      }
      anchor.parentNode.insertBefore(makeButtons(key, a.textContent.trim()), anchor.nextSibling);
      done[key] = true;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
