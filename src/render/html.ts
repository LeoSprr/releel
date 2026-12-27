import type { CodeScene, Storyboard } from "../types.js";
import { tokenizeCode, type CodeToken } from "./highlight.js";

interface HydratedStoryboard extends Storyboard {
  codeTokens: Record<string, CodeToken[]>;
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

const CLIENT_SCRIPT_TEMPLATE = "(function() {\n  var DATA = __STORYBOARD_PAYLOAD__;\n  var isVertical = DATA.meta.aspect === '9:16';\n  var root = document.getElementById('scenes-root');\n  var hudName = document.getElementById('hud-name');\n  var hudCounter = document.getElementById('hud-counter');\n  var progressFill = document.getElementById('progress-fill');\n  var bgGrid = document.getElementById('bg-grid');\n  var orb1 = document.getElementById('orb-1');\n  var orb2 = document.getElementById('orb-2');\n\n  hudName.textContent = DATA.meta.ownerRepo || DATA.meta.name;\n\n  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }\n  function easeOutCubic(t) { return 1 - Math.pow(1 - clamp01(t), 3); }\n  function easeOutExpo(t) { var x = clamp01(t); return x === 1 ? 1 : 1 - Math.pow(2, -10 * x); }\n  function pad2(n) { return n < 10 ? '0' + n : String(n); }\n  function escHtml(s) {\n    return String(s)\n      .replace(/&/g, '&amp;')\n      .replace(/</g, '&lt;')\n      .replace(/>/g, '&gt;')\n      .replace(/\"/g, '&quot;');\n  }\n\n  var sceneEls = new Map();\n  for (var si = 0; si < DATA.scenes.length; si++) {\n    var scene = DATA.scenes[si];\n    var el = document.createElement('section');\n    el.className = 'scene';\n    el.id = scene.id;\n\n    if (scene.kind === 'hero') {\n      var len = scene.title.length;\n      var titleSize = isVertical\n        ? (len > 14 ? 76 : len > 9 ? 96 : 118)\n        : (len > 16 ? 96 : len > 10 ? 118 : 148);\n      var stripHtml = scene.transformStrip\n        ? '<div class=\"hero-transform\" data-anim=\"hero-strip\">' +\n            '<span class=\"ht-left\">' + escHtml(scene.transformStrip.left) + '</span>' +\n            '<span class=\"ht-arrow\">&rarr;</span>' +\n            '<span class=\"ht-right\">' + escHtml(scene.transformStrip.right) + '</span>' +\n          '</div>'\n        : '';\n      el.innerHTML =\n        '<div class=\"hero-wrap\">' +\n          '<div class=\"eyebrow\" data-anim=\"hero-eyebrow\"><span class=\"eyebrow-bar\"></span>' + escHtml(scene.eyebrow) + '</div>' +\n          '<div class=\"hero-pill\" data-anim=\"hero-pill\">' + escHtml(scene.badge || 'OPEN SOURCE') + '</div>' +\n          '<h1 class=\"hero-title\" data-anim=\"hero-title\" style=\"font-size:' + titleSize + 'px\">' +\n            '<span class=\"hero-title-gradient\">' + escHtml(scene.title) + '</span>' +\n          '</h1>' +\n          '<p class=\"hero-tagline\" data-anim=\"hero-tagline\">' + escHtml(scene.tagline) + '</p>' +\n          stripHtml +\n        '</div>';\n    } else if (scene.kind === 'problem') {\n      var inHtml = '';\n      var inItems = scene.inputItems || [];\n      for (var ii = 0; ii < inItems.length; ii++) {\n        inHtml +=\n          '<div class=\"io-in-row\" data-anim=\"io-in-' + ii + '\">' +\n            '<div class=\"io-file-chip\"><span class=\"io-file-dot\"></span>' + escHtml(inItems[ii].label) + '</div>' +\n            (inItems[ii].detail ? '<div class=\"io-row-detail\">' + escHtml(inItems[ii].detail) + '</div>' : '') +\n          '</div>';\n      }\n      var outHtml = '';\n      var outItems = scene.outputItems || [];\n      for (var oi = 0; oi < outItems.length; oi++) {\n        outHtml +=\n          '<div class=\"io-out-row\" data-anim=\"io-out-' + oi + '\">' +\n            '<div class=\"io-out-top\">' +\n              '<span class=\"io-out-title\">' + escHtml(outItems[oi].title) + '</span>' +\n              (outItems[oi].badge ? '<span class=\"io-out-badge\">' + escHtml(outItems[oi].badge) + '</span>' : '') +\n            '</div>' +\n            (outItems[oi].detail ? '<div class=\"io-out-detail\">' + escHtml(outItems[oi].detail) + '</div>' : '') +\n          '</div>';\n      }\n      el.innerHTML =\n        '<div class=\"io-scene-wrap\">' +\n          '<div class=\"eyebrow\" data-anim=\"prob-eyebrow\"><span class=\"eyebrow-bar\"></span>' + escHtml(scene.label) + '</div>' +\n          '<h2 class=\"io-headline\" data-anim=\"prob-stmt\">' + escHtml(scene.statement) + '</h2>' +\n          '<div class=\"io-grid\">' +\n            '<div class=\"io-panel io-panel-in\" data-anim=\"io-panel-in\">' +\n              '<div class=\"io-panel-head\">' + escHtml(scene.inputLabel || 'INPUT') + '</div>' +\n              '<div class=\"io-panel-list\">' + inHtml + '</div>' +\n            '</div>' +\n            '<div class=\"io-arrow-wrap\" data-anim=\"io-arrow\">' +\n              '<div class=\"io-arrow-badge\">' + (isVertical ? '&darr;' : '&rarr;') + '</div>' +\n            '</div>' +\n            '<div class=\"io-panel io-panel-out\" data-anim=\"io-panel-out\">' +\n              '<div class=\"io-panel-head io-panel-head-out\">' + escHtml(scene.outputLabel || 'OUTPUT') + '</div>' +\n              '<div class=\"io-panel-list\">' + outHtml + '</div>' +\n            '</div>' +\n          '</div>' +\n        '</div>';\n    } else if (scene.kind === 'code') {\n      var outLines = scene.outputLines || [];\n      var termOutHtml = '';\n      for (var li = 0; li < outLines.length; li++) {\n        termOutHtml +=\n          '<div class=\"term-out-line\" data-anim=\"term-out-' + li + '\">' +\n            '<span class=\"term-check\">&#10003;</span>' +\n            '<span class=\"term-out-text\">' + escHtml(outLines[li]) + '</span>' +\n          '</div>';\n      }\n      el.innerHTML =\n        '<div class=\"eyebrow\" data-anim=\"code-eyebrow\"><span class=\"eyebrow-bar\"></span>' + escHtml(scene.label) + '</div>' +\n        '<div class=\"code-window\" data-anim=\"code-win\">' +\n          '<div class=\"code-header\">' +\n            '<div class=\"code-dots\">' +\n              '<span class=\"code-dot r\"></span><span class=\"code-dot y\"></span><span class=\"code-dot g\"></span>' +\n            '</div>' +\n            '<div class=\"code-filename\">' + escHtml(scene.filename) + '</div>' +\n            '<div class=\"code-lang-pill\">' + escHtml(scene.lang) + '</div>' +\n          '</div>' +\n          '<div class=\"code-body\">' +\n            '<div class=\"code-typed\" data-anim=\"code-body\"></div>' +\n            (outLines.length > 0 ? '<div class=\"term-out-wrap\" data-anim=\"term-out-wrap\">' + termOutHtml + '</div>' : '') +\n          '</div>' +\n        '</div>';\n    } else if (scene.kind === 'features') {\n      var cardsHtml = '';\n      for (var fi = 0; fi < scene.items.length; fi++) {\n        var item = scene.items[fi];\n        cardsHtml +=\n          '<div class=\"feature-card\" data-anim=\"feat-card-' + fi + '\">' +\n            '<div class=\"feature-top\">' +\n              '<span class=\"feature-num\">' + pad2(fi + 1) + '</span>' +\n              (item.tag ? '<span class=\"feature-tag\">' + escHtml(item.tag) + '</span>' : '') +\n            '</div>' +\n            '<div class=\"feature-title\">' + escHtml(item.title) + '</div>' +\n            (item.detail ? '<div class=\"feature-detail\">' + escHtml(item.detail) + '</div>' : '') +\n          '</div>';\n      }\n      el.innerHTML =\n        '<div class=\"eyebrow\" data-anim=\"feat-eyebrow\"><span class=\"eyebrow-bar\"></span>' + escHtml(scene.label) + '</div>' +\n        '<div class=\"features-grid\">' + cardsHtml + '</div>';\n    } else if (scene.kind === 'screenshot') {\n      el.innerHTML =\n        '<div class=\"eyebrow\" data-anim=\"shot-eyebrow\"><span class=\"eyebrow-bar\"></span>' + escHtml(scene.label) + '</div>' +\n        '<div class=\"shot-frame\" data-anim=\"shot-frame\">' +\n          '<div class=\"shot-viewport\">' +\n            '<img class=\"shot-img\" data-anim=\"shot-img\" src=\"' + scene.imageDataUrl + '\" alt=\"\" />' +\n          '</div>' +\n          (scene.caption ? '<div class=\"shot-caption\">' + escHtml(scene.caption) + '</div>' : '') +\n        '</div>';\n    } else if (scene.kind === 'outro') {\n      var pills = [];\n      if (scene.repoUrl) pills.push('<span class=\"meta-pill meta-pill-repo\">' + escHtml(scene.repoUrl) + '</span>');\n      if (typeof scene.stars === 'number') pills.push('<span class=\"meta-pill\">&#9733; ' + scene.stars.toLocaleString('en-US') + '</span>');\n      if (scene.version) pills.push('<span class=\"meta-pill\">' + escHtml(scene.version) + '</span>');\n      if (scene.license) pills.push('<span class=\"meta-pill\">' + escHtml(scene.license) + '</span>');\n      var tlen = scene.title.length;\n      var outroSize = isVertical ? (tlen > 14 ? 72 : 96) : (tlen > 16 ? 88 : 112);\n      el.innerHTML =\n        '<div class=\"outro-wrap\">' +\n          '<h2 class=\"outro-title\" data-anim=\"outro-title\" style=\"font-size:' + outroSize + 'px\">' + escHtml(scene.title) + '</h2>' +\n          (scene.closingLine ? '<div class=\"outro-closing\" data-anim=\"outro-closing\">' + escHtml(scene.closingLine) + '</div>' : '') +\n          '<div class=\"outro-cmd\" data-anim=\"outro-cmd\">' +\n            '<span class=\"outro-cmd-prompt\">$</span>' +\n            '<span>' + escHtml(scene.installCommand) + '</span>' +\n          '</div>' +\n          '<div class=\"outro-meta\" data-anim=\"outro-meta\">' + pills.join('') + '</div>' +\n          '<div class=\"outro-foot\" data-anim=\"outro-foot\">DETERMINISTIC LAUNCH FILM &middot; BUILT WITH RELEEL</div>' +\n        '</div>';\n    }\n\n    root.appendChild(el);\n    sceneEls.set(scene.id, el);\n  }\n\n  function renderTypedTokens(tokens, charLimit, cursorVisible) {\n    var remaining = charLimit;\n    var html = '';\n    for (var i = 0; i < tokens.length && remaining > 0; i++) {\n      var tok = tokens[i];\n      var slice = tok.text.length <= remaining ? tok.text : tok.text.slice(0, remaining);\n      remaining -= slice.length;\n      html += '<span class=\"tok-' + tok.kind + '\">' + escHtml(slice) + '</span>';\n    }\n    if (cursorVisible) html += '<span class=\"code-cursor\"></span>';\n    return html;\n  }\n\n  function animBlock(el, p, yPx) {\n    if (!el) return;\n    var e = easeOutExpo(p);\n    el.style.opacity = String(e);\n    el.style.transform = 'translate3d(0, ' + ((1 - e) * yPx).toFixed(2) + 'px, 0)';\n  }\n\n  window.__renderAt = function(timeSec) {\n    var total = DATA.meta.durationSec;\n    var t = Math.max(0, Math.min(total, timeSec));\n    var globalProgress = total > 0 ? t / total : 0;\n\n    var beatPulse = Math.pow(Math.max(0, Math.cos(Math.PI * t * 2)), 6);\n    bgGrid.style.transform = 'translate3d(' + (Math.sin(t * 0.35) * 18).toFixed(2) + 'px, ' + ((t * -12) % 64).toFixed(2) + 'px, 0)';\n    orb1.style.transform = 'translate3d(' + (Math.sin(t * 0.4) * 50).toFixed(1) + 'px, ' + (Math.cos(t * 0.3) * 40).toFixed(1) + 'px, 0) scale(' + (1 + beatPulse * 0.045).toFixed(4) + ')';\n    orb2.style.transform = 'translate3d(' + (Math.cos(t * 0.35) * -55).toFixed(1) + 'px, ' + (Math.sin(t * 0.28) * -45).toFixed(1) + 'px, 0) scale(' + (1 + beatPulse * 0.04).toFixed(4) + ')';\n\n    progressFill.style.width = (globalProgress * 100).toFixed(3) + '%';\n\n    var activeIdx = DATA.scenes.length - 1;\n    for (var i = 0; i < DATA.scenes.length; i++) {\n      var sc = DATA.scenes[i];\n      if (t >= sc.startSec && t < sc.startSec + sc.durationSec) {\n        activeIdx = i;\n        break;\n      }\n    }\n\n    hudCounter.textContent = pad2(activeIdx + 1) + ' / ' + pad2(DATA.scenes.length);\n\n    for (var j = 0; j < DATA.scenes.length; j++) {\n      var s = DATA.scenes[j];\n      var sel = sceneEls.get(s.id);\n      if (j !== activeIdx) {\n        sel.style.display = 'none';\n        continue;\n      }\n      sel.style.display = 'flex';\n\n      var localT = Math.max(0, t - s.startSec);\n      var dur = Math.max(0.1, s.durationSec);\n      var p = clamp01(localT / dur);\n\n      var fadeIn = easeOutCubic(localT / Math.min(0.28, dur * 0.22));\n      var timeLeft = Math.max(0, dur - localT);\n      var isLastScene = j === DATA.scenes.length - 1;\n      var fadeOut = isLastScene ? 1 : easeOutCubic(timeLeft / Math.min(0.22, dur * 0.16));\n      sel.style.opacity = String(Math.min(fadeIn, fadeOut));\n\n      if (s.kind === 'hero') {\n        animBlock(sel.querySelector('[data-anim=\"hero-eyebrow\"]'), localT / 0.30, 18);\n        animBlock(sel.querySelector('[data-anim=\"hero-pill\"]'), (localT - 0.06) / 0.32, 20);\n        animBlock(sel.querySelector('[data-anim=\"hero-title\"]'), (localT - 0.10) / 0.42, 40);\n        animBlock(sel.querySelector('[data-anim=\"hero-tagline\"]'), (localT - 0.22) / 0.42, 28);\n        animBlock(sel.querySelector('[data-anim=\"hero-strip\"]'), (localT - 0.36) / 0.45, 22);\n      } else if (s.kind === 'problem') {\n        animBlock(sel.querySelector('[data-anim=\"prob-eyebrow\"]'), localT / 0.28, 16);\n        animBlock(sel.querySelector('[data-anim=\"prob-stmt\"]'), (localT - 0.06) / 0.36, 24);\n        animBlock(sel.querySelector('[data-anim=\"io-panel-in\"]'), (localT - 0.14) / 0.38, 28);\n        var inCount = (s.inputItems || []).length;\n        for (var ii = 0; ii < inCount; ii++) {\n          animBlock(sel.querySelector('[data-anim=\"io-in-' + ii + '\"]'), (localT - 0.20 - ii * 0.09) / 0.32, 16);\n        }\n        var arrowEl = sel.querySelector('[data-anim=\"io-arrow\"]');\n        if (arrowEl) {\n          var ae = easeOutExpo((localT - 0.32) / 0.35);\n          arrowEl.style.opacity = String(ae);\n          arrowEl.style.transform = 'scale(' + (0.7 + 0.3 * ae).toFixed(4) + ')';\n        }\n        animBlock(sel.querySelector('[data-anim=\"io-panel-out\"]'), (localT - 0.38) / 0.38, 28);\n        var outCount = (s.outputItems || []).length;\n        for (var oi = 0; oi < outCount; oi++) {\n          animBlock(sel.querySelector('[data-anim=\"io-out-' + oi + '\"]'), (localT - 0.44 - oi * 0.11) / 0.34, 18);\n        }\n      } else if (s.kind === 'code') {\n        animBlock(sel.querySelector('[data-anim=\"code-eyebrow\"]'), localT / 0.26, 16);\n        animBlock(sel.querySelector('[data-anim=\"code-win\"]'), (localT - 0.05) / 0.36, 28);\n        var bodyEl = sel.querySelector('[data-anim=\"code-body\"]');\n        var tokens = DATA.codeTokens[s.id] || [];\n        var totalChars = s.code.length;\n        var outLines = s.outputLines || [];\n        var hasOut = outLines.length > 0;\n        var typeStart = 0.16;\n        var typeEnd = hasOut ? dur * 0.44 : dur * 0.74;\n        var typeProgress = clamp01((localT - typeStart) / Math.max(0.22, typeEnd - typeStart));\n        var chars = Math.min(totalChars, Math.floor(typeProgress * totalChars));\n        var showCursor = !hasOut || localT < typeEnd + 0.15;\n        var blinkOn = showCursor && (Math.floor(t * 2.5) % 2 === 0 || chars < totalChars);\n        if (bodyEl) bodyEl.innerHTML = renderTypedTokens(tokens, chars, blinkOn);\n        if (hasOut) {\n          var outStart = typeEnd + 0.10;\n          var outSpan = Math.max(0.3, dur * 0.42);\n          var step = outSpan / Math.max(1, outLines.length);\n          for (var li = 0; li < outLines.length; li++) {\n            animBlock(sel.querySelector('[data-anim=\"term-out-' + li + '\"]'), (localT - (outStart + li * step)) / 0.28, 16);\n          }\n        }\n      } else if (s.kind === 'features') {\n        animBlock(sel.querySelector('[data-anim=\"feat-eyebrow\"]'), localT / 0.28, 16);\n        for (var k = 0; k < s.items.length; k++) {\n          animBlock(sel.querySelector('[data-anim=\"feat-card-' + k + '\"]'), (localT - 0.08 - k * 0.10) / 0.38, 30);\n        }\n      } else if (s.kind === 'screenshot') {\n        animBlock(sel.querySelector('[data-anim=\"shot-eyebrow\"]'), localT / 0.28, 16);\n        animBlock(sel.querySelector('[data-anim=\"shot-frame\"]'), (localT - 0.06) / 0.42, 28);\n        var imgEl = sel.querySelector('[data-anim=\"shot-img\"]');\n        if (imgEl) {\n          var zoom = 1.0 + p * 0.07;\n          var panY = (p - 0.5) * -14;\n          imgEl.style.transform = 'scale(' + zoom.toFixed(4) + ') translate3d(0, ' + panY.toFixed(2) + 'px, 0)';\n        }\n      } else if (s.kind === 'outro') {\n        animBlock(sel.querySelector('[data-anim=\"outro-title\"]'), localT / 0.36, 32);\n        animBlock(sel.querySelector('[data-anim=\"outro-closing\"]'), (localT - 0.10) / 0.38, 22);\n        animBlock(sel.querySelector('[data-anim=\"outro-cmd\"]'), (localT - 0.18) / 0.40, 24);\n        animBlock(sel.querySelector('[data-anim=\"outro-meta\"]'), (localT - 0.28) / 0.40, 18);\n        animBlock(sel.querySelector('[data-anim=\"outro-foot\"]'), (localT - 0.38) / 0.40, 14);\n      }\n    }\n  };\n\n  window.__renderAt(0);\n})();";

export function buildRendererHtml(storyboard: Storyboard): string {
  const codeTokens: Record<string, CodeToken[]> = {};
  for (const scene of storyboard.scenes) {
    if (scene.kind === "code") {
      const cs = scene as CodeScene;
      codeTokens[cs.id] = tokenizeCode(cs.code, cs.lang);
    }
  }

  const payload: HydratedStoryboard = {
    ...storyboard,
    codeTokens
  };

  const { width, height, theme, aspect } = storyboard.meta;
  const isVertical = aspect === "9:16";
  const scriptBody = CLIENT_SCRIPT_TEMPLATE.replace(
    "__STORYBOARD_PAYLOAD__",
    safeJsonForScript(payload)
  );

  return `<!doctype html>
<html lang="en" data-theme="${theme}" data-aspect="${isVertical ? "vertical" : "landscape"}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=${width}, height=${height}, initial-scale=1" />
<title>${storyboard.meta.name} — releel</title>
<style>
  :root {
    --font-display: 'Inter Tight', 'Inter', 'Geist', 'DM Sans', 'Liberation Sans', system-ui, sans-serif;
    --font-sans: 'Inter', 'Geist', 'DM Sans', 'Liberation Sans', system-ui, sans-serif;
    --font-mono: 'JetBrains Mono', 'Geist Mono', 'Fira Code', 'DejaVu Sans Mono', monospace;
  }

  [data-theme="dark"] {
    --bg: #07090F;
    --bg-elevated: rgba(255, 255, 255, 0.045);
    --bg-elevated-strong: rgba(255, 255, 255, 0.075);
    --border: rgba(255, 255, 255, 0.11);
    --border-strong: rgba(255, 255, 255, 0.20);
    --text: #F8FAFC;
    --text-muted: #94A3B8;
    --text-subtle: #64748B;
    --accent: #6366F1;
    --accent-2: #06B6D4;
    --green: #22C55E;
    --accent-soft: rgba(99, 102, 241, 0.18);
    --grid: rgba(255, 255, 255, 0.035);
    --orb-1: rgba(99, 102, 241, 0.26);
    --orb-2: rgba(6, 182, 212, 0.20);
    --code-bg: #0C101B;
    --code-header: #121828;
    --code-border: rgba(255, 255, 255, 0.13);
    --pill-bg: rgba(99, 102, 241, 0.15);
    --pill-text: #C7D2FE;
    --cta-bg: #0F172A;
    --cta-border: rgba(99, 102, 241, 0.55);
    --cta-glow: rgba(99, 102, 241, 0.35);
    --out-panel-bg: rgba(99, 102, 241, 0.08);
    --out-panel-border: rgba(99, 102, 241, 0.42);
  }

  [data-theme="light"] {
    --bg: #F8FAFC;
    --bg-elevated: #FFFFFF;
    --bg-elevated-strong: #FFFFFF;
    --border: rgba(15, 23, 42, 0.10);
    --border-strong: rgba(15, 23, 42, 0.18);
    --text: #0B1120;
    --text-muted: #475569;
    --text-subtle: #64748B;
    --accent: #4F46E5;
    --accent-2: #0284C7;
    --green: #16A34A;
    --accent-soft: rgba(79, 70, 229, 0.10);
    --grid: rgba(15, 23, 42, 0.045);
    --orb-1: rgba(79, 70, 229, 0.14);
    --orb-2: rgba(14, 165, 233, 0.12);
    --code-bg: #0D1117;
    --code-header: #161B22;
    --code-border: rgba(15, 23, 42, 0.16);
    --pill-bg: rgba(79, 70, 229, 0.10);
    --pill-text: #3730A3;
    --cta-bg: #0F172A;
    --cta-border: rgba(79, 70, 229, 0.45);
    --cta-glow: rgba(79, 70, 229, 0.22);
    --out-panel-bg: #FFFFFF;
    --out-panel-border: rgba(79, 70, 229, 0.38);
  }

  [data-theme="terminal"] {
    --bg: #040806;
    --bg-elevated: rgba(34, 197, 94, 0.05);
    --bg-elevated-strong: rgba(34, 197, 94, 0.09);
    --border: rgba(74, 222, 128, 0.22);
    --border-strong: rgba(74, 222, 128, 0.42);
    --text: #ECFDF5;
    --text-muted: #86EFAC;
    --text-subtle: #4ADE80;
    --accent: #22C55E;
    --accent-2: #10B981;
    --green: #4ADE80;
    --accent-soft: rgba(34, 197, 94, 0.16);
    --grid: rgba(74, 222, 128, 0.05);
    --orb-1: rgba(34, 197, 94, 0.20);
    --orb-2: rgba(16, 185, 129, 0.14);
    --code-bg: #060D09;
    --code-header: #0A160F;
    --code-border: rgba(74, 222, 128, 0.30);
    --pill-bg: rgba(34, 197, 94, 0.14);
    --pill-text: #86EFAC;
    --cta-bg: #07140C;
    --cta-border: rgba(74, 222, 128, 0.65);
    --cta-glow: rgba(34, 197, 94, 0.32);
    --out-panel-bg: rgba(34, 197, 94, 0.08);
    --out-panel-border: rgba(74, 222, 128, 0.45);
    --font-display: 'JetBrains Mono', 'Geist Mono', monospace;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: var(--bg);
    color: var(--text);
    font-family: var(--font-sans);
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }

  #stage {
    position: relative;
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: var(--bg);
  }

  .bg-grid {
    position: absolute;
    inset: -80px;
    background-image:
      linear-gradient(to right, var(--grid) 1px, transparent 1px),
      linear-gradient(to bottom, var(--grid) 1px, transparent 1px);
    background-size: 64px 64px;
    mask-image: radial-gradient(ellipse 80% 75% at 50% 50%, black 40%, transparent 100%);
    -webkit-mask-image: radial-gradient(ellipse 80% 75% at 50% 50%, black 40%, transparent 100%);
  }

  .orb {
    position: absolute;
    border-radius: 999px;
    pointer-events: none;
  }
  .orb-1 {
    width: ${isVertical ? 760 : 880}px;
    height: ${isVertical ? 760 : 880}px;
    background: radial-gradient(circle, var(--orb-1) 0%, transparent 68%);
    top: -220px;
    left: -140px;
  }
  .orb-2 {
    width: ${isVertical ? 680 : 780}px;
    height: ${isVertical ? 680 : 780}px;
    background: radial-gradient(circle, var(--orb-2) 0%, transparent 68%);
    bottom: -240px;
    right: -140px;
  }

  .hud-top {
    position: absolute;
    top: ${isVertical ? 56 : 40}px;
    left: ${isVertical ? 64 : 84}px;
    right: ${isVertical ? 64 : 84}px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 20;
    font-family: var(--font-mono);
    font-size: ${isVertical ? 22 : 18}px;
    color: var(--text-subtle);
    letter-spacing: 0.06em;
  }
  .hud-brand {
    display: flex;
    align-items: center;
    gap: 12px;
    font-weight: 600;
    color: var(--text-muted);
  }
  .hud-dot {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: linear-gradient(135deg, var(--accent), var(--accent-2));
    box-shadow: 0 0 14px var(--accent);
  }

  .progress-track {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 6px;
    background: var(--border);
    z-index: 30;
  }
  .progress-fill {
    height: 100%;
    width: 0%;
    background: linear-gradient(90deg, var(--accent), var(--accent-2));
  }

  .scene {
    position: absolute;
    inset: 0;
    display: none;
    flex-direction: column;
    justify-content: center;
    padding: ${isVertical ? "140px 64px 110px 64px" : "96px 124px 80px 124px"};
    z-index: 10;
  }

  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-family: var(--font-mono);
    font-size: ${isVertical ? 21 : 18}px;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--accent-2);
    margin-bottom: ${isVertical ? 22 : 18}px;
  }
  .eyebrow-bar {
    width: 28px;
    height: 3px;
    border-radius: 99px;
    background: linear-gradient(90deg, var(--accent), var(--accent-2));
  }

  /* HERO */
  .hero-wrap {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    max-width: ${isVertical ? "952px" : "1520px"};
  }
  .hero-pill {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 10px 22px;
    border-radius: 999px;
    background: var(--pill-bg);
    border: 1px solid var(--border-strong);
    color: var(--pill-text);
    font-family: var(--font-mono);
    font-size: ${isVertical ? 22 : 19}px;
    font-weight: 600;
    letter-spacing: 0.06em;
    margin-bottom: ${isVertical ? 36 : 28}px;
  }
  .hero-title {
    font-family: var(--font-display);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1.02;
    color: var(--text);
    margin-bottom: ${isVertical ? 34 : 24}px;
    word-break: break-word;
  }
  .hero-title-gradient {
    background: linear-gradient(120deg, var(--text) 25%, var(--accent) 75%, var(--accent-2) 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .hero-tagline {
    font-size: ${isVertical ? 38 : 36}px;
    line-height: 1.38;
    font-weight: 400;
    color: var(--text-muted);
    max-width: ${isVertical ? "920px" : "1200px"};
    margin-bottom: ${isVertical ? 48 : 42}px;
  }
  .hero-transform {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${isVertical ? 16 : 20}px;
    padding: ${isVertical ? "20px 26px" : "18px 28px"};
    border-radius: 16px;
    background: var(--bg-elevated-strong);
    border: 1px solid var(--border-strong);
    font-family: var(--font-mono);
    font-size: ${isVertical ? 23 : 22}px;
  }
  .ht-left {
    color: var(--text-muted);
    font-weight: 500;
  }
  .ht-arrow {
    color: var(--accent-2);
    font-weight: 800;
    font-size: ${isVertical ? 26 : 26}px;
  }
  .ht-right {
    color: var(--text);
    font-weight: 700;
  }

  /* INPUT -> OUTPUT SCENE */
  .io-scene-wrap {
    width: 100%;
    max-width: ${isVertical ? "952px" : "1672px"};
    display: flex;
    flex-direction: column;
  }
  .io-headline {
    font-family: var(--font-display);
    font-size: ${isVertical ? 42 : 44}px;
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.18;
    color: var(--text);
    margin-bottom: ${isVertical ? 38 : 34}px;
    max-width: ${isVertical ? "920px" : "1340px"};
  }
  .io-grid {
    display: grid;
    grid-template-columns: ${isVertical ? "1fr" : "minmax(0, 0.88fr) 92px minmax(0, 1.25fr)"};
    gap: ${isVertical ? 22 : 18}px;
    align-items: center;
  }
  .io-panel {
    border-radius: 22px;
    padding: ${isVertical ? "28px 30px" : "30px 32px"};
    border: 1px solid var(--border);
    background: var(--bg-elevated);
    display: flex;
    flex-direction: column;
    gap: ${isVertical ? 18 : 18}px;
  }
  .io-panel-out {
    background: var(--out-panel-bg);
    border-color: var(--out-panel-border);
    box-shadow: 0 24px 64px rgba(99, 102, 241, 0.14);
  }
  .io-panel-head {
    font-family: var(--font-mono);
    font-size: ${isVertical ? 19 : 17}px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--text-subtle);
  }
  .io-panel-head-out {
    color: var(--accent-2);
  }
  .io-panel-list {
    display: flex;
    flex-direction: column;
    gap: ${isVertical ? 14 : 14}px;
  }
  .io-in-row {
    padding: ${isVertical ? "16px 20px" : "18px 20px"};
    border-radius: 14px;
    background: var(--bg-elevated-strong);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .io-file-chip {
    display: flex;
    align-items: center;
    gap: 10px;
    font-family: var(--font-mono);
    font-size: ${isVertical ? 23 : 22}px;
    font-weight: 600;
    color: var(--text);
  }
  .io-file-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--text-subtle);
  }
  .io-row-detail {
    font-size: ${isVertical ? 20 : 19}px;
    color: var(--text-muted);
    padding-left: 18px;
  }
  .io-arrow-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .io-arrow-badge {
    width: ${isVertical ? 64 : 68}px;
    height: ${isVertical ? 64 : 68}px;
    border-radius: 999px;
    background: linear-gradient(135deg, var(--accent), var(--accent-2));
    color: #FFFFFF;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 32px;
    font-weight: 800;
    box-shadow: 0 0 36px var(--cta-glow);
  }
  .io-out-row {
    padding: ${isVertical ? "16px 20px" : "16px 20px"};
    border-radius: 14px;
    background: var(--bg-elevated-strong);
    border: 1px solid var(--border-strong);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .io-out-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }
  .io-out-title {
    font-family: var(--font-display);
    font-size: ${isVertical ? 26 : 25}px;
    font-weight: 700;
    color: var(--text);
  }
  .io-out-badge {
    font-family: var(--font-mono);
    font-size: ${isVertical ? 17 : 16}px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: var(--pill-text);
    background: var(--pill-bg);
    border: 1px solid var(--border-strong);
    padding: 5px 12px;
    border-radius: 8px;
    white-space: nowrap;
  }
  .io-out-detail {
    font-size: ${isVertical ? 20 : 19}px;
    color: var(--text-muted);
  }

  /* CODE + TERMINAL OUTPUT SCENE */
  .code-window {
    width: 100%;
    max-width: ${isVertical ? "952px" : "1540px"};
    background: var(--code-bg);
    border: 1px solid var(--code-border);
    border-radius: 22px;
    overflow: hidden;
    box-shadow: 0 36px 90px rgba(0, 0, 0, 0.42);
  }
  .code-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: ${isVertical ? "22px 28px" : "18px 26px"};
    background: var(--code-header);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }
  .code-dots { display: flex; gap: 10px; }
  .code-dot { width: 14px; height: 14px; border-radius: 999px; }
  .code-dot.r { background: #EF4444; }
  .code-dot.y { background: #F59E0B; }
  .code-dot.g { background: #22C55E; }
  .code-filename {
    font-family: var(--font-mono);
    font-size: ${isVertical ? 20 : 18}px;
    color: #94A3B8;
    font-weight: 500;
  }
  .code-lang-pill {
    font-family: var(--font-mono);
    font-size: 16px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #94A3B8;
    background: rgba(255, 255, 255, 0.07);
    padding: 5px 14px;
    border-radius: 8px;
  }
  .code-body {
    padding: ${isVertical ? "40px 34px" : "42px 46px"};
    font-family: var(--font-mono);
    font-size: ${isVertical ? 24 : 28}px;
    line-height: 1.62;
    color: #E2E8F0;
    min-height: ${isVertical ? "520px" : "410px"};
    display: flex;
    flex-direction: column;
    gap: 28px;
  }
  .code-typed {
    white-space: pre-wrap;
    word-break: break-word;
  }
  .term-out-wrap {
    border-top: 1px solid rgba(255, 255, 255, 0.09);
    padding-top: 24px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .term-out-line {
    display: flex;
    align-items: baseline;
    gap: 14px;
    font-size: ${isVertical ? 22 : 24}px;
    line-height: 1.4;
    opacity: 0;
  }
  .term-check {
    color: #22C55E;
    font-weight: 800;
    flex-shrink: 0;
  }
  .term-out-text {
    color: #CBD5E1;
  }
  .tok-plain { color: #E2E8F0; }
  .tok-keyword { color: #C084FC; font-weight: 600; }
  .tok-command { color: #38BDF8; font-weight: 600; }
  .tok-string { color: #4ADE80; }
  .tok-comment { color: #64748B; font-style: italic; }
  .tok-number { color: #FBBF24; }
  .tok-flag { color: #F472B6; }
  .tok-prompt { color: #22C55E; font-weight: 700; }
  .tok-punct { color: #94A3B8; }
  .code-cursor {
    display: inline-block;
    width: ${isVertical ? 14 : 16}px;
    height: 1.15em;
    background: var(--accent-2);
    vertical-align: text-bottom;
    margin-left: 3px;
    border-radius: 2px;
  }

  /* FEATURES SCENE */
  .features-grid {
    display: grid;
    grid-template-columns: ${isVertical ? "1fr" : "repeat(2, minmax(0, 1fr))"};
    gap: ${isVertical ? 24 : 28}px;
    width: 100%;
    max-width: ${isVertical ? "952px" : "1620px"};
  }
  .feature-card {
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    border-radius: 22px;
    padding: ${isVertical ? "32px 34px" : "36px 38px"};
    display: flex;
    flex-direction: column;
    gap: 14px;
    box-shadow: 0 18px 45px rgba(0, 0, 0, 0.12);
  }
  .feature-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .feature-num {
    font-family: var(--font-mono);
    font-size: ${isVertical ? 20 : 18}px;
    font-weight: 700;
    color: var(--accent-2);
    letter-spacing: 0.1em;
  }
  .feature-tag {
    font-family: var(--font-mono);
    font-size: ${isVertical ? 17 : 16}px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--pill-text);
    background: var(--pill-bg);
    border: 1px solid var(--border-strong);
    padding: 5px 12px;
    border-radius: 8px;
  }
  .feature-title {
    font-family: var(--font-display);
    font-size: ${isVertical ? 34 : 33}px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--text);
    line-height: 1.18;
  }
  .feature-detail {
    font-size: ${isVertical ? 24 : 23}px;
    line-height: 1.42;
    color: var(--text-muted);
  }

  /* SCREENSHOT SCENE */
  .shot-frame {
    width: 100%;
    max-width: ${isVertical ? "952px" : "1480px"};
    border-radius: 22px;
    border: 1px solid var(--border-strong);
    background: var(--code-bg);
    overflow: hidden;
    box-shadow: 0 36px 90px rgba(0, 0, 0, 0.42);
  }
  .shot-viewport {
    width: 100%;
    height: ${isVertical ? "860px" : "620px"};
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0B0F19;
  }
  .shot-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform-origin: center center;
  }
  .shot-caption {
    padding: 18px 28px;
    font-family: var(--font-mono);
    font-size: 20px;
    color: var(--text-muted);
    background: var(--bg-elevated-strong);
    border-top: 1px solid var(--border);
  }

  /* OUTRO SCENE */
  .outro-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    width: 100%;
  }
  .outro-title {
    font-family: var(--font-display);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1.05;
    color: var(--text);
    margin-bottom: ${isVertical ? 20 : 18}px;
  }
  .outro-closing {
    font-size: ${isVertical ? 32 : 30}px;
    color: var(--text-muted);
    margin-bottom: ${isVertical ? 44 : 38}px;
    max-width: 900px;
  }
  .outro-cmd {
    display: inline-flex;
    align-items: center;
    gap: 18px;
    padding: ${isVertical ? "28px 40px" : "26px 46px"};
    border-radius: 18px;
    background: var(--cta-bg);
    border: 2px solid var(--cta-border);
    box-shadow: 0 0 60px var(--cta-glow);
    font-family: var(--font-mono);
    font-size: ${isVertical ? 34 : 38}px;
    font-weight: 600;
    color: #F8FAFC;
    margin-bottom: ${isVertical ? 42 : 36}px;
    max-width: 100%;
    word-break: break-all;
  }
  .outro-cmd-prompt {
    color: #22C55E;
    user-select: none;
  }
  .outro-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 16px;
    margin-bottom: 34px;
  }
  .meta-pill {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 12px 24px;
    border-radius: 999px;
    background: var(--bg-elevated);
    border: 1px solid var(--border-strong);
    font-family: var(--font-mono);
    font-size: ${isVertical ? 24 : 22}px;
    color: var(--text);
    font-weight: 500;
  }
  .meta-pill-stars {
    border-color: rgba(251, 191, 36, 0.45);
    background: rgba(251, 191, 36, 0.12);
    color: #FDE68A;
    font-weight: 700;
  }
  .meta-pill-repo {
    border-color: var(--out-panel-border);
    background: var(--pill-bg);
    color: var(--pill-text);
    font-weight: 600;
  }
  .outro-foot {
    font-family: var(--font-mono);
    font-size: ${isVertical ? 20 : 18}px;
    color: var(--text-subtle);
    letter-spacing: 0.06em;
  }
</style>
</head>
<body>
<div id="stage">
  <div class="bg-grid" id="bg-grid"></div>
  <div class="orb orb-1" id="orb-1"></div>
  <div class="orb orb-2" id="orb-2"></div>

  <div class="hud-top">
    <div class="hud-brand">
      <span class="hud-dot"></span>
      <span id="hud-name"></span>
    </div>
    <div id="hud-counter">01 / 05</div>
  </div>

  <div id="scenes-root"></div>

  <div class="progress-track">
    <div class="progress-fill" id="progress-fill"></div>
  </div>
</div>
<script>
${scriptBody}
</script>
</body>
</html>`;
}
