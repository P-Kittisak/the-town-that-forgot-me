// ปุ่มมาตรฐานของเมนู
export const buttonClass =
  'rounded border border-neutral-500 bg-neutral-900 px-3 py-2 text-sm hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40'

export const selectableClass = (selected: boolean) =>
  `w-full rounded border px-3 py-2 text-left text-sm ${
    selected ? 'border-red-400 bg-red-950/70' : 'border-neutral-600 bg-neutral-900/70 hover:bg-neutral-800'
  }`
