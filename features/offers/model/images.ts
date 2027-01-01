const staticPath = /^\/images\/(?:food\/)?[\w-][\w.-]*\.(?:webp|png|jpe?g)$/;

export const photoId = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const uploadedPath = new RegExp("^/api/offer-photos/(" + photoId + ")[.]jpg$");

export const maxPhotoBytes = 4 * 1024 * 1024;

export function offerImagePath(image: string) {
  return staticPath.test(image) || uploadedPath.test(image);
}

export function offerPhotoId(image: string) {
  return uploadedPath.exec(image)?.[1];
}

export function partnerPhotoPath(restaurant: string, image?: string) {
  const base = "/api/auth/partner/restaurants/" + restaurant + "/offer-photos";
  const id = image && offerPhotoId(image);
  return id ? base + "/" + id + ".jpg" : base;
}
