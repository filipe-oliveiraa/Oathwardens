const S = (d, x = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${x}>${d}</svg>`;
export const ICON = {
  witch0: S('<path d="M12 3c1 4 6 5 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-8z"/>'), witch1: S('<path d="M10 3h4M11 3v5l-5 9a3 3 0 0 0 3 4h6a3 3 0 0 0 3-4l-5-9V3M8 15h8"/>'), witch2: S('<circle cx="15" cy="15" r="5"/><path d="M11 11 3 3M15 8 9 2M8 15 2 9"/>'),
  storm0: S('<path d="M13 2 5 13h6l-1 9 9-12h-6z"/>'), storm1: S('<path d="M7 13a4 4 0 1 1 1-8 5 5 0 0 1 9 2 3 3 0 0 1 0 6zM8 17l-1 3M12 17l-1 3M16 17l-1 3"/>'), storm2: S('<path d="M6 11a4 4 0 1 1 1-7 5 5 0 0 1 9 1 3 3 0 0 1 1 6M12 9l-3 5h4l-2 7M18 14l-2 3h3l-1 4"/>'),
  frost0: S('<path d="M4 20 16 8M13 4l7 0 0 7zM7 13l4 4"/>'), frost1: S('<path d="M3 20 8 8l4 6 3-9 6 15z"/>'), frost2: S('<path d="M12 2v20M3.5 7l17 10M20.500 7l-17 10M9 4l3 3 3-3M9 20l3-3 3 3"/>'),
  knight0: S('<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 8v8M8 12h8"/>'), knight1: S('<path d="M6 21V3M6 4h13l-3 4 3 4H6"/>'), knight2: S('<path d="M12 2v9M8 7h8M3 15l5-1 2 3 3-4 3 4 5-2M6 21h12"/>'),
  heart: S('<path d="M12 20S4 15 4 9a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 11-8 11z"/>'), coin: S('<circle cx="12" cy="12" r="8"/><path d="M12 8l3 4-3 4-3-4z"/>'), gift: S('<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7 6 8 4s4 0 4 3c0-3 3-5 4-3s-1 3-4 3"/>'),
  menu: S('<path d="M4 7h16M4 12h16M4 17h16"/>'), book: S('<path d="M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14"/>'), play: S('<path d="M7 4l13 8-13 8z"/>'), close: S('<path d="M6 6l12 12M18 6 6 18"/>'),
};
