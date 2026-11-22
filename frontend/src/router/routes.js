export const routes = Object.freeze({
  '/login': { title: 'Iniciar sessão', layout: 'AuthLayout', loader: () => import('../pages/auth/index.js') },
  '/register': { title: 'Criar conta', layout: 'AuthLayout', loader: () => import('../pages/auth/index.js') },
  '/dashboard': { title: 'Painel inicial', layout: 'MainLayout', loader: () => import('../pages/dashboard/index.js') },
  '/assistant': { title: 'Assistente CRIZA', layout: 'MainLayout', loader: () => import('../pages/assistant/index.js') },
  '/agents': { title: 'Agentes especializados', layout: 'MainLayout', loader: () => import('../pages/agents/index.js') },
  '/academy': { title: 'Academia médica', layout: 'MainLayout', loader: () => import('../pages/academy/index.js') },
  '/research': { title: 'Investigação científica', layout: 'MainLayout', loader: () => import('../pages/research/index.js') },
  '/laboratory': { title: 'Laboratório 3D', layout: 'MainLayout', loader: () => import('../pages/laboratory/index.js') },
  '/library': { title: 'Biblioteca', layout: 'MainLayout', loader: () => import('../pages/library/index.js') },
  '/progress': { title: 'Meu progresso', layout: 'MainLayout', loader: () => import('../pages/progress/index.js') },
  '/history': { title: 'Histórico e memória', layout: 'MainLayout', loader: () => import('../pages/history/index.js') },
  '/integrations': { title: 'Integrações', layout: 'MainLayout', loader: () => import('../pages/integrations/index.js') },
  '/settings': { title: 'Configurações e perfil', layout: 'MainLayout', loader: () => import('../pages/settings/index.js') },
});

export const routeAliases = Object.freeze({ '/': '/dashboard' });
