(function () {
  "use strict";

  // Safe re-entry guard so duplicate <script> tags never mount twice
  if (window.__botnovaWidgetMounted) {
    return;
  }

  var currentScript = document.currentScript;
  if (!currentScript) {
    return;
  }

  var botId = (currentScript.getAttribute("data-bot-id") || "").trim();
  if (!/^pub_[a-f0-9]{16,64}$/.test(botId)) {
    return;
  }

  var positionOverride = (currentScript.getAttribute("data-position") || "").trim().toLowerCase();
  var appOrigin = "";
  try {
    appOrigin = new URL(currentScript.src, window.location.href).origin;
  } catch (err) {
    return;
  }

  if (!appOrigin) {
    return;
  }

  window.__botnovaWidgetMounted = true;

  var DEFAULT_COLOR = "#0f5c4d";
  var SAFE_HEX = /^#[0-9a-fA-F]{6}$/;

  function createSvgChatIcon() {
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", "32");
    svg.setAttribute("height", "28");
    svg.setAttribute("viewBox", "0 0 64 56");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");

    var leftOrb = document.createElementNS(svgNS, "ellipse");
    leftOrb.setAttribute("cx", "7.5");
    leftOrb.setAttribute("cy", "31.5");
    leftOrb.setAttribute("rx", "4");
    leftOrb.setAttribute("ry", "5.6");
    leftOrb.setAttribute("fill", "#DCE6E6");
    svg.appendChild(leftOrb);

    var rightOrb = document.createElementNS(svgNS, "ellipse");
    rightOrb.setAttribute("cx", "56.5");
    rightOrb.setAttribute("cy", "29.5");
    rightOrb.setAttribute("rx", "4");
    rightOrb.setAttribute("ry", "5.6");
    rightOrb.setAttribute("fill", "#DCE6E6");
    svg.appendChild(rightOrb);

    var shell = document.createElementNS(svgNS, "rect");
    shell.setAttribute("x", "12");
    shell.setAttribute("y", "9");
    shell.setAttribute("width", "39");
    shell.setAttribute("height", "36");
    shell.setAttribute("rx", "12");
    shell.setAttribute("fill", "#C5D4D4");
    svg.appendChild(shell);

    var screen = document.createElementNS(svgNS, "rect");
    screen.setAttribute("x", "17.5");
    screen.setAttribute("y", "14.5");
    screen.setAttribute("width", "28");
    screen.setAttribute("height", "25");
    screen.setAttribute("rx", "8");
    screen.setAttribute("fill", "#141819");
    svg.appendChild(screen);

    var eyeL = document.createElementNS(svgNS, "path");
    eyeL.setAttribute("d", "M22.8 29.8C24.2 26.4 26.6 26.4 28 29.8");
    eyeL.setAttribute("stroke", "#FFFFFF");
    eyeL.setAttribute("stroke-width", "2.6");
    eyeL.setAttribute("stroke-linecap", "round");
    svg.appendChild(eyeL);

    var eyeR = document.createElementNS(svgNS, "path");
    eyeR.setAttribute("d", "M34.8 29.8C36.2 26.4 38.6 26.4 40 29.8");
    eyeR.setAttribute("stroke", "#FFFFFF");
    eyeR.setAttribute("stroke-width", "2.6");
    eyeR.setAttribute("stroke-linecap", "round");
    svg.appendChild(eyeR);

    return svg;
  }

  function createSvgCloseIcon() {
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", "22");
    svg.setAttribute("height", "22");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    var line1 = document.createElementNS(svgNS, "line");
    line1.setAttribute("x1", "18");
    line1.setAttribute("y1", "6");
    line1.setAttribute("x2", "6");
    line1.setAttribute("y2", "18");
    svg.appendChild(line1);

    var line2 = document.createElementNS(svgNS, "line");
    line2.setAttribute("x1", "6");
    line2.setAttribute("y1", "6");
    line2.setAttribute("x2", "18");
    line2.setAttribute("y2", "18");
    svg.appendChild(line2);
    return svg;
  }

  function mountWidget(config) {
    if (document.getElementById("botnova-widget-root")) {
      return;
    }

    var primaryColor =
      config && typeof config.primaryColor === "string" && SAFE_HEX.test(config.primaryColor)
        ? config.primaryColor
        : DEFAULT_COLOR;
    var side =
      positionOverride === "left" || positionOverride === "right"
        ? positionOverride
        : config && config.position === "left"
          ? "left"
          : "right";
    var botName =
      config && typeof config.name === "string" && config.name.trim()
        ? config.name.trim().slice(0, 80)
        : "Chat Assistant";

    var host = document.createElement("div");
    host.id = "botnova-widget-root";
    host.setAttribute("style", "all: initial; position: fixed; z-index: 2147483647;");
    document.body.appendChild(host);

    var shadow = host.attachShadow({ mode: "open" });

    var style = document.createElement("style");
    style.textContent = [
      ":host { all: initial; font-family: system-ui, -apple-system, sans-serif; }",
      ".bn-bubble {",
      "  position: fixed;",
      "  bottom: 20px;",
      "  " + side + ": 20px;",
      "  width: 56px;",
      "  height: 56px;",
      "  border-radius: 9999px;",
      "  border: none;",
      "  background: " + primaryColor + ";",
      "  color: #ffffff;",
      "  display: flex;",
      "  align-items: center;",
      "  justify-content: center;",
      "  cursor: pointer;",
      "  box-shadow: 0 10px 25px rgba(15, 23, 42, 0.22);",
      "  transition: transform 0.15s ease, box-shadow 0.15s ease;",
      "  z-index: 2147483647;",
      "}",
      ".bn-bubble:hover { transform: translateY(-2px); box-shadow: 0 14px 30px rgba(15, 23, 42, 0.28); }",
      ".bn-bubble:focus-visible { outline: 3px solid #0f172a; outline-offset: 2px; }",
      ".bn-panel {",
      "  position: fixed;",
      "  bottom: 88px;",
      "  " + side + ": 20px;",
      "  width: 380px;",
      "  height: 560px;",
      "  max-height: calc(100vh - 110px);",
      "  border-radius: 16px;",
      "  overflow: hidden;",
      "  background: #ffffff;",
      "  border: 1px solid #e2e8f0;",
      "  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.22);",
      "  display: none;",
      "  z-index: 2147483647;",
      "}",
      ".bn-panel.open { display: block; }",
      ".bn-frame { width: 100%; height: 100%; border: 0; display: block; background: #ffffff; }",
      "@media (max-width: 640px) {",
      "  .bn-panel {",
      "    inset: 0;",
      "    width: 100vw;",
      "    height: 100dvh;",
      "    max-height: 100dvh;",
      "    border-radius: 0;",
      "    border: none;",
      "  }",
      "}",
    ].join("\n");
    shadow.appendChild(style);

    var panel = document.createElement("div");
    panel.className = "bn-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", botName);

    var iframe = document.createElement("iframe");
    iframe.className = "bn-frame";
    iframe.setAttribute("title", botName);
    iframe.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
    iframe.setAttribute("loading", "lazy");
    panel.appendChild(iframe);

    var bubble = document.createElement("button");
    bubble.type = "button";
    bubble.className = "bn-bubble";
    bubble.setAttribute("aria-label", "Open " + botName);
    bubble.setAttribute("aria-expanded", "false");
    bubble.appendChild(createSvgChatIcon());

    var isOpen = false;
    var frameLoaded = false;

    function setBubbleIcon(open) {
      while (bubble.firstChild) {
        bubble.removeChild(bubble.firstChild);
      }
      bubble.appendChild(open ? createSvgCloseIcon() : createSvgChatIcon());
    }

    function openPanel() {
      if (!frameLoaded) {
        // Lazy-load iframe src only on first user click
        iframe.setAttribute("src", appOrigin + "/embed/" + encodeURIComponent(botId));
        frameLoaded = true;
      }
      isOpen = true;
      panel.classList.add("open");
      bubble.setAttribute("aria-expanded", "true");
      bubble.setAttribute("aria-label", "Close " + botName);
      setBubbleIcon(true);
    }

    function closePanel() {
      isOpen = false;
      panel.classList.remove("open");
      bubble.setAttribute("aria-expanded", "false");
      bubble.setAttribute("aria-label", "Open " + botName);
      setBubbleIcon(false);
    }

    bubble.addEventListener("click", function () {
      if (isOpen) {
        closePanel();
      } else {
        openPanel();
      }
    });

    window.addEventListener("message", function (event) {
      if (event.origin !== appOrigin) {
        return;
      }
      var data = event.data;
      if (data && typeof data === "object" && data.type === "BOTNOVA_CLOSE") {
        closePanel();
      }
    });

    shadow.appendChild(panel);
    shadow.appendChild(bubble);
  }

  function init() {
    var configUrl =
      appOrigin + "/api/v1/widget-config?botId=" + encodeURIComponent(botId);

    fetch(configUrl, { method: "GET", mode: "cors", credentials: "omit" })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json();
      })
      .then(function (config) {
        if (config && typeof config === "object") {
          mountWidget(config);
        }
      })
      .catch(function () {
        // Fail silently on host sites if config cannot load
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
