import { googleFetch, googleJson } from './googleFetch';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

const FILE_FIELDS =
  'id,name,mimeType,size,modifiedTime,createdTime,webViewLink,parents,trashed';

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

/** O máximo de texto que se lê de um ficheiro (o resto corta-se). */
export const DRIVE_TEXT_MAX = 100_000;

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  createdTime?: string;
  webViewLink?: string;
  parents?: string[];
  trashed?: boolean;
}

/** Uma aspa ou uma barra num nome partia a pesquisa do Drive. */
const escapeQuery = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

/**
 * Os ficheiros cujo nome (ou texto, com `fullText`) tem as palavras, fora do lixo, os mais
 * recentes primeiro. `folderId` limita a uma pasta.
 */
export async function searchDriveFiles(
  accessToken: string,
  input: {
    text?: string;
    fullText?: boolean;
    folderId?: string;
    limit: number;
  },
): Promise<DriveFile[]> {
  const clauses = ['trashed = false'];
  const text = input.text?.trim();
  if (text)
    clauses.push(
      `${input.fullText ? 'fullText' : 'name'} contains '${escapeQuery(text)}'`,
    );
  if (input.folderId)
    clauses.push(`'${escapeQuery(input.folderId)}' in parents`);
  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(Math.min(100, Math.max(1, input.limit))),
    orderBy: text && input.fullText ? '' : 'modifiedTime desc',
    fields: `files(${FILE_FIELDS})`,
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  if (!params.get('orderBy')) params.delete('orderBy');
  const data = await googleJson<{ files?: DriveFile[] }>(
    await googleFetch(`${DRIVE_API}/files?${params}`, accessToken),
    'O Drive não procurou os ficheiros',
  );
  return data.files ?? [];
}

export async function getDriveFile(
  accessToken: string,
  fileId: string,
): Promise<DriveFile> {
  return googleJson(
    await googleFetch(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=${FILE_FIELDS}&supportsAllDrives=true`,
      accessToken,
    ),
    'O Drive não deu o ficheiro',
  );
}

/** O que se exporta de cada tipo do Google para texto. */
const EXPORT_AS: Record<string, string> = {
  [GOOGLE_DOC_MIME]: 'text/plain',
  'application/vnd.google-apps.spreadsheet': 'text/csv',
  'application/vnd.google-apps.presentation': 'text/plain',
};

const isTextual = (mimeType: string) =>
  mimeType.startsWith('text/') ||
  ['application/json', 'application/xml', 'application/csv'].includes(mimeType);

/**
 * O texto de um ficheiro: os Documentos, as Folhas (CSV) e as Apresentações exportados; os
 * de texto lidos; os outros (PDF, imagens) não têm texto aqui (`null`).
 */
export async function readDriveText(
  accessToken: string,
  file: DriveFile,
): Promise<{ text: string | null; truncated: boolean }> {
  const exportAs = EXPORT_AS[file.mimeType];
  let url: string | null = null;
  if (exportAs)
    url = `${DRIVE_API}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(exportAs)}`;
  else if (isTextual(file.mimeType))
    url = `${DRIVE_API}/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;
  if (!url) return { text: null, truncated: false };
  const response = await googleFetch(url, accessToken);
  if (!response.ok)
    await googleJson(response, 'O Drive não deu o conteúdo do ficheiro');
  const text = await response.text();
  return {
    text: text.slice(0, DRIVE_TEXT_MAX),
    truncated: text.length > DRIVE_TEXT_MAX,
  };
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string,
): Promise<DriveFile> {
  return googleJson(
    await googleFetch(
      `${DRIVE_API}/files?fields=${FILE_FIELDS}&supportsAllDrives=true`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          name,
          mimeType: DRIVE_FOLDER_MIME,
          ...(parentId ? { parents: [parentId] } : {}),
        }),
      },
    ),
    'O Drive não criou a pasta',
  );
}

/**
 * Um ficheiro de texto novo (um envio multipart: os metadados e o conteúdo). Com
 * `asGoogleDoc` o Drive converte-o num Documento do Google.
 */
export async function createDriveTextFile(
  accessToken: string,
  input: {
    name: string;
    content: string;
    parentId?: string;
    asGoogleDoc: boolean;
  },
): Promise<DriveFile> {
  const boundary = `intristock_${Date.now().toString(36)}`;
  const metadata = {
    name: input.name,
    mimeType: input.asGoogleDoc ? GOOGLE_DOC_MIME : 'text/plain',
    ...(input.parentId ? { parents: [input.parentId] } : {}),
  };
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    input.content,
    `--${boundary}--`,
  ].join('\r\n');
  return googleJson(
    await googleFetch(
      `${DRIVE_UPLOAD}/files?uploadType=multipart&fields=${FILE_FIELDS}&supportsAllDrives=true`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: Buffer.from(body, 'utf8'),
      },
    ),
    'O Drive não criou o ficheiro',
  );
}

export async function copyDriveFile(
  accessToken: string,
  fileId: string,
  input: { name?: string; parentId?: string },
): Promise<DriveFile> {
  return googleJson(
    await googleFetch(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}/copy?fields=${FILE_FIELDS}&supportsAllDrives=true`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          ...(input.name ? { name: input.name } : {}),
          ...(input.parentId ? { parents: [input.parentId] } : {}),
        }),
      },
    ),
    'O Drive não copiou o ficheiro',
  );
}

/** Quanto ocupa a conta (para a página da ligação). */
export async function getDriveAbout(accessToken: string) {
  const data = await googleJson<{
    storageQuota?: { limit?: string; usage?: string; usageInDrive?: string };
  }>(
    await googleFetch(`${DRIVE_API}/about?fields=storageQuota`, accessToken),
    'O Drive não deu o espaço da conta',
  );
  const quota = data.storageQuota ?? {};
  return {
    limit: quota.limit ? Number(quota.limit) : null,
    usage: quota.usage ? Number(quota.usage) : 0,
    usageInDrive: quota.usageInDrive ? Number(quota.usageInDrive) : 0,
  };
}
