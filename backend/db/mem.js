// backend/db/mem.js
export const mem = {
  books: new Map(), // id -> record
  nextId: 1,
};

export function genId() {
  return String(mem.nextId++);
}
