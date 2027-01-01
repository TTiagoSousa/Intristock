import type { ComponentType } from 'react';
import type { Node_App, Node_Category, Node_Type } from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';

// O ícone de cada app; os gatilhos e o fluxo têm o seu, pelo tipo
const APP_ICONS: Record<Node_App, ComponentType> = {
  core: Icon.Workflow,
  company: Icon.Company,
  projects: Icon.Board,
  ai: Icon.Sparkles,
  gmail: Icon.Gmail,
  drive: Icon.GoogleDrive,
  tasks: Icon.GoogleTasks,
};

const TYPE_ICONS: { match: RegExp; icon: ComponentType }[] = [
  { match: /schedule|cron|interval|wait/, icon: Icon.Clock },
  { match: /calendar/, icon: Icon.Calendar },
  { match: /notify|notification/, icon: Icon.Bell },
  { match: /filter/, icon: Icon.Filter },
  { match: /log|note/, icon: Icon.Doc },
  { match: /manual/, icon: Icon.Target },
  { match: /error/, icon: Icon.Alert },
  { match: /set|merge/, icon: Icon.Sliders },
  { match: /payment|invoice/, icon: Icon.Wallet },
  { match: /stock/, icon: Icon.Box },
  { match: /time.?tracking|hours/, icon: Icon.Clock },
];

interface Node_Icon_Props {
  type: string;
  definition: Node_Type | undefined;
  // A categoria a usar sem o tipo (ainda a carregar)
  category?: Node_Category;
}

/** O ícone de um passo num quadrado na cor da categoria (o quadro, a paleta e o painel). */
const Node_Icon = ({ type, definition, category }: Node_Icon_Props) => {
  const app = definition?.app ?? 'core';
  const Shown =
    app === 'core' || app === 'company'
      ? (TYPE_ICONS.find((item) => item.match.test(type))?.icon ?? APP_ICONS[app])
      : APP_ICONS[app];
  return (
    <span className={`Workflow_Node_Icon Category_${definition?.category ?? category ?? 'flow'}`} aria-hidden="true">
      <Shown />
    </span>
  );
};

export default Node_Icon;
