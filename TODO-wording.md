# Wording changes — TODO

Copy changes requested on 2026-12-15. Each item was applied as its own commit.

## Still open

Each of these is flagged on the page itself: a dashed orange outline with a "قرار مطلوب" / "Decision needed" button that opens a note describing the question.

- [ ] **Pain point `تدفع أقساط زائدة؟`** — a change was requested but no replacement wording was given. The current text is still shown.
- [ ] **FAQ answer 3, `ماذا يحدث عند تقديم مطالبة تأمين؟`** — the new answer was left empty. The current answer is still shown.
- [ ] **Closing call to action under the FAQ** — it replaced the policy-switching question. The button reads `ابدأ الآن - اطلب عرض سعر مجاناً` / "Get started - request a free quote" and leads to the quote form; both the wording and the target are placeholders.
- [ ] **Engineering insurance description** — taken from the reference site as asked, but there it is the same text as property insurance. Decide whether it gets a description of its own.
- [ ] **Images for four cards** — corporate personal accident, corporate engineering, individual loan repayment protection, and marine & cargo (its picture was removed on request). Their banners are empty.
- [ ] **Corporate `تأمين الحوادث الشخصية` description** — long next to the other cards. Decide whether to shorten it, and to what wording.
- [ ] **Hero company line** — now under the headline in gold, Arabic in Amiri. This was a first try at the font; confirm or pick another.

## Before go-live

- [ ] Remove the review markers: every `data-decision` attribute in `index.html` and `en/index.html`, the "Review markers" block at the end of `script.js`, and the "Review markers" block at the end of `styles.css`.

## Done

### Hero
- [x] Full stop removed from the headline (both languages).
- [x] Company line `أوبتيمم بيرفورمانس - وسيط تأمين مرخّص في مصر` / "Optimum Performance - Licensed Insurance Brokerage in Egypt" sits under the headline in gold, without the gold dash. Spelled `أوبتيمم` to match the rest of the site.

### FRA wording
- [x] `ومنظمة` removed in all four places (hero pill, FAQ licence answer, FRA strip, footer). English: "and regulated" removed from the same four.

### Pain points
- [x] `ثغرات في الوثيقة لا تعلم عنها؟` → `تفاصيل في الوثيقة لا تعلم عنها؟`

### Services — existing cards
- [x] Subtitle: `تحمي` → `تؤمّن` (confirmed)
- [x] Home: `تغطية تأمينية لمنزلك وممتلكاتك ضد الحريق والسرقة والكوارث الطبيعية.`
- [x] Car: `يوفر تأمين السيارات حماية شاملة ضد مخاطر الطرق وحوادث السرقة، وتأمين ضد الغير.` (the full stop in the middle became a comma)
- [x] Property: `تغطية شاملة للأصول والممتلكات والسيارات ضد الحريق والكوارث الطبيعية والأضرار غير المتوقعة.`
- [x] Employee benefits: `وأسنان` → `متكاملة`
- [x] Marine & cargo: `احمِ` → `تأمين على`
- [x] Liability and cyber: `احمِ` → `أمّن`

### Services — new cards
Descriptions from https://optimum-website-k696.vercel.app/#services, in both languages, and each added to the quote form's insurance-type list.
- [x] Corporate: `تأمين الحوادث الشخصية`
- [x] Corporate: `التأمين الهندسي`
- [x] Individual: `تأمين ضمان مخاطر عدم السداد`

### How we work
- [x] Subtitle → `منظومة عمل متكاملة`
- [x] Step 1 title → `تحليل المخاطر`
- [x] Step 3 → `نتولى الأوراق والتفاصيل.`
- [x] English step 3 → "We finalize your policy and handle paperwork."

### Partners / testimonials
- [x] `نفاوض` → `نتفاوض`
- [x] CTA → `انضم لأكثر من 200 شركة من عملائنا`
- [x] `في البلد` removed

### FAQ
- [x] Answer 1 rewritten (what a broker is).
- [x] Answer 2 rewritten (fees), with the spelling corrected.
- [x] Answer 4: `(FRA) برقم قيد ٩١، منذ أكتوبر 2019` links to the FRA licence card (both languages).
- [x] Policy-switching question removed and replaced by a closing call to action (both languages).

### English page
Every change above is mirrored in `en/index.html`, with the Arabic rewording translated. The exceptions are the two items still showing their old text (the overpaying pain point and FAQ answer 3) and `نتفاوض`, a grammar fix with no English equivalent.
