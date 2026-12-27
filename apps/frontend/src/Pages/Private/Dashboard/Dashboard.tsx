import { useTranslation } from 'react-i18next';
import Pinned_Projects from './Pinned_Projects';
import './Dashboard.scss';

// O painel principal: o cabeçalho das outras visões gerais e, por agora, só os
// projetos fixados (o resto ainda está por decidir)
const Dashboard = () => {
  const { t } = useTranslation();

  return (
    <div className="Dashboard">
      <div className="Page_Head">
        <div>
          <h1>{t('dashboard.title')}</h1>
          <div className="Page_Head_Sub">{t('dashboard.subtitle')}</div>
        </div>
      </div>

      <Pinned_Projects />
    </div>
  );
};

export default Dashboard;
