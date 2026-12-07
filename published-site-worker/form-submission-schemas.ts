import { z } from "zod";

const honeypotField = z.string().max(0).optional().or(z.literal(""));

const contactFormPayloadSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  email: z.email().max(255),
  phone: z.string().max(40).optional().or(z.literal("")),
  /** Present only when the page sets `data-inquiry-options`. */
  inquiryType: z.string().max(160).optional().or(z.literal("")),
  message: z.string().min(1).max(4000),
  website: honeypotField,
});

const funderInquiryFormPayloadSchema = z.object({
  organization: z.string().min(1).max(255),
  contactName: z.string().min(1).max(120),
  email: z.email().max(255),
  role: z.string().max(120).optional().or(z.literal("")),
  amountRange: z.enum(["under-25k", "25k-100k", "100k-500k", "500k-plus", "unspecified"]),
  interests: z.string().max(2000).optional().or(z.literal("")),
  message: z.string().min(1).max(4000),
  website: honeypotField,
});

export const FORM_PAYLOAD_SCHEMAS_BY_FORM_TYPE = {
  contact: contactFormPayloadSchema,
  "funder-inquiry": funderInquiryFormPayloadSchema,
};

export type FormType = keyof typeof FORM_PAYLOAD_SCHEMAS_BY_FORM_TYPE;

export const FORM_TYPES = ["contact", "funder-inquiry"] as const satisfies readonly FormType[];
