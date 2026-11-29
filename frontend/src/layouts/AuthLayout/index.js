export function renderAuthLayout(rootElement, contentElement) {
  rootElement.innerHTML = `
    <main class="auth-shell">
      <section class="auth-brand" aria-label="CRIZA">
        <div class="brand-mark large"><img class="brand-mark__img" src="/criza-logo.png" alt="Logótipo CRIZA" /></div>
        <h1>CRIZA</h1>
        <p>Inteligência clínica multimodal</p>
      </section>
      <section class="auth-panel" id="auth-content"></section>
    </main>`;
  rootElement.querySelector('#auth-content').append(contentElement);
}
