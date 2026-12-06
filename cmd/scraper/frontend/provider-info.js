// BETA: Provider delivery facts only. Remove this module, its stylesheet,
// the index.html references, and the small comparison-view button to roll back.
const unavailable = "—";

// Official provider sources come first. IranBroker's .net review is used when
// the provider does not publish the detail. Unknown values stay unavailable.
const providerInfo = {
  Milli: {
    minimum: unavailable,
    products: "طلای آب‌شده در قالب شمش پلمب",
    method: "دریافت حضوری؛ آماده‌سازی معمولاً ۱ تا ۳ روز کاری",
    deliveryCost: "۳٪ ارزش وزن طلا",
    makingCost: unavailable,
    shippingCost: unavailable,
    sources: [{ label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/milli/" }],
  },
  WallGold: {
    minimum: "۲۰۰ سوت موجودی",
    products: "طلای آب‌شده؛ شمش با اجرت ضرب و بسته‌بندی",
    method: "تحویل حضوری در شعبه کریم‌خان؛ آماده‌سازی حداقل ۷ روز کاری",
    deliveryCost: unavailable,
    makingCost: "اجرت ضرب و بسته‌بندی دارد؛ مبلغ اعلام نشده",
    shippingCost: unavailable,
    sources: [
      { label: "سایت وال‌گلد", href: "https://wallgold.ir/" },
      { label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/wallgold/" },
    ],
  },
  Talano: {
    minimum: "۵ گرم؛ فقط مضرب‌های ۵ گرم",
    products: "شمش ۵ گرمی",
    method: "تحویل حضوری در خزانه طلا‌نو در تهران",
    deliveryCost: "۳٪ ارزش طلا؛ شامل ضرب، بسته‌بندی و تحویل",
    makingCost: "در همان کارمزد ۳٪ محاسبه می‌شود",
    shippingCost: "ارسال ندارد؛ تحویل حضوری",
    sources: [{ label: "قوانین طلا‌نو", href: "https://talano.ir/terms-of-service" }],
  },
  Goldika: {
    minimum: "۵۰ گرم برای دریافت آب‌شده",
    products: "زیر ۵۰ گرم: محصولات شرکتی؛ وزن‌ها در این منبع مشخص نشده",
    method: "دریافت حضوری از شعبه گلدیکا",
    deliveryCost: unavailable,
    makingCost: "از ۵۰ گرم: آب‌شده بدون اجرت؛ زیر آن هزینه تولید و مالیات دارد، مبلغ اعلام نشده",
    shippingCost: unavailable,
    sources: [{ label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/goldika/" }],
  },
  Talasea: {
    minimumPurchase: "۱۰۰٬۰۰۰ تومان",
    minimum: unavailable,
    products: "نوع محصول از فهرست هنگام درخواست انتخاب می‌شود",
    method: unavailable,
    deliveryCost: unavailable,
    makingCost: "اجرت ساخت دریافت می‌شود؛ مبلغ اعلام نشده",
    shippingCost: unavailable,
    sources: [{ label: "سایت طلاسی", href: "https://talasea.ir/" }],
  },
  Taline: {
    minimum: "پارسیان از ۵۰ سوت؛ شمش محمد از ۱۰۰ سوت؛ آب‌شده از ۳۰ گرم",
    products: "پارسیان تا ۱ گرم؛ شمش محمد تا ۱۰ گرم؛ شمش زربد ۵، ۱۰ یا ۲۰ گرم",
    method: "تحویل حضوری در مراکز طلاین؛ بعضی مراکز با هماهنگی قبلی",
    deliveryCost: unavailable,
    makingCost: "زیر ۳۰ گرم، بسته‌بندی و وکیوم هزینه دارد؛ مبلغ اعلام نشده",
    shippingCost: unavailable,
    sources: [
      { label: "سایت طلاین", href: "https://taline.ir/" },
      { label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/tlyn/" },
    ],
  },
  MelliGold: {
    minimum: "نیم گرم برای دریافت حضوری",
    products: "طلای آب‌شده یا سکه پارسیان",
    method: "دریافت حضوری یا ارسال درب منزل؛ سقف ماهانه ۱۰۰ گرم",
    deliveryCost: "وابسته به وزن؛ مبلغ در منبع اعلام نشده",
    makingCost: unavailable,
    shippingCost: unavailable,
    sources: [
      { label: "سؤالات ملی‌گلد", href: "https://melligold.com/faq" },
      { label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/melligold/" },
    ],
  },
  TapsiGold: {
    minimum: "مطابق شرایط ملی‌گلد",
    products: "مطابق گزینه‌های تحویل ملی‌گلد",
    method: "از زیرساخت و شرایط ملی‌گلد استفاده می‌کند",
    deliveryCost: "مطابق تعرفه ملی‌گلد؛ وابسته به وزن",
    makingCost: "مطابق محصول انتخابی در ملی‌گلد",
    shippingCost: "مبلغ در منبع مشخص نشده",
    sources: [{ label: "سؤالات ملی‌گلد", href: "https://melligold.com/faq" }, { label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/melligold/" }],
  },
  Hamrahgold: {
    minimum: "آب‌شده: بیش از ۲۰ گرم؛ پارسیان: از ۱۰ سوت پلمپ",
    products: "آب‌شده؛ سکه پارسیان؛ شمش زربد از نیم تا ۲۰ گرم",
    method: "تحویل حضوری یا تیپاکس پس‌کرایه",
    deliveryCost: "آب‌شده بالای ۲۰ گرم: بدون هزینه تحویل",
    makingCost: "پلمپ شمش زربد: بسته به وزن، ۷۰ تا ۴۵۰ سوت",
    shippingCost: "حدود ۷۰٬۰۰۰ تومان تهران؛ ۱۳۰٬۰۰۰ تومان شهرهای دیگر",
    sources: [{ label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/hamrahgold/" }],
  },
  Invi: {
    minimum: "برای شمش ۱ گرمی: ۱٫۰۷ گرم موجودی",
    products: "شمش‌های ۱، ۵، ۱۰ و ۲۰ گرمی",
    method: "تحویل از مراکز فیزیکی؛ محل را هنگام ثبت درخواست بررسی کنید",
    deliveryCost: unavailable,
    makingCost: "۱ گرم: ۷٪؛ ۵ گرم: ۴٪؛ ۱۰ و ۲۰ گرم: ۳٪",
    shippingCost: unavailable,
    sources: [{ label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/invi/" }],
  },
  Myshemsh: {
    minimum: unavailable, products: unavailable, method: unavailable,
    deliveryCost: unavailable, makingCost: unavailable, shippingCost: unavailable,
    sources: [],
  },
  Gerami: {
    minimum: "۳۰۰ سوت برای پارسیان؛ ۵۰۰ سوت برای زربد",
    products: "پارسیان: ۳۰۰ سوت تا ۲ گرم؛ زربد: ۵۰۰ سوت تا ۲۰ گرم",
    method: unavailable,
    deliveryCost: "پارسیان: ۱٫۵٪ تا ۰٫۹٪؛ زربد: ۱۳٪ تا ۱٫۵٪، بسته به وزن",
    makingCost: "درصدها به وزن شمش وابسته‌اند؛ جزئیات در ردیف کارمزد تحویل",
    shippingCost: unavailable,
    sources: [],
  },
  "Snapp Sarmayeh": {
    minimum: unavailable, products: unavailable, method: unavailable,
    deliveryCost: unavailable, makingCost: unavailable, shippingCost: unavailable,
    sources: [],
  },
  Daric: {
    minimum: unavailable,
    products: "شمش‌های ۱، ۲٫۵، ۵، ۱۰ و ۲۰ گرمی",
    method: "تحویل حضوری؛ ثبت درخواست با پشتیبانی؛ فقط به صاحب حساب",
    deliveryCost: "بسته به وزن و برند شمش؛ مبلغ در گالری محصول مشخص می‌شود",
    makingCost: unavailable,
    shippingCost: unavailable,
    sources: [
      { label: "سایت داریک", href: "https://daric.gold/" },
      { label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/daric/" },
    ],
  },
  Zarafza: {
    minimum: unavailable,
    products: "قطعات ۱ تا ۲۰ گرمی",
    method: "تحویل در شعب؛ پیک برای تهران و مشهد؛ آماده‌سازی تا یک هفته کاری",
    deliveryCost: unavailable,
    makingCost: "اجرت ضرب شمش دارد؛ مبلغ اعلام نشده",
    shippingCost: "هزینه پیک اعلام نشده",
    sources: [{ label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/zarafza/" }],
  },
  Zarpay: {
    minimum: unavailable,
    products: "شمش زربد تا ۲۰ گرم و قطعات پارسیان",
    method: "تحویل حضوری یا ارسال به نشانی؛ هزینه ارسال با مشتری است",
    deliveryCost: "آب‌شده: ۲٪ تا ۵ گرم، ۱٪ تا ۲۵ گرم، سپس ۰٫۵٪؛ شمش‌ها نرخ جداگانه دارند",
    makingCost: unavailable,
    shippingCost: "با مشتری؛ مبلغ ثابت اعلام نشده",
    sources: [{ label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/zarpay/" }],
  },
  Zarpin: {
    minimum: "نیم گرم",
    products: "شمش زربد: نیم، ۱، ۲٫۵، ۵ یا ۱۰ گرم",
    method: "تحویل حضوری در شعب زربد؛ ارسال درب منزل ندارد",
    deliveryCost: "کارمزد ضرب بر اساس وزن؛ مبلغ در صفحه درخواست تحویل نمایش داده می‌شود",
    makingCost: "کارمزد ضرب شمش زربد؛ هنگام ثبت درخواست مشخص می‌شود",
    shippingCost: "تحویل حضوری؛ ارسال درب منزل ممکن نیست",
    sources: [],
  },
  Ecogold: {
    minimum: "نیم گرم",
    products: "طلای آب‌شده یا شمش؛ وزن هنگام درخواست انتخاب می‌شود",
    method: "تحویل حضوری در تهران یا ارسال امن به سراسر ایران؛ آماده‌سازی از یک روز کاری",
    deliveryCost: "از ۰٫۵٪؛ بر اساس وزن و در زمان درخواست مشخص می‌شود",
    makingCost: unavailable,
    shippingCost: "از ۱۵۰٬۰۰۰ تومان",
    sources: [{ label: "مرکز شفافیت اکوگلد", href: "https://ecogold.ir/transparency" }],
  },
  Digikala: {
    minimum: "۵٫۲۵ گرم موجودی برای شمش ۵ گرمی",
    products: "شمش ۵ گرمی؛ برای وزن بیشتر، مضرب ۵ گرم",
    method: "ارسال پستی به سراسر ایران",
    deliveryCost: unavailable,
    makingCost: "اجرت ضرب همان ۲۵۰ میلی‌گرم است",
    shippingCost: unavailable,
    sources: [{ label: "ایران‌بروکر", href: "https://iranbroker.net/gold_platform/digikala-gold/" }],
  },
};

function row(title, value) {
  const wrap = document.createElement("div");
  const dt = document.createElement("dt");
  const dd = document.createElement("dd");
  dt.textContent = title;
  dd.textContent = value || unavailable;
  wrap.append(dt, dd);
  return wrap;
}

function section(title, rows) {
  const group = document.createElement("section");
  group.className = "provider-info-section";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const list = document.createElement("dl");
  list.className = "provider-info-list";
  list.append(...rows);
  group.append(heading, list);
  return group;
}

function ensureDialog() {
  let dialog = document.getElementById("provider-info-dialog");
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.id = "provider-info-dialog";
  dialog.className = "provider-info-dialog";
  dialog.setAttribute("aria-labelledby", "provider-info-title");
  dialog.innerHTML = '<div class="provider-info-header"><div><span class="provider-info-beta">بتا · دریافت فیزیکی</span><h2 id="provider-info-title"></h2></div><form method="dialog"><button class="provider-info-close" type="submit" aria-label="بستن پنجره">×</button></form></div><div class="provider-info-content"></div><div class="provider-info-sources"><span>— یعنی این مورد در منبع پیدا نشد.</span><div class="provider-info-source-links"></div></div>';
  document.body.append(dialog);
  return dialog;
}

function showProviderInfo(button) {
  const site = button.dataset.providerInfo;
  const info = providerInfo[site] || {};
  const dialog = ensureDialog();
  dialog.querySelector("h2").textContent = button.dataset.providerInfoLabel || site;
  const content = dialog.querySelector(".provider-info-content");
  content.replaceChildren(
    section("شرایط دریافت", [
      row("حداقل خرید آنلاین", info.minimumPurchase),
      row("حداقل موجودی لازم برای درخواست", info.minimum),
      row("محصول‌ها و وزن‌ها", info.products),
      row("روش دریافت", info.method),
    ]),
    section("هزینه‌های دریافت", [
      row("کارمزد تحویل", info.deliveryCost),
      row("هزینه ساخت و بسته‌بندی", info.makingCost),
      row("ارسال", info.shippingCost),
    ]),
  );
  const links = dialog.querySelector(".provider-info-source-links");
  links.replaceChildren();
  for (const { href, label } of info.sources || []) {
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = label;
    links.append(a);
  }
  if (!dialog.open) dialog.showModal();
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-provider-info]");
  if (button) showProviderInfo(button);
});
