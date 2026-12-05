// Small local line icons, drawn like the engraved marks on an instrument panel.
const paths = {
  reset: <path d="M4 10a8 8 0 1 1 1.6 7M4 4v6h6" />,
  book: <path d="M12 6C9 4 5 4 2.5 5v13c3-1 6-1 9.5 1 3.5-2 6.5-2 9.5-1V5C19 4 15 4 12 6Zm0 0v13" />,
  send: <path d="M4 12h15m-6-6 6 6-6 6" />,
  reveal: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  expand: <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />,
  collapse: <path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />,
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </>
  ),
  check: <path d="m5 12.5 5 5 9-10.5" />,
  replay: <path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  lamp: (
    <path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
  ),
  question: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5Z" />
    </>
  ),
  done: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.5 3 3 5-6" />
    </>
  ),
  dial: (
    <>
      <path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4Z" />
      <circle cx="12" cy="12" r="2" />
    </>
  ),
  alert: <path d="M12 4 3 19h18L12 4Zm0 6v4m0 3h.01" />,
};

export default function InstrumentMark({ name }) {
  return (
    <svg
      className="mark"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
