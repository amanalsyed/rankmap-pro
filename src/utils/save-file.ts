/** Ask the user where to save a file. Returns false if they cancelled. */
export async function saveFile(content: string | Blob, filename: string, mimeType = ''): Promise<boolean> {
  const blob = typeof content === 'string' ? new Blob([content], { type: mimeType }) : content;
  const url = URL.createObjectURL(blob);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  try {
    await chrome.downloads.download({ url, filename, saveAs: true });
    return true;
  } catch (err) {
    if (/cancell?ed/i.test(err instanceof Error ? err.message : String(err))) return false;
  }

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}
