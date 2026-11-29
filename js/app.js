(() => {
  "use strict";

  const SITE = window.SITE;
  const QUIZ = window.QUIZ;
  const TEKSTEN = window.TEKSTEN;
  const $ = (sel) => document.querySelector(sel);
  const OPSLAG = "std-amelie-michiel";
  const LOCALE = { nl: "nl-BE", fr: "fr-BE", en: "en-GB" };
  const STIJLEN = ["hoeve", "veldbloemen", "blauwe-inkt"];
  const ACHTERGRONDEN = ["standaard", "lichtblauw", "donkerblauw", "geel"];
  const AANWEZIG_NL = { ja: "Ja, zeker", misschien: "Waarschijnlijk", nee: "Helaas niet" };

  const opslag = {
    lees() {
      try { return JSON.parse(localStorage.getItem(OPSLAG)) || {}; } catch { return {}; }
    },
    schrijf(data) {
      try { localStorage.setItem(OPSLAG, JSON.stringify({ ...opslag.lees(), ...data })); } catch { /* privévenster */ }
    },
  };

  const params = new URLSearchParams(location.search);
  const isDinerGast = Boolean(SITE.dinerCode) && params.get("k") === SITE.dinerCode;
  const namen = `${SITE.namen.een} & ${SITE.namen.twee}`;

  let taal = kiesTaal();
  let huidige = 0;
  let keuzes = [];      // gekozen antwoord per vraag
  let titels = [];      // welke "Juist!/Bijna" per vraag
  let naQuiz = false;

  /* ---------- taal ---------- */

  function kiesTaal() {
    const kandidaten = [params.get("lang"), opslag.lees().taal, (navigator.language || "").slice(0, 2)];
    return kandidaten.find((k) => SITE.talen.includes(k)) || SITE.standaardTaal;
  }

  function t(sleutel, vars = {}) {
    // een ontbrekende tekst toont niets in plaats van de sleutel (zoals "gegevensHieronder")
    const s = TEKSTEN[taal]?.[sleutel] ?? TEKSTEN.nl[sleutel] ?? "";
    if (typeof s !== "string") return s;
    const standaard = { namen, een: SITE.namen.een, twee: SITE.namen.twee };
    return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : standaard[k] ?? m));
  }

  // vertaal een { nl, fr, en, de }-object uit de config
  function vt(obj) {
    if (obj == null) return "";
    const s = typeof obj === "string" ? obj : obj[taal] ?? obj.nl ?? "";
    return s.replace("{datum}", datumLang());
  }

  const datumLang = () =>
    new Date(`${SITE.datum.iso}T12:00:00`).toLocaleDateString(LOCALE[taal], {
      weekday: "long", day: "numeric", month: "long", year: "numeric",
    });

  function zetTaal(nieuw) {
    taal = nieuw;
    opslag.schrijf({ taal });
    document.documentElement.lang = LOCALE[taal];
    document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
    document.querySelectorAll("[data-t-html]").forEach((el) => { el.innerHTML = t(el.dataset.tHtml); });
    document.querySelectorAll("[data-t-ph]").forEach((el) => { el.placeholder = t(el.dataset.tPh); });
    document.querySelectorAll("[data-t-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.tAria)));
    document.querySelectorAll("[data-t-alt]").forEach((el) => { el.alt = t(el.dataset.tAlt); });
    document.querySelectorAll("[data-taal]").forEach((k) => k.setAttribute("aria-pressed", k.dataset.taal === taal));

    $("#std-datum").textContent = SITE.datum.kort;
    $("#std-plaats").textContent = `${SITE.feest.locatie} · ${SITE.feest.gemeente}`;
    $("#voet-tekst").textContent = `${namen} · ${datumLang()}`;
    zetScore();
    bouwTijdlijn();
    bouwAgendaLink();
    if ($("#quiz").classList.contains("actief")) toonVraag(false);
  }

  function bouwTaalknoppen() {
    const nav = $("#talen");
    SITE.talen.forEach((code) => {
      const knop = document.createElement("button");
      knop.type = "button";
      knop.dataset.taal = code;
      knop.textContent = code.toUpperCase();
      knop.title = TEKSTEN[code].taalNaam;
      knop.lang = code;
      knop.addEventListener("click", () => zetTaal(code));
      nav.append(knop);
    });
  }

  /* ---------- stijl ---------- */

  function zetStijl(stijl) {
    if (!STIJLEN.includes(stijl)) stijl = "hoeve";
    document.documentElement.dataset.stijl = stijl;
    document.querySelectorAll("[data-stijl-knop]").forEach((k) =>
      k.setAttribute("aria-pressed", k.dataset.stijlKnop === stijl));
    if (SITE.stijlKiezer) opslag.schrijf({ stijl });
  }

  function zetAchtergrond(achtergrond) {
    if (!ACHTERGRONDEN.includes(achtergrond)) achtergrond = "standaard";
    document.documentElement.dataset.achtergrond = achtergrond;
    document.querySelectorAll("[data-achtergrond-knop]").forEach((k) =>
      k.setAttribute("aria-pressed", k.dataset.achtergrondKnop === achtergrond));
    const meta = document.querySelector('meta[name="theme-color"]');
    meta.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    if (SITE.stijlKiezer) opslag.schrijf({ achtergrond });
  }

  /* ---------- schermen ---------- */

  function toonScherm(id) {
    document.querySelectorAll(".scherm").forEach((s) => s.classList.toggle("actief", s.id === id));
    if (id !== "quiz") document.querySelectorAll(".vraag-beeld video").forEach((v) => v.pause());
    $("#voortgang").hidden = id !== "quiz";
    window.scrollTo({ top: 0, behavior: "instant" });
    if (id === "intro") {
      sluitUitnodiging();
      speelEnvelop($("#intro-scene"));
    }
  }

  /* ---------- startenvelop: eerst dicht, open bij een klik ---------- */
  const introScene = $("#intro-scene");

  // hoe hoog de brief boven de envelop uitsteekt: zolang de envelop dicht is, schuift die ruimte weg
  function meetZak() {
    const schacht = introScene.querySelector(".schacht");
    const zak = schacht.offsetHeight + parseFloat(getComputedStyle(schacht).marginBottom);
    introScene.style.setProperty("--zak", `${Math.max(0, zak)}px`);
  }
  function zetVoetTekst() {
    const voet = $("#intro-voet");
    voet.dataset.t = introScene.classList.contains("dicht") ? "introOpen" : "introVoet";
    voet.textContent = t(voet.dataset.t);
    // het zegel zegt wat het doet: eerst de envelop openen, daarna de quiz starten
    const zegel = $("#start");
    zegel.dataset.tAria = introScene.classList.contains("dicht") ? "introOpen" : "introStart";
    zegel.setAttribute("aria-label", t(zegel.dataset.tAria));
  }
  function sluitUitnodiging() {
    introScene.classList.add("dicht");
    introScene.classList.remove("open");
    clearTimeout(introScene.vangnet);
    introScene.classList.remove("brief-klaar");
    meetZak();
    zetVoetTekst();
  }
  function openUitnodiging() {
    if (!introScene.classList.contains("dicht")) return;
    introScene.classList.remove("dicht");
    introScene.classList.add("open");
    zetVoetTekst();
    briefVangnet(introScene, 2000);
  }
  // zolang de envelop dicht is, opent een klik (ook op het zegel) de envelop in plaats van de quiz te starten
  introScene.addEventListener("click", (e) => {
    if (!introScene.classList.contains("dicht")) return;
    e.stopPropagation();
    openUitnodiging();
  }, true);
  window.addEventListener("resize", () => { if (introScene.classList.contains("dicht")) meetZak(); });
  // de hoogte van de brief hangt af van de tekening en het lettertype: opnieuw meten zodra die er zijn
  introScene.querySelector(".sticker").addEventListener("load", () => { if (introScene.classList.contains("dicht")) meetZak(); });
  document.fonts?.ready.then(() => { if (introScene.classList.contains("dicht")) meetZak(); });

  // envelop schuift binnen, daarna schuift de brief eruit (zie .scene.binnen in de CSS)
  function speelEnvelop(scene) {
    scene.classList.remove("binnen");
    void scene.offsetWidth;
    scene.classList.add("binnen");
    briefVangnet(scene, 2200);
  }

  // vangnet: sommige gsm-browsers (bv. in Messenger) maken het uitschuiven van de brief niet af, waardoor
  // die onzichtbaar in de envelop blijft zitten. Na afloop zetten we de brief daarom altijd vast op zijn plaats.
  function briefVangnet(scene, ms) {
    scene.classList.remove("brief-klaar");
    clearTimeout(scene.vangnet);
    scene.vangnet = setTimeout(() => scene.classList.add("brief-klaar"), ms);
  }

  /* ---------- quiz ---------- */

  let selectie = new Set();   // aangeduide antwoorden bij de huidige vraag, nog niet getoond
  let kaart = null;           // Leaflet-kaart bij een kaartvraag
  let pinnen = [];            // markers op die kaart
  let openPin = null;         // pin waarvan de info getoond wordt
  let kaartGrens = null;      // gebied dat de kaart moet tonen

  const keuzeLijst = (q) => (q.kaart ? q.kaart.pinnen : q.antwoorden);
  const alleGoed = (q) => !q.kaart && (q.juist == null || q.juist === "alle");
  const juisteSet = (q) =>
    q.kaart
      ? q.kaart.pinnen.flatMap((p, i) => (p.juist ? [i] : []))
      : [].concat(q.juist);

  // juist = precies de juiste antwoorden aangeduid, niet meer en niet minder
  function isJuist(q, gekozen) {
    if (alleGoed(q)) return gekozen.length > 0;
    const juist = juisteSet(q);
    return gekozen.length === juist.length && juist.every((i) => gekozen.includes(i));
  }

  function status(q, i, gekozen) {
    const aangeduid = gekozen.includes(i);
    if (alleGoed(q)) return aangeduid ? "juist" : "";
    const hoort = juisteSet(q).includes(i);
    if (hoort) return aangeduid ? "juist" : "gemist";
    return aangeduid ? "fout" : "";
  }

  function startQuiz() {
    huidige = 0;
    keuzes = [];
    titels = [];
    toonScherm("quiz");
    toonVraag(true);
  }

  function toonVraag(nieuw) {
    const q = QUIZ[huidige];
    const getoond = keuzes[huidige] !== undefined;
    $("#vraag-nr").textContent = t("vraagNr", { n: huidige + 1, t: QUIZ.length });
    $("#vraag-tekst").textContent = vt(q.vraag);
    let hint = t(q.kaart ? "kaartHint" : "meerdereHint");
    if (q.kaart) {
      const n = q.kaart.pinnen.filter((p) => p.juist).length;
      hint += " " + (n === 1 ? t("kaartAantal1") : t("kaartAantal", { n }));
    }
    $("#vraag-hint").textContent = getoond ? "" : hint;

    $("#vraag-zegel").textContent = huidige + 1;
    $("#naar-vorige").disabled = huidige === 0;
    $("#naar-volgende").querySelector("[data-t]").textContent = t(huidige === QUIZ.length - 1 ? "laatste" : "volgende");

    if (nieuw) {
      selectie = new Set();
      bouwBeeld(q);
      speelEnvelop($("#vraag-scene"));
    }

    const box = $("#antwoorden");
    box.replaceChildren();
    box.className = "antwoorden";
    // de antwoorden liggen in twee kolommen links en rechts van de envelop
    $("#podium").style.setProperty("--rijen", q.kaart ? 1 : Math.ceil(q.antwoorden.length / 2));
    if (q.kaart) {
      box.classList.add("antwoorden-kaart");
      pinnen.forEach((m, i) => m.setTooltipContent(vt(q.kaart.pinnen[i].naam)));
    } else {
      box.classList.toggle("antwoorden-fotos", q.antwoorden.some((a) => a.foto));
      box.classList.toggle("antwoorden-veel", q.antwoorden.length > 4);
      q.antwoorden.forEach((a, i) => {
        const knop = document.createElement("button");
        knop.type = "button";
        knop.className = "antwoord";
        knop.style.setProperty("--i", i);
        knop.style.setProperty("--draai", `${[-2.2, 1.8, 1.2, -1.6, -0.8, 2.4, 1.5, -1.9][i % 8]}deg`);
        knop.insertAdjacentHTML("beforeend", window.Botanisch.tekenbloem(huidige * 3 + i));
        if (a.foto) {
          const img = document.createElement("img");
          img.src = a.foto;
          img.alt = vt(a.alt);
          knop.append(img);
        } else {
          const tekst = document.createElement("span");
          tekst.textContent = vt(a);
          knop.append(tekst);
        }
        knop.addEventListener("click", () => wissel(i));
        box.append(knop);
      });
    }

    $("#feedback").hidden = true;
    zetSelectie();
    zetVoortgang();
    if (getoond) toonResultaat(false);
    else if (nieuw) $("#vraag-tekst").focus({ preventScroll: true });
  }

  function bouwBeeld(q) {
    const beeld = $("#vraag-beeld");
    const fotos = q.fotos || [];
    const binnen = document.createElement("div");
    binnen.className = "beeld-binnen";
    beeld.className = "vraag-beeld";
    beeld.replaceChildren(binnen);
    sluitPopup();
    if (kaart) { kaart.remove(); kaart = null; pinnen = []; }
    openPin = null;
    $("#quiz").classList.toggle("is-kaartvraag", Boolean(q.kaart));
    $("#quiz").classList.remove("uitgevouwen");
    // het vak met uitleg naast of onder de kaart is niet nodig als die in een popup verschijnt
    $("#quiz").classList.toggle("pin-popups", Boolean(q.kaart?.direct));
    $("#kaart-rij").hidden = !q.kaart;

    if (q.kaart) {
      bouwKaart(q, $("#kaart-plek"));
      // eerst schuift de brief uit de envelop, dan vouwt het papier open tot de kaart erop past
      const vraag = huidige;
      setTimeout(() => {
        if (huidige !== vraag || !kaart) return;
        $("#quiz").classList.add("uitgevouwen");
        setTimeout(() => {
          if (huidige !== vraag || !kaart) return;
          kaart.invalidateSize();
          kaart.fitBounds(kaartGrens.punten, { padding: kaartGrens.rand });
          if (q.kaart.namenTonen) plaatsNamen();
        }, 950);
      }, 1500);
      return;
    }
    if (q.video) {
      beeld.classList.add("beeld-een");
      const fig = document.createElement("figure");
      const video = Object.assign(document.createElement("video"), {
        src: q.video, controls: true, playsInline: true, loop: true, preload: "auto",
      });
      fig.append(video);
      binnen.append(fig);
      volgVideo(video);
      return;
    }
    if (!fotos.length) {
      beeld.classList.add("beeld-illustratie");
      binnen.innerHTML = window.Botanisch.boeket(huidige + 4);
      return;
    }
    beeld.classList.add(["beeld-een", "beeld-duo", "beeld-trio"][Math.min(fotos.length, 3) - 1]);
    if (q.indeling === "mozaiek" && fotos.length === 3) beeld.classList.replace("beeld-trio", "beeld-mozaiek");
    // een foto is een pad, of { foto, bijschrift } als er een kort onderschrift onder moet
    fotos.slice(0, 3).forEach((f) => {
      const fig = document.createElement("figure");
      const img = document.createElement("img");
      img.src = typeof f === "string" ? f : f.foto;
      img.alt = "";
      fig.append(img);
      if (f.bijschrift) {
        const cap = document.createElement("figcaption");
        cap.textContent = vt(f.bijschrift);
        fig.append(cap);
      }
      binnen.append(fig);
    });
  }

  function bouwKaart(q, doel) {
    const vak = document.createElement("div");
    vak.className = "kaart-vak";
    doel.replaceChildren(vak);
    kaart = L.map(vak, { scrollWheelZoom: false, zoomSnap: 0.25 });
    const esri = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_";
    L.tileLayer(`${esri}Base/MapServer/tile/{z}/{y}/{x}`, {
      attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
      maxZoom: 16,
    }).addTo(kaart);
    L.tileLayer(`${esri}Reference/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16 }).addTo(kaart);
    if (q.kaart.route) {
      L.polyline(q.kaart.route, { className: "kaart-route", interactive: false }).addTo(kaart);
    }
    pinnen = q.kaart.pinnen.map((p, i) => {
      const m = L.marker([p.lat, p.lon], {
        icon: L.divIcon({ className: "pin", html: "<span></span>", iconSize: [22, 22] }),
        keyboard: true,
        title: vt(p.naam),
      });
      const vast = Boolean(q.kaart.namenTonen);
      const kant = { boven: "top", onder: "bottom", links: "left", rechts: "right" }[p.kant] || (vast ? "right" : "top");
      const verschuif = { top: [0, -10], bottom: [0, 10], left: [-10, 0], right: [10, 0] }[kant];
      m.bindTooltip(vt(p.naam), {
        permanent: vast, direction: kant, offset: verschuif, className: vast ? "pin-naam" : "",
      });
      m.on("click", () => klikPin(i));
      return m.addTo(kaart);
    });
    const punten = [...q.kaart.pinnen.map((p) => [p.lat, p.lon]), ...(q.kaart.route || [])];
    // extra ruimte zodat de namen naast de pinnen niet van de kaart vallen
    const rand = q.kaart.namenTonen ? [10, 30] : [24, 24];
    kaartGrens = { punten: L.latLngBounds(punten), rand };
    kaart.fitBounds(kaartGrens.punten, { padding: rand });
    setTimeout(() => {
      if (!kaart) return;
      kaart.invalidateSize();
      if (q.kaart.namenTonen) {
        plaatsNamen();
        kaart.on("zoomend", plaatsNamen);
      }
    }, 50);
  }

  // zet elke naam aan een kant waar hij niets overlapt en binnen de kaart blijft
  function plaatsNamen() {
    const vak = kaart.getContainer().getBoundingClientRect();
    const bezet = pinnen.map((m) => m.getElement().getBoundingClientRect());
    const KANTEN = { top: [0, -10], right: [10, 0], left: [-10, 0], bottom: [0, 10] };
    const overlapt = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    pinnen.forEach((m) => {
      const tip = m.getTooltip();
      const voorkeur = tip.options.voorkeur || (tip.options.voorkeur = tip.options.direction);
      const volgorde = [voorkeur, ...Object.keys(KANTEN).filter((k) => k !== voorkeur)];
      // eerste kant zonder botsing; anders de kant met de minste botsingen
      let beste = null;
      for (const kant of volgorde) {
        tip.options.direction = kant;
        tip.options.offset = L.point(KANTEN[kant]);
        tip.update();
        const r = tip.getElement().getBoundingClientRect();
        const binnen = r.left >= vak.left && r.right <= vak.right && r.top >= vak.top && r.bottom <= vak.bottom;
        const score = (binnen ? 0 : 100) + bezet.filter((b) => overlapt(r, b)).length;
        if (!beste || score < beste.score) beste = { kant, score };
        if (score === 0) break;
      }
      tip.options.direction = beste.kant;
      tip.options.offset = L.point(KANTEN[beste.kant]);
      tip.update();
      bezet.push(tip.getElement().getBoundingClientRect());
    });
  }

  function klikPin(i) {
    const q = QUIZ[huidige];
    if (keuzes[huidige] !== undefined) return toonPinInfo(i);
    if (q.kaart.direct) {
      // meteen tonen of we daar waren; aangetikt blijft aangetikt
      selectie.add(i);
      zetSelectie();
      toonPinInfo(i);
      return;
    }
    wissel(i);
  }

  function wissel(i) {
    if (keuzes[huidige] !== undefined) return;
    if (selectie.has(i)) selectie.delete(i);
    else selectie.add(i);
    zetSelectie();
  }

  function zetSelectie() {
    const q = QUIZ[huidige];
    const getoond = keuzes[huidige] !== undefined;
    if (q.kaart) {
      pinnen.forEach((m, i) => {
        const el = m.getElement();
        if (!el || getoond) return;
        const aan = selectie.has(i);
        el.classList.toggle("aangeduid", aan && !q.kaart.direct);
        if (q.kaart.direct && aan) el.classList.add(q.kaart.pinnen[i].juist ? "juist" : "fout");
      });
      const info = $("#pin-info");
      info.hidden = !(q.kaart.direct || getoond);
      if (!info.hidden) toonPinInfo(openPin);
      const box = $("#antwoorden");
      box.replaceChildren();
      if (!getoond && !q.kaart.direct) {
        const lijst = [...selectie].sort((a, b) => a - b).map((i) => vt(q.kaart.pinnen[i].naam));
        const p = document.createElement("p");
        p.className = "kaart-gekozen";
        p.textContent = lijst.length ? `${t("aangeduid")} ${lijst.join(", ")}` : "";
        box.append(p);
      }
    } else {
      [...$("#antwoorden").children].forEach((k, i) => k.setAttribute("aria-pressed", selectie.has(i)));
    }
    const toon = $("#toon-antwoord");
    toon.hidden = getoond;
    toon.disabled = selectie.size === 0;
    toon.textContent = t("toonAntwoord");
  }

  $("#toon-antwoord").addEventListener("click", () => {
    if (!selectie.size || keuzes[huidige] !== undefined) return;
    keuzes[huidige] = [...selectie].sort((a, b) => a - b);
    titels[huidige] = Math.floor(Math.random() * 3);
    toonResultaat(true);
  });

  function zetVoortgang() {
    const klaar = keuzes.filter((k) => k !== undefined).length;
    $("#voortgang i").style.width = `${(klaar / QUIZ.length) * 100}%`;
  }

  // na het antwoorden bij een kaart: een tik op een pin opent een popup met de uitleg en de foto's,
  // dus het vak naast of onder de kaart is niet meer nodig en de kaart krijgt de volle breedte
  function zetKaartHint() {
    const q = QUIZ[huidige];
    if (!q?.kaart || keuzes[huidige] === undefined) return;
    if (!$("#quiz").classList.contains("pin-popups")) {
      $("#quiz").classList.add("pin-popups");
      setTimeout(() => kaart?.invalidateSize(), 50);
    }
    $("#vraag-hint").textContent = t("kaartFotos");
  }

  function toonResultaat(animeer) {
    const q = QUIZ[huidige];
    const gekozen = keuzes[huidige];
    const goed = isJuist(q, gekozen);

    $("#vraag-hint").textContent = "";
    zetKaartHint();
    $("#toon-antwoord").hidden = true;
    const box = $("#antwoorden");
    box.classList.add("beantwoord");
    if (!animeer) box.classList.add("zonder-animatie");
    const juist = alleGoed(q) ? [] : juisteSet(q);
    const gevonden = juist.filter((i) => gekozen.includes(i)).length;
    const teVeel = gekozen.filter((i) => !juist.includes(i)).length;

    if (q.kaart) {
      box.replaceChildren();
      pinnen.forEach((m, i) => {
        const el = m.getElement();
        if (!el) return;
        el.classList.remove("aangeduid", "juist", "gemist", "fout");
        const s = status(q, i, gekozen);
        if (s) el.classList.add(s);
        el.classList.add("getoond");
      });
      if (juist.length > 1) {
        const p = document.createElement("p");
        p.className = "kaart-gekozen";
        p.textContent = t("kaartScore", { g: gevonden, t: juist.length, f: teVeel });
        box.append(p);
      }
    } else {
      [...box.children].forEach((k, i) => {
        k.disabled = true;
        k.removeAttribute("aria-pressed");
        const s = status(q, i, gekozen);
        if (s) k.classList.add(s);
      });
    }

    const fb = $("#feedback");
    fb.className = `feedback ${goed ? "is-juist" : "is-fout"}`;
    // bij meerdere juiste antwoorden: zeg hoeveel er juist waren
    $("#feedback-titel").textContent = !goed && juist.length > 1
      ? t("deelsJuist", { g: gevonden, t: juist.length })
      : t(goed ? "juist" : "fout")[titels[huidige] || 0];
    $("#feedback-tekst").textContent = goed ? vt(q.bravo || q.uitleg) : vt(q.uitleg);

    // foto of kaartje dat pas na het antwoorden verschijnt
    const fbFoto = $("#feedback-foto");
    fbFoto.hidden = !q.fotoNa;
    // oude foto of filmpje weg, zodat een filmpje niet verder speelt bij de volgende vraag
    fbFoto.querySelectorAll("img, video").forEach((m) => m.remove());
    if (q.fotoNa) {
      const bijschrift = fbFoto.querySelector("figcaption");
      // foto mag ook een lijst zijn: dan komen ze onder elkaar
      [].concat(q.fotoNa.foto).forEach((src) => bijschrift.before(maakMedia(src, vt(q.fotoNa.alt))));
      bijschrift.textContent = vt(q.fotoNa.bijschrift);
    }

    const info = $("#pin-info");
    info.hidden = !q.kaart;
    if (q.kaart) toonPinInfo(openPin);

    $("#volgende").textContent = huidige === QUIZ.length - 1 ? t("laatste") : t("volgende");
    fb.hidden = false;
    zetVoortgang();
    if (animeer) setTimeout(() => fb.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
  }

  /* ---------- filmpjes: enkel spelen (en dus geluid maken) als je ze echt ziet ---------- */
  const videos = new Set();
  function speel(video) {
    // met geluid starten; lukt dat niet (strenge browser), dan zonder geluid
    video.play().catch(() => {
      video.muted = true;
      video.play().catch(() => {});
    });
  }
  const kijker = new IntersectionObserver((items) => {
    for (const it of items) {
      if (it.isIntersecting && it.intersectionRatio >= .4 && !document.hidden) speel(it.target);
      else it.target.pause();
    }
  }, { threshold: [0, .4] });
  function volgVideo(video) {
    videos.add(video);
    kijker.observe(video);
  }
  // een filmpje dat van de pagina verdwijnt, zwijgt meteen
  new MutationObserver((wijzigingen) => {
    for (const w of wijzigingen) for (const n of w.removedNodes) {
      if (n.nodeType !== 1) continue;
      for (const v of n.matches("video") ? [n] : n.querySelectorAll("video")) {
        v.pause();
        kijker.unobserve(v);
        videos.delete(v);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
  // ander tabblad of app: alles stil; terug: wat zichtbaar is speelt weer
  document.addEventListener("visibilitychange", () => {
    for (const v of videos) {
      if (document.hidden) v.pause();
      else { kijker.unobserve(v); kijker.observe(v); }
    }
  });

  // een foto of een filmpje (.mp4); filmpjes spelen meteen af met geluid (filmpjes zonder geluidsspoor blijven stil),
  // en enkel als de browser dat weigert, starten ze zonder geluid
  function maakMedia(src, alt = "") {
    if (!/\.mp4$/i.test(src)) return Object.assign(document.createElement("img"), { src, alt, loading: "lazy" });
    const video = Object.assign(document.createElement("video"), {
      src, loop: true, playsInline: true, controls: true, preload: "auto",
    });
    volgVideo(video);
    return video;
  }

  // na het tonen: klik op een pin om te zien wat we daar deden
  function toonPinInfo(i) {
    const q = QUIZ[huidige];
    // na het antwoorden (of meteen, bij een kaart die direct toont): uitleg en foto's in een popup over het hele scherm
    if (i != null && (keuzes[huidige] !== undefined || q.kaart.direct)) {
      vulPinInfo($("#pin-popup-inhoud"), q, i);
      openPopup();
      pinnen.forEach((m, j) => m.getElement()?.classList.toggle("open", j === i));
      return;
    }
    openPin = i;
    vulPinInfo($("#pin-info"), q, i);
    pinnen.forEach((m, j) => m.getElement()?.classList.toggle("open", j === i));
  }

  function vulPinInfo(info, q, i) {
    info.replaceChildren();
    if (i == null) {
      const p = document.createElement("p");
      p.className = "pin-hint";
      p.textContent = t(keuzes[huidige] !== undefined ? "kaartKlik" : "kaartDirect");
      info.append(p);
      return;
    }
    const pin = q.kaart.pinnen[i];
    const h = document.createElement("h3");
    h.textContent = vt(pin.naam);
    info.append(h);
    const p = document.createElement("p");
    p.textContent = vt(pin.tekst) || (pin.juist ? "" : t("nogNiet"));
    info.append(p);
    if (pin.fotos?.length) {
      const rij = document.createElement("div");
      rij.className = "pin-fotos";
      rij.style.setProperty("--kolommen", pin.fotos.length === 1 ? 1 : 2);
      pin.fotos.forEach((src) => rij.append(maakMedia(src)));
      info.append(rij);
    }
  }

  function openPopup() {
    const popup = $("#pin-popup");
    popup.hidden = false;
    popup.scrollTop = 0;
    document.body.classList.add("popup-open");
    $("#pin-popup-sluit").focus({ preventScroll: true });
  }
  function sluitPopup() {
    const popup = $("#pin-popup");
    if (popup.hidden) return;
    popup.hidden = true;
    $("#pin-popup-inhoud").replaceChildren(); // filmpjes stoppen meteen
    document.body.classList.remove("popup-open");
    pinnen.forEach((m) => m.getElement()?.classList.remove("open"));
  }
  $("#pin-popup-sluit").addEventListener("click", sluitPopup);
  // een klik naast het papier sluit de popup ook
  $("#pin-popup").addEventListener("click", (e) => { if (e.target === e.currentTarget) sluitPopup(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") sluitPopup(); });

  // vorige en volgende vraag, ook zonder te antwoorden
  function gaNaarVraag(i) {
    document.querySelectorAll("#feedback video, #pin-info video").forEach((v) => v.pause());
    if (i < 0) return;
    if (i >= QUIZ.length) return onthul();
    huidige = i;
    window.scrollTo({ top: 0, behavior: "instant" });
    toonVraag(true);
  }
  $("#naar-vorige").addEventListener("click", () => gaNaarVraag(huidige - 1));
  $("#naar-volgende").addEventListener("click", () => gaNaarVraag(huidige + 1));

  $("#volgende").addEventListener("click", () => {
    document.querySelectorAll("#feedback video, #pin-info video").forEach((v) => v.pause());
    if (huidige < QUIZ.length - 1) {
      huidige++;
      window.scrollTo({ top: 0, behavior: "instant" });
      toonVraag(true);
    } else {
      naQuiz = true;
      opslag.schrijf({ klaar: true, score: score() });
      onthul();
    }
  });

  const score = () => QUIZ.filter((q, i) => keuzes[i] !== undefined && isJuist(q, keuzes[i])).length;

  /* ---------- onthulling ---------- */

  // na 10 seconden schuift de pagina vanzelf naar het formulier, tenzij de bezoeker zelf al gescrold heeft
  let naarFormTimer = null;
  const naarFormulier = () => $("#form-blok").scrollIntoView({ behavior: "smooth", block: "start" });
  $("#naar-formulier").addEventListener("click", (e) => { e.preventDefault(); naarFormulier(); });

  function onthul() {
    toonScherm("onthulling");
    zetScore();
    clearTimeout(naarFormTimer);
    naarFormTimer = setTimeout(() => {
      if ($("#onthulling").classList.contains("actief") && window.scrollY < 80) naarFormulier();
    }, 10000);
  }

  function zetScore() {
    $("#score").textContent = naQuiz ? t("score", { s: score(), t: QUIZ.length }) : "";
  }

  /* ---------- wanneer & waar ---------- */

  function bouwTijdlijn() {
    const items = [
      { titel: t("kerk"), uur: SITE.kerk.uur, plaats: SITE.kerk.locatie || null },
    ];
    if (isDinerGast) items.push({ titel: t("diner"), uur: SITE.diner.uur, plaats: SITE.diner.locatie, link: SITE.diner.kaartLink });
    items.push({ titel: t("feest"), uur: SITE.feest.uur, plaats: SITE.feest.locatie, link: SITE.feest.kaartLink });

    const ol = $("#tijdlijn");
    ol.replaceChildren();
    for (const it of items) {
      const li = document.createElement("li");
      const uur = document.createElement("span");
      uur.className = "tl-uur";
      uur.textContent = it.uur || "—";
      const wat = document.createElement("div");
      const h3 = document.createElement("h3");
      h3.textContent = it.titel;
      const p = document.createElement("p");
      if (it.plaats && it.link) {
        const a = Object.assign(document.createElement("a"), { href: it.link, target: "_blank", rel: "noopener" });
        a.textContent = `${it.plaats}, ${SITE.feest.gemeente}`;
        p.append(a);
      } else {
        p.textContent = it.plaats ? `${it.plaats}, ${SITE.feest.gemeente}` : t("locatieVolgt");
      }
      if (!it.uur) {
        const volgt = document.createElement("em");
        volgt.textContent = ` · ${t("uurVolgt")}`;
        p.append(volgt);
      }
      wat.append(h3, p);
      li.append(uur, wat);
      ol.append(li);
    }

    const dagen = Math.ceil((new Date(`${SITE.datum.iso}T00:00:00`) - new Date()) / 864e5);
    $("#aftellen").textContent = dagen > 0 ? t("aftellen", { n: dagen }) : datumLang();
  }

  /* ---------- agenda ---------- */

  const utc = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

  function bouwAgendaLink() {
    const a = SITE.agenda;
    const g = new URL("https://calendar.google.com/calendar/render");
    g.searchParams.set("action", "TEMPLATE");
    g.searchParams.set("text", t("agendaTitel"));
    g.searchParams.set("dates", `${utc(a.start)}/${utc(a.einde)}`);
    g.searchParams.set("location", a.locatie);
    g.searchParams.set("details", `${t("agendaInfo")} ${location.href.split("?")[0]}`);
    $("#google-agenda").href = g.toString();
  }

  $("#ics").addEventListener("click", () => {
    const a = SITE.agenda;
    const esc = (s) => s.replace(/[,;]/g, "\\$&");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Amelie en Michiel//Save the date//NL",
      "BEGIN:VEVENT",
      `UID:std-${SITE.datum.iso}@amelie-michiel`,
      `DTSTAMP:${utc(new Date().toISOString())}`,
      `DTSTART:${utc(a.start)}`,
      `DTEND:${utc(a.einde)}`,
      `SUMMARY:${esc(t("agendaTitel"))}`,
      `LOCATION:${esc(a.locatie)}`,
      `DESCRIPTION:${esc(t("agendaInfo"))}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "save-the-date-amelie-michiel.ics" });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  /* ---------- formulier ---------- */

  function bouwFormulier() {
    const form = $("#formulier");
    const melding = $("#form-melding");

    form.addEventListener("input", (e) => {
      e.target.classList.remove("ongeldig");
      e.target.closest(".keuzes")?.classList.remove("ongeldig");
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      melding.textContent = "";
      form.querySelectorAll(".ongeldig").forEach((el) => el.classList.remove("ongeldig"));

      const fouten = [];
      if (!form.naam.value.trim()) { fouten.push(t("formFoutNaam")); form.naam.classList.add("ongeldig"); }
      if (!form.email.value || !form.email.checkValidity()) { fouten.push(t("formFoutEmail")); form.email.classList.add("ongeldig"); }
      if (!form.aanwezig.value) { fouten.push(t("formFoutAanwezig")); form.querySelector(".keuzes").classList.add("ongeldig"); }
      // het adres is nodig om de uitnodiging per post te sturen, behalve als iemand niet komt
      const adresLeeg = ["straat", "postcode", "gemeente"].filter((n) => !form[n].value.trim());
      if (form.aanwezig.value !== "nee" && adresLeeg.length) {
        fouten.push(t("formFoutAdres"));
        adresLeeg.forEach((n) => form[n].classList.add("ongeldig"));
      }
      if (fouten.length) {
        melding.textContent = t("formVulIn", { lijst: fouten.join(", ") });
        form.querySelector("input.ongeldig, .ongeldig input")?.focus();
        return;
      }
      if (!SITE.formulierUrl) {
        melding.textContent = t("formNietGekoppeld");
        return;
      }

      const komt = form.aanwezig.value !== "nee";
      const data = new URLSearchParams({
        naam: form.naam.value.trim(),
        email: form.email.value.trim(),
        aanwezig: AANWEZIG_NL[form.aanwezig.value],
        straat: form.straat.value.trim(),
        postcode: form.postcode.value.trim(),
        gemeente: form.gemeente.value.trim(),
        land: form.land.value.trim(),
        bericht: form.bericht.value.trim(),
        uitnodiging: isDinerGast ? "diner + feest" : "feest",
        taal: taal.toUpperCase(),
        quizscore: opslag.lees().klaar ? `${opslag.lees().score}/${QUIZ.length}` : "",
        website: form.website.value,
      });

      const knop = $("#verstuur");
      knop.disabled = true;
      knop.textContent = t("formBezig");
      try {
        await verstuur(data);
        form.hidden = true;
        $("#bedankt-tekst").textContent = komt
          ? t("bedanktJa", { naam: data.get("naam").split(/[ &]/)[0] })
          : t("bedanktNee");
        $("#bedankt").hidden = false;
        $("#bedankt").focus();
      } catch {
        melding.textContent = t("formFout");
      } finally {
        knop.disabled = false;
        knop.textContent = t("formVerstuur");
      }
    });
  }

  async function verstuur(data) {
    try {
      const antwoord = await fetch(SITE.formulierUrl, { method: "POST", body: data });
      const json = await antwoord.json();
      if (!json.ok) throw new Error(json.fout || "onbekende fout");
    } catch (err) {
      // Als de browser het antwoord niet mag lezen (CORS), versturen we 'blind'.
      if (err instanceof TypeError) {
        await fetch(SITE.formulierUrl, { method: "POST", body: data, mode: "no-cors" });
        return;
      }
      throw err;
    }
  }

  /* ---------- start ---------- */

  document.querySelectorAll("[data-bot]").forEach((el) => {
    const [soort, seed] = el.dataset.bot.split(":");
    el.innerHTML = window.Botanisch[soort](Number(seed));
  });

  // gastenlijst: het naamveld stelt de ingegeven namen voor tijdens het typen
  if (SITE.gasten?.length) {
    const formulier = $("#formulier");
    const lijst = document.createElement("datalist");
    lijst.id = "gasten-lijst";
    lijst.append(...SITE.gasten.map((naam) => Object.assign(document.createElement("option"), { value: naam })));
    formulier.append(lijst);
    formulier.naam.setAttribute("list", lijst.id);
    formulier.naam.autocomplete = "off";
  }

  const naamDelen = [SITE.namen.een, "&", SITE.namen.twee].map((s, i) => {
    const el = document.createElement(i === 1 ? "i" : "span");
    el.textContent = s;
    return el;
  });
  $("#std-namen").append(...naamDelen);
  $("#kaart-foto").src = SITE.fotoKaart;

  bouwTaalknoppen();
  bouwFormulier();
  zetTaal(taal);

  const kiezer = $("#stijlkiezer");
  kiezer.hidden = !SITE.stijlKiezer;
  kiezer.querySelectorAll("[data-stijl-knop]").forEach((k) =>
    k.addEventListener("click", () => zetStijl(k.dataset.stijlKnop)));
  kiezer.querySelectorAll("[data-achtergrond-knop]").forEach((k) =>
    k.addEventListener("click", () => zetAchtergrond(k.dataset.achtergrondKnop)));
  zetStijl(params.get("stijl") || (SITE.stijlKiezer && opslag.lees().stijl) || SITE.stijl);
  zetAchtergrond(params.get("achtergrond") || (SITE.stijlKiezer && opslag.lees().achtergrond) || SITE.achtergrond);

  $("#start").addEventListener("click", startQuiz);
  $("#overslaan").addEventListener("click", () => onthul());
  $("#opnieuw").addEventListener("click", () => toonScherm("intro"));
  $("#overslaan").hidden = !opslag.lees().klaar;
  sluitUitnodiging();
  speelEnvelop($("#intro-scene"));
})();
