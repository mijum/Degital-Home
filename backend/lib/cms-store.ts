import type {
  CmsSnapshot,
  Coupon,
  FaqItem,
  Order,
  OrderStatus,
  Product,
  Review,
  SiteSettings,
} from '@/types/store';
import {
  CmsRepositoryError,
  getCmsDataSource,
  getCmsRepository,
  sanitizeSnapshot,
  type CreateOrderOptions,
  type CustomerOrderQuery,
} from './store';

export { CmsRepositoryError, getCmsDataSource, getCmsRepository, sanitizeSnapshot };

export async function readPublicCmsSnapshot(): Promise<{
  data: CmsSnapshot;
  source: 'supabase' | 'local';
}> {
  const repo = getCmsRepository();
  const data = await repo.readPublicSnapshot();
  return { source: repo.source, data };
}

export async function readAdminCmsSnapshot(authToken?: string): Promise<{
  data: CmsSnapshot;
  source: 'supabase' | 'local';
}> {
  const repo = getCmsRepository();
  const data = await repo.readAdminSnapshot({ authToken });
  return { source: repo.source, data };
}

export async function upsertProductRecord(
  product: Product,
  authToken?: string
): Promise<Product> {
  return getCmsRepository().upsertProduct(product, { authToken });
}

export async function deleteProductRecord(
  id: string,
  authToken?: string
): Promise<void> {
  return getCmsRepository().deleteProduct(id, { authToken });
}

export async function updateOrderRecord(
  id: string,
  patch: { status?: OrderStatus; admin_note?: string },
  authToken?: string
): Promise<Order | null> {
  return getCmsRepository().updateOrder(id, patch, { authToken });
}

export async function updateOrderStatusRecord(
  id: string,
  status: OrderStatus,
  authToken?: string
): Promise<Order | null> {
  return updateOrderRecord(id, { status }, authToken);
}

export async function bulkUpdateOrdersStatus(
  ids: string[],
  status: OrderStatus,
  authToken?: string
): Promise<number> {
  return getCmsRepository().bulkUpdateOrdersStatus(ids, status, { authToken });
}

export async function bulkUpdateProducts(
  ids: string[],
  action: 'activate' | 'deactivate' | 'delete',
  authToken?: string
): Promise<Product[]> {
  return getCmsRepository().bulkUpdateProducts(ids, action, { authToken });
}

export async function reorderProducts(
  orderedIds: string[],
  authToken?: string
): Promise<Product[]> {
  return getCmsRepository().reorderProducts(orderedIds, { authToken });
}

export async function findActiveCouponByCode(
  rawCode: unknown
): Promise<Coupon | null> {
  return getCmsRepository().findActiveCouponByCode(rawCode);
}

export async function computeVerifiedCouponDiscountBdt(
  rawCode: unknown,
  subtotalBdt: number
): Promise<number> {
  return getCmsRepository().computeVerifiedCouponDiscountBdt(
    rawCode,
    subtotalBdt
  );
}

export async function upsertCouponRecord(
  coupon: Coupon,
  authToken?: string
): Promise<Coupon> {
  return getCmsRepository().upsertCoupon(coupon, { authToken });
}

export async function deleteCouponRecord(
  id: string,
  authToken?: string
): Promise<void> {
  return getCmsRepository().deleteCoupon(id, { authToken });
}

export async function restoreCmsSnapshot(
  rawSnapshot: Partial<CmsSnapshot>,
  authToken?: string
): Promise<CmsSnapshot> {
  return getCmsRepository().restoreSnapshot(rawSnapshot, { authToken });
}

export async function resetCmsSnapshot(
  authToken?: string
): Promise<CmsSnapshot> {
  return getCmsRepository().resetSnapshot({ authToken });
}

export async function listCustomerOrdersRecord(
  query: CustomerOrderQuery
): Promise<Order[]> {
  return getCmsRepository().listCustomerOrders(query);
}

/** Account deletion: orders stay for the books, without the customer's personal details. */
export async function clearCustomerFromOrdersRecord(customerId: string): Promise<void> {
  await getCmsRepository().clearCustomerFromOrders(customerId);
}

export async function getCustomerOrderByIdRecord(
  orderId: string,
  query: CustomerOrderQuery
): Promise<Order | null> {
  return getCmsRepository().getCustomerOrderById(orderId, query);
}

export async function readCustomerOrdersByEmail(
  email: string,
  customerId = ''
): Promise<Order[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail && !customerId.trim()) return [];
  return getCmsRepository().listCustomerOrders({
    customerId: customerId.trim(),
    customerEmail: cleanEmail,
  });
}

export async function createOrderRecord(
  order: Order,
  options?: CreateOrderOptions
): Promise<Order> {
  return getCmsRepository().createOrder(order, options);
}

export async function upsertReviewRecord(
  review: Review,
  authToken?: string
): Promise<Review> {
  return getCmsRepository().upsertReview(review, { authToken });
}

export async function deleteReviewRecord(
  id: string,
  authToken?: string
): Promise<void> {
  return getCmsRepository().deleteReview(id, { authToken });
}

export async function upsertFaqRecord(
  faq: FaqItem,
  authToken?: string
): Promise<FaqItem> {
  return getCmsRepository().upsertFaq(faq, { authToken });
}

export async function deleteFaqRecord(
  id: string,
  authToken?: string
): Promise<void> {
  return getCmsRepository().deleteFaq(id, { authToken });
}

export async function saveSiteSettingsRecord(
  settings: SiteSettings,
  authToken?: string
): Promise<SiteSettings> {
  return getCmsRepository().saveSiteSettings(settings, { authToken });
}
