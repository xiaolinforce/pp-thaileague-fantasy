/** True for an http(s) URL without embedded credentials, safe to link to. */
export function isPublicHttpUrl(value: string) {
  const parsed = URL.parse(value);
  return Boolean(
    parsed &&
    ["https:", "http:"].includes(parsed.protocol) &&
    !parsed.username &&
    !parsed.password,
  );
}
