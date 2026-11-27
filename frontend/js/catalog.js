import { api } from "./api.js";
import { addProduct, itemCount } from "./cart-client.js";
import { el } from "./dom.js";
import { AVAILABILITY_LABEL, labelOf } from "./labels.js";
import { mountPage, setCartCount, showProblem } from "./layout.js";
import { minimumSummary, priceLabel } from "./order-limits.js";

const shell = mountPage({ active: "catalog" });
const state = {
  categoryId: "",
  query: "",
  onlyAvailable: false,
  products: [],
  nextPageToken: "",
  categories: [],
};

const searchInput = el("input", { type: "search", name: "query", placeholder: "Название или описание", "aria-label": "Поиск" });
const availableInput = el("input", { type: "checkbox", id: "only-available" });
const categoryNav = el("div", { class: "category-list", role: "list" });
const grid = el("div", { class: "product-grid" });
const more = el("button", { class: "button secondary", type: "button", hidden: true, onClick: () => loadProducts(false) }, ["Показать ещё"]);
const catalogStatus = el("p", { class: "muted" }, ["Загружаем каталог…"]);

shell.main.append(
  el("section", { class: "hero" }, [
    el("div", {}, [
      el("p", { class: "eyebrow" }, ["Якутск"]),
      el("h1", {}, ["Замороженная продукция"]),
      el("p", { class: "lede" }, ["Гольфстрим собирает заказ из того, что сейчас есть в наличии. Заказ привозит курьер."]),
    ]),
    el("img", { class: "hero-logo", src: "assets/logo.jpg", alt: "" }),
  ]),
  el("form", { class: "toolbar", onSubmit: (event) => { event.preventDefault(); state.query = searchInput.value.trim(); loadProducts(true); } }, [
    el("label", { class: "field", style: "flex: 1 1 220px" }, [el("span", { class: "field-label" }, ["Поиск"]), searchInput]),
    el("label", { class: "check" }, [availableInput, "Только в наличии"]),
    el("button", { class: "button", type: "submit" }, ["Найти"]),
  ]),
  el("div", { class: "catalog-layout" }, [
    el("aside", { class: "panel" }, [el("h2", {}, ["Категории"]), categoryNav]),
    el("section", { class: "stack" }, [catalogStatus, grid, more]),
  ]),
);

availableInput.addEventListener("change", () => {
  state.onlyAvailable = availableInput.checked;
  loadProducts(true);
});

init();

async function init() {
  try {
    const payload = await api("/api/v1/categories");
    state.categories = payload.categories || [];
    renderCategories();
    await loadProducts(true);
  } catch (error) {
    catalogStatus.hidden = true;
    showProblem(shell, error);
  }
}

function renderCategories() {
  categoryNav.replaceChildren();
  categoryNav.append(categoryButton("Все товары", "", 0));
  for (const item of flatten(state.categories)) {
    categoryNav.append(categoryButton(item.category.name, item.category.id, item.depth));
  }
}

function categoryButton(name, id, depth) {
  return el("button", {
    type: "button",
    style: `padding-left: ${0.6 + depth * 0.9}rem`,
    "aria-current": state.categoryId === id ? "true" : "false",
    onClick: () => {
      state.categoryId = id;
      renderCategories();
      loadProducts(true);
    },
  }, [name]);
}

async function loadProducts(reset) {
  catalogStatus.hidden = false;
  catalogStatus.textContent = "Загружаем каталог…";
  if (reset) {
    state.products = [];
    state.nextPageToken = "";
    grid.replaceChildren();
  }
  try {
    const payload = await api("/api/v1/products", {
      query: {
        categoryIds: state.categoryId ? [state.categoryId] : undefined,
        query: state.query,
        onlyAvailable: state.onlyAvailable ? "true" : undefined,
        "page.pageSize": 20,
        "page.pageToken": reset ? undefined : state.nextPageToken,
      },
    });
    state.products = reset ? payload.products || [] : state.products.concat(payload.products || []);
    state.nextPageToken = payload.page?.nextPageToken || "";
    renderProducts();
  } catch (error) {
    catalogStatus.hidden = true;
    showProblem(shell, error);
  }
}

function renderProducts() {
  catalogStatus.hidden = true;
  grid.replaceChildren(...state.products.map(productCard));
  if (!state.products.length) {
    grid.append(el("div", { class: "empty" }, ["В этой выборке пока нет товаров."]));
  }
  more.hidden = !state.nextPageToken;
}

function productCard(product) {
  const available = product.availability === "PRODUCT_AVAILABILITY_AVAILABLE";
  return el("article", { class: "card product-card" }, [
    el("a", { class: "cover-link", href: `product.html?id=${encodeURIComponent(product.id)}` }, [
      el("div", { class: "placeholder" }, [el("img", { src: "assets/logo.jpg", alt: "" })]),
      el("div", { class: "product-body" }, [
        el("h2", {}, [product.name || "Товар"]),
        el("p", { class: "price" }, [priceLabel(product.price, product.unitOfMeasure)]),
        minimumSummary(product) ? el("p", { class: "muted" }, [minimumSummary(product)]) : null,
        availabilityBadge(product.availability),
      ]),
    ]),
    el("div", { class: "product-body" }, [
      el("button", {
        class: "button",
        type: "button",
        disabled: !available,
        onClick: () => addFromCard(product.id),
      }, [available ? "В корзину" : "Нельзя добавить"]),
    ]),
  ]);
}

async function addFromCard(productId) {
  try {
    const result = await addProduct(productId, 1);
    if (result.notice) shell.notify(result.notice);
    else shell.notify("Товар добавлен в корзину.");
    setCartCount(itemCount(result.cart));
  } catch (error) {
    showProblem(shell, error, "Этот товар сейчас нельзя положить в корзину.");
  }
}

function availabilityBadge(value) {
  const text = labelOf(AVAILABILITY_LABEL, value);
  const className = value === "PRODUCT_AVAILABILITY_AVAILABLE" ? "badge" : "badge warn";
  return el("span", { class: className }, [text]);
}

function flatten(categories) {
  const byParent = new Map();
  for (const category of categories) {
    const parent = category.parentId || "";
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(category);
  }
  for (const list of byParent.values()) {
    list.sort((left, right) => (left.sortOrder || 0) - (right.sortOrder || 0) || left.name.localeCompare(right.name, "ru"));
  }
  const flat = [];
  const walk = (parent, depth) => {
    for (const category of byParent.get(parent) || []) {
      flat.push({ category, depth });
      walk(category.id, depth + 1);
    }
  };
  walk("", 0);
  return flat;
}

export { flatten };
