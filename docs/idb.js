/* Web data lives in IndexedDB. The app scripts start only after it has been read. */
(() => {
  const files = ['js/web-shim.js', 'js/web-backup.js', 'js/calc.js', 'js/i18n.js', 'js/theme.js', 'js/schema.js', 'js/store.js', 'js/changelog.js', 'js/views.js', 'js/form.js', 'js/recent.js', 'js/rename.js', 'js/scan.js', 'js/habits.js', 'js/badges.js', 'js/backup.js', 'js/social.js', 'js/screen.js', 'js/swipe.js', 'js/picker.js', 'js/packs.js', 'js/cloud-config.js', 'js/cloud.js', 'js/pings.js', 'js/push.js', 'js/main.js'];
  const start = () => {
    const late = document.readyState == "complete";
    files.forEach((src, i) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      if (late && i == files.length - 1) s.onload = () => dispatchEvent(new Event("load"));
      document.body.appendChild(s);
    });
  };
  const failed = () => {
    if (localStorage.cc) return start(); // nothing has moved yet
    document.getElementById("msg").textContent = "Could not open storage. Close other tabs and reload.";
  };
  const open = indexedDB.open("overcharge_state", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("s");
  open.onerror = failed;
  open.onsuccess = () => {
    const db = open.result;
    const get = db.transaction("s").objectStore("s").get("cc");
    get.onerror = failed;
    get.onsuccess = () => {
      window.ocState = get.result;
      window.ocSave = (json) => {
        window.ocState = json;
        const t = db.transaction("s", "readwrite");
        t.objectStore("s").put(json, "cc");
        t.oncomplete = () => localStorage.removeItem("cc");
        t.onabort = () => note("Could not save. Export a backup now.");
      };
      start();
    };
  };
})();
