export const routes = Object.freeze({
  '/landing': { title: 'CRIZA AI — Plataforma Médica Inteligente', layout: 'LandingLayout', loader: () => import('../pages/landing/index.js') },
  '/auth': { title: 'Entrar no CRIZA AI', layout: 'AuthLayout', loader: () => import('../pages/auth/index.js') },
  '/login': { title: 'Iniciar sessão', layout: 'AuthLayout', loader: () => import('../pages/auth/index.js') },
  '/register': { title: 'Criar conta', layout: 'AuthLayout', loader: () => import('../pages/auth/index.js') },
  '/': { title: 'Início', layout: 'MainLayout', loader: () => import('../pages/dashboard/index.js') },
  '/dashboard': { title: 'Início', layout: 'MainLayout', loader: () => import('../pages/dashboard/index.js') },
  '/assistant': { title: 'Assistente CRIZA', layout: 'MainLayout', loader: () => import('../pages/assistant/index.js') },
  '/agents': { title: 'Agentes especializados', layout: 'MainLayout', loader: () => import('../pages/agents/index.js') },
  '/laboratory': { title: 'Laboratório 3D', layout: 'MainLayout', loader: () => import('../pages/laboratory/index.js') },
  '/clinical-cases': { title: 'Casos Clínicos', layout: 'MainLayout', loader: () => import('../pages/clinical-cases/index.js') },
  '/academy': { title: 'Academia médica', layout: 'MainLayout', loader: () => import('../pages/academy/index.js') },
  '/library': { title: 'Biblioteca', layout: 'MainLayout', loader: () => import('../pages/library/index.js') },
  '/progress': { title: 'Meu progresso', layout: 'MainLayout', loader: () => import('../pages/progress/index.js') },
  '/settings': { title: 'Definições da Plataforma', layout: 'MainLayout', loader: () => import('../pages/settings/index.js') },
  '/profile': { title: 'Meu Perfil', layout: 'MainLayout', loader: () => import('../pages/profile/index.js') },
  '/onboarding': { title: 'Personalização do Assistente', layout: 'OnboardingLayout', loader: () => import('../pages/onboarding/index.js') },
  '/about': { title: 'Sobre o CRIZA AI', layout: 'MainLayout', loader: () => import('../pages/about/index.js') },
});

export const routeAliases = Object.freeze({
  '/history': '/assistant',
  '/research': '/library',
  '/integrations': '/settings',
});
