const PHONE_CHARACTERS = /^[0-9 +\-()]+$/;

export const PHONE_INVALID = "В телефоне можно использовать только цифры, пробел и символы + - ( ).";

export function isPhone(value) {
  const phone = String(value || "").trim();
  return phone.length > 0 && phone.length <= 64 && PHONE_CHARACTERS.test(phone) && /[0-9]/.test(phone);
}

export function isPhoneError(error) {
  const message = String(error?.message || "");
  return message.includes("unsupported characters") || message.includes("must contain a digit");
}
