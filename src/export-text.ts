export function safeExportText(value: string) {
  // The result is plain text, not HTML. Render it only as text nodes or form values.
  return value.split(/\r\n|[\r\n\u0085\u2028\u2029]/u)
    .map(line => line.replace(/\p{Bidi_Control}/gu, "").replace(/\p{Cc}/gu, " ").replace(/[\uD800-\uDFFF]/gu, "\ufffd"))
    .map(line => /^[\s\p{Cf}]*[=+@-]/u.test(line) ? `'${line}` : line)
    .join("\n")
}

export function safeHandoffItem(value: string) {
  return safeExportText(value).replace(/\s*\n\s*/g, " ")
}

export type HandoffSection = { title: string; items: string[] }

export function handoffText(sections: HandoffSection[]) {
  return ["BriefReady — Handoff Bundle", ...sections.map(({ title, items }) => [
    title,
    ...(items.length ? items.map(item => `• ${safeHandoffItem(item)}`) : ["None."]),
  ].join("\n"))].join("\n\n") + "\n"
}
