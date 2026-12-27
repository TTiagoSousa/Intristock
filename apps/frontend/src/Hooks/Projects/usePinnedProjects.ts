import { useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import type { Pinned_Project } from './projectTypes';

/** Os projetos fixados de quem está a usar a app, de todas as empresas (o `/Dashboard`). */
export const usePinnedProjects = () => {
  const [projects, setProjects] = useState<Pinned_Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    http
      .get<Pinned_Project[]>(End_Points.Pinned_Projects_Endpoint())
      .then((response) => alive && setProjects(response.data))
      // Um atalho que não carrega não estraga o resto do painel
      .catch(() => alive && setProjects([]))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  return { projects, loading };
};
