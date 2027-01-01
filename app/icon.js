// One desktop icon, drawn the way Windows draws it.
window.deskIcon = (a, tag) => {
  const b = document.createElement(tag), t = document.createElement("span");
  b.className = "dk"; b.style.cssText = `left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h - 4}px;--s:${a.s}px`;
  let i;
  if (a.icon) { i = new Image(); i.src = a.icon; i.alt = ""; i.draggable = false; } else { i = document.createElement("i"); i.textContent = [...a.name][0] || "?"; }
  t.textContent = a.name; b.append(i, t);
  return b;
};
