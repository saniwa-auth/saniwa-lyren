export type Language = "ja" | "en";

export const parseLanguage = (value: unknown): Language | undefined =>
  value === "ja" || value === "en" ? value : undefined;

export const otherLanguage = (language: Language): Language => (language === "ja" ? "en" : "ja");

// The same rules as from_accept in demo/lyren/locale.lyr.
export const preferredLanguage = (acceptLanguage: string | null): Language => {
  let best: { language: Language; weight: number } = { language: "en", weight: 0 };
  for (const entry of (acceptLanguage ?? "").split(",")) {
    const [tag = "", ...parameters] = entry.split(";");
    const language = parseLanguage(tag.trim().split("-")[0]?.toLowerCase());
    if (language === undefined) continue;
    let weight = 1;
    if (parameters.length > 0) {
      const written = /^[qQ]=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.exec(parameters.join(";").trim())?.[1];
      if (written === undefined) continue;
      weight = Number(written);
    }
    if (weight > best.weight) best = { language, weight };
  }
  return best.language;
};

export const headerLanguage = (request: Request): Language =>
  preferredLanguage(request.headers.get("accept-language"));
