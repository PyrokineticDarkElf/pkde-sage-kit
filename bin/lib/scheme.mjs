/**
 * The 60/30/10 colour rule for the section themes (`"pairing": "60-30-10"` in config/brand-palette.json).
 *
 * A section is built from three colours and a text colour, by how much of the picture each one fills:
 *   60  the DOMINANT colour: the section's own background (the colour of the theme: solid, or its light tint).
 *   30  the SECONDARY colour: the supporting surfaces and large type: the cards and panels, and the headings. Calm and close to the dominant (the same colour family, or the
 *       palette's brand colour on a neutral section), with enough lightness gap to stand off the background.
 *   10  the ACCENT colour: buttons, icons, eyebrows, links, small highlights. The colour that pops: high chroma, a different hue from both of the others, and enough contrast
 *       against the surface it sits on to be seen (3:1), its label readable (4.5:1).
 *   ink the TEXT colour, apart from all three: the palette's `ink` ({ dark, light } colour names) when it reaches 4.5:1, else the better of black and white.
 *
 * The result fills the same variables as the other pairings (`--section-*`), so no CSS of the kit changes: the card surfaces are the secondary colour, the buttons and icons
 * the accent. Pure functions of colours and contrast; the builder gives it its helpers.
 */
import { steps } from './color-math.mjs';

const OPACITY_STEPS = [50, 55, 60, 65, 70, 75, 80, 85, 90, 95];
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

export function createScheme({ resolver, ratio, bestNeutral, lightnessOf, borderFor, brandish, oklchOf, ink = {}, pairs = {}, avoid = {}, cards = 'neutral', cardColours = {}, white = null, black = null }) {
  const chromatic = (color) => (oklchOf(color.name)?.c ?? 0) >= 0.03;
  const weightOf = (color) => (color.role === 'brand' ? 1 : color.role === 'accent' ? 0.6 : 0.3);

  const textFor = (bgRef) => {
    const wanted = lightnessOf(bgRef) === 'light' ? ink.dark : ink.light;

    return wanted && (ratio(wanted, bgRef) ?? 0) >= 4.5 ? wanted : bestNeutral(bgRef);
  };

  function mutedFor(text, bgRef) {
    // 4.8, not 4.5: the contrast is worked out on the colours as written, and a pale tint of a saturated colour is drawn a little differently by the browser (gamut mapping); the margin keeps the muted text above 4.5 on screen
    for (const opacity of OPACITY_STEPS) if ((ratio({ color: text, opacity }, bgRef) ?? 0) >= 4.8) return { color: text, opacity };

    return text;
  }

  /** The first reference of `refs` that reaches `min` against the background, else null. */
  const first = (refs, bgRef, min) => refs.find((ref) => (ratio(ref, bgRef) ?? 0) >= min) ?? null;

  /** The surface a candidate makes as a card background in this section, or null when it cannot (too close to the background, or no readable text on it). */
  function surfaceOf(candidate, bgRef, scope) {
    const dark = lightnessOf(bgRef) === 'dark';
    const refs = scope === 'dark'
      ? [`${candidate.name}-800`, `${candidate.name}-900`, `${candidate.name}-700`]
      : dark ? [candidate.name, `${candidate.name}-200`, `${candidate.name}-100`] : [candidate.name, `${candidate.name}-700`, `${candidate.name}-200`, `${candidate.name}-100`];
    for (const ref of refs) {
      if ((ratio(ref, bgRef) ?? 1) >= (scope === 'dark' ? 1.15 : 1.25) && (ratio(bestNeutral(ref), ref) ?? 0) >= 5.5) return ref; // 5.5: a surface with only 4.5:1 for its text (a bright red) has no room for a tinted pill, a muted line or a fade
    }

    return null;
  }

  function plan(bgRef, ownerName, { solid, scope }) {
    const owner = oklchOf(ownerName);
    const neutralOwner = !owner || (owner.c ?? 0) < 0.03;
    const bgL = oklchOf(bgRef)?.l ?? owner?.l ?? 0.5;
    const dropped = avoid[ownerName] ?? [];
    const pool = brandish.filter((color) => chromatic(color) && !(solid && color.name === ownerName) && !dropped.includes(color.name));
    const text = textFor(bgRef);

    // ---- the secondary colour: calm, close to the dominant, off the background
    const secondaryScore = (color) => {
      const c = oklchOf(color.name);
      const gap = Math.abs(c.l - bgL);
      const family = neutralOwner ? weightOf(color) : hueGap(c.h ?? 0, owner.h ?? 0) <= 70 ? 1 : hueGap(c.h ?? 0, owner.h ?? 0) >= 120 ? 0.55 : 0.2;
      const calm = 1 - Math.min(1, (c.c ?? 0) / 0.26);

      return 0.4 * family + 0.3 * Math.min(1, gap / 0.4) + 0.15 * weightOf(color) + 0.15 * calm + ((pairs[ownerName] ?? []).includes(color.name) ? 2 - (pairs[ownerName].indexOf(color.name) * 0.1) : 0);
    };
    const ranked = [...pool].sort((a, b) => secondaryScore(b) - secondaryScore(a));
    let secondary = null;
    let surface = null;
    for (const candidate of ranked) {
      const found = surfaceOf(candidate, bgRef, scope);
      if (found) { secondary = candidate; surface = found; break; }
    }

    // ---- the accent colour: pops against what it sits on, a hue of its own
    const secondaryHue = secondary ? oklchOf(secondary.name)?.h ?? 0 : null;
    const accentScore = (color) => {
      const c = oklchOf(color.name);
      const apart = Math.min(neutralOwner ? 180 : hueGap(c.h ?? 0, owner.h ?? 0), secondaryHue === null ? 180 : hueGap(c.h ?? 0, secondaryHue));

      return 0.4 * Math.min(1, (c.c ?? 0) / 0.2) + 0.3 * Math.min(1, apart / 120) + 0.2 * (color.role === 'accent' ? 1 : 0) + 0.1 * Math.min(1, Math.abs(c.l - bgL) / 0.4) + ((pairs[ownerName] ?? []).includes(color.name) && !secondary ? 1 : 0);
    };
    const accentPool = pool.filter((color) => color.name !== secondary?.name);
    const accentFor = (against) => [...accentPool]
      .sort((a, b) => accentScore(b) - accentScore(a))
      .find((color) => (ratio(color.name, against) ?? 0) >= 3 && (ratio(bestNeutral(color.name), color.name) ?? 0) >= 4.5)?.name ?? null;
    const accent = accentFor(bgRef);

    return { text, secondary, surface, accent, accentFor, owner: ownerName };
  }

  /** The section's roles (the same keys autofill returns), from the plan. */
  function fill(bgRef, ownerName, { solid, scope = 'light' }) {
    const p = plan(bgRef, ownerName, { solid, scope });
    const dark = lightnessOf(bgRef) === 'dark';
    const hue = p.secondary ? oklchOf(p.secondary.name)?.h ?? 0 : 0;
    const muddy = hue >= 50 && hue <= 125; // a dark shade of yellow or orange is olive or brown: not used for type
    // palette colours first (the secondary, then the others of its family: a sky blue for a blue on black), generated shades only when none reaches 4.5:1
    const family = p.secondary ? brandish.filter((color) => color.name !== p.secondary.name && chromatic(color) && hueGap(oklchOf(color.name)?.h ?? 0, hue) <= 45).map((color) => color.name) : [];
    const headingRefs = p.secondary ? (dark ? [p.secondary.name, ...family, `${p.secondary.name}-100`, `${p.secondary.name}-200`, `${p.secondary.name}-50`] : [p.secondary.name, ...family, ...(muddy ? [] : [`${p.secondary.name}-800`, `${p.secondary.name}-900`])]) : [];
    const heading = first(headingRefs, bgRef, 4.5) ?? p.text; // 4.5, not 3: a heading can be a small h3 as well as a big h2
    const accent = p.accent ?? p.text; // no palette colour pops against this background: the ink itself (a white button on red, a black one on yellow) is the accent
    const apart = (ref) => (ratio(ref, p.text) ?? 21) >= 3;
    const link = [accent, heading].find((ref) => (ratio(ref, bgRef) ?? 0) >= 4.5 && apart(ref)) ?? p.text;
    const eyebrow = [accent, heading].find((ref) => (ratio(ref, bgRef) ?? 0) >= 4.5) ?? p.text;
    const buttonText = bestNeutral(accent);

    return {
      weak: false,
      plan: p,
      matrix: {
        heading,
        text: p.text,
        muted: mutedFor(p.text, bgRef),
        link,
        buttonBg: accent,
        buttonText,
        buttonBorder: (ratio(accent, bgRef) ?? 21) < 3 ? buttonText : accent,
        buttonAltBg: 'transparent',
        buttonAltText: p.text,
        icon: accent,
        border: borderFor(ownerName, bgRef),
        eyebrow,
        accent,
      },
    };
  }

  /**
   * The neutral card surface: white on a light or coloured section, near-black on a dark one. On a section too close to white the palette's own light greys follow (the card
   * border does the rest); null when the palette has no white or black.
   */
  function neutralSurface(bgRef, scope) {
    const readable = (ref) => (ratio(bestNeutral(ref), ref) ?? 0) >= 5.5;
    const greys = brandish.filter((color) => !chromatic(color)).sort((a, b) => oklchOf(b.name).l - oklchOf(a.name).l).map((color) => color.name);
    const refs = (scope === 'dark'
      ? [black, `${black}-950`, `${black}-900`, `${black}-800`, `${black}-700`]
      : [white, ...greys, `${black}-100`, `${black}-200`]).filter((ref) => ref && !ref.startsWith('null') && resolver.value(ref) !== null && readable(ref));
    const gap = scope === 'dark' ? 1.15 : 1.08; // 1.08: white on the palette's light grey is enough, the card border draws the edge

    return refs.find((ref) => (ratio(ref, bgRef) ?? 1) >= gap) ?? [...refs].sort((a, b) => (ratio(b, bgRef) ?? 1) - (ratio(a, bgRef) ?? 1))[0] ?? null;
  }

  /** The card roles: the card is a neutral surface (`cards: "neutral"`, the default), a palette colour set for this section colour (`cardColours`) or the secondary colour's surface (`cards: "colour"`); its button and icon the accent that reads on that surface. */
  function card(bgRef, ownerName, scope, declaredBg = null) {
    const p = plan(bgRef, ownerName, { solid: false, scope });
    const chosen = cardColours[ownerName] ? surfaceOf({ name: cardColours[ownerName] }, bgRef, scope) ?? cardColours[ownerName] : cards === 'neutral' ? neutralSurface(bgRef, scope) : null;
    const surface = chosen ?? p.surface;
    if (!surface && !declaredBg) return null; // no palette colour makes a card here: the caller keeps its own card logic
    const cardBg = declaredBg ?? surface;
    const cardText = textFor(cardBg);
    const cardAccent = p.accentFor(cardBg) ?? cardText; // nothing in the palette pops on this card: its ink
    const cardButtonText = bestNeutral(cardAccent);
    const owner = chosen && !cardColours[ownerName] ? (black ?? ownerName) : p.secondary?.name ?? ownerName;

    return {
      cardBg,
      cardHeading: cardText,
      cardText,
      cardMuted: mutedFor(cardText, cardBg),
      cardBorder: borderFor(owner, cardBg),
      cardButtonBg: cardAccent,
      cardButtonText,
      cardButtonBorder: (ratio(cardAccent, cardBg) ?? 21) < 3 ? cardButtonText : cardAccent,
      cardIcon: cardAccent,
      cardEyebrow: (ratio(cardAccent, cardBg) ?? 0) >= 4.5 ? cardAccent : cardText,
      cardAccent,
    };
  }

  return { fill, card, plan, steps };
}
