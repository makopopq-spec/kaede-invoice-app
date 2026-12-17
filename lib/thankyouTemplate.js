const fs = require("fs");
const path = require("path");

// 請求書に同封するお礼状(A4横に4面・148.5×105mm)。
// スマホのブラウザ印刷はA4横の指定が効かず崩れるため、PDFはサーバー側で作る。
// 同じHTMLを画面のプレビューにも使う(プレビューではフォント・ロゴをURLで読み込む)。

const FONTS_DIR = path.join(__dirname, "..", "assets", "fonts");
const ASSETS_DIR = path.join(__dirname, "..", "assets");

const FONT_FILES = {
  serif400: "NotoSerifJP-Regular.woff2",
  serif600: "NotoSerifJP-SemiBold.woff2",
  script: "CormorantGaramond-MediumItalic.woff2",
};

const DEFAULTS = {
  title: "ご請求書送付のご案内",
  message:
    "日頃より楓ケアタクシーをご利用いただき、心より御礼申し上げます。今月分のご請求書を同封いたしましたので、ご確認くださいますようお願いいたします。",
};

const MAX_SHEETS = 20;

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

const dataUriCache = {};
function fileDataUri(filePath, mime) {
  if (dataUriCache[filePath]) return dataUriCache[filePath];
  if (!fs.existsSync(filePath)) return null;
  dataUriCache[filePath] = `data:${mime};base64,${fs.readFileSync(filePath).toString("base64")}`;
  return dataUriCache[filePath];
}

function normalizeThankyou(input = {}) {
  const str = (v, max) => String(v ?? "").slice(0, max);
  const sheets = Math.min(MAX_SHEETS, Math.max(1, Math.floor(Number(input.sheets) || 1)));
  return {
    title: str(input.title, 60).trim() || DEFAULTS.title,
    message: str(input.message, 400).trim() || DEFAULTS.message,
    note: str(input.note, 60),
    staff: str(input.staff, 30),
    sheets,
  };
}

// 住所から都道府県を省いて短くする(カード幅に収めるため)
function shortAddress(address) {
  return String(address || "").replace(/^(北海道|東京都|(京都|大阪)府|.{2,3}県)/, "");
}

const SEARCH_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="#222" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><line x1="15.5" y1="15.5" x2="21" y2="21"/></svg>';

/**
 * @param {object} input  title / message / note / staff / sheets
 * @param {object} settings  getSettings() の結果
 * @param {{ mode: "pdf" | "preview" }} options
 *   pdf: フォント・ロゴをdata URIで埋め込む(PDF生成は外部通信しない)
 *   preview: フォント・ロゴをURLで読み込み、画面幅に合わせて縮小表示する
 */
function renderThankyouHtml(input, settings, { mode = "pdf" } = {}) {
  const v = normalizeThankyou(input);
  const company = settings.company || {};
  const embed = mode === "pdf";

  const fontUrl = (key) =>
    embed ? fileDataUri(path.join(FONTS_DIR, FONT_FILES[key]), "font/woff2") : `/fonts/${FONT_FILES[key]}`;
  const logoSrc =
    settings.logoDataUri || (embed ? fileDataUri(path.join(ASSETS_DIR, "logo.png"), "image/png") : "/logo.png");

  const staff = v.staff.trim() || "　　　　";
  const card = `
    <div class="card">
      <div class="side">
        <p class="ty">Thank<br>you</p>
        <div class="logo">${logoSrc ? `<img src="${esc(logoSrc)}" alt="">` : ""}<span>KAEDE</span></div>
        <div class="cname">${esc(company.name)}</div>
        <div class="cinfo">
          ${company.postalCode ? `〒${esc(company.postalCode)}<br>` : ""}
          ${company.address ? `${esc(shortAddress(company.address))}<br>` : ""}
          ${company.tel ? `TEL ${esc(company.tel)}<br>` : ""}
          ${esc(company.email || "")}
        </div>
      </div>
      <div class="main">
        <p class="ttl">${esc(v.title)}</p>
        <p class="msg">${esc(v.message)}</p>
        <div class="hk">ひとこと</div>
        <div class="ln">${esc(v.note)}</div>
        <div class="ln"></div>
        <div class="foot">
          <span class="sbox"><span class="q">かえでケアタクシー</span><span class="ic">${SEARCH_ICON}</span></span>
          <span>で検索　担当：${esc(staff)}</span>
        </div>
      </div>
    </div>`;
  const sheet = `<div class="sheet">${card.repeat(4)}</div>`;

  const previewCss = embed ? "" : `
  @media screen {
    html { background: #e4e4e0; }
    body { padding: 12px 0; }
    .sheet { margin: 0 auto 12px; box-shadow: 0 1px 4px rgba(0,0,0,.25); }
  }`;
  // プレビューは画面(iframe)の幅に合わせて用紙全体を縮小する
  const previewScript = embed ? "" : `
<script>
  function fit() {
    var w = document.documentElement.clientWidth - 16;
    var sheetPx = 297 * 96 / 25.4;
    document.body.style.zoom = Math.min(1, w / sheetPx);
  }
  fit();
  addEventListener("resize", fit);
</script>`;

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>お礼状</title>
<style>
  @font-face { font-family: "KaedeSerif"; src: url(${fontUrl("serif400")}) format("woff2"); font-weight: 400; }
  @font-face { font-family: "KaedeSerif"; src: url(${fontUrl("serif600")}) format("woff2"); font-weight: 600; }
  @font-face { font-family: "KaedeScript"; src: url(${fontUrl("script")}) format("woff2"); font-style: italic; font-weight: 500; }
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  /* ぴったり210mmだと端数で白紙ページが出ることがあるため、わずかに短くする */
  .sheet { width: 297mm; height: 209.5mm; overflow: hidden; background: #fff; display: grid;
    grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; break-after: page; }
  .sheet:last-child { break-after: auto; }

  .card { display: flex; outline: .2mm dashed #aaa; outline-offset: -.1mm; overflow: hidden;
    font-family: "KaedeSerif", "Hiragino Mincho ProN", "Yu Mincho", serif; }
  .side { width: 50mm; flex: none; background: #5c6b3a; color: #fff; padding: 7mm 6mm 6mm 6.5mm; display: flex; flex-direction: column; }
  .ty { font-family: "KaedeScript", "Times New Roman", serif; font-style: italic; font-weight: 500; font-size: 31pt; line-height: 1.05; margin: 0; }
  .logo { margin-top: auto; width: 21mm; height: 19mm; background: #fff; border-radius: 2.2mm; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1.2mm 1mm .8mm; }
  .logo img { width: 15mm; height: 12mm; object-fit: contain; }
  .logo span { font-family: Arial, Helvetica, sans-serif; font-weight: bold; font-size: 5pt; color: #111; letter-spacing: .05em; margin-top: .3mm; }
  .cname { font-weight: 600; font-size: 12.5pt; margin: 3mm 0 1.6mm; letter-spacing: .02em; }
  .cinfo { font-size: 7.2pt; line-height: 1.75; letter-spacing: .01em; word-break: break-all; }
  .main { flex: 1; min-width: 0; background: #f9f5ee; color: #333; padding: 11mm 9mm 8mm 9mm; display: flex; flex-direction: column; }
  .ttl { color: #a5713a; font-size: 8.5pt; letter-spacing: .25em; margin: 0 0 2.6mm; }
  .msg { font-size: 9.6pt; line-height: 2.15; letter-spacing: .03em; white-space: pre-wrap; margin: 0; max-height: 37mm; overflow: hidden; }
  .hk { font-size: 7.2pt; color: #777; letter-spacing: .25em; margin-top: 4.5mm; }
  .ln { height: 8mm; border-bottom: .25mm dashed #bdb39f; font-size: 9pt; line-height: 1.6; padding-top: 2.6mm; white-space: nowrap; overflow: hidden; }
  .foot { margin-top: auto; display: flex; align-items: center; gap: 1.6mm; font-size: 7.4pt; color: #555; white-space: nowrap; }
  .sbox { display: flex; align-items: stretch; border: .3mm solid #333; border-radius: .9mm; background: #fff; color: #333; height: 7mm; }
  .sbox .q { padding: 0 2.6mm; display: flex; align-items: center; font-size: 7.6pt; letter-spacing: .08em; }
  .sbox .ic { width: 6.6mm; border-left: .3mm solid #333; display: flex; align-items: center; justify-content: center; }
  .sbox svg { width: 3.4mm; height: 3.4mm; }
  ${previewCss}
</style>
</head>
<body>
${sheet.repeat(embed ? v.sheets : 1)}
${previewScript}
</body>
</html>`;
}

module.exports = { renderThankyouHtml, normalizeThankyou, THANKYOU_DEFAULTS: DEFAULTS, THANKYOU_FONT_FILES: FONT_FILES };
