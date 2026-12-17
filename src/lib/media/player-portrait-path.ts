// The versioned public Blob collections of home portraits are shared by every
// deployment, so the optimizer may fetch only this host and these folders.
export const playerPortraitHost =
  "dvbt2nct80iuzbcu.public.blob.vercel-storage.com";
export const playerPortraitStore = `https://${playerPortraitHost}/images`;
export const playerPortraitPathname = "/images/home-players-*/**";
