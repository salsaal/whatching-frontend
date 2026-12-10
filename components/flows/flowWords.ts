// Words the WhatsApp flow builder shows, kept here so they read the same
// everywhere (and the same as the Instagram builder): "block",
// "connection", "start block".

/** "Delete this block?", or "Delete 3 blocks?" (no quotes around a count). */
export const deletionTitle = (count: number) =>
  count === 1 ? "Delete this block?" : `Delete ${count} blocks?`;

/** What goes with the blocks, by name. */
export const deletionText = (names: string[], withFollowUps: boolean) => {
  const quoted = names.map((name) => `“${name}”`);
  if (quoted.length <= 1) {
    return `${quoted[0] ?? "This block"} and the connections to it are removed.${
      withFollowUps ? " Its follow-up message goes with it." : ""
    }`;
  }
  const list = `${quoted.slice(0, -1).join(", ")} and ${quoted.at(-1)}`;
  return `${list}, and the connections to them, are removed.${
    withFollowUps ? " Their follow-up messages go with them." : ""
  }`;
};
