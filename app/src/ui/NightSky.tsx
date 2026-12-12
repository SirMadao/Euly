/** Decorative night landscape. Each page uses one scene, outside the reading order. */
export const nightSky = (
  <svg className="night-sky" viewBox="0 0 1200 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stopColor="#080f2b" /><stop offset=".4" stopColor="#243e87" />
        <stop offset=".72" stopColor="#8b8bfa" /><stop offset=".87" stopColor="#70deed" /><stop offset="1" stopColor="#172c61" />
      </linearGradient>
      <radialGradient id="sky-light">
        <stop stopColor="#b1fffa" /><stop offset=".4" stopColor="#40dcf7" stopOpacity=".65" /><stop offset="1" stopColor="#1a66dd" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="silk" x2=".2" y2="1">
        <stop stopColor="#66e8f2" stopOpacity="0" /><stop offset=".7" stopColor="#44e2e0" stopOpacity=".07" />
        <stop offset="1" stopColor="#73ffec" stopOpacity=".76" />
      </linearGradient>
      <linearGradient id="ice" x2=".3" y2="1">
        <stop stopColor="#befaff" /><stop offset=".45" stopColor="#72a6ff" /><stop offset="1" stopColor="#5068ce" stopOpacity=".15" />
      </linearGradient>
      <linearGradient id="peaks" x2="0" y2="1">
        <stop stopColor="#152557" /><stop offset=".7" stopColor="#324d9d" /><stop offset="1" stopColor="#488db0" />
      </linearGradient>
      <linearGradient id="water" x2="0" y2="1">
        <stop stopColor="#73bff8" /><stop offset="1" stopColor="#111a42" />
      </linearGradient>
      <linearGradient id="moon" x1=".8" x2=".16" y2="1">
        <stop stopColor="#dbfcff" /><stop offset=".14" stopColor="#8dbdff" /><stop offset=".6" stopColor="#667fe1" stopOpacity=".3" /><stop offset="1" stopColor="#9aabff" stopOpacity="0" />
      </linearGradient>
      <pattern id="stars" width="211" height="137" patternUnits="userSpaceOnUse" fill="white">
        <path opacity=".6" d="M13 41h1v1h-1zM20 130h2v1h-2zM67 51h1v1h-1zM123 18h1v1h-1zM132 107h1v1h-1zM181 30h1v2h-1zM159 68h1v1h-1zM38 4h1v2h-1zM86 116h1v1h-1zM116 95h2v1h-2zM199 66h1v1h-1zM195 119h1v1h-1zM50 101h1v2h-1zM32 63h1v1h-1z" />
        <circle cx="64" cy="23" r="1.5" /><circle cx="142" cy="41" r=".8" /><circle cx="19" cy="78" r="1" />
        <circle cx="110" cy="122" r=".7" /><circle cx="206" cy="97" r=".8" /><circle cx="79" cy="81" r=".7" />
      </pattern>
      <path id="fir" d="M0 0l-3 19 2-1-5 11 3-1-6 13 4-2-6 14 4-2-7 13 13-3v8h2v-8l13 3-7-13 4 2-6-14 4 2-6-13 3 1-5-11 2 1Z" />
      <g id="grove">
        <use href="#fir" transform="scale(.72)" /><use href="#fir" transform="translate(10 12) scale(.5)" />
        <use href="#fir" transform="translate(18 -10) scale(.92)" /><use href="#fir" transform="translate(33 4) scale(.64)" />
        <use href="#fir" transform="translate(41 -21)" /><use href="#fir" transform="translate(57 0) scale(.78)" />
        <use href="#fir" transform="translate(71 20) scale(.41)" /><use href="#fir" transform="translate(81 2) scale(.74)" />
      </g>
    </defs>
    <path fill="url(#sky)" d="M0 0h1200v440H0z" />
    <ellipse fill="url(#sky-light)" cx="815" cy="317" rx="500" ry="270" />
    <path fill="url(#stars)" d="M0 0h1200v310H0z" />
    <path fill="url(#silk)" d="M-50 14Q240 165 478 7T990 -50Q820 24 675 125C450 267 436 144 243 238Q110 299-50 214Z" />
    <path fill="url(#silk)" opacity=".55" d="M-10 -10H704Q544 135 360 158T-10 310Z" />
    <path fill="url(#silk)" d="M430 145Q780 -100 1250 -82V34C921 -8 992 129 715 208Q500 273 430 145Z" />
    <circle cx="890" cy="151" r="116" fill="url(#moon)" />
    <path d="M774 151a116 116 0 0 1 230-22" fill="none" stroke="#e4ffff" strokeOpacity=".85" strokeWidth="1.6" />
    <g stroke="#dffaff" fill="none">
      <ellipse cx="896" cy="149" rx="214" ry="38" transform="rotate(-22 896 149)" opacity=".46" />
      <path opacity=".55" d="M580 104l103-53m-90 48 90-48M112 106l142-69m-101 51 101-51" />
      <path d="M755 68v14m-7-7h14m314 67v12m-6-6h12M337 38v10m-5-5h10" />
    </g>
    <circle fill="white" cx="1053" cy="65" r="4" />
    <path fill="#506fc1" d="M0 317l109-78 25 8 80-62 35 35 16-7 95 58 66-30 18 9 58-42 20 14 18-2 79 57 31-9 39 14 71-62 11 4 47-38 26 15 39 30 27-17 121 57 100-62 69 4 40 22v170H0Z" />
    <path fill="url(#peaks)" d="M0 270l93-112 35 9 28-40 87 107 26-17 75 54 55 15 86-43 33 21 39-26 69 59 41-19 25 14 31-3 82-47 35 11 39-31 19 4 41-59 20 8 26-35 18 14 12-4 37 48 64 33 74-59v208H0Z" />
    <path fill="url(#ice)" d="M0 270l93-112-27 64 21-15-21 38 51-51 39-67-17 71 12-19-3 24 27-28 20 43-30-19-34 61-53 24ZM325 298l74-12 86-43-18 23 22-9-38 34ZM710 304l95-62-24 28 20-7-37 28ZM800 298l79-76 19 4 41-59 20 8 26-35-24 53 11-4-36 49 14-37-26 35-14-1-28 33 9-25-28 18-9 22ZM985 140l18 14 12-4 37 48 64 33-77-20-13-30-2 19-17-20Z" />
    <path fill="#253870" d="M0 196l177 95 68-33 93 33 26 2 110 46 82-16 82 11 79-29 21 9 72-33 35 7 110-34 42-9 91-64 112 69v158H0Z" />
    <path fill="url(#water)" d="M0 344h1200v96H0z" />
    <path d="M599 349h146m-226 8h134m-11 8h123m-210 9h92m-50 16h99m-209 13h86m45 2h180" stroke="#b3edff" strokeWidth="2" opacity=".5" />
    <g fill="#101f4b">
      <path d="M0 226l239 77 78 3 142 35 95 9-245 20L0 352ZM1200 190L980 301l-104 21-38 23-117 12 479 9Z" />
      <use href="#grove" transform="translate(930 286) scale(.6)" /><use href="#grove" transform="translate(980 260) scale(.65)" />
      <use href="#grove" transform="translate(1040 218) scale(.85)" /><use href="#grove" transform="translate(230 282) scale(.62)" />
    </g>
    <g fill="#070f27">
      <path d="M0 282l117 34 116 22 157 49 114 14-86 12-74 27H0ZM1200 268l-174 59-107 56-80 16-121 41h482Z" />
      <use href="#grove" transform="translate(-5 210) scale(2.5)" /><use href="#grove" transform="translate(150 302) scale(1.2)" />
      <use href="#grove" transform="translate(234 332) scale(.74)" /><use href="#grove" transform="translate(301 356) scale(.6)" />
      <use href="#grove" transform="translate(912 357) scale(.68)" /><use href="#grove" transform="translate(959 319) scale(1.2)" />
      <use href="#grove" transform="translate(1022 253) scale(1.83)" /><use href="#grove" transform="translate(1118 169) scale(3.3)" />
    </g>
  </svg>
);
