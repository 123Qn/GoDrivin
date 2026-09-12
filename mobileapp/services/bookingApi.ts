import { API_BASE_URL } from '@/lib/apiconfig';

export type PriceOption = {
  id: number;
  label: string;
  price: string;
};

export type ProductDetail = {
  name: string;
  productCode: string;
  shortDescription: string;
  description: string;
  durationMinutes: number | null;
  itemUrl: string | null;
  address: string;
  priceOptions: PriceOption[];
};

export async function getProductDetail(
  productCode: string
): Promise<ProductDetail> {
  const response = await fetch(
    `${API_BASE_URL}/rezdy-Booking/${productCode}/`
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error ?? `Failed to load product (${response.status})`);
  }

  return response.json();
}