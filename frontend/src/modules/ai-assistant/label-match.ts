/**
 * Qisqartirilgan nom menyu nomiga BUTUN SO'Z bo'lib kiradimi: «topshirish» ←
 * «Kassaga topshirish», «statistika» ← «Ish statistikasi» (o'zbekcha
 * egalik/ko'plik qo'shimchasi bilan). Oddiy `includes` «**Telefon**» maydon
 * nomini «Telefoniya» sahifasiga havola qilib yuborardi.
 */
const UZ_WORD_SUFFIX = /^(?:si|i|im|imiz|ingiz|lar|lari|larim|larimiz|ga|da|dan)?$/u;
export function labelContainsWords(label: string, needle: string): boolean {
  const lw = label.split(' ');
  const nw = needle.split(' ');
  for (let i = 0; i + nw.length <= lw.length; i++) {
    const ok = nw.every((w, j) => {
      const word = lw[i + j];
      if (j < nw.length - 1) return word === w;
      return word.startsWith(w) && UZ_WORD_SUFFIX.test(word.slice(w.length));
    });
    if (ok) return true;
  }
  return false;
}
