# AZPOS — خريطة المشروع (اقرأ دي بدل ما تقرا الكود كله)

## قواعد العمل مع صاحب المشروع
- اتكلم عربي مصري، ومختصر. عدّل المطلوب بس. متقراش الملفات كلها: ادخل على المكان من الجدول تحت واستخدم `grep -n "function اسم"`.
- **كل طلب تعديل = تحديث جديد:** زوّد رقم الـ patch في `package.json` (1.0.1 ← 1.0.2…)، وضيف سطر في `CHANGELOG.md`، واكتب ملاحظات التحديث في `build/release-notes.md`.
- **في الآخر اسأل:** "رفع فقط ولا نشر لكل العملاء؟"
  - رفع فقط = commit عادي.
  - نشر = **عنوان** الـ commit (السطر الأول بس) فيه `[publish]`. متكتبش `[publish]` في وصف الـ commit لو مش عايز تنشر، والـ CI بيبني وينشر Release والعملاء بيوصلهم التحديث.
  - (رفع الـ tags من بيئة Claude بيترفض، فاستخدم `[publish]`.)
- بعد أي تعديل: `node scripts/build-html.js`، وبعدين الاختبارات (تحت).
- متضيفش dependencies إلا للضرورة. الواجهة Vanilla JS من غير مكتبات.

## التشغيل والاختبار
| أمر | الوظيفة |
|---|---|
| `node scripts/build-html.js` | يجمع `app/` في `dist/index.html` و`AZPOS.html` (ملف واحد) ويحط رقم الإصدار |
| `node scripts/run-electron-node.js tests/db.test.js` | اختبار قاعدة البيانات |
| `node tests/e2e.test.js` | اختبار الواجهة والشغل كله (+80 اختبار، بيدوس على الأزرار) |
| `xvfb-run -a node tests/electron.test.js` | اختبار الديسكتوب: SQLite وطباعة ESC/POS وإعادة التشغيل |
| `npx electron-builder --win zip --x64` | بناء ويندوز على Linux (`afterPack` بيجيب مكتبة SQLite بتاعة ويندوز) |
| `npm run release` | سكريبت تفاعلي: إصدار جديد؟ ملاحظات؟ رفع فقط ولا نشر؟ |

## خريطة الملفات (كل الـ JS متجمع في scope واحد بالترتيب ده)
| الملف | فيه إيه |
|---|---|
| `app/js/core.js` | **`PERM_GROUPS`/`PERMS`/`STAFF_PERMS`** (الصلاحيات التفصيلية: شاشات `p_*` وإعدادات `set:*`)، و`validPhone custByPhone upsertCustomer` (العملاء)، و`migrate()` (ترقية بيانات الإصدارات القديمة)، و أدوات (`$ esc fmt money uid sum`)، والتخزين (`Store` ديسكتوب/IndexedDB، و`persist/unpersist/flush`)، و`PERMS` والصلاحيات (`can`، و`requirePerm` = موافقة مدير بالـ PIN)، و`toast/modal/askText/confirmBox`، والصور (`pickImage`)، و**`seedData`** (بيانات أول تشغيل)، و`COLS` (أسماء الجداول)، والـ getters (`prod item uom cat ord zone table otype curSession`) |
| `app/js/orders.js` | منطق الطلب: `newOrder totals lineTotal addProduct setQty recordVoid`، و**الوصفات** (`hasRecipe convQty recipeCost productCost recipeNeeds itemMove consumeRecipe`)، و`stockOK`، والمطبخ (`kitchenDiff sendKitchen`، بدون تكرار بمفتاح `order.id:version`)، و`moveLines mergeOrders`، و`finalizeOrder` (الدفع وخصم المخزون)، و`createRefund`، و`stockMove` (مخزون المنتجات المباشر)، و`sessionCash` |
| `app/js/print.js` | قوالب الطباعة (`receiptBody kitchenBody paperCSS doc`)، و`printersFor(role,o)`، و`queueJob/runJob` (سجل الطباعة وإعادة المحاولة)، و`printReceipt printKitchenTicket printHTMLDoc openDrawer` |
| `app/js/pos.js` | شاشة الكاشير: `renderPOS` (شريط الأزرار `.abar`)، و`drawCats drawGrid` (مربعات الأقسام ثم المنتجات)، و`configure` (الإضافات والملاحظات)، و`drawOrder` (لوحة الطلب)، و`moreMenu` (قائمة ⋯)، و`dropMenu`، والخصم والقسيمة والفاقد والنادل وملاحظة المطبخ، و`moveDialog splitDialog transferTable`، والطاولات (`renderFloor tapTable`)، والدفع (`startPay renderPayment payAdd payKey payQuick validatePay`)، و`renderReceipt` |
| `app/js/session.js` | `goStart` (شاشة البداية حسب `settings.startPage`)، و`renderLogin` (اختيار المستخدم)، و`login lockScreen`، و**`renderHome`** (الداشبورد: بيفتح جلسة، وفيه الخانات، وبيتحقق من التحديث)، و`renderSession` (الصندوق)، و`openSession cashMove closeSessionDialog`، و**`printZ`** (تقرير نهاية الجلسة) |
| `app/js/back.js` | **`renderSessions`** (الجلسات ← طلباتها) و**`renderCustomers custEdit addrForm addrDel openCustomer custStats`** (ملفات العملاء)، و الطلبات (`renderOrders orderPanel orderMore ordersFilter advance assignDriver`)، و`orderDetails reprint kReprint refundDialog printRefund`، والمطبخ KDS (`renderKitchen ticketDone`)، و**المخزون** (`renderInventory stockDialog itemForm`)، والتقارير (`REPORTS reportData reportHTML renderReports`)، والسائقين (`renderDrivers`) |
| `app/js/settings.js` | `SET_MENU` (القائمة الجانبية)، و`SCREENS.{app,prefs,printers,payments,types,tables,products,categories,stockCats,stockItems,uoms,mods,coupons,delivery,users,roles,tax,logs,data,about}`، و`crud()` (جدول قابل للتعديل)، و`printerForm productForm` (فيه محرر الوصفة `drawRec`)، و`modForm userForm clearTx` |
| `app/js/app.js` | `PAGES` والراوتر `go/render`، و`navDrawer`، و`applyTheme`، واختصارات الكيبورد، و`boot`، و**`checkUpdates updateDialog`** (بعد 15 ثانية وعند فتح الداشبورد) |
| `app/styles.css` | كل التصميم (لون أساسي `--blue`، ممكن يتغير من التفضيلات) |
| `electron/main.js` | النافذة، والـ IPC لقاعدة البيانات، والنسخ الاحتياطي والاستعادة، والطباعة (`printJob`: ويندوز صامت، أو LAN ESC/POS بصورة نقطية، وزوم لعرض الورق)، والتحديثات (`upd:check/download/install`، electron-updater من GitHub Releases) |
| `electron/db.js` | SQLite: جداول `docs(col,id,data)` و`files` (الصور) و`meta`، و`apply(ops)` في transaction واحدة |
| `electron/escpos.js` | تحويل الصورة لأوامر ESC/POS، والقص، والدرج، و`sendRaw` |
| `.github/workflows/build.yml` | اختبارات، ثم بناء ويندوز. `[publish]` في رسالة الـ commit = نشر للعملاء |

## نموذج البيانات (S = state، وكل مجموعة جدول في `docs`)
- **المنتجات:** `products{id,name,cat,price,cost,image,barcode,track,stock,mods[],recipe[{item,qty,uom}]}`. لو فيها recipe، التكلفة من الوصفة والخصم بيبقى من الخامات.
- **المخزن:** `stockItems{id,name,cat→stockCats,uom,cost(متوسط),stock,min}` و`uoms{id,name,cat,ratio}` و`stockLog` (فيه `iid` للخامة أو `pid` للمنتج).
- **الطلبات:** `orders{state open|paid|cancelled, stage, lines[{id,pid,name,price,cost,qty,mods,note,disc}], kitchen{version,sent}, tickets[], payments[], log[]}`.
- **العملاء:** `customers{id=phone,phone,name,addresses[{id,label,address,zone}],notes,createdAt}`. والطلب بيشيل `cust{phone,name,address,zone,addrId,driver,found}`.
- **باقي المجموعات:** `sessions{moves[]}`، و`returns`، و`voids`، و`printers{role,conn,ip,cats,types}`، و`orderTypes{kind}`، و`floors`، و`tables`، و`users{pin=sha256}`، و`roles{perms}`.

## اتعمل
- v1.0.0: النظام كامل (راجع `docs/ANALYSIS.md`).
- v1.0.1: التحقق من التحديثات + سكريبت الإصدار + تقرير نهاية الجلسة تلقائي وزرار إعادة طباعة + خامات وأقسام مخزن ووحدات قياس ووصفات وتكلفة من الوصفة ومتوسط التكلفة عند الاستلام + تقرير استهلاك الخامات.

- v1.0.2 (منشور): خط Cairo مدمج (`app/fonts` ← `build-html.js`)، وإصلاح صورة المنتج (`.pimg`)، وشاشة البداية، وصلاحيات تفصيلية، وشاشة الجلسات، وملفات العملاء بأكتر من عنوان، والتحقق من الموبايل والبحث، وترقية البيانات القديمة.
- v1.0.3: اللوجو (`app/img/logo.webp` ← `LOGO`، و`build/icon.png/.ico`)، والشاشة الافتتاحية `#splash` (`hideSplash` في app.js، أقل مدة 2.7 ثانية)، وفتح ملء الشاشة في `main.js`. والنشر بيعتمد على **عنوان** الـ commit بس.
- للبناء المحلي على Linux: `npx electron-builder --win zip --x64 -c.win.signAndEditExecutable=false` (أيقونة الـ exe بتتحط في بناء الـ CI على ويندوز).
- v1.0.4: إصلاح الترقية: `permsV` **مش في defaults** (عشان الـ merge مع defaults كان بيخبّي إن الداتا قديمة)، والجديد بيتحط بعد الـ seed بس. والمدير بياخد أي صلاحية جديدة تلقائي. واللوجو PNG، و`app.disableHardwareAcceleration()`.
- ⚠ أي إعداد بيستخدم كعلامة ترقية **متتحطوش في `seedData().settings`**.
- v1.0.5: إعدادات كل نوع طلب جوه `orderTypes` (`tableRequired askGuests serviceRate custStep`) وبتتقري بـ `tableReq(t) custBefore(t) svcRate(t)`، والافتراضي `settings.defaultType` ← `defaultType()`. وعميل الدليفري في نافذة (`custDialog`) والفاتورة فيها `custLine` بس. وإصلاح الصور في Electron: `.prod>.pimg{width:100%}` (الزرار بـ flex في Chromium 130 مكانش بيمطّ العرض). والترقية `typesV`.
- v1.0.6: **مفاتيح الميزات** `settings.features` و`feat(k)` و`FEATURES` (في core). الصفحات `renderPurchases purchaseForm paySupplier supBalance` و`renderExpenses expenseForm` و`renderDashboard` في back.js. والتقارير ليها عمود ثالث في `REPORTS` باسم الميزة (`repOK`). والولاء: `settings.loyalty{earnPer,pointValue,minRedeem}` و`redeemPoints` و`o.pointsUsed/pointsDisc/pointsEarned` و`customer.points`. والعروض: `offers` و`activeOffer offerDisc` (بتتطبق في `addProduct` كخصم سطر). ووصفة الإضافات: `option.recipe` و`modOpt modRecs` و`recipeDialog` (محرر وصفة مشترك). والدفع النقدي للمورد أو المصروف بيتسجل سحب في الجلسة (`cashOut`).
- ⚠ `modal()` بيعمل blur للعنصر النشط الأول (عشان الـ change ميكسرش الـ DOM). والبيانات الجديدة (fresh) بتعدّي كمان على `migrate()`.

## باقي / أفكار
- تشغيل أكتر من جهاز على الشبكة (سيرفر LAN): شاشة مطبخ على جهاز تاني.
- التحديث التلقائي محتاج المستودع **Public**، أو مستودع Releases عام منفصل. لو المستودع Private، العملاء مش هيقدروا يحمّلوا.
