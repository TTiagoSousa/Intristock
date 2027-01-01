import {
  copyDriveFile,
  createDriveFolder,
  createDriveTextFile,
  getDriveFile,
  readDriveText,
  searchDriveFiles,
} from 'src/google/clients/driveClient';
import { configFlag, configNumber, configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';
import {
  GOOGLE_READ,
  GOOGLE_WRITE,
  googleAccountField,
  googleToken,
  requiredId,
} from './googleNode';

const limitField = {
  key: 'limit',
  kind: 'number' as const,
  default: 20,
  min: 1,
  max: 100,
};

/** Os ficheiros do Drive com estas palavras no nome (ou, com `fullText`, no texto). */
export const driveSearch: NodeDefinition = {
  type: 'drive.search',
  category: 'drive',
  app: 'drive',
  ports: ['out'],
  permissions: GOOGLE_READ,
  config: [
    googleAccountField('drive'),
    {
      key: 'text',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
    { key: 'fullText', kind: 'boolean', default: false },
    limitField,
  ],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'drive');
    const files = await searchDriveFiles(token, {
      text: configText(ctx, 'text', 200),
      fullText: configFlag(ctx, 'fullText'),
      limit: configNumber(ctx, 'limit', 20, 1, 100),
    });
    return { output: { files, count: files.length } };
  },
};

/** O que está numa pasta do Drive (os mais recentes primeiro). */
export const driveListFolder: NodeDefinition = {
  type: 'drive.list_folder',
  category: 'drive',
  app: 'drive',
  ports: ['out'],
  permissions: GOOGLE_READ,
  config: [
    googleAccountField('drive'),
    {
      key: 'folderId',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
    limitField,
  ],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'drive');
    const files = await searchDriveFiles(token, {
      folderId: requiredId(ctx, 'folderId', 'o id da pasta'),
      limit: configNumber(ctx, 'limit', 20, 1, 100),
    });
    return { output: { files, count: files.length } };
  },
};

/** Um ficheiro e, com `withText`, o texto dele (Documentos, Folhas em CSV, ficheiros de texto). */
export const driveGet: NodeDefinition = {
  type: 'drive.get',
  category: 'drive',
  app: 'drive',
  ports: ['out'],
  permissions: GOOGLE_READ,
  config: [
    googleAccountField('drive'),
    {
      key: 'fileId',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
    { key: 'withText', kind: 'boolean', default: true },
  ],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'drive');
    const file = await getDriveFile(
      token,
      requiredId(ctx, 'fileId', 'o id do ficheiro'),
    );
    const content = configFlag(ctx, 'withText', true)
      ? await readDriveText(token, file)
      : null;
    return {
      output: {
        file,
        text: content?.text ?? null,
        truncated: content?.truncated ?? false,
      },
    };
  },
};

/** Uma pasta nova (dentro de outra, ou na raiz). */
export const driveCreateFolder: NodeDefinition = {
  type: 'drive.create_folder',
  category: 'drive',
  app: 'drive',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('drive'),
    {
      key: 'name',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
    { key: 'parentId', kind: 'text', template: true, maxLength: 200 },
  ],
  run: async (ctx) => {
    const name = configText(ctx, 'name', 200);
    if (!name) throw new Error('A pasta ficou sem nome');
    const token = await googleToken(ctx, 'drive');
    const folder = await createDriveFolder(
      token,
      name,
      configText(ctx, 'parentId', 200) || undefined,
    );
    return { output: { file: folder } };
  },
};

/** Um ficheiro de texto novo ou, com `asGoogleDoc`, um Documento do Google. */
export const driveCreateText: NodeDefinition = {
  type: 'drive.create_text',
  category: 'drive',
  app: 'drive',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('drive'),
    {
      key: 'name',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
    { key: 'content', kind: 'textarea', template: true, maxLength: 100000 },
    { key: 'parentId', kind: 'text', template: true, maxLength: 200 },
    { key: 'asGoogleDoc', kind: 'boolean', default: true },
  ],
  run: async (ctx) => {
    const name = configText(ctx, 'name', 200);
    if (!name) throw new Error('O ficheiro ficou sem nome');
    const token = await googleToken(ctx, 'drive');
    const file = await createDriveTextFile(token, {
      name,
      content: configText(ctx, 'content', 100000),
      parentId: configText(ctx, 'parentId', 200) || undefined,
      asGoogleDoc: configFlag(ctx, 'asGoogleDoc', true),
    });
    return { output: { file } };
  },
};

/** Uma cópia de um ficheiro (com outro nome ou noutra pasta). */
export const driveCopy: NodeDefinition = {
  type: 'drive.copy',
  category: 'drive',
  app: 'drive',
  ports: ['out'],
  sideEffects: true,
  permissions: GOOGLE_WRITE,
  config: [
    googleAccountField('drive'),
    {
      key: 'fileId',
      kind: 'text',
      template: true,
      required: true,
      maxLength: 200,
    },
    { key: 'name', kind: 'text', template: true, maxLength: 200 },
    { key: 'parentId', kind: 'text', template: true, maxLength: 200 },
  ],
  run: async (ctx) => {
    const token = await googleToken(ctx, 'drive');
    const file = await copyDriveFile(
      token,
      requiredId(ctx, 'fileId', 'o id do ficheiro'),
      {
        name: configText(ctx, 'name', 200) || undefined,
        parentId: configText(ctx, 'parentId', 200) || undefined,
      },
    );
    return { output: { file } };
  },
};
