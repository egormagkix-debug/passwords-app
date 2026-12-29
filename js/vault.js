// Entries, categories and search on top of an async Storage.

export const DEFAULT_CATEGORIES = [
  { id: "mail", label: "Почта" },
  { id: "social", label: "Соцсети" },
  { id: "sites", label: "Сайты" },
  { id: "apps", label: "Приложения" },
];

// Where entries go when their section is removed. "other" was the old «Другое» section.
export const FALLBACK_CATEGORY = "apps";
const LEGACY_CATEGORIES = new Set(["other"]);

const MAX_ENTRY_BYTES = 2800;
const ENTRY_PREFIX = "e_";
const CATEGORIES_KEY = "categories";

const str = (v) => (v == null ? "" : String(v));

function normalizeEntry(d) {
  return {
    id: str(d.id),
    title: str(d.title).trim(),
    login: str(d.login).trim(),
    password: str(d.password),
    category: !str(d.category) || LEGACY_CATEGORIES.has(str(d.category)) ? FALLBACK_CATEGORY : str(d.category),
    note: str(d.note),
    updatedAt: str(d.updatedAt),
    // Manual position inside its section; null = not arranged yet (sorted by title after arranged ones).
    order: d.order === "" || d.order == null || !Number.isFinite(Number(d.order)) ? null : Number(d.order),
  };
}

const byOrderThenTitle = (a, b) => {
  const ao = a.order ?? Infinity;
  const bo = b.order ?? Infinity;
  if (ao !== bo) return ao - bo;
  return a.title.localeCompare(b.title, "ru", { sensitivity: "base" });
};

export function validateEntry(draft) {
  const e = normalizeEntry(draft);
  if (!e.title) return "Укажите название";
  if (!e.password) return "Укажите пароль";
  const sized = { ...e, id: e.id || "x".repeat(36), updatedAt: new Date().toISOString() };
  // Measured in UTF-8 bytes: Cyrillic is 2 bytes/char, and the encrypted base64 value must fit in 4096 chars.
  if (new TextEncoder().encode(JSON.stringify(sized)).length > MAX_ENTRY_BYTES) return "Слишком длинная запись";
  return null;
}

export function filterEntries(entries, { category = "all", query = "" } = {}) {
  const q = query.trim().toLocaleLowerCase("ru");
  return entries
    .filter((e) => category === "all" || e.category === category)
    .filter((e) => !q || e.title.toLocaleLowerCase("ru").includes(q) || e.login.toLocaleLowerCase("ru").includes(q))
    .sort(byOrderThenTitle);
}

export function createVault(storage, { encode = JSON.stringify, decode = JSON.parse } = {}) {
  async function readCustomCategories() {
    const raw = await storage.get(CATEGORIES_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  async function writeEntry(entry) {
    await storage.set(ENTRY_PREFIX + entry.id, await encode(entry));
  }

  const vault = {
    async listEntries() {
      const keys = (await storage.keys()).filter((k) => k.startsWith(ENTRY_PREFIX));
      const raws = await Promise.all(keys.map((k) => storage.get(k)));
      const out = [];
      for (const raw of raws) if (raw) out.push(normalizeEntry(await decode(raw)));
      return out;
    },

    async saveEntry(draft) {
      const error = validateEntry(draft);
      if (error) throw new Error(error);
      const entry = normalizeEntry({ ...draft, id: draft.id || crypto.randomUUID(), updatedAt: new Date().toISOString() });
      await writeEntry(entry);
      return entry;
    },

    // Saves a new manual order for the entries of one section (ids from top to bottom).
    async reorder(ids) {
      const byId = new Map((await vault.listEntries()).map((e) => [e.id, e]));
      const moved = ids.map((id, order) => ({ ...byId.get(id), order })).filter((e) => e.id && byId.get(e.id).order !== e.order);
      await Promise.all(moved.map(writeEntry));
    },

    async deleteEntry(id) {
      await storage.remove(ENTRY_PREFIX + id);
    },

    async listCategories() {
      return [...DEFAULT_CATEGORIES, ...(await readCustomCategories())];
    },

    async addCategory(label) {
      const name = str(label).trim();
      if (!name) throw new Error("Укажите название раздела");
      const all = await vault.listCategories();
      const lower = name.toLocaleLowerCase("ru");
      if (all.some((c) => c.label.toLocaleLowerCase("ru") === lower)) throw new Error("Такой раздел уже есть");
      const cat = { id: "c_" + crypto.randomUUID(), label: name };
      const custom = await readCustomCategories();
      await storage.set(CATEGORIES_KEY, JSON.stringify([...custom, cat]));
      return cat;
    },

    async deleteCategory(id) {
      if (DEFAULT_CATEGORIES.some((c) => c.id === id)) throw new Error("Этот раздел нельзя удалить");
      const entries = await vault.listEntries();
      await Promise.all(entries.filter((e) => e.category === id).map((e) => writeEntry({ ...e, category: FALLBACK_CATEGORY })));
      const custom = await readCustomCategories();
      await storage.set(CATEGORIES_KEY, JSON.stringify(custom.filter((c) => c.id !== id)));
    },
  };
  return vault;
}
