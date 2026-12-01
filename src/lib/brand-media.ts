// Contract for advertiser imagery, shared by the directory and detail pages.
// The coordinator fills in the photo mapping; callers must handle null.
export type BrandMedia = { src: string; alt: string };
export function brandCover(
  _brandName: string,
  _industry: string,
): BrandMedia | null {
  return null;
}
