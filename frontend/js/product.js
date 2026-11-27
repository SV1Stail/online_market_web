import { api } from "./api.js";
import { addProduct, itemCount } from "./cart-client.js";
import { el, field } from "./dom.js";
import { AVAILABILITY_LABEL, labelOf } from "./labels.js";
import { mountPage, setCartCount, showProblem } from "./layout.js";
import { minimumSummary, priceLabel } from "./order-limits.js";

const shell = mountPage({ active: "catalog" });
const params = new URLSearchParams(window.location.search);
const productId = params.get("id") || "";

const quantity = el("input", { class: "qty", type: "number", min: "1", max: "10000", value: "1", inputmode: "numeric" });

init();

async function init() {
  if (!/^[0-9a-f-]{36}$/i.test(productId)) {
    shell.main.append(el("div", { class: "empty" }, ["Не указан товар."]));
    return;
  }
  try {
    const [productPayload, categoriesPayload] = await Promise.all([
      api(`/api/v1/products/${productId}`),
      api("/api/v1/categories"),
    ]);
    render(productPayload.product, categoriesPayload.categories || []);
  } catch (error) {
    showProblem(shell, error, "Товар не найден или снят с витрины.");
    shell.main.append(el("div", { class: "empty" }, ["Товар не найден или снят с витрины."]));
  }
}

function render(product, categories) {
  if (!product) return;
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const categoryNames = (product.categoryIds || []).map((id) => names.get(id) || id);
  const available = product.availability === "PRODUCT_AVAILABILITY_AVAILABLE";
  document.title = `${product.name} — Гольфстрим`;
  shell.main.append(
    el("article", { class: "split" }, [
      el("div", { class: "card stack" }, [
        el("a", { href: "index.html" }, ["← В каталог"]),
        el("div", { class: "placeholder" }, [el("img", { src: "assets/logo.jpg", alt: "" })]),
        el("h1", {}, [product.name || "Товар"]),
        el("p", { class: "price" }, [priceLabel(product.price, product.unitOfMeasure)]),
        minimumSummary(product) ? el("p", {}, [minimumSummary(product)]) : null,
        el("p", {}, [labelOf(AVAILABILITY_LABEL, product.availability)]),
        categoryNames.length ? el("p", { class: "muted" }, [categoryNames.join(" · ")]) : null,
        product.description ? el("p", {}, [product.description]) : null,
      ]),
      el("form", { class: "card stack", onSubmit: (event) => submit(event, product.id, available) }, [
        el("h2", {}, ["В корзину"]),
        field("Количество", quantity, "От 1 до 10 000"),
        el("button", { class: "button", type: "submit", disabled: !available }, [available ? "Добавить" : "Нет в наличии"]),
      ]),
    ]),
  );
}

async function submit(event, id, available) {
  event.preventDefault();
  if (!available) return;
  const count = Number(quantity.value);
  if (!Number.isInteger(count) || count < 1 || count > 10000) {
    shell.fail("Количество должно быть от 1 до 10 000.");
    return;
  }
  try {
    const result = await addProduct(id, count);
    shell.notify(result.notice || "Товар добавлен в корзину.");
    setCartCount(itemCount(result.cart));
  } catch (error) {
    showProblem(shell, error, "Этот товар сейчас нельзя положить в корзину.");
  }
}
