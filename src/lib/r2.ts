import sharp from "sharp";
import { S3Client, ListObjectsV2Command, PutObjectCommand, DeleteObjectCommand, DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand } from "@aws-sdk/client-s3";
import { isVideoPart } from "./project-video";

export const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

// Tipos de imagen que se suben tal cual: ya son webp, o perderían algo importante al convertirse
// (SVG es vectorial, GIF puede ser animado y sharp lo aplanaría a un frame)
const SKIP_WEBP_CONVERSION = new Set(["image/webp", "image/svg+xml", "image/gif"]);

// Sube un archivo y devuelve su URL pública y la key final (puede cambiar de extensión: ver abajo)
export async function uploadFile(file: Buffer, key: string, contentType: string): Promise<{ url: string; key: string }> {
  let body = file;
  let finalContentType = contentType;
  let finalKey = key;

  // Toda imagen que suba el admin (avatar, portadas, mockups) se convierte a webp antes de subirse
  if (contentType.startsWith("image/") && !SKIP_WEBP_CONVERSION.has(contentType)) {
    body = await sharp(file).webp({ quality: 82 }).toBuffer();
    finalContentType = "image/webp";
    finalKey = key.replace(/\.[^./]+$/, "") + ".webp";
  }

  await r2.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: finalKey,
      Body: body,
      ContentType: finalContentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return { url: `${process.env.R2_PUBLIC_URL}/${finalKey}`, key: finalKey };
}

// Lee un objeto directamente por la API de almacenamiento de R2 (no por el dominio público) —
// la usa la ruta /api/images para servir los archivos desde el propio dominio, sin pasar
// por las IPs anycast de Cloudflare (bloqueadas en España por LaLiga en el rango que le tocó a esta zona).
export async function getObject(key: string, range?: string) {
  const result = await r2.send(
    new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: key,
      Range: range,
    })
  );

  if (!result.Body) throw new Error(`Objeto sin contenido: ${key}`);

  return {
    // El SDK devuelve un stream de Node por defecto — se convierte al formato web que espera Response
    body: result.Body.transformToWebStream(),
    contentType: result.ContentType ?? "application/octet-stream",
    contentLength: result.ContentLength,
    contentRange: result.ContentRange,
  };
}

// Elimina un archivo del bucket. Es limpieza best-effort en todos sus usos (reemplazar un
// archivo, borrar un proyecto): si R2 no responde, no debe bloquear la operación real —
// el objeto queda huérfano en el bucket, pero eso es preferible a no poder borrar nada.
export async function deleteFile(key: string): Promise<void> {
  try {
    await r2.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: key,
      })
    );
  } catch (err) {
    console.error('[deleteFile error] — el objeto queda huérfano en R2', key, err);
  }
}

export async function headObject(key: string) {
  return r2.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET_NAME!, Key: key }));
}

// R2 requiere partes grandes. Dos envíos del panel forman una parte de 8 MB.
export async function joinVideoParts(key: string, type: string, sizes: number[]) {
  const target = { Bucket: process.env.R2_BUCKET_NAME!, Key: key }
  const { UploadId } = await r2.send(new CreateMultipartUploadCommand({ ...target, ContentType: type }))
  const parts: {ETag?: string; PartNumber:number}[] = []
  try {
    for (let i = 0; i < sizes.length; i += 2) {
      const blocks = await Promise.all(sizes.slice(i, i + 2).map(async (bytes, j) => {
        const part = await r2.send(new GetObjectCommand({ ...target, Key: key + '.part-' + (i + j) }))
        if (!part.Body || part.ContentLength !== bytes) throw new Error('Fragmento incompleto')
        return Buffer.from(await part.Body.transformToByteArray())
      }))
      const PartNumber = parts.length + 1
      const { ETag } = await r2.send(new UploadPartCommand({ ...target, UploadId, PartNumber, Body: Buffer.concat(blocks) }))
      parts.push({ ETag, PartNumber })
    }
    await r2.send(new CompleteMultipartUploadCommand({ ...target, UploadId, MultipartUpload: { Parts: parts } }))
  } catch (error) {
    await r2.send(new AbortMultipartUploadCommand({ ...target, UploadId })).catch(() => {})
    throw error
  }
}

// Borra varios archivos y devuelve los que siguen en R2.
// R2 admite hasta mil claves en cada petición. Un 200 puede incluir errores individuales.
export async function deleteFiles(keys: string[]): Promise<string[]> {
  const left: string[] = []
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000)
    try {
      const { Errors = [] } = await r2.send(new DeleteObjectsCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Delete: { Objects: batch.map(Key => ({ Key })), Quiet: true },
      }))
      left.push(...Errors.map(({ Key }) => Key ?? 'sin nombre'))
    } catch (error) {
      console.error('[deleteFiles]', error)
      left.push(...batch)
    }
  }
  if (left.length) console.error('[deleteFiles] siguen en R2', left)
  return left
}

// Una subida nunca dura tanto: pasado este tiempo, sus trozos son restos de una que se cortó.
const PART_LIFETIME = 24 * 60 * 60 * 1000

// Borra los trozos de vídeo abandonados. Los vídeos ya montados no se tocan.
export async function purgeVideoParts() {
  const stale: string[] = []
  let ContinuationToken: string | undefined
  do {
    const page = await r2.send(new ListObjectsV2Command({ Bucket: process.env.R2_BUCKET_NAME!, Prefix: 'demos/', ContinuationToken }))
    for (const { Key, LastModified } of page.Contents ?? []) {
      if (Key && LastModified && isVideoPart(Key) && Date.now() - LastModified.getTime() > PART_LIFETIME) stale.push(Key)
    }
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined
  } while (ContinuationToken)
  await deleteFiles(stale)
}
