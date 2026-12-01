async function digest(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/** Whether the request carries the function's key. Compares digests, so timing tells nothing of the key. */
export async function hasKey(authorization: string | null, key: string | undefined): Promise<boolean> {
  if (key === undefined || key.length < 32 || authorization === null) return false;
  // The scheme's case is the caller's choice; the key's is not.
  const token = /^bearer +(.+)$/i.exec(authorization)?.[1];
  if (token === undefined) return false;
  const [given, wanted] = await Promise.all([digest(token), digest(key)]);
  let differ = 0;
  for (let i = 0; i < wanted.length; i++) differ |= given[i] ^ wanted[i];
  return differ === 0;
}
