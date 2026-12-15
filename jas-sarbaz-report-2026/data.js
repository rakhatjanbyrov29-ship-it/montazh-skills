/*
  ДАННЫЕ ПРЕЗЕНТАЦИИ «ЖАС САРБАЗ — 2026»
  Здесь меняются все тексты, цифры и фотографии. Дизайн трогать не нужно.

  • Текст — меняйте то, что в кавычках "...". Кавычки и запятые не удаляйте.
  • "—" означает «данные ещё не внесены» (показывается приглушённо).
  • Цифры: value: "128" — число плавно «досчитает» при показе слайда.
  • Фото: src — путь к файлу в папке assets/photos/.
           pos — какую часть фото показать: "50% 50%" центр, "50% 20%" ближе к верху.
  • bg — фон слайда (размытая копия из assets/bg/ с тем же именем файла).
*/
window.DECK = {
  meta: {
    title: "«Жас Сарбаз» — 2026 жылдық есеп",
    footer: "«Жас Сарбаз» • Қызылорда облысы филиалы"
  },
  slides: [
    {
      id: "title", theme: "dark", bg: "group-checkpoint",
      title: "ЖАС САРБАЗ",
      subtitle: "2026 ЖЫЛДЫҚ ЕСЕП",
      role: "«Жас Сарбаз» республикалық жасөспірімдер әскери-патриоттық қозғалысының Қызылорда облысы филиалының төрағасы",
      name: "М. ТҰРАҚ",
      place: "Астана • 2026",
      // Сюда поставьте индивидуальный портрет М. Тұрақ (вертикальное фото):
      portrait: { src: "assets/photos/group-berets-building.jpg", pos: "50% 40%" }
    },
    {
      id: "goals", theme: "light", bg: "lineup-classroom",
      title: "Мақсат пен міндеттер",
      items: [
        { icon: "shield", text: "Жастардың азаматтық жауапкершілігін қалыптастыру." },
        { icon: "book",   text: "Отанға, ел тарихына және ұлттық құндылықтарға құрметті нығайту." },
        { icon: "rise",   text: "Жасөспірімдердің білімін, тәртібін және қоғамдық белсенділігін дамыту." },
        { icon: "unity",  text: "Бірлік пен өзара сыйластық мәдениетін қалыптастыру." }
      ],
      photo: { src: "assets/photos/group-checkpoint.jpg", pos: "50% 45%" }
    },
    {
      id: "overview", theme: "dark", bg: "dining",
      title: "2026 жылы атқарылған негізгі жұмыстар",
      photos: [
        { src: "assets/photos/open-day-hall.jpg",          pos: "50% 55%", label: "Тәрбиелік кездесулер" },
        { src: "assets/photos/museum-group.jpg",           pos: "50% 45%", label: "Тарихи-танымдық іс-шаралар" },
        { src: "assets/photos/yurt-group.jpg",             pos: "50% 40%", label: "Қоғамдық жұмыстар" },
        { src: "assets/photos/official-meeting-flags.jpg", pos: "50% 55%", label: "Ынтымақтастық" }
      ]
    },
    {
      id: "numbers", theme: "dark", bg: "flag-hall",
      title: "Жыл қорытындысы — сандармен",
      stats: [
        { value: "—", label: "Өткізілген іс-шаралар саны" },
        { value: "—", label: "Қамтылған жасөспірімдер саны" },
        { value: "—", label: "Қозғалыс мүшелерінің саны" },
        { value: "—", label: "Қамтылған білім беру ұйымдарының саны" }
      ],
      note: "Сандық деректер нақтыланғаннан кейін толықтырылады"
    },
    {
      id: "quality", theme: "light", bg: "group-berets-building",
      title: "Сапалық көрсеткіштер",
      blocks: [
        { title: "Қоғамдық белсенділік",            result: "—" },
        { title: "Ұлттық құндылықтарды дәріптеу",   result: "—" },
        { title: "Жауапкершілік пен тәртіп",        result: "—" },
        { title: "Ұжымдық ынтымақтастық",           result: "—" }
      ],
      resultLabel: "Нақты нәтиже",
      photos: [
        { src: "assets/photos/lineup-classroom.jpg", pos: "50% 40%" },
        { src: "assets/photos/dining.jpg",           pos: "50% 45%" }
      ]
    },
    {
      id: "history", theme: "dark", bg: "museum-group",
      title: "Тарихи-танымдық іс-шаралар",
      subtitle: "Тарихты тану — ұлттық құндылықтарды құрметтеудің негізі",
      photos: [
        { src: "assets/photos/history-heroes-wall.jpg", pos: "50% 45%" },
        { src: "assets/photos/memorial-portrait.jpg",   pos: "62% 50%" },
        { src: "assets/photos/history-boards.jpg",      pos: "45% 45%" }
      ],
      eventLabel: "Іс-шара",
      event: "—",
      dateLabel: "Күні",
      date: "—"
    },
    {
      id: "education", theme: "light", bg: "open-day-hall",
      title: "Жастармен жүргізілген тәрбиелік жұмыстар",
      labels: { name: "Атауы", date: "Күні", desc: "Сипаттама" },
      cards: [
        { src: "assets/photos/barracks-bed.jpg",     pos: "50% 55%", name: "—", date: "—", desc: "—" },
        { src: "assets/photos/officer-explains.jpg", pos: "45% 45%", name: "—", date: "—", desc: "—" },
        { src: "assets/photos/lecture.jpg",          pos: "35% 45%", name: "—", date: "—", desc: "—" },
        { src: "assets/photos/handshake.jpg",        pos: "50% 55%", name: "—", date: "—", desc: "—" }
      ]
    },
    {
      id: "cooperation", theme: "dark", bg: "official-meeting-flags",
      title: "Кездесулер және ынтымақтастық",
      fields: [
        { label: "Кездесудің атауы",   value: "—" },
        { label: "Қатысушы ұйымдар",  value: "—" },
        { label: "Кездесу нәтижесі",  value: "—" }
      ],
      photo: { src: "assets/photos/official-cabinet-opening.jpg", pos: "50% 85%" },
      photo2: { src: "assets/photos/award-plaque.jpg", pos: "50% 38%" }
    },
    {
      id: "achievements", theme: "dark", bg: "official-cabinet-opening",
      title: "2026 жылдың негізгі жетістіктері",
      slotText: "Грамота, диплом немесе марапат фотосы",
      items: [
        { title: "—", desc: "—", photo: "" },
        { title: "—", desc: "—", photo: "" },
        { title: "—", desc: "—", photo: "" }
      ]
    },
    {
      id: "issues", theme: "light", bg: "yurt-group",
      title: "Өзекті мәселелер",
      blocks: [
        { num: "01", title: "Мәселе",              text: "—" },
        { num: "02", title: "Мәселенің себептері", text: "—" },
        { num: "03", title: "Шешу жолдары",        text: "—" }
      ]
    },
    {
      id: "plans", theme: "dark", bg: "lecture",
      title: "2027 жылға арналған ұсыныстар мен жоспарлар",
      chip: "Келісуге арналған ұсыныс",
      stages: [
        { step: "01", text: "Тарихи-танымдық жобаларды дамыту" },
        { step: "02", text: "Жастардың қоғамдық белсенділігін арттыруға бағытталған іс-шаралар" },
        { step: "03", text: "Білім беру ұйымдарымен ынтымақтастықты нығайту" },
        { step: "04", text: "Іс-шаралардың нәтижелілігін бағалау жүйесін жетілдіру" }
      ],
      note: "Ұсынылған бағыттар талқылауға арналған және әлі бекітілмеген"
    },
    {
      id: "final", theme: "dark", bg: "flag-hall",
      title: "НАЗАРЛАРЫҢЫЗҒА РАҚМЕТ!",
      lines: ["«Жас Сарбаз»", "Қызылорда облысы", "М. Тұрақ"],
      photo: { src: "assets/photos/flag-hall.jpg", pos: "50% 50%" }
    }
  ]
};
