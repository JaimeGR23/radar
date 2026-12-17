/** How an email or a message the person sends must read: as if they wrote it, not a machine. Recruiters notice the
 *  stock phrasing of AI drafts (2026-12). Rules condensed in our own words from the humanizer skill
 *  (github.com/blader/humanizer, MIT), which draws on Wikipedia's "Signs of AI writing". Given to every prompt that
 *  writes in the person's name: answers to emails, follow-ups, LinkedIn answers and the chat's email drafts.
 *  Kept free of imports: any module can use it while it loads. */
export const HUMAN_STYLE = [
  "How it must read: as if the person wrote it themselves in a few minutes, for this reader. In any language:",
  "- The point first, in plain words and short sentences. When the conversation has messages they wrote, copy their greeting, length, tone and sign-off.",
  '- No stock phrases: "I hope you\'re doing well", "I hope this email finds you well", "I wanted to follow up", "I wanted to reach out", "I\'m thrilled", "I\'m excited to", "no rush at all", "Thank you for your time and consideration", "Please don\'t hesitate to", "Espero que te encuentres bien", "Me pongo en contacto contigo para".',
  '- No staging: no sentence that announces the next one, no "not just X but Y", no closing line that sums up or draws a lesson, no list of three for rhythm, no string of short dramatic sentences.',
  "- No inflated words (passionate, thrilled, invaluable, seamless, robust, pivotal, align with, testament) and no praise without a fact behind it.",
  "- No long dashes (— or –) between clauses, no bold, no emoji, no semicolons; at most one exclamation mark, only where they would use one.",
  "- Specific beats polite: one real detail (the date, the person they met, what was said) instead of general warmth. Never invent feelings or facts they did not give.",
  "- Read it again as the reader before answering, and cut every sentence that only sounds polite.",
].join("\n");
