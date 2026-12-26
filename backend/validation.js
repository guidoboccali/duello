(() => {
  'use strict';
  const limit = 50 * 1024 * 1024;
  const tooLarge = 'Il file supera 50 MB. Usa meno immagini o immagini più leggere.';
  const formats = 'Scegli un’immagine JPEG, PNG, WebP o GIF.';

  function label(value, max, field) {
    if (typeof value !== 'string' || !value.trim()) throw Error(field + ' mancante.');
    const text = value.trim();
    if (text.length > max) throw Error(field + ' troppo lungo. Massimo ' + max + ' caratteri.');
    return text;
  }

  // Verify raster signatures as well as the declared MIME type.
  function typeOf(bytes) {
    if (bytes.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
    if (bytes.startsWith('\xff\xd8\xff')) return 'jpeg';
    if (/^GIF8[79]a/.test(bytes)) return 'gif';
    if (bytes.startsWith('RIFF') && bytes.slice(8,12) === 'WEBP') return 'webp';
  }

  function isRaster(url) {
    if (typeof url !== 'string') return false;
    const prefix = /^data:image\/(png|jpeg|webp|gif);base64,/i.exec(url);
    if (!prefix) return false;
    const encoded = url.slice(prefix[0].length);
    if (!encoded || encoded.length % 4 || /[^A-Za-z0-9+/]/.test(encoded.replace(/={1,2}$/, ''))) return false;
    return typeOf(atob(encoded.slice(0, 24))) === prefix[1].toLowerCase();
  }

  function validate(input) {
    const title = label(input?.title, 95, 'Titolo del torneo');
    const list = input.entries ?? input.items;
    if (!Array.isArray(list) || list.length < 2 || list.length > 256)
      throw Error('Il torneo deve avere da 2 a 256 partecipanti in “entries”.');
    let bytes = 0;
    const entries = Array.from(list, (item, i) => {
      const field = 'Nome del partecipante ' + (i + 1);
      const name = label(typeof item === 'string' ? item : item?.name, 80, field);
      const image = item?.image;
      if (image == null || image === '') return {name};
      if (typeof image === 'string' && (bytes += image.length) > limit) throw Error(tooLarge);
      if (!isRaster(image)) throw Error('Immagine di «' + name + '» non valida. Inserisci un’immagine in base64 nel file, senza link esterni.');
      return {name, image};
    });
    const pack = {title, entries};
    if (bytes > limit - 220000 && new Blob([JSON.stringify(pack)]).size > limit) throw Error(tooLarge);
    return pack;
  }

  globalThis.Packs = {validate};
})();
