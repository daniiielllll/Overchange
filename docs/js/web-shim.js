/* Browser / iOS PWA compatibility shim for Overchange when Android window.App is absent. */
(function () {
  if (window.App) return;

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

  function fallbackDecompress(payload) {
    try {
      return decodeURIComponent(escape(atob(payload)));
    } catch {
      return payload;
    }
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

  async function startWebScanner(mode) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Camera not available here. Enter code manually.");
      openManualCodeFallback(mode);
      return;
    }

    const overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:#0c0e11;color:#f2f5f8;display:flex;flex-direction:column;gap:12px;padding:16px;";

    const title = document.createElement("div");
    title.style.cssText = "display:flex;justify-content:space-between;align-items:center;font-weight:700;";
    title.textContent = mode === "qr" ? "Scan friend QR code" : "Scan can barcode";

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Close";
    title.appendChild(closeBtn);

    const video = document.createElement("video");
    video.setAttribute("playsinline", "true");
    video.setAttribute("autoplay", "true");
    video.style.cssText = "width:100%;max-height:65vh;object-fit:cover;border-radius:16px;background:#000;";

    const status = document.createElement("div");
    status.style.cssText = "font-size:14px;color:#a5aebb;";
    status.textContent = "Starting camera...";

    const manualBtn = document.createElement("button");
    manualBtn.textContent = "Type barcode / code instead";

    overlay.append(title, video, status, manualBtn);
    document.body.appendChild(overlay);

    let stream = null;
    let rafId = 0;
    let active = true;

    const cleanup = () => {
      active = false;
      closeScannerUi(overlay, stream, rafId);
    };
    closeBtn.onclick = cleanup;
    manualBtn.onclick = () => {
      cleanup();
      openManualCodeFallback(mode);
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      video.srcObject = stream;
      await video.play();

      const hasBarcodeDetector = typeof window.BarcodeDetector === "function";
      let detector = null;
      if (hasBarcodeDetector) {
        try {
          detector = new window.BarcodeDetector({
            formats: ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128"]
          });
        } catch {
          detector = null;
        }
      }

      const hasZxing = !!(window.ZXing && window.ZXing.BrowserMultiFormatReader);
      if (!detector && !hasZxing) {
        status.textContent = "Live decoder unavailable in this browser. Use manual entry or pick a photo.";
        return;
      }

      status.textContent = "Point camera at a barcode or QR code...";

      const zxingReader = !detector && hasZxing ? new window.ZXing.BrowserMultiFormatReader() : null;

      const tick = async () => {
        if (!active) return;
        try {
          if (detector && video.readyState >= 2) {
            const codes = await detector.detect(video);
            if (codes && codes.length && codes[0].rawValue) {
              const value = codes[0].rawValue;
              cleanup();
              handleDecodedCode(mode, value);
              return;
            }
          } else if (zxingReader && video.readyState >= 2) {
            const result = await new Promise((resolve) => {
              zxingReader.decodeOnceFromVideoElement(video).then(resolve).catch(() => resolve(null));
            });
            if (result && result.getText) {
              const value = result.getText();
              cleanup();
              handleDecodedCode(mode, value);
              return;
            }
          }
        } catch {}
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch (err) {
      cleanup();
      showToast("Camera permission denied or unavailable. Use manual entry.");
      openManualCodeFallback(mode);
    }
  }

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
    decompress(payload) {
      return fallbackDecompress(payload);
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
      input.onchange = () => showToast("Photo attached in web mode.");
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
