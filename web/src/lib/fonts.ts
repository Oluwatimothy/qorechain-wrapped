/**
 * html-to-image cannot read Google Fonts' cross-origin stylesheet, so an exported card would
 * fall back to a system font. Fetch the CSS ourselves (Google serves it with CORS), keep the
 * latin faces the card uses, and inline every font file as a data URL.
 */
let cached: Promise<string> | null = null;

const toDataUrl = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return await new Promise<string>((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = bad;
    r.readAsDataURL(blob);
  });
};

export function cardFontCSS(): Promise<string> {
  cached ??= (async () => {
    const href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,200..800&family=Martian+Mono:wght@500;600&display=block";
    const css = await (await fetch(href)).text();
    const faces = [...css.matchAll(/\/\*\s*([a-z-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)].filter((m) => m[1] === "latin").map((m) => m[2]);
    const inlined = await Promise.all(
      faces.map(async (f) => {
        const url = /url\((https:[^)]+)\)/.exec(f)?.[1];
        return url ? f.replace(url, await toDataUrl(url)) : f;
      }),
    );
    return inlined.join("\n");
  })().catch((e) => {
    cached = null;
    throw e;
  });
  return cached;
}
