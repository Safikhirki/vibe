import { z } from "zod";
import { validatePasswordStrength } from "./auth.js";

function formatZodIssue(error) {
  const issue = error?.issues?.[0];
  if (!issue) return "Invalid request data.";

  if (issue.code === "unrecognized_keys" && Array.isArray(issue.keys)) {
    return `Unknown field(s) not allowed: ${issue.keys.join(", ")}.`;
  }

  const field =
    Array.isArray(issue.path) && issue.path.length > 0
      ? String(issue.path.join("."))
      : "";

  if (issue.message && !issue.message.startsWith("Invalid input")) {
    return field && !issue.message.toLowerCase().includes(field.toLowerCase())
      ? `${field}: ${issue.message}`
      : issue.message;
  }

  return field ? `Invalid value for "${field}".` : "Invalid request payload.";
}

export function validate(schemas = {}) {
  return (req, res, next) => {
    const validated = {};

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params || {});
      if (!parsed.success) {
        return res.status(400).json({ error: formatZodIssue(parsed.error) });
      }
      validated.params = parsed.data;
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query || {});
      if (!parsed.success) {
        return res.status(400).json({ error: formatZodIssue(parsed.error) });
      }
      validated.query = parsed.data;
    }

    if (schemas.body) {
      const rawBody =
        req.body !== undefined && req.body !== null ? req.body : {};
      if (typeof rawBody !== "object" || Array.isArray(rawBody)) {
        return res.status(400).json({ error: "Request body must be a JSON object." });
      }
      const parsed = schemas.body.safeParse(rawBody);
      if (!parsed.success) {
        return res.status(400).json({ error: formatZodIssue(parsed.error) });
      }
      validated.body = parsed.data;
      req.body = parsed.data;
    }

    req.validated = validated;
    next();
  };
}

export const emptyQuerySchema = z.object({}).strict();

export const idParamSchema = z
  .object({
    id: z.coerce
      .number({ message: "Invalid numeric ID." })
      .int("ID must be an integer.")
      .positive("ID must be a positive integer."),
  })
  .strict();

// ================= AUTH SCHEMAS =================
export const registerBodySchema = z
  .object({
    name: z
      .string({ message: "Full name is required." })
      .trim()
      .min(1, "Please enter a valid full name.")
      .max(100, "Name cannot exceed 100 characters."),
    email: z
      .string({ message: "Email address is required." })
      .trim()
      .toLowerCase()
      .max(254, "Email address is too long.")
      .email("Please enter a valid email address."),
    password: z
      .string({ message: "Password is required." })
      .min(10, "Password must be at least 10 characters long.")
      .max(128, "Password cannot exceed 128 characters."),
    phone: z
      .string()
      .trim()
      .max(30, "Phone number cannot exceed 30 characters.")
      .optional()
      .default(""),
    city: z
      .string()
      .trim()
      .max(80, "City cannot exceed 80 characters.")
      .optional()
      .default(""),
    address: z
      .string()
      .trim()
      .max(300, "Address cannot exceed 300 characters.")
      .refine((v) => !v || /[a-z]/i.test(v), {
        message: "Address must include area or street words, not only numbers.",
      })
      .refine((v) => !v || !/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(v), {
        message: "Please do not put an email address in the address field.",
      })
      .optional()
      .default(""),
  })
  .strict()
  .superRefine((val, ctx) => {
    const check = validatePasswordStrength(val.password, val.email);
    if (!check.ok) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: check.error,
      });
    }
  });

export const loginBodySchema = z
  .object({
    email: z
      .string({ message: "Email and password are required." })
      .trim()
      .toLowerCase()
      .min(1, "Email and password are required.")
      .max(254, "Invalid email or password.")
      .email("Please enter a valid email address."),
    password: z
      .string({ message: "Email and password are required." })
      .min(1, "Email and password are required.")
      .max(128, "Invalid email or password."),
  })
  .strict();

export const updateProfileBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name cannot be empty.")
      .max(100, "Name cannot exceed 100 characters.")
      .optional(),
    phone: z
      .string()
      .trim()
      .max(30, "Phone number cannot exceed 30 characters.")
      .optional(),
    city: z
      .string()
      .trim()
      .max(80, "City cannot exceed 80 characters.")
      .optional(),
    address: z
      .string()
      .trim()
      .max(300, "Address cannot exceed 300 characters.")
      .refine((v) => !v || /[a-z]/i.test(v), {
        message: "Address must include area or street words, not only numbers.",
      })
      .refine((v) => !v || !/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(v), {
        message: "Please do not put an email address in the address field.",
      })
      .optional(),
  })
  .strict();

// ================= CATALOG & REVIEW SCHEMAS =================
export const productsQuerySchema = z
  .object({
    category: z.string().trim().max(80, "Category filter is too long.").optional(),
    search: z.string().trim().max(120, "Search query is too long.").optional(),
    sort: z.enum(["featured", "low", "high", "rating", ""]).optional(),
    featured: z.enum(["0", "1", ""]).optional(),
    page: z.coerce.number().int().min(1).max(10000).optional(),
    limit: z.coerce.number().int().min(1).max(48).optional(),
  })
  .strict();

export const wishlistProductParamSchema = z
  .object({ productId: z.coerce.number().int().positive().max(2147483647) })
  .strict();

export const wishlistMergeBodySchema = z
  .object({
    product_ids: z
      .array(z.number().int().positive().max(2147483647))
      .max(200, "Too many wishlist items."),
  })
  .strict();

export const adminReviewsQuerySchema = z
  .object({
    status: z.enum(["pending", "approved", "hidden", ""]).optional(),
  })
  .strict();

export const moderateReviewBodySchema = z
  .object({ status: z.enum(["pending", "approved", "hidden"]) })
  .strict();

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(16, "Idempotency key is too short.")
  .max(128, "Idempotency key is too long.")
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid idempotency key.");

export const createReviewBodySchema = z
  .object({
    rating: z
      .number({ message: "Rating must be a number between 1 and 5." })
      .int("Rating must be a whole number.")
      .min(1, "Rating must be at least 1.")
      .max(5, "Rating cannot exceed 5."),
    title: z
      .string()
      .trim()
      .max(120, "Review title cannot exceed 120 characters.")
      .optional()
      .default(""),
    comment: z
      .string({ message: "Please enter your review comment." })
      .trim()
      .min(2, "Please enter a review comment.")
      .max(1000, "Review comment cannot exceed 1000 characters."),
  })
  .strict();

export const reviewVoteBodySchema = z
  .object({
    vote: z.union([z.literal(1), z.literal(-1)]).optional().default(1),
  })
  .strict();

export const reviewReportBodySchema = z
  .object({
    reason: z
      .string({ message: "Please provide a reason for reporting this review." })
      .trim()
      .min(3, "Please provide a short reason (at least 3 characters).")
      .max(300, "Reason cannot exceed 300 characters."),
  })
  .strict();

// ================= PROMO & NEWSLETTER SCHEMAS =================
const promoValidateItemSchema = z
  .object({
    id: z.number().int().positive().optional(),
    product_id: z.number().int().positive().optional(),
    qty: z.number().int().min(1).max(99).optional(),
    quantity: z.number().int().min(1).max(99).optional(),
  })
  .strict()
  .refine((v) => v.id !== undefined || v.product_id !== undefined, {
    message: "Each item must include a product id.",
  });

export const validatePromoBodySchema = z
  .object({
    code: z
      .string({ message: "Please enter a promo code." })
      .trim()
      .min(1, "Please enter a promo code.")
      .max(32, "Promo code cannot exceed 32 characters.")
      .transform((s) => s.toUpperCase()),
    subtotal: z
      .number({ message: "Subtotal must be an integer." })
      .int("Subtotal must be a whole PKR integer.")
      .min(0, "Subtotal cannot be negative.")
      .max(100_000_000, "Subtotal exceeds allowed limit."),
    items: z.array(promoValidateItemSchema).max(50).optional(),
  })
  .strict();

export const newsletterBodySchema = z
  .object({
    email: z
      .string({ message: "Please provide a valid email address." })
      .trim()
      .toLowerCase()
      .max(254, "Email address is too long.")
      .email("Please provide a valid email address."),
  })
  .strict();

// ================= ORDER & TRACKING SCHEMAS =================
const orderItemSchema = z
  .object({
    id: z.number().int().positive("Invalid product ID.").optional(),
    product_id: z.number().int().positive("Invalid product ID.").optional(),
    variant_id: z.number().int().positive("Invalid variant ID.").nullable().optional(),
    qty: z
      .number()
      .int("Quantity must be an integer.")
      .min(1, "Quantity must be at least 1.")
      .max(99, "Quantity cannot exceed 99 per item.")
      .optional(),
    quantity: z
      .number()
      .int("Quantity must be an integer.")
      .min(1, "Quantity must be at least 1.")
      .max(99, "Quantity cannot exceed 99 per item.")
      .optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.id === undefined && val.product_id === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Each cart item must include a positive integer product ID.",
      });
    }
    if (val.qty === undefined && val.quantity === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Each cart item must include a positive integer quantity.",
      });
    }
  });

export const createOrderBodySchema = z
  .object({
    first_name: z
      .string({ message: "First name is required." })
      .trim()
      .min(1, "First name is required.")
      .max(80, "First name cannot exceed 80 characters."),
    last_name: z
      .string({ message: "Last name is required." })
      .trim()
      .min(1, "Last name is required.")
      .max(80, "Last name cannot exceed 80 characters."),
    email: z
      .string({ message: "Email address is required." })
      .trim()
      .toLowerCase()
      .max(254, "Email address is too long.")
      .email("Please enter a valid email address."),
    phone: z
      .string({ message: "Phone number is required." })
      .trim()
      .min(7, "Please enter a valid phone number.")
      .max(30, "Phone number cannot exceed 30 characters."),
    street_address: z
      .string({ message: "Street address is required." })
      .trim()
      .min(6, "Please enter a complete delivery address (at least 6 characters).")
      .max(300, "Street address cannot exceed 300 characters.")
      .refine((v) => /[a-z]/i.test(v), {
        message: "Delivery address must include area or street words, not only numbers.",
      })
      .refine((v) => !/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(v), {
        message: "Please do not put an email address in the delivery address field.",
      }),
    city: z
      .string({ message: "City is required." })
      .trim()
      .min(2, "Please enter a valid city.")
      .max(80, "City cannot exceed 80 characters."),
    postal_code: z
      .string()
      .trim()
      .max(20, "Postal code cannot exceed 20 characters.")
      .optional()
      .default(""),
    notes: z
      .string()
      .trim()
      .max(500, "Delivery notes cannot exceed 500 characters.")
      .optional()
      .default(""),
    payment_method: z
      .enum(["cod", "bank", "jazzcash", "easypaisa", "safepay"], {
        message: "Unsupported payment method.",
      })
      .optional()
      .default("cod"),
    saved_card_id: z.coerce.number().int().positive().optional().nullable(),
    cod_verification_token: z
      .string()
      .trim()
      .max(128, "Invalid COD verification token.")
      .optional()
      .default(""),
    payment_reference: z
      .string()
      .trim()
      .max(100, "Payment reference cannot exceed 100 characters.")
      .optional()
      .default(""),
    promo_code: z
      .string()
      .trim()
      .max(32, "Promo code cannot exceed 32 characters.")
      .optional()
      .default(""),
    items: z
      .array(orderItemSchema)
      .min(1, "Your shopping bag is empty.")
      .max(50, "Cannot order more than 50 distinct items at once."),
    bucket_ids: z
      .array(z.number().int().positive("Invalid bucket ID."))
      .max(20, "Cannot apply more than 20 buckets at once.")
      .optional()
      .default([]),
  })
  .strict();

export const trackOrderParamsSchema = z
  .object({
    orderNumber: z
      .string()
      .trim()
      .min(3, "Invalid order number.")
      .max(40, "Order number is too long.")
      .regex(/^[A-Za-z0-9-]+$/, "Invalid order number format.")
      .transform((s) => s.toUpperCase()),
  })
  .strict();

export const trackOrderQuerySchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254, "Email address is too long.")
      .email("Please enter a valid email address.")
      .optional(),
    phone: z
      .string()
      .trim()
      .min(7, "Please enter a valid phone number.")
      .max(30, "Phone number is too long.")
      .optional(),
  })
  .strict()
  .refine((q) => Boolean(q.email || q.phone), {
    message:
      "Please provide the email address or phone number used at checkout.",
  });

// ================= ADMIN SCHEMAS =================
const booleanOrBitSchema = z
  .union([z.boolean(), z.literal(0), z.literal(1)])
  .transform((v) => Boolean(v));

const imageUrlSchema = z
  .string()
  .trim()
  .max(500, "Image URL cannot exceed 500 characters.")
  .refine(
    (v) => !v || /^https?:\/\/\S+$/i.test(v) || /^\/uploads\/[A-Za-z0-9._-]+$/.test(v),
    "Image URL must be a valid http(s) URL or uploaded image path."
  );

const productImageInputSchema = z
  .object({
    url: imageUrlSchema.refine((v) => Boolean(v), "Image URL is required."),
    storage_key: z.string().trim().max(255).optional().default(""),
    alt_text: z.string().trim().max(160).optional().default(""),
  })
  .strict();

export const createProductBodySchema = z
  .object({
    name: z
      .string({ message: "Product name is required." })
      .trim()
      .min(1, "Product name is required.")
      .max(160, "Product name cannot exceed 160 characters."),
    sku: z
      .string()
      .trim()
      .max(40, "SKU cannot exceed 40 characters.")
      .regex(
        /^[A-Za-z0-9_-]*$/,
        "SKU may only contain letters, numbers, hyphens, and underscores."
      )
      .optional()
      .default(""),
    category: z
      .string()
      .trim()
      .min(1, "Category cannot be empty.")
      .max(80, "Category name cannot exceed 80 characters.")
      .optional()
      .default("Home Decor"),
    description: z
      .string()
      .trim()
      .max(15000, "Description cannot exceed 15000 characters.")
      .optional()
      .default(""),
    price: z
      .number({ message: "Price must be a whole PKR integer." })
      .int("Price must be a whole PKR integer.")
      .min(1, "Price must be at least Rs. 1.")
      .max(10_000_000, "Price cannot exceed Rs. 10,000,000."),
    was: z
      .number({ message: "Compare-at price must be a whole PKR integer." })
      .int("Compare-at price must be a whole PKR integer.")
      .min(0, "Compare-at price cannot be negative.")
      .max(10_000_000, "Compare-at price cannot exceed Rs. 10,000,000.")
      .optional(),
    stock: z
      .number({ message: "Stock must be an integer." })
      .int("Stock must be an integer.")
      .min(0, "Stock cannot be negative.")
      .max(100_000, "Stock cannot exceed 100,000.")
      .optional()
      .default(10),
    emoji: z
      .string()
      .trim()
      .max(16, "Emoji cannot exceed 16 characters.")
      .optional()
      .default("✨"),
    image_url: imageUrlSchema.optional().default(""),
    images: z.array(productImageInputSchema).max(10).optional(),
    weight_grams: z.number().int().min(0).max(500_000).optional().default(500),
    tag: z
      .string()
      .trim()
      .max(32, "Badge tag cannot exceed 32 characters.")
      .optional()
      .default("NEW DROP"),
    color: z
      .string()
      .trim()
      .max(40, "Color class cannot exceed 40 characters.")
      .optional()
      .default("bg-[#F1E7FF]"),
    featured: booleanOrBitSchema.optional().default(false),
    active: booleanOrBitSchema.optional().default(true),
    meta_title: z.string().trim().max(160, "Meta title cannot exceed 160 characters.").optional().default(""),
    meta_description: z.string().trim().max(320, "Meta description cannot exceed 320 characters.").optional().default(""),
    meta_keywords: z.string().trim().max(400, "Meta keywords cannot exceed 400 characters.").optional().default(""),
  })
  .strict();

export const updateProductBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Product name cannot be empty.")
      .max(160, "Product name cannot exceed 160 characters.")
      .optional(),
    sku: z
      .string()
      .trim()
      .min(1, "SKU cannot be empty.")
      .max(40, "SKU cannot exceed 40 characters.")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "SKU may only contain letters, numbers, hyphens, and underscores."
      )
      .optional(),
    category: z
      .string()
      .trim()
      .min(1, "Category cannot be empty.")
      .max(80, "Category name cannot exceed 80 characters.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(15000, "Description cannot exceed 15000 characters.")
      .optional(),
    price: z
      .number({ message: "Price must be a whole PKR integer." })
      .int("Price must be a whole PKR integer.")
      .min(1, "Price must be at least Rs. 1.")
      .max(10_000_000, "Price cannot exceed Rs. 10,000,000.")
      .optional(),
    was: z
      .number({ message: "Compare-at price must be a whole PKR integer." })
      .int("Compare-at price must be a whole PKR integer.")
      .min(0, "Compare-at price cannot be negative.")
      .max(10_000_000, "Compare-at price cannot exceed Rs. 10,000,000.")
      .optional(),
    stock: z
      .number({ message: "Stock must be an integer." })
      .int("Stock must be an integer.")
      .min(0, "Stock cannot be negative.")
      .max(100_000, "Stock cannot exceed 100,000.")
      .optional(),
    emoji: z
      .string()
      .trim()
      .max(16, "Emoji cannot exceed 16 characters.")
      .optional(),
    image_url: imageUrlSchema.optional(),
    images: z.array(productImageInputSchema).max(10).optional(),
    weight_grams: z.number().int().min(0).max(500_000).optional(),
    tag: z
      .string()
      .trim()
      .max(32, "Badge tag cannot exceed 32 characters.")
      .optional(),
    color: z
      .string()
      .trim()
      .max(40, "Color class cannot exceed 40 characters.")
      .optional(),
    featured: booleanOrBitSchema.optional(),
    active: booleanOrBitSchema.optional(),
    meta_title: z.string().trim().max(160, "Meta title cannot exceed 160 characters.").optional(),
    meta_description: z.string().trim().max(320, "Meta description cannot exceed 320 characters.").optional(),
    meta_keywords: z.string().trim().max(400, "Meta keywords cannot exceed 400 characters.").optional(),
  })
  .strict();

export const updateStockBodySchema = z
  .object({
    stock: z
      .number({ message: "Stock must be an integer." })
      .int("Stock must be an integer.")
      .min(0, "Stock cannot be negative.")
      .max(100_000, "Stock cannot exceed 100,000.")
      .optional(),
    delta: z
      .number({ message: "Stock delta must be an integer." })
      .int("Stock delta must be an integer.")
      .min(-10_000, "Stock delta is out of range.")
      .max(10_000, "Stock delta is out of range.")
      .optional(),
  })
  .strict()
  .refine((b) => (b.stock !== undefined) !== (b.delta !== undefined), {
    message: "Provide either exact stock or delta (not both).",
  });

export const adminOrdersQuerySchema = z
  .object({
    status: z
      .enum([
        "all",
        "pending",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
        "",
      ])
      .optional(),
    search: z.string().trim().max(120, "Search query is too long.").optional(),
  })
  .strict();

export const updateOrderBodySchema = z
  .object({
    status: z
      .enum([
        "pending",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
      ])
      .optional(),
    payment_status: z
      .enum(["pending", "paid", "failed", "refunded"])
      .optional(),
    courier_name: z.string().trim().max(80).optional(),
    tracking_number: z.string().trim().max(120).optional(),
    tracking_url: z.string().trim().max(500).optional(),
    status_note: z.string().trim().max(300).optional(),
  })
  .strict()
  .refine(
    (b) =>
      b.status !== undefined ||
      b.payment_status !== undefined ||
      b.courier_name !== undefined ||
      b.tracking_number !== undefined ||
      b.tracking_url !== undefined ||
      b.status_note !== undefined,
    {
      message: "Provide status, payment_status, or courier details to update.",
    }
  );

const optionalIsoDateSchema = z
  .string()
  .trim()
  .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Invalid date/time.")
  .transform((v) => (v ? new Date(v).toISOString() : null))
  .nullable()
  .optional();

export const createPromoBodySchema = z
  .object({
    code: z
      .string({ message: "Promo code is required." })
      .trim()
      .min(2, "Promo code must be at least 2 characters.")
      .max(32, "Promo code cannot exceed 32 characters.")
      .regex(
        /^[A-Za-z0-9_-]+$/,
        "Promo code may only contain letters, numbers, hyphens, and underscores."
      )
      .transform((s) => s.toUpperCase()),
    type: z.enum(["percent", "fixed"], {
      message: "Promo type must be 'percent' or 'fixed'.",
    }),
    value: z
      .number({ message: "Discount value must be an integer." })
      .int("Discount value must be an integer.")
      .min(1, "Discount value must be at least 1.")
      .max(1_000_000, "Discount value exceeds allowed limit."),
    min_order: z
      .number({ message: "Minimum order must be an integer." })
      .int("Minimum order must be an integer.")
      .min(0, "Minimum order cannot be negative.")
      .max(10_000_000, "Minimum order exceeds allowed limit.")
      .optional()
      .default(0),
    max_discount_amount: z
      .number({ message: "Max discount must be an integer." })
      .int()
      .min(1)
      .max(10_000_000)
      .nullable()
      .optional(),
    starts_at: optionalIsoDateSchema,
    expires_at: optionalIsoDateSchema,
    first_order_only: booleanOrBitSchema.optional().default(false),
    free_shipping: booleanOrBitSchema.optional().default(false),
    description: z.string().trim().max(240).optional().default(""),
    category_ids: z.array(z.number().int().positive()).max(100).optional().default([]),
    product_ids: z.array(z.number().int().positive()).max(500).optional().default([]),
    usage_limit: z
      .number({ message: "Usage limit must be an integer." })
      .int()
      .min(1)
      .max(10_000_000)
      .nullable()
      .optional(),
    per_user_limit: z
      .number({ message: "Per-user limit must be an integer." })
      .int()
      .min(1)
      .max(1000)
      .optional()
      .default(1),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.type === "percent" && val.value > 90) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "Percent discount cannot exceed 90%.",
      });
    }
    if (
      val.starts_at &&
      val.expires_at &&
      new Date(val.expires_at).getTime() <= new Date(val.starts_at).getTime()
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["expires_at"],
        message: "Expiry date must be after start date.",
      });
    }
  });

export const updatePromoBodySchema = z
  .object({
    active: booleanOrBitSchema.optional(),
    max_discount_amount: z.number().int().min(1).max(10_000_000).nullable().optional(),
    starts_at: optionalIsoDateSchema,
    expires_at: optionalIsoDateSchema,
    first_order_only: booleanOrBitSchema.optional(),
    free_shipping: booleanOrBitSchema.optional(),
    description: z.string().trim().max(240).optional(),
    category_ids: z.array(z.number().int().positive()).max(100).optional(),
    product_ids: z.array(z.number().int().positive()).max(500).optional(),
  })
  .strict();

// ================= PHASE 2: SESSIONS, EMAIL VERIFICATION, PASSWORD RESET, 2FA, AUDIT LOGS =================
export const emptyBodySchema = z.object({}).strict();

export const verifyEmailBodySchema = z
  .object({
    token: z
      .string({ message: "Verification token is required." })
      .trim()
      .min(16, "Invalid verification token.")
      .max(200, "Invalid verification token."),
  })
  .strict();

export const forgotPasswordBodySchema = z
  .object({
    email: z
      .string({ message: "Email address is required." })
      .trim()
      .toLowerCase()
      .max(254, "Email address is too long.")
      .email("Please enter a valid email address."),
  })
  .strict();

export const resetPasswordBodySchema = z
  .object({
    token: z
      .string({ message: "Password reset token is required." })
      .trim()
      .min(16, "Invalid or expired reset token.")
      .max(200, "Invalid reset token."),
    password: z
      .string({ message: "New password is required." })
      .min(10, "Password must be at least 10 characters long.")
      .max(128, "Password cannot exceed 128 characters."),
  })
  .strict()
  .superRefine((val, ctx) => {
    const check = validatePasswordStrength(val.password);
    if (!check.ok) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: check.error,
      });
    }
  });

export const twoFactorLoginVerifyBodySchema = z
  .object({
    challengeToken: z
      .string({ message: "2FA challenge token is required." })
      .trim()
      .min(20, "Invalid 2FA session.")
      .max(1000, "Invalid 2FA session."),
    code: z
      .string({ message: "2FA code is required." })
      .trim()
      .min(6, "Enter your 6-digit authenticator code or backup code.")
      .max(20, "Invalid 2FA code."),
  })
  .strict();

export const twoFactorBootstrapInitBodySchema = z
  .object({
    setupToken: z
      .string({ message: "2FA setup token is required." })
      .trim()
      .min(20, "Invalid 2FA setup token.")
      .max(1000, "Invalid 2FA setup token."),
  })
  .strict();

export const twoFactorBootstrapConfirmBodySchema = z
  .object({
    setupToken: z
      .string({ message: "2FA setup token is required." })
      .trim()
      .min(20, "Invalid 2FA setup token.")
      .max(1000, "Invalid 2FA setup token."),
    code: z
      .string({ message: "6-digit authenticator code is required." })
      .trim()
      .regex(/^\d{6}$/, "Please enter the 6-digit code from your authenticator app."),
  })
  .strict();

export const twoFactorEnableBodySchema = z
  .object({
    code: z
      .string({ message: "6-digit authenticator code is required." })
      .trim()
      .regex(/^\d{6}$/, "Please enter the 6-digit code from your authenticator app."),
  })
  .strict();

export const twoFactorDisableBodySchema = z
  .object({
    password: z
      .string({ message: "Current password is required." })
      .min(1, "Current password is required.")
      .max(128, "Invalid password."),
    code: z
      .string({ message: "2FA code is required." })
      .trim()
      .min(6, "Enter your 6-digit authenticator code or backup code.")
      .max(20, "Invalid 2FA code."),
  })
  .strict();

export const adminAuditLogsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
    entity_type: z
      .enum([
        "all",
        "product",
        "product_variant",
        "order",
        "promo",
        "account",
        "shipping",
        "bucket",
        "notification",
        "review",
        "integration",
        "",
      ])
      .optional(),
    action: z.string().trim().max(64).optional(),
  })
  .strict();

export const codRequestOtpSchema = z
  .object({
    phone: z
      .string({ message: "Phone number is required." })
      .trim()
      .min(7, "Please enter a valid Pakistani phone number.")
      .max(25, "Phone number is too long."),
  })
  .strict();

export const codVerifyOtpSchema = z
  .object({
    phone: z
      .string({ message: "Phone number is required." })
      .trim()
      .min(7, "Please enter a valid phone number.")
      .max(25, "Phone number is too long."),
    otp: z
      .string({ message: "Verification code is required." })
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit verification code."),
  })
  .strict();

export const paymentSessionBodySchema = z
  .object({
    order_number: z
      .string({ message: "Order number is required." })
      .trim()
      .min(3)
      .max(40)
      .transform((s) => s.toUpperCase()),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z.string().trim().max(25).optional(),
  })
  .strict();

export const cancelOrderBodySchema = z
  .object({
    reason: z.string().trim().max(500).optional().default("Cancelled by customer"),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z.string().trim().max(25).optional(),
  })
  .strict();

export const orderRequestBodySchema = z
  .object({
    request_type: z.enum(["cancel", "refund"], {
      message: "Request type must be 'cancel' or 'refund'.",
    }),
    reason: z
      .string({ message: "Please provide a reason." })
      .trim()
      .min(5, "Please explain your reason (at least 5 characters).")
      .max(500, "Reason cannot exceed 500 characters."),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z.string().trim().max(25).optional(),
  })
  .strict();

export const adminOrderRequestUpdateSchema = z
  .object({
    status: z.enum(["approved", "rejected", "processed"], {
      message: "Status must be approved, rejected, or processed.",
    }),
    admin_note: z.string().trim().max(500).optional().default(""),
    refund_amount: z.number().int().min(0).max(50_000_000).optional(),
    restore_stock: z.boolean().optional().default(true),
  })
  .strict();

export const shippingQuoteQuerySchema = z
  .object({
    city: z.string().trim().max(80).optional().default(""),
    weightGrams: z.coerce.number().int().min(0).max(500_000).optional().default(0),
    subtotal: z.coerce.number().int().min(0).max(100_000_000).optional().default(0),
  })
  .strict();

export const invoiceQuerySchema = z
  .object({
    email: z.string().trim().toLowerCase().max(254).email().optional(),
    phone: z.string().trim().max(25).optional(),
  })
  .strict();

export const productVariantCreateSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(1, "Variant SKU is required.")
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid SKU format.")
      .transform((s) => s.toUpperCase()),
    size: z.string().trim().max(40).optional().default(""),
    color: z.string().trim().max(40).optional().default(""),
    price: z.number().int().min(1).max(10_000_000),
    stock: z.number().int().min(0).max(100_000).optional().default(0),
    active: booleanOrBitSchema.optional().default(true),
  })
  .strict()
  .refine((b) => Boolean(b.size || b.color), {
    message: "Provide at least a size or color for the variant.",
  });

export const productVariantUpdateSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/)
      .transform((s) => s.toUpperCase())
      .optional(),
    size: z.string().trim().max(40).optional(),
    color: z.string().trim().max(40).optional(),
    price: z.number().int().min(1).max(10_000_000).optional(),
    stock: z.number().int().min(0).max(100_000).optional(),
    active: booleanOrBitSchema.optional(),
  })
  .strict();

export const backInStockBodySchema = z
  .object({
    email: z.string().trim().toLowerCase().max(254).email("Please enter a valid email."),
    variant_id: z.number().int().positive().nullable().optional(),
  })
  .strict();

export const adminShippingRateCreateSchema = z
  .object({
    city: z.string().trim().min(1).max(80),
    min_weight_grams: z.number().int().min(0).max(500_000).optional().default(0),
    max_weight_grams: z.number().int().min(0).max(500_000).optional().default(100_000),
    base_fee: z.number().int().min(0).max(100_000),
    free_above_amount: z.number().int().min(0).max(10_000_000).nullable().optional(),
    estimated_days: z.string().trim().min(1).max(80).optional().default("2-4 business days"),
    active: z.boolean().optional().default(true),
  })
  .strict()
  .refine((b) => b.max_weight_grams >= b.min_weight_grams, {
    message: "max_weight_grams must be >= min_weight_grams.",
  });

export const adminShippingRateUpdateSchema = z
  .object({
    city: z.string().trim().min(1).max(80).optional(),
    min_weight_grams: z.number().int().min(0).max(500_000).optional(),
    max_weight_grams: z.number().int().min(0).max(500_000).optional(),
    base_fee: z.number().int().min(0).max(100_000).optional(),
    free_above_amount: z.number().int().min(0).max(10_000_000).nullable().optional(),
    estimated_days: z.string().trim().min(1).max(80).optional(),
    active: z.boolean().optional(),
  })
  .strict();

