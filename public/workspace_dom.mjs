// Reconcile the work surface without detaching a live motor interaction.
// The token owns its subtree; its controller receives fresh state separately.
function key(node) {
  if (node.nodeType !== 1) return '';
  return node.id || node.getAttribute('data-interaction-token') ||
    node.getAttribute('data-section') || node.getAttribute('data-task-preview') ||
    node.getAttribute('data-device-preview') || node.className || node.tagName;
}

export function reconcileWorkspace(parent, incoming, dispose) {
  const remaining = [...parent.childNodes];
  const wanted = [...incoming.childNodes];
  for (const [index, next] of wanted.entries()) {
    const current = remaining.find(node => node.nodeType === next.nodeType &&
      (node.nodeType !== 1 || node.tagName === next.tagName && key(node) === key(next)));
    if (!current) { parent.insertBefore(next, parent.childNodes[index] || null); continue; }
    remaining.splice(remaining.indexOf(current), 1);
    // Move only when order actually differs. In particular, never reinsert a
    // held canvas or its ancestors merely because another player sent state.
    const before = parent.childNodes[index];
    if (before !== current) parent.insertBefore(current, before || null);
    if (current.nodeType !== 1) { if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue; continue; }
    for (const attr of [...current.attributes]) if (!next.hasAttribute(attr.name)) current.removeAttribute(attr.name);
    for (const attr of next.attributes) if (current.getAttribute(attr.name) !== attr.value) current.setAttribute(attr.name, attr.value);
    if (current.hasAttribute('data-interaction-token')) continue;
    reconcileWorkspace(current, next, dispose);
  }
  for (const node of remaining) { dispose(node); node.remove(); }
}
