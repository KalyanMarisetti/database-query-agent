// Keep only the database rows from an MCP reply, without its wrapper text. The model still gets the full reply.
export function readable(result: unknown) {
  const content = (result as { content?: { text?: string }[] } | undefined)?.content;
  if (!content) return result;
  const text = content.map((part) => part.text ?? "").join("\n");
  const rows = text.match(/<untrusted-user-data-([\w-]+)>\n([\s\S]*?)\n<\/untrusted-user-data-\1>/)?.[2];
  if (!rows) return text;
  try {
    return JSON.parse(rows) as unknown;
  } catch {
    return rows;
  }
}
