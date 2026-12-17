/* المتميزون — v2.js
   Loaded after the inline script in index.html. Everything lives inside one IIFE so it never
   collides with the page's globals ($, el, load, save, words, lines, canvas, gen, locked …). */
(()=>{'use strict';
const OFF='هذه الميزة تحتاج إلى اتصال بالإنترنت';
const need=['file','prev','next','pn','ocr','trBtn','st','page','guideBtn','chatBtn','themeBtn','badge','dur','mic','ex','send','q','drawer','msgs','voice','grpZoom','tourOverlay','tourSpot','tourTooltip','tourTitle','tourText','tourCount','tourSkip','tourPrev','tourNext','welcome','startTour','lock','act','toast'];
need.forEach(id=>document.getElementById(id)||console.warn('[mz] missing #'+id));
try{navigator.storage?.persist?.()}catch{}

/* ───────── 1) Offline activation persistence ───────── */
const DAY=864e5,FOREVER=9e15;
const cachedSub=()=>{const s=load('sub',null);if(!s||!s.active)return null;
 const now=Math.max(Date.now(),load('seen',0));
 if(s.exp<=now)return{expired:true};
 return{s,days:Math.max(1,Math.ceil((s.exp-now)/DAY))}};
const tick=()=>{const n=Date.now();if(n>load('seen',0))save('seen',n)};tick();setInterval(tick,6e4);
function showBadge(s,days){$('#badge').hidden=!!(s.owner||s.free);$('#badge').textContent=s.paid?`مشترك: ${days} يوم`:`التجربة: ${days} من 7 أيام`}
const _lock=window.lock;
/* The page's own verify() calls lock('تعذر التحقق…') when the network is down: ignore that if a valid cached activation exists */
window.lock=function(msg){
 if(String(msg).startsWith('تعذر التحقق')){const c=cachedSub();if(c&&!c.expired){useCached(c);return}}
 _lock(msg)};
function useCached(c){locked=false;$('#lock').classList.remove('on');showBadge(c.s,c.days)}
window.verify=async function(code){
 if(code&&!navigator.onLine)return toast(OFF);
 try{
  const r=await fetch('/api/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({device,code})});
  if(!r.ok)throw 0;const d=await r.json();
  if(code&&!d.ok)return toast(d.message);
  save('sub',{active:!!d.active,paid:!!d.paid,owner:!!d.owner,free:!!d.free,days:d.days,exp:(d.owner||d.free)?FOREVER:Date.now()+(+d.days||0)*DAY,at:Date.now()});
  showBadge(d,d.days);
  if(d.active){locked=false;$('#lock').classList.remove('on');if(code)toast('تم التفعيل')}
  else window.lock('انتهت الفترة المتاحة. جدّد لتتابع.')}
 catch{
  const c=cachedSub();
  if(c&&!c.expired)return useCached(c);
  if(c?.expired)return window.lock('انتهت الفترة المتاحة. جدّد لتتابع.');
  if(code)return toast('تعذر الاتصال بالخادم، حاول مرة أخرى');
  if(preview){$('#badge').textContent='معاينة: 7 من 7 أيام';return}
  _lock('تعذر التحقق من الاشتراك. تأكد من الإنترنت ثم أعد تحميل الصفحة.')}};

/* ───────── Online-only guard (AI chat, "اشرح لي", live tutor, page translation) ───────── */
window.mzRequireOnline=fn=>(...a)=>{if(!navigator.onLine){toast(OFF);return}return fn(...a)};
const _ai=window.ai;window.ai=async function(...a){if(!navigator.onLine)throw Error(OFF);return _ai(...a)};
const _talk=window.talk;window.talk=function(t){if(!navigator.onLine){toast(OFF);return}return _talk(t)};
$('#send').onclick=()=>{if(busy)return;const t=$('#q').value.trim();if(!t)return;if(!navigator.onLine)return toast(OFF);talk(t);$('#q').value=''};
{const m=$('#mic').onclick;$('#mic').onclick=function(...a){if(!live&&!navigator.onLine)return toast(OFF);return m.apply(this,a)}}
{const t=$('#trBtn').onclick;$('#trBtn').onclick=function(...a){if(!translated&&!navigator.onLine&&!document.querySelectorAll('.tr').length)return toast(OFF);return t.apply(this,a)}}
const net=()=>document.body.classList.toggle('offline',!navigator.onLine);net();
addEventListener('offline',()=>{net();toast('أنت غير متصل — القارئ والترجمة السريعة والبطاقات تعمل بدون إنترنت')});
addEventListener('online',()=>{net();toast('عاد الاتصال بالإنترنت');window.verify()});

/* ───────── 2) Local OCR with Tesseract.js (files are cached by sw.js the first time OCR is used) ───────── */
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let tp=null,progCb=null;
const loadScript=src=>new Promise((ok,no)=>{if(window.Tesseract)return ok();const s=document.createElement('script');s.src=src;s.crossOrigin='anonymous';s.onload=ok;s.onerror=()=>no(Error('تعذر تحميل قارئ النصوص'));document.head.append(s)});
function getWorker(){if(!tp)tp=(async()=>{await loadScript(TESS);return Tesseract.createWorker('eng',1,{logger:m=>{if(m.status==='recognizing text')progCb?.(m.progress)}})})().catch(e=>{tp=null;throw e});return tp}
window.ocr=async function(){const g=gen;if(!canvas)return;const btn=$('#ocr');btn.disabled=true;
 try{
  if(!navigator.onLine&&!load('ocrReady',false))throw Error('قراءة النص من الصور تحتاج اتصالاً بالإنترنت مرة واحدة فقط لتحميل ملفاتها، وبعدها تعمل بدون إنترنت');
  status('جارٍ تجهيز قارئ النصوص…');
  const w=await getWorker();if(g!==gen)return;
  progCb=p=>{if(g===gen)status(`جارٍ استخراج النص… ${Math.round(p*100)}%`)};
  const{data}=await w.recognize(canvas);progCb=null;if(g!==gen)return;
  if(!Array.isArray(data.lines))throw Error('تعذر استخراج النص من هذه الصورة');
  save('ocrReady',true);
  const k=parseFloat(canvas.style.width)/canvas.width;
  document.querySelectorAll('.ln,.tr').forEach(e=>e.remove());lines=[];translated=false;$('#trBtn').setAttribute('aria-pressed',false);
  for(const l of data.lines){const t=l.text.replace(/\s+/g,' ').trim();if(t.length<2||l.confidence<35)continue;const b=l.bbox;addLine(t,b.x0*k,b.y0*k,(b.x1-b.x0)*k,(b.y1-b.y0)*k*.9)}
  status(lines.length?'اكتمل استخراج النص':'لم يُعثر على نص في هذه الصورة')}
 catch(e){progCb=null;if(g===gen)status(e.message)}
 finally{btn.disabled=false}};
$('#ocr').onclick=()=>window.ocr();

/* ───────── 3) Local dictionary + medical morphology ───────── */
/*DICT-START*/
const GEN=`the=(أداة التعريف) ال;a=(أداة نكرة) أحد;an=(أداة نكرة) أحد;and=و;or=أو;but=لكن;if=إذا;of=من / لـ;in=في;on=على;at=عند;to=إلى;for=لأجل / لـ;with=مع;without=بدون;by=بواسطة;from=من;into=إلى داخل;as=كـ / مثل;than=من (للمقارنة);that=الذي / أن;this=هذا;these=هذه;those=تلك;which=الذي;who=من / الذي;what=ماذا;when=عندما;where=أين / حيث;why=لماذا;how=كيف;is=يكون / هو;are=يكونون / هم;was=كان;were=كانوا;be=يكون;been=كان;have=يملك / لديه;has=لديه;had=كان لديه;do=يفعل;does=يفعل;did=فعل;can=يستطيع;could=استطاع / يمكن;may=قد / يجوز;might=ربما;must=يجب;should=ينبغي;will=سوف;would=سوف;not=ليس / لا;no=لا;yes=نعم;all=كل / جميع;some=بعض;any=أي;each=كل واحد;both=كلاهما;other=آخر;another=آخر;more=أكثر;most=الأكثر / معظم;less=أقل;least=الأقل;many=كثير;much=كثير;few=قليل;several=عدة;only=فقط;also=أيضاً;very=جداً;too=أيضاً / مفرط;so=لذلك;then=ثم;there=هناك;here=هنا;it=هو / هي (لغير العاقل);its=خاصّته;they=هم;their=خاصتهم;we=نحن;our=خاصتنا;you=أنت;your=خاصتك;he=هو;she=هي;his=خاصته;her=خاصتها;i=أنا;my=خاصتي;me=أنا (مفعول);above=فوق;below=تحت;between=بين;after=بعد;before=قبل;during=أثناء;within=داخل;through=عبر;over=فوق / أكثر من;under=تحت;about=حول;per=لكل;up=أعلى;down=أسفل;high=مرتفع;low=منخفض;normal=طبيعي;abnormal=غير طبيعي;large=كبير;small=صغير;big=كبير;long=طويل;short=قصير;new=جديد;old=قديم / مسن;early=مبكر;late=متأخر;first=أول;second=ثاني;third=ثالث;last=آخر;main=رئيسي;major=رئيسي / كبير;minor=ثانوي / صغير;common=شائع;rare=نادر;severe=شديد;mild=خفيف;moderate=متوسط;acute=حاد;chronic=مزمن;rapid=سريع;slow=بطيء;fast=سريع;good=جيد;bad=سيئ;poor=ضعيف;strong=قوي;weak=ضعيف;important=مهم;significant=مهم / ذو دلالة;possible=ممكن;likely=مرجح;often=غالباً;usually=عادةً;sometimes=أحياناً;always=دائماً;never=أبداً;now=الآن;today=اليوم;again=مرة أخرى;same=نفس;different=مختلف;similar=مشابه;patient=مريض;patients=مرضى;doctor=طبيب;physician=طبيب;nurse=ممرض / ممرضة;hospital=مستشفى;clinic=عيادة;disease=مرض;illness=اعتلال / مرض;condition=حالة;symptom=عَرَض;sign=علامة;treatment=علاج;therapy=علاج;drug=دواء;medication=دواء;medicine=طب / دواء;medical=طبي;dose=جرعة;test=فحص / اختبار;exam=فحص;examination=فحص;diagnosis=تشخيص;result=نتيجة;results=نتائج;cause=سبب;effect=تأثير;risk=خطر;factor=عامل;rate=معدل;level=مستوى;pressure=ضغط;pain=ألم;cough=سعال;body=جسم;organ=عضو;tissue=نسيج;cell=خلية;cells=خلايا;system=جهاز / نظام;function=وظيفة;structure=بنية;process=عملية;response=استجابة;reaction=تفاعل;disorder=اضطراب;injury=إصابة;wound=جرح;surgery=جراحة;operation=عملية جراحية;procedure=إجراء;history=تاريخ مرضي / تاريخ;age=عمر;male=ذكر;female=أنثى;child=طفل;children=أطفال;adult=بالغ;infant=رضيع;woman=امرأة;man=رجل;people=ناس;life=حياة;death=موت;health=صحة;care=رعاية;study=دراسة;lecture=محاضرة;chapter=فصل;page=صفحة;table=جدول;figure=شكل;value=قيمة;number=رقم / عدد;time=وقت;day=يوم;week=أسبوع;month=شهر;year=سنة;hour=ساعة;minute=دقيقة;water=ماء;oxygen=أكسجين;air=هواء;food=طعام;protein=بروتين;fat=دهون;sugar=سكر;salt=ملح;vitamin=فيتامين;gene=مورّث (جين);cancer=سرطان;tumor=ورم;virus=فيروس;bacteria=بكتيريا;immune=مناعي;allergy=حساسية;beat=نبضة / نبض;enlargement=تضخم;sweat=تعرق;confusion=ارتباك / تخليط ذهني;record=يسجّل / سجل;electrical=كهربائي;activity=نشاط;increase=يزيد / زيادة;decrease=ينقص / نقص;occur=يحدث;lead=يؤدي;show=يُظهر;indicate=يدل على;suggest=يقترح;require=يتطلب;include=يشمل;contain=يحتوي;produce=ينتج;release=يُفرز / يُطلق;measure=يقيس;treat=يعالج;prevent=يمنع / يقي;develop=يتطور;remain=يبقى;become=يصبح;make=يصنع;use=يستخدم;give=يعطي;take=يأخذ;see=يرى;find=يجد;found=وُجد;know=يعرف;call=يسمّي;known=معروف;mean=يعني;refer=يشير;describe=يصف;define=يعرّف;associated=مرتبط;related=متعلق;due=بسبب;following=التالي / بعد;disease=مرض;symptoms=أعراض;signs=علامات;drugs=أدوية;organs=أعضاء;vessels=أوعية`;
const MED=`gastroenteritis|التهاب المعدة والأمعاء|inflammation of the stomach and intestines;osteoarthritis|فصال عظمي (التهاب العظم والمفصل)|degenerative joint disease;cardiomyopathy|اعتلال عضلة القلب|disease of the heart muscle;tachycardia|تسارع القلب|heart rate above 100 beats per minute;bradycardia|بطء القلب|heart rate below 60 beats per minute;cardiomegaly|تضخم القلب|enlargement of the heart;myocarditis|التهاب عضلة القلب|inflammation of the heart muscle;pericarditis|التهاب التامور|inflammation of the sac around the heart;endocarditis|التهاب شغاف القلب|inflammation of the inner lining of the heart;hepatomegaly|تضخم الكبد|enlargement of the liver;hepatitis|التهاب الكبد|inflammation of the liver;nephritis|التهاب الكلية|inflammation of the kidney;gastritis|التهاب المعدة|inflammation of the stomach lining;hypoglycemia|نقص سكر الدم|abnormally low blood glucose;hyperglycemia|ارتفاع سكر الدم|abnormally high blood glucose;hypertension|ارتفاع ضغط الدم|persistently high blood pressure;hypotension|انخفاض ضغط الدم|abnormally low blood pressure;tachypnea|تسارع التنفس|abnormally rapid breathing;dyspnea|ضيق التنفس|difficult or labored breathing;apnea|انقطاع النفس|temporary absence of breathing;pneumonia|التهاب رئوي|infection that inflames the air sacs of the lungs;bronchitis|التهاب الشعب الهوائية|inflammation of the bronchi;arthritis|التهاب المفاصل|inflammation of the joints;osteoporosis|هشاشة العظام|loss of bone density;encephalitis|التهاب الدماغ|inflammation of the brain;meningitis|التهاب السحايا|inflammation of the meninges;neuropathy|اعتلال الأعصاب|disease or damage of the nerves;appendicitis|التهاب الزائدة الدودية|inflammation of the appendix;appendectomy|استئصال الزائدة الدودية|surgical removal of the appendix;cholecystectomy|استئصال المرارة|surgical removal of the gallbladder;tonsillectomy|استئصال اللوزتين|surgical removal of the tonsils;colonoscopy|تنظير القولون|examination of the colon with a scope;endoscopy|التنظير الداخلي|looking inside the body with a scope;laparoscopy|تنظير البطن|keyhole examination of the abdomen;tracheostomy|فغر القصبة الهوائية|surgical opening into the trachea;dermatitis|التهاب الجلد|inflammation of the skin;leukemia|ابيضاض الدم (سرطان الدم)|cancer of the white blood cells;anemia|فقر الدم|low red blood cells or hemoglobin;leukocytosis|كثرة الكريات البيضاء|increase in white blood cells;thrombocytopenia|نقص الصفيحات الدموية|low platelet count;erythrocyte|كرية دم حمراء|red blood cell;leukocyte|كرية دم بيضاء|white blood cell;thrombosis|تخثّر (جلطة دموية)|formation of a blood clot in a vessel;hemorrhage|نزف;hematoma|ورم دموي (تجمّع دموي);ischemia|نقص التروية الدموية|reduced blood supply to tissue;infarction|احتشاء|tissue death from lack of blood supply;atherosclerosis|تصلب الشرايين العصيدي;arteriosclerosis|تصلب الشرايين;aneurysm|أمّ الدم (توسع الشريان);edema|وذمة (تورم);hypoxia|نقص الأكسجة;cyanosis|زرقة الجلد;jaundice|يرقان;diabetes|السكري;carcinoma|سرطان (ورم خبيث ظهاري);lymphoma|ورم لمفي;sarcoma|ساركوما (ورم خبيث في النسيج الضام);melanoma|ورم ميلانيني;neoplasm|ورم (نمو غير طبيعي);metastasis|نقائل (انتشار الورم);biopsy|خزعة;prognosis|إنذار (توقع سير المرض);etiology|مسببات المرض;pathology|علم الأمراض;syndrome|متلازمة;anesthesia|تخدير;analgesic|مسكّن للألم;antibiotic|مضاد حيوي;antipyretic|خافض للحرارة;anticoagulant|مضاد للتخثر;diuretic|مدرّ للبول;vaccine|لقاح;inflammation|التهاب;infection|عدوى;fracture|كسر;sepsis|إنتان (تسمم الدم);dysphagia|عسر البلع;dysuria|عسر التبول;polyuria|كثرة التبول;oliguria|قلة البول;hematuria|بيلة دموية|blood in the urine;proteinuria|بيلة بروتينية|protein in the urine;hemoptysis|نفث الدم;hematemesis|قيء دموي;melena|براز أسود قطراني;diarrhea|إسهال;constipation|إمساك;nausea|غثيان;vomiting|قيء;fever|حمى;pyrexia|حمى;dyspepsia|عسر الهضم;cirrhosis|تشمّع الكبد;splenomegaly|تضخم الطحال;pancreatitis|التهاب البنكرياس;cholecystitis|التهاب المرارة;colitis|التهاب القولون;cystitis|التهاب المثانة;tonsillitis|التهاب اللوزتين;sinusitis|التهاب الجيوب الأنفية;otitis|التهاب الأذن;rhinitis|التهاب الأنف;laryngitis|التهاب الحنجرة;pharyngitis|التهاب البلعوم;conjunctivitis|التهاب الملتحمة;ophthalmology|طب العيون;cardiology|طب القلب;neurology|طب الأعصاب;nephrology|طب الكلى;hematology|طب الدم;oncology|طب الأورام;dermatology|طب الأمراض الجلدية;pediatrics|طب الأطفال;psychiatry|الطب النفسي;radiology|الأشعة;cardiac|قلبي;hepatic|كبدي;renal|كلوي;pulmonary|رئوي;cerebral|دماغي;gastric|معدي;cutaneous|جلدي;electrocardiogram|مخطط كهربية القلب (ECG)|recording of the heart's electrical activity;echocardiogram|مخطط صدى القلب|ultrasound image of the heart;electroencephalogram|مخطط كهربية الدماغ|recording of the brain's electrical activity;angiography|تصوير الأوعية الدموية;hemoglobin|هيموغلوبين;glucose|جلوكوز (سكر الدم);insulin|إنسولين;hormone|هرمون;artery|شريان;vein|وريد;capillary|شعيرة دموية;ventricle|بطين;atrium|أذين;aorta|الأبهر;valve|صمام;heart|قلب;liver|كبد;kidney|كلية;lung|رئة;brain|دماغ;spleen|طحال;stomach|معدة;intestine|أمعاء;bladder|مثانة;bone|عظم;muscle|عضلة;joint|مفصل;skin|جلد;blood|دم;nerve|عصب;pancreas|بنكرياس;gallbladder|مرارة;thyroid|الغدة الدرقية;myocardium|عضلة القلب;myocardial|متعلق بعضلة القلب;electrolyte|شاردة (إلكتروليت);platelet|صفيحة دموية;lymph|لمف;antibody|جسم مضاد;antigen|مستضد;pathogen|عامل ممرض;toxin|سمّ;hypoxemia|نقص أكسجين الدم`;
const PRE=`tachy|fast|تسارع;brady|slow|بطء;hypo|deficient|نقص;hyper|excessive|فرط;dys|abnormal|عسر;poly|many|كثرة;oligo|few|قلة;peri|around|حول;endo|inside|داخل;epi|upon|فوق;sub|under|تحت;supra|above|فوق;inter|between|بين;intra|within|داخل;hemi|half|نصف;pan|all|شمول;neo|new|جديد;anti|against|مضاد;macro|large|كبر;micro|small|صغر;mega|large|ضخامة;retro|backward|خلف;trans|across|عبر;extra|outside|خارج;ab|away from|بعيداً عن;an|without|غياب;a|without|غياب;eu|normal|طبيعي;dia|through|عبر;para|beside|بجانب;pre|before|قبل;post|after|بعد;semi|half|شبه;auto|self|ذاتي;hetero|different|مختلف;homo|same|متماثل;uni|one|أحادي;bi|two|ثنائي;tri|three|ثلاثي`;
const ROO=`card|heart|قلب;hepat|liver|كبد;nephr|kidney|كلية;ren|kidney|كلية;gastr|stomach|معدة;enter|intestine|أمعاء;col|colon|قولون;cyst|bladder|مثانة;cholecyst|gallbladder|مرارة;chol|bile|صفراء;pancreat|pancreas|بنكرياس;splen|spleen|طحال;pulmon|lung|رئة;pneum|lung|رئة;bronch|bronchus|شعب هوائية;trache|trachea|قصبة هوائية;laryng|larynx|حنجرة;pharyng|pharynx|بلعوم;rhin|nose|أنف;ot|ear|أذن;ophthalm|eye|عين;ocul|eye|عين;cephal|head|رأس;enceph|brain|دماغ;cerebr|cerebrum|مخ;neur|nerve|عصب;mening|meninges|سحايا;dermat|skin|جلد;derm|skin|جلد;cutane|skin|جلد;oste|bone|عظم;arthr|joint|مفصل;my|muscle|عضلة;myel|marrow|نخاع;chondr|cartilage|غضروف;thorac|chest|صدر;cost|rib|ضلع;angi|vessel|وعاء دموي;arteri|artery|شريان;phleb|vein|وريد;hemat|blood|دم;hem|blood|دم;cyt|cell|خلية;leuk|white|أبيض;erythr|red|أحمر;thromb|clot|جلطة;glyc|sugar|سكر;gluc|glucose|جلوكوز;lip|fat|دهون;lith|stone|حصاة;onc|tumor|ورم;carcin|cancer|سرطان;path|disease|مرض;psych|mind|نفس;ur|urine|بول;mast|breast|ثدي;hyster|uterus|رحم;odont|tooth|سن;gingiv|gums|لثة;gloss|tongue|لسان;stomat|mouth|فم;vas|vessel|وعاء`;
const SUF=`itis|inflammation of the {r}|التهاب {r}|التهاب;megaly|enlargement of the {r}|تضخم {r}|تضخم;ectomy|surgical removal of the {r}|استئصال {r} جراحياً|استئصال جراحي;ostomy|surgical opening into the {r}|فغر {r}|فغر (فتحة جراحية);otomy|surgical incision of the {r}|شق {r} جراحياً|شق جراحي;plasty|surgical repair of the {r}|رأب {r}|رأب (ترميم جراحي);scopy|visual examination of the {r}|تنظير {r}|تنظير;graphy|imaging of the {r}|تصوير {r}|تصوير;gram|record of the {r}|مخطط {r}|مخطط / تسجيل;pathy|disease of the {r}|اعتلال {r}|اعتلال;algia|pain in the {r}|ألم {r}|ألم;dynia|pain in the {r}|ألم {r}|ألم;osis|abnormal condition of the {r}|حالة مرضية في {r}|حالة مرضية;oma|tumor of the {r}|ورم {r}|ورم;emia|{p} {r} in the blood|{p} {r} في الدم|حالة في الدم;aemia|{p} {r} in the blood|{p} {r} في الدم|حالة في الدم;uria|{p} {r} in the urine|{p} {r} في البول|في البول;penia|deficiency of {r}|نقص {r}|نقص;cytosis|increase in {r} cells|زيادة خلايا {r}|زيادة الخلايا;rrhagia|bleeding from the {r}|نزف {r}|نزف;rrhage|bleeding from the {r}|نزف {r}|نزف;rrhea|discharge from the {r}|سيلان {r}|سيلان / تدفق;lysis|breakdown of the {r}|انحلال {r}|انحلال;ologist|specialist in the {r}|اختصاصي {r}|اختصاصي;logy|study of the {r}|علم {r}|علم / دراسة;pnea|{p} breathing|{p} التنفس|التنفس;trophy|growth of the {r}|نمو {r}|نمو / تغذية;plegia|paralysis of the {r}|شلل {r}|شلل;cyte|{r} cell|خلية {r}|خلية;ia|{p} {r} condition|{p} {r}|حالة / اضطراب;ic|relating to the {r}|متعلق بـ{r}|صفة: متعلق بـ;al|relating to the {r}|متعلق بـ{r}|صفة: متعلق بـ`;
const tbl=(s,f)=>s.split(';').map(x=>f(x.split('|'))).sort((a,b)=>b.k.length-a.k.length);
const G=new Map(GEN.split(';').map(e=>{const i=e.indexOf('=');return[e.slice(0,i),e.slice(i+1)]}));
const M=new Map(MED.split(';').map(e=>{const[k,ar,en]=e.split('|');return[k,{ar,en:en||''}]}));
const PRES=tbl(PRE,([k,en,ar])=>({k,en,ar})),ROOTS=tbl(ROO,([k,en,ar])=>({k,en,ar})),SUFS=tbl(SUF,([k,en,ar,sh])=>({k,en,ar,sh}));
function roots(b,d=0){if(!b)return[];if(d>3)return null;
 for(const r of ROOTS){if(!b.startsWith(r.k))continue;const rest=b.slice(r.k.length),m=rest.match(/^(io|[aeiouy])/),tries=m?[rest.slice(m[0].length),rest]:[rest];
  for(const t of tries){const x=roots(t,d+1);if(x)return[r,...x]}}
 return null}
function fill(t,p,r){return t.replace('{p}',p||'').replace('{r}',r||'').replace(/\s+/g,' ').trim()}
function analyze(w){if(w.length<6)return null;
 for(const s of SUFS){if(!w.endsWith(s.k)||w.length<=s.k.length+1)continue;const rest=w.slice(0,-s.k.length);
  for(const p of[null,...PRES]){if(p&&!rest.startsWith(p.k))continue;const rs=roots(p?rest.slice(p.k.length):rest);
   if(!rs||(!rs.length&&!(p&&!s.en.includes('{r}'))))continue;
   const rEn=rs.map(r=>r.en).join(' and '),ar=[rs.map(r=>'ال'+r.ar).join(' و')];
   let en=fill(s.en,p?.en,rEn),arT=fill(s.ar,p?.ar,ar.join(' '));
   if(p&&!s.en.includes('{p}')){en+=` (${p.en})`;arT+=` (${p.ar})`}
   return{en,ar:arT,prefix:p?`${p.k}- (${p.ar})`:'',root:rs.map(r=>`${r.k} (${r.ar})`).join(' + '),suffix:`-${s.k} (${s.sh})`}}}
 return null}
function stems(w){const c=[w];
 if(w.endsWith('ies'))c.push(w.slice(0,-3)+'y');if(w.endsWith('es'))c.push(w.slice(0,-2));if(w.endsWith('s'))c.push(w.slice(0,-1));
 if(w.endsWith('ied'))c.push(w.slice(0,-3)+'y');if(w.endsWith('ed'))c.push(w.slice(0,-2),w.slice(0,-1));
 if(w.endsWith('ing')){const b=w.slice(0,-3);c.push(b,b+'e');if(/(.)\1$/.test(b))c.push(b.slice(0,-1))}
 if(w.endsWith('ly'))c.push(w.slice(0,-2));if(w.endsWith('ness'))c.push(w.slice(0,-4));
 return c}
function localLookup(word){const w=word.toLowerCase().replace(/[^a-z]/g,'');if(!w)return null;
 let med=null,gen=null;
 for(const s of stems(w)){if(M.has(s)){med=M.get(s);break}if(G.has(s)){gen=G.get(s);break}}
 if(gen)return{ar:gen,en:'',prefix:'',root:'',suffix:'',med:false};
 const an=analyze(w);
 if(med)return{ar:med.ar,en:med.en||an?.en||'',prefix:an?.prefix||'',root:an?.root||'',suffix:an?.suffix||'',med:true};
 return an?{ar:an.ar,en:an.en,prefix:an.prefix,root:an.root,suffix:an.suffix,med:true}:null}
/*DICT-END*/
window.mzDict={localLookup,analyze};

window.lookup=async function(t){
 const word=t.textContent.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g,'');if(!word)return;cur=word;say(word);
 const same=w=>w.word.toLowerCase()===word.toLowerCase(),old=words.find(same);
 if(old){delete old.hideW;delete old.hideT;save('words',words)}
 if(old?.ar&&old.src!=='local'&&old.en!=null)return showTip(t,old);
 const loc=localLookup(word),on=navigator.onLine;
 if(loc){const b={word,en:loc.en,ar:loc.ar,prefix:loc.prefix,root:loc.root,suffix:loc.suffix,src:'local'};
  showTip(t,b);words=[b,...words.filter(w=>!same(w))];save('words',words)}
 else if(!on)return showTip(t,{word,ar:'لا توجد ترجمة محلية لهذه الكلمة — اتصل بالإنترنت لترجمتها'});
 else showTip(t,old||{word});
 if(!on||(loc&&!loc.med))return; /* plain words stay instant & local; medical terms get the Gemini upgrade when online */
 try{const raw=await ask(`Medical terminology analyzer for Arabic medical students. Word: ${JSON.stringify(word)}. Return ONLY JSON {"en":"","ar":"","prefix":"","root":"","suffix":""}. "en": short English definition of the whole word. "ar": precise Arabic medical meaning of the whole word. Fill "prefix", "root", "suffix" ONLY if it is a genuine compound Greek/Latin medical term (e.g. Tachycardia, Hepatomegaly, Nephritis); for general words or non-compound names leave all three "". Format each filled part as "morpheme (المعنى بالعربية)" and leave absent parts "". Never put labels inside the values.`,true);
  const a=JSON.parse(raw.replace(/```json|```/g,'').trim()),str=k=>typeof a[k]==='string'?a[k].trim():'';
  if(!str('ar'))throw Error('لم تنجح الترجمة، حاول مرة أخرى');
  const o={word,en:str('en'),ar:str('ar'),prefix:str('prefix'),root:str('root'),suffix:str('suffix'),src:'ai'};
  words=[o,...words.filter(w=>!same(w))];save('words',words);if(cur===word)showTip(t,o)}
 catch(e){if(!loc&&cur===word)showTip(t,{word,ar:e instanceof SyntaxError?'لم تنجح الترجمة، حاول مرة أخرى':e.message})}};

/* ───────── Zoom controls (#grpZoom) ───────── */
{const pg=$('#page'),wrap=el('div');wrap.id='pageWrap';wrap.style.cssText='overflow:auto;direction:ltr;max-width:100%';pg.before(wrap);wrap.append(pg);
 let z=+load('zoom',1)||1;
 const setZ=v=>{z=Math.max(.6,Math.min(2.5,Math.round(v*10)/10));pg.style.zoom=z;$('#zoomVal').textContent=Math.round(z*100)+'%';save('zoom',z)};
 const mk=(id,txt,label,fn)=>{const b=el('button','',txt);b.id=id;b.title=label;b.setAttribute('aria-label',label);b.style.minWidth='40px';b.onclick=fn;return b};
 $('#grpZoom').append(mk('zoomOut','−','تصغير',()=>setZ(z-.1)),mk('zoomVal','100%','الحجم الأصلي',()=>setZ(1)),mk('zoomIn','+','تكبير',()=>setZ(z+.1)));setZ(z)}

/* ───────── Demo page: real, visible, tappable text (no OCR needed) ───────── */
let demoCanvas=null;
const DEMO=['Cardiology Lecture 1','Tachycardia is a heart rate above 100 beats per minute.','Hepatomegaly means enlargement of the liver.','Myocarditis is inflammation of the heart muscle.','Hypoglycemia causes sweating and confusion.','The electrocardiogram records electrical activity.'];
function drawDemo(){const W=width();newPage(W,330);demoCanvas=canvas;const f=Math.max(13,Math.min(20,W/42));
 DEMO.forEach((text,i)=>{const s=el('span','ln'),y=24+i*48;s.style.cssText=`left:12px;top:${y}px;font-size:${f}px;line-height:1.5;color:#0f172a;font-weight:${i?400:600}`;
  for(const part of text.split(/(\s+)/))s.append(/[A-Za-z]/.test(part)?el('span','w',part):part);$('#page').append(s);
  let h=f;if(s.offsetWidth>W-24){h=f*(W-24)/s.offsetWidth;s.style.fontSize=h+'px'}
  lines.push({text,x:12,y,w:s.offsetWidth,h})})}
drawDemo();
document.fonts?.ready.then(()=>{if(canvas===demoCanvas&&!translated)drawDemo()});
{const run=window.ocr;window.ocr=()=>canvas===demoCanvas?status('هذه صفحة تجريبية بنص حقيقي: اضغط على أي كلمة مباشرة.'):run()}

/* ───────── Vertical swipe / mouse drag to turn pages ───────── */
{const box=$('#pageWrap');let st=null;
 document.documentElement.style.overscrollBehaviorY=document.body.style.overscrollBehaviorY='contain';
 /* touch: flip only if that edge of the page is already on screen, otherwise the swipe just scrolls */
 const begin=(x,y)=>{const r=box.getBoundingClientRect();st={x,y,t:Date.now(),top:r.top>=-4,bottom:r.bottom<=innerHeight+4}};
 const finish=(x,y,touch)=>{const s=st;st=null;if(!s)return;const dx=x-s.x,dy=y-s.y;
  if(Math.abs(dy)<70||Math.abs(dy)<Math.abs(dx)*1.8||(touch&&(Date.now()-s.t>700||!(dy<0?s.bottom:s.top))))return;
  if(!pdf)return toast('ارفع ملف PDF للتنقل بين الصفحات بالسحب');
  const d=dy<0?1:-1;if(pageNo+d<1||pageNo+d>pdf.numPages)return;
  hideTip();hideEx();$(d>0?'#next':'#prev').click();if(box.getBoundingClientRect().top<0)box.scrollIntoView({block:'start'})};
 box.addEventListener('touchstart',e=>{if(e.touches.length>1||String(getSelection()).trim())return st=null;begin(e.touches[0].clientX,e.touches[0].clientY)},{passive:true});
 box.addEventListener('touchend',e=>finish(e.changedTouches[0].clientX,e.changedTouches[0].clientY,true),{passive:true});
 box.addEventListener('touchcancel',()=>st=null);
 /* mouse: drag from blank space; dragging on text still selects it */
 box.addEventListener('mousedown',e=>{if(e.button||e.target.closest('.ln,.tr'))return;e.preventDefault();getSelection().removeAllRanges();begin(e.clientX,e.clientY)});
addEventListener('mouseup',e=>finish(e.clientX,e.clientY,false));
let wt=0;box.addEventListener('wheel',e=>{if(!pdf||e.ctrlKey||Math.abs(e.deltaY)<25||Date.now()-wt<450)return;const r=box.getBoundingClientRect();if(e.deltaY>0&&r.bottom<=innerHeight+8){e.preventDefault();wt=Date.now();hideTip();hideEx();$('#next').click();box.scrollIntoView({block:'start'})}else if(e.deltaY<0&&r.top>=-8){e.preventDefault();wt=Date.now();hideTip();hideEx();$('#prev').click()}},{passive:false})}
/* ───────── Jump-to-page input (between السابقة and التالية) ───────── */
{const nx=$('#next');
if(nx&&!$('#jumpBox')){
  const g=document.createElement('span');g.id='jumpBox';
  g.style.cssText='display:inline-flex;align-items:center;gap:6px;margin:0 6px;direction:rtl';
  const inp=document.createElement('input');
  inp.type='number';inp.id='jumpPg';inp.min='1';inp.inputMode='numeric';inp.placeholder='رقم الصفحة';
  inp.setAttribute('aria-label','رقم الصفحة');
  inp.style.cssText='width:92px;padding:6px 8px;border-radius:8px;border:1px solid rgba(128,128,128,.45);background:transparent;color:inherit;font:inherit;text-align:center';
  const go=document.createElement('button');go.id='jumpGo';go.type='button';go.textContent='انتقال';
  const jump=()=>{
    if(!pdf)return toast('ارفع ملف PDF للانتقال بين الصفحات');
    const n=parseInt(inp.value,10);
    if(!n||n<1||n>pdf.numPages)return toast(`اكتب رقماً من 1 إلى ${pdf.numPages}`);
    if(n===pageNo){inp.value='';return}
    hideTip();hideEx();
    try{if(n>pageNo){pageNo=n-1;$('#next').click()}else{pageNo=n+1;$('#prev').click()}}
    catch(e){return toast('تعذر الانتقال إلى هذه الصفحة')}
    inp.value='';inp.blur()};
  go.onclick=jump;
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();jump()}});
  g.append(inp,go);nx.before(g);
  const pr=nx.parentElement;if(pr){pr.style.flexWrap='wrap';pr.style.justifyContent=pr.style.justifyContent||'center'}
}}

/* ───────── ⇅ Swipe tip in the first-time welcome modal ───────── */
{const w=$('#welcome'),sb=$('#startTour');
if(w&&sb&&!w.querySelector('#swipeTip')){
  const tip=document.createElement('div');tip.id='swipeTip';
  tip.textContent='⇅ تقليب الصفحات بالسحب: اسحب الصفحة للأعلى للانتقال للصفحة التالية، أو للأسفل للعودة للصفحة السابقة بكل سهولة.';
  tip.style.cssText='margin:12px 0;padding:10px 12px;border-radius:12px;background:rgba(37,99,235,.12);border:1px solid rgba(37,99,235,.5);font-weight:600;line-height:1.8;text-align:right;direction:rtl';
  const a=sb.parentElement&&sb.parentElement.querySelectorAll('button').length>1?sb.parentElement:sb;
  a.before(tip)}}

/* ───────── Spotlight-tour step for the swipe gesture on the viewer ───────── */
Object.assign($('#pageWrap').dataset,{tour:'4.6',tourTitle:'⇅ تقليب الصفحات بالسحب',tourText:'اسحب الصفحة للأعلى للانتقال للصفحة التالية، أو للأسفل للعودة للصفحة السابقة بكل سهولة.'});

/* ───────── Reload once when a new version takes over (never while a file is open) ───────── */
if(navigator.serviceWorker?.controller)navigator.serviceWorker.addEventListener('controllerchange',()=>{if(canvas===demoCanvas)location.reload()},{once:true});

/* ───────── 4) Button spotlight tour ───────── */
/* Targets for the side panel and the pager */
Object.assign($('#grpZoom').dataset,{tour:'1.5',tourTitle:'التكبير والتصغير',tourText:'كبّر الصفحة أو صغّرها، واضغط النسبة للعودة إلى 100%.'});
{const p=document.querySelector('.pager').dataset;p.tour='4.5';p.tourText='استخدم السابقة والتالية فوق الصفحة، أو اسحب الصفحة للأعلى للتالية وللأسفل للسابقة.'}
const T={i:0,steps:[],on:false};
const place=()=>{if(!T.on)return;const t=T.steps[T.i];if(!t)return;
 const r=t.getBoundingClientRect(),pad=6,S=$('#tourSpot'),B=$('#tourTooltip');
 S.style.left=r.left-pad+'px';S.style.top=r.top-pad+'px';S.style.width=r.width+pad*2+'px';S.style.height=r.height+pad*2+'px';
 const w=B.offsetWidth,h=B.offsetHeight,below=r.bottom+pad+12+h+8<=innerHeight,left=Math.max(12,Math.min(r.left+r.width/2-w/2,innerWidth-w-12));
 B.dataset.side=below?'bottom':'top';B.style.left=left+'px';B.style.top=Math.max(8,below?r.bottom+pad+12:r.top-pad-12-h)+'px';
 B.style.setProperty('--ax',Math.max(14,Math.min(w-26,r.left+r.width/2-left-6))+'px')};
function tourShow(i){T.i=i;const t=T.steps[i];t.scrollIntoView({block:'center',inline:'nearest'});
 $('#tourTitle').textContent=t.dataset.tourTitle||'';$('#tourText').textContent=t.dataset.tourText||'';
 $('#tourCount').textContent=`${i+1} / ${T.steps.length}`;$('#tourPrev').disabled=i===0;$('#tourNext').textContent=i===T.steps.length-1?'إنهاء':'التالي';
 $('#tourOverlay').classList.add('on');$('#tourTooltip').classList.add('on');$('#tourOverlay').setAttribute('aria-hidden','false');
 place();requestAnimationFrame(place);$('#tourNext').focus({preventScroll:true})}
function tourEnd(){T.on=false;$('#tourOverlay').classList.remove('on');$('#tourTooltip').classList.remove('on');$('#tourOverlay').setAttribute('aria-hidden','true');save('tourDone',true);$('#guideBtn').focus({preventScroll:true})}
function tourStart(){T.steps=[...document.querySelectorAll('[data-tour]')].sort((a,b)=>a.dataset.tour-b.dataset.tour);if(!T.steps.length)return;
 $('#drawer').classList.remove('on');document.querySelector('nav button')?.click();T.on=true;tourShow(0)}
$('#tourNext').onclick=()=>T.i>=T.steps.length-1?tourEnd():tourShow(T.i+1);
$('#tourPrev').onclick=()=>T.i>0&&tourShow(T.i-1);
$('#tourSkip').onclick=tourEnd;
document.addEventListener('mz:tour',tourStart);
addEventListener('keydown',e=>{if(!T.on)return;if(e.key==='Escape')tourEnd();else if(e.key==='ArrowLeft')$('#tourNext').click();else if(e.key==='ArrowRight')$('#tourPrev').click()});
addEventListener('resize',place);addEventListener('scroll',place,true);

window.verify();
})();
