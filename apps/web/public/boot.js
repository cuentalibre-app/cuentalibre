// While a new version is being published, the page can ask for the app's script of another version,
// which isn't there: nothing starts and the screen stays blank. This reloads the page once, and if
// the script still doesn't load, says so. A classic script with a fixed name, as the CSP allows no
// inline ones and the app's own files change name in each version. Its texts can't come from the
// locales, which are part of the script that is missing.
(function () {
  var KEY = "cuentalibre:boot-reloaded";

  // Only the app's own: Cloudflare adds its analytics as a module too, and the CSP blocks it on every load
  function isAppScript(target) {
    return (
      target instanceof HTMLScriptElement &&
      target.type === "module" &&
      target.src.startsWith(location.origin + "/assets/")
    );
  }

  /** Whether the page was already reloaded for this, noting that it now is; true when it can't be noted. */
  function alreadyReloaded() {
    try {
      if (sessionStorage.getItem(KEY)) return true;
      sessionStorage.setItem(KEY, "1");
      return false;
    } catch (e) {
      return true;
    }
  }

  function showNotice() {
    var notice = document.createElement("div");
    notice.setAttribute("role", "alert");
    notice.style.cssText =
      "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-height:100dvh;padding:24px;box-sizing:border-box;text-align:center;font-family:var(--font-sans,system-ui,sans-serif)";
    var text = document.createElement("p");
    text.style.cssText = "margin:0;max-width:24rem";
    text.textContent = "No se ha podido cargar cuentalibre. Espera un momento y vuelve a cargar la página.";
    var button = document.createElement("button");
    button.type = "button";
    button.style.cssText =
      "border:0;border-radius:8px;padding:10px 16px;font:inherit;font-weight:500;cursor:pointer;background:var(--primary,#2a5bb8);color:var(--primary-foreground,#fff)";
    button.textContent = "Volver a cargar";
    button.addEventListener("click", function () {
      location.reload();
    });
    notice.append(text, button);
    document.getElementById("root").replaceChildren(notice);
  }

  // A script's own events don't bubble, so they are caught on their way down (`load` never reaches the window)
  document.addEventListener(
    "error",
    function (event) {
      if (!isAppScript(event.target)) return;
      if (alreadyReloaded()) showNotice();
      // Gives the new version a moment to arrive
      else
        setTimeout(function () {
          location.reload();
        }, 1500);
    },
    true,
  );
  document.addEventListener(
    "load",
    function (event) {
      if (!isAppScript(event.target)) return;
      try {
        sessionStorage.removeItem(KEY);
      } catch (e) {
        // Storage blocked: nothing was noted
      }
    },
    true,
  );
})();
