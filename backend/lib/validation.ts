import {
  hasPrototypePollutionKeys,
  isPlainObject,
  recordIdSchema,
  sanitizePlainText,
  stripPrototypePollutionKeys,
  toValidationResult,
  type ValidationResult,
} from './schemas/primitives';
import {
  isSafeHttpsUrl,
  isSafeProductMediaUrl,
  sanitizeHttpsUrl,
} from './schemas/url';
import {
  sanitizePlanVariant,
  sanitizeProduct,
  stripPlanVariant,
  stripProduct,
  validatePlanVariantInput,
  validateProductInput,
  validateProductPatchInput,
} from './schemas/product';
import {
  sanitizeOrder,
  stripOrder,
  validateOrderPatchInput,
  validateOrderStatusInput,
} from './schemas/order';
import { sanitizeCoupon, validateCouponInput } from './schemas/coupon';
import {
  sanitizeSiteSettings,
  stripSiteSettings,
  validateSiteSettingsInput,
} from './schemas/settings';
import {
  sanitizeFaq,
  sanitizeReview,
  stripFaq,
  stripReview,
  validateFaqInput,
  validateReviewInput,
} from './schemas/cms';

export type { ValidationResult };

export {
  isPlainObject,
  hasPrototypePollutionKeys,
  stripPrototypePollutionKeys,
  isSafeHttpsUrl,
  isSafeProductMediaUrl,
  sanitizePlainText,
  sanitizeHttpsUrl,
  validatePlanVariantInput,
  validateProductInput,
  validateProductPatchInput,
  validateOrderStatusInput,
  validateReviewInput,
  validateFaqInput,
  validateSiteSettingsInput,
  sanitizeSiteSettings,
  stripSiteSettings,
  sanitizePlanVariant,
  stripPlanVariant,
  sanitizeProduct,
  stripProduct,
  sanitizeReview,
  stripReview,
  sanitizeFaq,
  stripFaq,
  sanitizeOrder,
  stripOrder,
  validateOrderPatchInput,
  sanitizeCoupon,
  validateCouponInput,
};

export function validateRecordId(id: unknown): ValidationResult<string> {
  return toValidationResult(recordIdSchema.safeParse(id));
}

export async function parseJsonBody(
  request: Request
): Promise<ValidationResult<unknown>> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data: stripPrototypePollutionKeys(data) };
  } catch {
    return { ok: false, error: 'Invalid JSON request body.' };
  }
}

export const validateEntityId = validateRecordId;
export const validateSiteSettingsPayload = validateSiteSettingsInput;
export const validateProductPayload = validateProductInput;
export const validateProductPatchPayload = validateProductPatchInput;
export const validateOrderStatusPayload = validateOrderStatusInput;
export const validateReviewPayload = validateReviewInput;
export const validateFaqPayload = validateFaqInput;
