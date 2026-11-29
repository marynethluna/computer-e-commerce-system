// Business constants ported from Project A (luntiang-hapag-laravel/app/Http/Controllers/CartController.php)
export const settings = {
  get deliveryFee() { return Number(process.env.DELIVERY_FEE ?? 50); },
  get freeDeliveryKeyword() { return process.env.FREE_DELIVERY_KEYWORD ?? 'Paragon Village'; },
};
