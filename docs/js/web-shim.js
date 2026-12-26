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

  // Lightweight fallback codec if social.js calls App.decompress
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
    scan() {
      showToast("Camera barcode scan is Android-only. Use manual add or catalog.");
    },
    gallery() {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = () => showToast("Photo attached in web mode.");
      input.click();
    }
  };

  // Hide Android-only controls once the DOM renders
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
