import { api } from "./api.js";
import { el, field } from "./dom.js";
import { AVAILABILITY_LABEL, labelOf } from "./labels.js";
import { mountPage, showProblem } from "./layout.js";
import { minorToRublesInput, rublesToMinor } from "./money.js";
import { priceLabel } from "./order-limits.js";
import { requireStaff } from "./staff.js";

const staff = requireStaff();
const page = document.body.dataset.page;
if (staff && page === "products") initProducts();
if (staff && page === "product") initProduct();
if (staff && page === "categories") initCategories();

function initProducts() {
  const shell = mountPage({ active: "products", admin: true });
  const query = el("input", { type: "search", "aria-label": "Поиск товара" });
  const availability = el("select", {}, [
    el("option", { value: "" }, ["Все состояния"]),
    option("PRODUCT_AVAILABILITY_AVAILABLE", "В наличии"),
    option("PRODUCT_AVAILABILITY_OUT_OF_STOCK", "Нет в наличии"),
    option("PRODUCT_AVAILABILITY_ARCHIVED", "В архиве"),
  ]);
  const table = el("div", { class: "table-wrap" });
  const more = el("button", { class: "button secondary", type: "button", hidden: true }, ["Показать ещё"]);
  let nextPageToken = "";
  let rows = [];

  shell.main.append(
    el("div", { class: "button-row" }, [
      el("h1", {}, ["Товары"]),
      el("a", { class: "button", href: "product.html" }, ["Новый товар"]),
    ]),
    catalogImportForm(shell, () => load(true)),
    el("form", { class: "toolbar", onSubmit: (event) => { event.preventDefault(); load(true); } }, [
      field("Поиск", query),
      field("Состояние", availability),
      el("button", { class: "button", type: "submit" }, ["Найти"]),
    ]),
    table,
    more,
  );
  more.addEventListener("click", () => load(false));
  load(true);

  async function load(reset) {
    if (reset) {
      rows = [];
      nextPageToken = "";
    }
    try {
      const payload = await api("/api/v1/admin/products", {
        auth: true,
        query: {
          "filter.query": query.value.trim(),
          "filter.availabilities": availability.value ? [availability.value] : undefined,
          "page.pageSize": 20,
          "page.pageToken": reset ? undefined : nextPageToken,
        },
      });
      rows = rows.concat(payload.products || []);
      nextPageToken = payload.page?.nextPageToken || "";
      render();
    } catch (error) {
      showProblem(shell, error);
    }
  }

  function render() {
    more.hidden = !nextPageToken;
    if (!rows.length) {
      table.replaceChildren(el("div", { class: "empty" }, ["Товаров не найдено."]));
      return;
    }
    table.replaceChildren(el("table", {}, [
      el("thead", {}, [el("tr", {}, ["Название", "Цена", "Состояние", ""].map((title) => el("th", {}, [title])))]),
      el("tbody", {}, rows.map((product) => el("tr", {}, [
        el("td", {}, [el("a", { href: `product.html?id=${encodeURIComponent(product.id)}` }, [product.name || "Без названия"])]),
        el("td", {}, [priceLabel(product.price, product.unitOfMeasure)]),
        el("td", {}, [labelOf(AVAILABILITY_LABEL, product.availability)]),
        el("td", {}, [product.availability === "PRODUCT_AVAILABILITY_ARCHIVED" ? "" : el("button", {
          class: "button secondary",
          type: "button",
          onClick: () => archive(product),
        }, ["В архив"])]),
      ]))),
    ]));
  }

  async function archive(product) {
    if (!window.confirm(`Скрыть «${product.name}» с витрины?`)) return;
    try {
      await api(`/api/v1/admin/products/${product.id}`, {
        method: "DELETE",
        auth: true,
        query: { expectedVersion: String(product.version ?? "0") },
      });
      shell.notify("Товар скрыт с витрины.");
      load(true);
    } catch (error) {
      showProblem(shell, error, "Товар не удалось архивировать.");
    }
  }
}

function initProduct() {
  const shell = mountPage({ active: "products", admin: true });
  const productId = new URLSearchParams(window.location.search).get("id") || "";
  const name = el("input", { type: "text", required: true, maxlength: "255" });
  const description = el("textarea", { maxlength: "10000" });
  const price = el("input", { type: "text", required: true, inputmode: "decimal" });
  const unit = el("input", { type: "text", maxlength: "64" });
  const minAmount = el("input", { type: "text", inputmode: "decimal" });
  const minQuantity = el("input", { type: "number", min: "1", max: "10000", inputmode: "numeric" });
  const availability = el("select", {}, [
    option("PRODUCT_AVAILABILITY_AVAILABLE", "В наличии"),
    option("PRODUCT_AVAILABILITY_OUT_OF_STOCK", "Нет в наличии"),
    option("PRODUCT_AVAILABILITY_ARCHIVED", "В архиве"),
  ]);
  const categoriesBox = el("div", { class: "form-grid" });
  const form = el("form", { class: "card form-grid", onSubmit: save }, [
    el("h1", {}, [productId ? "Товар" : "Новый товар"]),
    field("Название", name),
    field("Описание", description),
    field("Цена, ₽", price, "Например 1490 или 1490,50"),
    field("Единица цены", unit, "Например шт, 10 штук или г. Пусто — без подписи."),
    field("Минимум по сумме, ₽", minAmount, "Пусто — без минимума по сумме этой позиции."),
    field("Минимум по количеству", minQuantity, "Пусто — без минимума по количеству. Можно задать оба минимума."),
    field("Состояние", availability),
    el("fieldset", { class: "form-grid" }, [el("legend", { class: "field-label" }, ["Категории"]), categoriesBox]),
    el("div", { class: "button-row" }, [
      el("button", { class: "button", type: "submit" }, ["Сохранить"]),
      productId ? el("button", { class: "button danger", type: "button", id: "archive" }, ["В архив"]) : null,
      el("a", { class: "button secondary", href: "products.html" }, ["К списку"]),
    ]),
  ]);
  shell.main.append(form);
  let version = "0";
  let categories = [];

  load();

  async function load() {
    try {
      const categoryPayload = await api("/api/v1/admin/categories", { auth: true });
      categories = categoryPayload.categories || [];
      let product = null;
      if (productId) {
        const payload = await api(`/api/v1/admin/products/${productId}`, { auth: true });
        product = payload.product;
        version = String(product.version ?? "0");
        name.value = product.name || "";
        description.value = product.description || "";
        price.value = minorToRublesInput(product.price?.minorUnits);
        unit.value = product.unitOfMeasure || "";
        minQuantity.value = product.minOrderQuantity ? String(product.minOrderQuantity) : "";
        minAmount.value = product.minOrderAmount?.minorUnits ? minorToRublesInput(product.minOrderAmount.minorUnits) : "";
        availability.value = product.availability || "PRODUCT_AVAILABILITY_AVAILABLE";
        document.title = `${product.name} — товары`;
      }
      renderCategories(product?.categoryIds || []);
      const archive = form.querySelector("#archive");
      if (archive) {
        archive.hidden = product?.availability === "PRODUCT_AVAILABILITY_ARCHIVED";
        archive.onclick = () => archiveProduct();
      }
    } catch (error) {
      showProblem(shell, error);
    }
  }

  function renderCategories(selected) {
    const selectedSet = new Set(selected);
    categoriesBox.replaceChildren(...categories.map((category) => el("label", { class: "check" }, [
      el("input", { type: "checkbox", value: category.id, checked: selectedSet.has(category.id) }),
      category.name,
    ])));
  }

  async function save(event) {
    event.preventDefault();
    let minorUnits;
    try {
      minorUnits = rublesToMinor(price.value);
    } catch (error) {
      shell.fail(error.message);
      return;
    }
    const unitOfMeasure = unit.value.trim();
    if (new TextEncoder().encode(unitOfMeasure).length > 64) {
      shell.fail("Подпись единицы не длиннее 64 байт.");
      return;
    }
    let minOrderQuantity = 0;
    if (minQuantity.value.trim() !== "") {
      minOrderQuantity = Number(minQuantity.value);
      if (!Number.isInteger(minOrderQuantity) || minOrderQuantity < 1 || minOrderQuantity > 10000) {
        shell.fail("Минимум по количеству — целое число от 1 до 10 000 или пустое поле.");
        return;
      }
    }
    let minOrderAmount;
    if (minAmount.value.trim() !== "") {
      try {
        const amountMinor = rublesToMinor(minAmount.value);
        if (BigInt(amountMinor) > 0n) minOrderAmount = { minorUnits: amountMinor, currencyCode: "RUB" };
      } catch (error) {
        shell.fail(error.message);
        return;
      }
    }
    const categoryIds = [...categoriesBox.querySelectorAll("input:checked")].map((input) => input.value);
    const patch = {
      name: name.value.trim(),
      description: description.value.trim(),
      price: { minorUnits, currencyCode: "RUB" },
      availability: availability.value,
      categoryIds,
      unitOfMeasure,
      minOrderQuantity,
      minOrderAmount,
    };
    try {
      if (!productId) {
        const payload = await api("/api/v1/admin/products", { method: "POST", auth: true, body: patch });
        window.location.assign(`product.html?id=${encodeURIComponent(payload.product.id)}`);
        return;
      }
      const payload = await api(`/api/v1/admin/products/${productId}`, {
        method: "PATCH",
        auth: true,
        body: {
          productId,
          patch,
          updateMask: "name,description,price,availability,categoryIds,unitOfMeasure,minOrderQuantity,minOrderAmount",
          expectedVersion: version,
        },
      });
      version = String(payload.product.version ?? version);
      shell.notify("Товар сохранён.");
    } catch (error) {
      showProblem(shell, error, "Товар не сохранился.");
      if (error?.status === 409) load();
    }
  }

  async function archiveProduct() {
    if (!window.confirm("Скрыть товар с витрины?")) return;
    try {
      const payload = await api(`/api/v1/admin/products/${productId}`, {
        method: "DELETE",
        auth: true,
        query: { expectedVersion: version },
      });
      version = String(payload.product?.version ?? version);
      availability.value = payload.product?.availability || "PRODUCT_AVAILABILITY_ARCHIVED";
      shell.notify("Товар скрыт с витрины.");
      const archive = form.querySelector("#archive");
      if (archive) archive.hidden = true;
    } catch (error) {
      showProblem(shell, error, "Товар не удалось архивировать.");
    }
  }
}

function initCategories() {
  const shell = mountPage({ active: "categories", admin: true });
  const name = el("input", { type: "text", required: true, maxlength: "255" });
  const parent = el("select", {}, [el("option", { value: "" }, ["Корень"])]);
  const sortOrder = el("input", { type: "number", min: "0", max: "2147483647", value: "0" });
  const editing = el("p", { class: "muted" }, ["Новая категория"]);
  let categories = [];
  let currentId = "";
  let version = "0";
  const list = el("div", { class: "stack" });

  shell.main.append(catalogImportForm(shell, load), el("div", { class: "split" }, [
    el("section", { class: "card" }, [el("h1", {}, ["Категории"]), list]),
    el("form", { class: "card form-grid", onSubmit: save }, [
      el("h2", {}, ["Карточка"]),
      editing,
      field("Название", name),
      field("Родитель", parent),
      field("Порядок", sortOrder),
      el("div", { class: "button-row" }, [
        el("button", { class: "button", type: "submit" }, ["Сохранить"]),
        el("button", { class: "button secondary", type: "button", onClick: resetForm }, ["Новая"]),
        el("button", { class: "button danger", type: "button", id: "delete-category", hidden: true, onClick: remove }, ["Удалить"]),
      ]),
    ]),
  ]));

  load();

  async function load() {
    try {
      const payload = await api("/api/v1/admin/categories", { auth: true });
      categories = payload.categories || [];
      render();
    } catch (error) {
      showProblem(shell, error);
    }
  }

  function render() {
    const names = new Map(categories.map((category) => [category.id, category.name]));
    parent.replaceChildren(el("option", { value: "" }, ["Корень"]), ...categories
      .filter((category) => category.id !== currentId)
      .map((category) => el("option", { value: category.id, selected: category.id === parent.value }, [category.name])));
    list.replaceChildren(...flatten(categories).map(({ category, depth }) => el("button", {
      type: "button",
      class: "button secondary",
      style: `justify-content: flex-start; margin-left: ${depth}rem`,
      onClick: () => edit(category),
    }, [`${category.name}${category.parentId ? ` · ${names.get(category.parentId) || ""}` : ""} · ${category.sortOrder || 0}`])));
    if (!categories.length) list.append(el("p", { class: "muted" }, ["Категорий пока нет."]));
  }

  function edit(category) {
    currentId = category.id;
    version = String(category.version ?? "0");
    name.value = category.name || "";
    parent.value = category.parentId || "";
    sortOrder.value = String(category.sortOrder || 0);
    editing.textContent = "Редактирование выбранной категории";
    shell.main.querySelector("#delete-category").hidden = false;
    render();
  }

  function resetForm() {
    currentId = "";
    version = "0";
    name.value = "";
    parent.value = "";
    sortOrder.value = "0";
    editing.textContent = "Новая категория";
    shell.main.querySelector("#delete-category").hidden = true;
    render();
  }

  async function save(event) {
    event.preventDefault();
    const bodyName = name.value.trim();
    const order = Number(sortOrder.value);
    if (!bodyName || !Number.isInteger(order) || order < 0) {
      shell.fail("Укажите название и неотрицательный порядок.");
      return;
    }
    try {
      if (!currentId) {
        await api("/api/v1/admin/categories", {
          method: "POST",
          auth: true,
          body: { name: bodyName, parentId: parent.value, sortOrder: order },
        });
        shell.notify("Категория создана.");
        resetForm();
        await load();
        return;
      }
      const payload = await api(`/api/v1/admin/categories/${currentId}`, {
        method: "PATCH",
        auth: true,
        body: {
          categoryId: currentId,
          patch: { name: bodyName, parentId: parent.value, sortOrder: order },
          updateMask: "name,parentId,sortOrder",
          expectedVersion: version,
        },
      });
      version = String(payload.category?.version ?? version);
      shell.notify("Категория сохранена.");
      await load();
    } catch (error) {
      showProblem(shell, error, "Категория не сохранилась.");
      if (error?.status === 409) load();
    }
  }

  async function remove() {
    if (!currentId || !window.confirm("Удалить категорию?")) return;
    try {
      await api(`/api/v1/admin/categories/${currentId}`, {
        method: "DELETE",
        auth: true,
        query: { expectedVersion: version },
      });
      shell.notify("Категория удалена.");
      resetForm();
      await load();
    } catch (error) {
      showProblem(shell, error, "Категорию нельзя удалить, пока в ней есть товары или вложенные категории.");
    }
  }
}

function catalogImportForm(shell, reload) {
  const input = el("input", { type: "file", accept: ".yaml,.yml,text/yaml,application/yaml" });
  return el("form", {
    class: "toolbar",
    onSubmit: async (event) => {
      event.preventDefault();
      const file = input.files && input.files[0];
      if (!file) {
        shell.fail("Выберите YAML-файл каталога.");
        return;
      }
      if (file.size > 1024 * 1024) {
        shell.fail("Файл каталога больше 1 МБ.");
        return;
      }
      try {
        const yaml = await file.text();
        const payload = await api("/api/v1/admin/catalog:import", { method: "POST", auth: true, body: { yaml } });
        const createdCategories = payload.createdCategories || 0;
        const updatedCategories = payload.updatedCategories || 0;
        const createdProducts = payload.createdProducts || 0;
        const updatedProducts = payload.updatedProducts || 0;
        shell.notify(`Категории: создано ${createdCategories}, обновлено ${updatedCategories}. Товары: создано ${createdProducts}, обновлено ${updatedProducts}.`);
        input.value = "";
        await reload();
      } catch (error) {
        showProblem(shell, error, "Каталог не загрузился.");
      }
    },
  }, [
    field("Файл каталога", input),
    el("button", { class: "button secondary", type: "submit" }, ["Загрузить"]),
  ]);
}

function option(value, text) {
  return el("option", { value }, [text]);
}

function flatten(categories) {
  const byParent = new Map();
  for (const category of categories) {
    const key = category.parentId || "";
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(category);
  }
  for (const items of byParent.values()) {
    items.sort((left, right) => (left.sortOrder || 0) - (right.sortOrder || 0) || left.name.localeCompare(right.name, "ru"));
  }
  const flat = [];
  const walk = (parentId, depth) => {
    for (const category of byParent.get(parentId) || []) {
      flat.push({ category, depth });
      walk(category.id, depth + 1);
    }
  };
  walk("", 0);
  return flat;
}
