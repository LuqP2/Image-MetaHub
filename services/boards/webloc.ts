/** Read the URL property from a Finder web location without reading any other file. */
export async function readWebloc(file: File): Promise<{ url: string; title: string }> {
  if (!file.size || file.size > 64 * 1024) throw new Error('Invalid web location');
  const plist = new DOMParser().parseFromString(await file.text(), 'application/xml').documentElement;
  if (plist.localName !== 'plist') throw new Error('Invalid web location');
  const dictionary = plist.firstElementChild;
  if (dictionary?.localName !== 'dict') throw new Error('Invalid web location');
  const key = Array.from(dictionary.children).find(element => element.localName === 'key' && element.textContent === 'URL');
  const value = key?.nextElementSibling;
  if (value?.localName !== 'string' || value.childElementCount || !value.textContent) throw new Error('Missing web location URL');
  const url = new URL(value.textContent.trim());
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Unsupported web location URL');
  return { url: url.href, title: file.name.slice(0, -'.webloc'.length).trim() || url.hostname };
}
