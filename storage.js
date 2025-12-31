const Storage = (() => {
  const KEY = "impostor_wordlists_v1";
  const GAME_KEY = "impostor_game_v1";

  function loadLists() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seedDefault();
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return seedDefault();
      return parsed;
    } catch {
      return seedDefault();
    }
  }

  function saveLists(lists) {
    localStorage.setItem(KEY, JSON.stringify(lists));
  }

  function seedDefault() {
    const def = [{
      id: crypto.randomUUID(),
      name: "Default",
      words: [
        "Heladera","Subte","Mate","Asado","Bandoneón",
        "Obelisco","Pampa","Tango","Bombilla","Parrilla",
        "Colectivo","Milonga","Fernet","Choripán","Bariloche",
        "Patagonia","Dulce de leche","Empanada"
      ],
      createdAt: Date.now()
    }];
    saveLists(def);
    return def;
  }

  function loadGame() {
    const raw = localStorage.getItem(GAME_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }

  function saveGame(game) {
    localStorage.setItem(GAME_KEY, JSON.stringify(game));
  }

  function clearGame() {
    localStorage.removeItem(GAME_KEY);
  }

  return { loadLists, saveLists, loadGame, saveGame, clearGame };
})();
