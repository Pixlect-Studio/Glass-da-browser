// Refreshes app/filters.bin, the ad lists that ship with the browser. Run: node build/update-filters.js
const fs = require("fs"), path = require("path"), { FiltersEngine } = require("../app/adblock-engine.js");
(async () => {
  const text = [];
  for (const n of ["easylist", "easyprivacy"]) { const r = await fetch(`https://easylist.to/easylist/${n}.txt`); if (!r.ok) throw Error(n); text.push(await r.text()); }
  fs.writeFileSync(path.join(__dirname, "../app/filters.bin"), FiltersEngine.parse(text.join("\n"), { loadExtendedSelectors: false }).serialize());
})();
