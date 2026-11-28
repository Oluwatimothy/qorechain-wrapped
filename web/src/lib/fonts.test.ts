import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

/** Node has no FileReader; this one does what the browser's does for readAsDataURL. */
class NodeFileReader {
  result: string | null = null;
  onload: (() => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  readAsDataURL(blob: Blob) {
    blob.arrayBuffer().then((b) => {
      this.result = `data:${blob.type};base64,${btoa(String.fromCharCode(...new Uint8Array(b)))}`;
      this.onload?.();
    }, (e) => this.onerror?.(e));
  }
}

describe("card fonts for image export", () => {
  it("keeps only the latin faces and inlines every font file as a data URL", async () => {
    const css = `/* cyrillic */\n@font-face { font-family: 'Martian Mono'; src: url(https://fonts.gstatic.com/cyr.woff2) format('woff2'); }\n/* latin */\n@font-face { font-family: 'Martian Mono'; src: url(https://fonts.gstatic.com/lat.woff2) format('woff2'); }\n/* latin */\n@font-face { font-family: 'Bricolage Grotesque'; src: url(https://fonts.gstatic.com/bri.woff2) format('woff2'); }`;
    vi.stubGlobal("FileReader", NodeFileReader);
    const fetched: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        fetched.push(url);
        if (url.includes("fonts.googleapis.com")) return { text: async () => css };
        return { blob: async () => new Blob([new Uint8Array([1, 2, 3])], { type: "font/woff2" }) };
      }),
    );
    const { cardFontCSS } = await import("./fonts");
    const out = await cardFontCSS();
    expect(out).not.toContain("cyr.woff2");
    expect(out.match(/@font-face/g)).toHaveLength(2);
    expect(out).toContain("url(data:font/woff2;base64,AQID)");
    expect(fetched.filter((u) => u.includes("gstatic"))).toEqual(["https://fonts.gstatic.com/lat.woff2", "https://fonts.gstatic.com/bri.woff2"]);
    await cardFontCSS(); // cached: no new requests
    expect(fetched).toHaveLength(3);
  });
});
