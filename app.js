/*************************
 * SAFETY BOOT
 *************************/
window.addEventListener("error", (e) => {
  const host = document.getElementById("app") || document.body;
  const box = document.createElement("pre");
  box.style.whiteSpace = "pre-wrap";
  box.style.background = "#300";
  box.style.color = "white";
  box.style.padding = "12px";
  box.style.borderRadius = "12px";
  box.textContent = "JS ERROR:\n" + (e.error?.stack || e.message || String(e));
  host.prepend(box);
});

const root = document.getElementById("app");
if (!root) throw new Error("No existe <main id='app'> en index.html");

/*************************
 * STATE
 *************************/
let route = "home";
let lists = Storage.loadLists();

// Game state (solo reparto de roles)
let game = Storage.loadGame() || null;
// game shape:
// {
//   phase: "reveal" | "done",
//   selectedListId,
//   selectedListName,
//   secretWord,
//   impostorCount,
//   players: [{id,name,role}],
//   revealIndex,
//   hasRevealed
// }

/*************************
 * ROUTER
 *************************/
function navigate(to) {
  route = to;
  render();
}

function setGame(next) {
  game = next;
  if (game) Storage.saveGame(game);
  else Storage.clearGame();
  render();
}

/*************************
 * HELPERS
 *************************/
function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function escapeAttr(s) {
  return escapeHtml(s).replaceAll('"', "&quot;");
}

function pickUniqueIndices(count, max) {
  const s = new Set();
  while (s.size < Math.min(count, max)) s.add(Math.floor(Math.random() * max));
  return [...s];
}

function toast(msg) {
  const t = document.getElementById("toast");
  if (!t) return alert(msg);
  t.textContent = msg;
  t.hidden = false;
  setTimeout(() => (t.hidden = true), 1800);
}

/*************************
 * GAME ENGINE (simple)
 *************************/
function startNewGame({ playerNames, listId, impostorCount }) {
  const list = lists.find((l) => l.id === listId);
  if (!list) throw new Error("Lista inválida");

  const names = playerNames.map((n) => n.trim()).filter(Boolean);
  if (names.length < 3) throw new Error("Mínimo 3 jugadores");

  const words = (list.words || []).map(w => String(w).trim()).filter(Boolean);
  if (words.length === 0) throw new Error("La lista no tiene palabras");

  const secretWord = words[Math.floor(Math.random() * words.length)];

  const players = names.map((name) => ({
    id: crypto.randomUUID(),
    name,
    role: "civilian",
  }));

  const impCount = Math.max(
    1,
    Math.min(parseInt(impostorCount, 10) || 1, Math.max(1, players.length - 1))
  );

  const impostorIdx = pickUniqueIndices(impCount, players.length);
  impostorIdx.forEach((i) => (players[i].role = "impostor"));

  setGame({
    phase: "reveal",
    selectedListId: list.id,
    selectedListName: list.name,
    secretWord,
    impostorCount: impCount,
    players,
    revealIndex: 0,
    hasRevealed: false,

    // 👇 NUEVO: preparado para el "quién empieza" (se setea al final del reveal)
    starterPlayerId: null,
    starterPlayerName: "",
  });

  navigate("game");
}


function revealNow() {
  if (!game) return;
  game.hasRevealed = true;
  setGame(game);
}

function nextReveal() {
  if (!game) return;

  game.hasRevealed = false;
  game.revealIndex += 1;

  if (game.revealIndex >= game.players.length) {
    // Terminar reveal -> elegir starter random
    const starter = game.players[Math.floor(Math.random() * game.players.length)];
    game.starterPlayerId = starter.id;
    game.starterPlayerName = starter.name;

    game.phase = "done";
  } else {
    game.phase = "reveal";
  }

  setGame(game);
}


/*************************
 * VIEWS
 *************************/
function HomeView() {
  const canResume = !!game;
  return `
    <div class="card">
      <div class="h1">Impostor</div>
      <p class="sub">Simplificado: listas + setup + reparto de roles</p>
    </div>

    <div class="grid" style="margin-top:12px">
      <div class="card">
        <h3>Nueva partida</h3>
        <p>Elegí lista, agregá jugadores, elegí impostores, y repartí roles.</p>
        <div class="hr"></div>
        <button class="btn primary" id="goCreate">▶ Empezar</button>
      </div>

      <div class="card">
        <h3>Mis listas</h3>
        <p>Creá tus propias listas de palabras (se guardan local).</p>
        <div class="hr"></div>
        <button class="btn secondary" id="goLists">📋 Abrir</button>
      </div>

      ${
        canResume
          ? `
        <div class="card">
          <h3>Partida activa</h3>
          <p>Podés volver al reparto o terminarla.</p>
          <div class="hr"></div>
          <button class="btn secondary" id="goGame">↩ Volver</button>
          <button class="btn danger" id="quitGame" style="margin-top:10px">✖ Terminar</button>
        </div>
      `
          : ""
      }
    </div>
  `;
}

function ListsView() {
  const items = lists
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(
      (l) => `
      <div class="listItem">
        <div>
          <div style="font-weight:900">${escapeHtml(l.name)}</div>
          <div class="muted">${(l.words || []).length} palabras</div>
        </div>
        <div class="row" style="gap:8px; flex:0">
          <button class="tab" data-open="${l.id}">Abrir</button>
        </div>
      </div>
    `
    )
    .join("");

  return `
    <div class="card">
      <div class="bigTitle">Mis listas</div>
      <p class="sub">Se guardan en tu navegador (localStorage).</p>
      <div class="hr"></div>

      <label>Crear lista</label>
      <div class="row">
        <input id="newListName" placeholder="Ej: Jugadores de Boca" />
        <button class="tab" id="createListBtn" style="flex:0">Crear</button>
      </div>

      <div class="hr"></div>
      <div class="list">${items || `<p class="muted">No hay listas.</p>`}</div>
    </div>

    <div id="listDetail"></div>
  `;
}

function ListDetailPanel(listId) {
  const l = lists.find((x) => x.id === listId);
  if (!l) return "";

  const words = (l.words || []).map(
    (w, idx) => `
    <div class="listItem">
      <div>${escapeHtml(w)}</div>
      <div class="row" style="gap:8px; flex:0">
        <button class="tab" data-edit="${idx}">Editar</button>
        <button class="tab" data-del="${idx}">Borrar</button>
      </div>
    </div>
  `
  ).join("");

  return `
    <div class="card" style="margin-top:12px">
      <div class="row" style="align-items:flex-start">
        <div>
          <div class="bigTitle">${escapeHtml(l.name)}</div>
          <div class="muted">${(l.words || []).length} palabras</div>
        </div>
        <div style="flex:0">
          <button class="btn danger" id="deleteListBtn">Borrar lista</button>
        </div>
      </div>

      <div class="hr"></div>

      <label>Agregar palabra</label>
      <div class="row">
        <input id="newWord" placeholder="Ej: Maradona" />
        <button class="tab" id="addWordBtn" style="flex:0">Agregar</button>
      </div>

      <div class="hr"></div>
      <div class="list">${words || `<p class="muted">Todavía no hay palabras.</p>`}</div>
    </div>
  `;
}

function CreateGameView() {
  const opts = lists
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(
      (l) =>
        `<option value="${l.id}">${escapeHtml(l.name)} (${(l.words || []).length})</option>`
    )
    .join("");

  return `
    <div class="card">
      <div class="bigTitle">Nueva partida</div>
      <p class="sub">Ingresá jugadores, elegí impostores y una lista.</p>

      <div class="hr"></div>

      <label>Lista</label>
      <select id="listSelect">
        <option value="">— Elegí —</option>
        ${opts}
      </select>

      <div class="row" style="margin-top:10px">
        <div>
          <label>Impostores</label>
          <input id="impostors" type="number" min="1" max="20" value="1" />
          <div class="muted" style="margin-top:6px">Máx: jugadores - 1</div>
        </div>
        <div>
          <label>Jugadores</label>
          <div class="muted">Mínimo 3</div>
        </div>
      </div>

      <div class="hr"></div>

      <div id="playersBox" class="list"></div>

      <div class="row" style="margin-top:10px">
        <button class="btn secondary" id="addPlayer">+ Jugador</button>
        <button class="btn primary" id="startGame">Empezar</button>
      </div>
    </div>
  `;
}

function GameRevealView() {
  const p = game.players[game.revealIndex];
  const revealed = game.hasRevealed;

  const revealContent = (p.role === "impostor")
    ? `<div class="word">Sos impostor 😈</div><div class="muted">No lo muestres.</div>`
    : `<div class="muted">La palabra es:</div><div class="word">${escapeHtml(game.secretWord)}</div><div class="muted">No lo muestres.</div>`;

  return `
    <div class="card center">
      <div class="muted">Turno de:</div>
      <div class="bigTitle">${escapeHtml(p.name)}</div>

      <div class="coverBox" id="coverBox">
        <div class="revealed" id="revealedArea">
          ${revealed ? revealContent : ""}
        </div>

        <div class="cover ${revealed ? "isHidden" : ""}" id="cover">
          <div class="emoji">✋</div>
          <div class="title">Tapado</div>
          <div class="hint">Deslizá ↑ para revelar</div>
        </div>
      </div>

      <div style="margin-top:12px">
        <button class="btn primary" id="nextBtn" ${revealed ? "" : "disabled"}>Listo (pasar)</button>
      </div>

      <p class="muted" style="margin-top:10px">
        Lista: ${escapeHtml(game.selectedListName)} · Impostores: ${game.impostorCount}
      </p>
    </div>
  `;
}

function GameDoneView() {
  const starter = game?.starterPlayerName ? escapeHtml(game.starterPlayerName) : "—";

  return `
    <div class="card center">
      <div class="bigTitle">Roles repartidos ✅</div>
      <p class="sub">Listo. Ahora arranquen a jugar fuera de la app.</p>

      <div class="hr"></div>

      <div style="font-size:22px; font-weight:900; margin-bottom:6px;">
        Empieza: ${starter}
      </div>
      

      <div class="hr"></div>

      <button class="btn secondary" id="restartReveal">Repartir de nuevo</button>
      <button class="btn danger" id="quitGame2" style="margin-top:10px">Terminar partida</button>
    </div>
  `;
}


/*************************
 * RENDER + WIRING
 *************************/
function render() {
  // show/hide resume button if exists
  const resumeBtn = document.getElementById("resumeBtn");
  if (resumeBtn) resumeBtn.hidden = !game;

  if (route === "home") root.innerHTML = HomeView();
  else if (route === "lists") root.innerHTML = ListsView();
  else if (route === "create") root.innerHTML = CreateGameView();
  else if (route === "game") {
    if (!game) {
      root.innerHTML = `<div class="card"><div class="bigTitle">Sin partida</div><p class="sub">Creá una nueva.</p></div>`;
    } else if (game.phase === "reveal") {
      root.innerHTML = GameRevealView();
    } else {
      root.innerHTML = GameDoneView();
    }
  }

  wire();
}

function wire() {
  // Top nav
  document.querySelectorAll(".tab[data-route]").forEach((btn) => {
    btn.onclick = () => navigate(btn.dataset.route);
  });

  // Home buttons
  const goCreate = document.getElementById("goCreate");
  if (goCreate) goCreate.onclick = () => navigate("create");

  const goLists = document.getElementById("goLists");
  if (goLists) goLists.onclick = () => navigate("lists");

  const goGame = document.getElementById("goGame");
  if (goGame) goGame.onclick = () => navigate("game");

  const quitGame = document.getElementById("quitGame");
  if (quitGame) quitGame.onclick = () => { setGame(null); toast("Partida terminada"); };

  // Lists: create
  const createListBtn = document.getElementById("createListBtn");
  if (createListBtn) {
    createListBtn.onclick = () => {
      const inp = document.getElementById("newListName");
      const name = inp.value.trim();
      if (!name) return toast("Poné un nombre");
      const newL = { id: crypto.randomUUID(), name, words: [], createdAt: Date.now() };
      lists = [newL, ...lists];
      Storage.saveLists(lists);
      inp.value = "";
      toast("Lista creada");
      render();
    };
  }

  // Lists: open detail
  document.querySelectorAll("[data-open]").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.open;
      const panel = document.getElementById("listDetail");
      panel.innerHTML = ListDetailPanel(id);
      wireListDetail(id);
    };
  });

  // Create game: players init
  const playersBox = document.getElementById("playersBox");
  if (playersBox) {
    playersBox.innerHTML = ["", "", ""].map((_, i) => playerInputRow(i, "")).join("");

    document.getElementById("addPlayer").onclick = () => {
      const idx = playersBox.querySelectorAll("input[data-player]").length;
      playersBox.insertAdjacentHTML("beforeend", playerInputRow(idx, ""));
    };

    document.getElementById("startGame").onclick = () => {
      const listId = document.getElementById("listSelect").value;
      if (!listId) return toast("Elegí una lista");

      const list = lists.find((l) => l.id === listId);
      if (!list) return toast("Lista inválida");

      const names = [...playersBox.querySelectorAll("input[data-player]")]
        .map((i) => i.value.trim())
        .filter(Boolean);

      if (names.length < 3) return toast("Mínimo 3 jugadores");

      const impostors = parseInt(document.getElementById("impostors").value || "1", 10) || 1;
      if (impostors >= names.length) {
        return toast("Impostores debe ser <= jugadores - 1");
      }

      if ((list.words || []).length < 8) {
        const ok = confirm("La lista tiene menos de 8 palabras. ¿Empezar igual?");
        if (!ok) return;
      }

      try {
        startNewGame({ playerNames: names, listId, impostorCount: impostors });
      } catch (e) {
        toast(e.message || "Error al iniciar");
      }
    };
  }

  // Game reveal wiring
  // Game reveal wiring (robusto)
const cover = document.getElementById("cover");
const nextBtn = document.getElementById("nextBtn");

if (cover && nextBtn && game?.phase === "reveal") {
  // Con cada render se recrea el DOM, así que no hay listeners viejos.
  attachSwipeUpToReveal(cover, () => {
    revealNow();      // set hasRevealed=true + render()
    // Importante: como revealNow() re-renderiza, NO sigas tocando el DOM viejo acá.
  });

  nextBtn.onclick = () => {
    nextReveal();     // pasa de jugador + render()
  };
}

  if (cover && nextBtn && game?.phase === "reveal") {
    attachSwipeUpToReveal(cover, () => {
      revealNow();

      // render reveal content in place
      const p = game.players[game.revealIndex];
      const revealedArea = document.getElementById("revealedArea");
      if (p.role === "impostor") {
        revealedArea.innerHTML = `<div class="word">Sos impostor 😈</div><div class="muted">No lo muestres.</div>`;
      } else {
        revealedArea.innerHTML = `<div class="muted">La palabra es:</div><div class="word">${escapeHtml(game.secretWord)}</div><div class="muted">No lo muestres.</div>`;
      }

      cover.style.display = "none";
      nextBtn.disabled = false;
    });

    nextBtn.onclick = () => {
      // next player
      nextReveal();
    };
  }

  // Done screen
  const restartReveal = document.getElementById("restartReveal");
  if (restartReveal && game) {
    restartReveal.onclick = () => {
      // re-run reveal with same secretWord/roles
      game.phase = "reveal";
      game.revealIndex = 0;
      game.hasRevealed = false;
      setGame(game);
    };
  }

  const quitGame2 = document.getElementById("quitGame2");
  if (quitGame2) quitGame2.onclick = () => { setGame(null); navigate("home"); toast("Partida terminada"); };
}

function wireListDetail(listId) {
  const l = lists.find((x) => x.id === listId);
  if (!l) return;

  const deleteListBtn = document.getElementById("deleteListBtn");
  if (deleteListBtn) {
    deleteListBtn.onclick = () => {
      const ok = confirm(`¿Borrar lista "${l.name}"?`);
      if (!ok) return;
      lists = lists.filter((x) => x.id !== listId);
      Storage.saveLists(lists);
      document.getElementById("listDetail").innerHTML = "";
      toast("Lista borrada");
      render();
    };
  }

  const addWordBtn = document.getElementById("addWordBtn");
  if (addWordBtn) {
    addWordBtn.onclick = () => {
      const inp = document.getElementById("newWord");
      const w = inp.value.trim();
      if (!w) return toast("Escribí una palabra");
      l.words = l.words || [];
      l.words.push(w);
      Storage.saveLists(lists);
      inp.value = "";
      toast("Palabra agregada");
      document.getElementById("listDetail").innerHTML = ListDetailPanel(listId);
      wireListDetail(listId);
    };
  }

  document.querySelectorAll("[data-del]").forEach((btn) => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.del, 10);
      l.words.splice(idx, 1);
      Storage.saveLists(lists);
      document.getElementById("listDetail").innerHTML = ListDetailPanel(listId);
      wireListDetail(listId);
    };
  });

  document.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.edit, 10);
      const current = l.words[idx];
      const next = prompt("Editar palabra", current);
      if (next === null) return;
      const t = next.trim();
      if (!t) return toast("No puede quedar vacío");
      l.words[idx] = t;
      Storage.saveLists(lists);
      document.getElementById("listDetail").innerHTML = ListDetailPanel(listId);
      wireListDetail(listId);
    };
  });
}

function playerInputRow(i, value) {
  return `
    <div class="listItem">
      <div style="font-weight:800">Jugador ${i + 1}</div>
      <input data-player="${i}" placeholder="Nombre" value="${escapeAttr(value)}" />
    </div>
  `;
}

function attachSwipeUpToReveal(coverEl, onReveal) {
  let startY = null;

  const getY = (e) => e.clientY ?? 0;

  function onDown(e) {
    startY = getY(e);
    coverEl.setPointerCapture?.(e.pointerId);
  }

  function onMove(e) {
    if (startY === null) return;
    const dy = getY(e) - startY;
    const clamped = Math.max(-160, Math.min(0, dy));
    coverEl.style.transform = `translateY(${clamped}px)`;
  }

  function onUp(e) {
    if (startY === null) return;
    const dy = getY(e) - startY;

    // reset visuals
    coverEl.style.transform = "";
    startY = null;

    if (dy < -90) onReveal();
  }

  coverEl.addEventListener("pointerdown", onDown, { passive: true });
  coverEl.addEventListener("pointermove", onMove, { passive: true });
  coverEl.addEventListener("pointerup", onUp, { passive: true });
  coverEl.addEventListener("pointercancel", onUp, { passive: true });
}



/*************************
 * INIT
 *************************/
render();
