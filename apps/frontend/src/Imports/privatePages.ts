import { lazy, type ComponentType } from 'react';
import { loadTranslations, type Translation_Bundle } from '../i18n/i18n';

// As páginas carregam-se por área, só quando se abre a primeira dela: o login e
// o resto da app não descarregam o simulador, os portefólios ou as empresas.
// Cada área é um ficheiro do bundle (os barris em ./Areas); as maiores partem-se
// (a empresa em sub-áreas, o simulador uma página por ficheiro). As que têm
// textos à parte (`Translation_Bundle`) só aparecem com eles carregados.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Pages = Record<string, ComponentType<any>>;

const withTexts = <T,>(load: () => Promise<T>, bundles: Translation_Bundle[]) => async () => {
  const [module] = await Promise.all([load(), ...bundles.map(loadTranslations)]);
  return module;
};

const area = <M extends Pages>(load: () => Promise<M>, bundles: Translation_Bundle[] = []) =>
  (name: keyof M & string) => lazy(async () => ({ default: (await withTexts(load, bundles)())[name] }));

// Uma página com o seu próprio ficheiro do bundle
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const page = (load: () => Promise<{ default: ComponentType<any> }>, bundles: Translation_Bundle[] = []) =>
  lazy(withTexts(load, bundles));

const general = area(() => import('./Areas/generalPages'));
const finances = area(() => import('./Areas/financesPages'));
const portfolio = area(() => import('./Areas/portfolioPages'));
const markets = area(() => import('./Areas/marketsPages'));
const company = area(() => import('./Areas/companyPages'));
// Os Pagamentos abrem as janelas do banco de horas (os pendentes): levam os textos dele, e o
// formulário de um pagamento tem o «Software» (os textos do software)
const companyPurchases = area(() => import('./Areas/companyPurchasesPages'), ['timeTracking', 'software', 'invoices']);
// A página de um ativo (as horas e o mapa de amortizações) e a configuração do stock
// (o método de custeio) têm os textos no bundle da produção
const companyAssets = area(() => import('./Areas/companyAssetsPages'), ['production']);
const companyProduction = area(() => import('./Areas/companyProductionPages'), ['production']);
const timeTracking = area(() => import('./Areas/timeTrackingPages'), ['timeTracking']);
const connectedApps = area(() => import('./Areas/connectedAppsPages'));
const software = area(() => import('./Areas/softwarePages'), ['software']);
const projects = area(() => import('./Areas/projectsPages'), ['projects']);
const workflows = area(() => import('./Areas/workflowsPages'), ['workflows']);
const admin = area(() => import('./Areas/adminPages'));

// O esqueleto da área privada (barras, cabeçalho e rotas)
export const Main = lazy(() => import('../Pages/Private/Main/Main'));

export const Dashboard = general('Dashboard');
export const Calculators = general('Calculators');
export const Compound_Interest = general('Compound_Interest');
export const Minhas_Simulacoes = general('Minhas_Simulacoes');
export const Favoritos = general('Favoritos');
export const General = general('General');
export const Security = general('Security');
export const Finances = finances('Finances');
export const Earnings_Dashboard = finances('Earnings_Dashboard');
export const Earnings_Register = finances('Earnings_Register');
export const Expenses_Dashboard = finances('Expenses_Dashboard');
export const Expenses_Register = finances('Expenses_Register');
export const Expenses_Items = finances('Expenses_Items');
export const Debts_Dashboard = finances('Debts_Dashboard');
export const Debts_Register = finances('Debts_Register');
export const Bank_Accounts = finances('Bank_Accounts');
export const Portfolio_Dashboard = portfolio('Portfolio_Dashboard');
export const Portfolio_Transactions = portfolio('Portfolio_Transactions');
export const Portfolio_Connections = portfolio('Portfolio_Connections');
export const Portfolio_Page = portfolio('Portfolio_Page');
export const Portfolio_Positions = portfolio('Portfolio_Positions');
export const Portfolio_Asset = portfolio('Portfolio_Asset');
export const Portfolio_Income = portfolio('Portfolio_Income');
export const Portfolio_Analysis = portfolio('Portfolio_Analysis');
export const Trading_Simulator = page(() => import('../Pages/Private/Trading/Trading_Simulator/Trading_Simulator'), ['trading']);
export const Trading_Simulations = page(() => import('../Pages/Private/Trading/Trading_Simulations/Trading_Simulations'), ['trading']);
export const Trading_Simulation = page(() => import('../Pages/Private/Trading/Trading_Simulation/Trading_Simulation'), ['trading']);
export const Trading_Live = page(() => import('../Pages/Private/Trading/Trading_Live/Trading_Live'), ['trading']);
export const Markets = markets('Markets');
export const Economy = markets('Economy');
// O mapa do mundo num chunk dele (MapLibre e deck.gl são pesados)
export const World_Map = page(() => import('../Pages/Private/Markets/World_Map/World_Map'));
export const Companies = company('Companies');
export const Company_Dashboard = company('Company_Dashboard');
export const Company_Purchases = companyPurchases('Company_Purchases');
export const Company_Suppliers = companyPurchases('Company_Suppliers');
export const Company_Supplier = companyPurchases('Company_Supplier');
export const Company_Supplier_Groups = companyPurchases('Company_Supplier_Groups');
export const Company_Items = companyPurchases('Company_Items');
export const Company_Item = companyPurchases('Company_Item');
export const Company_Payments = companyPurchases('Company_Payments');
export const Company_Purchases_Setup = companyPurchases('Company_Purchases_Setup');
export const Company_Assets = companyAssets('Company_Assets');
export const Company_Assets_Register = companyAssets('Company_Assets_Register');
export const Company_Stock = companyAssets('Company_Stock');
export const Company_Stock_Balance = companyAssets('Company_Stock_Balance');
export const Company_Stock_Movements = companyAssets('Company_Stock_Movements');
export const Company_Stock_Setup = companyAssets('Company_Stock_Setup');
export const Company_Asset = companyAssets('Company_Asset');
export const Company_Productions = companyProduction('Company_Productions');
export const Company_Production = companyProduction('Company_Production');
export const Company_Modules = company('Company_Modules');
export const Admin_Prop_Firms = admin('Admin_Prop_Firms');
export const Admin_Prop_Firm = admin('Admin_Prop_Firm');
export const Admin_Exchanges = admin('Admin_Exchanges');
export const Company_Module_Settings = company('Company_Module_Settings');
export const Company_Trading = company('Company_Trading');
export const Company_Software_Dashboard = software('Company_Software_Dashboard');
export const Company_Software = software('Company_Software');
export const Company_Software_Page = software('Company_Software_Page');
export const Company_Projects = projects('Company_Projects');
export const Company_Project = projects('Company_Project');
export const Company_Workflows = workflows('Company_Workflows');
export const Company_Workflow = workflows('Company_Workflow');
export const Company_Workflow_Runs = workflows('Company_Workflow_Runs');
export const Company_Workflow_Agenda = workflows('Company_Workflow_Agenda');
export const Time_Tracking_Overview = timeTracking('Time_Tracking_Overview');
export const Time_Tracking_Hours = timeTracking('Time_Tracking_Hours');
export const Time_Tracking_Clients = timeTracking('Time_Tracking_Clients');
export const Time_Tracking_Connections = timeTracking('Time_Tracking_Connections');
export const Connected_Apps = connectedApps('Connected_Apps');
export const Google_Accounts = connectedApps('Google_Accounts');
export const Google_Account = connectedApps('Google_Account');
export const Gmail_Rules = connectedApps('Gmail_Rules');
export const Google_Callback = connectedApps('Google_Callback');
export const Company_Members = company('Company_Members');
export const Company_Member = company('Company_Member');
export const Company_Upcoming_Payments = companyPurchases('Company_Upcoming_Payments');
export const Company_Invoices = companyPurchases('Company_Invoices');
export const Company_Invoice = companyPurchases('Company_Invoice');
export const Company_Recurring_Payments = companyPurchases('Company_Recurring_Payments');
export const Company_Budgets = companyPurchases('Company_Budgets');
export const Company_Roles = company('Company_Roles');
export const Company_Settings = company('Company_Settings');
export const Company_Audit = company('Company_Audit');
// As contas do grupo (a empresa-mãe e as filiais), num ficheiro só dela
export const Company_Group = page(() => import('../Pages/Private/Companies/Company_Group/Company_Group'));
export const Admin_Users = admin('Admin_Users');
export const Admin_Apis = admin('Admin_Apis');
export const Admin_Taxes = admin('Admin_Taxes');
export const Admin_Platforms = admin('Admin_Platforms');
export const Admin_Versions = admin('Admin_Versions');
export const Admin_Backups = admin('Admin_Backups');
export const Versions_News = general('Versions_News');
export const Invitations = general('Invitations');
