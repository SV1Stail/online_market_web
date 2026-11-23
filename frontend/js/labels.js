export const AVAILABILITY_LABEL = {
  PRODUCT_AVAILABILITY_AVAILABLE: "В наличии",
  PRODUCT_AVAILABILITY_OUT_OF_STOCK: "Нет в наличии",
  PRODUCT_AVAILABILITY_ARCHIVED: "В архиве",
};

export const CART_STATUS_LABEL = {
  CART_STATUS_OPEN: "Открыта",
  CART_STATUS_CHECKED_OUT: "Уже оформлена",
  CART_STATUS_EXPIRED: "Истекла",
};

export const ORDER_STATUS_LABEL = {
  ORDER_STATUS_NEW: "Новый",
  ORDER_STATUS_CONFIRMED: "Подтверждён",
  ORDER_STATUS_ASSEMBLING: "Собирается",
  ORDER_STATUS_READY: "Готов к выдаче",
  ORDER_STATUS_IN_DELIVERY: "В доставке",
  ORDER_STATUS_COMPLETED: "Завершён",
  ORDER_STATUS_CANCELLED: "Отменён",
};

export const NEXT_ORDER_STATUS = {
  ORDER_STATUS_NEW: ["ORDER_STATUS_CONFIRMED", "ORDER_STATUS_CANCELLED"],
  ORDER_STATUS_CONFIRMED: ["ORDER_STATUS_ASSEMBLING", "ORDER_STATUS_CANCELLED"],
  ORDER_STATUS_ASSEMBLING: ["ORDER_STATUS_READY", "ORDER_STATUS_CANCELLED"],
  ORDER_STATUS_READY: ["ORDER_STATUS_IN_DELIVERY", "ORDER_STATUS_COMPLETED", "ORDER_STATUS_CANCELLED"],
  ORDER_STATUS_IN_DELIVERY: ["ORDER_STATUS_COMPLETED"],
};

export const DELIVERY_LABEL = {
  DELIVERY_METHOD_PICKUP: "Самовывоз",
  DELIVERY_METHOD_COURIER: "Доставка курьером",
};

export const ROLE_LABEL = {
  ADMIN_ROLE_ADMIN: "Администратор",
  ADMIN_ROLE_MANAGER: "Менеджер",
};

export const EVENT_LABEL = {
  ORDER_EVENT_TYPE_CREATED: "Заказ создан",
  ORDER_EVENT_TYPE_DETAILS_CHANGED: "Изменены данные",
  ORDER_EVENT_TYPE_ITEM_ADDED: "Добавлена позиция",
  ORDER_EVENT_TYPE_ITEM_CHANGED: "Изменена позиция",
  ORDER_EVENT_TYPE_ITEM_REMOVED: "Удалена позиция",
  ORDER_EVENT_TYPE_STATUS_CHANGED: "Изменён статус",
};

export function labelOf(map, value) {
  return map[value] || "Неизвестно";
}

export function isTerminalStatus(status) {
  return status === "ORDER_STATUS_COMPLETED" || status === "ORDER_STATUS_CANCELLED";
}
