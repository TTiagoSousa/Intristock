import { GithubRepo, githubProbe } from './githubClient';
import { repoPath } from './githubItems';

/**
 * Se o token pode fechar e reabrir as issues de um repositório, sem escrever nada: a conta tem
 * de poder (`permissions.push`, `triage`, `maintain` ou `admin`) e um POST de uma issue sem
 * título (que o GitHub recusa sem a criar) tem de dar 422 — um token sem «Issues: Read and
 * write» dá 403 ou 404 antes de ver o corpo. Uma falha conta como não.
 */
export async function probeIssueWrite(
  token: string,
  repo: Pick<GithubRepo, 'full_name' | 'permissions'>,
): Promise<boolean> {
  const permissions = repo.permissions;
  if (
    permissions &&
    !permissions.push &&
    !permissions.triage &&
    !permissions.maintain &&
    !permissions.admin
  )
    return false;
  try {
    const status = await githubProbe(
      token,
      `${repoPath(repo.full_name)}/issues`,
      {},
    );
    return status === 422;
  } catch {
    return false;
  }
}
