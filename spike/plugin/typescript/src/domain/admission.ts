export type Evidence = "proved" | "checked_within_bounds" | "tested" | "assumed";

export type Property = "single_winner" | "honors_expiry";

export type Claims = { readonly singleWinner: Evidence; readonly honorsExpiry: Evidence };

export type Consent = "verified_only" | "accept_unverified";

export type Unverified = { readonly property: Property; readonly evidence: Evidence };

class Admitted<Plugin> {
  readonly #plugin: Plugin;

  private constructor(plugin: Plugin) {
    this.#plugin = plugin;
  }

  get plugin(): Plugin {
    return this.#plugin;
  }

  static admit<Plugin extends { readonly claims: Claims }>(plugin: Plugin, consent: Consent): Admission<Plugin> {
    const declared: readonly Unverified[] = [
      { property: "single_winner", evidence: plugin.claims.singleWinner },
      { property: "honors_expiry", evidence: plugin.claims.honorsExpiry },
    ];
    const unverified = declared.filter(({ evidence }) => !isVerified(evidence));
    return unverified.length === 0 || consent === "accept_unverified"
      ? { kind: "admitted", admitted: new Admitted(plugin) }
      : { kind: "rejected", unverified };
  }
}

export type { Admitted };

export type Admission<Plugin> =
  | { readonly kind: "admitted"; readonly admitted: Admitted<Plugin> }
  | { readonly kind: "rejected"; readonly unverified: readonly Unverified[] };

const isVerified = (evidence: Evidence) => {
  switch (evidence) {
    case "proved":
    case "checked_within_bounds":
      return true;
    case "tested":
    case "assumed":
      return false;
    default: {
      const missing: never = evidence;
      return missing;
    }
  }
};

export const admit = <Plugin extends { readonly claims: Claims }>(plugin: Plugin, consent: Consent): Admission<Plugin> =>
  Admitted.admit(plugin, consent);
