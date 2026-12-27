export function stripHtmlToText(html: string, maxLength = 1500): string {
  return html
    // An unclosed script or style swallows the rest, as it does in a browser.
    // Neither pattern can rescan the page from every "<", so a hostile page
    // cannot tie up the server.
    .replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, ' ')
    .replace(/<[^<>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}
