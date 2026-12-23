interface Named {
  readonly kind: string;
  readonly name: string;
}
/** D-82: a zone planned by hand is the one the platform lists when kind and name agree, without case and extra spaces. */
export const sameZone = (a: Named, b: Named) => {
  const plain = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
  return a.kind === b.kind && plain(a.name) === plain(b.name);
};
