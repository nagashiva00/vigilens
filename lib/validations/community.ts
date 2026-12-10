import { z } from "zod";

export const communityDetails = z.object({
  name: z.string().trim().min(1, "Enter a community name.").max(100),
  description: z.string().trim().max(1000).transform((value) => value || null),
  typeTag: z.string().trim().max(40).transform((value) => value || null),
});

export const newCommunity = communityDetails.extend({
  joinMode: z.enum(["INVITE", "OPEN", "APPROVAL"]),
});

export const joinNote = z.string().trim().max(500, "Use 500 characters or fewer.").transform((value) => value || null);
export const inviteCode = z.string().trim().toLowerCase().regex(/^[a-f0-9]{24}$/, "Enter a valid invite code.");
