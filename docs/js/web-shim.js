/* Browser / iOS PWA compatibility shim for Overchange when Android window.App is absent. */
(function () {
  if (window.App) return;
  window.ocWeb = true;

  const SCREEN_KEY = "overchange_web_screen_v1";
  const AUTO_KEY = "overchange_web_autobackup_v1";

  function downloadFile(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(",");
    const mime = (parts[0].match(/:(.*?);/) || [])[1] || "image/png";
    const bin = atob(parts[1] || "");
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function showToast(text) {
    if (typeof note === "function") note(text);
    else console.log("[Overchange]", text);
  }

  function compress(text) {
    if (!window.pako) return "";
    const bytes = window.pako.deflate(text, { level: 9 });
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decompress(payload) {
    const bin = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return window.pako.inflate(Uint8Array.from(bin, (c) => c.charCodeAt(0)), { to: "string" });
  }

  let catalogCache = null;
  fetch("./catalog.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { catalogCache = d; })
    .catch(() => {});

  function closeScannerUi(overlay, stream, rafId) {
    if (rafId) cancelAnimationFrame(rafId);
    if (stream) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch {}
    }
    if (overlay && overlay.parentNode) overlay.remove();
  }

  function handleDecodedCode(mode, code) {
    const cleaned = String(code || "").trim();
    if (!cleaned) return;
    if (mode === "qr" || cleaned.startsWith("VOLTLOG1:") || cleaned.startsWith("VOLTLOG2:")) {
      if (typeof friend === "function") friend(cleaned);
      return;
    }
    if (typeof scanned === "function") {
      scanned("", "", "", cleaned, "1", "{}");
    }
  }

  function openManualCodeFallback(mode) {
    if (typeof sheet === "function" && typeof shut === "function") {
      sheet(
        `<p><b>${mode === "qr" ? "Paste friend code" : "Enter barcode"}</b></p>` +
        `<label><input id="oc_manual_code" placeholder="${mode === "qr" ? "VOLTLOG1:..." : "e.g. 9002490100070"}"></label>` +
        `<button class="go" id="oc_manual_go">Use code</button>` +
        `<button onclick="shut()">Cancel</button>`
      );
      setTimeout(() => {
        const btn = document.getElementById("oc_manual_go");
        const inp = document.getElementById("oc_manual_code");
        if (btn && inp) {
          btn.onclick = () => {
            const v = inp.value.trim();
            shut();
            if (v) handleDecodedCode(mode, v);
          };
        }
      }, 20);
    } else {
      const v = prompt(mode === "qr" ? "Paste friend code:" : "Enter barcode:");
      if (v) handleDecodedCode(mode, v);
    }
  }

  function decodeCanvas(canvas) {
    const Z = window.ZXing;
    if (!Z) return "";
    const hints = new Map([[Z.DecodeHintType.TRY_HARDER, true]]);
    try {
      const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));
      return new Z.MultiFormatReader().decode(bitmap, hints).getText();
    } catch { return ""; }
  }

  function draw(source, w, h, canvas, max) {
    const k = Math.min(1, max / Math.max(w, h));
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    canvas.getContext("2d", { willReadFrequently: true }).drawImage(source, 0, 0, canvas.width, canvas.height);
  }

  async function decodePhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      for (const max of [1600, 1000, 600]) {
        draw(img, img.naturalWidth, img.naturalHeight, canvas, max);
        const code = decodeCanvas(canvas);
        if (code) return code;
      }
      return "";
    } catch { return ""; } finally { URL.revokeObjectURL(url); }
  }

  /* The same metallic pop and fizz the Android app makes. */
  let audio, fizz;
  function popFizz() {
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
      if (!fizz) {
        const rate = audio.sampleRate;
        fizz = audio.createBuffer(1, Math.round(rate * 0.35), rate);
        const data = fizz.getChannelData(0);
        let last = 0;
        for (let i = 0; i < data.length; i++) {
          const s = i / rate, white = Math.random() * 2 - 1;
          const ring = (Math.sin(2 * Math.PI * 2100 * s) + 0.6 * Math.sin(2 * Math.PI * 3350 * s)) * Math.exp(-s * 55);
          data[i] = 0.67 * (ring * 0.35 + (white - last) * 0.5 * Math.exp(-s * 9) * Math.min(1, s / 0.03) * 0.3);
          last = white;
        }
      }
      const source = audio.createBufferSource();
      source.buffer = fizz;
      source.connect(audio.destination);
      source.start();
    } catch {}
  }

  async function startWebScanner(mode) {
    const overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:var(--bg);color:var(--fg);display:flex;flex-direction:column;gap:12px;padding:16px;";

    const title = document.createElement("div");
    title.style.cssText = "display:flex;justify-content:space-between;align-items:center;font-weight:700;";
    title.textContent = mode === "qr" ? "Scan friend QR code" : "Scan can barcode";

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Close";
    title.appendChild(closeBtn);

    const video = document.createElement("video");
    video.setAttribute("playsinline", "true");
    video.setAttribute("webkit-playsinline", "true");
    video.setAttribute("autoplay", "true");
    video.muted = true;
    video.style.cssText = "width:100%;max-height:52vh;object-fit:cover;border-radius:16px;background:#000;border:3px solid var(--a);";

    const canvas = document.createElement("canvas");

    const status = document.createElement("div");
    status.style.cssText = "font-size:14px;color:var(--mute);";
    status.textContent = "Starting camera...";

    const photoInput = document.createElement("input");
    photoInput.type = "file";
    photoInput.accept = "image/*";
    photoInput.capture = "environment";
    photoInput.style.display = "none";

    const photoBtn = document.createElement("button");
    photoBtn.className = "go";
    photoBtn.textContent = "Take / pick photo to scan";

    const manualBtn = document.createElement("button");
    manualBtn.textContent = "Type barcode / code instead";

    overlay.append(title, video, status, photoBtn, manualBtn, photoInput);
    document.body.appendChild(overlay);

    let stream = null;
    let timerId = 0;
    let active = true;

    const cleanup = () => {
      active = false;
      if (timerId) clearInterval(timerId);
      closeScannerUi(overlay, stream, 0);
    };
    closeBtn.onclick = cleanup;
    manualBtn.onclick = () => {
      cleanup();
      openManualCodeFallback(mode);
    };
    photoBtn.onclick = () => photoInput.click();
    photoInput.onchange = async () => {
      const file = photoInput.files && photoInput.files[0];
      if (!file) return;
      status.textContent = "Reading photo...";
      const code = await decodePhoto(file);
      photoInput.value = "";
      if (!active) return;
      if (!code) { status.textContent = "No barcode or QR found. Move closer, avoid glare, or type it."; return; }
      cleanup();
      handleDecodedCode(mode, code);
    };

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status.textContent = "Live camera not available here. Use photo scan or manual entry.";
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      video.srcObject = stream;
      await video.play();

      if (!active) { stream.getTracks().forEach((t) => t.stop()); return; } // closed while asking permission
      status.textContent = "Point camera at a barcode or QR code...";
      timerId = setInterval(() => {
        if (!active || video.readyState < 2) return;
        draw(video, video.videoWidth, video.videoHeight, canvas, 1280);
        const value = decodeCanvas(canvas);
        if (value) { cleanup(); handleDecodedCode(mode, value); }
      }, 300);
    } catch {
      status.textContent = "Camera blocked/unavailable. Use photo scan or type it.";
    }
  }

  function makeQrBase64(text) {
    try {
      const s = String(text || "");
      if (!s) return "";
      let canvas = null;
      if (typeof window.qrcode === "function") {
        window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs["UTF-8"];
        const qr = window.qrcode(0, "M");
        qr.addData(s);
        qr.make();
        const n = qr.getModuleCount();
        const scale = 8;
        const pad = 24;
        canvas = document.createElement("canvas");
        canvas.width = n * scale + pad * 2;
        canvas.height = n * scale + pad * 2;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#0c0e11";
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect(pad + c * scale, pad + r * scale, scale, scale);
            }
          }
        }
      } else {
        // Fallback canvas badge so compare() never shows a dead blank when offline/CDN blocked
        canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 180;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#0c0e11";
        ctx.font = "bold 18px monospace";
        ctx.fillText("QR library unavailable offline", 24, 42);
        ctx.font = "14px monospace";
        ctx.fillText(s.slice(0, 52), 24, 84);
        if (s.length > 52) ctx.fillText(s.slice(52, 104), 24, 110);
      }
      const dataUrl = canvas.toDataURL("image/png");
      return dataUrl.split(",")[1] || "";
    } catch {
      return "";
    }
  }

  function enhanceCompareSheet() {
    const sheetEl = document.getElementById("sheet");
    if (!sheetEl) return;
    const box = sheetEl.querySelector("div");
    if (!box || box.dataset.ocQrEnhanced) return;
    const text = box.textContent || "";
    if (!text.includes("Let your friend scan this")) return;
    box.dataset.ocQrEnhanced = "1";

    const copyBtn = document.createElement("button");
    copyBtn.textContent = "Copy my code";
    copyBtn.onclick = () => {
      try {
        const drinks = (JSON.parse(localStorage.cc || "{}").log || []).filter((e) => !e.pw);
        const map = {};
        for (const e of drinks) map[(e.brand + "|" + e.flavour).toLowerCase()] = (e.brand + " " + e.flavour).slice(0, 50);
        const f = Object.values(map);
        const code = "VOLTLOG1:" + JSON.stringify({ c: f.length, f });
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code);
        showToast("Copied friend code.");
      } catch {
        showToast("Could not copy code.");
      }
    };

    const pasteBtn = document.createElement("button");
    pasteBtn.textContent = "Paste friend's code";
    pasteBtn.onclick = () => {
      shut();
      openManualCodeFallback("qr");
    };

    const closeBtn = [...box.querySelectorAll("button")].find((b) => (b.textContent || "").trim() === "Close");
    if (closeBtn) {
      box.insertBefore(copyBtn, closeBtn);
      box.insertBefore(pasteBtn, closeBtn);
    } else {
      box.append(copyBtn, pasteBtn);
    }
  }

  const sheetObs = new MutationObserver(() => enhanceCompareSheet());
  sheetObs.observe(document.documentElement, { childList: true, subtree: true });

  window.App = {
    isWebShim: true,
    savedScreen() {
      try { return sessionStorage.getItem(SCREEN_KEY) || ""; } catch { return ""; }
    },
    screen(json) {
      try { sessionStorage.setItem(SCREEN_KEY, json || ""); } catch {}
    },
    look(json) {
      try {
        const o = JSON.parse(json || "{}");
        const bg = o?.colors?.bg;
        if (bg) {
          let meta = document.querySelector('meta[name="theme-color"]');
          if (!meta) {
            meta = document.createElement("meta");
            meta.name = "theme-color";
            document.head.appendChild(meta);
          }
          meta.content = bg;
        }
      } catch {}
    },
    clean() {},
    feedback(sound) { if (sound) popFizz(); },
    tick(kind, strong) {
      const pattern = { tap: [15], choice: [12, 40, 12], nav: [25], log: [45], remove: [40, 60, 40], badge: [30, 60, 30, 60, 70] }[kind] || [15];
      navigator.vibrate?.(pattern.map((ms, i) => (strong && i % 2 == 0 ? Math.round(ms * 1.8) : ms)));
    },
    lastExternal() { return ""; },
    clearLastExternal() {},
    undoExternal() {},
    autoBackup() {
      try {
        return localStorage.getItem(AUTO_KEY) || JSON.stringify({ enabled: false, folder: "" });
      } catch {
        return JSON.stringify({ enabled: false, folder: "" });
      }
    },
    autoToggle(on) {
      try {
        localStorage.setItem(AUTO_KEY, JSON.stringify({ enabled: !!on, folder: "Browser storage" }));
      } catch {}
      showToast(on ? "Browser auto-save is on." : "Browser auto-save paused.");
    },
    chooseFolder() {
      showToast("iOS Safari uses browser storage + Export Backup.");
    },
    backupNow() {
      try {
        const raw = localStorage.cc || "{}";
        downloadFile("overchange-backup-" + new Date().toISOString().slice(0, 10) + ".json", raw, "application/json");
      } catch {
        showToast("Could not create backup file.");
      }
    },
    export(state) {
      downloadFile("overchange-export.json", state, "application/json");
    },
    exportCsv(text) {
      downloadFile("overchange-log.csv", text, "text/csv;charset=utf-8");
    },
    restore() {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.onchange = () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            localStorage.cc = String(reader.result || "");
            showToast("Backup restored. Reloading...");
            setTimeout(() => location.reload(), 500);
          } catch {
            showToast("Invalid backup file.");
          }
        };
        reader.readAsText(file);
      };
      input.click();
    },
    share(pngBase64) {
      const dataUrl = pngBase64.startsWith("data:") ? pngBase64 : "data:image/png;base64," + pngBase64;
      const blob = dataUrlToBlob(dataUrl);
      const file = new File([blob], "energy-wrapped.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: "Energy Wrapped" }).catch(() => {
          downloadFile("energy-wrapped.png", blob, "image/png");
        });
      } else {
        downloadFile("energy-wrapped.png", blob, "image/png");
        showToast("Saved Energy Wrapped image.");
      }
    },
    qr(text) {
      return makeQrBase64(text);
    },
    compress,
    decompress,
    catalog() {
      return catalogCache ? JSON.stringify(catalogCache) : "{}";
    },
    lookup(code) {
      const entry = catalogCache?.codes?.[code];
      if (typeof looked === "function") {
        looked(code, entry ? JSON.stringify(entry) : "");
      }
    },
    scan(mode) {
      startWebScanner(mode || "can");
    },
    gallery() {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        showToast("Reading photo...");
        const code = await decodePhoto(file);
        if (code) handleDecodedCode("can", code);
        else showToast("No barcode found in that photo.");
      };
      input.click();
    }
  };

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => {
      document.querySelectorAll("button, a").forEach((el) => {
        const t = (el.textContent || "").trim().toLowerCase();
        if (t.includes("widget") || t.includes("tile") || t.includes("auto backup") || t.includes("choose folder")) {
          el.style.display = "none";
        }
      });
    }, 200);
  });
})();
