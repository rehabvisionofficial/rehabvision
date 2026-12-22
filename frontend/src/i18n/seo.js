// =============================================================================
// seo.js — the home page's search description and the general questions of
// its FAQ, in all 8 app languages. Merged into the app strings by ui.js.
// Search engines and AI assistants quote these answers, so each one must make
// sense on its own and stay true to what the app does. The English ones also go
// into /llms.txt (seo/facts.js). Every language must have every key
// (directory.test.js checks). Have translations checked by a native speaker.
// faqCost(p, days): p = PLANS (billing/pricing.js), days = free first days.
// =============================================================================

export const SEO = {
  en: {
    metaDesc: 'Explore camera-guided home exercises, personalized movement targets and progress tracking for physiotherapists and patients in Lebanon.',
    faq: [
      ['What is RehabVision?', 'RehabVision is a web app for physiotherapy home exercises, made in Lebanon. A physiotherapist assigns exercises with safe movement ranges, the patient does them in front of a phone or laptop camera, and the app measures joint angles, counts good repetitions and sends the results to the physiotherapist.'],
      ['Is my video recorded or uploaded?', 'No. The camera image is analysed on your own device and is never saved or uploaded. What is stored and shared with your physiotherapist is your results, such as joint angles, repetition counts and dates, plus the pain scores, notes and messages you choose to add.'],
      ['What do I need to use it?', 'A phone or computer with a camera and a web browser. There is nothing to install and no sensors to wear.'],
      ['How do patients join?', 'Your physiotherapist sends you a personal invite link or code. You create a free account, open the invite, and your exercises appear with instructions and voice guidance.'],
      ['Which physiotherapists can use it?', 'Physiotherapists in Lebanon who are registered with the Order of Physiotherapists (OPTL). The RehabVision team checks their ID, OPTL card and degree before they can invite patients.'],
      ['Does it replace a physiotherapist?', 'No. RehabVision supports the exercises your physiotherapist chooses. It does not diagnose or prescribe, and its angle measurements are estimates.'],
    ],
    faqCostTitle: 'How much does RehabVision cost?',
    faqCost: (p) => `It is free for patients. Physiotherapists pay $${p.starter.price} a month for up to ${p.starter.maxPatients} active patients, $${p.growth.price} for up to ${p.growth.maxPatients} or $${p.practice.price} for up to ${p.practice.maxPatients}. Opening an account and exploring the demo are free. Regional discounts and financial aid can lower the price.`,
  },
  fr: {
    metaDesc: 'Faites à domicile les exercices prescrits par votre kinésithérapeute : la caméra de votre téléphone compte les bonnes répétitions et vérifie l’amplitude. Gratuit pour les patients.',
    faq: [
      ['Qu’est-ce que RehabVision ?', 'RehabVision est une application web d’exercices de kinésithérapie à domicile, créée au Liban. Le kinésithérapeute attribue des exercices avec une amplitude sûre, le patient les fait devant la caméra de son téléphone ou de son ordinateur, et l’application mesure les angles des articulations, compte les bonnes répétitions et envoie les résultats au kinésithérapeute.'],
      ['Ma vidéo est-elle enregistrée ou envoyée ?', 'Non. L’image de la caméra est analysée sur votre appareil ; elle n’est jamais enregistrée ni envoyée. Ce qui est conservé et partagé avec votre kinésithérapeute, ce sont vos résultats, comme les angles, le nombre de répétitions et les dates, ainsi que la douleur, les notes et les messages que vous choisissez d’ajouter.'],
      ['De quoi ai-je besoin ?', 'D’un téléphone ou d’un ordinateur avec une caméra et un navigateur web. Rien à installer, aucun capteur à porter.'],
      ['Comment les patients s’inscrivent-ils ?', 'Votre kinésithérapeute vous envoie un lien ou un code d’invitation personnel. Vous créez un compte gratuit, ouvrez l’invitation, et vos exercices apparaissent avec des instructions et un guidage vocal.'],
      ['Quels kinésithérapeutes peuvent l’utiliser ?', 'Les kinésithérapeutes au Liban inscrits à l’Ordre des physiothérapeutes (OPTL). L’équipe RehabVision vérifie leur pièce d’identité, leur carte OPTL et leur diplôme avant qu’ils puissent inviter des patients.'],
      ['Est-ce que cela remplace un kinésithérapeute ?', 'Non. RehabVision accompagne les exercices choisis par votre kinésithérapeute. Il ne pose pas de diagnostic, ne prescrit rien, et ses mesures d’angles sont des estimations.'],
    ],
    faqCostTitle: 'Combien coûte RehabVision ?',
    faqCost: (p) => `C’est gratuit pour les patients. Les kinésithérapeutes paient ${p.starter.price} $ par mois jusqu’à ${p.starter.maxPatients} patients actifs, ${p.growth.price} $ jusqu’à ${p.growth.maxPatients} ou ${p.practice.price} $ jusqu’à ${p.practice.maxPatients}. Créer un compte et découvrir la démo est gratuit. Des remises régionales et une aide financière peuvent réduire le prix.`,
  },
  ar: {
    metaDesc: 'قم بالتمارين المنزلية التي يحدّدها معالجك الفيزيائي، وكاميرا هاتفك تعدّ التكرارات الصحيحة وتتحقّق من مدى الحركة. مجاني للمرضى.',
    faq: [
      ['ما هو RehabVision؟', 'RehabVision تطبيق ويب لتمارين العلاج الفيزيائي في المنزل، صُنع في لبنان. يحدّد المعالج الفيزيائي التمارين ومداها الآمن، ويؤدّيها المريض أمام كاميرا الهاتف أو الحاسوب، فيقيس التطبيق زوايا المفاصل ويعدّ التكرارات الصحيحة ويرسل النتائج إلى المعالج.'],
      ['هل يُسجَّل الفيديو أو يُرفع؟', 'لا. تُحلّل صورة الكاميرا على جهازك ولا تُحفظ ولا تُرفع أبداً. ما يُحفظ ويُشارَك مع معالجك الفيزيائي هو نتائجك، مثل زوايا المفاصل وعدد التكرارات والتواريخ، إضافة إلى درجات الألم والملاحظات والرسائل التي تختار إضافتها.'],
      ['ماذا أحتاج لاستخدامه؟', 'هاتف أو حاسوب مزوّد بكاميرا ومتصفّح ويب. لا حاجة إلى تثبيت أي شيء ولا إلى ارتداء أجهزة استشعار.'],
      ['كيف ينضم المرضى؟', 'يرسل لك معالجك الفيزيائي رابط دعوة أو رمزاً شخصياً. تنشئ حساباً مجانياً وتفتح الدعوة، فتظهر تمارينك مع التعليمات والتوجيه الصوتي.'],
      ['من هم المعالجون الذين يمكنهم استخدامه؟', 'المعالجون الفيزيائيون في لبنان المسجّلون في نقابة المعالجين الفيزيائيين (OPTL). يتحقّق فريق RehabVision من هويتهم وبطاقة النقابة وشهادتهم قبل أن يتمكّنوا من دعوة المرضى.'],
      ['هل يحلّ محلّ المعالج الفيزيائي؟', 'لا. يدعم RehabVision التمارين التي يختارها معالجك الفيزيائي. وهو لا يشخّص ولا يصف علاجاً، وقياساته للزوايا تقديرية.'],
    ],
    faqCostTitle: 'كم يكلّف RehabVision؟',
    faqCost: (p) => `هو مجاني للمرضى. يدفع المعالجون الفيزيائيون ${p.starter.price}$ شهرياً لغاية ${p.starter.maxPatients} مرضى نشطين، أو ${p.growth.price}$ لغاية ${p.growth.maxPatients} مريضاً، أو ${p.practice.price}$ لغاية ${p.practice.maxPatients} مريضاً. إنشاء الحساب واستكشاف النسخة التجريبية مجانيان، ويمكن للخصومات المناطقية والمساعدة المالية أن تخفّض السعر.`,
  },
  hyw: {
    metaDesc: 'Տան մէջ ըրէք ձեր ֆիզիոթերափիսթին որոշած վարժութիւնները. հեռաձայնի տեսախցիկը կը համրէ ճիշդ կրկնութիւնները եւ կը ստուգէ շարժումի սահմանը։ Հիւանդներուն համար անվճար։',
    faq: [
      ['Ի՞նչ է RehabVision-ը', 'RehabVision-ը տան մէջ ֆիզիոթերափիի վարժութիւններու կայքային յաւելուած մըն է՝ պատրաստուած Լիբանանի մէջ։ Ֆիզիոթերափիսթը կ’որոշէ վարժութիւնները եւ անոնց ապահով սահմանը, հիւանդը զանոնք կ’ընէ հեռաձայնի կամ համակարգիչի տեսախցիկին առջեւ, իսկ յաւելուածը կը չափէ յօդերու անկիւնները, կը համրէ ճիշդ կրկնութիւնները եւ արդիւնքները կը ղրկէ ֆիզիոթերափիսթին։'],
      ['Տեսանիւթս կ’արձանագրուի՞ կամ կը վերբեռնուի՞', 'Ոչ։ Տեսախցիկին պատկերը կը վերլուծուի ձեր սարքին վրայ եւ երբեք չի պահուիր կամ վերբեռնուիր։ Կը պահուին եւ ձեր ֆիզիոթերափիսթին հետ կը բաժնուին ձեր արդիւնքները, ինչպէս յօդերու անկիւնները, կրկնութիւններու թիւն ու թուականները, նաեւ այն ցաւի աստիճանները, նշումներն ու նամակները, որ կ’ընտրէք աւելցնել։'],
      ['Ի՞նչ պէտք է զայն գործածելու համար', 'Տեսախցիկով հեռաձայն կամ համակարգիչ եւ կայքային զննարկիչ մը։ Ոչինչ պէտք է տեղադրել, ոչ ալ զգայարկ կրել։'],
      ['Հիւանդները ինչպէ՞ս կը միանան', 'Ձեր ֆիզիոթերափիսթը ձեզի կը ղրկէ անձնական հրաւէրի կապ կամ թիւ մը։ Կը ստեղծէք անվճար հաշիւ, կը բանաք հրաւէրը, եւ ձեր վարժութիւնները կ’երեւին ցուցմունքներով եւ ձայնային առաջնորդութեամբ։'],
      ['Ո՞ր ֆիզիոթերափիսթները կրնան գործածել', 'Լիբանանի ֆիզիոթերափիսթները, որոնք արձանագրուած են Ֆիզիոթերափիսթներու կարգին (OPTL)։ RehabVision-ի խումբը կը ստուգէ անոնց ինքնութիւնը, OPTL-ի քարտը եւ վկայականը, նախքան անոնք կարենան հիւանդ հրաւիրել։'],
      ['Կը փոխարինէ՞ ֆիզիոթերափիսթը', 'Ոչ։ RehabVision-ը կ’օժանդակէ ձեր ֆիզիոթերափիսթին ընտրած վարժութիւններուն։ Ան չի ախտորոշեր եւ դարման չի նշանակեր, իսկ անկիւններու չափումները մօտաւոր են։'],
    ],
    faqCostTitle: 'Ի՞նչ կ’արժէ RehabVision-ը',
    faqCost: (p) => `Հիւանդներուն համար անվճար է։ Ֆիզիոթերափիսթները ամսական կը վճարեն $${p.starter.price}՝ մինչեւ ${p.starter.maxPatients} գործօն հիւանդի համար, $${p.growth.price}՝ մինչեւ ${p.growth.maxPatients}, կամ $${p.practice.price}՝ մինչեւ ${p.practice.maxPatients}։ Հաշիւ բանալը եւ ցուցադրական տարբերակը փորձելը անվճար են, իսկ շրջանային զեղչերն ու նիւթական օժանդակութիւնը կրնան նուազեցնել գինը։`,
  },
  es: {
    metaDesc: 'Haz en casa los ejercicios que te asigna tu fisioterapeuta: la cámara del móvil cuenta las repeticiones buenas y comprueba tu rango de movimiento. Gratis para pacientes.',
    faq: [
      ['¿Qué es RehabVision?', 'RehabVision es una aplicación web de ejercicios de fisioterapia en casa, creada en el Líbano. El fisioterapeuta asigna ejercicios con un rango de movimiento seguro, el paciente los hace ante la cámara del móvil o del ordenador, y la aplicación mide los ángulos de las articulaciones, cuenta las repeticiones buenas y envía los resultados al fisioterapeuta.'],
      ['¿Se graba o se sube mi vídeo?', 'No. La imagen de la cámara se analiza en tu propio dispositivo y nunca se guarda ni se sube. Lo que se guarda y se comparte con tu fisioterapeuta son tus resultados, como los ángulos, las repeticiones y las fechas, y el dolor, las notas y los mensajes que decidas añadir.'],
      ['¿Qué necesito para usarla?', 'Un móvil u ordenador con cámara y un navegador web. No hay que instalar nada ni llevar sensores.'],
      ['¿Cómo se unen los pacientes?', 'Tu fisioterapeuta te envía un enlace o código de invitación personal. Creas una cuenta gratuita, abres la invitación y tus ejercicios aparecen con instrucciones y guía por voz.'],
      ['¿Qué fisioterapeutas pueden usarla?', 'Los fisioterapeutas del Líbano inscritos en el Colegio de Fisioterapeutas (OPTL). El equipo de RehabVision comprueba su identidad, su carné de la OPTL y su título antes de que puedan invitar a pacientes.'],
      ['¿Sustituye a un fisioterapeuta?', 'No. RehabVision apoya los ejercicios que elige tu fisioterapeuta. No diagnostica ni prescribe, y sus medidas de ángulos son estimaciones.'],
    ],
    faqCostTitle: '¿Cuánto cuesta RehabVision?',
    faqCost: (p) => `Es gratis para los pacientes. Los fisioterapeutas pagan ${p.starter.price} $ al mes por hasta ${p.starter.maxPatients} pacientes activos, ${p.growth.price} $ por hasta ${p.growth.maxPatients} o ${p.practice.price} $ por hasta ${p.practice.maxPatients}. Abrir una cuenta y explorar la demo es gratis. Los descuentos regionales y las ayudas económicas pueden reducir el precio.`,
  },
  de: {
    metaDesc: 'Mach die Übungen deiner Physiotherapie zu Hause: Die Handykamera zählt gute Wiederholungen und prüft deinen Bewegungsumfang. Für Patienten kostenlos.',
    faq: [
      ['Was ist RehabVision?', 'RehabVision ist eine Web-App für Physiotherapie-Übungen zu Hause, entwickelt im Libanon. Die Physiotherapie legt Übungen mit sicherem Bewegungsbereich fest, der Patient macht sie vor der Handy- oder Laptopkamera, und die App misst Gelenkwinkel, zählt gute Wiederholungen und schickt die Ergebnisse an die Physiotherapie.'],
      ['Wird mein Video aufgezeichnet oder hochgeladen?', 'Nein. Das Kamerabild wird auf deinem eigenen Gerät ausgewertet und nie gespeichert oder hochgeladen. Gespeichert und mit deiner Physiotherapie geteilt werden deine Ergebnisse, etwa Winkel, Wiederholungen und Daten, sowie die Schmerzwerte, Notizen und Nachrichten, die du hinzufügen möchtest.'],
      ['Was brauche ich dafür?', 'Ein Handy oder einen Computer mit Kamera und Webbrowser. Du musst nichts installieren und keine Sensoren tragen.'],
      ['Wie treten Patienten bei?', 'Deine Physiotherapie schickt dir einen persönlichen Einladungslink oder Code. Du erstellst ein kostenloses Konto, öffnest die Einladung, und deine Übungen erscheinen mit Anleitung und Sprachführung.'],
      ['Welche Physiotherapeuten können es nutzen?', 'Physiotherapeuten im Libanon, die bei der Physiotherapeutenkammer (OPTL) registriert sind. Das RehabVision-Team prüft Ausweis, OPTL-Karte und Abschluss, bevor sie Patienten einladen können.'],
      ['Ersetzt es die Physiotherapie?', 'Nein. RehabVision unterstützt die Übungen, die deine Physiotherapie auswählt. Es stellt keine Diagnosen und verschreibt nichts, und die Winkelmessungen sind Schätzwerte.'],
    ],
    faqCostTitle: 'Was kostet RehabVision?',
    faqCost: (p) => `Für Patienten ist es kostenlos. Physiotherapeuten zahlen ${p.starter.price} $ im Monat für bis zu ${p.starter.maxPatients} aktive Patienten, ${p.growth.price} $ für bis zu ${p.growth.maxPatients} oder ${p.practice.price} $ für bis zu ${p.practice.maxPatients}. Ein Konto und die Demo sind kostenlos. Regionale Rabatte und finanzielle Hilfe können den Preis senken.`,
  },
  it: {
    metaDesc: 'Fai a casa gli esercizi assegnati dal tuo fisioterapista: la fotocamera del telefono conta le ripetizioni corrette e controlla l’ampiezza del movimento. Gratis per i pazienti.',
    faq: [
      ['Che cos’è RehabVision?', 'RehabVision è un’app web per gli esercizi di fisioterapia a casa, creata in Libano. Il fisioterapista assegna esercizi con un intervallo di movimento sicuro, il paziente li fa davanti alla fotocamera del telefono o del computer, e l’app misura gli angoli delle articolazioni, conta le ripetizioni corrette e invia i risultati al fisioterapista.'],
      ['Il mio video viene registrato o caricato?', 'No. L’immagine della fotocamera viene analizzata sul tuo dispositivo e non viene mai salvata né caricata. Vengono salvati e condivisi con il tuo fisioterapista i tuoi risultati, come angoli, ripetizioni e date, oltre al dolore, alle note e ai messaggi che scegli di aggiungere.'],
      ['Che cosa mi serve per usarla?', 'Un telefono o un computer con fotocamera e un browser web. Non c’è nulla da installare e nessun sensore da indossare.'],
      ['Come si uniscono i pazienti?', 'Il tuo fisioterapista ti invia un link o un codice di invito personale. Crei un account gratuito, apri l’invito e i tuoi esercizi compaiono con istruzioni e guida vocale.'],
      ['Quali fisioterapisti possono usarla?', 'I fisioterapisti in Libano iscritti all’Ordine dei fisioterapisti (OPTL). Il team di RehabVision controlla documento, tessera OPTL e titolo di studio prima che possano invitare pazienti.'],
      ['Sostituisce il fisioterapista?', 'No. RehabVision supporta gli esercizi scelti dal tuo fisioterapista. Non fa diagnosi né prescrizioni, e le misure degli angoli sono stime.'],
    ],
    faqCostTitle: 'Quanto costa RehabVision?',
    faqCost: (p) => `È gratis per i pazienti. I fisioterapisti pagano ${p.starter.price} $ al mese fino a ${p.starter.maxPatients} pazienti attivi, ${p.growth.price} $ fino a ${p.growth.maxPatients} o ${p.practice.price} $ fino a ${p.practice.maxPatients}. Aprire un account ed esplorare la demo è gratuito. Sconti regionali e aiuti economici possono ridurre il prezzo.`,
  },
  tr: {
    metaDesc: 'Fizyoterapistinizin verdiği egzersizleri evde yapın: telefon kameranız doğru tekrarları sayar ve hareket açıklığınızı kontrol eder. Hastalar için ücretsiz.',
    faq: [
      ['RehabVision nedir?', 'RehabVision, Lübnan’da geliştirilen, evde fizyoterapi egzersizleri için bir web uygulamasıdır. Fizyoterapist egzersizleri güvenli hareket aralığıyla atar, hasta bunları telefon veya bilgisayar kamerasının önünde yapar, uygulama eklem açılarını ölçer, doğru tekrarları sayar ve sonuçları fizyoterapiste gönderir.'],
      ['Videom kaydediliyor veya yükleniyor mu?', 'Hayır. Kamera görüntüsü kendi cihazınızda analiz edilir; asla kaydedilmez veya yüklenmez. Saklanan ve fizyoterapistinizle paylaşılan; açılar, tekrarlar ve tarihler gibi sonuçlarınız ile eklemeyi seçtiğiniz ağrı puanları, notlar ve mesajlardır.'],
      ['Kullanmak için neye ihtiyacım var?', 'Kamerası ve web tarayıcısı olan bir telefon veya bilgisayar yeterli. Kurulacak bir şey ya da takılacak bir sensör yok.'],
      ['Hastalar nasıl katılır?', 'Fizyoterapistiniz size kişisel bir davet bağlantısı veya kodu gönderir. Ücretsiz hesap açar, daveti açarsınız; egzersizleriniz talimatlar ve sesli yönlendirmeyle görünür.'],
      ['Hangi fizyoterapistler kullanabilir?', 'Lübnan’da Fizyoterapistler Odası’na (OPTL) kayıtlı fizyoterapistler. RehabVision ekibi, hasta davet edebilmelerinden önce kimliklerini, OPTL kartlarını ve diplomalarını kontrol eder.'],
      ['Fizyoterapistin yerini alır mı?', 'Hayır. RehabVision, fizyoterapistinizin seçtiği egzersizleri destekler. Teşhis koymaz, tedavi yazmaz ve açı ölçümleri tahminidir.'],
    ],
    faqCostTitle: 'RehabVision ne kadar?',
    faqCost: (p) => `Hastalar için ücretsizdir. Fizyoterapistler ${p.starter.maxPatients} aktif hastaya kadar ayda ${p.starter.price} $, ${p.growth.maxPatients} hastaya kadar ${p.growth.price} $ veya ${p.practice.maxPatients} hastaya kadar ${p.practice.price} $ öder. Hesap açmak ve demoyu keşfetmek ücretsizdir; bölgesel indirimler ve maddi destek fiyatı düşürebilir.`,
  },
}
