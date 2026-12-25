import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthError, authErrorMessage, oauthErrorMessage, signInMethods, slugFor } from "./auth-api";
import { sessionState } from "./session";

vi.mock("./session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./session")>()),
  API_URL: "https://api.example.test",
  sessionState: vi.fn(() => "connected"),
}));

describe("signInMethods", () => {
  afterEach(() => {
    vi.mocked(sessionState).mockReturnValue("connected");
    vi.restoreAllMocks();
  });

  it("uses the sample instance flags in demo without requesting the API", async () => {
    vi.mocked(sessionState).mockReturnValue("demo");
    const fetch = vi.spyOn(globalThis, "fetch");

    await expect(signInMethods()).resolves.toEqual({
      google: false,
      email: true,
      billing: true,
      ai: true,
      chat: true,
      newsletter: true,
      certificates: true,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the API's flags on the sign-in page and shares the request", async () => {
    vi.mocked(sessionState).mockReturnValue("signed-out");
    const flags = { google: true, email: false, billing: false, ai: false, chat: false, newsletter: false };
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(flags));

    await expect(Promise.all([signInMethods(), signInMethods()])).resolves.toEqual([flags, flags]);
    expect(fetch).toHaveBeenCalledExactlyOnceWith("https://api.example.test/v1/sign-in-methods");
  });
});

describe("slugFor", () => {
  it("makes a URL-safe slug with a unique suffix", () => {
    expect(slugFor("Estudio Peña & Asociados, S.L.")).toMatch(/^estudio-pena-asociados-s-l-[0-9a-f]{8}$/);
    expect(slugFor("¡¡¡")).toMatch(/^empresa-[0-9a-f]{8}$/);
    expect(slugFor("Ana")).not.toBe(slugFor("Ana"));
  });
});

describe("authErrorMessage", () => {
  it("explains known errors in Spanish", () => {
    expect(authErrorMessage(new AuthError("INVALID_EMAIL_OR_PASSWORD"))).toBe(
      "El email o la contraseña no son correctos.",
    );
    expect(authErrorMessage(new AuthError("wrong_password"))).toBe("La contraseña no es correcta.");
    expect(authErrorMessage(new AuthError("INVALID_PASSWORD"))).toBe("La contraseña actual no es correcta.");
    expect(authErrorMessage(new AuthError("INVALID_OTP"))).toMatch(/código no es correcto/);
    expect(authErrorMessage(new AuthError("TOO_MANY_ATTEMPTS"))).toMatch(/Pide otro/);
    expect(authErrorMessage(new AuthError("SOMETHING_ELSE"))).toBe("Algo ha ido mal. Inténtalo de nuevo.");
    expect(authErrorMessage(new TypeError("Failed to fetch"))).toBe(
      "No se puede conectar con el servidor. Inténtalo de nuevo.",
    );
  });
});

describe("oauthErrorMessage", () => {
  it("explains why Google sign-in failed, and stays quiet when the user cancelled", () => {
    expect(oauthErrorMessage(null)).toBeNull();
    expect(oauthErrorMessage("access_denied")).toBeNull();
    expect(oauthErrorMessage("account_not_linked")).toMatch(/vincula Google desde Configuración/);
    expect(oauthErrorMessage("invalid_code")).toBe("Algo ha ido mal. Inténtalo de nuevo.");
  });

  it("explains why a link from an email no longer works", () => {
    expect(oauthErrorMessage("TOKEN_EXPIRED")).toBe("El enlace ha caducado. Pide otro.");
    expect(oauthErrorMessage("INVALID_TOKEN")).toMatch(/no es válido/);
  });
});
