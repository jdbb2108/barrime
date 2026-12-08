export async function preparePhoto(file: File, limit = 800_000) {
  if (!file.type.startsWith("image/") || file.size > 20_000_000) {
    throw new Error("Elige una imagen de hasta 20 MB.");
  }
  const url = URL.createObjectURL(file);
  try {
    const source = new window.Image();
    source.src = url;
    await source.decode();
    const scale = Math.min(1, 1400 / Math.max(source.naturalWidth, source.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("No pudimos preparar la foto.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.66, 0.48]) {
      const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (data?.startsWith("/9j/") && data.length <= limit) return data;
    }
    throw new Error("La foto es demasiado pesada. Prueba con una más pequeña.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
