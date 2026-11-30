(() => {
  const SENSITIVE = new Set([
    "eth_sendTransaction",
    "eth_signTransaction",
    "eth_sign",
    "personal_sign",
    "eth_signTypedData",
    "eth_signTypedData_v3",
    "eth_signTypedData_v4",
    "wallet_sendCalls",
  ]);

  const wrapped = new WeakSet();

  function rejection() {
    return Object.assign(new Error("Request blocked by Aegis3."), { code: 4001 });
  }

  // Placeholder. Later: send to bridge.js -> service worker for
  // decode + simulate + rules, then show real UI instead of confirm().
  async function review(method, params) {
    return window.confirm(
      "Aegis3: a site wants to " + method + ". Allow it to reach your wallet?"
    );
  }

  function wrapProvider(p) {
    if (!p || wrapped.has(p) || typeof p.request !== "function") return;
    const original = p.request.bind(p);
    try {
      p.request = async function (args) {
        if (args && SENSITIVE.has(args.method)) {
          if (!(await review(args.method, args.params))) throw rejection();
        }
        return original(args);
      };
      wrapped.add(p);
    } catch (e) {
      // provider object is frozen; nothing we can do here
    }
  }

  // Modern dApps: EIP-6963 announcements
  window.addEventListener(
    "eip6963:announceProvider",
    (e) => wrapProvider(e.detail && e.detail.provider),
    true
  );
  window.dispatchEvent(new Event("eip6963:requestProvider"));

  // Legacy: window.ethereum, including multi-wallet arrays
  function wrapInjected() {
    const eth = window.ethereum;
    if (!eth) return;
    wrapProvider(eth);
    if (Array.isArray(eth.providers)) eth.providers.forEach(wrapProvider);
  }
  wrapInjected();
  window.addEventListener("ethereum#initialized", wrapInjected);

  // Fallback for wallets that inject late or replace the provider
  let tries = 0;
  const timer = setInterval(() => {
    wrapInjected();
    if (++tries > 40) clearInterval(timer);
  }, 250);
})();