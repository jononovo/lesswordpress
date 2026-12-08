/** The forms a published site has, by the `formType` each one posts. The builder app lists them too, so this file stays free of zod. */
export const FORM_TYPES = ["contact", "funder-inquiry"] as const;

export type FormType = (typeof FORM_TYPES)[number];
