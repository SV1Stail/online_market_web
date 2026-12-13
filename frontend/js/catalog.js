import { api } from "./api.js";
import { addProduct, itemCount } from "./cart-client.js";
import { el } from "./dom.js";
import { mountPage, setCartCount, showProblem } from "./layout.js";
import { priceLabel } from "./order-limits.js";

const shell = mountPage({ active: "catalog" });
const state = {
  categoryId: "",
  query: "",
  onlyAvailable: false,
  products: [],
  nextPageToken: "",
  categories: [],
};

const expanded = new Set();
let categoriesOpen = false;
let categoriesByParent = new Map();

const searchInput = el("input", { type: "search", name: "query", placeholder: "Название или описание", "aria-label": "Поиск" });
const availableInput = el("input", { type: "checkbox", id: "only-available" });
const categoryNav = el("div", { class: "category-list" });
const grid = el("div", { class: "product-grid" });
const more = el("button", { class: "button secondary", type: "button", hidden: true, onClick: () => loadProducts(false) }, ["Показать ещё"]);
const catalogStatus = el("p", { class: "muted" }, ["Загружаем каталог…"]);
const categoryToggle = el("button", {
  class: "button secondary category-toggle",
  type: "button",
  "aria-expanded": "false",
  "aria-controls": "category-panel",
  onClick: () => setCategoriesOpen(!categoriesOpen),
}, ["Категории"]);
const categoryBackdrop = el("button", {
  class: "category-backdrop",
  type: "button",
  hidden: true,
  "aria-label": "Закрыть категории",
  onClick: () => setCategoriesOpen(false),
});
const categoryPanel = el("aside", {
  id: "category-panel",
  class: "panel category-panel",
  role: "dialog",
  "aria-modal": "true",
  "aria-labelledby": "category-panel-title",
  hidden: true,
}, [
  el("div", { class: "category-panel-head" }, [
    el("h2", { id: "category-panel-title" }, ["Категории"]),
    el("button", { class: "button secondary", type: "button", onClick: () => setCategoriesOpen(false) }, ["Закрыть"]),
  ]),
  categoryNav,
]);

shell.main.append(
  el("section", { class: "hero" }, [
    el("div", {}, [
      el("p", { class: "eyebrow" }, ["Якутск"]),
      el("h1", {}, ["Опт и розница — цена одна!"]),
      el("p", { class: "lede" }, ["Заказ привозит курьер. Доставка пн-пт 12:00-17:00, сб 11:00-15:00, вс выходной. При оплате наличными скидка 3%"]),
    ]),
    el("img", { class: "hero-logo", src: "assets/logo.jpg", alt: "" }),
  ]),
  el("form", { class: "toolbar", onSubmit: (event) => { event.preventDefault(); state.query = searchInput.value.trim(); loadProducts(true); } }, [
    el("label", { class: "field", style: "flex: 1 1 220px" }, [el("span", { class: "field-label" }, ["Поиск"]), searchInput]),
    el("label", { class: "check" }, [availableInput, "Только в наличии"]),
    el("button", { class: "button", type: "submit" }, ["Найти"]),
  ]),
  el("div", { class: "category-anchor" }, [categoryToggle, categoryBackdrop, categoryPanel]),
  el("section", { class: "stack" }, [catalogStatus, grid, more]),
);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && categoriesOpen) setCategoriesOpen(false);
});

availableInput.addEventListener("change", () => {
  state.onlyAvailable = availableInput.checked;
  loadProducts(true);
});

init();

async function init() {
  try {
    const payload = await api("/api/v1/categories");
    state.categories = payload.categories || [];
    indexCategories(state.categories);
    renderCategories();
    await loadProducts(true);
  } catch (error) {
    catalogStatus.hidden = true;
    showProblem(shell, error);
  }
}

function setCategoriesOpen(open) {
  categoriesOpen = open;
  categoryPanel.hidden = !open;
  categoryBackdrop.hidden = !open;
  document.body.classList.toggle("category-open", open);
  categoryToggle.setAttribute("aria-expanded", open ? "true" : "false");
  if (!open) {
    categoryToggle.focus();
    return;
  }
  revealSelection();
  renderCategories();
  categoryNav.querySelector("button")?.focus();
}

function syncToggle() {
  const selected = state.categories.find((category) => category.id === state.categoryId);
  categoryToggle.textContent = selected ? `Категории: ${selected.name}` : "Категории";
}

function indexCategories(categories) {
  categoriesByParent = new Map();
  for (const category of categories) {
    const parent = category.parentId || "";
    if (!categoriesByParent.has(parent)) categoriesByParent.set(parent, []);
    categoriesByParent.get(parent).push(category);
  }
  for (const list of categoriesByParent.values()) {
    list.sort((left, right) => (left.sortOrder || 0) - (right.sortOrder || 0) || left.name.localeCompare(right.name, "ru"));
  }
}

function childCategories(parentId) {
  return categoriesByParent.get(parentId) || [];
}

function revealSelection() {
  expanded.clear();
  const byId = new Map(state.categories.map((category) => [category.id, category]));
  let current = byId.get(state.categoryId);
  while (current?.parentId) {
    expanded.add(current.parentId);
    current = byId.get(current.parentId);
  }
}

function renderCategories() {
  categoryNav.replaceChildren();
  categoryNav.append(categoryButton({ id: "", name: "Все товары" }, 0, false));
  appendCategories("", 0);
  syncToggle();
}

function appendCategories(parentId, depth) {
  for (const category of childCategories(parentId)) {
    const hasChildren = childCategories(category.id).length > 0;
    categoryNav.append(categoryButton(category, depth, hasChildren));
    if (hasChildren && expanded.has(category.id)) appendCategories(category.id, depth + 1);
  }
}

function categoryButton(category, depth, hasChildren) {
  const open = hasChildren && expanded.has(category.id);
  return el("button", {
    type: "button",
    dataset: { id: category.id },
    style: `padding-left: ${0.6 + depth * 0.9}rem`,
    "aria-current": state.categoryId === category.id ? "true" : "false",
    ...(hasChildren ? { "aria-expanded": open ? "true" : "false" } : {}),
    onClick: () => chooseCategory(category.id, hasChildren),
  }, [
    category.name,
    hasChildren ? el("span", { class: "category-mark", "aria-hidden": "true" }, [open ? "▾" : "▸"]) : null,
  ]);
}

function chooseCategory(id, hasChildren) {
  const changed = state.categoryId !== id;
  state.categoryId = id;
  if (hasChildren) {
    if (expanded.has(id)) expanded.delete(id);
    else expanded.add(id);
  } else {
    setCategoriesOpen(false);
  }
  renderCategories();
  if (categoriesOpen) categoryNav.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus();
  if (changed) loadProducts(true);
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
  const name = product.name || "Товар";
  return el("article", { class: "card product-card" }, [
    el("a", { class: "cover-link", href: `product.html?id=${encodeURIComponent(product.id)}` }, [
      el("div", { class: "placeholder" }, [el("img", { src: "assets/logo.jpg", alt: "" })]),
      el("div", { class: "product-body" }, [
        el("p", { class: "price" }, [priceLabel(product.price, product.unitOfMeasure)]),
        el("h2", { class: "product-name", title: name }, [name]),
      ]),
    ]),
    el("div", { class: "product-actions" }, [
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

