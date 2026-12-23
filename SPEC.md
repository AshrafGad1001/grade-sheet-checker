# Grade Sheet Checker — v1 spec

أداة محلية (browser only) بتاخد شيت درجات المادة + كشف طلاب البوابة، تطابقهم بكود الطالب، وتطلعلك الفروقات قبل ما ترصد.

## Scope v1 (اللي هيتعمل دلوقتي)
1. Upload شيت الدرجات (xls/xlsx) — أي عدد شيتات، عمود كود + عمود درجة.
2. Upload كشف البوابة (نفس الملف أو ملف تاني) — كود الطالب + الاسم + المستوى.
3. مطابقة بالكود، وتقرير في 4 خانات:
   - مطابق وجاهز للرصد
   - على البوابة ومش في الشيت (سيبها فاضية)
   - في الشيت ومش على البوابة (مش هتترصد)
   - مكرر أو بياناته مش سليمة (محتاج قرار)
4. تعديل الدرجة في الجدول قبل التصدير.
5. تصدير ملف مراجعة (xlsx) + ملخص أرقام.

## Out of scope v1
- أي اتصال بالبوابة أو تسجيل دخول أو رفع أوتوماتيك.
- أي backend أو database. الملفات بتتعالج في المتصفح ومبتطلعش منه.
- أي تخزين دائم للبيانات.

## Stack
- Vite + React + TypeScript
- SheetJS (xlsx) لقراءة وكتابة الإكسل
- Tailwind (اختياري) للشكل
- Vitest لاختبارات المطابقة

## قواعد المطابقة والتحقق (مهمة — من ملفات حقيقية)
- الكود ممكن يكون مخزن رقم أو نص: حوّله لـ string، شيل المسافات، شيل الكسور العشرية الزايدة (.0).
- نفس الكود متكرر في الشيت بقيمتين مختلفتين → ما تختارش لوحدك، اعرضه في خانة "محتاج قرار" مع القيمتين.
- فرّق بين فاضي و 0: الفاضي "مش مرصود"، والـ0 درجة.
- الدرجة من 0 لـ40، وتقبل نصف درجة (0.5). أي قيمة بره المدى → خطأ.
- لو في الشيت أكتر من عمود درجة (Lab, حضور, Q1, Q2, M, إجمالي): خلي المستخدم يختار عمود الدرجة اللي هيترصد، واعرض الإجمالي للمراجعة بس.
- لو الإجمالي مش مطابق لمجموع الأجزاء → حذّر بس ما تعدلش.
- الأسماء مش مفتاح مطابقة. الكود بس.

## الشاشات
1. Upload: drag & drop للملفات، اختيار الشيت والعمودين.
2. Review: جدول بالـ4 خانات، بحث، فلتر، تعديل inline.
3. Export: تنزيل ملف المراجعة + أرقام الملخص.

## Acceptance
- ملف فيه 200 طالب، 199 مطابق وواحد على البوابة بس → التقرير يقول 199/1.
- كود متكرر بقيمتين → يظهر في "محتاج قرار" ومش بيتصدّر.
- كود مخزن رقم (420240098) يطابق كود مخزن نص.
- درجة 41 أو -1 → خطأ مش تصدير.
- فاضي ≠ 0.

## Folder structure
```
src/
  lib/parseWorkbook.ts     // قراءة الشيتات والأعمدة
  lib/normalizeCode.ts     // تنظيف الأكواد
  lib/match.ts             // المطابقة والتقرير
  lib/validate.ts          // قواعد الدرجات
  lib/exportReview.ts      // كتابة ملف المراجعة
  components/Upload.tsx
  components/ReviewTable.tsx
  components/Summary.tsx
  App.tsx
```

## First prompt for Antigravity
> Build a local-only React + TypeScript app (Vite) called Grade Sheet Checker, following SPEC.md exactly.
> Start with lib/normalizeCode.ts, lib/match.ts and lib/validate.ts plus Vitest tests using synthetic data only (no real student data).
> Then the three screens: Upload, Review, Export.
> Do not add a backend, auth, or any network calls. Do not store data.
> When done, run the tests and show me the results.

## ملاحظات
- استخدم بيانات وهمية في التطوير والاختبار. ممنوع تحط ملفات طلبة حقيقية في الريبو أو في أي أداة خارجية.
- لو هتستخدم Antigravity في كتابة الكود، خليه يشتغل ملف بملف وباختبارات، مش كله مرة واحدة.

## Clarifications
- Duplicate code with the same grade: merge it and show a warning.
- Duplicate code with different grades (same sheet or across sheets): "needs decision".
- Duplicate code in the portal list: "needs decision".
- Student on the portal and in the sheet but with an empty grade: a separate bucket "on portal, grade not recorded". Leave it empty; it is not a mismatch.
- Non-numeric grade (for example "غ"): "needs decision". Never convert it to 0.
- Valid grades are 0 to 40 in steps of 0.5, checked only on the selected grade column.
- Total check: the user selects which columns are parts of the total. If none are selected, skip the check.
- Inline edits are re-validated immediately. Entering a valid grade resolves a "needs decision" row, except portal duplicates.
- Codes written in Arabic-Indic digits are converted to Western digits before matching.
- Review file: one sheet per bucket, plus a summary sheet.
