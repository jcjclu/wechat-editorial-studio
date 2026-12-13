/* The workspace preference can only reduce the system's effective motion. */
const WESMotion = (() => {
  const key = 'wes.ui.motion.v1';
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new EventTarget();
  const valid = value => value === 'system' || value === 'reduce';
  let preference = 'system';
  try {
    const stored = WESScope.storage.getItem(key);
    if (valid(stored)) preference = stored;
  } catch {
    // Missing or inaccessible storage follows the system.
  }
  const reduced = () => preference === 'reduce' || system.matches;
  function apply() {
    const mode = reduced() ? 'reduce' : 'full';
    const root = document.documentElement;
    if (root.dataset.wesMotion === mode) return;
    root.dataset.wesMotion = mode;
    listeners.dispatchEvent(new Event('change'));
  }
  function set(value) {
    if (!valid(value)) return false;
    preference = value;
    let persisted = true;
    try { WESScope.storage.setItem(key,value); }
    catch { persisted = false; }
    apply();
    return persisted;
  }
  system.addEventListener('change',apply);
  apply();
  return Object.freeze({key,valid,get:()=>preference,reduced,set,
    onChange:listener=>listeners.addEventListener('change',listener)});
})();
