const CODE = PUZZLES.map(p => p.digit).join("").toUpperCase();
const norm = s => s.trim().toLowerCase().replace(/\s+/g, "");
let solved = {}, opened = false, db = null, photos = [];
const $ = id => document.getElementById(id);
const isOpen = i => i === 0 || !!solved[i - 1];
const allSolved = () => PUZZLES.every((_, i) => solved[i]);

function render() {
  $("vault").innerHTML = PUZZLES.map((p, i) => `<div class="slot ${solved[i] ? "on" : ""}">${solved[i] ? p.digit : "_"}</div>`).join("");
  $("list").innerHTML = "";
  PUZZLES.forEach((p, i) => {
    const open = isOpen(i) || !!solved[i];
    const d = document.createElement("div"); d.className = "card" + (solved[i] ? " done" : "");
    if (!open) d.style.opacity = ".5";
    const t = document.createElement("div"); t.className = "tag"; t.textContent = (solved[i] ? "TAASTATUD · " : open ? "KRÜPTEERITUD · " : "LUKUS · ") + p.title;
    const q = document.createElement("div"); q.style.whiteSpace = "pre-line"; q.textContent = open ? p.prompt : "Taasta eelmine fail esmalt.";
    d.append(t, q);
    if (!solved[i] && open) {
      const inp = document.createElement("input"); inp.type = "text"; inp.placeholder = "parool"; inp.autocomplete = "off";
      const b = document.createElement("button"); b.textContent = "DEKRÜPTI";
      const e = document.createElement("div"); e.className = "err";
      b.onclick = () => { if (!isOpen(i)) { e.textContent = "TAASTA ENNE EELMINE FAIL"; return } if (p.answer.split("|").map(norm).includes(norm(inp.value))) { e.textContent = ""; mark("p" + i, i) } else { e.textContent = "JUURDEPÄÄS KEELATUD"; inp.value = "" } };
      d.append(inp, b, e);
    }
    $("list").append(d);
  });
  $("final").classList.toggle("hide", !opened);
  $("finalText").textContent = FINAL_TEXT;
  $("finalText").style.whiteSpace = "pre-line";
  $("codeBox").classList.toggle("hide", opened);
  const g = $("gallery"); g.innerHTML = "";
  photos.forEach(ph => {
    if (typeof ph.img !== "string" || !ph.img.startsWith("data:image/jpeg;base64,")) return;
    const im = document.createElement("img"); im.src = ph.img; im.alt = ""; g.append(im);
  });
}
function mark(key, i) {
  if (i !== undefined) solved[i] = true; else opened = true;
  render();
  if (db) { db.doc("vault/" + key).set({ done: true }).catch(() => { $("status").textContent = "ei sünkrooni, ainult kohalik" }) }
}
$("codeBtn").onclick = () => {
  if (!allSolved()) { $("codeErr").textContent = "TAASTA ENNE KÕIK FAILID"; return }
  if ($("code").value.trim().toUpperCase() === CODE) { $("codeErr").textContent = ""; mark("final") }
  else { $("codeErr").textContent = "VALE KOOD"; $("code").value = "" }
};

function shrink(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = rej;
    fr.onload = () => {
      const img = new Image();
      img.onerror = rej;
      img.onload = () => {
        const s = Math.min(1, 360 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL("image/jpeg", 0.6));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
$("cam").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  $("camErr").textContent = "";
  try {
    const img = await shrink(f);
    const rec = { img, t: Date.now() };
    if (db) { await db.collection("photos").add(rec) }
    else { photos.push(rec); render() }
  } catch (err) { $("camErr").textContent = "Pildi salvestamine ebaõnnestus." }
};

let armed = false;
$("reset").onclick = async () => {
  const b = $("reset");
  if (!armed) { armed = true; b.textContent = "vajuta uuesti: kustuta kõik"; setTimeout(() => { armed = false; b.textContent = "lähtesta" }, 4000); return }
  armed = false; b.textContent = "lähtestan…";
  solved = {}; opened = false; photos = []; render();
  if (db) {
    let fail = false;
    for (const k of [...PUZZLES.map((_, i) => "p" + i), "final"]) { try { await db.doc("vault/" + k).delete() } catch (e) { fail = true } }
    try { const s = await db.collection("photos").get(); for (const d of s.docs) { await db.doc("photos/" + d.id).delete() } } catch (e) { fail = true }
    $("status").textContent = fail ? "lähtestamine ebaõnnestus osaliselt" : "lähtestatud";
  }
  b.textContent = "lähtesta";
};

(async () => {
  render();
  try {
    if (typeof claude !== "undefined") {
      db = await claude.use("db");
      const user = await claude.use("user");
      if (user && (await user.isOwner())) $("reset").classList.remove("hide");
    } else if (typeof firebase !== "undefined" && window.FIREBASE_CONFIG && FIREBASE_CONFIG.projectId) {
      firebase.initializeApp(FIREBASE_CONFIG);
      db = firebase.firestore();
      if (new URLSearchParams(location.search).has("admin")) $("reset").classList.remove("hide");
    }
  } catch (e) { db = null }
  if (!db) { $("mode").textContent = "KOHALIK"; $("status").textContent = "üksi režiim: ei sünkrooni"; return }
  $("mode").textContent = "ÜHENDATUD";
  const t = setTimeout(() => { $("status").textContent = "sünkroon aeglane, ainult kohalik" }, 10000);
  db.collection("vault").onSnapshot(snap => {
    clearTimeout(t);
    const s = {}; let o = false;
    snap.docs.forEach(d => { if (d.id === "final") o = true; else if (/^p\d$/.test(d.id)) s[+d.id.slice(1)] = true });
    solved = s; opened = o; render();
  }, () => { $("status").textContent = "sünkrooni viga, ainult kohalik" });
  db.collection("photos").onSnapshot(snap => {
    photos = snap.docs.map(d => d.data() || {}).sort((a, b) => (a.t || 0) - (b.t || 0)); render();
  }, () => { });
})();
