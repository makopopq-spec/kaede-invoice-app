const crypto = require("crypto");
const { loadAddressesFile, saveAddressesFile } = require("./drive");

// 宛名ラベル用の宛先帳。設定(settings.json)と同じくGoogleドライブに addresses.json として保存する。
const HONORIFICS = ["auto", "様", "御中", "殿", "none"];
const FIELDS = ["postalCode", "address1", "address2", "companyName", "department", "name", "note"];

let cache = null;

function formatPostalCode(code) {
  const digits = String(code || "").replace(/[^0-9]/g, "");
  return digits.length === 7 ? `${digits.slice(0, 3)}-${digits.slice(3)}` : String(code || "").trim();
}

/** 画面から送られた1件を検証・整形する。問題があれば { error } を返す。 */
function normalizeAddress(raw) {
  const a = {};
  for (const f of FIELDS) a[f] = typeof raw?.[f] === "string" ? raw[f].trim() : "";
  a.postalCode = formatPostalCode(a.postalCode);
  a.honorific = HONORIFICS.includes(raw?.honorific) ? raw.honorific : "auto";
  if (!a.address1) return { error: "住所を入力してください。" };
  if (!a.companyName && !a.department && !a.name) {
    return { error: "会社・施設名、部署名、氏名のいずれかを入力してください。" };
  }
  return { address: a };
}

async function listAddresses() {
  if (cache) return cache;
  const stored = await loadAddressesFile();
  cache = Array.isArray(stored) ? stored : [];
  return cache;
}

async function persist(next) {
  await saveAddressesFile(next);
  cache = next;
  return next;
}

async function createAddress(raw) {
  const { address, error } = normalizeAddress(raw);
  if (error) return { error };
  const list = await listAddresses();
  const now = new Date().toISOString();
  const created = { id: crypto.randomBytes(8).toString("hex"), ...address, createdAt: now, updatedAt: now };
  await persist([...list, created]);
  return { address: created };
}

async function updateAddress(id, raw) {
  const { address, error } = normalizeAddress(raw);
  if (error) return { error };
  const list = await listAddresses();
  const current = list.find((a) => a.id === id);
  if (!current) return { error: "宛先が見つかりません。", notFound: true };
  const updated = { ...current, ...address, updatedAt: new Date().toISOString() };
  await persist(list.map((a) => (a.id === id ? updated : a)));
  return { address: updated };
}

async function deleteAddress(id) {
  const list = await listAddresses();
  await persist(list.filter((a) => a.id !== id));
}

module.exports = { listAddresses, createAddress, updateAddress, deleteAddress };
