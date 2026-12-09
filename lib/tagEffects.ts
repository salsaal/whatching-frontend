// What adding a tag does to drips, in plain words: the hint in the tag
// picker before, and the line after saving (conversations pass, item 15).

import type {
  TagDripEffect,
  TagEffectsResponse
} from "@/client-api/types/chat.type";

type TagEffects = TagEffectsResponse["data"]["tags"];

const quoted = (drips: TagDripEffect[]) => {
  const names = drips.map((drip) => `“${drip.name}”`);
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
    : names[0] || "";
};

const dripWord = (drips: TagDripEffect[]) =>
  drips.length === 1 ? "drip" : "drips";

/** Finds a tag's effects whatever its case. */
const effectsOf = (effects: TagEffects | undefined, tag: string) => {
  if (!effects) return null;
  if (effects[tag]) return effects[tag];
  const key = Object.keys(effects).find(
    (name) => name.toLowerCase() === tag.toLowerCase()
  );
  return key ? effects[key] : null;
};

/**
 * Under a tag in the picker: "Starts the drip “Welcome series”", "Ends the
 * drip “Follow-up” (its goal)", or both. "" when it does neither.
 */
export const tagEffectHint = (effects: TagEffects | undefined, tag: string) => {
  const found = effectsOf(effects, tag);
  if (!found) return "";
  const parts = [
    found.startsDrips.length
      ? `Starts the ${dripWord(found.startsDrips)} ${quoted(found.startsDrips)}`
      : "",
    found.endsDrips.length
      ? `Ends the ${dripWord(found.endsDrips)} ${quoted(found.endsDrips)} (its goal)`
      : ""
  ].filter(Boolean);
  return parts.join(". ");
};

/**
 * After saving tags: "Added to the drip “Welcome series”", "Left the drip
 * “Follow-up” (goal reached)", with "(paused)" for a paused drip.
 */
export const dripChangeLines = (
  startsDrips: TagDripEffect[] = [],
  endsDrips: TagDripEffect[] = []
) => [
  ...startsDrips.map(
    (drip) =>
      `Added to the drip “${drip.name}”${drip.paused ? " (paused)" : ""}`
  ),
  ...endsDrips.map(
    (drip) =>
      `Left the drip “${drip.name}” (goal reached)${drip.paused ? " (paused)" : ""}`
  )
];
