/* Web/iOS backup files and photo storage. Entries hold "idb:<name>"; the picture lives in IndexedDB. */
(function () {
  if (!window.ocWeb) return;
  const urls = new Map(),
    blobs = new Map();
  let dbp;
  const open = () =>
    (dbp ||= new Promise((ok, no) => {
      const r = indexedDB.open("overcharge_photos", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("p");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    }));
  async function tx(mode, run) {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction("p", mode),
        out = run(t.objectStore("p"));
      t.oncomplete = () => ok(out);
      t.onerror = t.onabort = () => no(t.error); // a full disk arrives as an abort
    });
  }
  const hold = (name, blob) => {
    blobs.set(name, blob);
    urls.set(name, URL.createObjectURL(blob));
  };
  const drop = (name) => {
    URL.revokeObjectURL(urls.get(name));
    urls.delete(name);
    blobs.delete(name);
    return tx("readwrite", (s) => s.delete(name)).catch(() => {});
  };
  // Only stored photos are ever shown: no broken file:// paths, no remote addresses from a file.
  window.ocPhotoBytes = () => [...blobs.values()].reduce((n, b) => n + b.size, 0);
  window.ocPhoto = (s) => (String(s || "").startsWith("idb:") ? urls.get(s.slice(4)) || "" : "");

  window.addEventListener("load", async () => {
    try {
      await tx("readonly", (s) => {
        s.openCursor().onsuccess = (ev) => {
          const c = ev.target.result;
          if (!c) return;
          hold(c.key, c.value);
          c.continue();
        };
      });
      if (urls.size && !form) view();
    } catch {}
  });

  const base = (uri) => {
    const n = String(uri || "").split("/").pop();
    try {
      return decodeURIComponent(n);
    } catch {
      return n;
    }
  };

  /* Runs after the user confirms. A photo that is missing or does not fit is left out; the entry stays. */
  async function restoreWithPhotos(x, zip) {
    note("Restoring…");
    const prefix = "r" + Date.now() + "_",
      added = [];
    let lost = 0,
      unpacked = 0,
      i = 0;
    for (const e of x.log) {
      const old = e.photo || "",
        img = e.img;
      delete e.img;
      e.photo = "";
      if (!old && !img) continue;
      try {
        let blob;
        if (img) blob = new Blob([Uint8Array.from(atob(img.replace(/\s/g, "")), (c) => c.charCodeAt(0))], { type: "image/jpeg" });
        else {
          const file = zip?.file("photos/" + base(old));
          if (file) {
            const { parts, size } = await readCapped(file, "uint8array", Math.min(MAX_PHOTO, MAX_PHOTOS - unpacked));
            unpacked += size;
            blob = new Blob(parts, { type: "image/jpeg" });
          }
          else if (old.startsWith("idb:")) blob = blobs.get(old.slice(4));
        }
        if (!blob?.size) throw 0;
        const name = prefix + i++;
        await tx("readwrite", (s) => s.put(blob, name));
        hold(name, blob);
        added.push(name);
        e.photo = "idb:" + name;
      } catch {
        lost++;
      }
    }
    // label reference pictures are only used by the Android scanner
    for (const m of Object.values(x.seenMeta || {})) delete m.ref;
    if (!applyBackup(x)) return Promise.all(added.map(drop));
    const used = new Set(S.log.map((e) => e.photo));
    await Promise.all([...urls.keys()].filter((n) => !used.has("idb:" + n)).map(drop));
    navigator.storage?.persist?.().catch(() => {});
    note(lost ? `Restored. ${lost} photo(s) were missing or did not fit.` : "Backup restored.");
  }

  const MAX_ZIP = 200 * 1024 * 1024,
    MAX_PHOTO = 10 * 1024 * 1024,
    MAX_PHOTOS = 300 * 1024 * 1024;

  /* Unpacks in chunks and stops at the limit, whatever size the ZIP header claims. */
  const readCapped = (entry, type, max) =>
    new Promise((ok, no) => {
      const parts = [];
      let size = 0, over = false;
      const stream = entry.internalStream(type);
      stream
        .on("data", (chunk) => {
          if (over) return;
          size += chunk.length;
          if (size > max) {
            over = true;
            parts.length = 0;
            stream.pause();
            return no(new Error("too large"));
          }
          parts.push(chunk);
        })
        .on("error", no)
        .on("end", () => ok({ parts, size }))
        .resume();
    });

  window.ocImport = async function (file) {
    try {
      if (file.size > MAX_ZIP) throw 0;
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      let zip = null,
        text;
      if (head.join() == "80,75,3,4") {
        zip = await JSZip.loadAsync(file);
        const state = zip.file("state.json");
        if (!state || Object.keys(zip.files).length > 5000) throw 0;
        text = (await readCapped(state, "string", 20e6)).parts.join("");
      } else {
        text = await file.text();
        if (/\.csv$/i.test(file.name)) return importCsv(text.replace(/^\uFEFF/, ""));
      }
      restore(text, (x) => restoreWithPhotos(x, zip));
    } catch {
      note("That file is not an Overcharge, Voltlog or Energy Max backup.");
    }
  };

  /* JSON export with photos inside as base64, which both web and Android can import. */
  window.ocExport = async function (state, name) {
    try {
      const x = JSON.parse(state),
        { log = [], ...rest } = x,
        head = JSON.stringify(rest).slice(0, -1),
        parts = [head + (head.length > 1 ? "," : "") + '"log":['];
      for (const [n, e] of log.entries()) {
        const blob = e.photo?.startsWith("idb:") && blobs.get(e.photo.slice(4));
        if (blob) {
        e.img = await new Promise((ok, no) => {
          const r = new FileReader();
          r.onload = () => ok(r.result.split(",")[1]);
          r.onerror = no;
          r.readAsDataURL(blob);
        });
        e.photo = "";
        }
        parts.push((n ? "," : "") + JSON.stringify(e));
        delete e.img;
      }
      parts.push("]}");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(parts, { type: "application/json" }));
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
      note("Could not create backup file.");
    }
  };
})();
