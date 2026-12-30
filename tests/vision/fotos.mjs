/* Fotos mínimas montadas byte a byte (o servidor confere cabeçalho e tamanho, não o desenho). */
export function jpeg(largura = 800, altura = 600, { exif = false } = {}) {
  const seg = (m, dados) => [0xFF, m, (dados.length + 2) >> 8, (dados.length + 2) & 255, ...dados];
  const b = [0xFF, 0xD8, ...seg(0xE0, [0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0])];
  if (exif) b.push(...seg(0xE1, [...Buffer.from('Exif\0\0GPS-LATITUDE-DA-FOTO')]));
  b.push(...seg(0xC0, [8, altura >> 8, altura & 255, largura >> 8, largura & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]));
  b.push(...seg(0xDA, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3F, 0]), ...new Array(200).fill(0x55), 0xFF, 0xD9);
  return new Uint8Array(b);
}
export function envio(foto, campos = {}, mini = jpeg(320, 240)) {
  const f = new FormData();
  if (foto) f.append('foto', new Blob([foto], { type: 'image/jpeg' }), 'foto.jpg');
  if (mini) f.append('mini', new Blob([mini], { type: 'image/jpeg' }), 'mini.jpg');
  for (const [k, v] of Object.entries(campos)) f.append(k, v);
  return f;
}
