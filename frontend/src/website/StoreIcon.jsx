const paths = {
  search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></>,
  bag: <><path d="M5 7h14l1 14H4L5 7Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/></>,
  arrow: <><path d="M4 12h16m-6-6 6 6-6 6"/></>,
  diagonal: <><path d="M6 18 18 6M6 6h12v12"/></>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  phone: <path d="m7 3 3 5-3 3c1.5 3 3 4.5 6 6l3-3 5 3c-1 7-8 4-13-1S0 4 7 3Z"/>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  grid: <><rect x="3.5" y="3.5" width="6" height="6" rx="1"/><rect x="14.5" y="3.5" width="6" height="6" rx="1"/><rect x="3.5" y="14.5" width="6" height="6" rx="1"/><rect x="14.5" y="14.5" width="6" height="6" rx="1"/></>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
  box: <><path d="m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4M12 11v10M8 5l9 4"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  store: <><path d="M4 10v11h16V10M3 3h18l1 7H2l1-7ZM9 21v-7h6v7"/></>,
  chat: <path d="M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5a9 9 0 1 1 16.5-4.5Z"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
};
export default function StoreIcon({name, size=20, ...props}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.box}</svg>;
}
