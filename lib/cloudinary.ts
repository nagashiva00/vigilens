import "server-only";
import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";
import type { MediaType } from "@/generated/prisma/client";

const settingsSchema = z.object({
  CLOUDINARY_CLOUD_NAME: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
  CLOUDINARY_IMAGE_PRESET: z.string().min(1),
  CLOUDINARY_VIDEO_PRESET: z.string().min(1),
});

const imageThumb = "c_limit,w_480/f_webp,q_auto:good";
const imageFull = "c_limit,w_1600/f_webp,q_auto:good";
const videoThumb = "c_fill,g_center,h_270,w_480/so_0/f_jpg,q_auto:good";

export const FORMATS = {
  PHOTO: ["jpg", "jpeg", "png", "webp", "avif", "heic", "heif"],
  VIDEO: ["mp4", "mov", "webm"],
};

export function cloudinaryClient() {
  const parsed = settingsSchema.safeParse(process.env);
  if (!parsed.success) throw new Error("Cloudinary settings are incomplete or invalid.");
  const env = parsed.data;
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
    signature_algorithm: "sha256",
  });
  return { cloudinary, env };
}

export function uploadSignature(publicId: string, type: MediaType) {
  const { cloudinary: client, env } = cloudinaryClient();
  const resource = type === "PHOTO" ? "image" : "video";
  const fields = {
    public_id: publicId,
    asset_folder: publicId.slice(0, publicId.lastIndexOf("/")),
    type: "authenticated",
    async: "true",
    overwrite: "false",
    allowed_formats: FORMATS[type].join(","),
    eager: type === "PHOTO" ? `${imageThumb}|${imageFull}` : videoThumb,
    timestamp: Math.floor(Date.now() / 1000),
    upload_preset: type === "PHOTO" ? env.CLOUDINARY_IMAGE_PRESET : env.CLOUDINARY_VIDEO_PRESET,
  };
  const signature = client.utils.api_sign_request(fields, env.CLOUDINARY_API_SECRET);
  return {
    url: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${resource}/upload`,
    fields: { ...fields, signature, api_key: env.CLOUDINARY_API_KEY },
  };
}

export function providerDeliveryUrl(publicId: string, type: MediaType, variant: "thumb" | "full", format: string) {
  const { cloudinary: client } = cloudinaryClient();
  const resource_type = type === "PHOTO" ? "image" : "video";
  const transformation = type === "PHOTO" ? (variant === "thumb" ? imageThumb : imageFull)
    : variant === "thumb" ? videoThumb : undefined;
  return client.url(publicId, {
    resource_type,
    secure: true,
    type: "authenticated",
    sign_url: true,
    format: type === "PHOTO" ? "webp" : variant === "thumb" ? "jpg" : format,
    raw_transformation: transformation,
  });
}
