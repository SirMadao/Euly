/** Stationary dial markings. Session and XP arcs are supplied by the screens. */
export const dialMarks = (
  <svg viewBox="0 0 240 240" className="dial-marks" stroke="currentColor" fill="none" aria-hidden="true" focusable="false">
    <g transform="translate(120 120)">
      <circle r="118" opacity=".3" strokeWidth=".6" />
      <circle r="114" pathLength="360" strokeDasharray=".35 2.65" strokeWidth="3" opacity=".8" />
      <circle r="113" pathLength="360" strokeDasharray=".5 14.5" strokeWidth="6" />
      <circle r="108" opacity=".6" strokeWidth=".45" />
      <circle r="107" pathLength="360" strokeDasharray="34 11 26 19" strokeDashoffset="-4" strokeWidth="1.8" />
      <circle r="103" pathLength="360" strokeDasharray="7 2 2 2 7 25" strokeDashoffset="-10" strokeWidth=".6" opacity=".75" />
      <circle r="99" pathLength="360" strokeDasharray="14 76" strokeDashoffset="7" strokeWidth="2" opacity=".7" />
      <circle r="94" strokeWidth=".5" opacity=".55" />
      <path strokeWidth="1" d="M-120 0h16M104 0h16M0-120v16M0 104v16" />
      <path fill="currentColor" stroke="none" d="M-4-118H4L0-111ZM-4 118H4L0 111ZM118-4V4L111 0ZM-118-4V4L-111 0Z" />
      <path strokeWidth=".6" opacity=".8" d="M-88-46a99 99 0 0 1 42-42M46-88a99 99 0 0 1 42 42M88 46a99 99 0 0 1-42 42M-46 88a99 99 0 0 1-42-42" />
    </g>
  </svg>
);
