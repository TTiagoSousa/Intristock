import {
  decryptSecret,
  encryptSecret,
  secretContext,
} from 'src/utils/crypto/secret-box';

// O contexto do token: da empresa, no campo `token` de uma ligação ao GitHub
const contextOf = (companyId: string) =>
  secretContext('github_connection', companyId, 'token');

export const encryptGithubToken = (companyId: string, token: string) =>
  encryptSecret(token, contextOf(companyId));

/** O token de uma ligação, decifrado (nunca vai para o browser). */
export const githubTokenOf = (connection: {
  companyId: string;
  token: string;
}) => decryptSecret(connection.token, contextOf(connection.companyId));
