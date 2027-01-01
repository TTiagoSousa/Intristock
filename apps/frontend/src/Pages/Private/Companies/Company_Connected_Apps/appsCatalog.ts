import type { ComponentType } from 'react';
import type { Google_Kind } from '../../../../Hooks/Companies/useGoogle';
import * as Icon from '../../../../Imports/icons';

export type Connected_App_Id = 'solidtime' | Google_Kind;

/** As apps que uma empresa liga, pela ordem da lista, com o logótipo de cada uma. O nome e a descrição estão em `connectedApps.apps.<id>`. */
export const CONNECTED_APPS: { id: Connected_App_Id; icon: ComponentType; google: boolean }[] = [
  { id: 'gmail', icon: Icon.Gmail, google: true },
  { id: 'drive', icon: Icon.GoogleDrive, google: true },
  { id: 'tasks', icon: Icon.GoogleTasks, google: true },
  { id: 'solidtime', icon: Icon.Solidtime, google: false },
];

export const appsPath = (slug: string, rest = '') => `/Companies/${slug}/definicoes/apps${rest ? `/${rest}` : ''}`;
