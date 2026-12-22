// forms — whether two stores are the same one: the same name in the same city, whatever the case and the spaces (MI-5).
const plain = (text: string) => text.toLowerCase().split(' ').filter(Boolean).join(' ');

export const sameStore = (a: { name: string; city: string }, b: { name: string; city: string }): boolean =>
  plain(a.name) === plain(b.name) && plain(a.city) === plain(b.city);
