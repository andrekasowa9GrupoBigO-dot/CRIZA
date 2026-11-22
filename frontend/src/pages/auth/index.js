export default function renderAuth(rootElement) {
  rootElement.innerHTML = `
    <form class="auth-form card" data-auth-form>
      <p class="eyebrow">Acesso seguro</p>
      <h1 data-auth-title>Bem-vindo ao CRIZA</h1>
      <label data-name-field hidden>Nome completo<input type="text" name="name" autocomplete="name" placeholder="Nome completo"></label>
      <label>Email<input type="email" name="email" autocomplete="email" placeholder="nome@instituição.edu" required></label>
      <label>Palavra-passe<input type="password" name="password" autocomplete="current-password" placeholder="••••••••" required minlength="6"></label>
      <button class="button button-accent" type="submit" data-auth-submit>Entrar</button>
      <button class="text-button" type="button" data-auth-mode>Criar uma conta</button>
      <button class="text-button" type="button" data-route="/dashboard">Continuar para demonstração</button>
    </form>`;

  const form = rootElement.querySelector('[data-auth-form]');
  const nameField = rootElement.querySelector('[data-name-field]');
  const title = rootElement.querySelector('[data-auth-title]');
  const submit = rootElement.querySelector('[data-auth-submit]');
  const mode = rootElement.querySelector('[data-auth-mode]');
  let registration = false;

  mode.addEventListener('click', () => {
    registration = !registration;
    nameField.hidden = !registration;
    nameField.querySelector('input').required = registration;
    title.textContent = registration ? 'Criar conta CRIZA' : 'Bem-vindo ao CRIZA';
    submit.textContent = registration ? 'Criar conta' : 'Entrar';
    mode.textContent = registration ? 'Já tenho uma conta' : 'Criar uma conta';
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = rootElement.querySelector('[data-route="/dashboard"]');
    button.click();
  });
}
